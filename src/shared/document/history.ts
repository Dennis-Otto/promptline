/**
 * The history of a document: each step a transaction of operations, by the user or by
 * an agent, which undo and redo take as one.
 */
import { alongSlides } from "./along.ts";
import { followOperations, slideOperations } from "./follow.ts";
import type { Document } from "./model.ts";
import { applyAll, type Operation } from "./operations.ts";

/** Who made a step: the user by hand, or an agent by the name of its client. */
export type Author =
  | { readonly kind: "user" }
  | { readonly kind: "agent"; readonly client: string };

/** How many rounds of moves an object that follows another that follows may take. */
const FOLLOW_ROUNDS = 4;

export interface Transaction {
  /** What the step does, as the menu of undo names it, such as "Move 3 objects". */
  readonly label: string;
  readonly author: Author;
  readonly operations: readonly Operation[];
  /**
   * Steps that go together, such as the nudges of one selection in a row: a step with
   * the same key as the newest joins it, so that undo takes them back as one.
   */
  readonly joins?: string | undefined;
}

export interface Step {
  readonly transaction: Transaction;
  readonly inverses: readonly Operation[];
}

/** All that a history holds, parked while the window works on another document. */
export interface HistoryState {
  readonly document: Document;
  readonly done: readonly Step[];
  readonly undone: readonly Step[];
  readonly revision: number;
}

export class History {
  #document: Document;
  readonly #done: Step[] = [];
  readonly #undone: Step[] = [];
  #revision = 0;
  /**
   * The changes that each step brings with it after the moves of the objects that
   * follow, such as the outlines of the texts along a curve, which take a font: the
   * main process sets it, with the fonts that it knows.
   */
  layout: ((document: Document) => Operation[]) | null = null;
  /**
   * The moves of the points pinned on a point of another object to where it is now,
   * run with the moves of the objects that follow: the main process sets it, with the
   * solver of the constraints.
   */
  relink: ((document: Document) => Operation[]) | null = null;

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

  /** What the history holds now, to take up again with resume. */
  park(): HistoryState {
    return {
      document: this.#document,
      done: [...this.#done],
      undone: [...this.#undone],
      revision: this.#revision,
    };
  }

  /** Takes up a history that was parked, with its steps and its revision. */
  resume(state: HistoryState): void {
    this.#document = state.document;
    this.#done.splice(0, this.#done.length, ...state.done);
    this.#undone.splice(0, this.#undone.length, ...state.undone);
    this.#revision = state.revision;
  }

  /** The steps that undo can take back, the newest last. */
  get steps(): readonly Transaction[] {
    return this.#done.map((step) => step.transaction);
  }

  /** The steps that undo took back, which redo applies again, the next one first. */
  get undone(): readonly Transaction[] {
    return this.#undone.map((step) => step.transaction).reverse();
  }

  /**
   * Undoes or redoes steps until as many are done as the position says, 0 for the
   * document as it opened; how many steps that took, none for a position out of reach.
   */
  goTo(position: number): number {
    const all = this.#done.length + this.#undone.length;
    if (!Number.isInteger(position) || position < 0 || position > all) {
      return 0;
    }
    const moves = Math.abs(position - this.#done.length);
    while (this.#done.length > position) {
      this.undo();
    }
    while (this.#done.length < position) {
      this.redo();
    }
    return moves;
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
    // The objects that follow a side go where it is now, in the same step, through a
    // few rounds for those that follow one that moved; a ring of them stops there.
    // One that the step moves itself slides along its side to where it was put first.
    let operations = transaction.operations;
    let applied = applyAll(this.#document, operations);
    const slides = [
      ...slideOperations(applied.document, operations),
      ...alongSlides(applied.document, operations),
    ];
    if (slides.length > 0) {
      operations = [...operations, ...slides];
      applied = applyAll(this.#document, operations);
    }
    for (let round = 0; round < FOLLOW_ROUNDS; round += 1) {
      const moves = [
        ...followOperations(applied.document),
        ...(this.relink ? this.relink(applied.document) : []),
      ];
      if (moves.length === 0) {
        break;
      }
      operations = [...operations, ...moves];
      applied = applyAll(this.#document, operations);
    }
    // The texts along a curve take it as it is now, where the main process knows their font.
    const laid = this.layout ? this.layout(applied.document) : [];
    if (laid.length > 0) {
      operations = [...operations, ...laid];
      applied = applyAll(this.#document, operations);
    }
    const { document, inverses } = applied;
    this.#document = document;
    const newest = this.#done.at(-1);
    if (
      transaction.joins !== undefined &&
      newest?.transaction.joins === transaction.joins &&
      this.#undone.length === 0
    ) {
      // One step with the newest: its operations then these, undone the other way round.
      this.#done[this.#done.length - 1] = {
        transaction: {
          ...newest.transaction,
          operations: [...newest.transaction.operations, ...operations],
        },
        inverses: [...inverses, ...newest.inverses],
      };
    } else {
      this.#done.push({
        transaction: { ...transaction, operations },
        inverses,
      });
    }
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

  /**
   * Takes back the newest steps of an agent, at most a count of them, as long as the
   * newest step is one of that agent, so that a step of the user in between stays;
   * how many it took back.
   */
  undoAgent(count: number, client: string): number {
    let undone = 0;
    while (undone < count) {
      const author = this.#done.at(-1)?.transaction.author;
      if (author?.kind !== "agent" || author.client !== client) {
        break;
      }
      this.undo();
      undone += 1;
    }
    return undone;
  }

  /**
   * The document as it was before the newest steps of an agent, at most a count of
   * them and only while they are its, as undoAgent would leave it, without taking any
   * step back: for a look at what the turn changed.
   */
  beforeAgent(count: number, client: string): Document {
    let document = this.#document;
    for (const step of [...this.#done].reverse().slice(0, count)) {
      const author = step.transaction.author;
      if (author.kind !== "agent" || author.client !== client) {
        break;
      }
      document = applyAll(document, step.inverses).document;
    }
    return document;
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

/** A step as the list of the history shows it: what it did, and the agent that did it, or null for the user. */
export interface HistoryEntry {
  readonly label: string;
  readonly agent: string | null;
}

/** The list of the history: the steps done, the oldest first, and those undone, the next first. */
export interface HistoryList {
  readonly done: readonly HistoryEntry[];
  readonly undone: readonly HistoryEntry[];
}

function entryOf(transaction: Transaction): HistoryEntry {
  return {
    label: transaction.label,
    agent:
      transaction.author.kind === "agent" ? transaction.author.client : null,
  };
}

/** The list of a history, which goes to the window. */
export function historyList(history: History): HistoryList {
  return {
    done: history.steps.map(entryOf),
    undone: history.undone.map(entryOf),
  };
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
