/**
 * What the user did to the drawing beside the chat, for the agent: the steps of its
 * answers that they took back or brought back, and their own steps by hand. An agent that
 * hears nothing of it draws again what the user just took away, as it knows only its own
 * calls.
 */

import type { History, Transaction } from "../../shared/document/history.ts";
import type { Operation } from "../../shared/document/operations.ts";

/** How many steps of a kind the note names; the rest it counts. */
const NAMED = 6;

/** What the user did in one drawing since the agent last heard of it. */
interface Since {
  /** The steps of an agent that they took back, by the first operation of each, which a step keeps when others join it. */
  readonly back: Map<Operation, string>;
  /** Those that they brought back, which the agent believes to be gone. */
  readonly again: Map<Operation, string>;
  /** The steps by hand that the agent knows of. */
  readonly known: WeakSet<Transaction>;
}

/** The labels of steps as a line names them: each once with how often, the first few of them. */
function named(labels: readonly string[]): string {
  const counts = new Map<string, number>();
  for (const label of labels) {
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  const each = [...counts].map(([label, count]) =>
    count > 1 ? `"${label}" ${count} times` : `"${label}"`,
  );
  const more = each.length - NAMED;
  return more > 0
    ? `${each.slice(0, NAMED).join(", ")} and ${more} more`
    : each.join(", ");
}

const byAgent = (step: Transaction) => step.author.kind === "agent";

export class UserChanges {
  readonly #history: History;
  /** By the drawing, so that each tab has its own. */
  readonly #since = new WeakMap<object, Since>();

  constructor(history: History) {
    this.#history = history;
  }

  #here(): Since {
    const { drawing } = this.#history;
    const kept = this.#since.get(drawing) ?? {
      back: new Map(),
      again: new Map(),
      known: new WeakSet(),
    };
    this.#since.set(drawing, kept);
    return kept;
  }

  /**
   * Goes back or on in the history as the user asked for in the window or on the phone,
   * and keeps which steps of an agent that took away or brought back.
   */
  byUser<T>(go: () => T): T {
    const before = this.#history.steps;
    const answer = go();
    const after = this.#history.steps;
    const { back, again } = this.#here();
    const move = (
      moved: readonly Transaction[],
      from: Map<Operation, string>,
      to: Map<Operation, string>,
    ) => {
      for (const step of moved.filter(byAgent)) {
        // An answer taken back as a whole is one step with the operations of all of its
        // steps: brought back, those are there again, each by its own name.
        const own = step.operations.filter((each) => from.delete(each));
        if (own.length === 0) {
          to.set(step.operations[0] as Operation, step.label);
        }
      }
    };
    const was = new Set(before);
    const is = new Set(after);
    move(
      before.filter((step) => !is.has(step)),
      again,
      back,
    );
    move(
      after.filter((step) => !was.has(step)),
      back,
      again,
    );
    return answer;
  }

  /**
   * What the agent reads with a message of what the user did since the last, short;
   * empty where they did nothing, or where the agent is `new` here and reads the
   * drawing as it is anyway. From then on it knows.
   */
  note(isNew = false): string {
    const { back, again, known } = this.#here();
    const own = this.#history.steps.filter(
      (step) => !byAgent(step) && !known.has(step),
    );
    for (const step of own) {
      known.add(step);
    }
    const said = [
      ...(back.size > 0
        ? [
            `took back ${named([...back.values()])}, which stays away unless this message asks for it`,
          ]
        : []),
      ...(again.size > 0 ? [`brought back ${named([...again.values()])}`] : []),
      ...(own.length > 0
        ? [`changed by hand: ${named(own.map(({ label }) => label))}`]
        : []),
    ];
    back.clear();
    again.clear();
    return isNew || said.length === 0
      ? ""
      : `\n\n(A note of Promptline: since your last answer the user ${said.join("; ")}. Go on from the drawing as it is now, which get_document reads.)`;
  }
}
