import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { markAnswer } from "../src/main/mcp/model-stills.ts";
import type { Placement } from "../src/shared/document/assembly.ts";
import { checkReport } from "../src/shared/document/check.ts";
import {
  type Document,
  type DrawObject,
  FORMAT_VERSION,
  type Matrix,
  plateCornerOf,
} from "../src/shared/document/model.ts";
import { buildParts } from "../src/shared/solid/build.ts";
import {
  MARK_KINDS,
  type MarkProblem,
  markPoints,
  markProblems,
  markProblemText,
} from "../src/shared/solid/mark-check.ts";
import { solidParts } from "../src/shared/solid/parts.ts";
import { turnedMarks } from "../src/shared/solid/turned-marks.ts";
import { clockwise, median, wallMarks } from "../src/shared/solid/upright.ts";

/** The thickness of the plywood, in mm. */
const T = 3;

const STYLE = { fill: null, stroke: "#000000", strokeWidth: 0.1 };

function moved(x: number, y: number): Matrix {
  return [1, 0, 0, 1, x, y];
}

/** A rectangle to cut, its top left corner at x, y. */
function rect(id: string, x: number, y: number, w: number, h: number) {
  return {
    id,
    name: id,
    kind: "rect",
    width: w,
    height: h,
    cornerRadius: 0,
    transform: moved(x, y),
    style: STYLE,
    process: null,
  } satisfies DrawObject;
}

/** A text whose letters are a rectangle of a size, its top left corner at x, y unturned. */
function text(
  id: string,
  x: number,
  y: number,
  w = 30,
  h = 6,
  transform: Matrix = moved(x, y),
): DrawObject {
  return {
    id,
    name: id,
    kind: "text",
    text: id,
    fontFamily: "Sans",
    fontSize: h,
    d: `M0 0H${w}V${h}H0Z`,
    transform,
    style: STYLE,
    process: null,
  };
}

/** A text turned clockwise on the screen by a quarter, a half or three quarters, its box at x, y. */
function turned(
  id: string,
  x: number,
  y: number,
  quarters: 1 | 2 | 3,
  w = 30,
  h = 6,
): DrawObject {
  const transform: Matrix =
    quarters === 1
      ? [0, 1, -1, 0, x + h, y]
      : quarters === 2
        ? [-1, 0, 0, -1, x + w, y + h]
        : [0, -1, 1, 0, x, y + w];
  return text(id, x, y, w, h, transform);
}

/** A path of an outline, its top left corner at x, y. */
function path(id: string, x: number, y: number, d: string): DrawObject {
  return {
    id,
    name: id,
    kind: "path",
    d,
    transform: moved(x, y),
    style: STYLE,
    process: null,
  };
}

/** A part of the scene: its rectangle on the plates and where it lies in the world. */
interface Part {
  readonly object: DrawObject;
  readonly placement: Placement;
}

/**
 * The parts of a house of 100 × 60 mm, open at its top and its sides: a floor, and a
 * front and a back wall 40 mm high on it, each wall with a text outside, upright.
 */
const HOUSE: Readonly<Record<string, Part>> = {
  floor: {
    object: rect("floor", 0, 0, 100, 60),
    placement: { at: [0, 60, 3], facing: "up", turn: 0 },
  },
  front: {
    object: rect("front", 0, 100, 100, 40),
    placement: { at: [0, 0, 43], facing: "front", turn: 0 },
  },
  back: {
    object: rect("back", 0, 150, 100, 40),
    placement: { at: [100, 60, 43], facing: "back", turn: 0 },
  },
};

/** The texts on the walls of the house, which show outside, upright. */
const WALL_TEXTS = [text("Hello", 35, 115), text("Bye", 35, 165)];

/**
 * A document of parts to cut and marks to engrave, the parts placed; helpers go on a
 * layer named for the assembly.
 */
