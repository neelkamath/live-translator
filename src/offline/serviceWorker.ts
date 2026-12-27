/*
 * Keeps the app's own files, so that it opens without a connection. Languages and speech
 * recognition are kept separately, by modelStore.ts.
 */

/** Filled in by vite.config.ts. */
declare const __FILES__: string[];
declare const __VERSION__: string;

/** TypeScript only knows these with a library that contradicts the one for pages. */
interface LifecycleEvent extends Event {
  waitUntil: (work: Promise<unknown>) => void;
}
interface FetchEvent extends Event {
  request: Request;
  respondWith: (response: Promise<Response>) => void;
}
declare const clients: { claim: () => Promise<void> };

const CACHES = 'live-translator/app/';
const CACHE = CACHES + __VERSION__;
const PAGE = new URL('./', self.location.href).href;
/** The names of the files in here change along with their contents. */
const ASSETS = new URL('assets/', PAGE).href;
/** How long to wait for the latest version of the page before opening the one that was kept. */
const PATIENCE_MS = 2000;

const download = async (url: string) => {
  const response = await fetch(url, { cache: url.startsWith(ASSETS) ? 'default' : 'no-cache' });
  if (!response.ok) throw new Error(`${response.status} from ${url}`);
  return response;
};

const keepFiles = async () => {
  const cache = await caches.open(CACHE);
  await Promise.all(
    [PAGE, ...__FILES__.map((file) => new URL(file, PAGE).href)].map(async (url) => {
      const kept = url.startsWith(ASSETS) ? await caches.match(url) : undefined;
      await cache.put(url, kept ?? (await download(url)));
    }),
  );
};

const forgetOldVersions = async () => {
  const names = await caches.keys();
  await Promise.all(names.filter((name) => name.startsWith(CACHES) && name !== CACHE).map((name) => caches.delete(name)));
};

const openPage = async (request: Request) => {
  const latest = fetch(request);
  const patience = new Promise<undefined>((resolve) => {
    setTimeout(resolve, PATIENCE_MS);
  });
  // Networks that want a login first answer with something else.
  const page = latest.then(
    (response) => (response.ok ? response : undefined),
    () => undefined,
  );
  return (await Promise.race([page, patience])) ?? (await caches.match(PAGE, { cacheName: CACHE })) ?? latest;
};

self.addEventListener('install', (event) => (event as LifecycleEvent).waitUntil(keepFiles()));

// This waits until every page of the version before is closed, as those may still need its files.
self.addEventListener('activate', (event) =>
  (event as LifecycleEvent).waitUntil(forgetOldVersions().then(() => clients.claim())),
);

self.addEventListener('fetch', (event) => {
  const fetching = event as FetchEvent;
  const { request } = fetching;
  const url = request.url.replace(/[?#].*/, '');
  if (request.mode === 'navigate' && url === PAGE) fetching.respondWith(openPage(request));
  // The page can be newer than this, and then its files are in the cache of the next version.
  else if (url.startsWith(ASSETS)) fetching.respondWith(caches.match(url).then((kept) => kept ?? fetch(request)));
});

export {};
