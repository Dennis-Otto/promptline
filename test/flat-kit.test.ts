import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as THREE from "three";
import type { Mesh } from "../src/shared/crystal/mesh.ts";
import { frameOf, worldPoint } from "../src/shared/document/assembly.ts";
import type { Point } from "../src/shared/document/path-data.ts";
import { outlinesOfData } from "../src/shared/document/region.ts";
import {
  type Kit,
  type KitOptions,
  type KitPart,
  kitOf,
} from "../src/shared/flat/kit.ts";
import { linesWithin } from "../src/shared/flat/layers.ts";
import { KitError, namesIn, noteText } from "../src/shared/flat/notes.ts";
import { outlineData } from "../src/shared/flat/outline.ts";
import { areaWithin } from "../src/shared/flat/plates.ts";
import { straightened } from "../src/shared/flat/section.ts";
import {
  block,
  board,
  frustum,
  hollowed,
  modelOf,
  type Named,
  put,
  SHELF,
  turned,
  VASE,
  walls,
} from "./flat-models.ts";

const NAMED = { name: "Thing", layer: "layer" };

/** The kit of solids as a file names them. */
const kit = (solids: readonly Named[], options: Partial<KitOptions> = {}) =>
  kitOf(modelOf(solids), { ...NAMED, ...options });

/** The area of a part, its holes left out, in mm². */
function areaOf(part: KitPart): number {
  const { loops } = outlinesOfData(part.d);
  return Math.abs(
    areaWithin(
      loops.map((loop, at) =>
        // The outline comes first and the holes turn the other way, whichever way the plate turns them.
        (at === 0) === areaWithin([loop]) > 0 ? loop : [...loop].reverse(),
      ),
    ),
  );
}

/** The volume of all the parts of a kit, in mm³. */
const volumeOf = ({ parts }: Kit) =>
  parts.reduce((sum, part) => sum + areaOf(part) * part.thickness, 0);

/** The box that the parts of a kit fill where they lie in the model, its least corner and its most. */
function boxOf({ parts }: Kit) {
  const points = parts.flatMap((part) => {
    const frame = frameOf(part.placement);
    return (outlinesOfData(part.d).loops[0] as Point[]).flatMap((point) => [
      worldPoint(frame, point),
      worldPoint(frame, point, part.thickness),
    ]);
  });
  const end = (choose: (...values: number[]) => number) =>
    [0, 1, 2].map(
      (axis) =>
        Math.round(
          choose(...points.map((point) => point[axis] as number)) * 100,
        ) /
          100 +
        0,
    );
  return { min: end(Math.min), max: end(Math.max) };
}

/** What the kit says, in English. */
const notesOf = ({ notes }: Kit) => notes.map((each) => noteText(each));

/** The model with a few of its triangles turned the other way round. */
function flipped(mesh: Mesh, triangles: readonly number[]): Mesh {
  const corners = [...mesh.triangles];
  for (const at of triangles) {
    const [a, b] = corners.slice(at * 3, at * 3 + 2) as [number, number];
    corners[at * 3] = b;
    corners[at * 3 + 1] = a;
  }
  return { ...mesh, triangles: Uint32Array.from(corners) };
}

const sizes = ({ parts }: Kit) =>
  parts.map(
    ({ name, width, height }) =>
      `${name}: ${Math.round(width * 100) / 100} × ${Math.round(height * 100) / 100}`,
  );