function scene(
  parts: Readonly<Record<string, Part>>,
  marks: readonly DrawObject[],
  more: Partial<Document> = {},
  helping: readonly DrawObject[] = [],
): Document {
  const layer = (
    id: string,
    name: string,
    process: "cut" | "engrave-vector",
    objects: readonly DrawObject[],
  ) => ({
    id,
    name,
    visible: true,
    locked: false,
    process,
    objects: objects.map((object) => object.id),
  });
  const cut = Object.values(parts).map((part) => part.object);
  return {
    version: FORMAT_VERSION,
    units: "mm",
    artboard: { width: 400, height: 400 },
    plates: 2,
    layers: [
      layer("cut", "Cut", "cut", cut),
      layer("engrave", "Engrave", "engrave-vector", marks),
      layer("help", "Montage", "engrave-vector", helping),
    ],
    objects: Object.fromEntries(
      [...cut, ...marks, ...helping].map((object) => [object.id, object]),
    ),
    assembly: {
      parts: Object.fromEntries(
        Object.entries(parts).map(([id, part]) => [id, part.placement]),
      ),
      thickness: T,
    },
    ...more,
  };
}

/** The problems of the marks of a scene, as the check finds them on its placed parts. */
function problems(document: Document): MarkProblem[] {
  return markProblems(
    document,
    buildParts(solidParts(document), document.assembly, T),
    T,
  );
}

/** The kind and the mark of each problem, with what else it says. */
function brief(found: readonly MarkProblem[]) {
  return found.map(({ kind, mark, part, by, share, turn, reads, toward }) => ({
    kind,
    mark,
    part,
    ...(by === undefined ? {} : { by, share }),
    ...(turn === undefined ? {} : { turn }),
    ...(reads === undefined ? {} : { reads, toward }),
  }));
}

/** A block of 20 × 20 mm glued on the floor, its corner 10 mm in from the back left. */
const BLOCK: Part = {
  object: rect("block", 200, 0, 20, 20),
  placement: { at: [10, 50, 6], facing: "up", turn: 0, on: "floor" },
};

