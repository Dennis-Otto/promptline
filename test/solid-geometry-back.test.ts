import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  type Facing,
  frameOf,
  type Vector,
} from "../src/shared/document/assembly.ts";
import type { Point } from "../src/shared/document/path-data.ts";
import {
  type BodyFace,
  flatFaces,
  laserFace,
  loopsData,
  newFrame,
  OUTLINE_TOLERANCE,
  outlineDeviation,
  partLoops,
  partRead,
  READ_SKETCH,
  readLoops,
  readSteps,
  shapeSize,
  startIn,
} from "../src/shared/solid/back.ts";
import type { SolidPart } from "../src/shared/solid/parts.ts";
import {
  BASE_PLACED,
  boxDesign,
  circle,
  design,
  layer,
  partsById,
  rect,
} from "./solid-geometry-fixtures.ts";

const BASE = partsById(boxDesign()).base as SolidPart;

/** A vector without -0, which deepEqual tells from 0. */
function plain(vector: readonly number[]): number[] {
  return vector.map((value) => value + 0);
}

/** A square of a size at x, y. */
function square(x: number, y: number, size: number): Point[] {
  return [
    [x, y],
    [x + size, y],
    [x + size, y + size],
    [x, y + size],
  ];
}

/** The faces of a plate of 50 × 50 × 3 mm flat on the floor, as SolidCraft lists them. */
const FACES: readonly BodyFace[] = [
  {
    surface_type: "plane",
    area: 150,
    plane_normal: [0, -1, 0],
    point: [25, 0, 1.5],
  },
  {
    surface_type: "plane",
    area: 2500,
    plane_normal: [0, 0, -1],
    point: [25, 25, 0],
  },
  { surface_type: "cylinder", area: 40, point: [10, 10, 1.5] },
  {
    surface_type: "plane",
    area: 2500,
    plane_normal: [0, 0, 1],
    point: [25, 25, 3],
  },
  { surface_type: "plane", plane_normal: [1, 0, 0], point: [50, 25, 1.5] },
  { surface_type: "plane", area: 99, point: [0, 0, 0] },
  { surface_type: "plane", area: 98, plane_normal: [0, 1, 0] },
];

describe("the flat faces of a body", () => {
  it("are its planes with a normal and a point, the largest first", () => {
    assert.deepEqual(flatFaces(FACES), [
      { area: 2500, normal: [0, 0, -1], point: [25, 25, 0] },
      { area: 2500, normal: [0, 0, 1], point: [25, 25, 3] },
      { area: 150, normal: [0, -1, 0], point: [25, 0, 1.5] },
      { area: 0, normal: [1, 0, 0], point: [50, 25, 1.5] },
    ]);
    assert.deepEqual(flatFaces([]), []);
  });

  it("give the laser side of a placed part: the largest that faces as it does", () => {
    assert.deepEqual(laserFace(FACES, frameOf(BASE_PLACED).normal), {
      area: 2500,
      normal: [0, 0, 1],
      point: [25, 25, 3],
    });
    assert.deepEqual(laserFace(FACES, [0, -1, 0])?.area, 150);
    // A face tilted by more than about 2.5 degrees doesn't face as the part does.
    assert.equal(laserFace(FACES, [0, 0.05, 0.9987]), null);
    assert.equal(laserFace(FACES, [-1, 0, 0]), null);
  });
});

describe("the frame of a face that the plates don't have", () => {
  const frameOn = (normal: Vector) => {
    const frame = newFrame({ area: 1, normal, point: [1, 2, 3] });
    return [plain(frame.x), plain(frame.down)];
  };

  it("lies as a placed part that faces the same way, up, down, to the front, the back and the sides", () => {
    for (const facing of [
      "up",
      "down",
      "front",
      "back",
      "left",
      "right",
    ] as Facing[]) {
      const placed = frameOf({ at: [0, 0, 0], facing, turn: 0 });
      assert.deepEqual(
        frameOn(placed.normal),
        [plain(placed.x), plain(placed.down)],
        facing,
      );
    }
  });

  it("reads a face as from outside, never mirrored: x crossed with up is the normal", () => {
    for (const normal of [
      [0, 0, 1],
      [0, 1, 0],
      [0, -1, 0],
      [1, 0, 0],
      [-1, 0, 0],
      [0, 0, -1],
      [0, 0.6, 0.8],
      [0.6, 0, -0.8],
      [0.96, 0.28, 0],
      [-0.96, 0, 0.28],
      // Turned out of all three planes of the world.
      [2 / 3, 1 / 3, 2 / 3],
      [-1 / 3, -2 / 3, 2 / 3],
      [-0.96, 0.168, -0.224],
    ] as Vector[]) {
      const { x, down } = newFrame({ area: 1, normal, point: [0, 0, 0] });
      const up = [-down[0], -down[1], -down[2]] as const;
      const cross = [
        x[1] * up[2] - x[2] * up[1],
        x[2] * up[0] - x[0] * up[2],
        x[0] * up[1] - x[1] * up[0],
      ];
      cross.forEach((value, at) => {
        assert.ok(
          Math.abs(value - (normal[at] as number)) < 1e-12,
          String(normal),
        );
      });
      assert.ok(
        Math.abs(x[0] * normal[0] + x[1] * normal[1] + x[2] * normal[2]) <
          1e-12,
      );
      assert.ok(Math.abs(Math.hypot(...x) - 1) < 1e-12);
    }
  });

  it("keeps the face's point as its origin and its normal", () => {
    const frame = newFrame({ area: 5, normal: [0, 0, 1], point: [7, 8, 9] });
    assert.deepEqual(frame.origin, [7, 8, 9]);
    assert.deepEqual(frame.normal, [0, 0, 1]);
  });

  it("runs its x along the world's x on a tilted face, square to its normal", () => {
    const [x, down] = frameOn([0.6, 0, 0.8]);
    assert.ok(Math.abs((x?.[0] as number) - 0.8) < 1e-12);
    assert.deepEqual(x?.slice(1), [0, -0.6]);
    assert.deepEqual(down, [0, -1, 0]);
    assert.deepEqual(frameOn([0, -0.6, 0.8]), [
      [1, 0, 0],
      [0, -0.8, -0.6],
    ]);
  });

  it("runs its x along y where the face is square to x, either way", () => {
    assert.deepEqual(frameOn([0.95, 0, Math.sqrt(1 - 0.95 ** 2)])[0]?.[1], 1);
    assert.deepEqual(frameOn([-1, 0, 0])[0], [0, -1, 0]);
  });
});

