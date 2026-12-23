/**
 * The fix of a finding of the check that needs no eye for the design, as one step of the
 * history: of objects that lie on each other all but one go, of an outline drawn twice in
 * one path the second goes, and an outline left open is closed, where its ends meet or
 * lie so near each other that the gap is a slip. The slots of a kit drawn for another
 * board become as wide as the one that stands in them, in every part of the assembly.
 * What takes a decision, such as which of two parts moves, stays with the user and the
 * agent. Plain functions over the document.
 */
import { solidParts } from "../solid/parts.ts";
import type { Finding } from "./check.ts";
import { joinParts, worldParts } from "./join.ts";
import {
  type Document,
  type DrawObject,
  IDENTITY,
  type Id,
  layerHolding,
  processOf,
  stacked,
} from "./model.ts";
import { normalizeEdit } from "./normalize.ts";
import type { Operation } from "./operations.ts";
import { type Draft, toPathData } from "./path-data.ts";
import { emptiedGroups } from "./refs.ts";
import { JOIN_TOLERANCE, meetingSets } from "./rings.ts";
import { slotsToBoardEdit } from "./slots-to-board.ts";
import { holdEdit } from "./small-parts.ts";

/**
 * The widest gap in mm between the ends of an outline that a fix closes: a slip of the
 * mouse or of a drawing program, which is hard to see.
 */
export const GAP_CLOSED = 0.5;

/** A step of the history, as the window commits it. */
export interface Fix {
  readonly label: string;
  readonly operations: Operation[];
}

/** Whether an object may be changed: it is still there, and neither it nor its layer is locked. */
const free = (document: Document, id: Id) =>
  document.objects[id] !== undefined &&
  !(document.objects[id]?.locked || layerHolding(document, id).locked);

/** The step that keeps one of each pair of objects on each other: the lower, unless the upper can't go. */
function withoutDoubles(document: Document, finding: Finding): Fix | null {
  const gone = new Set<Id>();
  for (const { ids } of finding.places) {
    const [lower, upper] = ids as [Id, Id];
    const one = [upper, lower].find((id) => free(document, id));
    if (one !== undefined && !gone.has(lower) && !gone.has(upper)) {
      gone.add(one);
    }
  }
  return gone.size > 0
    ? {
        label: `Remove ${gone.size} doubled object(s)`,
        operations: [
          ...[...gone].map((id): Operation => ({ type: "remove-object", id })),
          ...emptiedGroups(document, [...gone]).map(
            (id): Operation => ({ type: "remove-group", id }),
          ),
        ],
      }
    : null;
}

/** The step that takes the lines away that lie on others of the same path. */
function withoutDoubleLines(document: Document, finding: Finding): Fix | null {
  // Where two paths share a line, one of them would open: they move apart by hand.
  const own = finding.places.flatMap(({ ids }) =>
    ids.length === 1 && free(document, ids[0] as Id) ? ids : [],
  );
  const operations = own.flatMap(
    (id) => normalizeEdit(document, [id])?.operations ?? [],
  );
  return operations.length > 0
    ? { label: "Remove the doubled lines", operations }
    : null;
}

/** What an outline is made with, which those joined into one have to share. */
const madeWith = (document: Document, id: Id) =>
  [
    layerHolding(document, id).id,
    processOf(document, id),
    document.objects[id]?.group ?? "",
  ].join("\n");

/**
 * The step that closes the outlines left open: single lines that meet end to end all
 * round become one path, that of the lowest, and a gap of at most GAP_CLOSED is closed.
 * What stays open with it is left as it is.
 */
function withoutGaps(document: Document, finding: Finding): Fix | null {
  const paths = new Map(
    stacked(document, finding.ids).flatMap((id): [Id, readonly Draft[]][] => {
      const object = document.objects[id] as DrawObject;
      return object.kind === "path" && free(document, id)
        ? [[id, worldParts(object)]]
        : [];
    }),
  );
  const operations: Operation[] = [];
  let outlines = 0;
  for (const gap of [JOIN_TOLERANCE, GAP_CLOSED]) {
    const open = [...paths].flatMap(([id, parts]) =>
      parts
        .filter((part) => !part.closed && part.anchors.length > 1)
        .map((part) => ({
          id,
          points: part.anchors.map(({ at }) => at),
          closed: false,
        })),
    );
    for (const ids of meetingSets(open, gap)) {
      const { parts } = joinParts(
        ids.flatMap((id) => paths.get(id) as readonly Draft[]),
        gap,
      );
      const [lowest, ...others] = [...paths.keys()].filter((id) =>
        ids.includes(id),
      ) as [Id, ...Id[]];
      if (
        !parts.every((part) => part.closed) ||
        new Set(ids.map((id) => madeWith(document, id))).size > 1
      ) {
        continue;
      }
      outlines += 1;
      for (const id of ids) {
        paths.delete(id);
      }
      operations.push(
        {
          type: "update-object",
          id: lowest,
          patch: {
            d: toPathData(parts),
            transform: IDENTITY,
            generator: undefined,
            constraints: undefined,
          },
        },
        ...others.map((id): Operation => ({ type: "remove-object", id })),
      );
    }
  }
  return outlines > 0
    ? { label: `Close ${outlines} outline(s)`, operations }
    : null;
}

/**
 * The step that brings every slot of the assembled parts as wide as those of the finding
 * to the board in them, and the tabs as long: the parts of a kit were drawn for one board.
 */
function withoutWrongSlots(document: Document, finding: Finding): Fix | null {
  if (!finding.slots) {
    return null;
  }
  const placed = new Set(Object.keys(document.assembly?.parts ?? {}));
  const ids = solidParts(document).flatMap((part) =>
    placed.has(part.id) ? part.sources.map(({ object }) => object) : [],
  );
  const { from, to } = finding.slots;
  const { label, operations } = slotsToBoardEdit(document, [...new Set(ids)], {
    from,
    thickness: to,
  });
  return operations.length > 0 ? { label, operations } : null;
}

/**
 * The step that fixes what it can of a finding at once; null for a finding that takes a
 * decision, or where all of it is locked.
 */
export function fixEdit(document: Document, finding: Finding): Fix | null {
  switch (finding.kind) {
    case "duplicate":
      return withoutDoubles(document, finding);
    case "double-line":
      return withoutDoubleLines(document, finding);
    case "open-cut":
      return withoutGaps(document, finding);
    case "pin-tight":
    case "pin-loose":
    case "slot-loose":
      return withoutWrongSlots(document, finding);
    // Two tabs keep a small part in its sheet.
    case "falls-through":
      return holdEdit(document, finding.size as number);
    default:
      return null;
  }
}