describe("the marks of the assembled piece", () => {
  it("find nothing where every mark shows the right way, nor without an assembly", () => {
    const house = scene(HOUSE, [
      ...WALL_TEXTS,
      path("frame", 30, 110, "M0 0H40V16H0Z"),
    ]);
    assert.deepEqual(problems(house), []);
    const { assembly: _, ...loose } = house;
    assert.deepEqual(problems(loose), []);
    assert.deepEqual(
      problems({ ...house, assembly: { parts: {}, thickness: T } }),
      [],
    );
    assert.deepEqual(
      problems(
        scene({ front: HOUSE.front as Part }, [turned("Upside", 35, 115, 2)]),
      ),
      [],
    );
  });

  it("find a mark that a part covers, by how much and by which part", () => {
    const found = problems(
      scene({ ...HOUSE, block: BLOCK }, [
        ...WALL_TEXTS,
        // Under the block whole, half under it, and beside it.
        text("Under", 15, 15, 10, 4),
        text("Half", 25, 15, 10, 4),
        text("Free", 60, 30, 10, 4),
      ]),
    );
    assert.deepEqual(
      brief(found).filter((each) => each.kind === "mark-covered"),
      [
        {
          kind: "mark-covered",
          mark: "Under",
          part: "floor",
          by: "block",
          share: 100,
        },
        {
          kind: "mark-covered",
          mark: "Half",
          part: "floor",
          by: "block",
          share: 50,
        },
      ],
    );
    const under = found[0] as MarkProblem;
    assert.deepEqual(under.at, [20, 17]);
    assert.equal(under.byName, "block");
    assert.equal(under.partName, "floor");
  });

  it("find a mark under a part that stands across it, as under an arch", () => {
    // An arch 40 mm wide whose opening, 20 mm wide, is 5 mm high.
    const arch: Part = {
      object: path("arch", 200, 0, "M0 0H40V20H30V15H10V20H0Z"),
      placement: { at: [0, 30, 23], facing: "front", turn: 0 },
    };
    assert.deepEqual(
      brief(
        problems(
          scene({ ...HOUSE, arch }, [
            ...WALL_TEXTS,
            path("line", 12, 28.5, "M0 0H16"),
          ]),
        ),
      ),
      [
        {
          kind: "mark-covered",
          mark: "line",
          part: "floor",
          by: "arch",
          share: 100,
        },
      ],
    );
  });

  it("let marks stand that hide by design: to place a part by, to glue, a pattern, in a hole", () => {
    const holed: Part = {
      object: path("floor", 0, 0, "M0 0H100V60H0Z M70 20H90V40H70Z"),
      placement: HOUSE.floor?.placement as Placement,
    };
    assert.deepEqual(
      problems(
        scene(
          { ...HOUSE, floor: holed, block: BLOCK },
          [
            ...WALL_TEXTS,
            // An outline just inside the block, to place it by.
            path("outline", 11, 11, "M0 0H18V18H0Z"),
            // A text named to glue by.
            text("Glue here", 12, 12, 16, 4),
            // A grain that fills the floor.
            path("grain", 1, 1, "M0 0H98V58H0Z"),
            // A text in the hole, as on a door cut out of a wall.
            text("Door", 72, 28, 16, 4),
          ],
          {},
          [text("Number", 14, 14, 10, 4)],
        ),
      ),
      [],
    );
  });

  it("let the marks of a mechanism stand, which Promptline draws so that it works", () => {
    const digit: DrawObject = {
      ...text("Digit", 15, 15, 10, 4),
      group: "lock",
    };
    assert.deepEqual(
      problems(
        scene({ ...HOUSE, block: BLOCK }, [...WALL_TEXTS, digit], {
          groups: {
            lock: {
              id: "lock",
              name: "Lock 1",
              mechanism: {
                kind: "number-lock",
                thickness: T,
                code: "1",
                diameter: 40,
              },
            },
          },
        }),
      ),
      [],
    );
  });

  it("let a face stand whose only mark is there to place a part by", () => {
    assert.deepEqual(
      problems(
        scene({ ...HOUSE, block: BLOCK }, [
          ...WALL_TEXTS,
          path("outline", 11, 11, "M0 0H18V18H0Z"),
        ]),
      ),
      [],
    );
  });

  it("read a text on a lying back that place_parts gave the way the back lies", () => {
    const tile = (id: string, at: number, back?: Placement["back"]) => ({
      object: rect(id, 250, at, 30, 30),
      placement: {
        at: [at, 50, 6],
        facing: "up",
        turn: 0,
        ...(back ? { back } : {}),
      } satisfies Placement,
    });
    const document = scene(
      {
        one: tile("one", 0),
        two: tile("two", 40),
        three: tile("three", 80),
        under: tile("under", 120, {
          plate: 1,
          at: [10, 10],
          flip: "upside-down",
        }),
      },
      [],
    );
    const corner = plateCornerOf(document, 1);
    const found = problems(
      scene(
        Object.fromEntries(
          Object.entries(document.assembly?.parts ?? {}).map(
            ([id, placement]) => [
              id,
              {
                object: document.objects[id] as DrawObject,
                placement,
              },
            ],
          ),
        ),
        [
          turned("A", 255, 5, 1, 20, 4),
          turned("B", 255, 45, 1, 20, 4),
          turned("C", 255, 85, 1, 20, 4),
          text("Below", corner[0] + 15, corner[1] + 22, 20, 4),
        ],
      ),
    );
    assert.deepEqual(brief(found), [
      {
        kind: "mark-across",
        mark: "Below",
        part: "under",
        turn: -90,
        reads: "back",
        toward: "right",
      },
    ]);
  });

  it("find a mark on the side of a part that faces into the piece, unless the plate says inside", () => {
    // A sign with its engraved laser side against the inside of the front wall.
    const sign: Part = {
      object: rect("sign", 200, 50, 20, 10),
      placement: { at: [40, 3, 30], facing: "front", turn: 0 },
    };
    const marks = [...WALL_TEXTS, text("Sign", 202, 52, 16, 6)];
    assert.deepEqual(brief(problems(scene({ ...HOUSE, sign }, marks))), [
      { kind: "mark-facing-in", mark: "Sign", part: "sign" },
    ]);
    // Inside, as the plate says, it faces in by design, but the wall still covers it.
    const covered = {
      kind: "mark-covered",
      mark: "Sign",
      part: "sign",
      by: "front",
      share: 100,
    };
    assert.deepEqual(
      brief(
        problems(scene({ ...HOUSE, sign }, marks, { plateNames: ["Inside"] })),
      ),
      [covered],
    );
    // Outside, as the plate says, it is turned over even where no other mark shows.
    assert.deepEqual(
      brief(
        problems(
          scene(
            { front: HOUSE.front as Part, sign },
            [marks[2] as DrawObject],
            {
              plateNames: ["Außen"],
            },
          ),
        ),
      ),
      [{ kind: "mark-facing-in", mark: "Sign", part: "sign" }],
    );
    // Without a name, and with no other mark that shows, it may face in by design.
    assert.deepEqual(
      brief(
        problems(
          scene({ front: HOUSE.front as Part, sign }, [marks[2] as DrawObject]),
        ),
      ),
      [covered],
    );
  });

  it("take a back that place_parts gave as drawn for its side, which another part may still cover", () => {
    const corner = plateCornerOf(scene(HOUSE, []), 1);
    const sign: Part = {
      object: rect("sign", 200, 50, 20, 10),
      placement: {
        at: [60, 6, 30],
        facing: "back",
        turn: 0,
        back: { plate: 1, at: [10, 10], flip: "sideways" },
      },
    };
    const found = problems(
      scene({ ...HOUSE, sign }, [
        ...WALL_TEXTS,
        text("Back of sign", corner[0] + 12, corner[1] + 12, 16, 6),
      ]),
    );
    assert.deepEqual(brief(found), [
      {
        kind: "mark-covered",
        mark: "Back of sign",
        part: "sign",
        by: "front",
        share: 100,
      },
    ]);
  });

  it("find texts on a wall that stand on their heads or lie on their sides, with how far to turn them", () => {
    const post: Part = {
      object: rect("post", 200, 100, 10, 40),
      placement: { at: [-20, 0, 43], facing: "front", turn: 0 },
    };
    const found = problems(
      scene({ ...HOUSE, post }, [
        turned("Hello", 35, 115, 2),
        turned("Bye", 35, 152, 1),
        // Along a post too narrow for it across, it stands so by design.
        turned("Post", 202, 105, 1),
      ]),
    );
    assert.deepEqual(brief(found), [
      { kind: "mark-upside-down", mark: "Hello", part: "front", turn: 180 },
      { kind: "mark-sideways", mark: "Bye", part: "back", turn: -90 },
    ]);
  });

  it("find a lying text that reads from a side where the parts hide it", () => {
    // Just behind the front wall, read from the front, which the wall hides.
    const found = problems(
      scene(HOUSE, [...WALL_TEXTS, text("Floor", 35, 52, 30, 4)]),
    );
    assert.deepEqual(brief(found), [
      {
        kind: "mark-unreadable",
        mark: "Floor",
        part: "floor",
        reads: "front",
        toward: "back",
        turn: 180,
      },
    ]);
  });

  it("find a lying text that reads across the texts of the other lying faces", () => {
    const tile = (id: string, x: number, y: number, facing: "up" | "down") => ({
      object: rect(id, 250, x, 30, 30),
      placement: {
        at: [y, facing === "up" ? 50 : 20, facing === "up" ? 6 : 0],
        facing,
        turn: 0,
      } satisfies Placement,
    });
    // A wall that stands on the left of the third tile.
    const wall: Part = {
      object: rect("wall", 300, 0, 30, 30),
      placement: { at: [62, 20, 36], facing: "right", turn: 0 },
    };
    const tiles = {
      one: tile("one", 0, 5, "up"),
      two: tile("two", 40, 35, "up"),
      three: tile("three", 80, 65, "up"),
      four: tile("four", 120, 5, "down"),
      five: tile("five", 160, 65, "down"),
      six: tile("six", 200, 35, "down"),
      wall,
    };
    const found = problems(
      scene({ floor: HOUSE.floor as Part, ...tiles }, [
        // Two read from the left, the third from the front, and shows better from the right.
        turned("A", 255, 5, 1, 20, 4),
        turned("B", 255, 45, 1, 20, 4),
        text("C", 255, 90, 20, 4),
        // Below, two read from the right, the other across.
        turned("D", 255, 125, 3, 20, 4),
        text("E", 255, 170, 20, 4),
        turned("F", 255, 205, 3, 20, 4),
        // Upright on the wall, which looks to the right.
        text("Side", 305, 10, 20, 4),
      ]),
    );
    assert.deepEqual(brief(found), [
      {
        kind: "mark-across",
        mark: "C",
        part: "three",
        turn: -90,
        reads: "front",
        toward: "right",
      },
      {
        kind: "mark-across",
        mark: "E",
        part: "five",
        turn: -90,
        reads: "back",
        toward: "right",
      },
    ]);
  });

  it("turn a text across to where most texts read from, and let one stand that is too long to turn", () => {
    const tile = (id: string, at: number, width = 30) => ({
      object: rect(id, 250, at, width, 30),
      placement: { at: [at, 50, 6], facing: "up", turn: 0 } satisfies Placement,
    });
    // A wall in front of the narrow tile.
    const wall: Part = {
      object: rect("wall", 300, 0, 30, 30),
      placement: { at: [158, 16, 36], facing: "front", turn: 0 },
    };
    const found = problems(
      scene(
        {
          one: tile("one", 0),
          two: tile("two", 40),
          three: tile("three", 80),
          four: tile("four", 120),
          narrow: tile("narrow", 160, 12),
          wide: tile("wide", 200),
          wall,
        },
        [
          // Four tiles read from the back, one of them with the digits of a dial.
          turned("A", 255, 5, 2, 20, 4),
          turned("B", 255, 45, 2, 20, 4),
          turned("D", 255, 106.5, 2, 20, 3),
          turned("E", 255, 125, 2, 20, 4),
          text("1", 262, 84.5, 6, 3),
          turned("2", 272.5, 92, 1, 6, 3),
          turned("3", 262, 102.5, 2, 6, 3),
          turned("4", 254.5, 92, 3, 6, 3),
          // Two read from the left: one too long for its narrow tile across.
          turned("N", 251, 162, 1, 26, 4),
          turned("W", 255, 205, 1, 20, 4),
        ],
      ),
    );
    assert.deepEqual(brief(found), [
      {
        kind: "mark-across",
        mark: "W",
        part: "wide",
        turn: 90,
        reads: "left",
        toward: "back",
      },
    ]);
  });

  it("let lying texts stand that read as many ways as each other, or slanting", () => {
    const tile = (id: string, at: number) => ({
      object: rect(id, 250, at, 30, 30),
      placement: { at: [at, 50, 6], facing: "up", turn: 0 } satisfies Placement,
    });
    const slanted = text("Slant", 255, 55, 20, 4, [
      Math.SQRT1_2,
      Math.SQRT1_2,
      -Math.SQRT1_2,
      Math.SQRT1_2,
      262,
      55,
    ]);
    // Read from the left on two tiles and from the front on two: no way is the usual.
    assert.deepEqual(
      problems(
        scene(
          {
            one: tile("one", 0),
            two: tile("two", 40),
            three: tile("three", 80),
            four: tile("four", 120),
            five: tile("five", 160),
          },
          [
            turned("A", 255, 5, 1, 20, 4),
            turned("B", 255, 45, 1, 20, 4),
            slanted,
            text("C", 255, 90, 20, 4),
            text("D", 255, 130, 20, 4),
            // One of each way on a tile, which then counts for neither.
            text("E", 255, 165, 20, 4),
            turned("F", 255, 172, 1, 20, 4),
          ],
        ),
      ),
      [],
    );
  });
});