describe("the steps that read a face", () => {
  it("sketch on the face, project it and give the sketch as SVG", () => {
    const frame = frameOf(BASE_PLACED);
    assert.equal(READ_SKETCH, "Promptline read");
    assert.deepEqual(readSteps(frame, "Base", [25, 25, 3]), [
      {
        command: "sketch.create",
        params: {
          plane: { origin: [0, 50, 3], x_dir: [1, 0, 0], y_dir: [-0, 1, -0] },
          name: "Promptline read",
        },
      },
      {
        command: "sketch.project",
        params: { refs: [{ face: [25, 25, 3], body: "Base" }] },
      },
      { command: "sketch.export_svg", params: { sketch: "Promptline read" } },
    ]);
  });
});

describe("where a body starts in a frame", () => {
  it("is the least x and down of the corners of its box", () => {
    const frame = frameOf(BASE_PLACED);
    const body = {
      name: "Base",
      bbox: { min: [0, 0, 0] as Vector, max: [50, 50, 3] as Vector },
    };
    assert.deepEqual(plain(startIn(frame, body)), [0, 0]);
    const moved = frameOf({ ...BASE_PLACED, at: [-10, 60, 3] });
    assert.deepEqual(startIn(moved, body), [10, 10]);
    // Longer than wide, away from the corner of the world: 7 mm to the right, and down
    // from the frame's y of 50 to its farther edge at 40.
    const long = {
      name: "Long",
      bbox: { min: [7, 15, 0] as Vector, max: [90, 40, 3] as Vector },
    };
    assert.deepEqual(startIn(frame, long), [7, 10]);
  });

  it("follows a frame that stands", () => {
    const frame = frameOf({ at: [0, 0, 43], facing: "front", turn: 0 });
    const wall = {
      name: "Wall",
      bbox: { min: [5, 0, 0] as Vector, max: [55, 3, 43] as Vector },
    };
    assert.deepEqual(plain(startIn(frame, wall)), [5, 0]);
  });
});

describe("the outlines read from SolidCraft's SVG", () => {
  it("are its closed loops, moved so that their box starts at a point", () => {
    const svg =
      '<svg viewBox="0 0 60 60"><path d="M5 5 L55 5 L55 55 L5 55 Z"/><path stroke="red" d="M15 15 L25 15 L25 25 L15 25 Z"/></svg>';
    assert.deepEqual(readLoops(svg, [2, 3]), [
      square(2, 3, 50),
      square(12, 13, 10),
    ]);
  });

  it("are none in an SVG without outlines", () => {
    assert.deepEqual(readLoops("<svg/>", [0, 0]), []);
    assert.deepEqual(readLoops('<svg><path d=""/></svg>', [0, 0]), []);
    // An attribute that only ends in d is no path data.
    assert.deepEqual(
      readLoops('<svg><path id="M0 0 L5 0 L5 5 Z"/></svg>', [0, 0]),
      [],
    );
  });
});

describe("how far two outlines lie apart", () => {
  const plate = [square(0, 0, 50), square(20, 20, 10)];

  it("is 0 for the same, and the farthest point of either from the other", () => {
    assert.equal(outlineDeviation(plate, plate), 0);
    // The hole 2 mm wider to the right.
    const wider: Point[] = [
      [20, 20],
      [32, 20],
      [32, 30],
      [20, 30],
    ];
    assert.equal(outlineDeviation(plate, [square(0, 0, 50), wider]), 2);
    // A corner 2 mm farther out each way lies √8 mm from the old one.
    assert.equal(
      outlineDeviation(plate, [square(0, 0, 50), square(20, 20, 12)]),
      Math.sqrt(8),
    );
    // The hole is gone: its corners lie 20 mm from the outline.
    assert.equal(outlineDeviation(plate, [square(0, 0, 50)]), 20);
    assert.equal(outlineDeviation([square(0, 0, 50)], plate), 20);
  });

  it("is endless against no outline", () => {
    assert.equal(outlineDeviation(plate, []), Number.POSITIVE_INFINITY);
    assert.equal(outlineDeviation([], []), 0);
  });
});

