/**
 * The chat's side of the history: what was done to the drawing and by whom, back and
 * forth in it, and the checkpoints. An agent that undid blindly, a step at a time, took
 * back steps of the user among its own and never heard of it.
 */
import { z } from "zod";
import {
  type History,
  type HistoryEntry,
  historyList,
} from "../../shared/document/history.ts";
import { DocumentError } from "../../shared/document/model.ts";
import type { Tool, Workspace } from "./workspace.ts";

/** How many steps read_history lists unless told, and at most. */
export const LISTED_STEPS = 20;
export const MOST_LISTED_STEPS = 200;

/** Who made a step: the user, or the agent of a client by its name. */
const madeBy = (entry: HistoryEntry) => entry.agent ?? "user";

/** Steps as the agent reads them, each by its place in the history, counted from 1. */
function stepEntries(entries: readonly HistoryEntry[], first: number) {
  return entries.map((entry, at) => ({
    step: first + at,
    did: entry.label,
    by: madeBy(entry),
  }));
}

/** The places in the history that undo and redo go to, each as a call asks for it. */
interface Way {
  readonly steps?: number | undefined;
  readonly to?: number | undefined;
}

const wayInput = (what: string, to: string) => ({
  steps: z.number().int().min(1).optional().describe(what),
  to: z.number().int().min(0).optional().describe(to),
});

/** How many steps are done once a call went its way; a DocumentError for a place out of reach. */
function goalOf(way: Way, done: number, all: number, back: boolean): number {
  if (way.steps !== undefined && way.to !== undefined) {
    throw new DocumentError("Give steps or to, one of them.");
  }
  const { steps = 0, to = back ? done - steps : done + steps } = way;
  if (back ? to < 0 || to > done : to < done || to > all) {
    const there = back ? done : all - done;
    throw new DocumentError(
      `${there} step(s) can be ${back ? "taken back" : "brought back"}, so ${way.to === undefined ? `${steps} can't` : `the history can't go ${back ? "back" : "on"} to step ${to}`}: read_history lists them.`,
    );
  }
  return to;
}

/** Takes the history to a place, and tells the window. */
function wentTo(workspace: Workspace, goal: number) {
  const { history } = workspace;
  history.goTo(goal);
  workspace.changed(history.document);
}

/** The steps of a history in the order they were made, done or taken back. */
function allSteps(history: History): readonly HistoryEntry[] {
  const { done, undone } = historyList(history);
  return [...done, ...undone];
}

