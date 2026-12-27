import type { Lang } from '../i18n/strings';
import type { Transcript } from '../speech/types';

export type Side = 'left' | 'right';

export type PerSide<T> = Record<Side, T>;

export const otherSide = (side: Side): Side => (side === 'left' ? 'right' : 'left');

export interface Translation {
  lang: Lang;
  text: string;
}

export interface Message {
  id: number;
  side: Side;
  /** What someone typed or said. */
  text: string;
  /** The language of `text`. It stays the same when that side changes language later. */
  lang: Lang;
  /** What was heard if it was the other person speaking. */
  otherwise?: Transcript;
  /** Kept so that reopening the conversation shows what people saw, without translating again. */
  translation?: Translation;
  sentAt: number;
  edited?: boolean;
}

export interface Conversation {
  id: number;
  /** When the first message was sent. */
  startedAt: number;
  langs: PerSide<Lang>;
  messages: Message[];
}

/** What is being heard right now. */
export interface Utterance {
  id: number;
  /** Everything heard so far, likeliest language first. */
  transcripts: Transcript[];
}

export interface Listening {
  id: number;
  /** Who might speak. With both, listening carries on from one speaker to the next. */
  who: Side | 'both';
  /** The one being listened to, when a browser can't listen for both at once. */
  turn: Side | null;
  /** How much of what listening needs has been downloaded, from 0 to 1. Null when nothing is missing. */
  download: number | null;
  /** Stopping, once the last words are in. */
  finishing: boolean;
}
