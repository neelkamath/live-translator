import { LANGS, type Lang } from '../i18n/strings';
import type { Conversation, Message, PerSide, Translation } from './types';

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

/** Whether it worked. */
const write = (key: string, value: unknown) =>
  attempt(() => {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  }) ?? false;

const isLang = (value: unknown) => LANGS.includes(value as Lang);

const hasLangs = (value: unknown): value is { langs: PerSide<Lang> } => {
  const langs = (value as Partial<Conversation> | null)?.langs;
  return isLang(langs?.left) && isLang(langs?.right);
};

const isTime = (value: unknown) => typeof value === 'number' && !Number.isNaN(new Date(value).getTime());

const isPhrase = (value: unknown) => {
  const phrase = value as Partial<Translation> | null;
  return typeof phrase?.text === 'string' && isLang(phrase.lang);
};

const isMessage = (value: unknown) => {
  if (!isPhrase(value)) return false;
  const { id, side, sentAt, translation, otherwise } = value as Partial<Message>;
  return (
    Number.isSafeInteger(id) &&
    (side === 'left' || side === 'right') &&
    isTime(sentAt) &&
    [translation, otherwise].every((phrase) => phrase === undefined || isPhrase(phrase))
  );
};

/** Thorough, as anything else would break the screen each time the app opens. */
export const isConversation = (value: unknown): value is Conversation => {
  if (!hasLangs(value) || value.langs.left === value.langs.right) return false;
  const { id, startedAt, messages } = value as Partial<Conversation>;
  return (
    Number.isSafeInteger(id) &&
    isTime(startedAt) &&
    Array.isArray(messages) &&
    messages.length > 0 &&
    messages.every(isMessage)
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

/** Adds the conversations that aren't here, all or none. Those that are here stay as they are. */
export const addSaved = (conversations: Conversation[]) => {
  const missing = conversations.filter(({ id }) => read(CONVERSATION_KEY + id) === null);
  if (missing.every((conversation) => write(CONVERSATION_KEY + conversation.id, conversation))) return true;
  missing.forEach(({ id }) => deleteSaved(id));
  return false;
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
