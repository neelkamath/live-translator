import type { Lang } from '../i18n/strings';

/** What was heard, if it was said in `lang`. */
export interface Transcript {
  lang: Lang;
  text: string;
}

export type StopReason = 'finished' | 'silence' | 'blocked' | 'noMicrophone' | 'unsupported' | 'failed';

export interface ListenOptions {
  /** The languages that might be spoken. */
  langs: Lang[];
  /** Stop after the first thing someone says. */
  once: boolean;
  /** Called with a fraction while something has to be downloaded first. */
  onDownload: (progress: number) => void;
  /** Called when listening starts for these languages. All of them at once, where the browser can. */
  onTurn: (langs: Lang[]) => void;
  /** Called with everything said so far as someone speaks, likeliest language first. */
  onHearing: (transcripts: Transcript[]) => void;
  /** Called when someone has finished saying something. */
  onHeard: (transcripts: Transcript[]) => void;
  /** Called once, unless listening is cancelled. */
  onStop: (reason: StopReason) => void;
}

export interface Listener {
  /** Stops, but waits for the last words first. */
  finish: () => void;
  /** Stops at once. Nothing is called after this. */
  cancel: () => void;
}
