/**
 * The history of a document: each step a transaction of operations, by the user or by
 * an agent, which undo and redo take as one.
 */
import { alongSlides } from "./along.ts";
import { followOperations, slideOperations } from "./follow.ts";
import type { Document, Id } from "./model.ts";
import { applyAll, type ObjectPatch, type Operation } from "./operations.ts";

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
  /**
   * What the step led to after it, which extend added, such as a picture brought to
   * 500 pixels per inch of the size that the step gave it: undone and done with it.
   */
  readonly more?: readonly Operation[];
}

/** All that a step does: its own operations, then what it led to. */
function allOf(step: Step): readonly Operation[] {
  return step.more
    ? [...step.transaction.operations, ...step.more]
    : step.transaction.operations;
}

/**
 * A state of the document kept under a name, a safe point that the agent or the user
 * comes back to in one step rather than undoing step after step.
 */
export interface Checkpoint {
  readonly name: string;
  readonly document: Document;
  /** When it was kept, in milliseconds since 1970. */
  readonly at: number;
  /** The step after which it was kept, null for the document as it opened: where the list of the history shows it. */
  readonly after: Transaction | null;
}

/** How many checkpoints a document keeps; a new one beyond them drops the oldest. */
export const MAX_CHECKPOINTS = 30;

/**
 * Whether operations leave the document as they found it in a way that shows at a
 * glance: they add objects, change only those, and remove each of them again, as a
 * text that was written and then emptied. Anything else, or nothing, may change it.
 */
export function leavesNothing(operations: readonly Operation[]): boolean {
  const added = new Set<string>();
  const removed = new Set<string>();
  for (const operation of operations) {
    const id = operation.type === "add-object" ? operation.object.id : null;
    if (id !== null && !added.has(id)) {
      added.add(id);
    } else if (
      !(
        (operation.type === "remove-object" ||
          operation.type === "update-object") &&
        added.has(operation.id) &&
        !removed.has(operation.id)
      )
    ) {
      return false;
    } else if (operation.type === "remove-object") {
      removed.add(operation.id);
    }
  }
  return added.size > 0 && removed.size === added.size;
}

/** An update of an object. */
type Update = Extract<Operation, { type: "update-object" }>;

/**
 * Updates of objects made one after the other as one for each object, each field as the
 * last of them sets it; null where another operation is among them.
 */
function oneForEach(operations: readonly Operation[]): Update[] | null {
  const updates = new Map<Id, Update>();
  for (const operation of operations) {
    if (operation.type !== "update-object") {
      return null;
    }
    const { type, id, patch } = operation;
    updates.set(id, {
      type,
      id,
      patch: { ...updates.get(id)?.patch, ...patch } as ObjectPatch,
    });
  }
  return [...updates.values()];
}

/**
 * Two steps that only update objects as one with one update for each of them, as an
 * arrow key held down with a thousand objects selected makes hundreds of steps, which
 * undo took seconds for: what undoes them gives each field its value from before the
 * first, and doing them again the one that it has now. Null where they do more.
 */
function joinedUpdates(document: Document, inverses: readonly Operation[]) {
  const undone = oneForEach(inverses);
  return (
    undone && {
      inverses: undone,
      operations: undone.map(({ type, id, patch }): Update => {
        const now = document.objects[id] as unknown as Record<string, unknown>;
        return {
          type,
          id,
          patch: Object.fromEntries(
            Object.keys(patch).map((key) => [key, now[key]]),
          ) as ObjectPatch,
        };
      }),
    }
  );
}

/**
 * Where the steps of an answer of the agent stand in the history: done, with how many
 * steps of others came after its first, which go back with it; or taken back, and
 * whether redo brings it back next.
 */
export type TurnState =
  | { readonly done: true; readonly later: number }
  | { readonly done: false; readonly next: boolean };

/** The name of the one step that an answer taken back as a whole becomes. */
export const TURN_LABEL = "Changes of the answer";

/** All that a history holds, parked while the window works on another document. */
export interface HistoryState {
  readonly document: Document;
  readonly done: readonly Step[];
  readonly undone: readonly Step[];
  readonly revision: number;
  /** Its checkpoints; none where none was kept. */
  readonly checkpoints?: readonly Checkpoint[];
  /** What tells this drawing from any other, as History.drawing; a new drawing has none yet. */
  readonly drawing?: object | undefined;
}