describe("the boards of a model", () => {
  it("come out one by one, though they touch in the file, each with its name", () => {
    const made = kit(SHELF);
    assert.deepEqual(sizes(made), [
      "Bottom: 100 × 60",
      "Side 1: 60 × 40",
      "Side 2: 60 × 40",
      "Back: 94 × 40",
    ]);
    assert.equal(made.boards, 3);
    assert.equal(made.sheet, 3);
    assert.deepEqual(made.size, [100, 60, 43]);
    assert.deepEqual(boxOf(made), { min: [0, 0, 0], max: [100, 60, 43] });
    assert.deepEqual(made.notes, []);
  });

  it("come out of a file that names none, as an STL, too", () => {
    const made = kitOf(modelOf(SHELF, false), NAMED);
    assert.deepEqual(
      made.parts.map(({ name }) => name),
      ["Thing 1", "Thing 2", "Thing 3", "Thing 4"],
    );
  });

  it("come out though a file turns some of its triangles the wrong way", () => {
    const right = modelOf(SHELF, false);
    // Two triangles of a side, at the edge that it shares with the bottom, and all of the back.
    const made = kitOf(
      flipped(right, [
        14,
        15,
        ...Array.from({ length: 12 }, (_, each) => 36 + each),
      ]),
      NAMED,
    );
    const whole = kitOf(right, NAMED);
    assert.deepEqual(sizes(made), sizes(whole));
    assert.deepEqual(boxOf(made), boxOf(whole));
    // The same boards in another order, those that touch the bottom before it.
    assert.deepEqual(
      boxOf(kitOf(modelOf([...SHELF].reverse(), false), NAMED)),
      boxOf(whole),
    );
  });

  it("of another thickness than most keep theirs", () => {
    const made = kit([
      block("Base", [60, 60, 5], [0, 0, -5]),
      ...SHELF,
      block("Small", [30, 30, 2], [0, 100, 0]),
    ]);
    assert.equal(made.boards, 3);
    assert.deepEqual(
      made.parts.map(({ thickness }) => thickness),
      [5, 3, 3, 3, 3, 2],
    );
  });

  it("look out of the model with their laser side", () => {
    assert.deepEqual(
      kit(SHELF).parts.map(({ placement }) => placement.facing),
      ["down", "left", "right", "back"],
    );
  });

  it("keep their round holes round and lie straight, however the model turns them", () => {
    const plate = board(
      "Plate",
      [
        [0, 0],
        [100, 0],
        [100, 60],
        [0, 60],
      ],
      4,
      [[30, 30, 10]],
    );
    const made = kit([put(plate, [35, 20, 50], [10, 20, 30])]);
    assert.deepEqual(sizes(made), ["Plate: 60 × 100"]);
    const [part] = made.parts as [KitPart];
    assert.equal((part.d.match(/C/g) ?? []).length, 8);
    assert.ok(Math.abs(areaOf(part) - (6000 - Math.PI * 100)) < 1);
    assert.ok(part.placement.tilt);
  });
});

