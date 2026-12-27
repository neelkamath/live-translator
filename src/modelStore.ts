export interface ModelFile {
  size: number;
  sha256: string;
}

/** Files by what they are for, such as `vocab`. */
export type ModelFiles = Record<string, ModelFile>;

/** Gets one of a model's files. Large ones take a lot of a phone's memory, so only when needed. */
export type ReadFile = (kind: string) => Promise<Uint8Array<ArrayBuffer>>;

/** Large files come in parts, so that a lost connection doesn't mean starting over. */
const PART_SIZE = 32 * 1024 * 1024;
const PARALLEL_DOWNLOADS = 3;
const PROGRESS_INTERVAL_MS = 100;

interface Part {
  url: string;
  size: number;
}

/** Named after the contents, so that a cached file is never out of date. */
const partsOf = (model: string, kind: string, { size, sha256 }: ModelFile): Part[] => {
  const count = Math.ceil(size / PART_SIZE);
  return Array.from({ length: count }, (_, part) => {
    const name = `${kind}-${sha256.slice(0, 8)}${count > 1 ? `.${part}` : ''}.bin`;
    return {
      url: new URL(`${import.meta.env.BASE_URL}models/${model}/${name}`, self.location.origin).href,
      size: Math.min(PART_SIZE, size - part * PART_SIZE),
    };
  });
};

const allParts = (model: string, files: ModelFiles) =>
  Object.entries(files).flatMap(([kind, file]) => partsOf(model, kind, file));

export const totalSize = (files: ModelFiles) => Object.values(files).reduce((total, { size }) => total + size, 0);

const download = async ({ url, size }: Part, onBytes: (count: number) => void) => {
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

/** Downloads the files of `models`, which `npm run models` provides, and keeps them in the browser's cache. */
export const openModelStore = <Name extends string>(cacheName: string, models: Record<Name, ModelFiles>) => {
  /** Storage may be blocked, and then models are downloaded on every visit. */
  const cache = caches.open(cacheName).catch(() => null);

  /** Forgets models that a newer version of the app no longer uses. */
  cache.then(async (stored) => {
    if (!stored) return;
    const all = Object.entries<ModelFiles>(models).flatMap(([model, files]) => allParts(model, files));
    const current = new Set(all.map(({ url }) => url));
    for (const request of await stored.keys()) if (!current.has(request.url)) await stored.delete(request);
  }).catch(() => {});

  /**
   * Gets a model ready to read, from the cache or else the network. `onLoaded` is told how many
   * bytes are here, but only while downloading, and at the end.
   */
  return async (model: Name, onLoaded: (bytes: number) => void): Promise<ReadFile> => {
    const files = models[model];
    const stored = await cache;
    /** What there was no room for in the cache, which only means downloading it again next time. */
    const unstored = new Map<string, Blob>();
    let loaded = 0;
    let reportedAt = 0;

    const get = async (part: Part) => {
      if (await stored?.match(part.url).catch(() => undefined)) {
        loaded += part.size;
        return;
      }
      const data = await download(part, (count) => {
        loaded += count;
        if (performance.now() - reportedAt < PROGRESS_INTERVAL_MS) return;
        reportedAt = performance.now();
        onLoaded(loaded);
      });
      if (!stored) unstored.set(part.url, data);
      else await stored.put(part.url, new Response(data)).catch(() => unstored.set(part.url, data));
    };

    const waiting = allParts(model, files);
    const getNext = async () => {
      for (let part = waiting.shift(); part; part = waiting.shift()) await get(part);
    };
    await Promise.all(Array.from({ length: PARALLEL_DOWNLOADS }, getNext));
    onLoaded(totalSize(files));

    return async (kind) => {
      const file = files[kind];
      const bytes = new Uint8Array(file.size);
      let at = 0;
      for (const { url, size } of partsOf(model, kind, file)) {
        const data = unstored.get(url) ?? (await stored?.match(url));
        if (!data) throw new Error(`${url} is gone from the cache`);
        bytes.set(new Uint8Array(await data.arrayBuffer()), at);
        at += size;
      }
      return bytes;
    };
  };
};
