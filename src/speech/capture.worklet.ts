/** Passes on what the microphone picks up. TypeScript doesn't know the names that worklets have. */
declare const registerProcessor: (name: string, processor: unknown) => void;
declare const AudioWorkletProcessor: new () => { port: MessagePort };

/** Sound comes 128 samples at a time, which would be 125 messages a second. */
const BATCH = 2048;

registerProcessor(
  'capture',
  class extends AudioWorkletProcessor {
    private batch = new Float32Array(BATCH);
    private filled = 0;

    process([[channel]]: Float32Array[][]) {
      if (!channel) return true;
      this.batch.set(channel, this.filled);
      this.filled += channel.length;
      if (this.filled === BATCH) {
        this.port.postMessage(this.batch, [this.batch.buffer]);
        this.batch = new Float32Array(BATCH);
        this.filled = 0;
      }
      return true;
    }
  },
);
