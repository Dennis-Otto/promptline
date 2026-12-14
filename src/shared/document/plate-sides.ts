/**
 * The steps that give a plate a back and take it away again, as decision 0476 says:
 * a back is an empty plate put in after its front, the plates after it moving one
 * place on. Apart from sides.ts, whose plain geometry the check takes, as these need
 * the plates.
 * docs/decisions/0476-each-plate-is-made-on-a-machine-of-its-own-and-turns-over-for-its-back-in-two-jobs.md
 */
import type { BackSide, Placement } from "./assembly.ts";
import { bedOnPlate } from "./bed.ts";
import {
  type Blank,
  backAt,
  type Document,
  DocumentError,
  MAX_PLATES,
  type PlateBack,
  plateArtboard,
  plateLeft,
  platesOf,
  plateTop,
  type SideAlign,
  type SideFlip,
} from "./model.ts";
import type { Operation } from "./operations.ts";
import { movedBy, plateObjects } from "./plates.ts";
import { backOf } from "./sides.ts";
import { variantsOf } from "./variants.ts";

/** An edit of the plates: its label and its steps. */
export interface SidesEdit {
  readonly label: string;
  readonly operations: Operation[];
}

/**
 * The assembly with the backs of its parts that lie on plates after one, counted from
 * 0, a number of places on or back, as the plates move; null where none moves.
 */
function shiftedAssembly(document: Document, after: number, by: number) {
  const assembly = document.assembly;
  const moves = (placement: Placement) =>
    placement.back !== undefined && placement.back.plate > after;
  if (!assembly || !Object.values(assembly.parts).some(moves)) {
    return null;
  }
  return {
    ...assembly,
    parts: Object.fromEntries(
      Object.entries(assembly.parts).map(([id, placement]) => [
        id,
        moves(placement)
          ? {
              ...placement,
              back: {
                ...(placement.back as BackSide),
                plate: (placement.back as BackSide).plate + by,
              },
            }
          : placement,
      ]),
    ),
  };
}

/**
 * The step that puts an empty plate in after a plate, counted from 0, the plates after
 * it moving one place on with what lies on them, their names, machines and backs, and
 * the photo of the bed with the plate that it lies under; null where the drawing takes
 * the most plates already, or has variants.
 */
export function insertPlateEdit(
  document: Document,
  after: number,
  label: string,
): SidesEdit | null {
  const plates = platesOf(document);
  if (plates >= MAX_PLATES || variantsOf(document).length > 0) {
    return null;
  }
  const later = Array.from(
    { length: plates - after - 1 },
    (_, k) => plates - 1 - k,
  );
  const moves = later.flatMap((each) =>
    movedBy(
      document,
      plateObjects(document, each),
      plateLeft(document, each + 1) - plateLeft(document, each),
      plateTop(document, each + 1) - plateTop(document, each),
    ),
  );
  const shift = <T>(
    list: readonly T[] | undefined,
    empty: T,
  ): T[] | undefined =>
    list === undefined
      ? undefined
      : [...list.slice(0, after + 1), empty, ...list.slice(after + 1)];
  const names = shift(document.plateNames, "");
  const machines = shift(document.plateMachines, "");
  const backs = document.plateBacks?.map((back) =>
    back.plate > after ? { ...back, plate: back.plate + 1 } : back,
  );
  const bed = document.bed;
  const under = bed?.plate ?? 0;
  const turned = shiftedAssembly(document, after, 1);
  return {
    label,
    operations: [
      ...moves,
      ...(bed && under > after
        ? [{ type: "set-bed" as const, bed: bedOnPlate(bed, under + 1) }]
        : []),
      ...(turned ? [{ type: "set-assembly" as const, assembly: turned }] : []),
      {
        type: "set-plates",
        plates: plates + 1,
        ...(names ? { names } : {}),
        ...(machines ? { machines } : {}),
        ...(backs ? { backs } : {}),
      },
    ],
  };
}

/** What a back is to be: how it turns over, how its job finds the blank, and its blank or margin. */
export interface BackWish {
  readonly flip?: SideFlip | undefined;
  readonly align?: SideAlign | undefined;
  readonly blank?: Blank | null | undefined;
  readonly margin?: number | undefined;
}