export class History {
  #document: Document;
  readonly #done: Step[] = [];
  readonly #undone: Step[] = [];
  #checkpoints: Checkpoint[] = [];
  #revision = 0;
  #drawing: object = {};
  /** The answer of the agent that made each step, by its id, where one did. */
  readonly #turns = new WeakMap<Transaction, string>();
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
  /**
   * What a step does, completed before it is made by what holds for each, such as the
   * power that the drawing's material gives a layer that the step adds without one: the
   * main process sets it, with the user's library of materials.
   */
  completed:
    | ((
        document: Document,
        operations: readonly Operation[],
      ) => readonly Operation[])
    | null = null;
  /**
   * Hears of each step committed, by the step as the history keeps it, but of no undo,
   * redo or reset: the main process sets it, to bring the pictures that a step made
   * another size to 500 pixels per inch again.
   */
  committed: ((step: Transaction) => void) | null = null;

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

  /**
   * What tells the drawing that the history holds from any other that it held or will
   * hold, by what it is alone: the same while its steps go on and once it is taken up
   * again from a parked state, another one after a reset.
   */
  get drawing(): object {
    return this.#drawing;
  }

  /** Starts again with another document, such as one opened from a file, without steps. */
  reset(document: Document): void {
    this.#drawing = {};
    this.#document = document;
    this.#done.length = 0;
    this.#undone.length = 0;
    this.#checkpoints = [];
    this.#revision += 1;
  }