describe("a model in one piece", () => {
  const box = hollowed("Box", [120, 80, 50], 3, [[3, 3, 114, 74]]);

  it("comes apart into its boards with fingers at each corner, which fill it exactly", () => {
    const made = kit([box]);
    assert.deepEqual(sizes(made), [
      "Box 1: 120 × 80",
      "Box 2: 120 × 50",
      "Box 3: 120 × 50",
      "Box 4: 80 × 50",
      "Box 5: 80 × 50",
    ]);
    assert.deepEqual(made.bodies, [
      {
        name: "Box",
        kind: "boards",
        parts: 5,
        thickness: 3,
        size: [120, 80, 50],
      },
    ]);
    const volume = 120 * 80 * 50 - 114 * 74 * 47;
    assert.ok(Math.abs(volumeOf(made) - volume) < volume * 1e-3);
    assert.deepEqual(boxOf(made), { min: [0, 0, 0], max: [120, 80, 50] });
    assert.deepEqual(notesOf(made), [
      "8 edges where two boards take the same place got fingers.",
    ]);
  });

  it("gives its dividers tabs, which the others take in slots", () => {
    const made = kit([
      hollowed("Sorter", [150, 100, 40], 3, [
        [3, 3, 70, 94],
        [76, 3, 71, 45.5],
        [76, 51.5, 71, 45.5],
      ]),
    ]);
    assert.equal(made.parts.length, 7);
    const volume = 150 * 100 * 40 - 37 * (70 * 94 + 2 * 71 * 45.5);
    assert.ok(Math.abs(volumeOf(made) - volume) < volume * 1e-3);
    assert.match(
      notesOf(made).join(" "),
      /6 edges of a board that end on another got tabs, and the other board slots/,
    );
  });

  it("fills itself exactly however its dividers meet and pass each other", () => {
    for (const { size, cavities, boards } of [
      {
        // Two dividers across it, one of them half as long, and two more beside each other.
        size: [100, 100, 20],
        cavities: [
          [3, 3, 35.5, 35.5],
          [41.5, 3, 55.5, 35.5],
          [3, 41.5, 65.5, 55.5],
          [71.5, 41.5, 25.5, 27],
          [71.5, 71.5, 25.5, 25.5],
        ],
        boards: 9,
      },
      {
        // A divider longer than the wall that it doesn't reach.
        size: [120, 50, 30],
        cavities: [
          [3, 3, 87, 20.5],
          [3, 26.5, 87, 20.5],
          [93, 3, 24, 44],
        ],
        boards: 7,
      },
      {
        // Two dividers in nearly one plane, on both faces of the one between them.
        size: [120, 80, 40],
        cavities: [
          [3, 3, 51, 34],
          [57, 3, 60, 34],
          [3, 40, 52, 37],
          [58, 40, 59, 37],
        ],
        boards: 8,
      },
    ] as const) {
      const made = kit([hollowed("Tray", size, 3, cavities)]);
      assert.equal(made.parts.length, boards);
      const [width, depth, height] = size;
      const volume =
        width * depth * height -
        (height - 3) * cavities.reduce((sum, [, , w, d]) => sum + w * d, 0);
      assert.ok(Math.abs(volumeOf(made) - volume) < volume * 1e-3);
      assert.deepEqual(boxOf(made), { min: [0, 0, 0], max: [...size] });
    }
  });

  it("keeps a divider whose middle lies in the face of another, however it lies", () => {
    // The dividers on both sides of the one across lie 2 mm beside each other, 4 mm thick.
    const rooms = [
      [4, 4, 61, 59],
      [4, 67, 61, 20],
      [69, 4, 77, 57],
      [69, 65, 77, 22],
    ] as const;
    const tray = hollowed("Tray", [150, 91, 108], 4, rooms);
    for (const turn of [
      [0, 0, 0],
      [0, 0, 8.5],
      [36, 75, 8.5],
      [20, 35, 50],
    ] as const) {
      const made = kit([put(tray, turn)]);
      assert.equal(made.parts.length, 8, turn.join());
      const volume =
        150 * 91 * 108 -
        104 * rooms.reduce((sum, [, , w, d]) => sum + w * d, 0);
      assert.ok(Math.abs(volumeOf(made) - volume) < volume * 1e-3);
    }
  });

  it("fills itself exactly with any dividers, however it lies", () => {
    // Random numbers from a seed, the same each time.
    let state = 20_26;
    const between = (low: number, high: number) => {
      state = (state * 48_271) % 2_147_483_647;
      return Math.round((low + (state / 2_147_483_647) * (high - low)) * 2) / 2;
    };
    for (let run = 0; run < 40; run += 1) {
      const sheet = [2, 3, 4, 6][run % 4] as number;
      const [width, depth, height] = [
        between(60, 280),
        between(60, 240),
        between(25, 110),
      ];
      const rooms: [number, number, number, number][] = [];
      // A room cut in two by a divider across it, a few times over.
      const cut = (
        x: number,
        y: number,
        w: number,
        d: number,
        more: number,
      ) => {
        const across = w > d;
        const long = across ? w : d;
        if (more === 0 || long < 40 + sheet) {
          rooms.push([x, y, w, d]);
          return;
        }
        const at = between(18, long - 18 - sheet);
        const rest = long - at - sheet;
        if (across) {
          cut(x, y, at, d, more - 1);
          cut(x + at + sheet, y, rest, d, more - 1);
        } else {
          cut(x, y, w, at, more - 1);
          cut(x, y + at + sheet, w, rest, more - 1);
        }
      };
      cut(sheet, sheet, width - 2 * sheet, depth - 2 * sheet, run % 4);
      const tray = hollowed("Tray", [width, depth, height], sheet, rooms);
      const made = kit([
        run % 3 === 0
          ? put(tray, [between(0, 90), between(0, 90), between(0, 90)])
          : tray,
      ]);
      const volume =
        width * depth * height -
        (height - sheet) * rooms.reduce((sum, [, , w, d]) => sum + w * d, 0);
      assert.equal(made.bodies[0]?.kind, "boards", `run ${run}`);
      assert.ok(
        Math.abs(volumeOf(made) - volume) < volume * 2e-3,
        `run ${run}: ${volumeOf(made)} of ${volume} mm³`,
      );
    }
  });

  it("gives seven rooms their joints, whose dividers lie nearly in one plane", () => {
    const cavities = [
      [4, 4, 23.5, 35.5],
      [4, 43.5, 23.5, 53],
      [4, 100.5, 23.5, 58],
      [31.5, 4, 28, 33.5],
      [31.5, 41.5, 28, 63],
      [31.5, 108.5, 28, 27.5],
      [31.5, 140, 28, 18.5],
    ] as const;
    const tray = hollowed("Tray", [63.5, 162.5, 69], 4, cavities);
    const made = kit([put(tray, [10.5, 54.5, 5])]);
    const volume =
      63.5 * 162.5 * 69 -
      65 * cavities.reduce((sum, [, , w, d]) => sum + w * d, 0);
    assert.ok(Math.abs(volumeOf(made) - volume) < volume * 1e-3);
    assert.deepEqual(notesOf(made), [
      "8 edges where two boards take the same place got fingers.",
      "17 edges of a board that end on another got tabs, and the other board slots.",
    ]);
  });

  it("ends one board at the other where fingers would take a place twice", () => {
    // Two boards side by side, 2 mm apart, both through one corner of two others.
    const made = kit([
      block("A", [51, 3, 36], [14, 59, 27]),
      block("B", [3, 34, 36], [34, 34, 29]),
      block("C", [33, 3, 42], [19, 34, 37]),
      block("D", [3, 41, 45], [36, 5, 24]),
    ]);
    // They still cross with half a slot each, but none has a tab.
    assert.deepEqual(notesOf(made), [
      "2 pairs of boards that cross got half a slot each.",
    ]);
    assert.equal(made.bodies.length, 4);
  });

  it("takes two boards in one plane apart, and leaves none twice where the floor is thicker in places", () => {
    // Four walls and a stub from each of two of them, with a gap between the stubs.
    const stubs = walls(
      "Stubs",
      [100, 80],
      [
        [3, 3],
        [48.5, 3],
        [48.5, 30],
        [51.5, 30],
        [51.5, 3],
        [97, 3],
        [97, 77],
        [51.5, 77],
        [51.5, 50],
        [48.5, 50],
        [48.5, 77],
        [3, 77],
      ],
      40,
    );
    assert.equal(kit([stubs]).parts.length, 6);
    const stepped = hollowed("Box", [120, 80, 50], 3, [
      [3, 3, 55, 74],
      [61, 3, 56, 74, 4.5],
    ]);
    for (const solid of [stepped, put(stepped, [180, 0, 0])]) {
      const made = kit([solid]);
      assert.equal(made.parts.length, 6);
      assert.ok(
        made.parts.every(({ thickness }) => Math.abs(thickness - 3) < 1e-3),
      );
    }
  });

  it("comes in layers where it is more than boards", () => {
    // A wall 57 mm thick, and a floor too thick for its size.
    for (const cavity of [
      [3, 3, 60, 74, 3],
      [3, 3, 114, 74, 30],
    ] as const) {
      const made = kit([hollowed("Block", [120, 80, 50], 3, [cavity])]);
      assert.equal(made.bodies[0]?.kind, "layers");
      assert.equal(made.sheet, 3);
    }
  });

  it("ends one board at the other where no fingers are asked", () => {
    const made = kit([box], { fingers: false });
    const volume = 120 * 80 * 50 - 114 * 74 * 47;
    assert.ok(Math.abs(volumeOf(made) - volume) < volume * 1e-3);
    assert.ok(
      made.parts.every((part) => (part.d.match(/L/g) ?? []).length <= 7),
    );
    assert.deepEqual(made.notes, []);
  });
});

