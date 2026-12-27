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
/** A download that gets nothing for this long has lost its connection, even if nothing says so. */
const PATIENCE_MS = 20_000;

interface Part {
  url: string;
  size: number;
}

/** Like `Promise.all`, except that nothing is still going on when it fails. */
export const allDone = async (work: Promise<unknown>[]) => {
  const failure = (await Promise.allSettled(work)).find((result) => result.status === 'rejected');
  if (failure) throw failure.reason;
};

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

const download = async ({ url, size }: Part, onBytes: (count: number) => void) => {
  const lost = new AbortController();
  const inTime = <T>(work: Promise<T>) => {
    const timer = setTimeout(() => lost.abort(), PATIENCE_MS);
    return work.finally(() => clearTimeout(timer));
  };
  const response = await inTime(fetch(url, { signal: lost.signal }));
  if (!response.ok || !response.body) throw new Error(`${response.status} from ${url}`);
  const chunks: BlobPart[] = [];
  const reader = response.body.getReader();
  for (let { done, value } = await inTime(reader.read()); !done; { done, value } = await inTime(reader.read())) {
    chunks.push(value!);
    onBytes(value!.length);
  }
  const data = new Blob(chunks);
  // Some servers answer with a page when a file is missing.
  if (data.size !== size) throw new Error(`${url} has ${data.size} bytes instead of ${size}`);
  return data;
};

/** A model whose files are downloaded when they are needed, and kept from then on. */
export interface StoredModel {
  size: number;
  /** What its files are for. */
  kinds: string[];
  /** How many bytes would have to be downloaded. */
  missingBytes: () => Promise<number>;
  /**
   * Gets it ready to read, from the cache or else the network. `onLoaded` is told how many bytes
   * are here, but only if something has to be downloaded, and at the end.
   */
  open: (onLoaded: (bytes: number) => void) => Promise<ReadFile>;
}

/** The files of `models`, which `npm run models` provides, are kept in the browser's cache called `cacheName`. */
export const openModelStore = <Name extends string>(cacheName: string, models: Record<Name, ModelFiles>) => {
  /** Storage may be blocked, and then models are downloaded on every visit. */
  const cache = (self.caches?.open(cacheName) ?? Promise.reject()).catch(() => null);

  const isStored = async ({ url }: Part) => Boolean(await (await cache)?.match(url).catch(() => undefined));

  const createModel = (model: string, files: ModelFiles): StoredModel => {
    const size = Object.values(files).reduce((total, file) => total + file.size, 0);
    const parts = Object.entries(files).flatMap(([kind, file]) => partsOf(model, kind, file));

    const open = async (onLoaded: (bytes: number) => void): Promise<ReadFile> => {
      const stored = await cache;
      /** What there was no room for in the cache, which only means downloading it again next time. */
      const unstored = new Map<string, Blob>();
      let loaded = 0;
      let reportedAt = 0;

      const get = async (part: Part) => {
        if (await isStored(part)) {
          loaded += part.size;
          return;
        }
        onLoaded(loaded);
        // The page and its workers may want the same model, and only one of them should download it.
        await navigator.locks.request(part.url, async () => {
          if (await isStored(part)) {
            loaded += part.size;
            onLoaded(loaded);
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
        });
      };

      const waiting = [...parts];
      const getNext = async () => {
        for (let part = waiting.shift(); part; part = waiting.shift()) await get(part);
      };
      // Even if one fails, the others go on, and what they download is kept for next time.
      await allDone(Array.from({ length: PARALLEL_DOWNLOADS }, getNext));
      onLoaded(size);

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

    return {
      size,
      kinds: Object.keys(files),
      missingBytes: async () => {
        const missing = await Promise.all(parts.map(async (part) => ((await isStored(part)) ? 0 : part.size)));
        return missing.reduce((total, bytes) => total + bytes, 0);
      },
      open,
    };
  };

  /** Forgets models that a newer version of the app no longer uses. */
  const forgetOldModels = async () => {
    const stored = await cache;
    if (!stored) return;
    const all = Object.entries<ModelFiles>(models).flatMap(([model, files]) =>
      Object.entries(files).flatMap(([kind, file]) => partsOf(model, kind, file)),
    );
    const current = new Set(all.map(({ url }) => url));
    for (const request of await stored.keys()) if (!current.has(request.url)) await stored.delete(request);
  };
  forgetOldModels().catch(() => {});

  return Object.fromEntries(
    Object.entries<ModelFiles>(models).map(([model, files]) => [model, createModel(model, files)]),
  ) as Record<Name, StoredModel>;
};
