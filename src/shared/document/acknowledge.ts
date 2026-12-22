/**
 * The findings of the check that stay as they are: those that the user or the agent let
 * stand, which the check then no longer lists, and those that came with a file or a
 * template as it was put in, which the check lists as such and the chat never gives
 * the agent back by itself. Both are kept in the document by the keys of check.ts, so
 * that they hold in the project file and an undo takes them back; a finding let stand
 * also by its place, so that it stays let stand where a tool draws its objects anew.
 */

import { checkReport, type Finding, sourceKeys, standsAmong } from "./check.ts";
import type { Machine } from "./machines.ts";
import {
  type AcceptedPlace,
  type CheckMarks,
  type Document,
  type Id,
  MAX_CHECK_MARKS,
  platesOf,
  STEP_KEY,
} from "./model.ts";
import { applyAll, type Operation } from "./operations.ts";
import { namesCup } from "./x1-rotary.ts";

/** The ids that a key names, after its kind. */
function idsOf(key: string): Id[] {
  return key.slice(key.indexOf(":") + 1).split("+");
}

/**
 * Whether a key names what is there: objects or groups of the document, a step of one of
 * its plates, as a finding across the devices does, or the cup that its artboard is round.
 */
export function namesWhatIsThere(document: Document, key: string): boolean {
  return idsOf(key).every(
    (id) =>
      document.objects[id] !== undefined ||
      document.groups?.[id] !== undefined ||
      namesCup(document, id) ||
      (STEP_KEY.test(id) && Number.parseInt(id, 10) < platesOf(document)),
  );
}

/**
 * The keys that still name something of the document, the newest last, at most
 * MAX_CHECK_MARKS: those of objects that went are of no use any more.
 */
function kept(document: Document, keys: readonly string[]): string[] {
  return [...new Set(keys)]
    .filter((key) => namesWhatIsThere(document, key))
    .slice(-MAX_CHECK_MARKS);
}

/** The marks with a list in place of another, without the lists that are empty. */
function marked(
  marks: CheckMarks,
  list: keyof CheckMarks,
  keys: readonly string[] | readonly AcceptedPlace[],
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

/** The places of the findings of some keys, by their kinds, where the findings name one. */
function placesOf(
  findings: readonly Finding[],
  keys: ReadonlySet<string>,
): AcceptedPlace[] {
  return findings.flatMap((finding) =>
    finding.places.flatMap((place) =>
      keys.has(place.key) && place.x !== undefined && place.y !== undefined
        ? [{ kind: finding.kind, x: place.x, y: place.y }]
        : [],
    ),
  );
}

/**
 * The step that lets findings stand, by their keys and, where the findings of the check
 * are given, by their places too: the check lists them no more, nor any of their kinds
 * found again where they lie, as on a path drawn anew; and the chat gives them the agent
 * no more. Null where they all stand already.
 */
export function acknowledgeEdit(
  document: Document,
  keys: readonly string[],
  findings: readonly Finding[] = [],
): { label: string; operations: Operation[] } | null {
  const before = document.check?.accepted ?? [];
  const known = new Set(before);
  const fresh = keys.filter((key) => !known.has(key));
  if (fresh.length === 0) {
    return null;
  }
  const stood = document.check?.places ?? [];
  const stands = standsAmong(stood);
  const places = placesOf(findings, new Set(fresh)).filter(
    (place) => !stands(place.kind, [place.x, place.y]),
  );
  const accepted = marked(
    document.check ?? {},
    "accepted",
    kept(document, [...before, ...fresh]),
  );
  return {
    label:
      fresh.length === 1
        ? "Leave a finding as it is"
        : "Leave findings as they are",
    operations: [
      {
        type: "set-check",
        check:
          places.length > 0
            ? marked(
                accepted ?? {},
                "places",
                [...stood, ...places].slice(-MAX_CHECK_MARKS),
              )
            : accepted,
      },
    ],
  };
}

/**
 * The step that shows findings that were let stand again: those of the keys, with the
 * places where the findings given that stand lie, or all of them without keys. Null
 * where none of them stands.
 */
export function restoreEdit(
  document: Document,
  keys?: readonly string[],
  findings: readonly Finding[] = [],
): { label: string; operations: Operation[] } | null {
  const before = document.check?.accepted ?? [];
  const stood = document.check?.places ?? [];
  const shown = keys && new Set(keys);
  const left = shown ? before.filter((key) => !shown.has(key)) : [];
  const gone = standsAmong(shown ? placesOf(findings, shown) : []);
  const placesLeft = shown
    ? stood.filter((place) => !gone(place.kind, [place.x, place.y]))
    : [];
  if (left.length === before.length && placesLeft.length === stood.length) {
    return null;
  }
  // Where findings stand, the document has marks.
  const accepted = marked(document.check as CheckMarks, "accepted", left);
  return {
    label: "Show findings again",
    operations: [
      {
        type: "set-check",
        check: accepted && marked(accepted, "places", placesLeft),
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
  return withKeys(
    after,
    operations,
    sourceKeys(after, addedIds(operations), own),
  );
}

/** The objects that operations add, by their ids. */
export function addedIds(operations: readonly Operation[]): Id[] {
  return operations.flatMap((operation) =>
    operation.type === "add-object" ? [operation.object.id] : [],
  );
}

/**
 * The operations of such a step with the keys that sourceKeys found for the document
 * after it, as in the thread of the work, where the check of many shapes holds up no
 * window.
 */
export function withKeys(
  after: Document,
  operations: readonly Operation[],
  keys: readonly string[],
): Operation[] {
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
