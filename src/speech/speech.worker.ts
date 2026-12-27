import { env, type InferenceSession } from 'onnxruntime-web/wasm';
import { capitalize } from '../i18n/format';
import type { Lang } from '../i18n/strings';
import { openModelStore, totalSize, type ModelFiles } from '../modelStore';
import list from './models.json';
import type { StopReason, Transcript } from './types';
import { openVoiceDetector, VOICE_MS, VOICE_SAMPLES } from './voice';
import { openWhisper } from './whisper';

export type Request =
  | { kind: 'listen'; id: number; langs: Lang[]; once: boolean; patienceMs: number }
  /** What the microphone picks up, at `SAMPLE_RATE`. */
  | { kind: 'sound'; id: number; samples: Float32Array }
  /** Stop, once everything so far has been heard. */
  | { kind: 'finish'; id: number }
  | { kind: 'cancel'; id: number };

export type Reply =
  | { kind: 'download'; id: number; progress: number }
  | { kind: 'ready'; id: number }
  | { kind: 'hearing'; id: number; transcripts: Transcript[] }
  | { kind: 'heard'; id: number; transcripts: Transcript[] }
  | { kind: 'stopped'; id: number; reason: StopReason };

const reply = (message: Reply) => self.postMessage(message);

/** How sure to be that someone is speaking, to take it as the start of something or as the end. */
const VOICE_STARTS = 0.5;
const VOICE_ENDS = 0.35;
/** Shorter sounds are not words. */
const SHORTEST_VOICE_MS = 100;
/** What to keep from before a voice was noticed, as words can start quietly. */
const LEAD_MS = 400;
/** A pause this long may be the end, so it is time to find out what was said so far. */
const BREATH_MS = 500;
/** A pause this long means that someone has finished. */
const PAUSE_MS = 1000;
/** The more there is, the longer people wait for it, so after this long, a breath is enough of a pause. */
const LONG_MS = 10_000;
/** People who don't even take a breath are interrupted. The model can't take more than 30 seconds. */
const LONGEST_MS = 20_000;
/** Less sure of the language than this, it may as well be the other one. */
const SURE_OF_LANGUAGE = 0.9;
/** Noises can also be taken for a voice, and the model then makes something up. */
const NOBODY = { noSpeech: 0.6, confidence: -1 };

const MODELS: Record<'speech', ModelFiles> = list.models;
const getModelFiles = openModelStore('live-translator/speech', MODELS);

// More threads would need a site that is isolated from others, which GitHub Pages can't be.
env.wasm.numThreads = 1;

const OPTIONS: InferenceSession.SessionOptions = {
  executionProviders: ['wasm'],
  // These would trade a lot of memory for a little speed.
  enableCpuMemArena: false,
  enableMemPattern: false,
};

const start = async () => {
  const total = totalSize(MODELS.speech);
  const read = await getModelFiles('speech', (loaded) => {
    if (loaded < total) session?.download(loaded / total);
  });
  const voice = await openVoiceDetector(read, OPTIONS);
  return { voice, whisper: await openWhisper(read, OPTIONS) };
};

let models: ReturnType<typeof start> | undefined;

const getModels = () => {
  models ??= start().catch((error: unknown) => {
    models = undefined;
    throw error;
  });
  return models;
};

const join = (parts: Float32Array[]) => {
  const joined = new Float32Array(parts.reduce((length, part) => length + part.length, 0));
  let at = 0;
  for (const part of parts) {
    joined.set(part, at);
    at += part.length;
  }
  return joined;
};

/** Messages wait for as long as the models are busy. */
const letMessagesIn = () => new Promise((resolve) => setTimeout(resolve));

const durationOf = (parts: unknown[]) => parts.length * VOICE_MS;

/** Writes down what was said, likeliest language first. Nothing, if it wasn't speech. */
const understand = async (audio: Float32Array, langs: Lang[]): Promise<Transcript[]> => {
  const { whisper } = await getModels();
  const heard = await whisper.hear(audio, langs);
  const byChance = langs.map((lang, i) => ({ lang, chance: heard.chances[i] })).sort((a, b) => b.chance - a.chance);
  const likely = byChance[0].chance < SURE_OF_LANGUAGE ? byChance : byChance.slice(0, 1);

  const transcripts: Transcript[] = [];
  for (const { lang } of likely) {
    const { text, confidence } = await whisper.transcribe(heard, lang);
    if (heard.noSpeech > NOBODY.noSpeech && confidence < NOBODY.confidence) return [];
    if (text) transcripts.push({ lang, text: capitalize(text, lang) });
  }
  return transcripts;
};