  /** What the history holds now, to take up again with resume. */
  park(): HistoryState {
    return {
      document: this.#document,
      done: [...this.#done],
      undone: [...this.#undone],
      revision: this.#revision,
      checkpoints: [...this.#checkpoints],
      drawing: this.#drawing,
    };
  }

  /** Takes up a history that was parked, with its steps, its checkpoints and its revision. */
  resume(state: HistoryState): void {
    this.#document = state.document;
    this.#done.splice(0, this.#done.length, ...state.done);
    this.#undone.splice(0, this.#undone.length, ...state.undone);
    this.#checkpoints = [...(state.checkpoints ?? [])];
    this.#revision = state.revision;
    this.#drawing = state.drawing ?? {};
  }

  /** The checkpoints, the oldest first. */
  get checkpoints(): readonly Checkpoint[] {
    return this.#checkpoints;
  }

  /**
   * Keeps the document as it is now under a name, in place of a checkpoint of that
   * name; beyond MAX_CHECKPOINTS, the oldest goes. Not a step: undo passes it by.
   */
  checkpoint(name: string, at: number = Date.now()): Checkpoint {
    const kept: Checkpoint = {
      name,
      document: this.#document,
      at,
      after: this.#done.at(-1)?.transaction ?? null,
    };
    this.#checkpoints = [
      ...this.#checkpoints.filter((each) => each.name !== name),
      kept,
    ].slice(-MAX_CHECKPOINTS);
    return kept;
  }

  /**
   * Brings back the document of a checkpoint as one step, which undo takes back like
   * any other: the document after it, or null for a name that no checkpoint has. A
   * document that is as the checkpoint kept it takes no step.
   */
  restore(name: string, author: Author): Document | null {
    const kept = this.#checkpoints.find((each) => each.name === name);
    if (!kept) {
      return null;
    }
    if (kept.document === this.#document) {
      return this.#document;
    }
    return this.commit({
      label: `Back to ${name}`,
      author,
      operations: [{ type: "set-document", document: kept.document }],
    });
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
    // Each round applies only what it adds, onto the document that the step made so far.
    let operations = this.completed
      ? this.completed(this.#document, transaction.operations)
      : transaction.operations;
    let applied = applyAll(this.#document, operations);
    const more = (added: readonly Operation[]) => {
      const next = applyAll(applied.document, added);
      operations = [...operations, ...added];
      applied = {
        document: next.document,
        inverses: [...next.inverses, ...applied.inverses],
      };
    };
    const slides = [
      ...slideOperations(applied.document, operations),
      ...alongSlides(applied.document, operations),
    ];
    if (slides.length > 0) {
      more(slides);
    }
    for (let round = 0; round < FOLLOW_ROUNDS; round += 1) {
      const moves = [
        ...followOperations(applied.document),
        ...(this.relink ? this.relink(applied.document) : []),
      ];
      if (moves.length === 0) {
        break;
      }
      more(moves);
    }
    // The texts along a curve take it as it is now, where the main process knows their font.
    const laid = this.layout ? this.layout(applied.document) : [];
    if (laid.length > 0) {
      more(laid);
    }
    const { document, inverses } = applied;
    this.#document = document;
    const newest = this.#done.at(-1);
    let made: Transaction | null;
    if (
      transaction.joins !== undefined &&
      newest?.transaction.joins === transaction.joins &&
      this.#undone.length === 0
    ) {
      // One step with the newest: its operations then these, undone the other way round.
      const joined = [...allOf(newest), ...operations];
      if (leavesNothing(joined)) {
        // A step that takes away all that it added, as a text written and emptied
        // again, is no step: undo never takes back what nobody sees.
        this.#done.pop();
        made = null;
      } else {
        const back = [...inverses, ...newest.inverses];
        const both = joinedUpdates(document, back);
        made = {
          ...newest.transaction,
          operations: both?.operations ?? joined,
        };
        this.#done[this.#done.length - 1] = {
          transaction: made,
          inverses: both?.inverses ?? back,
        };
      }
    } else {
      made = { ...transaction, operations };
      this.#done.push({ transaction: made, inverses });
    }
    this.#undone.length = 0;
    this.#revision += 1;
    if (made) {
      this.committed?.(made);
    }
    return document;
  }

  /**
   * Adds what a step led to after it, as though the step had made it too, such as a
   * picture brought to 500 pixels per inch of the size that the step gave it: undo
   * takes it back with the step, and redo brings it back with it. The step keeps its
   * label, its author, its answer and its place. Only for the newest step done, while
   * nothing is undone; whether it did. Throws the DocumentError of an operation that
   * is refused, and changes nothing then.
   */
  extend(step: Transaction, operations: readonly Operation[]): boolean {
    const newest = this.#done.at(-1);
    if (
      newest?.transaction !== step ||
      this.#undone.length > 0 ||
      operations.length === 0
    ) {
      return false;
    }
    const applied = applyAll(this.#document, operations);
    this.#document = applied.document;
    this.#done[this.#done.length - 1] = {
      transaction: step,
      inverses: [...applied.inverses, ...newest.inverses],
      more: [...(newest.more ?? []), ...operations],
    };
    this.#revision += 1;
    return true;
  }

  /**
   * Makes steps that are done one step under a label, such as the steps of the tools
   * that an agent ran in one call: each run of them in a row becomes one step, which
   * undo takes back and redo applies as one. A step of someone else between them stays
   * a step of its own, and one of them that is no longer done is left as it is. The
   * one step belongs to the answer that any of them was marked for, so that the chat
   * still takes the answer back. How many steps they are now.
   */
  merge(steps: readonly Transaction[], label: string): number {
    const ours = new Set(steps);
    const merged: Step[] = [];
    let run: Step[] = [];
    let count = 0;
    const close = () => {
      const [first] = run;
      if (first) {
        const transaction: Transaction = {
          label,
          author: first.transaction.author,
          operations: run.flatMap(allOf),
        };
        for (const step of run) {
          const turn = this.#turns.get(step.transaction);
          if (turn !== undefined) {
            this.#turns.set(transaction, turn);
          }
        }
        // Their operations in the order they were made, undone the other way round.
        merged.push({
          transaction,
          inverses: [...run].reverse().flatMap((step) => step.inverses),
        });
        count += 1;
      }
      run = [];
    };
    for (const step of this.#done) {
      if (ours.has(step.transaction)) {
        run.push(step);
      } else {
        close();
        merged.push(step);
      }
    }
    close();
    this.#done.splice(0, this.#done.length, ...merged);
    return count;
  }

  /**
   * Takes back steps as though they had never been made, the newest first, as long as
   * the newest step done is one of them: redo doesn't bring them back, as the steps of
   * a call that failed halfway. Those under a step of someone else stay. How many it
   * took back.
   */
  drop(steps: readonly Transaction[]): number {
    const ours = new Set(steps);
    let dropped = 0;
    for (
      let newest = this.#done.at(-1);
      newest && ours.has(newest.transaction);
      newest = this.#done.at(-1)
    ) {
      this.#done.pop();
      this.#document = applyAll(this.#document, newest.inverses).document;
      dropped += 1;
    }
    if (dropped > 0) {
      this.#revision += 1;
    }
    return dropped;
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

  /** Marks steps as those of an answer of the agent, by its id, which undoTurn takes back. */
  markTurn(turn: string, steps: readonly Transaction[]): void {
    for (const step of steps) {
      this.#turns.set(step, turn);
    }
  }

  /** The place of the first step done of an answer; -1 where none is done. */
  #firstOf(turn: string): number {
    return this.#done.findIndex(
      (step) => this.#turns.get(step.transaction) === turn,
    );
  }

  /**
   * Takes back the steps of an answer of the agent as one step, which redo brings back
   * as one, with every step that came after its first: those of the user or of a later
   * answer, which can't stay without them. How many steps went into it; none where no
   * step of the answer is done.
   */
  undoTurn(turn: string): number {
    const first = this.#firstOf(turn);
    if (first < 0) {
      return 0;
    }
    const steps = this.#done.splice(first);
    const transaction: Transaction = {
      label: TURN_LABEL,
      author: (steps[0] as Step).transaction.author,
      operations: steps.flatMap(allOf),
    };
    this.#turns.set(transaction, turn);
    // Their operations in the order they were made, undone the other way round.
    this.#done.push({
      transaction,
      inverses: [...steps].reverse().flatMap((step) => step.inverses),
    });
    this.undo();
    return steps.length;
  }

