import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import type { Facing, Placement } from "../src/shared/document/assembly.ts";
import type { Point } from "../src/shared/document/path-data.ts";
import type { ChosenPart } from "../src/shared/solid/build.ts";
import { partFits } from "../src/shared/solid/fit.ts";
import { freeMoves, moveProblems } from "../src/shared/solid/moves.ts";
import type { SolidPart } from "../src/shared/solid/parts.ts";
import { cpuClock } from "./cpu-time.ts";
import { ASSEMBLED, boxDocument, planOf, T } from "./solid-check-box.ts";
import {
  freeMovesBefore,
  moveProblemsBefore,
  partFitsBefore,
} from "./solid-fit-reference.ts";

/** A circle round a middle, as 32 short lines. */
function circle(x: number, y: number, radius: number): Point[] {
  return Array.from(
    { length: 32 },
    (_, at): Point => [
      x + radius * Math.cos((at * Math.PI) / 16),
      y + radius * Math.sin((at * Math.PI) / 16),
    ],
  );
}

/** A rectangle by its corner and size. */
function rectangle(x: number, y: number, width: number, height: number) {
  return [
    [x, y],
    [x + width, y],
    [x + width, y + height],
    [x, y + height],
  ] as Point[];
}

/** A part of the plates by its outline and holes, as the build takes it. */
function part(id: string, outline: Point[], holes: Point[][] = []): SolidPart {
  const xs = outline.map((point) => point[0]);
  const ys = outline.map((point) => point[1]);
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return {
    id,
    name: id,
    plate: 0,
    box: { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y },
    outline,
    holeLines: holes,
  } as unknown as SolidPart;
}

/** The panels of the box of the check tests, and parts with holes and pins that go in them. */
const PANELS = planOf(boxDocument(), ASSEMBLED).planned.map(
  (each) => each.part,
);
const LIBRARY: readonly SolidPart[] = [
  ...PANELS,
  part("Front", rectangle(0, 0, 100, 60), [
    circle(30, 30, 7),
    rectangle(20, 44, 20, 6),
  ]),
  part("Hub", circle(206.75, 6.75, 6.75)),
  part("Pin", rectangle(300, 0, 6, 6)),
  // Thinner than half the material: its edge points lie outside its box.
  part("Shim", rectangle(500, 0, 30, 1)),
];

const FACINGS: readonly Facing[] = [
  "up",
  "down",
  "front",
  "back",
  "left",
  "right",
];

/** The parts placed one way each, by their places in LIBRARY. */
function placedAt(
  picks: readonly (readonly [number, number, number, number, number, number])[],
): ChosenPart[] {
  return picks.map(([index, x, y, z, facing, turn], at) => {
    const chosen = LIBRARY[index % LIBRARY.length] as SolidPart;
    return {
      part: chosen,
      name: `${chosen.name} ${at}`,
      placement: {
        at: [x, y, z],
        facing: FACINGS[facing % FACINGS.length] as Facing,
        turn: (turn % 4) * 90,
      } satisfies Placement,
    };
  });
}

/** All that the fit and the moves of the parts give, as before and as now. */
function same(placed: readonly ChosenPart[], thickness = T): void {
  assert.deepEqual(
    partFits(placed, thickness),
    partFitsBefore(placed, thickness),
  );
  placed.forEach((_, only) => {
    assert.deepEqual(
      partFits(placed, thickness, only),
      partFitsBefore(placed, thickness, only),
    );
  });
  assert.deepEqual(
    freeMoves(placed, thickness),
    freeMovesBefore(placed, thickness),
  );
  assert.deepEqual(
    moveProblems(placed, thickness, {}),
    moveProblemsBefore(placed, thickness, {}),
  );
}

describe("the fit of each part, kept while it and the parts near it stay", () => {
  it("is the fit and the moves of every part against all the others", () => {
    // Places on a coarse grid of 3 mm, so that parts touch, overlap and sit in holes.
    const pick = fc.tuple(
      fc.nat(LIBRARY.length - 1),
      fc.integer({ min: 0, max: 40 }).map((at) => at * 3),
      fc.integer({ min: 0, max: 30 }).map((at) => at * 3),
      fc.integer({ min: 0, max: 20 }).map((at) => at * 3),
      fc.nat(5),
      fc.nat(3),
    );
    fc.assert(
      fc.property(
        fc.array(pick, { minLength: 1, maxLength: 24, size: "max" }),
        fc.nat(),
        (picks, moved) => {
          const placed = placedAt(picks);
          same(placed);
          // Again, the fits kept; then one part elsewhere, the others kept.
          same(placed);
          const changed = [...placed];
          const at = moved % placed.length;
          const one = changed[at] as ChosenPart;
          changed[at] = {
            ...one,
            placement: {
              ...one.placement,
              at: [one.placement.at[0] + 3, one.placement.at[1], 3],
            },
          };
          same(changed);
        },
      ),
      { numRuns: 60 },
    );
  });

  it("is the fit of boxes assembled side by side, of another thickness too", () => {
    const { planned } = planOf(boxDocument(), ASSEMBLED);
    const boxes = Array.from({ length: 12 }, (_, copy) =>
      planned.map(
        (each): ChosenPart => ({
          ...each,
          name: `${each.name} ${copy}`,
          part: { ...each.part },
          placement: {
            ...each.placement,
            at: [
              each.placement.at[0] + (copy % 4) * 101,
              each.placement.at[1] + Math.floor(copy / 4) * 61,
              each.placement.at[2],
            ],
          },
        }),
      ),
    ).flat();
    same(boxes);
    same(boxes, 4);
    same(boxes);
  });

  it("works out again only the parts round one that moved", () => {
    const { planned } = planOf(boxDocument(), ASSEMBLED);
    const boxes = Array.from({ length: 40 }, (_, copy) =>
      planned.map(
        (each): ChosenPart => ({
          ...each,
          name: `${each.name} ${copy}`,
          part: { ...each.part },
          placement: {
            ...each.placement,
            at: [
              each.placement.at[0] + copy * 130,
              each.placement.at[1],
              each.placement.at[2],
            ],
          },
        }),
      ),
    ).flat();
    // The quickest of two runs, as a busy computer slows one now and then.
    const best = (work: () => void) =>
      Math.min(
        ...[0, 1].map(() => {
          const spent = cpuClock();
          work();
          return spent();
        }),
      );
    const first = best(() => partFitsBefore(boxes, T));
    partFits(boxes, T);
    const again = best(() => partFits(boxes, T));
    assert.ok(
      again * 4 < first,
      `The fit kept took ${Math.round(again)} ms, worked out ${Math.round(first)} ms.`,
    );
  });
});
