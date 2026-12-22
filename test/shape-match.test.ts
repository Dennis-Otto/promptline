import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { loopsInMm, MATERIAL_SCALE } from "../src/shared/camera/material.ts";
import {
  areaOf,
  assignShapes,
  type Loops,
  lengthOf,
  makeUp,
  matchShape,
  middleOf,
  type Point,
  sampled,
  splitShape,
  tolerance,
} from "../src/shared/camera/shape-match.ts";
import { inZone } from "../src/shared/document/bed.ts";
import type { Matrix } from "../src/shared/document/model.ts";
import { piecesOf } from "../src/shared/document/region.ts";
import { cpuClock } from "./cpu-time.ts";

/** A circle of points about a middle. */
function circle(cx: number, cy: number, r: number, count = 48): Point[] {
  return Array.from({ length: count }, (_, at): Point => {
    const angle = (at / count) * 2 * Math.PI;
    return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
  });
}

// Parts of a design, as an X1 would cut them: none of them looks the same turned
// over, but the plate, whose hole alone tells its ends apart.
const ELL: Loops = [
  [
    [0, 0],
    [40, 0],
    [40, 12],
    [14, 12],
    [14, 34],
    [0, 34],
  ],
];
const PLATE: Loops = [
  [
    [0, 0],
    [60, 0],
    [60, 24],
    [0, 24],
  ],
  circle(12, 12, 5).reverse(),
];
const FLAG: Loops = [
  [
    [0, 0],
    [36, 6],
    [30, 22],
    [8, 30],
  ],
];
const BOOT: Loops = [
  [
    [0, 0],
    [18, 0],
    [18, 26],
    [44, 26],
    [44, 40],
    [0, 40],
  ],
];
const DROP: Loops = [
  [
    [0, 0],
    [30, 10],
    [36, 30],
    [20, 44],
    [4, 30],
  ],
];

/** Loops turned over first where flipped, turned by degrees about 0, 0, then moved. */
function laid(
  loops: Loops,
  turn: number,
  flip: boolean,
  dx: number,
  dy: number,
): Point[][] {
  const angle = (turn * Math.PI) / 180;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const side = flip ? -1 : 1;
  return loops.map((loop) =>
    loop.map(
      ([x, y]): Point => [
        cos * side * x - sin * y + dx,
        sin * side * x + cos * y + dy,
      ],
    ),
  );
}

/**
 * Shapes as the O1's scan finds them: drawn into pixels at 2 px/mm on the board, the
 * pixels of shapes that touch as one, and traced again within a quarter mm.
 */
function scanned(shapes: readonly Loops[]): Point[][][] {
  const [width, height] = [330 * MATERIAL_SCALE, 420 * MATERIAL_SCALE];
  const cells = new Uint8Array(width * height);
  for (const shape of shapes) {
    // Each pixel whose middle lies in the shape.
    const xs = shape.flat().map(([x]) => x * MATERIAL_SCALE);
    const ys = shape.flat().map(([, y]) => y * MATERIAL_SCALE);
    for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y += 1) {
      for (let x = Math.floor(Math.min(...xs)); x <= Math.max(...xs); x += 1) {
        if (
          inZone(shape, [
            (x + 0.5) / MATERIAL_SCALE,
            (y + 0.5) / MATERIAL_SCALE,
          ])
        ) {
          cells[y * width + x] = 1;
        }
      }
    }
  }
  const loops = loopsInMm({ cells, width, height });
  return piecesOf(loops).map((piece) => [
    [...piece.outline],
    ...piece.holes.map((hole) => [...hole]),
  ]);
}

/** A point moved by a matrix. */
function moved([a, b, c, d, e, f]: Matrix, [x, y]: Point): Point {
  return [a * x + c * y + e, b * x + d * y + f];
}

/** How far the points of a reference laid by a matrix lie from where they should lie. */
function off(matrix: Matrix, reference: Loops, wanted: Point[][]): number {
  let most = 0;
  for (const [index, loop] of reference.entries()) {
    for (const [at, point] of loop.entries()) {
      const [x, y] = moved(matrix, point);
      const [wx, wy] = (wanted[index] as Point[])[at] as Point;
      most = Math.max(most, Math.hypot(x - wx, y - wy));
    }
  }
  return most;
}

