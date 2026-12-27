import { Tensor, type InferenceSession } from 'onnxruntime-web/wasm';
import type { Lang } from '../i18n/strings';
import type { ReadFile } from '../modelStore';
import { openModel } from './onnx';
import { SAMPLE_RATE } from './sound';

/** From the model's config.json and generation_config.json. */
const WIDTH = 768;
const HEADS = 12;
const LAYERS = 12;
const MOST_FRAMES = 3000;
const END = 50257;
const START = 50258;
const TRANSCRIBE = 50359;
const CONTEXT = 50361;
const NO_SPEECH = 50362;
const NO_TIMESTAMPS = 50363;
const LANGUAGES: Record<Lang, number> = {
  en: 50259,
  zh: 50260,
  de: 50261,
  es: 50262,
  fr: 50265,
  ja: 50266,
  pt: 50267,
  ar: 50272,
  it: 50274,
};
const NEVER_FIRST = [220, END];
/** Notes, brackets and other things that nobody says. */
const NEVER = [
  1, 2, 7, 8, 9, 10, 14, 25, 26, 27, 28, 29, 31, 58, 59, 60, 61, 62, 63, 90, 91, 92, 93, 359, 503, 522, 542, 873, 893,
  902, 918, 922, 931, 1350, 1853, 1982, 2460, 2627, 3246, 3253, 3268, 3536, 3846, 3961, 4183, 4667, 6585, 6647, 7273,
  9061, 9383, 10428, 10929, 11938, 12033, 12331, 12562, 13793, 14157, 14635, 15265, 15618, 16553, 16604, 18362, 18956,
  20075, 21675, 22520, 26130, 26161, 26435, 28279, 29464, 31650, 32302, 32470, 36865, 42863, 47425, 49870, 50254, START,
  50358, TRANSCRIBE, 50360, CONTEXT, NO_SPEECH, NO_TIMESTAMPS,
];
/** "以下是普通话的句子。" Without a sentence to go by, Chinese often comes in traditional characters. */
const SIMPLIFIED = [3588, 4438, 1541, 29993, 19550, 21596, 1546, 34592, 7626, 1543];

/** Quiet after what was said. With less, the model repeats itself more, and more takes longer. */
const QUIET_FRAMES = 300;
/** Nobody talks faster than this. */
const TOKENS_PER_SECOND = 12;
/** Fewer tokens than this may well be said twice, like "no, no". */
const REPEAT_TOKENS = 4;

const HOP = 160;
const WINDOW = 400;
const BINS = WINDOW / 2 + 1;
const BANDS = 80;

const table = (length: number, valueAt: (index: number) => number) => Float64Array.from({ length }, (_, i) => valueAt(i));
const COS = table(WINDOW, (i) => Math.cos((2 * Math.PI * i) / WINDOW));
const SIN = table(WINDOW, (i) => Math.sin((2 * Math.PI * i) / WINDOW));
const HANN = table(WINDOW, (i) => 0.5 - COS[i] / 2);

const melToHz = (mel: number) => (mel < 15 ? (mel * 200) / 3 : 1000 * Math.exp(((mel - 15) * Math.log(6.4)) / 27));
const HIGHEST_MEL = 15 + (27 * Math.log(SAMPLE_RATE / 2 / 1000)) / Math.log(6.4);

/** How much each frequency counts towards each band of the mel scale. */
const FILTERS = Array.from({ length: BANDS }, (_, band) => {
  const [low, middle, high] = [0, 1, 2].map((edge) => melToHz((HIGHEST_MEL * (band + edge)) / (BANDS + 1)));
  return Array.from({ length: BINS }, (_, bin) => {
    const hz = (bin * SAMPLE_RATE) / WINDOW;
    const weight = Math.min((hz - low) / (middle - low), (high - hz) / (high - middle));
    return { bin, weight: (Math.max(0, weight) * 2) / (high - low) };
  }).filter(({ weight }) => weight > 0);
});

