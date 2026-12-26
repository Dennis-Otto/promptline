/**
 * What the microphone hears, in the audio thread of the window: it hands the samples on
 * to the page, some 60 ms at a time, and keeps none. esbuild bundles it apart from the
 * page, as dist/renderer/hearing-worklet.js. The E2E test covers it.
 */

/** The audio thread, which the types of a page don't have. */
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}
declare function registerProcessor(
  name: string,
  processor: new () => AudioWorkletProcessor,
): void;

/** The samples that go to the page at once, 64 ms of them. */
const PIECE = 1024;

registerProcessor(
  "hearing",
  class extends AudioWorkletProcessor {
    #piece = new Float32Array(PIECE);
    #filled = 0;

    process(inputs: readonly (readonly Float32Array[])[]): boolean {
      for (const sample of inputs[0]?.[0] ?? []) {
        this.#piece[this.#filled] = sample;
        this.#filled += 1;
        if (this.#filled === PIECE) {
          this.port.postMessage(this.#piece, [this.#piece.buffer]);
          this.#piece = new Float32Array(PIECE);
          this.#filled = 0;
        }
      }
      return true;
    }
  },
);
