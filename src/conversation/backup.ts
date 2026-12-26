import { isConversation } from './storage';
import type { Conversation } from './types';

interface Backup {
  app: 'live-translator';
  version: 1;
  conversations: Conversation[];
}

/** Downloads may still be reading the file for a while. */
const KEEP_FILE_MS = 60_000;

const twoDigits = (value: number) => String(value).padStart(2, '0');

/** Has the browser save every conversation in one file. */
export const downloadBackup = (conversations: Conversation[]) => {
  const backup: Backup = { app: 'live-translator', version: 1, conversations };
  const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }));
  const now = new Date();
  const day = [now.getFullYear(), twoDigits(now.getMonth() + 1), twoDigits(now.getDate())].join('-');
  const link = document.createElement('a');
  link.href = url;
  link.download = `live-translator-${day}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), KEEP_FILE_MS);
};

/** The conversations in a backup, or null if the file isn't one. */
export const readBackup = async (file: File): Promise<Conversation[] | null> => {
  try {
    const { app, version, conversations } = JSON.parse(await file.text()) as Partial<Backup>;
    const isBackup = app === 'live-translator' && version === 1 && Array.isArray(conversations);
    return isBackup && conversations.every(isConversation) ? conversations : null;
  } catch {
    return null;
  }
};