describe("the marks that turn with a part placed anew", () => {
  /** An axle that lies in front of the house, and one behind it, each with its word. */
  const axle = (id: string, y: number, at: number, half = false): Part => ({
    object: rect(id, 200, y, 60, 12),
    placement: half
      ? { at: [80, at - 12, 9], facing: "up", turn: 180 }
      : { at: [20, at, 9], facing: "up", turn: 0 },
  });
  const words = [
    text("VORNE", 215, 103, 30, 6),
    text("HINTEN", 215, 123, 30, 6),
    // Slanting it reads from no side, and glue only helps to build.
    text("Slant", 205, 103, 4, 2, [0.7, 0.7, -0.7, 0.7, 208, 105]),
    text("Glue", 250, 103, 6, 3),
  ];
  const car = (half: boolean): Record<string, Part> => ({
    ...HOUSE,
    first: axle("first", 100, 20, half),
    last: axle("last", 120, 50),
  });
  const placementsOf = (parts: Record<string, Part>) =>
    scene(parts, []).assembly?.parts ?? {};
  const turnedIn = (after: Document, before: Record<string, Part>) =>
    turnedMarks(
      after,
      placementsOf(before),
      buildParts(solidParts(after), after.assembly, T),
    );

  it("are its lying texts, with the side that they read from now and before", () => {
    const after = scene(car(true), words);
    assert.deepEqual(turnedIn(after, car(false)), [
      { mark: "VORNE", part: "first", reads: "back", before: "front" },
    ]);
    // Nothing turned, or the part lay nowhere before.
    assert.deepEqual(turnedIn(after, car(true)), []);
    assert.deepEqual(turnedIn(after, HOUSE), []);
  });

  it("are none of a piece turned whole, nor of a wall, whose texts stay upright", () => {
    const { floor, front } = HOUSE as Record<string, Part>;
    const around: Record<string, Part> = {
      floor: {
        object: (floor as Part).object,
        placement: { at: [100, 0, 3], facing: "up", turn: 180 },
      },
      front: {
        object: (front as Part).object,
        placement: { at: [100, 60, 43], facing: "back", turn: 0 },
      },
    };
    const lying = text("Floor", 30, 20);
    assert.deepEqual(turnedIn(scene(around, [lying]), HOUSE), []);
    const wall = { ...HOUSE, front: around.front as Part };
    assert.deepEqual(turnedIn(scene(wall, [...WALL_TEXTS]), HOUSE), []);
  });

  it("are none of a dial or of a mechanism, and the answer names the first of many", () => {
    const names = Array.from({ length: 22 }, (_, at) =>
      text(`N${at}`, 202 + (at % 11) * 5, 102 + Math.floor(at / 11) * 4, 3, 2),
    );
    const before = placementsOf(car(false));
    const many = scene(car(true), names);
    const { turned: said } = markAnswer(many, undefined, before);
    assert.equal(said?.length, 21);
    assert.equal(
      said?.[0],
      "N0 (N0) on first (first) turned with its part and reads from the back (+y) now, from the front (-y) before: turn it half round (transform_objects rotate: 180) unless it should",
    );
    assert.equal(said?.[20], "and 2 more");
    const chosen = buildParts(solidParts(many), many.assembly, T);
    assert.equal(markAnswer(many, chosen, before).turned?.length, 21);
    assert.equal(markAnswer(many, chosen).turned, undefined);
    const lock = scene(
      car(true),
      [
        { ...text("Digit", 205, 103, 10), group: "lock" },
        text("Word", 230, 103, 10),
      ],
      {
        groups: { lock: { id: "lock", name: "Lock", mechanism: {} } },
      } as unknown as Partial<Document>,
    );
    // The digit stays with its lock; the word beside it turned.
    assert.deepEqual(
      turnedIn(lock, car(false)).map(({ mark }) => mark),
      ["Word"],
    );
    // Round the middle of a disc, the tops point outwards.
    const wheel = (half: boolean): Record<string, Part> => ({
      ...HOUSE,
      disc: {
        object: rect("disc", 300, 100, 40, 40),
        placement: half
          ? { at: [80, 10, 9], facing: "up", turn: 180 }
          : { at: [40, 50, 9], facing: "up", turn: 0 },
      },
    });
    const digits = [
      text("1", 318, 102, 4, 4),
      turned("2", 334, 118, 1, 4, 4),
      turned("3", 318, 134, 2, 4, 4),
      turned("4", 302, 118, 3, 4, 4),
    ];
    assert.deepEqual(turnedIn(scene(wheel(true), digits), wheel(false)), []);
  });
});

