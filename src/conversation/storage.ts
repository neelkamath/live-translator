import { LANGS, type Lang } from '../i18n/strings';
import type { Conversation, PerSide } from './types';

/**
 * Conversations live in this browser's local storage and nowhere else. Each has a key of its own,
 * so that two tabs never overwrite each other's.
 */
const CONVERSATION_KEY = 'live-translator/conversation/';
const OPEN_KEY = 'live-translator/open';

/** What to open next time. It may have no messages yet, in which case only this remembers it. */
export type LastOpen = Pick<Conversation, 'id' | 'langs'>;

/** Storage can be blocked, full or hold something unreadable. The app then carries on without it. */
const attempt = <T>(action: () => T): T | null => {
  try {
    return action();
  } catch {
    return null;
  }
};

const read = (key: string): unknown => attempt(() => JSON.parse(localStorage.getItem(key) ?? 'null'));

const write = (key: string, value: unknown) => attempt(() => localStorage.setItem(key, JSON.stringify(value)));

const isLang = (value: unknown) => LANGS.includes(value as Lang);

const hasLangs = (value: unknown): value is { langs: PerSide<Lang> } => {
  const langs = (value as Partial<Conversation> | null)?.langs;
  return isLang(langs?.left) && isLang(langs?.right);
};

const isConversation = (value: unknown): value is Conversation => {
  if (!hasLangs(value)) return false;
  const { messages } = value as Partial<Conversation>;
  return (
    Array.isArray(messages) &&
    messages.length > 0 &&
    messages.every((message) => typeof message?.text === 'string' && isLang(message.lang))
  );
};

export const loadConversations = (): Conversation[] =>
  (attempt(() => Object.keys(localStorage)) ?? [])
    .filter((key) => key.startsWith(CONVERSATION_KEY))
    .map(read)
    .filter(isConversation);

export const loadLastOpen = (): LastOpen | null => {
  const open = read(OPEN_KEY);
  return hasLangs(open) ? (open as LastOpen) : null;
};

/** Saves the open conversation. One without messages isn't worth a place in the history. */
export const saveOpen = (conversation: Conversation) => {
  const { id, langs, messages } = conversation;
  if (messages.length) write(CONVERSATION_KEY + id, conversation);
  write(OPEN_KEY, { id, langs } satisfies LastOpen);
};

export const deleteSaved = (id: number) => attempt(() => localStorage.removeItem(CONVERSATION_KEY + id));

interface OtherTabs {
  onSave: () => void;
  onDelete: (id: number) => void;
}

/** Calls back when another tab saves or deletes a conversation. */
export const subscribeToOtherTabs = ({ onSave, onDelete }: OtherTabs) => {
  const onStorage = ({ key, newValue }: StorageEvent) => {
    if (!key?.startsWith(CONVERSATION_KEY)) return;
    if (newValue === null) onDelete(Number(key.slice(CONVERSATION_KEY.length)));
    else onSave();
  };
  window.addEventListener('storage', onStorage);
  return () => window.removeEventListener('storage', onStorage);
};
