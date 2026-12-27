import type { StopReason } from './types';

/** How long to wait for someone to start speaking before giving up. */
export const PATIENCE_MS = { once: 10_000, ongoing: 30_000 };

export class ListeningError extends Error {
  constructor(readonly reason: StopReason) {
    super(reason);
  }
}

export const openMicrophone = async () => {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    return stream.getAudioTracks()[0];
  } catch (error) {
    const refused = error instanceof DOMException && error.name === 'NotAllowedError';
    throw new ListeningError(refused ? 'blocked' : 'noMicrophone');
  }
};