describe("the marks of the assembled piece in the check of the drawing", () => {
  it("are warnings with the mark, its part and the part that covers it, and how much", () => {
    const sign: Part = {
      object: rect("sign", 200, 50, 20, 10),
      placement: { at: [40, 3, 30], facing: "front", turn: 0 },
    };
    // A post just in front of the front wall, over the middle of its text.
    const post: Part = {
      object: rect("post", 250, 0, 10, 40),
      placement: { at: [45, -4, 43], facing: "front", turn: 0 },
    };
    const document = scene({ ...HOUSE, post, sign }, [
      turned("Hello", 35, 115, 2),
      text("Bye", 35, 165),
      text("Sign", 202, 52, 16, 6),
    ]);
    assert.deepEqual(
      checkReport(document)
        .findings.filter((finding) => finding.kind.startsWith("mark-"))
        .map(({ kind, severity, ids, size, places }) => ({
          kind,
          severity,
          ids,
          size,
          places: places.map(({ key, x, y }) => [key, x, y]),
        })),
      [
        {
          kind: "mark-covered",
          severity: "warning",
          ids: ["Hello", "front", "post"],
          size: 31,
          places: [["mark-covered:Hello+front+post", 50, 118]],
        },
        {
          kind: "mark-facing-in",
          severity: "warning",
          ids: ["Sign", "sign"],
          size: undefined,
          places: [["mark-facing-in:Sign+sign", 210, 55]],
        },
        {
          kind: "mark-upside-down",
          severity: "warning",
          ids: ["Hello", "front"],
          size: 180,
          places: [["mark-upside-down:Hello+front", 50, 118]],
        },
      ],
    );
  });
});

