/**
 * An inlay as the window and the chat make it: the page makes its step, then the
 * inserts nest onto their plate beside the main process, each way that the nesting
 * tries shown on the canvas, and the inlay with its nesting is one step at the end,
 * which undo takes back at once. Escape ends the nesting and keeps the inlay as it was
 * made, the inserts where their shapes lay; a step of the drawing meanwhile ends both.
 */
import type { Document } from "../shared/document/model.ts";
import { lookOf, type NestProgress } from "../shared/document/nest-job.ts";
import { applyAll, type Operation } from "../shared/document/operations.ts";
import { nestParts, platesOf } from "../shared/document/plates.ts";
import { membersOf } from "../shared/document/refs.ts";
import type { NestLook } from "../shared/nest-look.ts";
import type { Nesting } from "./nesting.ts";

/**
 * How an inlay ended: made, with how many inserts its nesting left over and how many
 * plates the drawing then takes, `stopped` where Escape ended the nesting, null where
 * it wasn't asked; or cancelled, as the drawing changed meanwhile, and then nothing
 * changes.
 */
export type InlayOutcome =
  | {
      readonly kind: "made";
      readonly nested:
        | { readonly left: number; readonly plates: number }
        | "stopped"
        | null;
    }
  | { readonly kind: "cancelled" };

/**
 * Makes an inlay of the step that the page made of the drawing as the history has it
 * now: nests its inserts where asked, and shows each way that the nesting tries, then
 * commits the inlay with its nesting and only then shows nothing more.
 */
export async function inlayShown(
  nesting: Nesting,
  history: { readonly document: Document },
  made: { readonly label: string; readonly operations: readonly Operation[] },
  show: (look: NestLook | null) => void,
  commit: (label: string, operations: Operation[]) => void,
  nest = true,
): Promise<InlayOutcome> {
  const start = history.document;
  if (!nest) {
    commit(made.label, [...made.operations]);
    return { kind: "made", nested: null };
  }
  const after = applyAll(start, [...made.operations]).document;
  const inserts = made.operations.flatMap((operation) =>
    operation.type === "add-group" && operation.group.inlay?.part === "insert"
      ? [operation.group.id]
      : [],
  );
  // Each insert moves with its number, as one part, onto the plate after the base.
  const parts = nestParts(
    after,
    inserts.flatMap((group) => membersOf(after, group)),
    new Set(inserts),
  );
  show(lookOf(after, null));
  try {
    const outcome = await nesting.run(
      { document: after, parts, from: platesOf(after) - 1 },
      (told) => show(lookOf(after, told as NestProgress)),
    );
    if (history.document !== start) {
      return { kind: "cancelled" };
    }
    if (outcome.kind === "cancelled") {
      commit(made.label, [...made.operations]);
      return { kind: "made", nested: "stopped" };
    }
    // There are inserts to nest, as the step makes one for each shape.
    const result = outcome.result as NonNullable<typeof outcome.result>;
    commit(made.label, [...made.operations, ...result.operations]);
    return {
      kind: "made",
      nested: { left: result.left, plates: result.plates },
    };
  } finally {
    show(null);
  }
}
