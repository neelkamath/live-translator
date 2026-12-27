import type { Lang } from '../i18n/strings';
import type { Reply, Request } from './engine.worker';
import { modelPath, MODELS, type ModelName } from './models';

/** Models come compressed. Browsers that can't unpack them are also too old for the engine. */
export const canRunOwnTranslator = 'DecompressionStream' in self;

interface Pending {
  resolve: (text: string) => void;
  reject: (error: Error) => void;
}

const pending = new Map<number, Pending>();
/** How many bytes of each model are here. */
const loadedBytes = new Map<ModelName, number>();
const progressListeners = new Set<(model: ModelName) => void>();
let worker: Worker | undefined;
let nextId = 1;

const settle = (id: number) => {
  const request = pending.get(id);
  pending.delete(id);
  return request;
};

const startWorker = () => {
  const started = new Worker(new URL('./engine.worker.ts', import.meta.url), { type: 'module' });
  started.onmessage = ({ data }: MessageEvent<Reply>) => {
    switch (data.kind) {
      case 'done':
        settle(data.id)?.resolve(data.text);
        break;
      case 'failed':
        settle(data.id)?.reject(new Error(data.message));
        break;
      case 'progress':
        loadedBytes.set(data.model, data.loaded);
        progressListeners.forEach((listener) => listener(data.model));
    }
  };
  // It can't be relied on after this, so the next request starts another.
  started.onerror = ({ message }) => {
    started.terminate();
    worker = undefined;
    [...pending.keys()].forEach((id) => settle(id)?.reject(new Error(message || 'The translator stopped')));
  };
  return started;
};

const ask = (request: Omit<Request, 'id'>) =>
  new Promise<string>((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    worker ??= startWorker();
    worker.postMessage({ id, ...request } satisfies Request);
  });

/**
 * A translator that comes with the app, for browsers without one. It runs in this page, so
 * nothing people say is sent anywhere. `onProgress` is called with a fraction, but only if
 * something has to be downloaded.
 */
export const createOwnTranslator = async (from: Lang, to: Lang, onProgress: (progress: number) => void) => {
  const path = modelPath(from, to);
  const total = path.reduce((sum, model) => sum + MODELS[model].size, 0);
  let downloading = false;
  const listener = (model: ModelName) => {
    if (!path.includes(model)) return;
    downloading ||= loadedBytes.get(model)! < MODELS[model].size;
    if (downloading) onProgress(path.reduce((sum, name) => sum + (loadedBytes.get(name) ?? 0), 0) / total);
  };

  progressListeners.add(listener);
  try {
    await ask({ path });
  } finally {
    progressListeners.delete(listener);
  }
  return { translate: (text: string) => ask({ path, text }) };
};
