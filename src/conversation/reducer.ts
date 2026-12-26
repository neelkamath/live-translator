import type { Lang } from '../i18n/strings';
import type { StopReason, Transcript } from '../speech/listen';
import type { LastOpen } from './storage';
import {
  otherSide,
  type Conversation,
  type Listening,
  type Message,
  type PerSide,
  type Side,
  type Translation,
  type Utterance,
} from './types';

/** The open text field. */
export type Field = { kind: 'edit'; messageId: number } | { kind: 'compose'; side: Side };

/** What covers the conversation. An open field stays open underneath. */
export type Overlay = { kind: 'pickLanguage'; side: Side } | { kind: 'history' };

export interface State {
  /** The open conversation. */
  current: Conversation;
  /** The other conversations. */
  saved: Conversation[];
  field: Field | null;
  overlay: Overlay | null;
  live: Utterance | null;
  listening: Listening | null;
  /** Why listening last stopped, when people should know. */
  notice: Exclude<StopReason, 'finished'> | null;
  nextId: number;
}

export type Action =
  | { type: 'toggleListening' }
  | { type: 'talk'; side: Side }
  /** These come from the microphone. `id` tells which listening they belong to. */
  | { type: 'turn'; id: number; langs: Lang[] }
  | { type: 'hearing'; id: number; transcripts: Transcript[] }
  | { type: 'heard'; id: number; transcripts: Transcript[] }
  | { type: 'stopped'; id: number; reason: StopReason }
  | { type: 'openField'; field: Field }
  | { type: 'closeField' }
  | { type: 'openOverlay'; overlay: Overlay }
  | { type: 'closeOverlay' }
  | { type: 'send'; side: Side; text: string }
  | { type: 'saveEdit'; message: Message; text: string }
  | { type: 'switchSide'; message: Message }
  | { type: 'translated'; message: Message; translation: Translation }
  | { type: 'chooseLanguage'; side: Side; lang: Lang }
  | { type: 'startNew' }
  | { type: 'openConversation'; id: number }
  | { type: 'deleteConversation'; id: number }
  | { type: 'restored'; conversations: Conversation[] }
  /** Another tab saved something. These are all the conversations there are now. */
  | { type: 'savedElsewhere'; conversations: Conversation[] };

export interface Env {
  now: number;
}

/** Ids come from the time, as other tabs also start conversations. */
const emptyConversation = (langs: PerSide<Lang>, { now }: Env): Conversation => ({
  id: now,
  startedAt: now,
  langs,
  messages: [],
});

const nextIdAfter = (conversations: Conversation[]) =>
  conversations.flatMap(({ messages }) => messages).reduce((highest, { id }) => Math.max(highest, id), 0) + 1;

/** Picks up where people left off. */
export const initialState = (conversations: Conversation[], lastOpen: LastOpen | null, env: Env): State => {
  const current =
    conversations.find(({ id }) => id === lastOpen?.id) ??
    emptyConversation(lastOpen?.langs ?? { left: 'es', right: 'en' }, env);
  return {
    current,
    saved: conversations.filter((conversation) => conversation !== current),
    field: null,
    overlay: null,
    live: null,
    listening: null,
    notice: null,
    nextId: nextIdAfter(conversations),
  };
};

/** Every conversation that has messages, newest first. */
export const allConversations = ({ current, saved }: State) =>
  [...saved, ...(current.messages.length ? [current] : [])].sort((a, b) => b.startedAt - a.startedAt);

/** Listening to both people holds while someone is typing, choosing or browsing. */
export const isPaused = ({ field, overlay }: State) => field !== null || overlay !== null;

export const isListeningToBoth = ({ listening }: State) => listening?.who === 'both' && !listening.finishing;

/** The side being heard or waited for. */
export const speakingSide = ({ listening, live, current }: State): Side | null => {
  if (!listening || listening.finishing) return null;
  if (listening.who !== 'both') return listening.who;
  return live ? sideOf(live.transcripts[0].lang, current.langs) : listening.turn;
};

/** The two sides never share a language. */
export const sideOf = (lang: Lang, langs: PerSide<Lang>): Side => (langs.left === lang ? 'left' : 'right');

const updateMessage = (state: State, id: number, change: (message: Message) => Message): State => ({
  ...state,
  current: {
    ...state.current,
    messages: state.current.messages.map((message) => (message.id === id ? change(message) : message)),
  },
});

const addMessage = (state: State, message: Message): State => {
  const { current } = state;
  const { messages } = current;
  return {
    ...state,
    current: {
      ...current,
      startedAt: messages.length ? current.startedAt : message.sentAt,
      messages: [...messages, message],
    },
  };
};

const addHeard = (state: State, id: number, [likeliest, otherwise]: Transcript[], env: Env): State =>
  addMessage(
    { ...state, live: null },
    {
      id,
      side: sideOf(likeliest.lang, state.current.langs),
      ...likeliest,
      otherwise,
      sentAt: env.now,
    },
  );

/** Keeps whatever is being heard as a message. */
const finishUtterance = (state: State, env: Env): State =>
  state.live ? addHeard(state, state.live.id, state.live.transcripts, env) : state;

const stopListening = (state: State, env: Env): State => ({
  ...finishUtterance(state, env),
  listening: null,
  notice: null,
});

const startListening = (state: State, who: Listening['who'], env: Env): State => ({
  ...stopListening(state, env),
  field: null,
  listening: { id: state.nextId, who, turn: null, finishing: false },
  nextId: state.nextId + 1,
});

