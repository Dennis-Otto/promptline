/**
 * The slots and the tabs of a kit brought to the board that it is cut from: drawn for
 * plywood of 4 mm, a kit wobbles in one of 3 mm, and drawn for 3 mm, it doesn't go
 * together in one of 4 mm. Each slot as wide as they were drawn becomes as wide as the
 * board, and a fit wider where one is given, about its middle line; each tab stands out as
 * far as the board is thick; everything else stays as it is and where it is. A slot is a
 * notch of an outline, a hole of a path, or a rectangle of its own that lies in a part. A
 * box and a kit of add_mechanism draw their own from their numbers, so they stay. Plain
 * functions, so that the check, the window and the chat change them alike.
 */
import { solidParts } from "../solid/parts.ts";
import {
  type KeepSlots,
  keepingSlots,
  keepSlotsEdit,
  SAME_WIDTH,
  slotFeaturesOf,
} from "./keep-slots.ts";
import {
  type Document,
  DocumentError,
  type DrawObject,
  type Id,
  layerHolding,
  type Rect,
} from "./model.ts";
import { applyAll, type Operation } from "./operations.ts";
import type { Reshaped } from "./scale.ts";

/** The slots to change: the width they have, the board they take, and how much wider than it they become. */
export interface SlotsToBoard {
  readonly from: number;
  readonly thickness: number;
  readonly fit?: number | undefined;
}

/** The step that brings the slots to the board, how many slots and tabs change, and what stays by its numbers. */
export interface SlotsBrought {
  readonly label: string;
  readonly operations: Operation[];
  readonly slots: number;
  readonly tabs: number;
  /** The boxes and the kits among the objects, which draw their slots from their own thickness. */
  readonly numbers: readonly Id[];
}

/** Whether an object lies as it is drawn, only moved, turned or mirrored: what is 3 mm wide in it is 3 mm wide on the plate. */
function lifeSize({ transform: [a, b, c, d] }: DrawObject): boolean {
  return (
    Math.abs(Math.hypot(a, b) - 1) < 1e-6 &&
    Math.abs(Math.hypot(c, d) - 1) < 1e-6 &&
    Math.abs(a * c + b * d) < 1e-6
  );
}

/** The width of a rectangle that is a slot: its shorter side, and which side that is; null for a square. */
function slotSide(
  rect: Rect,
): { side: "width" | "height"; width: number } | null {
  return rect.width === rect.height
    ? null
    : rect.width < rect.height
      ? { side: "width", width: rect.width }
      : { side: "height", width: rect.height };
}

/** The objects that are holes of a part, each by its id. */
function holes(document: Document): ReadonlySet<Id> {
  return new Set(
    solidParts(document).flatMap((part) =>
      part.sources.slice(1).map((source) => source.object),
    ),
  );
}

/** Whether an object of a group draws itself from the numbers of its box or its kit. */
const byNumbers = (document: Document, object: DrawObject): boolean => {
  const group = document.groups?.[object.group ?? ""];
  return !!(group?.box || group?.mechanism);
};

/**
 * The step that brings the slots and the tabs of the objects to a board; no operations
 * where none is as wide as said. What is locked stays. A DocumentError for a thickness
 * or a width that isn't above 0, or a fit that closes the slots.
 */
export function slotsToBoardEdit(
  document: Document,
  ids: readonly Id[],
  { from, thickness, fit = 0 }: SlotsToBoard,
): SlotsBrought {
  if (!(from > 0 && thickness > 0 && Number.isFinite(from + thickness))) {
    throw new DocumentError(
      "The width of the slots and the thickness of the material are more than 0 mm.",
    );
  }
  if (!(thickness + fit > 0)) {
    throw new DocumentError(
      "The fit is added to the thickness, so it leaves the slots wider than 0 mm.",
    );
  }
  const width = Math.round((thickness + fit) * 10_000) / 10_000;
  const bring = keepingSlots(thickness, { from, width, depth: thickness });
  const inPart = holes(document);
  const operations: Operation[] = [];
  const numbers = new Set<Id>();
  let [slots, tabs] = [0, 0];
  for (const id of ids) {
    const object = document.objects[id];
    if (
      !object ||
      object.locked ||
      layerHolding(document, id).locked ||
      !lifeSize(object)
    ) {
      continue;
    }
    if (byNumbers(document, object)) {
      numbers.add(object.group as Id);
      continue;
    }
    if (object.kind === "rect" && inPart.has(id)) {
      const slot = slotSide(object);
      if (
        slot &&
        Math.abs(slot.width - from) <= SAME_WIDTH &&
        slot.width !== width
      ) {
        slots += 1;
        // About its middle line, whichever way the rectangle is turned.
        const by = (slot.width - width) / 2;
        const [a, b, c, d, e, f] = object.transform;
        const [x, y] =
          slot.side === "width" ? [a * by, b * by] : [c * by, d * by];
        operations.push({
          type: "update-object",
          id,
          patch: { [slot.side]: width, transform: [a, b, c, d, e + x, f + y] },
        });
      }
    } else if (object.kind === "path") {
      // Those that already are as wide as the board and its fit, or as long, stay.
      const features = slotFeaturesOf(object.d, from).filter(
        (feature) =>
          Math.abs(
            feature.width - (feature.kind === "slot" ? width : thickness),
          ) > 1e-3,
      );
      if (features.length > 0) {
        slots += features.filter(({ kind }) => kind === "slot").length;
        tabs += features.filter(({ kind }) => kind === "tab").length;
        operations.push({
          type: "update-object",
          id,
          // Its numbers and relations no longer draw it.
          patch: {
            // A path with a slot is path data.
            d: bring(object.d, [1, 0, 0, 1, 0, 0]) as string,
            ...(object.generator ? { generator: undefined } : {}),
            ...(object.constraints ? { constraints: undefined } : {}),
          },
        });
      }
    }
  }
  return {
    label: `Bring the slots to ${thickness} mm`,
    operations,
    slots,
    tabs,
    numbers: [...numbers],
  };
}

