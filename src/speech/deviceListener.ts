import captureUrl from './capture.worklet.ts?worker&url';
import { ListeningError, openMicrophone, PATIENCE_MS } from './microphone';
import { SAMPLE_RATE } from './sound';
import type { Reply, Request } from './speech.worker';
import type { Listener, ListenOptions, StopReason } from './types';

/** One is enough, as only one conversation is listened to at a time. */
let worker: Worker | undefined;
let nextId = 1;
const listeners = new Map<number, (reply: Reply) => void>();

const startWorker = () => {
  const started = new Worker(new URL('./speech.worker.ts', import.meta.url), { type: 'module' });
  started.onmessage = ({ data }: MessageEvent<Reply>) => listeners.get(data.id)?.(data);
  // It can't be relied on after this, so the next listener starts another.
  started.onerror = () => {
    started.terminate();
    worker = undefined;
    listeners.forEach((listener, id) => listener({ kind: 'stopped', id, reason: 'failed' }));
  };
  return started;
};

const send = (request: Request, transfer: Transferable[] = []) => {
  worker ??= startWorker();
  worker.postMessage(request, transfer);
};

/** Phones otherwise lock themselves in the middle of a conversation, which turns off the microphone. */
const keepScreenOn = () => {
  const lock = navigator.wakeLock?.request('screen').catch(() => null);
  return () => void lock?.then((held) => held?.release());
};

/**
 * Listens with the speech recognition that comes with the app, for all of `langs` at once. What
 * people say stays on this device.
 */
export const listenOnDevice = ({
  langs,
  once,
  onDownload,
  onTurn,
  onHearing,
  onHeard,
  onStop,
}: ListenOptions): Listener => {
  const id = nextId++;
  // Safari only lets sound start during a press, so this can't wait for the microphone.
  const context = new AudioContext({ sampleRate: SAMPLE_RATE });
  const letScreenOff = once ? undefined : keepScreenOn();
  let track: MediaStreamTrack | undefined;
  let closed = false;

  // Calls and other apps interrupt it, and it doesn't always pick up again by itself.
  const resume = () => {
    if (!closed && !document.hidden) context.resume().catch(() => {});
  };

  const close = () => {
    if (closed) return;
    closed = true;
    listeners.delete(id);
    document.removeEventListener('visibilitychange', resume);
    track?.stop();
    letScreenOff?.();
    context.close();
  };

  const stop = (reason: StopReason) => {
    if (closed) return;
    close();
    onStop(reason);
  };

  const start = async () => {
    if (!window.isSecureContext) throw new ListeningError('unsupported');
    const [opened] = await Promise.all([openMicrophone(), context.audioWorklet.addModule(captureUrl)]);
    if (closed) return opened.stop();
    track = opened;
    track.onended = () => {
      send({ kind: 'cancel', id });
      stop('noMicrophone');
    };
    const capture = new AudioWorkletNode(context, 'capture', { numberOfOutputs: 0 });
    capture.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
      if (!closed) send({ kind: 'sound', id, samples: data }, [data.buffer]);
    };
    context.createMediaStreamSource(new MediaStream([track])).connect(capture);
    context.onstatechange = resume;
    document.addEventListener('visibilitychange', resume);
    resume();
  };

  listeners.set(id, (reply) => {
    switch (reply.kind) {
      case 'download':
        onDownload(reply.progress);
        break;
      case 'ready':
        onTurn(langs);
        break;
      case 'hearing':
        onHearing(reply.transcripts);
        break;
      case 'heard':
        onHeard(reply.transcripts);
        break;
      case 'stopped':
        stop(reply.reason);
    }
  });
  send({ kind: 'listen', id, langs, once, patienceMs: once ? PATIENCE_MS.once : PATIENCE_MS.ongoing });
  start().catch((error: unknown) => {
    send({ kind: 'cancel', id });
    stop(error instanceof ListeningError ? error.reason : 'failed');
  });

  return {
    finish: () => send({ kind: 'finish', id }),
    cancel: () => {
      if (closed) return;
      send({ kind: 'cancel', id });
      close();
    },
  };
};
