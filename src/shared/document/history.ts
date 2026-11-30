/**
 * The history of a document: each step a transaction of operations, by the user or by
 * an agent, which undo and redo take as one.
 */
import type { Document } from "./model.ts";
import { applyAll, type Operation } from "./operations.ts";

/** Who made a step: the user by hand, or an agent by the name of its client. */
export type Author =
  | { readonly kind: "user" }
  | { readonly kind: "agent"; readonly client: string };

export interface Transaction {
  /** What the step does, as the menu of undo names it, such as "Move 3 objects". */
  readonly label: string;
  readonly author: Author;
  readonly operations: readonly Operation[];
}

interface Step {
  readonly transaction: Transaction;
  readonly inverses: readonly Operation[];
}

export class History {
  #document: Document;
  readonly #done: Step[] = [];
  readonly #undone: Step[] = [];
  #revision = 0;

  constructor(document: Document) {
    this.#document = document;
  }

  get document(): Document {
    return this.#document;
  }

  /**
   * A number that changes with every step, undo, redo and reset, and never comes back:
   * the project compares it with that of its last save.
   */
  get revision(): number {
    return this.#revision;
  }

  /** Starts again with another document, such as one opened from a file, without steps. */
  reset(document: Document): void {
    this.#document = document;
    this.#done.length = 0;
    this.#undone.length = 0;
    this.#revision += 1;
  }

  /** The steps that undo can take back, the newest last. */
  get steps(): readonly Transaction[] {
    return this.#done.map((step) => step.transaction);
  }

  get canUndo(): boolean {
    return this.#done.length > 0;
  }

  get canRedo(): boolean {
    return this.#undone.length > 0;
  }

  /**
   * Applies a transaction as one step: every operation, or none when one of them is
   * refused, whose DocumentError it throws. A new step drops the steps that were undone.
   */
  commit(transaction: Transaction): Document {
    if (transaction.operations.length === 0) {
      return this.#document;
    }
    const { document, inverses } = applyAll(
      this.#document,
      transaction.operations,
    );
    this.#document = document;
    this.#done.push({ transaction, inverses });
    this.#undone.length = 0;
    this.#revision += 1;
    return document;
  }

  /** Takes the newest step back; the label of the step, or null without one. */
  undo(): string | null {
    const step = this.#done.pop();
    if (!step) {
      return null;
    }
    this.#document = applyAll(this.#document, step.inverses).document;
    this.#undone.push(step);
    this.#revision += 1;
    return step.transaction.label;
  }

  /** Applies the step that undo took back last; its label, or null without one. */
  redo(): string | null {
    const step = this.#undone.pop();
    if (!step) {
      return null;
    }
    const { document, inverses } = applyAll(
      this.#document,
      step.transaction.operations,
    );
    this.#document = document;
    this.#done.push({ transaction: step.transaction, inverses });
    this.#revision += 1;
    return step.transaction.label;
  }
}

/**
 * The document after a transaction, without committing it: what the proposal mode
 * shows beside the document as it is, before the user takes the step or leaves it.
 */
export function propose(
  document: Document,
  transaction: Transaction,
): Document {
  return applyAll(document, transaction.operations).document;
}