describe("the measures of a loop", () => {
  it("knows its area, length and middle", () => {
    const square: Point[] = [
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
    ];
    assert.equal(areaOf(square), 100);
    assert.equal(areaOf([...square].reverse()), 100);
    assert.equal(lengthOf(square), 40);
    assert.deepEqual(middleOf(square), [5, 5]);
    // A loop without area keeps its first point as its middle.
    assert.deepEqual(
      middleOf([
        [3, 4],
        [5, 4],
        [7, 4],
      ]),
      [3, 4],
    );
  });

  it("is sampled evenly along its length", () => {
    const points = sampled(
      [
        [0, 0],
        [10, 0],
        [10, 10],
        [0, 10],
      ],
      8,
    );
    assert.equal(points.length, 8);
    assert.deepEqual(points[1], [5, 0]);
    assert.deepEqual(points[3], [10, 5]);
    assert.deepEqual(points[7], [0, 5]);
    // A loop of one point twice has no length: each sample lies on it.
    assert.deepEqual(
      sampled(
        [
          [2, 2],
          [2, 2],
        ],
        3,
      ),
      [
        [2, 2],
        [2, 2],
        [2, 2],
      ],
    );
  });

  it("allows outlines a mm apart, more for large ones", () => {
    assert.equal(tolerance(100), 1);
    assert.equal(tolerance(10000), 2.5);
  });

  it("knows whether some of many areas make one together", () => {
    // Each way to choose some of the areas, tried one by one.
    const tried = (
      areas: readonly number[],
      many: number,
      area: number,
      slack: number,
    ): boolean =>
      many === 0
        ? Math.abs(area) <= slack
        : areas.some((each, at) =>
            tried(areas.slice(at + 1), many - 1, area - each, slack),
          );
    let seed = 7;
    const random = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    let made = 0;
    for (let round = 0; round < 400; round += 1) {
      // Whole numbers, some of them more than once.
      const areas = Array.from({ length: 4 + Math.floor(random() * 5) }, () =>
        Math.floor(10 + random() * 30),
      ).sort((one, two) => two - one);
      const many = 2 + Math.floor(random() * 3);
      const area = Math.floor(random() * 180);
      const slack = Math.floor(random() * 4);
      const wanted = tried(areas, many, area, slack);
      made += Number(wanted);
      assert.equal(
        makeUp(areas, many, area, slack),
        wanted,
        `${many} of ${areas.join(", ")} make ${area} ± ${slack}`,
      );
    }
    assert.ok(made > 50 && made < 350);
  });

  it("looks no longer than it must among many areas", () => {
    // Four million ways to choose four, each tried before.
    const areas = Array.from({ length: 100 }, (_, at) => 900 - at * 0.01);
    const spent = cpuClock();
    assert.equal(makeUp(areas, 4, 3500, 420), true);
    assert.equal(makeUp(areas, 4, 5000, 600), false);
    assert.equal(makeUp(areas, 3, 1500, 180), false);
    assert.equal(makeUp(Array(200).fill(900), 4, 3150, 30), false);
    assert.ok(spent() < 1000);
  });
});

