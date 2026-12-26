import { capitalize } from '../i18n/format';
import type { Lang } from '../i18n/strings';

/** What was heard, if it was said in `lang`. */
export interface Transcript {
  lang: Lang;
  text: string;
}

export type StopReason = 'finished' | 'silence' | 'blocked' | 'noMicrophone' | 'unsupported' | 'failed';

interface Options {
  /** The languages that might be spoken. */
  langs: Lang[];
  /** Stop after the first thing someone says. */
  once: boolean;
  /** Called when listening starts for these languages. All of them at once, where the browser can. */
  onTurn: (langs: Lang[]) => void;
  /** Called with everything said so far as someone speaks, likeliest language first. */
  onHearing: (transcripts: Transcript[]) => void;
  /** Called when someone has finished saying something. */
  onHeard: (transcripts: Transcript[]) => void;
  /** Called once, unless listening is cancelled. */
  onStop: (reason: StopReason) => void;
}

const LOCALES: Record<Lang, string> = {
  en: 'en-US',
  es: 'es-ES',
  fr: 'fr-FR',
  pt: 'pt-BR',
  de: 'de-DE',
  it: 'it-IT',
  zh: 'zh-CN',
  ja: 'ja-JP',
  ar: 'ar-SA',
};

/** A pause this long means that someone has finished. */
const PAUSE_MS = 1500;
/** How long to wait for someone to start speaking before giving up. */
const PATIENCE_MS = { once: 10_000, ongoing: 30_000 };
/** How long to listen for one language when they have to take turns. */
const TURN_MS = 6000;
/** How long to wait for the last words after stopping. */
const LAST_WORDS_MS = 2000;
/** How long browsers get to say that a recognizer has ended. Safari doesn't always say. */
const END_MS = 500;
/** The least time between starts, for recognizers that give up at once. */
const RESTART_MS = 1000;
/** Recognizers that are sure of a word within this time of each other count as equally quick. */
const NEAR_TIE_MS = 200;

const Recognition = window.SpeechRecognition ?? window.webkitSpeechRecognition;

/**
 * Browsers allow one recognizer on the microphone, but several on audio tracks. Nothing says
 * whether a browser takes tracks. Those that do also have `available`; phones have neither.
 */
const takesTracks = Recognition !== undefined && 'available' in Recognition;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

class ListeningError extends Error {
  constructor(readonly reason: StopReason) {
    super(reason);
  }
}

const RECOGNITION_ERRORS: Partial<Record<SpeechRecognitionErrorCode, StopReason>> = {
  'not-allowed': 'blocked',
  'audio-capture': 'noMicrophone',
  'service-not-allowed': 'unsupported',
  'language-not-supported': 'unsupported',
  network: 'failed',
};

const openMicrophone = async () => {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    return stream.getAudioTracks()[0];
  } catch (error) {
    const refused = error instanceof DOMException && error.name === 'NotAllowedError';
    throw new ListeningError(refused ? 'blocked' : 'noMicrophone');
  }
};

interface Recognizer {
  lang: Lang;
  recognition: SpeechRecognition;
  text: string;
  /** How sure it is of the text, from 0 to 1. */
  confidence: number;
  /** When it was first sure of a word. */
  sureAt: number;
}

/** Chrome puts spaces between the parts of what it heard, and Safari doesn't. */
const joinParts = (parts: string[], lang: Lang) =>
  parts
    .map((part) => part.trim())
    .filter(Boolean)
    .join(lang === 'zh' || lang === 'ja' ? '' : ' ');

/** How much a recognizer understood. Chinese and Japanese say more with each character. */
const understood = ({ lang, text, confidence }: Recognizer) =>
  Array.from(text).length * confidence * (lang === 'zh' || lang === 'ja' ? 2 : 1);

const isClearlyFirst = (a: Recognizer, b: Recognizer) => b.sureAt - a.sureAt > NEAR_TIE_MS;

/**
 * Sorts the recognizer for the language being spoken first. Each hears words of its own
 * language, whatever is said, and may well end up confident. The right one tends to be the
 * first to be sure of a word, and after a near tie, the one that understood more.
 */
const byLikelihood = (a: Recognizer, b: Recognizer) => {
  if (isClearlyFirst(a, b)) return -1;
  if (isClearlyFirst(b, a)) return 1;
  return understood(b) - understood(a);
};

