import loaderSource from '../../vendor/bergamot/bergamot-translator.js?raw';
import wasmUrl from '../../vendor/bergamot/bergamot-translator.wasm?url';
import type { Bergamot, LoadBergamot, TranslationModel } from '../../vendor/bergamot/types';
import { MODEL_NAMES, MODELS, modelSize, type ModelFile, type ModelName } from './models';

export interface Request {
  id: number;
  /** One model, or two that go through English. */
  path: ModelName[];
  /** Left out when only getting ready. */
  text?: string;
}

export type Reply =
  | { kind: 'done'; id: number; text: string }
  | { kind: 'failed'; id: number; message: string }
  /** How many bytes of a model have been downloaded so far. */
  | { kind: 'progress'; model: ModelName; loaded: number };

const reply = (message: Reply) => self.postMessage(message);

const CACHE = 'live-translator/models';
/** Models stay in memory, up to this many. A conversation without English takes four. */
const MOST_LOADED = 4;
const PROGRESS_INTERVAL_MS = 100;

/** Named after its contents, so that a cached file is never out of date. */
const modelUrl = (model: ModelName, kind: string, { sha256 }: ModelFile) =>
  new URL(`${import.meta.env.BASE_URL}models/${model}/${kind}-${sha256.slice(0, 8)}.bin`, self.location.origin).href;

const filesOf = (model: ModelName) =>
  Object.entries(MODELS[model]).map(([kind, file]) => ({ kind, size: file.size, url: modelUrl(model, kind, file) }));

/** Storage may be blocked, and then models are downloaded on every visit. */
const cache = caches.open(CACHE).catch(() => null);

/** Forgets models that a newer version of the app no longer uses. */
cache.then(async (stored) => {
  if (!stored) return;
  const current = new Set(MODEL_NAMES.flatMap((model) => filesOf(model).map(({ url }) => url)));
  for (const request of await stored.keys()) if (!current.has(request.url)) await stored.delete(request);
}).catch(() => {});