describe("boards that cross", () => {
  it("stand with tabs in the board below them, listed before it or after", () => {
    const [a, b, c] = [
      block("A", [100, 3, 40], [0, 50, 0]),
      block("B", [3, 100, 40], [50, 0, 0]),
      block("C", [100, 100, 3]),
    ];
    const volume = 100 * 100 * 3 + 37 * 3 * (100 + 97);
    for (const solids of [
      [a, b, c],
      [c, a, b],
    ]) {
      const made = kit(solids);
      assert.ok(Math.abs(volumeOf(made) - volume) < volume * 1e-3);
      assert.deepEqual(notesOf(made), [
        "2 edges of a board that end on another got tabs, and the other board slots.",
        "1 pair of boards that cross got half a slot each.",
      ]);
    }
  });

  it("stay as they are where one ends in a groove of the other", () => {
    const side = hollowed("Side", [60, 40, 3], 1.5, [[28.5, 5, 3, 30]]);
    const shelf = block("Shelf", [3, 30, 40], [28.5, 5, 1.5]);
    const made = kit([side, shelf]);
    assert.deepEqual(notesOf(made), []);
    assert.deepEqual(sizes(made), ["Side: 60 × 40", "Shelf: 30 × 40"]);
    assert.equal(made.parts[0]?.marks[0]?.kind, "engrave");
  });

  it("end without fingers where an edge is too short for three, or they meet at an angle", () => {
    const short = kit([block("Long", [100, 3, 8]), block("Short", [3, 60, 8])]);
    assert.deepEqual(notesOf(short), []);
    assert.ok(Math.abs(volumeOf(short) - (160 - 3) * 8 * 3) < 1);
    const roof = kit([
      put(block("One", [60, 80, 3]), [0, 45, 0]),
      put(block("Other", [60, 80, 3]), [0, -45, 0], [-42.4, 0, -42.4]),
    ]);
    assert.deepEqual(notesOf(roof), []);
  });

  it("go whole through a slot of the other where they end on both sides within it, whichever the file names first", () => {
    const wall = block("Wall", [100, 3, 80]);
    const bar = block("Bar", [20, 60, 3], [40, -30, 40]);
    for (const solids of [
      [wall, bar],
      [bar, wall],
    ]) {
      const made = kit(solids);
      assert.deepEqual(sizes(made).sort(), ["Bar: 20 × 60", "Wall: 100 × 80"]);
      assert.ok(Math.abs(volumeOf(made) - (100 * 80 * 3 + 20 * 57 * 3)) < 1);
      assert.deepEqual(notesOf(made), [
        "1 board goes through a slot of another.",
      ]);
    }
  });

  it("get half a slot each", () => {
    const made = kit([
      block("A", [100, 3, 40], [0, 50, 0]),
      block("B", [3, 100, 40], [50, 0, 0]),
    ]);
    assert.ok(Math.abs(volumeOf(made) - (2 * 100 * 40 * 3 - 3 * 3 * 40)) < 1);
    assert.deepEqual(notesOf(made), [
      "1 pair of boards that cross got half a slot each.",
    ]);
  });
});

