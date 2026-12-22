/**
 * When the live preview of a sheet is made anew, such as the plates of an order or the
 * lines that weed vinyl: at the next frame, once however often it is asked, as long as
 * it is quick; where the last one took long, only once the keys rest a moment, so that
 * the window takes a number typed at once rather than reckoning each digit of it.
 */

/** A preview that took longer than this makes the next one wait for the keys to rest, in ms. */
export const SLOW_PREVIEW = 50;

/** How long the keys rest before a slow preview is made, in ms. */
export const PREVIEW_REST = 250;

/** How the pace waits; each gives back what gives the wait up. */
export interface PreviewWaits {
  /** Runs with the next frame of the window. */
  frame(run: () => void): () => void;
  /** Runs after so many ms. */
  rest(run: () => void, ms: number): () => void;
}

export class PreviewPace {
  readonly #make: () => void;
  readonly #waits: PreviewWaits;
  #took = 0;
  /** Gives up the preview that waits, where one does. */
  #giveUp: (() => void) | null = null;

  constructor(make: () => void, waits: PreviewWaits) {
    this.#make = make;
    this.#waits = waits;
  }

  /** Asks for the preview, as at each key. */
  ask(): void {
    const slow = this.#took > SLOW_PREVIEW;
    if (this.#giveUp && !slow) {
      return;
    }
    this.#giveUp?.();
    const run = () => {
      this.#giveUp = null;
      this.#make();
    };
    this.#giveUp = slow
      ? this.#waits.rest(run, PREVIEW_REST)
      : this.#waits.frame(run);
  }

  /** Hears how long the last preview took, in ms. */
  took(ms: number): void {
    this.#took = ms;
  }

  /** The sheet closed: what waits is given up, and the next sheet begins quick. */
  end(): void {
    this.#giveUp?.();
    this.#giveUp = null;
    this.#took = 0;
  }
}

/**
 * What the fields of a form say, to tell whether a field that is left says anything
 * new: its last key asked for the preview already.
 */
export function fieldsSay(
  fields: Iterable<{
    readonly name?: string;
    readonly value?: string;
    readonly checked?: boolean;
  }>,
): string {
  return JSON.stringify(
    Array.from(fields, ({ name, value, checked }) => [name, value, checked]),
  );
}