export const HISTORY_TOOLS = [
  {
    name: "read_history",
    title: "Read the history",
    description: `Lists what was done to the drawing, as the history panel shows it, the newest step first: each step with its number, what it did (did) and who made it (by): the user, or the agent of a client by its name. Of a long history the newest ${LISTED_STEPS}; limit lists more, and before those before a step. Also how many steps are done, those that undo took back and redo would bring back (undone, the next first), and the checkpoints with the step after which each was kept. Read it where the user asks what you or they changed, or to go back to an earlier state: undo takes its numbers. It changes nothing.`,
    input: {
      limit: z
        .number()
        .int()
        .min(1)
        .max(MOST_LISTED_STEPS)
        .optional()
        .describe(`How many steps to list, ${LISTED_STEPS} unless given`),
      before: z
        .number()
        .int()
        .min(1)
        .optional()
        .describe("Only the steps before the step of this number"),
    },
    readOnly: true,
    run: (
      workspace: Workspace,
      { limit, before }: { limit?: number; before?: number },
    ) => {
      const { done, undone, checkpoints } = historyList(workspace.history);
      const count = limit ?? LISTED_STEPS;
      const end = Math.min(done.length, (before ?? done.length + 1) - 1);
      const start = Math.max(0, end - count);
      return {
        done: done.length,
        steps: stepEntries(done.slice(start, end), start + 1).reverse(),
        ...(start > 0
          ? {
              more: `${start} earlier step(s): read_history with before ${start + 1}`,
            }
          : {}),
        ...(undone.length > 0
          ? {
              undone: stepEntries(undone.slice(0, count), done.length + 1),
              ...(undone.length > count
                ? { moreUndone: undone.length - count }
                : {}),
            }
          : {}),
        ...(checkpoints
          ? {
              checkpoints: checkpoints.map(({ name, position }) => ({
                name,
                after: position,
              })),
            }
          : {}),
      };
    },
  },
  {
    name: "undo",
    title: "Undo",
    description:
      "Takes back the newest step of the history, whoever made it, or with steps so many of them, or with to every step after the one of this number, as read_history numbers them, 0 for all of them: at once, rather than a call for each. Where steps of the user would go with several, it is refused and names them, unless users is true, only where the user asked for that. redo brings back what went until a new step is made. Returns the label of the step (undone, null without one) and who made it (by): tell the user where it was theirs; of several, each with its number, and how many steps are done then.",
    input: {
      ...wayInput(
        "How many of the newest steps to take back; 1 unless given",
        "The number of the step that stays as the newest, as read_history gives it; 0 takes back all of them",
      ),
      users: z
        .boolean()
        .optional()
        .describe(
          "Whether steps of the user may go with several, only where the user asked for it; false unless given",
        ),
    },
    readOnly: false,
    run: (
      workspace: Workspace,
      { users, ...way }: Way & { users?: boolean | undefined },
    ) => {
      const { history } = workspace;
      const { done } = historyList(history);
      if (way.steps === undefined && way.to === undefined) {
        const newest = done.at(-1);
        const label = history.undo();
        workspace.changed(history.document);
        return { undone: label, ...(newest ? { by: madeBy(newest) } : {}) };
      }
      const goal = goalOf(way, done.length, done.length, true);
      const going = stepEntries(done.slice(goal), goal + 1).reverse();
      const theirs = going.filter((step) => step.by === "user");
      if (theirs.length > 0 && users !== true) {
        throw new DocumentError(
          `${theirs.length} of these ${going.length} steps are the user's own: ${theirs
            .slice(0, LISTED_STEPS)
            .map(({ step, did }) => `${step} ${did}`)
            .join(
              ", ",
            )}. Nothing was taken back: give users true only where the user asked for theirs to go too, else take back your own steps after them alone.`,
        );
      }
      wentTo(workspace, goal);
      return { undone: going, done: goal };
    },
  },
  {
    name: "redo",
    title: "Redo",
    description:
      "Applies the step that undo took back last, or with steps so many of them, or with to all up to the one of this number, as read_history numbers them. Returns the label of the step (redone, null without one) and who made it (by); of several, each with its number, and how many steps are done then.",
    input: wayInput(
      "How many steps to bring back; 1 unless given",
      "The number of the last step to bring back, as read_history gives it",
    ),
    readOnly: false,
    run: (workspace: Workspace, way: Way) => {
      const { history } = workspace;
      const { done, undone } = historyList(history);
      if (way.steps === undefined && way.to === undefined) {
        const [next] = undone;
        const label = history.redo();
        workspace.changed(history.document);
        return { redone: label, ...(next ? { by: madeBy(next) } : {}) };
      }
      const all = allSteps(history);
      const goal = goalOf(way, done.length, all.length, false);
      const coming = stepEntries(all.slice(done.length, goal), done.length + 1);
      wentTo(workspace, goal);
      return { redone: coming, done: goal };
    },
  },
  {
    name: "checkpoint",
    title: "Keep a checkpoint",
    description:
      "Keeps the document as it is now under a name, a safe point to come back to with restore_checkpoint in one step, instead of a long row of undo: take one before a risky change, such as combining many shapes or nesting. A checkpoint of the same name is replaced. It isn't a step of the history; the history panel shows it, and the user can go back to it there too. Kept with the open document while Promptline runs, not in the project file; the last 30.",
    input: {
      name: z
        .string()
        .trim()
        .min(1)
        .max(80)
        .describe("A short name, such as before nesting"),
    },
    readOnly: false,
    run: (workspace: Workspace, { name }: { name: string }) => {
      const history = workspace.history;
      const replaced = history.checkpoints.some((each) => each.name === name);
      history.checkpoint(name);
      // The history panel shows it, as a change of the history.
      workspace.changed(history.document);
      return {
        name,
        replaced,
        steps: history.steps.length,
        checkpoints: history.checkpoints.length,
      };
    },
  },
  {
    name: "restore_checkpoint",
    title: "Go back to a checkpoint",
    description:
      "Brings back the document as a checkpoint kept it, as one step, which undo takes back like any other: whatever was done since, by the agent or the user. Returns whether anything changed.",
    input: {
      name: z.string().min(1).describe("The name of the checkpoint"),
    },
    readOnly: false,
    run: (workspace: Workspace, { name }: { name: string }) => {
      const history = workspace.history;
      const before = history.document;
      const restored = history.restore(name, {
        kind: "agent",
        client: workspace.client,
      });
      if (!restored) {
        const names = history.checkpoints.map((each) => each.name);
        throw new DocumentError(
          names.length === 0
            ? `There is no checkpoint ${name}: none was kept; checkpoint keeps one.`
            : `There is no checkpoint ${name}; there are ${names.join(", ")}.`,
        );
      }
      workspace.changed(restored);
      return { restored: name, changed: restored !== before };
    },
  },
  {
    name: "list_checkpoints",
    title: "List the checkpoints",
    description:
      "The checkpoints of the open document, the oldest first: each with its name, when it was kept, how many steps of the history were done then (null where the history since went another way), and how many objects it holds.",
    input: {},
    readOnly: true,
    run: (workspace: Workspace) => {
      const history = workspace.history;
      const positions = historyList(history).checkpoints ?? [];
      return {
        checkpoints: history.checkpoints.map((each, at) => ({
          name: each.name,
          kept: new Date(each.at).toISOString(),
          steps: positions[at]?.position ?? null,
          objects: Object.keys(each.document.objects).length,
        })),
      };
    },
  },
] as unknown as readonly Tool[];