describe("the size of a shape", () => {
  it("is its area without its holes, its holes, its box and its pieces", () => {
    assert.deepEqual(
      shapeSize([square(0, 0, 50), square(20, 20, 10), square(60, 0, 5)]),
      {
        area: 2500 - 100 + 25,
        holes: 1,
        box: { x: 0, y: 0, width: 65, height: 50 },
        pieces: 2,
      },
    );
  });

  it("is rounded to a tenth of a mm², whichever way the loops run", () => {
    const backwards = [...square(0, 0, 1)].reverse();
    assert.equal(
      shapeSize([
        [
          [0, 0],
          [1, 0],
          [0, 1.0004],
        ],
      ]).area,
      0.5,
    );
    assert.equal(shapeSize([backwards]).area, 1);
  });

  it("is nothing for no loops", () => {
    assert.deepEqual(shapeSize([]), {
      area: 0,
      holes: 0,
      box: { x: 0, y: 0, width: 0, height: 0 },
      pieces: 0,
    });
  });
});

describe("a placed part against what SolidCraft read of it", () => {
  it("takes its loops from the top left corner of its box", () => {
    const plate = partsById(
      design([
        [
          layer("cut", "cut"),
          [rect("plate", 100, 20, 40, 30), circle("axle", 120, 35, 5)],
        ],
      ]),
    ).plate as SolidPart;
    const [outline, hole] = partLoops(plate);
    assert.deepEqual(
      outline,
      square(0, 0, 40).map(([x, y]) => [x, y * 0.75]),
    );
    assert.equal(hole?.length, plate.holeLines[0]?.length);
    assert.ok(
      (hole ?? []).every(
        ([x, y]) => Math.abs(Math.hypot(x - 20, y - 15) - 5) < 1e-9,
      ),
    );
  });

  it("is unread where SolidCraft gave no outline", () => {
    assert.deepEqual(partRead(BASE, []), {
      id: "base",
      name: "Base",
      change: "unread",
    });
  });

  it("is the same within 0.2 mm, wherever SolidCraft's SVG started", () => {
    assert.equal(OUTLINE_TOLERANCE, 0.2);
    const read = readLoops(
      '<svg><path d="M100 100 H150 V150 H130 V147 H120 V150 H100 Z"/></svg>',
      [0, 0],
    );
    const same = partRead(BASE, read);
    assert.deepEqual(same, {
      id: "base",
      name: "Base",
      change: "same",
      deviation: 0,
      before: {
        area: 2470,
        holes: 0,
        box: { x: 0, y: 0, width: 50, height: 50 },
        pieces: 1,
      },
      after: {
        area: 2470,
        holes: 0,
        box: { x: 0, y: 0, width: 50, height: 50 },
        pieces: 1,
      },
    });
    const shifted = read.map((loop) =>
      loop.map(([x, y]): Point => [x + 0.2, y]),
    );
    assert.equal(partRead(BASE, shifted).change, "same");
    assert.equal(partRead(BASE, shifted).deviation, 0.2);
  });

  it("is changed, with its loops, where the user widened its slot", () => {
    const read = readLoops(
      '<svg><path d="M100 100 H150 V150 H132 V147 H118 V150 H100 Z"/></svg>',
      [0, 0],
    );
    const changed = partRead(BASE, read);
    assert.equal(changed.change, "changed");
    assert.equal(changed.deviation, 2);
    assert.equal(changed.before?.area, 2470);
    assert.equal(changed.after?.area, 2500 - 14 * 3);
    assert.deepEqual(changed.loops, read);
    const moved = read.map((loop) => loop.map(([x, y]): Point => [x + 0.3, y]));
    assert.equal(partRead(BASE, moved).change, "changed");
  });
});

describe("the path data of loops", () => {
  it("closes each loop, moved by an offset", () => {
    assert.equal(
      loopsData(
        [
          [
            [0, 0],
            [10, 0],
            [10, 10],
          ],
        ],
        [1.5, -2],
      ),
      "M 1.5 -2 L 11.5 -2 L 11.5 8 Z",
    );
  });

  it("stays where it is without an offset, a loop after another", () => {
    assert.equal(
      loopsData([
        square(0, 0, 1),
        [
          [2, 2],
          [3, 2],
          [3, 3.00004],
        ],
      ]),
      "M 0 0 L 1 0 L 1 1 L 0 1 Z M 2 2 L 3 2 L 3 3 Z",
    );
    assert.equal(loopsData([]), "");
  });
});