class Session {
  private waiting: Float32Array[] = [];
  private leftover = new Float32Array(0);
  private finishing = false;
  private downloaded = false;
  private wake = () => {};
  stopped = false;

  constructor(private readonly options: Extract<Request, { kind: 'listen' }>) {}

  download(progress: number) {
    this.downloaded = true;
    if (!this.stopped) reply({ kind: 'download', id: this.options.id, progress });
  }

  add(samples: Float32Array) {
    const all = join([this.leftover, samples]);
    let at = 0;
    for (; at + VOICE_SAMPLES <= all.length; at += VOICE_SAMPLES) this.waiting.push(all.slice(at, at + VOICE_SAMPLES));
    this.leftover = all.slice(at);
    this.wake();
  }

  finish() {
    this.finishing = true;
    this.wake();
  }

  stop() {
    this.stopped = true;
    this.wake();
  }

  /** The next bit of sound, or null when there won't be any more. */
  private async next() {
    while (!this.waiting.length && !this.finishing && !this.stopped) {
      await new Promise<void>((resolve) => {
        this.wake = resolve;
      });
    }
    return this.stopped ? null : (this.waiting.shift() ?? null);
  }

  async run(): Promise<StopReason> {
    const { id, once, patienceMs } = this.options;
    const { voice } = await getModels();
    if (this.stopped) return 'finished';
    // Nobody expects to be heard during a download.
    if (this.downloaded) this.waiting = [];
    voice.reset();
    reply({ kind: 'ready', id });

    let quietMs = 0;
    /** The latest sound, whether or not anyone is speaking. */
    let lead: Float32Array[] = [];
    let voiceMs = 0;

    for (let part = await this.next(); part; part = await this.next()) {
      lead.push(part);
      if (durationOf(lead) > LEAD_MS + voiceMs) lead.shift();
      voiceMs = (await voice.next(part)) >= VOICE_STARTS ? voiceMs + VOICE_MS : 0;
      if (voiceMs < SHORTEST_VOICE_MS) {
        quietMs += VOICE_MS;
        if (quietMs >= patienceMs) return 'silence';
        continue;
      }

      const transcripts = await this.hearOut(lead);
      if (this.stopped) break;
      lead = [];
      voiceMs = 0;
      voice.reset();
      if (!transcripts.length) continue;
      quietMs = 0;
      reply({ kind: 'heard', id, transcripts });
      if (once) break;
    }
    return 'finished';
  }

  /** Listens until whoever is speaking has finished, and returns what they said. */
  private async hearOut(said: Float32Array[]) {
    const { id, langs } = this.options;
    const { voice } = await getModels();
    let transcripts: Transcript[] = [];
    /** Whether that is all of it, except for the quiet since. */
    let complete = false;
    let quietMs = 0;

    const update = async () => {
      const latest = await understand(join(said), langs);
      if (latest.length) transcripts = latest;
      complete = quietMs > 0;
      if (latest.length && !this.stopped) reply({ kind: 'hearing', id, transcripts });
    };

    for (let part = await this.next(); part; part = await this.next()) {
      said.push(part);
      if ((await voice.next(part)) >= VOICE_ENDS) {
        quietMs = 0;
        complete = false;
      } else quietMs += VOICE_MS;

      const pauseMs = durationOf(said) >= LONG_MS ? BREATH_MS : PAUSE_MS;
      if (quietMs >= pauseMs || durationOf(said) >= LONGEST_MS) break;
      if (quietMs >= BREATH_MS && !complete) {
        await letMessagesIn();
        // If there is more to go through first, this may not be the end after all.
        if (!this.waiting.length) await update();
      }
    }
    if (!complete && !this.stopped) await update();
    return transcripts;
  }
}

let session: Session | undefined;
/** Sessions take turns with the models. */
let last: Promise<unknown> = Promise.resolve();

self.addEventListener('message', ({ data }: MessageEvent<Request>) => {
  switch (data.kind) {
    case 'listen': {
      session?.stop();
      const started = new Session(data);
      session = started;
      last = last
        .then(() => (started.stopped ? 'finished' : started.run()))
        .catch((error: unknown) => {
          console.error(error);
          return 'failed' as const;
        })
        .then((reason) => {
          if (!started.stopped) reply({ kind: 'stopped', id: data.id, reason });
        });
      break;
    }
    case 'sound':
      session?.add(data.samples);
      break;
    case 'finish':
      session?.finish();
      break;
    case 'cancel':
      session?.stop();
  }
});