/** What the model takes instead of sound: the strength of each band, 100 times a second. */
const spectrogram = (audio: Float32Array, frames: number) => {
  const result = new Float32Array(BANDS * frames).fill(-10);
  const windowed = new Float64Array(WINDOW);
  const power = new Float64Array(BINS);
  for (let frame = 0; frame * HOP - WINDOW / 2 < audio.length && frame < frames; frame++) {
    const start = frame * HOP - WINDOW / 2;
    for (let i = 0; i < WINDOW; i++) windowed[i] = (audio[Math.abs(start + i)] ?? 0) * HANN[i];
    for (let bin = 0; bin < BINS; bin++) {
      let real = 0;
      let imaginary = 0;
      for (let i = 0, angle = 0; i < WINDOW; i++, angle = (angle + bin) % WINDOW) {
        real += windowed[i] * COS[angle];
        imaginary += windowed[i] * SIN[angle];
      }
      power[bin] = real * real + imaginary * imaginary;
    }
    FILTERS.forEach((filter, band) => {
      const strength = filter.reduce((sum, { bin, weight }) => sum + power[bin] * weight, 0);
      result[band * frames + frame] = Math.log10(Math.max(strength, 1e-10));
    });
  }
  const loudest = result.reduce((highest, value) => Math.max(highest, value), -Infinity);
  return result.map((value) => (Math.max(value, loudest - 8) + 4) / 4);
};

const positions = (length: number) => {
  const half = WIDTH / 2;
  const result = new Float32Array(length * WIDTH);
  for (let position = 0; position < length; position++) {
    for (let i = 0; i < half; i++) {
      const angle = position * Math.exp((-Math.log(10_000) / (half - 1)) * i);
      result[position * WIDTH + i] = Math.sin(angle);
      result[position * WIDTH + half + i] = Math.cos(angle);
    }
  }
  return result;
};

/**
 * The model always takes 30 seconds, which makes a short phrase as slow as a long one. That is only
 * because this table, of where each moment is, has that length, so it becomes an input.
 */
const POSITIONS = 'embed_positions.weight';

/** Turns tokens into text. Each stands for some bytes, which the vocabulary writes as visible characters. */
const createDecoder = (vocabulary: Record<string, number>) => {
  const tokens: string[] = [];
  for (const [token, id] of Object.entries(vocabulary)) tokens[id] = token;
  const bytes = new Map<string, number>();
  let hidden = 0;
  for (let byte = 0; byte < 256; byte++) {
    const visible = (byte > 32 && byte < 127) || (byte > 160 && byte !== 173);
    bytes.set(String.fromCharCode(visible ? byte : 256 + hidden++), byte);
  }
  return (ids: number[]) => {
    const content = ids.flatMap((id) => [...(tokens[id] ?? '')].map((character) => bytes.get(character)!));
    return new TextDecoder().decode(Uint8Array.from(content)).trim();
  };
};

/** How often the last tokens repeat the ones before them. */
const repeatedTokens = (tokens: number[]) => {
  for (let length = REPEAT_TOKENS; length <= tokens.length / 2; length++) {
    if (tokens.slice(-length).every((token, i) => token === tokens[tokens.length - 2 * length + i])) return length;
  }
  return 0;
};

const KEYS = Array.from({ length: LAYERS }, (_, layer) =>
  ['decoder.key', 'decoder.value', 'encoder.key', 'encoder.value'].map((part) => `${layer}.${part}`),
).flat();

type Memory = Record<string, Tensor>;

interface Step {
  /** How well each token would do next. */
  scores: Float32Array;
  memory: Memory;
}

export interface Heard {
  sound: Tensor;
  memory: Memory;
  seconds: number;
  /** How likely each of the languages is, if it is one of them. */
  chances: number[];
  /** How likely it is that nobody spoke. */
  noSpeech: number;
}

const highest = (values: Float32Array) => values.reduce((best, value, i) => (value > values[best] ? i : best), 0);

/** The chance of one of the choices, as a logarithm. */
const logChance = (values: Float32Array, choice: number) => {
  const top = values[highest(values)];
  return values[choice] - top - Math.log(values.reduce((sum, value) => sum + Math.exp(value - top), 0));
};

