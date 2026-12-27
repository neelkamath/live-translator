import type { Lang } from '../i18n/strings';
import { modelPath, MODELS } from './models';
import { canRunOwnTranslator, createOwnTranslator } from './ownTranslator';

/** Thrown when this browser can't translate between two languages at all. */
export class UnavailableError extends Error {}

/** Some browsers offer the Translator API with nothing behind it, and never answer. */
const ANSWER_TIMEOUT_MS = 3000;

/** Either the browser's or the app's own. */
type AnyTranslator = Pick<Translator, 'translate'>;

const translators = new Map<string, Promise<AnyTranslator>>();

/** What a pair of languages is waiting for before it can be used. */
type Wait =
  /** `progress` runs from 0 to 1. */
  | { kind: 'download'; progress: number }
  /** The browser wants a press for this pair. Call `resume` during one. */
  | { kind: 'press'; resume: () => void };

const waits = new Map<string, Wait>();
const listeners = new Set<() => void>();

const pairKey = (from: Lang, to: Lang) => `${from}>${to}`;

const setWait = (pair: string, wait: Wait | null) => {
  if (wait) waits.set(pair, wait);
  else waits.delete(pair);
  listeners.forEach((listener) => listener());
};

export const currentWait = (from: Lang, to: Lang) => waits.get(pairKey(from, to));

export const subscribeToWaits = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const isInBrowser = async (languages: TranslatorCreateCoreOptions) => {
  if (!('Translator' in self)) return false;
  const noAnswer = new Promise<'unavailable'>((resolve) => {
    setTimeout(() => resolve('unavailable'), ANSWER_TIMEOUT_MS);
  });
  return (await Promise.race([Translator.availability(languages), noAnswer])) !== 'unavailable';
};

const isError = (error: unknown, name: string) => error instanceof DOMException && error.name === name;

/** Translators run lines together, so each is translated by itself to keep the line breaks. */
const translateLines = async (translator: AnyTranslator, text: string) => {
  const lines = text.split('\n').map((line) => (line.trim() ? translator.translate(line) : line));
  return (await Promise.all(lines)).join('\n');
};

/** The browser's own translator, or null if it has none for these languages. */
const createBrowserTranslator = async (from: Lang, to: Lang, onProgress: (progress: number) => void) => {
  const languages = { sourceLanguage: from, targetLanguage: to };
  if (!(await isInBrowser(languages))) return null;

  const pair = pairKey(from, to);
  const create = () =>
    Translator.create({
      ...languages,
      monitor: (monitor) => monitor.addEventListener('downloadprogress', ({ loaded }) => onProgress(loaded)),
    });

  try {
    return await create().catch((error: unknown) => {
      if (!isError(error, 'NotAllowedError')) throw error;
      return new Promise<Translator>((resolve) => {
        setWait(pair, {
          kind: 'press',
          resume: () => {
            setWait(pair, null);
            resolve(create());
          },
        });
      });
    });
  } catch (error) {
    if (isError(error, 'NotSupportedError')) return null;
    throw error;
  }
};

/** Whether the app's own translator can start at once, even without a connection. */
const isOwnDownloaded = async (from: Lang, to: Lang) => {
  const missing = await Promise.all(modelPath(from, to).map((name) => MODELS[name].missingBytes()));
  return canRunOwnTranslator && missing.every((bytes) => bytes === 0);
};

const createTranslator = async (from: Lang, to: Lang): Promise<AnyTranslator> => {
  const pair = pairKey(from, to);
  const onProgress = (progress: number) => {
    // Browsers report 0 and then 1 for languages that are already here.
    setWait(pair, progress > 0 && progress < 1 ? { kind: 'download', progress } : null);
  };
  try {
    const translator = (await isOwnDownloaded(from, to)) ? null : await createBrowserTranslator(from, to, onProgress);
    if (translator) return translator;
    if (!canRunOwnTranslator) throw new UnavailableError();
    return await createOwnTranslator(from, to, onProgress);
  } finally {
    setWait(pair, null);
  }
};

const getTranslator = (from: Lang, to: Lang) => {
  const pair = pairKey(from, to);
  const translator = translators.get(pair) ?? createTranslator(from, to);
  translators.set(pair, translator);
  return translator;
};

/**
 * Gets a pair ready before there is anything to translate. Call it during a press, since by
 * the time someone has finished speaking, the press that began it no longer counts.
 */
export const prepareTranslation = (from: Lang, to: Lang) => {
  const wait = currentWait(from, to);
  if (wait?.kind === 'press') wait.resume();
  else
    getTranslator(from, to).catch(() => {
      // A message in this language will try again and show what is wrong.
      translators.delete(pairKey(from, to));
    });
};

/**
 * Translates on this device, with the browser's translator if it has one, and the app's own if
 * not or if its languages are already here. The first use of a pair may download its languages.
 * For their own translators, browsers want a click or key press for each new pair, and one press
 * covers only one pair, so this may wait for another. `currentWait` tells what it is waiting for.
 */
export const translate = async (text: string, from: Lang, to: Lang) => {
  const pair = pairKey(from, to);
  const translator = getTranslator(from, to);
  try {
    return await translateLines(await translator, text);
  } catch (error) {
    // Start afresh next time, in case the translator itself is what broke.
    if (translators.get(pair) === translator) translators.delete(pair);
    throw error;
  }
};