  /** Brings back an answer taken back, where redo would bring it next; whether it did. */
  redoTurn(turn: string): boolean {
    const next = this.#undone.at(-1);
    return (
      next !== undefined &&
      this.#turns.get(next.transaction) === turn &&
      this.redo() !== null
    );
  }

  /**
   * The document as undoTurn would leave it, without taking any step back: for a look
   * at what the answer changed. The document as it is where no step of it is done.
   */
  beforeTurn(turn: string): Document {
    const first = this.#firstOf(turn);
    let document = this.#document;
    for (const step of first < 0 ? [] : this.#done.slice(first).reverse()) {
      document = applyAll(document, step.inverses).document;
    }
    return document;
  }

  /** Where each answer of the agent with steps in the history stands, by its id. */
  turns(): Readonly<Record<string, TurnState>> {
    const states: Record<string, TurnState> = {};
    const next = this.#undone.at(-1);
    for (const step of this.#undone) {
      const turn = this.#turns.get(step.transaction);
      if (turn !== undefined) {
        states[turn] = { done: false, next: step === next };
      }
    }
    // An answer of which some step is done can be taken back, with the steps after it.
    const firsts = new Map<string, number>();
    const own = new Map<string, number>();
    this.#done.forEach((step, at) => {
      const turn = this.#turns.get(step.transaction);
      if (turn !== undefined) {
        if (!firsts.has(turn)) {
          firsts.set(turn, at);
        }
        own.set(turn, (own.get(turn) ?? 0) + 1);
      }
    });
    for (const [turn, first] of firsts) {
      states[turn] = {
        done: true,
        later: this.#done.length - first - (own.get(turn) as number),
      };
    }
    return states;
  }

  /** Applies the step that undo took back last; its label, or null without one. */
  redo(): string | null {
    const step = this.#undone.pop();
    if (!step) {
      return null;
    }
    const { document, inverses } = applyAll(this.#document, allOf(step));
    this.#document = document;
    // With what the step led to, which the next undo and redo take with it again.
    this.#done.push({ ...step, inverses });
    this.#revision += 1;
    return step.transaction.label;
  }
}

/** A step as the list of the history shows it: what it did, and the agent that did it, or null for the user. */
export interface HistoryEntry {
  readonly label: string;
  readonly agent: string | null;
}

/**
 * A checkpoint as the list of the history shows it: its name, and how many steps are
 * done where it was kept, null where the steps since changed so that none is the place.
 */
export interface CheckpointEntry {
  readonly name: string;
  readonly position: number | null;
}

/** The list of the history: the steps done, the oldest first, and those undone, the next first. */
export interface HistoryList {
  readonly done: readonly HistoryEntry[];
  readonly undone: readonly HistoryEntry[];
  /** The checkpoints, the oldest first; none where none was kept. */
  readonly checkpoints?: readonly CheckpointEntry[];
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
  // The steps in the order they were made, done or undone, to place each checkpoint.
  const made = [...history.steps, ...history.undone];
  const position = (after: Transaction | null) => {
    if (after === null) {
      return 0;
    }
    const at = made.indexOf(after);
    return at === -1 ? null : at + 1;
  };
  return {
    done: history.steps.map(entryOf),
    undone: history.undone.map(entryOf),
    ...(history.checkpoints.length > 0
      ? {
          checkpoints: history.checkpoints.map((each) => ({
            name: each.name,
            position: position(each.after),
          })),
        }
      : {}),
  };
}
