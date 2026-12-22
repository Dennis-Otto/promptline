/**
 * The nudges that went to the history and that the drawing of the window doesn't show
 * yet: a nudge says where its objects lie then, so that one pressed before the step
 * before it came back starts from where that put them, not from where they still are,
 * which would lose it. The history answers a moment later for thousands of objects,
 * while the arrow keys come 30 times a second.
 */
import type { Document, Id } from "../../shared/document/model.ts";
import type { Operation } from "../../shared/document/operations.ts";
import { draggedTo } from "./preview.ts";

/** How long after the last answer the drawing has come as well, in ms. */
export const NUDGE_SHOWN = 100;

export class NudgesSent {
  #operations: readonly Operation[] = [];
  #ids = "";
  #open = 0;
  readonly #later: (go: () => void, ms: number) => unknown;

  // The timer of the page by a function of its own: called as a member of this class, a
  // browser refuses it, which Node doesn't.
  constructor(
    later: (go: () => void, ms: number) => unknown = (go, ms) =>
      setTimeout(go, ms),
  ) {
    this.#later = later;
  }

  /** The drawing as the nudges sent of these objects leave it, where the next one starts. */
  from(document: Document, ids: readonly Id[]): Document {
    if (this.#operations.length === 0 || ids.join() !== this.#ids) {
      return document;
    }
    // Without those that a step of the agent removed meanwhile.
    return draggedTo(
      document,
      this.#operations.filter(
        (operation) =>
          operation.type === "update-object" &&
          document.objects[operation.id] !== undefined,
      ),
    );
  }

  /** A nudge of the objects went to the history. */
  sent(ids: readonly Id[], operations: readonly Operation[]): void {
    this.#ids = ids.join();
    this.#operations = operations;
    this.#open += 1;
  }

  /** The history answered a nudge, which it took or refused. */
  answered(taken: boolean): void {
    this.#open -= 1;
    if (!taken) {
      this.forget();
    } else if (this.#open === 0) {
      this.#later(() => {
        if (this.#open === 0) {
          this.forget();
        }
      }, NUDGE_SHOWN);
    }
  }

  /** The next nudge starts from the drawing: another step, or another tab, came between. */
  forget(): void {
    this.#operations = [];
  }
}