/** Listens for one thing said in any of `langs`, with a recognizer for each. */
const hear = (
  langs: Lang[],
  track: MediaStreamTrack | undefined,
  patience: number,
  onHearing: Options['onHearing'],
) => {
  const recognizers = langs.map(
    (lang): Recognizer => ({ lang, recognition: new Recognition(), text: '', confidence: 0, sureAt: Infinity }),
  );
  let timer: ReturnType<typeof setTimeout>;
  let stopping = false;
  let lastSaid = '';

  const transcripts = () =>
    recognizers
      .filter(({ text }) => text)
      .sort(byLikelihood)
      .map(({ lang, text }) => ({ lang, text }));

  const abort = () => recognizers.forEach(({ recognition }) => recognition.abort());

  let giveUp: () => void;
  const gaveUp = new Promise<void>((resolve) => {
    giveUp = resolve;
  });

  const finish = () => {
    if (stopping) return;
    stopping = true;
    clearTimeout(timer);
    timer = setTimeout(() => {
      abort();
      timer = setTimeout(giveUp, END_MS);
    }, LAST_WORDS_MS);
    recognizers.forEach(({ recognition }) => recognition.stop());
  };

  const listenWith = (recognizer: Recognizer) =>
    new Promise<void>((resolve, reject) => {
      const { recognition, lang } = recognizer;
      recognition.lang = LOCALES[lang];
      recognition.interimResults = true;
      recognition.continuous = track !== undefined;
      recognition.onresult = ({ results }) => {
        const parts = Array.from(results, (result) => result[0]);
        const heard = joinParts(
          parts.map(({ transcript }) => transcript),
          lang,
        );
        recognizer.text = capitalize(heard, lang);
        recognizer.confidence =
          parts.reduce((sum, { transcript, confidence }) => sum + transcript.length * confidence, 0) /
          (heard.length || 1);
        if (parts.some(({ confidence }) => confidence > 0.5)) {
          recognizer.sureAt = Math.min(recognizer.sureAt, performance.now());
        }
        const said = transcripts()[0]?.text ?? '';
        // The recognizer for the wrong language keeps changing its mind long after the last word.
        if (said !== lastSaid && !stopping) {
          lastSaid = said;
          clearTimeout(timer);
          timer = setTimeout(finish, PAUSE_MS);
        }
        // Until one is sure, there is no telling who is speaking.
        if (langs.length === 1 || recognizers.some(({ sureAt }) => sureAt < Infinity)) onHearing(transcripts());
      };
      recognition.onerror = ({ error }) => {
        const reason = RECOGNITION_ERRORS[error];
        if (reason) reject(new ListeningError(reason));
      };
      recognition.onend = () => {
        resolve();
        // The others can take seconds longer to settle on words that were never said.
        const others = recognizers.filter((other) => other !== recognizer);
        if (stopping && recognizer.text && others.every((other) => isClearlyFirst(recognizer, other))) abort();
      };
      if (track) recognition.start(track);
      else recognition.start();
    });

  timer = setTimeout(finish, patience);
  const heard = Promise.race([Promise.all(recognizers.map(listenWith)), gaveUp])
    .then(transcripts)
    .finally(() => {
      clearTimeout(timer);
      abort();
    });
  return { heard, finish, abort };
};

/** Listens until it is told to stop, nobody speaks for a while, or something goes wrong. */
export const listen = ({ langs, once, onTurn, onHearing, onHeard, onStop }: Options) => {
  let finishing = false;
  let cancelled = false;
  let track: MediaStreamTrack | undefined;
  let hearing: ReturnType<typeof hear> | undefined;

  const run = async (): Promise<StopReason> => {
    if (!Recognition || !window.isSecureContext) return 'unsupported';
    if (takesTracks) track = await openMicrophone();
    const patience = once ? PATIENCE_MS.once : PATIENCE_MS.ongoing;
    let quietSince = performance.now();

    for (let turn = 0; !finishing && !cancelled; turn++) {
      const startedAt = performance.now();
      const patienceLeft = quietSince + patience - startedAt;
      if (patienceLeft <= 0) return 'silence';
      const takeTurns = !track && langs.length > 1;
      const turnLangs = takeTurns ? [langs[turn % langs.length]] : langs;
      onTurn(turnLangs);
      hearing = hear(turnLangs, track, takeTurns ? Math.min(TURN_MS, patienceLeft) : patienceLeft, (transcripts) => {
        if (!cancelled) onHearing(transcripts);
      });
      const transcripts = await hearing.heard;
      if (cancelled) break;
      if (!transcripts.length) {
        await sleep(startedAt + RESTART_MS - performance.now());
        continue;
      }
      onHeard(transcripts);
      if (once) break;
      quietSince = performance.now();
    }
    return 'finished';
  };

  run()
    .catch((error: unknown) => (error instanceof ListeningError ? error.reason : 'failed'))
    .then((reason) => {
      track?.stop();
      if (!cancelled) onStop(reason);
    });

  return {
    /** Stops, but waits for the last words first. */
    finish: () => {
      finishing = true;
      hearing?.finish();
    },
    /** Stops at once. Nothing is called after this. */
    cancel: () => {
      cancelled = true;
      track?.stop();
      hearing?.abort();
    },
  };
};
