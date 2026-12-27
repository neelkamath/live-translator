import { useEffect, useSyncExternalStore } from 'react';
import { LANGS, type Lang } from '../i18n/strings';
import { keepScreenOn } from '../keepScreenOn';
import { allDone, type StoredModel } from '../modelStore';
import { canListen } from '../speech/listen';
import { SPEECH_MODEL } from '../speech/models';
import { modelPath, MODELS } from '../translation/models';

/** Whether a language works without a connection. */
export type Download =
  | { status: 'missing'; bytes: number }
  /** `progress` runs from 0 to 1. */
  | { status: 'downloading'; progress: number }
  | { status: 'failed' }
  | { status: 'done' };

type Downloads = Partial<Record<Lang, Download>>;

let downloads: Downloads = {};
const listeners = new Set<() => void>();

const setDownload = (lang: Lang, download: Download) => {
  downloads = { ...downloads, [lang]: download };
  listeners.forEach((listener) => listener());
};

/** Every translation goes to or from English, so with these, a language works with all others that have theirs. */
const modelsFor = (lang: Lang): StoredModel[] => [
  ...(lang === 'en' ? [] : [...modelPath(lang, 'en'), ...modelPath('en', lang)].map((name) => MODELS[name])),
  ...(canListen ? [SPEECH_MODEL] : []),
];

const sum = (numbers: Iterable<number>) => [...numbers].reduce((total, number) => total + number, 0);

const missingBytes = async (lang: Lang) =>
  sum(await Promise.all(modelsFor(lang).map((model) => model.missingBytes())));

/** Finds out what is here already, as using a language downloads it too. */
const refresh = () =>
  LANGS.forEach(async (lang) => {
    const bytes = await missingBytes(lang);
    const status = downloads[lang]?.status;
    if (!bytes && status !== 'downloading') setDownload(lang, { status: 'done' });
    if (bytes && status !== 'downloading' && status !== 'failed') setDownload(lang, { status: 'missing', bytes });
  });

/** Downloads all that a language needs. After a failure, this carries on from where it stopped. */
export const downloadLanguage = async (lang: Lang) => {
  if (downloads[lang]?.status === 'downloading') return;
  setDownload(lang, { status: 'downloading', progress: 0 });
  const letScreenOff = keepScreenOn();
  // Browsers may otherwise clear it when they run low on room.
  navigator.storage?.persist?.().catch(() => {});
  try {
    const needed = await Promise.all(
      modelsFor(lang).map(async (model) => ({ model, missing: await model.missingBytes() })),
    );
    const total = sum(needed.map(({ missing }) => missing));
    const left = new Map(needed.map(({ model, missing }) => [model, missing]));
    await allDone(
      needed.map(({ model }) =>
        model.open((loaded) => {
          left.set(model, model.size - loaded);
          setDownload(lang, { status: 'downloading', progress: 1 - sum(left.values()) / (total || 1) });
        }),
      ),
    );
  } catch (error) {
    console.error(error);
  }
  letScreenOff();
  // It may also have come through without there being any room to keep it.
  setDownload(lang, (await missingBytes(lang)) ? { status: 'failed' } : { status: 'done' });
  refresh();
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** The languages' downloads. One that is left out isn't known yet. */
export const useDownloads = () => {
  useEffect(refresh, []);
  return useSyncExternalStore(subscribe, () => downloads);
};