describe("a round body", () => {
  it("comes apart into rings of the sheet that lie on each other, each with the line of the next", () => {
    const made = kit([VASE], { sheet: 4 });
    assert.equal(made.parts.length, 23);
    assert.equal(made.bodies[0]?.kind, "layers");
    assert.equal(boxOf(made).max[2], 92);
    const [first, second] = made.parts as [KitPart, KitPart];
    assert.equal(first.name, "Vase layer 1");
    assert.deepEqual(
      first.marks.map(({ kind }) => kind),
      ["score"],
    );
    assert.deepEqual(made.parts.at(-1)?.marks, []);
    assert.equal(outlinesOfData(second.d).loops.length, 2);
    // Each ring is a circle of eight curves again, not of the lines of the file.
    assert.equal((second.d.match(/C/g) ?? []).length, 16);
  });

  it("lies flat where that takes fewer layers, or along the axis asked", () => {
    const ring: Named = {
      name: "Ring",
      geometry: new THREE.TorusGeometry(50, 12, 48, 96),
    };
    assert.equal(kit([ring], { sheet: 4 }).parts.length, 6);
    const across = kit([ring], { sheet: 4, across: "x" });
    assert.ok(across.parts.length > 30);
    // A layer through both sides of the ring gives two parts.
    assert.ok(across.parts.some(({ name }) => name === "Ring layer 16 B"));
  });

  it("gets holes for pins through its inner layers where they have room", () => {
    const ball: Named = {
      name: "Ball",
      geometry: new THREE.SphereGeometry(40, 64, 48),
    };
    const made = kit([ball], { sheet: 5, pins: 3 });
    const holes = made.parts.map(
      (part) => outlinesOfData(part.d).loops.length - 1,
    );
    assert.deepEqual(holes, [0, ...Array.from({ length: 14 }, () => 2), 0]);
    assert.deepEqual(notesOf(made), []);
    const thin = kit([VASE], { sheet: 4, pins: 3 });
    assert.deepEqual(notesOf(thin), [
      "The layers have no room for pins that run through all of them.",
    ]);
    // A slim one has room for one pin alone, and one of two layers needs none.
    const slim = kit(
      [
        turned("Peg", [
          [0, 0],
          [5, 0],
          [5, 30],
          [0, 30],
        ]),
      ],
      {
        sheet: 5,
        way: "layers",
        pins: 3,
      },
    );
    assert.equal(outlinesOfData((slim.parts[2] as KitPart).d).loops.length, 2);
  });

  it("has each pin run through one of the parts of a layer that gives several", () => {
    const arch = board(
      "Arch",
      [
        [0, 0],
        [30, 0],
        [30, 30],
        [60, 30],
        [60, 0],
        [80, 0],
        [80, 50],
        [0, 50],
      ],
      30,
    );
    const made = kit([put(arch, [90, 0, 0])], {
      sheet: 5,
      way: "layers",
      across: "z",
      pins: 4,
    });
    assert.deepEqual(
      made.parts.map((part) => outlinesOfData(part.d).loops.length),
      // Through each leg one, and the board above them has both.
      [1, 1, ...Array.from({ length: 10 }, () => 2), 3, 3, 3, 1],
    );
  });

  it("leaves out what is too small to cut", () => {
    const made = kit(
      [
        block("Foot", [40, 40, 12]),
        turned(
          "Spike",
          [
            [0, 0],
            [12, 0],
            [0.2, 30],
            [0, 30],
          ],
          24,
        ),
      ],
      { sheet: 3 },
    );
    assert.match(notesOf(made).join(" "), /too small to cut stayed out/);
  });
});