/** Why a plate can't have two sides, as a sentence to the user or the agent; null where it can. */
export function twoSidedProblem(
  document: Document,
  at: number,
  align: SideAlign,
): string | null {
  const plates = platesOf(document);
  if (!Number.isInteger(at) || at < 0 || at >= plates) {
    return `There is no plate ${at + 1}: the drawing takes ${plates}.`;
  }
  if (backAt(document, at)) {
    return `Plate ${at + 1} is the back of plate ${at}: give the front, plate ${at}.`;
  }
  const machine = plateArtboard(document, at).machine;
  if (machine !== undefined && /^o1/.test(machine)) {
    return `Plate ${at + 1} is printed on the O1, which turns nothing over: print the back as a plate of its own.`;
  }
  if (machine === "c1" && align === "jig") {
    return `Plate ${at + 1} is cut on the C1, whose blade cuts no blank out of a sheet to hold it: find it by a frame.`;
  }
  if (!backOf(document, at) && variantsOf(document).length > 0) {
    return "The drawing has variants, whose drafts lie where the plate of the back would: pick one first.";
  }
  if (!backOf(document, at) && plates >= MAX_PLATES) {
    return `The drawing takes the most plates already, ${MAX_PLATES}.`;
  }
  return null;
}

/**
 * The step that gives a plate, counted from 0, a back, or changes the back that it has:
 * a new back is an empty plate put in after it, made on its machine, which the user
 * or the agent then draws the back onto; a DocumentError where it can't have one, and
 * null where the back is as wished already.
 */
export function backEdit(
  document: Document,
  at: number,
  wish: BackWish = {},
): SidesEdit | null {
  const had = backOf(document, at);
  // The C1's blade cuts no blank to hold, so it finds the blank by a frame unless told.
  const align =
    wish.align ??
    had?.align ??
    (Number.isInteger(at) && plateArtboard(document, at).machine === "c1"
      ? "frame"
      : "jig");
  const problem = twoSidedProblem(document, at, align);
  if (problem) {
    throw new DocumentError(problem);
  }
  const blank = wish.blank === undefined ? had?.blank : wish.blank;
  const margin = wish.margin ?? had?.margin;
  const back: PlateBack = {
    plate: at + 1,
    flip: wish.flip ?? had?.flip ?? "sideways",
    align,
    ...(blank ? { blank } : {}),
    ...(margin === undefined ? {} : { margin }),
  };
  if (had) {
    if (JSON.stringify(had) === JSON.stringify(back)) {
      return null;
    }
    return {
      label: `Change the back of plate ${at + 1}`,
      operations: [
        {
          type: "set-plates",
          plates: platesOf(document),
          backs: (document.plateBacks as readonly PlateBack[]).map((each) =>
            each.plate === back.plate ? back : each,
          ),
        },
      ],
    };
  }
  const made = insertPlateEdit(
    document,
    at,
    `Engrave plate ${at + 1} on both sides`,
  ) as SidesEdit;
  const last = made.operations[made.operations.length - 1] as Extract<
    Operation,
    { type: "set-plates" }
  >;
  return {
    label: made.label,
    operations: [
      ...made.operations.slice(0, -1),
      { ...last, backs: [...(last.backs ?? []), back] },
    ],
  };
}

/**
 * The step that makes a plate, counted from 0, one of one side again: its back goes,
 * and its plate with it where it holds nothing; null for a plate without a back.
 */
export function oneSideEdit(document: Document, at: number): SidesEdit | null {
  const had = backOf(document, at);
  if (!had) {
    return null;
  }
  // A back that the drawing has lies in its backs.
  const backs = (document.plateBacks as readonly PlateBack[]).filter(
    (each) => each !== had,
  );
  const plates = platesOf(document);
  const empty = plateObjects(document, had.plate).length === 0;
  if (!empty) {
    return {
      label: `Engrave plate ${at + 1} on one side`,
      operations: [{ type: "set-plates", plates, backs }],
    };
  }
  // The empty plate of the back goes, the plates after it moving one place back.
  const later = Array.from(
    { length: plates - had.plate - 1 },
    (_, k) => had.plate + 1 + k,
  );
  const unshift = <T>(list: readonly T[] | undefined): T[] | undefined =>
    list?.filter((_, each) => each !== had.plate);
  const names = unshift(document.plateNames);
  const machines = unshift(document.plateMachines);
  const bed = document.bed;
  const under = bed?.plate ?? 0;
  const turned = shiftedAssembly(document, had.plate, -1);
  return {
    label: `Engrave plate ${at + 1} on one side`,
    operations: [
      ...later.flatMap((each) =>
        movedBy(
          document,
          plateObjects(document, each),
          plateLeft(document, each - 1) - plateLeft(document, each),
          plateTop(document, each - 1) - plateTop(document, each),
        ),
      ),
      ...(bed && under > had.plate
        ? [{ type: "set-bed" as const, bed: bedOnPlate(bed, under - 1) }]
        : []),
      ...(turned ? [{ type: "set-assembly" as const, assembly: turned }] : []),
      {
        type: "set-plates",
        plates: plates - 1,
        ...(names ? { names } : {}),
        ...(machines ? { machines } : {}),
        backs: backs.map((each) =>
          each.plate > had.plate ? { ...each, plate: each.plate - 1 } : each,
        ),
      },
    ],
  };
}
