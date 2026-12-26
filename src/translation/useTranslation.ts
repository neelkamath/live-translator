import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { Lang } from '../i18n/strings';
import { currentWait, subscribeToWaits, translate, UnavailableError } from './translator';

export type Translation =
  | { status: 'loading' }
  /** The languages are being downloaded. `progress` runs from 0 to 1. */
  | { status: 'downloading'; progress: number }
  /** The browser won't start until someone presses something. Call `start` during a press. */
  | { status: 'needsPress'; start: () => void }
  | { status: 'done'; text: string }
  /** This browser can't translate between these languages. */
  | { status: 'unavailable' }
  | { status: 'failed'; retry: () => void };

type Outcome = 'done' | 'unavailable' | 'failed';

/** Translations made so far, so that reopening or redrawing a message never repeats one. */
const finished = new Map<string, string>();
const pending = new Map<string, Promise<void>>();

const translationKey = (text: string, from: Lang, to: Lang) => JSON.stringify([from, to, text]);

const translateOnce = (key: string, text: string, from: Lang, to: Lang) => {
  let promise = pending.get(key);
  if (!promise) {
    promise = translate(text, from, to)
      .then((translation) => {
        finished.set(key, translation);
      })
      .finally(() => pending.delete(key));
    pending.set(key, promise);
  }
  return promise;
};

/** The translation of `text`: the `saved` one if there is one, otherwise made on this device. */
export const useTranslation = (text: string, from: Lang, to: Lang, saved?: string): Translation => {
  const key = translationKey(text, from, to);
  const [settled, setSettled] = useState<{ key: string; outcome: Outcome } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const wait = useSyncExternalStore(subscribeToWaits, () => currentWait(from, to));

  useEffect(() => {
    if (from === to || saved !== undefined || finished.has(key)) return;
    let ignore = false;
    const settle = (outcome: Outcome) => {
      if (!ignore) setSettled({ key, outcome });
    };
    translateOnce(key, text, from, to).then(
      () => settle('done'),
      (error: unknown) => settle(error instanceof UnavailableError ? 'unavailable' : 'failed'),
    );
    return () => {
      ignore = true;
    };
  }, [key, text, from, to, saved, attempt]);

  if (from === to) return { status: 'done', text };
  const translation = saved ?? finished.get(key);
  if (translation !== undefined) return { status: 'done', text: translation };
  if (settled?.key !== key || settled.outcome === 'done') {
    if (wait?.kind === 'download') return { status: 'downloading', progress: wait.progress };
    if (wait?.kind === 'press') return { status: 'needsPress', start: wait.resume };
    return { status: 'loading' };
  }
  if (settled.outcome === 'unavailable') return { status: 'unavailable' };
  return {
    status: 'failed',
    retry: () => {
      setSettled(null);
      setAttempt((count) => count + 1);
    },
  };
};

/**
 * The translation of `text` while it is still being said. It lags behind rather than going
 * blank: each new text is translated once the one before is done.
 */
export const useLiveTranslation = (text: string, from: Lang, to: Lang) => {
  const [translated, setTranslated] = useState({ text: '', translation: '' });
  const busy = useRef(false);

  useEffect(() => {
    if (busy.current || text === translated.text) return;
    busy.current = true;
    const key = translationKey(text, from, to);
    const done = () => {
      busy.current = false;
      setTranslated((last) => ({ text, translation: finished.get(key) ?? last.translation }));
    };
    translateOnce(key, text, from, to).then(done, done);
  }, [text, translated, from, to]);

  return translated.translation;
};
