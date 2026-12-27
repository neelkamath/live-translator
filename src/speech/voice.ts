import { Tensor, type InferenceSession } from 'onnxruntime-web/wasm';
import type { ReadFile } from '../modelStore';
import { openModel } from './onnx';
import { SAMPLE_RATE } from './sound';

/** The model takes this many samples at a time, along with the last few from before. */
export const VOICE_SAMPLES = 512;
const CONTEXT_SAMPLES = 64;

export const VOICE_MS = (VOICE_SAMPLES / SAMPLE_RATE) * 1000;

/** Silero VAD, which tells voices from other sounds. */
export const openVoiceDetector = async (read: ReadFile, options: InferenceSession.SessionOptions) => {
  const session = await openModel(await read('voice'), options);
  const rate = new Tensor('int64', BigInt64Array.from([BigInt(SAMPLE_RATE)]), []);
  const input = new Float32Array(CONTEXT_SAMPLES + VOICE_SAMPLES);
  let state: Tensor;

  const reset = () => {
    input.fill(0);
    state = new Tensor('float32', new Float32Array(2 * 128), [2, 1, 128]);
  };
  reset();

  return {
    /** Forgets what it has heard, before listening to something else. */
    reset,
    /** The chance that someone is speaking in the next `VOICE_SAMPLES`, from 0 to 1. */
    next: async (samples: Float32Array) => {
      input.copyWithin(0, VOICE_SAMPLES);
      input.set(samples, CONTEXT_SAMPLES);
      const { output, stateN } = await session.run({ input: new Tensor('float32', input, [1, input.length]), state, sr: rate });
      state = stateN;
      return (output.data as Float32Array)[0];
    },
  };
};