/** A size that keeps the slots, and where they were drawn for another board, the width that they have now. */
export interface BringSlots extends KeepSlots {
  readonly from?: number | undefined;
}

/** What bringing slots to a board and a size did: how many slots and tabs, and what draws its own by its numbers. */
export interface SlotsMade extends Reshaped {
  readonly slots: number;
  readonly tabs: number;
  readonly numbers: readonly Id[];
}

/**
 * The step that scales objects keeping their slots, brings slots of a width to the board
 * where `from` says one, or both, the slots first. A DocumentError where nothing would
 * change, as without a slot of that width.
 */
export function bringSlotsEdit(
  document: Document,
  ids: readonly Id[],
  wanted: BringSlots,
): SlotsMade {
  const { from, ...size } = wanted;
  if (from === undefined) {
    return { ...keepSlotsEdit(document, ids, size), numbers: [] };
  }
  const { thickness, fit } = size;
  const brought = slotsToBoardEdit(document, ids, { from, thickness, fit });
  const sized = [size.scale, size.width, size.height, size.diameter].some(
    (each) => each !== undefined,
  );
  if (brought.operations.length === 0) {
    throw new DocumentError(
      brought.numbers.length > 0
        ? "A box or a kit draws its slots from its numbers: change its thickness instead."
        : `None of these has a slot or a tab of about ${from} mm that would change.`,
      {
        key:
          brought.numbers.length > 0 ? "slots.byNumbers" : "slots.noneSoWide",
        values: { size: from },
      },
    );
  }
  if (!sized) {
    return {
      ...brought,
      parts: [],
      locked: ids.filter((id) => document.objects[id]?.locked),
    };
  }
  const after = applyAll(document, brought.operations).document;
  // The slots have the width of the board and the fit now, which the scale keeps.
  const done = keepSlotsEdit(after, ids, { ...size, fit: undefined });
  return {
    ...done,
    operations: [...brought.operations, ...done.operations],
    numbers: brought.numbers,
  };
}

/** How far from the thickness of the board a width still is that of a slot, as a factor each way. */
const NEAR = 2;

/**
 * The width that the slots of the objects have, to a tenth of a mm: that of the most of
 * them, the one nearest to the thickness among as many; null without a slot between half
 * and twice as wide as the board is thick, as wider gaps are those between fingers.
 */
export function slotWidthOf(
  document: Document,
  ids: readonly Id[],
  thickness: number,
): number | null {
  const counts = (width: number) =>
    width >= thickness / NEAR && width <= thickness * NEAR;
  const inPart = holes(document);
  const many = new Map<number, number>();
  const add = (width: number) => {
    const tenth = Math.round(width * 10) / 10;
    many.set(tenth, (many.get(tenth) ?? 0) + 1);
  };
  for (const id of ids) {
    const object = document.objects[id];
    if (!object || !lifeSize(object) || byNumbers(document, object)) {
      continue;
    }
    if (object.kind === "rect" && inPart.has(id)) {
      const slot = slotSide(object);
      if (slot && counts(slot.width)) {
        add(slot.width);
      }
    } else if (object.kind === "path") {
      for (const { kind, width } of slotFeaturesOf(object.d, counts)) {
        if (kind === "slot") {
          add(width);
        }
      }
    }
  }
  const [most] = [...many].sort(
    ([one, times], [two, others]) =>
      others - times ||
      Math.abs(one - thickness) - Math.abs(two - thickness) ||
      one - two,
  );
  return most ? most[0] : null;
}