describe("the points of a mark", () => {
  it("run along its lines evenly, along the box of a picture, and are none without lines", () => {
    const square = markPoints(path("square", 10, 10, "M0 0H8V8H0Z"));
    assert.equal(square.length, 32);
    assert.deepEqual(square[0], [10.5, 10]);
    const picture = markPoints({
      id: "photo",
      name: "Photo",
      kind: "image",
      width: 4,
      height: 4,
      src: "data:image/png;base64,",
      transform: moved(0, 0),
      style: STYLE,
      process: null,
    });
    assert.equal(picture.length, 32);
    assert.deepEqual(markPoints(path("dot", 0, 0, "M1 1")), []);
    assert.deepEqual(markPoints(path("nothing", 0, 0, "")), []);
  });
});

describe("the words of a problem of a mark", () => {
  const name = (id: string) => `«${id}»`;
  it("say what is wrong with which mark on which part, and what to do", () => {
    const of = (problem: Partial<MarkProblem>) =>
      markProblemText(
        { kind: "mark-covered", mark: "m", part: "p", ...problem },
        name,
      );
    assert.equal(
      of({ by: "b", share: 40 }),
      "«m» on «p» is 40 % covered by «b» once the piece is assembled: move the mark to a free place of its face, or move that part",
    );
    assert.equal(
      of({ kind: "mark-facing-in" }),
      "«m» lies on the side of «p» that faces into the assembled piece, while the part's other side shows: place the part turned over with place_parts, or move the mark onto its back",
    );
    assert.equal(
      of({ kind: "mark-upside-down", turn: 180 }),
      "«m» stands on its head on «p», a wall of the assembled piece: turn it half round (transform_objects rotate: 180), or turn the part with place_parts",
    );
    assert.equal(
      of({ kind: "mark-sideways", turn: -90 }),
      "«m» lies on its side on «p», a wall of the assembled piece: turn it 90° anticlockwise on the screen (transform_objects rotate: -90)",
    );
    assert.equal(
      of({ kind: "mark-unreadable", turn: 90, reads: "front", toward: "back" }),
      "«m» on «p», a lying face of the assembled piece, reads from the front (-y) where the parts round it hide it: turn it 90° clockwise on the screen (transform_objects rotate: 90) to read from the back (+y)",
    );
    assert.equal(
      of({ kind: "mark-unreadable" }),
      "«m» on «p», a lying face of the assembled piece, reads from a side where the parts round it hide it: turn it half round (transform_objects rotate: 180) to read from where it shows",
    );
    assert.equal(
      of({ kind: "mark-across", turn: 90, reads: "left", toward: "right" }),
      "«m» on «p», a lying face of the assembled piece, reads from the left (-x), across the texts of the other lying faces: turn it 90° clockwise on the screen (transform_objects rotate: 90) to read from the right (+x)",
    );
    assert.equal(
      of({ kind: "mark-across", turn: -90 }),
      "«m» on «p», a lying face of the assembled piece, reads across the texts of the other lying faces: turn it 90° anticlockwise on the screen (transform_objects rotate: -90) to read as they do",
    );
    assert.equal(MARK_KINDS.length, 6);
  });
});

describe("the ways that marks stand", () => {
  it("turn clockwise on the screen, half round as 180", () => {
    assert.equal(clockwise([0, -1], [1, 0]), 90);
    assert.equal(clockwise([0, -1], [-1, 0]), -90);
    assert.equal(clockwise([0, -1], [0, 1]), 180);
    assert.equal(clockwise([0, 1], [0, -1]), 180);
    assert.equal(clockwise([1, 0], [1, 0]), 0);
    assert.ok(Object.is(clockwise([1, 0], [1, 0]), 0));
  });

  it("find no wall marks of a lying part, and take the middle of an even count", () => {
    const house = scene(HOUSE, [turned("Floor", 35, 30, 2)]);
    const [floor] = buildParts(solidParts(house), house.assembly, T);
    assert.deepEqual(wallMarks(house, floor as never), []);
    assert.equal(median([4, 1, 3, 2]), 2.5);
  });
});