describe("a shape found again", () => {
  it("is found shifted and turned", () => {
    for (const turn of [0, 37, -90, 150]) {
      const wanted = laid(ELL, turn, false, 120, 80);
      const [found] = scanned([wanted]);
      const match = matchShape(ELL, found as Loops);
      assert.ok(match, `No match turned ${turn}°`);
      assert.equal(match.flipped, false);
      assert.ok(
        Math.abs(match.turn - turn) < 1.5,
        `Turned ${match.turn}° for ${turn}°`,
      );
      assert.ok(off(match.matrix, ELL, wanted) < 0.8);
      assert.ok(match.error < 0.5, `Error ${match.error}`);
    }
  });

  it("is found turned over only where that is allowed", () => {
    const wanted = laid(FLAG, 90, true, 150, 200);
    const [found] = scanned([wanted]);
    assert.equal(matchShape(FLAG, found as Loops), null);
    const match = matchShape(FLAG, found as Loops, { flip: true });
    assert.ok(match);
    assert.equal(match.flipped, true);
    assert.ok(off(match.matrix, FLAG, wanted) < 0.8);
    // The matrix turns the reference over: its determinant is -1.
    const [a, b, c, d] = match.matrix;
    assert.ok(Math.abs(a * d - b * c + 1) < 1e-9);
  });

  it("lies upright where its shape fits several ways, its holes deciding", () => {
    // A plate turned half round: its outline fits both ways, its hole only one.
    const wanted = laid(PLATE, 180, false, 200, 100);
    const [found] = scanned([wanted]);
    const match = matchShape(PLATE, found as Loops, { flip: true });
    assert.ok(match);
    assert.ok(off(match.matrix, PLATE, wanted) < 0.8);
    // A disc fits every way: it isn't turned at all.
    const disc: Loops = [circle(0, 0, 15, 72)];
    const [round] = scanned([laid(disc, 0, false, 60, 60)]);
    const still = matchShape(disc, round as Loops, { flip: true });
    assert.ok(still);
    assert.equal(still.turn, 0);
    assert.equal(still.flipped, false);
  });

  it("lies as it was cut where its holes fit as many ways as its outline", () => {
    const square = (x: number, y: number, side: number): Point[] => [
      [x, y],
      [x + side, y],
      [x + side, y + side],
      [x, y + side],
    ];
    const hole = (x: number, y: number) => circle(x, y, 4).reverse();
    // A tag, a plate for four screws, and a ring.
    const parts: readonly Loops[] = [
      [square(0, 0, 60), hole(30, 30)],
      [square(0, 0, 60), hole(8, 8), hole(52, 8), hole(52, 52), hole(8, 52)],
      [circle(0, 0, 30, 90), circle(0, 0, 11).reverse()],
    ];
    for (const [index, part] of parts.entries()) {
      for (const [dx, dy] of [
        [60.3, 70.6],
        [81.15, 60.35],
        [100.45, 90.9],
      ] as const) {
        const [found] = scanned([laid(part, 0, false, dx, dy)]);
        const match = matchShape(part, found as Loops, { flip: true });
        assert.ok(match);
        assert.equal(match.flipped, false, `Part ${index} at ${dx}`);
        assert.ok(
          Math.abs(match.turn) <= 1,
          `Part ${index} at ${dx} turned ${match.turn}°`,
        );
      }
    }
  });

  it("refuses a decoy and a shape of another size", () => {
    // A disc of the area of the boot, and the boot made larger by a fifth.
    const decoy: Loops = [
      circle(100, 100, Math.sqrt(areaOf(BOOT[0] as Point[]) / Math.PI)),
    ];
    const [found] = scanned([decoy]);
    assert.equal(matchShape(BOOT, found as Loops, { flip: true }), null);
    const larger = laid(
      [BOOT[0]?.map(([x, y]): Point => [x * 1.2, y * 1.2]) as Point[]],
      0,
      false,
      100,
      100,
    );
    const [big] = scanned([larger]);
    assert.equal(matchShape(BOOT, big as Loops), null);
    // A tolerance given decides alone.
    const [boot] = scanned([laid(BOOT, 10, false, 100, 100)]);
    assert.equal(matchShape(BOOT, boot as Loops, { tolerance: 0.001 }), null);
  });

  it("takes a hole with a point twice as it is", () => {
    const [found] = scanned([laid(PLATE, 20, false, 80, 80)]) as [Point[][]];
    const [outline, hole] = found as [Point[], Point[]];
    const twice: Loops = [outline, [...hole, hole.at(-1) as Point]];
    assert.ok(matchShape(PLATE, twice));
  });

  it("matches nothing to nothing", () => {
    assert.equal(matchShape([], ELL), null);
    assert.equal(matchShape(ELL, []), null);
    assert.equal(
      matchShape(
        [
          [
            [0, 0],
            [1, 1],
          ],
        ],
        ELL,
      ),
      null,
    );
  });
});

describe("shapes that touch", () => {
  it("are parted where they are narrowest", () => {
    const one = laid(ELL, 0, false, 50, 50);
    const two = laid(DROP, 0, false, 89.5, 53);
    const [both] = scanned([one, two]);
    assert.ok(both);
    const pieces = splitShape(both, 2);
    assert.ok(pieces);
    assert.equal(pieces.length, 2);
    const areas = pieces
      .map((piece) => areaOf(piece[0] as Point[]))
      .sort((a, b) => a - b);
    const wanted = [areaOf(ELL[0] as Point[]), areaOf(DROP[0] as Point[])].sort(
      (a, b) => a - b,
    );
    for (const [at, area] of areas.entries()) {
      const want = wanted[at] as number;
      assert.ok(Math.abs(area - want) < 0.15 * want);
    }
  });

  it("are parted however large they are", () => {
    // Two plates of 100 mm with a neck between them: 330,000 cells to look at.
    const plates: Loops = [
      [
        [0, 0],
        [100, 0],
        [100, 46],
        [100.5, 46],
        [100.5, 0],
        [200.5, 0],
        [200.5, 100],
        [100.5, 100],
        [100.5, 54],
        [100, 54],
        [100, 100],
        [0, 100],
      ],
    ];
    const pieces = splitShape(plates, 2);
    assert.equal(pieces?.length, 2);
    for (const piece of pieces ?? []) {
      assert.ok(Math.abs(areaOf(piece[0] as Point[]) - 10_000) < 150);
    }
  });

  it("are left whole where they never fall apart", () => {
    const square: Loops = [
      [
        [0, 0],
        [20, 0],
        [20, 20],
        [0, 20],
      ],
    ];
    assert.equal(splitShape(square, 2), null);
  });
});

