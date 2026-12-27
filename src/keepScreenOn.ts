/** Keeps a phone from locking itself, which stops downloads and the microphone. Call the result to end it. */
export const keepScreenOn = () => {
  const lock = navigator.wakeLock?.request('screen').catch(() => null);
  return () => void lock?.then((held) => held?.release());
};