describe("a body with odd layers", () => {
  it("leaves out a layer that is too thin to hold, and what is too small altogether", () => {
    const hourglass = turned("Glass", [
      [0, 0],
      [20, 0],
      [0.5, 15],
      [20, 30],
      [0, 30],
    ]);
    const made = kit([hourglass, block("Chip", [2, 2, 2], [40, 0, 0])], {
      sheet: 2,
      way: "layers",
    });
    assert.equal(made.bodies.at(-1)?.kind, "left");
    const names = made.parts.map(({ name }) => name);
    assert.ok(
      names.includes("Glass layer 7") && names.includes("Glass layer 9"),
    );
    assert.ok(!names.includes("Glass layer 8"));
    // The layer below the gap bears no other.
    assert.deepEqual(made.parts[6]?.marks, []);
  });

  it("keeps two holes that touch in a corner", () => {
    const plate = new THREE.Shape([
      new THREE.Vector2(0, 0),
      new THREE.Vector2(50, 0),
      new THREE.Vector2(50, 50),
      new THREE.Vector2(0, 50),
    ]);
    for (const at of [10, 20]) {
      plate.holes.push(
        new THREE.Path([
          new THREE.Vector2(at, at),
          new THREE.Vector2(at, at + 10),
          new THREE.Vector2(at + 10, at + 10),
          new THREE.Vector2(at + 10, at),
        ]),
      );
    }
    const geometry = new THREE.ExtrudeGeometry(plate, {
      depth: 9,
      bevelEnabled: false,
    });
    const made = kit([{ name: "Plate", geometry }], {
      sheet: 3,
      way: "layers",
    });
    assert.deepEqual(
      made.parts.map((part) => Math.round(areaOf(part))),
      [2300, 2300, 2300],
    );
  });

  it("names its parts A to Z, then AA, and a body of one layer by its name alone", () => {
    const teeth = Array.from({ length: 28 }, (_, at) => [
      [at * 10, 10],
      [at * 10, 20],
      [at * 10 + 5, 20],
      [at * 10 + 5, 10],
    ])
      .flat()
      .reverse() as [number, number][];
    const comb = board("Comb", [[0, 0], [275, 0], ...teeth], 10);
    const made = kit([comb], { sheet: 5, way: "layers", across: "y" });
    assert.equal(made.parts.length, 2 + 2 * 28);
    assert.equal(made.parts.at(-1)?.name, "Comb layer 4 AB");
    assert.deepEqual(
      kit([block("Sheet", [50, 40, 3])], { way: "layers" }).parts.map(
        ({ name }) => name,
      ),
      ["Sheet"],
    );
  });
});

