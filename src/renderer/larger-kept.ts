/**
 * What the model made four times larger of the pictures that came last, by the picture
 * that each came as: a new size of one takes it again at once, without the minutes of
 * the model. A photo of 2,000 × 1,500 pixels takes 192 MB so and one of 4,000 × 3,000
 * four times that, so their bytes are bounded, and all go once none was asked for in a
 * while, as the workers give their memory back.
 */
import type { Pixels } from "../shared/png.ts";

/** The most bytes of all the pictures kept; the last one stays whatever it takes. */
export const LARGER_MOST = 400 * 2 ** 20;

/** How long the pictures stay after the last use of one, in ms. */
export const LARGER_IDLE = 5 * 60_000;

export class LargerPictures {
  readonly #kept = new Map<string, Pixels>();
  readonly #wait: (run: () => void, ms: number) => unknown;
  readonly #giveUp: (timer: unknown) => void;
  #timer: unknown = null;

  // The timer of the page by a function of its own: called as a member of this class, a
  // browser refuses it, which Node doesn't.
  constructor(
    wait: (run: () => void, ms: number) => unknown = (run, ms) =>
      setTimeout(run, ms),
    giveUp: (timer: unknown) => void = (timer) =>
      clearTimeout(timer as ReturnType<typeof setTimeout>),
  ) {
    this.#wait = wait;
    this.#giveUp = giveUp;
  }

  /** The larger one of a picture, which goes with it to the worker that takes it. */
  take(src: string): Pixels | undefined {
    const larger = this.#kept.get(src);
    this.#kept.delete(src);
    this.#rest();
    return larger;
  }

  /** Keeps the larger one of a picture, the last one from now on. */
  keep(src: string, larger: Pixels): void {
    this.#kept.delete(src);
    let bytes = larger.rgba.byteLength;
    // From the newest to the oldest: those beyond the bytes go.
    for (const [old, pixels] of [...this.#kept].reverse()) {
      bytes += pixels.rgba.byteLength;
      if (bytes > LARGER_MOST) {
        this.#kept.delete(old);
      }
    }
    this.#kept.set(src, larger);
    this.#rest();
  }

  /** Lets all go once none is taken or kept for a while. */
  #rest(): void {
    this.#giveUp(this.#timer);
    this.#timer =
      this.#kept.size === 0
        ? null
        : this.#wait(() => this.#kept.clear(), LARGER_IDLE);
  }
}