export interface Transcription {
  text: string;
  /** How sure the model is of the text: the average logarithm of the chance of each token. */
  confidence: number;
}

/** OpenAI's Whisper, which writes down speech. */
export const openWhisper = async (read: ReadFile, options: InferenceSession.SessionOptions) => {
  const toText = createDecoder(JSON.parse(new TextDecoder().decode(await read('vocab'))));
  // The largest goes first, as the next one can then use the room that loading it took.
  const decoder = await openModel(await read('decoder'), options);
  const encoder = await openModel(await read('encoder'), options, POSITIONS);

  /** Runs the model on the tokens that follow the ones it remembers. */
  const next = async (sound: Tensor, tokens: number[], memory?: Memory): Promise<Step> => {
    const nothing = () => new Tensor('float32', new Float32Array(0), [1, HEADS, 0, WIDTH / HEADS]);
    const output = await decoder.run({
      input_ids: new Tensor('int64', BigInt64Array.from(tokens, BigInt), [1, tokens.length]),
      encoder_hidden_states: sound,
      use_cache_branch: new Tensor('bool', [memory !== undefined], [1]),
      ...Object.fromEntries(KEYS.map((key) => [`past_key_values.${key}`, memory?.[key] ?? nothing()])),
    });
    // What it remembers of the sound stays the same, and only comes the first time.
    const remembered = Object.fromEntries(
      KEYS.map((key) => [key, memory && key.includes('encoder') ? memory[key] : output[`present.${key}`]]),
    );
    const { data, dims } = output.logits;
    return { scores: (data as Float32Array).slice(-dims[2]), memory: remembered };
  };

  return {
    /** Works out which of the languages is being spoken, if any, and gets ready to write it down. */
    hear: async (audio: Float32Array, langs: Lang[]): Promise<Heard> => {
      const frames = Math.min(2 * Math.ceil((audio.length / HOP + QUIET_FRAMES) / 2), MOST_FRAMES);
      const { last_hidden_state: sound } = await encoder.run({
        input_features: new Tensor('float32', spectrogram(audio, frames), [1, BANDS, frames]),
        [POSITIONS]: new Tensor('float32', positions(frames / 2), [frames / 2, WIDTH]),
      });
      const { scores, memory } = await next(sound, [START]);
      const among = Float32Array.from(langs, (lang) => scores[LANGUAGES[lang]]);
      return {
        sound,
        memory,
        seconds: audio.length / SAMPLE_RATE,
        chances: langs.map((_, i) => Math.exp(logChance(among, i))),
        noSpeech: Math.exp(logChance(scores, NO_SPEECH)),
      };
    },

    transcribe: async ({ sound, memory, seconds }: Heard, lang: Lang): Promise<Transcription> => {
      const task = [LANGUAGES[lang], TRANSCRIBE, NO_TIMESTAMPS];
      let step: Step;
      if (lang === 'zh') step = await next(sound, [CONTEXT, ...SIMPLIFIED, START, ...task]);
      else {
        // Carrying on from `START` saves going over the sound again, but only takes one token at a time.
        step = await next(sound, task.slice(0, 1), memory);
        for (const token of task.slice(1)) step = await next(sound, [token], step.memory);
      }
      const most = Math.ceil(seconds * TOKENS_PER_SECOND) + 20;
      const tokens: number[] = [];
      let confidence = 0;
      for (;;) {
        const { scores } = step;
        for (const token of tokens.length ? NEVER : [...NEVER, ...NEVER_FIRST]) scores[token] = -Infinity;
        const token = highest(scores.subarray(0, NO_TIMESTAMPS + 1));
        confidence += logChance(scores, token);
        if (token === END || tokens.length === most) break;
        tokens.push(token);
        const repeated = repeatedTokens(tokens);
        if (repeated) {
          tokens.length -= repeated;
          break;
        }
        step = await next(sound, [token], step.memory);
      }
      return { text: toText(tokens), confidence: confidence / (tokens.length + 1) };
    },
  };
};