describe("how a model stands and how large it is", () => {
  it("turns the axis that points up in its file", () => {
    const size = (up: KitOptions["up"]) =>
      kit([block("Block", [10, 20, 60])], { up, way: "layers", sheet: 5 }).size;
    assert.deepEqual(size("z"), [10, 20, 60]);
    assert.deepEqual(size("y"), [10, 60, 20]);
    assert.deepEqual(size("x"), [60, 20, 10]);
  });

  it("grows to a size, or until its boards are as thick as the sheet", () => {
    const large = kit(SHELF, { size: 200 });
    assert.deepEqual(large.size, [200, 120, 86]);
    assert.equal(large.boards, 6);
    const fitting = kit(SHELF, { sheet: 4, scale: true });
    assert.equal(fitting.boards, 4);
    assert.ok(Math.abs(fitting.scale - 4 / 3) < 1e-6);
    assert.deepEqual(notesOf(fitting), []);
    const refused = (options: Partial<KitOptions>, solids = SHELF) => {
      let message = "";
      try {
        kit(solids, options);
      } catch (error) {
        assert.ok(error instanceof KitError);
        message = error.message;
      }
      return message;
    };
    assert.match(refused({ scale: true }), /thickness of the sheet is missing/);
    assert.match(
      refused({ scale: true, sheet: 3 }, [VASE]),
      /no boards that could be as thick/,
    );
    assert.match(
      refused({ sheet: 0.1, size: 100 }, [VASE]),
      /takes 1000 layers of 0.1 mm, more than 400/,
    );
    assert.match(
      refused(
        {},
        Array.from({ length: 801 }, (_, at) =>
          block(
            "Chip",
            [10, 10, 2],
            [(at % 30) * 12, Math.floor(at / 30) * 12, 0],
          ),
        ),
      ),
      /gives 801 parts, more than 800/,
    );
  });

  it("says where its joints don't fit the sheet, and glues a board of several", () => {
    const thick = kit([block("Board", [100, 60, 5])], { sheet: 3 });
    assert.match(
      notesOf(thick)[0] as string,
      /5 mm thick and the sheet 3 mm.*0.6 times as large/,
    );
    const glued = kit([put(block("Board", [100, 6, 60]), [0, 0, 0])], {
      sheet: 3,
      way: "boards",
    });
    assert.deepEqual(sizes(glued), [
      "Board layer 1: 100 × 60",
      "Board layer 2: 100 × 60",
    ]);
    // As large as the layer below, the next one leaves no line on it.
    assert.deepEqual(glued.parts[0]?.marks, []);
    assert.deepEqual(notesOf(glued), []);
  });
});

describe("what is carved into a board", () => {
  const pocket = hollowed("Lid", [80, 60, 6], 4.5, [[20, 15, 40, 30]]);

  it("is an engraving of its laser side, which looks that way", () => {
    const made = kit([pocket]);
    const [lid] = made.parts as [KitPart];
    assert.equal(lid.placement.facing, "up");
    assert.deepEqual(lid.marks, [
      { kind: "engrave", d: "M 60 15 L 20 15 L 20 45 L 60 45 Z" },
    ]);
    const under = kit([put(pocket, [180, 0, 0])]);
    assert.equal(under.parts[0]?.placement.facing, "down");
    assert.equal(under.parts[0]?.marks.length, 1);
  });

  it("is told where it lies on both faces, or where edges are slanted", () => {
    const both = kit([
      frustum("Plate", [80, 60], [80, 60], 4, { top: 0.8, bottom: 0.5 }),
    ]);
    assert.deepEqual(notesOf(both), [
      "Carved on both faces, of which only the laser side is engraved: Plate.",
    ]);
    const slanted = kit([frustum("Plate", [80, 60], [76, 56], 4)]);
    assert.deepEqual(notesOf(slanted), [
      "Edges that are slanted or rounded in the model, which the laser cuts upright: Plate.",
    ]);
  });
});

