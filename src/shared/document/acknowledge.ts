/**
 * The findings of the check that stay as they are: those that the user or the agent let
 * stand, which the check then no longer lists, and those that came with a file or a
 * template as it was put in, which the check lists as such and the chat never gives
 * the agent back by itself. Both are kept in the document by the keys of check.ts, so
 * that they hold in the project file and an undo takes them back.
 */

import { checkReport, type Finding, sourceKeys } from "./check.ts";
import type { Machine } from "./machines.ts";
import {
  type CheckMarks,
  type Document,
  type Id,
  MAX_CHECK_MARKS,
} from "./model.ts";
import { applyAll, type Operation } from "./operations.ts";

/** The ids that a key names, after its kind. */
function idsOf(key: string): Id[] {
  return key.slice(key.indexOf(":") + 1).split("+");
}

/**
 * The keys that still name objects or groups of the document, the newest last, at most
 * MAX_CHECK_MARKS: those of objects that went are of no use any more.
 */
function kept(document: Document, keys: readonly string[]): string[] {
  const there = (id: Id) =>
    document.objects[id] !== undefined || document.groups?.[id] !== undefined;
  return [...new Set(keys)]
    .filter((key) => idsOf(key).every(there))
    .slice(-MAX_CHECK_MARKS);
}

/** The marks with a list of keys in place of another, without the lists that are empty. */
function marked(
  marks: CheckMarks,
  list: keyof CheckMarks,
  keys: readonly string[],
): CheckMarks | null {
  const { [list]: _old, ...rest } = marks;
  const made = keys.length > 0 ? { ...rest, [list]: keys } : rest;
  return Object.keys(made).length > 0 ? made : null;
}

/** The keys of the objects and pairs of findings. */
export function keysOf(findings: readonly Finding[]): string[] {
  return [
    ...new Set(
      findings.flatMap((finding) => finding.places.map((place) => place.key)),
    ),
  ];
}

/**
 * The step that lets findings stand, by their keys: the check lists them no more, and
 * the chat gives them the agent no more. Null where they all stand already.
 */
export function acknowledgeEdit(
  document: Document,
  keys: readonly string[],
): { label: string; operations: Operation[] } | null {
  const before = document.check?.accepted ?? [];
  const fresh = keys.filter((key) => !before.includes(key));
  if (fresh.length === 0) {
    return null;
  }
  return {
    label:
      fresh.length === 1
        ? "Leave a finding as it is"
        : "Leave findings as they are",
    operations: [
      {
        type: "set-check",
        check: marked(
          document.check ?? {},
          "accepted",
          kept(document, [...before, ...fresh]),
        ),
      },
    ],
  };
}

/**
 * The step that shows findings that were let stand again: those of the keys, or all of
 * them without keys. Null where none of them stands.
 */
export function restoreEdit(
  document: Document,
  keys?: readonly string[],
): { label: string; operations: Operation[] } | null {
  const before = document.check?.accepted ?? [];
  const left = keys ? before.filter((key) => !keys.includes(key)) : [];
  if (left.length === before.length) {
    return null;
  }
  return {
    label: "Show findings again",
    operations: [
      {
        type: "set-check",
        // Where findings stand, the document has marks.
        check: marked(document.check as CheckMarks, "accepted", left),
      },
    ],
  };
}

/**
 * The operations of a step that puts in a file or a template, with the keys of the
 * findings that its own shapes bring as they come, such as a detail of an SVG finer
 * than the kerf: the check marks them as in the template, and the chat leaves them be.
 */
export function withSource(
  document: Document,
  operations: readonly Operation[],
  own: readonly Machine[] = [],
): Operation[] {
  const after = applyAll(document, operations).document;
  const added = operations.flatMap((operation) =>
    operation.type === "add-object" ? [operation.object.id] : [],
  );
  const keys = sourceKeys(after, added, own);
  if (keys.length === 0) {
    return [...operations];
  }
  return [
    ...operations,
    {
      type: "set-check",
      check: marked(
        after.check ?? {},
        "source",
        kept(after, [...(after.check?.source ?? []), ...keys]),
      ),
    },
  ];
}

/** How many findings of the document the user or the agent let stand, as the check finds them now. */
export function acceptedCount(
  document: Document,
  own: readonly Machine[] = [],
): number {
  return keysOf(checkReport(document, own).accepted).length;
}