describe("the parts of a design on the shapes that a scan found", () => {
  it("lays each part onto its shape, wherever and however it lies", () => {
    // Shifted and turned, turned half round, turned over, two that touch, one left
    // out, and a decoy of the area of the plate.
    const parts = [ELL, PLATE, FLAG, BOOT, DROP, laid(ELL, 0, false, 0, 0)];
    const where = [
      laid(ELL, 33, false, 60, 60),
      laid(PLATE, 180, false, 200, 60),
      laid(FLAG, -70, true, 60, 200),
      laid(BOOT, 0, false, 150, 150),
      laid(DROP, 0, false, 193.5, 178),
    ];
    const decoy: Loops = [
      circle(250, 330, Math.sqrt(areaOf(PLATE[0] as Point[]) / Math.PI)),
    ];
    const found = scanned([...where, decoy]);
    const assignment = assignShapes(parts, found, { flip: true });
    // The second ell has no shape: it is missing, the decoy is a stranger.
    assert.deepEqual(assignment.missing, [5]);
    assert.equal(assignment.strangers.length, 1);
    const stranger = found[assignment.strangers[0] as number] as Loops;
    assert.ok(Math.abs(middleOf(stranger[0] as Point[])[0] - 250) < 1);
    assert.equal(assignment.matched.length, 5);
    for (const each of assignment.matched) {
      const wanted = where[each.part] as Point[][];
      const away = off(each.match.matrix, parts[each.part] as Loops, wanted);
      assert.ok(away < 1, `Part ${each.part} lies ${away} mm off`);
    }
    const flag = assignment.matched.find((each) => each.part === 2);
    assert.equal(flag?.match.flipped, true);
    const touching = assignment.matched.filter((each) => each.touching);
    assert.deepEqual(touching.map((each) => each.part).sort(), [3, 4]);
  });

  it("lays parts of one shape onto the shapes in the order that they are found", () => {
    const parts = [PLATE, PLATE];
    const found = scanned([
      laid(PLATE, 0, false, 30, 30),
      laid(PLATE, 0, false, 30, 100),
    ]);
    const assignment = assignShapes(parts, found);
    assert.deepEqual(
      assignment.matched.map((each) => [each.part, each.found]),
      [
        [0, 0],
        [1, 1],
      ],
    );
  });

  it("leaves an offcut a stranger where a hundred parts are missing", () => {
    const parts = Array.from({ length: 100 }, (_, at) =>
      laid(ELL, 0, false, (at % 10) * 50, Math.floor(at / 10) * 40),
    );
    const offcut: Loops = [
      [
        [10, 10],
        [310, 10],
        [310, 20],
        [10, 20],
      ],
    ];
    const assignment = assignShapes(parts, [offcut], { flip: true });
    assert.equal(assignment.missing.length, 100);
    assert.deepEqual(assignment.strangers, [0]);
  });

  it("leaves a shape whole that holds no parts left", () => {
    // A large shape of the area of two plates that no two parts make.
    const slab: Loops = [
      [
        [20, 20],
        [140, 20],
        [140, 44],
        [20, 44],
      ],
    ];
    const assignment = assignShapes([ELL, FLAG], scanned([slab]));
    assert.deepEqual(assignment.missing, [0, 1]);
    assert.deepEqual(assignment.strangers, [0]);
    // A shape of the area of two parts that never falls apart is a stranger too.
    const block: Loops = [
      [
        [20, 20],
        [60, 20],
        [60, 52],
        [20, 52],
      ],
    ];
    const square: Loops = [
      [
        [0, 0],
        [20, 0],
        [20, 32],
        [0, 32],
      ],
    ];
    const whole = assignShapes([square, square], scanned([block]));
    assert.deepEqual(whole.strangers, [0]);
  });
});