describe("what no laser cuts", () => {
  it("stays out: a rod is bought, a block only comes in layers, and a cloud of points is no body", () => {
    const axle = turned(
      "Axle",
      [
        [0, 0],
        [3, 0],
        [3, 100],
        [0, 100],
      ],
      32,
    );
    const made = kit([...SHELF, axle]);
    assert.equal(made.parts.length, 4);
    assert.deepEqual(made.bodies.at(-1), {
      name: "Axle",
      kind: "rod",
      parts: 0,
      thickness: 6,
      size: [6, 6, 100],
    });
    const boards = kit([...SHELF, axle, VASE], { way: "boards" });
    assert.deepEqual(
      boards.bodies.slice(-2).map(({ kind }) => kind),
      ["left", "left"],
    );
    assert.throws(
      () =>
        kitOf(
          { positions: new Float32Array(9), triangles: new Uint32Array() },
          NAMED,
        ),
      /cloud of points/,
    );
  });

  it("says where a body lacks faces", () => {
    const open = new THREE.CylinderGeometry(20, 20, 60, 48, 1, true).rotateX(
      Math.PI / 2,
    );
    // One triangle at the rim turned the other way is turned back.
    const made = kitOf(
      flipped(modelOf([{ name: "Tube", geometry: open }]), [0]),
      {
        ...NAMED,
        sheet: 5,
        way: "layers",
      },
    );
    assert.equal(made.parts.length, 12);
    assert.deepEqual(notesOf(made), [
      "1 body of the model lacks faces: look at its parts, as an edge may be missing.",
    ]);
  });
});

describe("the lines of a part", () => {
  it("stay to the point where they are straight, and are arcs where they are round", () => {
    assert.equal(
      outlineData([
        [
          [0, 0],
          [10, 0],
          [20, 0],
          [30, 0],
          [30, 10],
          [0, 10],
        ],
      ]),
      "M 0 0 L 10 0 L 20 0 L 30 0 L 30 10 L 0 10 Z",
    );
    assert.equal(
      outlineData(
        [
          [
            [0, 0],
            [10, 5],
          ],
        ],
        false,
      ),
      "M 0 0 L 10 5",
    );
    // A corner rounded in eighteen lines is two curves.
    const corner = Array.from({ length: 19 }, (_, at): Point => {
      const angle = (at * 5 * Math.PI) / 180;
      return [20 + 10 * Math.cos(angle), 20 + 10 * Math.sin(angle)];
    });
    const round = outlineData([[[0, 0], [30, 0], ...corner, [0, 30]]]);
    assert.equal((round.match(/C/g) ?? []).length, 2);
    assert.equal((round.match(/L/g) ?? []).length, 3);
  });

  it("lose a point that goes there and back", () => {
    assert.deepEqual(
      straightened([
        [0, 0],
        [5, 0],
        [0, 0],
        [0, 5],
        [-5, 5],
      ]).length,
      3,
    );
  });

  it("of the next layer stay on the one below it, whole where they start on it", () => {
    const square = (x: number, size: number): Point[] => [
      [x, 0],
      [x + size, 0],
      [x + size, size],
      [x, size],
    ];
    const below = [square(0, 20)];
    // Half beside it: one line, from edge to edge, though it starts off the layer or on it.
    for (const loop of [
      square(10, 15),
      [...square(10, 15).slice(2), ...square(10, 15).slice(0, 2)],
    ]) {
      assert.deepEqual(
        linesWithin([loop.map(([x, y]): Point => [x, y + 2])], below).length,
        1,
      );
    }
    assert.deepEqual(linesWithin([square(30, 5)], below), []);
    const inside = square(5, 10).map(([x, y]): Point => [x, y + 5]);
    assert.deepEqual(linesWithin([inside], below), [[...inside, inside[0]]]);
  });
});

describe("the names in a note", () => {
  it("are a few, and how many more there are", () => {
    assert.equal(namesIn(["A", "B"]), "A, B");
    assert.equal(
      namesIn(["A", "B", "C", "D", "E", "F", "G"]),
      "A, B, C, D, E + 2",
    );
  });
});