const decompress = (data: Blob) =>
  new Response(data.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();

const download = async (url: string, size: number, onBytes: (count: number) => void) => {
  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error(`${response.status} from ${url}`);
  const chunks: BlobPart[] = [];
  const reader = response.body.getReader();
  for (let { done, value } = await reader.read(); !done; { done, value } = await reader.read()) {
    chunks.push(value!);
    onBytes(value!.length);
  }
  const data = new Blob(chunks);
  // Some servers answer with a page when a file is missing.
  if (data.size !== size) throw new Error(`${url} has ${data.size} bytes instead of ${size}`);
  return data;
};

/** Gets a model's files, from the cache or else the network. */
const fetchModel = async (model: ModelName) => {
  const stored = await cache;
  let loaded = 0;
  let reportedAt = 0;
  const onBytes = (count: number) => {
    loaded += count;
    if (performance.now() - reportedAt < PROGRESS_INTERVAL_MS) return;
    reportedAt = performance.now();
    reply({ kind: 'progress', model, loaded });
  };

  const entries = filesOf(model).map(async ({ kind, size, url }) => {
    const hit = await stored?.match(url).catch(() => undefined);
    if (hit) return [kind, await decompress(await hit.blob())] as const;
    const data = await download(url, size, onBytes);
    // There may be no room for it, which only means downloading it again next time.
    await stored?.put(url, new Response(data)).catch(() => {});
    return [kind, await decompress(data)] as const;
  });
  const files = new Map<string, ArrayBuffer>(await Promise.all(entries));
  reply({ kind: 'progress', model, loaded: modelSize(model) });
  return files;
};

const CONFIG = Object.entries({
  'beam-size': 1,
  normalize: '1.0',
  'word-penalty': 0,
  'max-length-break': 128,
  'mini-batch-words': 1024,
  workspace: 128,
  'max-length-factor': '2.0',
  'skip-cost': true,
  'cpu-threads': 0,
  quiet: true,
  'quiet-translation': true,
  'gemm-precision': 'int8shiftAlphaAll',
  alignment: 'soft',
})
  .map(([key, value]) => `${key}: ${value}\n`)
  .join('');

/** The engine drops some of its own errors, which would leave people waiting. This stops the worker instead. */
self.addEventListener('unhandledrejection', ({ reason }) => {
  setTimeout(() => {
    throw reason;
  });
});

/**
 * Modules run in strict mode, where Safari's engine goes wrong when the loader passes calls
 * back to the engine: after a few sentences, translations turn into nonsense. Code made from
 * text doesn't run in strict mode.
 */
const loadBergamot = new Function(`${loaderSource}\nreturn loadBergamot;`)() as LoadBergamot;

const start = async () => {
  const response = await fetch(wasmUrl);
  if (!response.ok) throw new Error(`${response.status} from ${wasmUrl}`);
  const wasmBinary = await response.arrayBuffer();
  const bergamot = await new Promise<Bergamot>((resolve, reject) => {
    const loading = loadBergamot({
      INITIAL_MEMORY: 41_943_040,
      wasmBinary,
      print: () => {},
      onAbort: (reason: unknown) => reject(new Error(String(reason))),
      // `loading` isn't set yet if this is called straight away.
      onRuntimeInitialized: () => queueMicrotask(() => resolve(loading)),
    });
  });
  return { bergamot, service: new bergamot.BlockingService({ cacheSize: 0 }) };
};

let engine: ReturnType<typeof start> | undefined;

const startEngine = () => {
  engine ??= start().catch((error: unknown) => {
    engine = undefined;
    throw error;
  });
  return engine;
};

/** Least recently used first. */
const loadedModels = new Map<ModelName, Promise<TranslationModel>>();

const loadModel = async (name: ModelName) => {
  const [{ bergamot }, files] = await Promise.all([startEngine(), fetchModel(name)]);
  const memory = (data: ArrayBuffer, alignment: number) => {
    const aligned = new bergamot.AlignedMemory(data.byteLength, alignment);
    aligned.getByteArrayView().set(new Uint8Array(data));
    return aligned;
  };
  const vocabs = new bergamot.AlignedMemoryList();
  for (const kind of ['vocab', 'sourceVocab', 'targetVocab']) {
    const vocab = files.get(kind);
    if (vocab) vocabs.push_back(memory(vocab, 64));
  }
  const [from, to] = name.split('-');
  // A list of likely words would make it faster, but it also makes it pick wrong ones more often.
  const shortlist = null;
  return new bergamot.TranslationModel(from, to, CONFIG, memory(files.get('model')!, 256), shortlist, vocabs, null);
};

const getModel = (name: ModelName) => {
  const model = loadedModels.get(name) ?? loadModel(name);
  loadedModels.delete(name);
  loadedModels.set(name, model);
  model.catch(() => loadedModels.delete(name));
  return model;
};

const unloadOldModels = async () => {
  for (const [name, model] of [...loadedModels].slice(0, -MOST_LOADED)) {
    loadedModels.delete(name);
    (await model.catch(() => null))?.delete();
  }
};

const translate = async (path: ModelName[], text: string) => {
  const { bergamot, service } = await startEngine();
  const [first, second] = await Promise.all(path.map(getModel));
  const input = new bergamot.VectorString();
  const options = new bergamot.VectorResponseOptions();
  input.push_back(text);
  options.push_back({ qualityScores: false, alignment: false, html: false });
  const responses = second
    ? service.translateViaPivoting(first, second, input, options)
    : service.translate(first, input, options);
  const translation = responses.get(0).getTranslatedText();
  [input, options, responses].forEach((used) => used.delete());
  return translation;
};

let unanswered = 0;

self.addEventListener('message', async ({ data }: MessageEvent<Request>) => {
  const { id, path, text } = data;
  unanswered++;
  try {
    if (text === undefined) await Promise.all(path.map(getModel));
    reply({ kind: 'done', id, text: text === undefined ? '' : await translate(path, text) });
  } catch (error) {
    reply({ kind: 'failed', id, message: String(error) });
  }
  // Any other request may be about to use the models it asked for.
  if (--unanswered === 0) await unloadOldModels();
});