/** Listening to both people carries on afterwards, but listening to one doesn't. */
const pauseListening = (state: State, env: Env): State => {
  const { listening } = state;
  if (listening?.who === 'both' && !listening.finishing) return finishUtterance(state, env);
  return stopListening(state, env);
};

const toggle = (state: State, who: Listening['who'], env: Env): State => {
  const { listening } = state;
  if (listening?.who !== who || listening.finishing) return startListening(state, who, env);
  // While paused, nothing is being heard, so there are no last words to wait for.
  if (isPaused(state)) return { ...stopListening(state, env), field: null };
  return { ...state, listening: { ...listening, finishing: true } };
};

/** Whether news from the microphone still counts. */
const isCurrent = (state: State, id: number): state is State & { listening: Listening } =>
  state.listening?.id === id && !isPaused(state);

export const reduce = (state: State, action: Action, env: Env): State => {
  switch (action.type) {
    case 'toggleListening':
      return toggle(state, 'both', env);

    case 'talk':
      return toggle(state, action.side, env);

    case 'turn': {
      if (!isCurrent(state, action.id)) return state;
      const [lang, ...others] = action.langs;
      const turn = others.length ? null : sideOf(lang, state.current.langs);
      return { ...state, listening: { ...state.listening, turn } };
    }

    case 'hearing': {
      if (!isCurrent(state, action.id)) return state;
      const live = { id: state.live?.id ?? state.nextId, transcripts: action.transcripts };
      return { ...state, live, nextId: state.live ? state.nextId : state.nextId + 1 };
    }

    case 'heard': {
      if (!isCurrent(state, action.id)) return state;
      if (state.live) return addHeard(state, state.live.id, action.transcripts, env);
      return addHeard({ ...state, nextId: state.nextId + 1 }, state.nextId, action.transcripts, env);
    }

    case 'stopped': {
      if (!isCurrent(state, action.id)) return state;
      return { ...stopListening(state, env), notice: action.reason === 'finished' ? null : action.reason };
    }

    case 'openField':
      return { ...pauseListening(state, env), field: action.field };

    case 'closeField':
      return { ...state, field: null };

    case 'openOverlay':
      return { ...pauseListening(state, env), overlay: action.overlay };

    case 'closeOverlay':
      return { ...state, overlay: null };

    case 'send': {
      const text = action.text.trim();
      if (!text) return state;
      const { side } = action;
      const lang = state.current.langs[side];
      const added = addMessage(state, { id: state.nextId, side, text, lang, sentAt: env.now });
      return { ...added, nextId: state.nextId + 1, field: null };
    }

    case 'saveEdit': {
      const text = action.text.trim();
      if (!text) return state;
      const { message } = action;
      const { langs } = state.current;
      const closed = { ...state, field: null };
      if (text === message.text) return closed;
      return updateMessage(closed, message.id, (old) => ({
        ...old,
        text,
        lang: langs[old.side],
        otherwise: undefined,
        translation: undefined,
        edited: true,
      }));
    }

    case 'switchSide':
      return updateMessage(state, action.message.id, (old) => {
        const side = otherSide(old.side);
        // The other person said it, so it must have been in their language.
        const lang = state.current.langs[side];
        const { text, otherwise } = old;
        const moved = { ...old, side, translation: undefined };
        if (otherwise?.lang !== lang) return { ...moved, lang, otherwise: undefined };
        return { ...moved, ...otherwise, otherwise: { lang: old.lang, text } };
      });

    case 'translated':
      // A message that has changed since needs another translation.
      return updateMessage(state, action.message.id, (old) =>
        old === action.message ? { ...old, translation: action.translation } : old,
      );

    case 'chooseLanguage': {
      const { side, lang } = action;
      const { langs } = state.current;
      const other = otherSide(side);
      // Picking the other person's language swaps the two.
      const otherLang = langs[other] === lang ? langs[side] : langs[other];
      return {
        ...state,
        field: state.field?.kind === 'edit' ? null : state.field,
        overlay: null,
        current: { ...state.current, langs: { ...langs, [side]: lang, [other]: otherLang } },
      };
    }

    case 'startNew': {
      const stopped = stopListening(state, env);
      return {
        ...stopped,
        field: null,
        overlay: null,
        saved: allConversations(stopped),
        current: emptyConversation(stopped.current.langs, env),
      };
    }

    case 'openConversation': {
      if (action.id === state.current.id) return { ...state, overlay: null };
      const stopped = stopListening(state, env);
      const conversations = allConversations(stopped);
      const opened = conversations.find(({ id }) => id === action.id);
      if (!opened) return { ...stopped, overlay: null };
      return {
        ...stopped,
        field: null,
        overlay: null,
        saved: conversations.filter((conversation) => conversation !== opened),
        current: opened,
      };
    }

    case 'deleteConversation': {
      const saved = state.saved.filter(({ id }) => id !== action.id);
      if (action.id !== state.current.id) return { ...state, saved };
      return {
        ...stopListening(state, env),
        field: null,
        saved,
        current: emptyConversation(state.current.langs, env),
      };
    }

    case 'restored': {
      const known = new Set([state.current, ...state.saved].map(({ id }) => id));
      const missing = action.conversations.filter(({ id }) => !known.has(id));
      return {
        ...state,
        saved: [...state.saved, ...missing],
        nextId: Math.max(state.nextId, nextIdAfter(missing)),
      };
    }

    case 'savedElsewhere': {
      const { conversations } = action;
      const current = conversations.find(({ id }) => id === state.current.id) ?? state.current;
      return {
        ...state,
        current,
        saved: conversations.filter((conversation) => conversation !== current),
        nextId: Math.max(state.nextId, nextIdAfter(conversations)),
      };
    }
  }
};
