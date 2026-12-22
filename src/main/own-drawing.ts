/**
 * Work that ends after the user went on to another tab, such as a model of 3D of a
 * picture, a depth map or pictures made in the background: the history is one for all
 * the tabs, and the objects of two projects often have the same ids, such as image-1, so
 * that a late step went into the project that showed then. Such work waits until its
 * own drawing is open again, and then goes on there.
 */
import type { History } from "../shared/document/history.ts";
import { DocumentError } from "../shared/document/model.ts";

/** What work that was stopped says, where it would have changed the drawing. */
export const STOPPED = "It was stopped before it was done.";

export class OwnDrawing {
  readonly #history: Pick<History, "drawing">;
  readonly #away: () => void;
  /** What waits for each drawing that isn't open now. */
  readonly #waiting = new Map<object, (() => void)[]>();

  /** @param away called as something begins to wait, so that the window no longer shows it at work. */
  constructor(history: Pick<History, "drawing">, away: () => void) {
    this.#history = history;
    this.#away = away;
  }

  /** Runs something of a drawing: at once where it is open, else once it is open again. */
  when(drawing: object, run: () => void): void {
    if (drawing === this.#history.drawing) {
      run();
      return;
    }
    this.#waiting.set(drawing, [...(this.#waiting.get(drawing) ?? []), run]);
    this.#away();
  }

  /** Another drawing was opened: what waited for it goes on. */
  opened(): void {
    const { drawing } = this.#history;
    const runs = this.#waiting.get(drawing) ?? [];
    this.#waiting.delete(drawing);
    for (const run of runs) {
      run();
    }
  }

  /**
   * An ask whose answer comes once the drawing is open again that was open as it was
   * asked; a DocumentError in its place where the signal stopped it meanwhile.
   */
  own<Args extends unknown[], Answer>(
    ask: (...args: Args) => Promise<Answer>,
    signal?: AbortSignal,
  ): (...args: Args) => Promise<Answer> {
    return async (...args) => {
      const { drawing } = this.#history;
      const answer = await ask(...args);
      await new Promise<void>((resolve) => this.when(drawing, resolve));
      if (signal?.aborted) {
        throw new DocumentError(STOPPED);
      }
      return answer;
    };
  }
}
