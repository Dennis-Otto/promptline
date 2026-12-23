import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mainFont } from "../src/main/font.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { outlinesHere } from "../src/renderer/combiner.ts";
import {
  fontMenuHtml,
  inspect,
  inspectorHtml,
  topperChange,
} from "../src/renderer/inspector.ts";
import type { Geometry } from "../src/renderer/tools/boolean.ts";
import {
  lettersAnswer,
  stencilEdit,
  topperEdit,
  topperOutline,
  weldEdit,
} from "../src/renderer/tools/letters.ts";
import {
  readTopperSheet,
  sheetFontHtml,
  topperSheetHtml,
} from "../src/renderer/topper-sheet.ts";
import { History } from "../src/shared/document/history.ts";
import {
  band,
  barOf,
  baselineOf,
  bridgesOf,
  connectorsOf,
  crossings,
  joinWidth,
  lettersOf,
  lettersWidth,
  oriented,
  type Piece,
  piecesOf,
  polygonData,
  rayHit,
  selectedTopper,
  stakesOf,
  TOPPER_DEFAULTS,
  type Topper,
  topperProblem,
  topperText,
} from "../src/shared/document/letters.ts";
import {
  createDocument,
  type Document,
  DocumentError,
  type DrawObject,
  IDENTITY,
} from "../src/shared/document/model.ts";
import {
  apply,
  applyAll,
  type Operation,
} from "../src/shared/document/operations.ts";
import { parsePath } from "../src/shared/document/path-data.ts";
import {
  outlinesOf,
  outlinesOfData,
  type Point,
} from "../src/shared/document/region.ts";
import { textOutline } from "../src/shared/document/text.ts";
import { kitGeometry } from "./kit-geometry.ts";

const font = mainFont();
/** A space of no width, of which no letter draws. */
const NOTHING = String.fromCharCode(0x200b);
const BLACK = { fill: "#000000", stroke: null, strokeWidth: 0 };

/** A square loop from a corner, of a side, turning clockwise on the screen. */
function square(x: number, y: number, side: number): Point[] {
  return [
    [x, y],
    [x + side, y],
    [x + side, y + side],
    [x, y + side],
  ];
}

/** A text in Inter at 10, 10, with its outline. */
function words(id: string, text: string, more: object = {}): DrawObject {
  const d = textOutline(font, text, 20);
  return {
    id,
    name: id === "t" ? "Name" : id,
    kind: "text",
    text,
    fontFamily: "Inter",
    fontSize: 20,
    ...(d ? { d } : {}),
    transform: [1, 0, 0, 1, 10, 10],
    style: BLACK,
    process: null,
    ...more,
  } as DrawObject;
}

/** A path of data at 10, 10. */
function path(id: string, d: string, more: object = {}): DrawObject {
  return {
    id,
    name: id === "p" ? "Letters" : id,
    kind: "path",
    d,
    transform: [1, 0, 0, 1, 10, 10],
    style: BLACK,
    process: null,
    ...more,
  } as DrawObject;
}

/** An artboard of 300 × 200 mm with objects on its one layer, and groups before them. */
function board(
  objects: readonly DrawObject[],
  groups: readonly Operation[] = [],
): Document {
  const document = {
    ...createDocument(),
    artboard: { width: 300, height: 200 },
  };
  const layer = document.layers[0]?.id as string;
  return applyAll(document, [
    ...groups,
    ...objects.map(
      (object, index): Operation => ({
        type: "add-object",
        layer,
        index,
        object,
      }),
    ),
  ]).document;
}

/** The pieces of an object as it shows, and the holes of each. */
function piecesShown(object: DrawObject): Piece[] {
  return piecesOf(outlinesOf(object, true).loops);
}

/** The document after an edit, which must be one. */
function after(document: Document, made: unknown): Document {
  assert.equal(typeof made, "object");
  return applyAll(document, (made as { operations: Operation[] }).operations)
    .document;
}

const TOPPER: Topper = {
  ...TOPPER_DEFAULTS,
  text: "Mia",
  fontFamily: "Inter",
};

const here = outlinesHere(kitGeometry);

describe("the pieces of loops", () => {
  it("takes each loop inside an even number of others as a piece, with its holes", () => {
    const pieces = piecesOf([
      square(0, 0, 30),
      square(5, 5, 20),
      square(10, 10, 10),
      square(40, 0, 5),
    ]);
    assert.equal(pieces.length, 3);
    assert.equal(pieces[0]?.holes.length, 1);
    assert.deepEqual(pieces[0]?.holes[0], square(5, 5, 20));
    assert.equal(pieces[1]?.holes.length, 0);
    assert.equal(pieces[2]?.holes.length, 0);
    // In any order of the loops.
    const turned = piecesOf([
      square(5, 5, 20),
      square(0, 0, 30),
      square(10, 10, 10),
    ]);
    assert.deepEqual(
      turned.map((piece) => piece.holes),
      [[square(5, 5, 20)], []],
    );
  });

  it("turns outlines clockwise and their holes the other way, as the winding fills them", () => {
    // An outline turning the other way with a curve, its hole turning clockwise, and a
    // line of two points that closes nothing.
    const d = oriented(
      "M 0 0 L 0 30 C 10 35 20 35 30 30 L 30 0 Z M 10 10 L 20 10 L 20 20 L 10 20 Z M 40 0 L 50 0",
    );
    const parts = parsePath(d) ?? [];
    assert.equal(parts.length, 2);
    const loops = outlinesOfData(d, IDENTITY, true).loops;
    const area = (loop: readonly Point[]) =>
      loop.reduce((sum, [x, y], at) => {
        const [nx, ny] = loop[(at + 1) % loop.length] as Point;
        return sum + x * ny - nx * y;
      }, 0);
    assert.ok(area(loops[0] as Point[]) > 0);
    assert.ok(area(loops[1] as Point[]) < 0);
    // The curve keeps its handles, turned with it.
    assert.match(d, /C/);
    // Data turned right already stays as it is, and nothing stays nothing.
    assert.equal(
      oriented(polygonData([square(0, 0, 10)])),
      "M 0 0 L 10 0 L 10 10 L 0 10 Z",
    );
    assert.equal(oriented("nonsense"), "");
  });

  it("finds where a ray first meets loops, and misses beside them", () => {
    const loops = [square(10, -5, 10), square(30, -5, 10)];
    assert.deepEqual(rayHit([0, 0], [1, 0], loops), { distance: 10, loop: 0 });
    assert.deepEqual(rayHit([25, 0], [1, 0], loops), { distance: 5, loop: 1 });
    assert.equal(rayHit([0, 0], [-1, 0], loops), null);
  });

  it("draws bands along lines and polygons as path data", () => {
    assert.deepEqual(band([0, 0], [10, 0], 2), [
      [0, 1],
      [10, 1],
      [10, -1],
      [0, -1],
    ]);
    // A band of no length lies along x.
    assert.deepEqual(band([5, 5], [5, 5], 2), [
      [5, 6],
      [5, 6],
      [5, 4],
      [5, 4],
    ]);
    assert.equal(
      polygonData([
        [
          [0.00001, -0.00001],
          [1.23456, 0],
          [0, 2],
        ],
      ]),
      "M0 0 L1.235 0 L0 2 Z",
    );
    assert.deepEqual(crossings(square(0, 0, 10), 5), [10, 0]);
    assert.deepEqual(crossings(square(0, 0, 10), 20), []);
  });
});

describe("bridges for a stencil", () => {
  it("holds the middle of an O by the shortest bridge across its stroke, where it isn't thin", () => {
    // A ring 5 mm wide at the sides and 2 mm at the top and the bottom.
    const piece: Piece = {
      outline: square(0, 0, 30),
      holes: [
        [
          [5, 2],
          [25, 2],
          [25, 28],
          [5, 28],
        ],
      ],
    };
    const bridges = bridgesOf(piece, piece.holes[0] as Point[], [], 2);
    assert.ok(bridges.length > 0);
    const best = bridges[0] as (typeof bridges)[number];
    assert.equal(best.thin, false);
    assert.ok(Math.abs(best.length - 2) < 1e-6);
    // Every bridge points across the stroke, none into the island.
    for (const bridge of bridges) {
      assert.ok(bridge.length <= 5 + 1e-6);
    }
  });

  it("puts a bridge where the island runs thin after the others, and none into another hole", () => {
    // An island 2 mm wide and 30 mm high, and a hole beside it, 8 mm to its right.
    const thin: Point[] = [
      [10, 10],
      [12, 10],
      [12, 40],
      [10, 40],
    ];
    const piece: Piece = {
      outline: square(0, 0, 50),
      holes: [thin, square(20, 10, 10)],
    };
    const bridges = bridgesOf(piece, thin, [], 3);
    // Up and down along its length first, across its width last.
    assert.equal(bridges[0]?.thin, false);
    assert.equal(bridges.at(-1)?.thin, true);
    assert.ok(bridges.every((bridge) => Math.abs(bridge.length - 8) > 0.01));
  });

  it("takes an island of no area as thin", () => {
    const flat: Point[] = [
      [10, 25],
      [20, 25],
      [30, 25],
    ];
    const bridges = bridgesOf(
      { outline: square(0, 0, 50), holes: [flat] },
      flat,
      [],
      2,
    );
    assert.ok(bridges.length > 0);
    assert.ok(bridges.every((bridge) => bridge.thin));
  });

  it("holds the islands of the letters of a text, which becomes a path of them", async () => {
    const document = board([words("t", "BOA"), words("l", "LIT")]);
    const made = await stencilEdit(document, ["t", "l", "gone"], 1.5, here);
    assert.equal(typeof made, "object");
    assert.equal((made as { label: string }).label, "Add bridges to Name");
    const done = after(document, made);
    const stencil = done.objects.t as DrawObject;
    assert.equal(stencil.kind, "path");
    assert.equal(stencil.name, "Name");
    assert.deepEqual(stencil.transform, [1, 0, 0, 1, 10, 10]);
    assert.deepEqual(done.layers[0]?.objects, ["t", "l"]);
    assert.ok(piecesShown(stencil).every((piece) => piece.holes.length === 0));
    // The letters without islands stay a text.
    assert.equal(done.objects.l?.kind, "text");
  });

  it("holds the islands of a long text as those of each letter by itself", async () => {
    // Rows of letters, so near that a bridge out of one reaches into the next.
    const letters = Array.from({ length: 30 }, (_, at) => {
      const [x, y] = [(at % 10) * 10.2, Math.floor(at / 10) * 14];
      return [square(x, y, 10), square(x + 3, y + 3, 4).reverse()];
    });
    const document = board([
      path("p", polygonData(letters.flat())),
      path("one", polygonData(letters[0] ?? [])),
    ]);
    const done = after(
      document,
      await stencilEdit(document, ["p", "one"], 1, here),
    );
    const pieces = piecesShown(done.objects.p as DrawObject);
    assert.equal(pieces.length, letters.length);
    assert.ok(pieces.every((piece) => piece.holes.length === 0));
    const [alone] = piecesShown(done.objects.one as DrawObject);
    assert.equal(pieces[0]?.outline.length, alone?.outline.length);
  });

  it("holds those of several paths, the generator of a shape given up, its group kept", async () => {
    const ring = polygonData([square(0, 0, 30), square(5, 5, 20).reverse()]);
    const document = board(
      [
        path("p", ring),
        path("q", ring, {
          group: "g",
          generator: { type: "polygon", sides: 4, radius: 20 },
        }),
        {
          id: "r",
          name: "Box",
          kind: "rect",
          width: 10,
          height: 10,
          cornerRadius: 0,
          transform: IDENTITY,
          style: BLACK,
          process: null,
        },
      ],
      [{ type: "add-group", group: { id: "g", name: "G" } }],
    );
    const made = await stencilEdit(document, ["p", "q", "r"], 2, here);
    assert.equal((made as { label: string }).label, "Add bridges to 2 objects");
    const done = after(document, made);
    assert.equal(done.objects.q?.group, "g");
    assert.equal(
      (done.objects.q as { generator?: unknown }).generator,
      undefined,
    );
    assert.equal(piecesShown(done.objects.p as DrawObject)[0]?.holes.length, 0);
    // A text keeps its group as the path it becomes.
    const grouped = board(
      [words("t", "O", { group: "g" })],
      [{ type: "add-group", group: { id: "g", name: "G" } }],
    );
    assert.equal(
      after(grouped, await stencilEdit(grouped, ["t"], 2, here)).objects.t
        ?.group,
      "g",
    );
    // And what it is: a draft of a variant in the middle of another, or on its side.
    for (const relation of [
      { centres: { id: "p" } },
      { follows: { id: "p", side: 0, at: 0.5 } },
    ]) {
      const related = board([
        path("p", ring),
        words("t", "O", { variant: "B", ...relation }),
      ]);
      const made = after(related, await stencilEdit(related, ["t"], 2, here));
      const { kind, variant, centres, follows } = made.objects.t as DrawObject;
      assert.deepEqual(
        { kind, variant, ...(centres ? { centres } : { follows }) },
        { kind: "path", variant: "B", ...relation },
      );
    }
  });

  it("says why where none of the letters has an island to hold", async () => {
    const document = board([words("l", "LIT"), words("e", NOTHING)]);
    assert.equal(
      await stencilEdit(document, ["l", "e"], 2, here),
      "None of the letters has an island inside it to hold.",
    );
    // Nor where every bridge would leave nothing.
    const nothing: Geometry = {
      ...kitGeometry,
      combine: (a, b, op) =>
        op === "subtract" ? null : kitGeometry.combine(a, b, op),
    };
    assert.equal(
      typeof (await stencilEdit(
        board([words("t", "O")]),
        ["t"],
        2,
        outlinesHere(nothing),
      )),
      "string",
    );
  });
});

describe("letters welded into one piece", () => {
  it("joins the letters of a name that don't touch, the dot of an i to its stem", async () => {
    const document = board([words("t", "Li ö")]);
    assert.ok(piecesShown(document.objects.t as DrawObject).length > 3);
    const made = await weldEdit(document, "t", {}, here);
    assert.equal((made as { label: string }).label, "Join the letters of Name");
    const welded = after(document, made).objects.t as DrawObject;
    assert.equal(welded.kind, "path");
    const pieces = piecesShown(welded);
    assert.equal(pieces.length, 1);
    // The o keeps its hole.
    assert.equal(pieces[0]?.holes.length, 1);
  });

  it("joins them along a bar where asked, at the width given", async () => {
    const document = board([words("t", "A B")]);
    const made = await weldEdit(document, "t", { bar: true, width: 2 }, here);
    const welded = after(document, made).objects.t as DrawObject;
    assert.equal(piecesShown(welded).length, 1);
  });

  it("makes bridges and connectors as wide as asked where the letters lie, however their transform scales them", async () => {
    // An O of 20 mm with a hole of 10 mm, and two bars 4 mm apart.
    const o = "M0 0 H20 V20 H0 Z M5 5 V15 H15 V5 Z";
    const bars = "M0 0 H10 V20 H0 Z M14 0 H24 V20 H14 Z";
    const area = (object: DrawObject) =>
      outlinesOf(object).loops.reduce(
        (sum, loop) =>
          sum +
          loop.reduce((part, [x, y], at) => {
            const [nx, ny] = loop[(at + 1) % loop.length] as Point;
            return part + (x * ny - nx * y) / 2;
          }, 0),
        0,
      );
    const near = (value: number, wanted: number, what: string) =>
      assert.ok(Math.abs(value - wanted) < 0.01 * wanted, `${what}: ${value}`);
    for (const scale of [1, 0.25, 3]) {
      const scaled = { transform: [scale, 0, 0, scale, 10, 10] };
      const document = board([path("p", o, scaled), path("q", bars, scaled)]);
      const { p, q } = document.objects as Record<string, DrawObject>;
      const cut = after(document, await stencilEdit(document, ["p"], 1, here))
        .objects.p;
      // A bridge 1 mm wide, with a hair more on both sides, through a stroke of 5 mm.
      near(
        area(p as DrawObject) - area(cut as DrawObject),
        5.25 * scale,
        `bridge at ${scale}`,
      );
      const welded = after(
        document,
        await weldEdit(document, "q", { width: 1 }, here),
      ).objects.q;
      near(
        Math.abs(area(welded as DrawObject)) - Math.abs(area(q as DrawObject)),
        4 * scale,
        `connector at ${scale}`,
      );
    }
  });

  it("joins pieces that stand on no line at their nearest points", () => {
    const pieces = piecesOf([square(0, 0, 10), square(20, 30, 10)]);
    const connectors = connectorsOf(pieces, 100, 1);
    assert.equal(connectors.length, 1);
  });

  it("joins pieces that only touch by a level connector as long as it is wide", () => {
    const pieces = piecesOf([square(0, 0, 10), square(10, 0, 10)]);
    assert.deepEqual(connectorsOf(pieces, 10, 1), [
      [
        [9.5, 9.5],
        [10.5, 9.5],
        [10.5, 8.5],
        [9.5, 8.5],
      ],
    ]);
  });

  it("joins a dot with nothing below it to the nearest piece on the line", () => {
    const pieces = piecesOf([
      square(0, 0, 10),
      square(20, 0, 10),
      square(40, 0, 10),
      square(32, -20, 2),
      square(22, -10, 2),
    ]);
    const connectors = connectorsOf(pieces, 10, 1);
    // Two between the three on the line, one straight down from the dot above the
    // middle one, and one from the dot above the gap beside it to the nearer.
    assert.equal(connectors.length, 4);
    assert.equal(baselineOf(pieces), 10);
    assert.deepEqual(barOf(pieces, 10, 2), [
      [0, 9],
      [50, 9],
      [50, 11],
      [0, 11],
    ]);
  });

  it("joins pieces on the line at their nearest points where no level reaches both", () => {
    // A tall piece and a short one beside it, which no height above the line crosses
    // but the lowest; the higher one is tried first and misses.
    const pieces = piecesOf([
      square(0, 0, 10),
      [
        [12, 9.8],
        [14, 9.8],
        [14, 10],
        [12, 10],
      ],
    ]);
    assert.equal(connectorsOf(pieces, 10, 1).length, 1);
    // A piece with many points is thinned before its nearest points are sought.
    const round: Point[] = Array.from({ length: 400 }, (_, at) => [
      50 + 5 * Math.cos((at / 400) * 2 * Math.PI),
      50 + 5 * Math.sin((at / 400) * 2 * Math.PI),
    ]);
    assert.equal(
      connectorsOf(piecesOf([round, square(70, 70, 3)]), 200, 1).length,
      1,
    );
  });

  it("takes the line that most of the tall pieces stand on", () => {
    assert.equal(
      baselineOf(
        piecesOf([
          square(0, 0, 10),
          square(20, 5, 10),
          square(40, 5, 10),
          square(60, 0, 1),
        ]),
      ),
      15,
    );
  });

  it("says why where there is no text or path, or too many pieces", async () => {
    const many = polygonData(
      Array.from({ length: 201 }, (_, at) =>
        square((at % 20) * 3, Math.floor(at / 20) * 3, 1),
      ),
    );
    const document = board([
      path("p", many),
      {
        id: "r",
        name: "Box",
        kind: "rect",
        width: 10,
        height: 10,
        cornerRadius: 0,
        transform: IDENTITY,
        style: BLACK,
        process: null,
      },
    ]);
    assert.equal(
      await weldEdit(document, "p", {}, here),
      "Letters has more than 200 pieces to weld.",
    );
    assert.equal(
      await weldEdit(document, "r", {}, here),
      "Box is no text or path to weld.",
    );
    assert.equal(
      await weldEdit(document, "gone", {}, here),
      "gone is no text or path to weld.",
    );
  });

  it("takes a width from the height of the letters", () => {
    assert.equal(joinWidth(5), 1);
    assert.equal(joinWidth(30), 3.6);
    assert.equal(lettersWidth(words("t", "A")), joinWidth(14));
    // A text dragged larger keeps the size of its font, and one made flat too.
    assert.equal(
      lettersWidth(words("t", "A", { transform: [3, 0, 0, 3, 0, 0] })),
      joinWidth(42),
    );
    assert.equal(
      lettersWidth(words("t", "A", { transform: [0, 0, 0, 0, 0, 0] })),
      joinWidth(14),
    );
    assert.equal(
      lettersWidth(path("p", polygonData([square(0, 0, 50)]))),
      joinWidth(35),
    );
    assert.equal(lettersWidth(path("p", "")), 1);
  });

  it("knows the letters that bridges and welding take, and whether they have islands", () => {
    assert.deepEqual(lettersOf(words("t", "BOA")), { islands: true });
    assert.deepEqual(lettersOf(words("t", "LIT")), { islands: false });
    assert.equal(
      lettersOf(words("t", "A", { fontFamily: "Hershey Sans" })),
      null,
    );
    assert.equal(
      lettersOf(
        words("t", "A", { along: { id: "c", at: 0, offset: 0, flip: false } }),
      ),
      null,
    );
    assert.equal(lettersOf(words("t", NOTHING)), null);
    assert.equal(lettersOf(path("p", polygonData([square(0, 0, 5)]))), null);
    assert.deepEqual(
      lettersOf(path("p", polygonData([square(0, 0, 5), square(10, 0, 5)]))),
      { islands: false },
    );
    // Very many loops are taken to have islands.
    const many = polygonData(
      Array.from({ length: 401 }, (_, at) => square(at * 2, 0, 1)),
    );
    assert.deepEqual(lettersOf(path("p", many)), { islands: true });
    assert.equal(
      lettersOf({
        id: "r",
        name: "Box",
        kind: "rect",
        width: 10,
        height: 10,
        cornerRadius: 0,
        transform: IDENTITY,
        style: BLACK,
        process: null,
      }),
      null,
    );
  });
});

describe("a cake topper", () => {
  it("says what is wrong with its numbers", () => {
    assert.equal(topperProblem(TOPPER), null);
    for (const wrong of [
      undefined,
      { ...TOPPER, text: 3 },
      { ...TOPPER, text: " " },
      { ...TOPPER, text: "A\nB" },
      { ...TOPPER, text: "A".repeat(41) },
    ]) {
      assert.match(topperProblem(wrong) as string, /one line/);
    }
    assert.match(
      topperProblem({ ...TOPPER, fontFamily: "" }) as string,
      /font/,
    );
    for (const wrong of [
      { height: 0 },
      { stakeLength: Number.NaN },
      { stakeWidth: -1 },
      { point: -1 },
      { point: 80 },
      { point: "1" },
    ]) {
      assert.match(
        topperProblem({ ...TOPPER, ...wrong }) as string,
        /more than 0 mm/,
      );
    }
    assert.match(topperProblem({ ...TOPPER, stakes: 3 }) as string, /1 or 2/);
    assert.match(topperProblem({ ...TOPPER, bar: 1 }) as string, /bar/);
  });

  it("lays its letters out in its font, or none where none draws", () => {
    const text = topperText(font, TOPPER);
    assert.ok(text);
    assert.equal(text.capHeight, 30);
    assert.ok(text.baseline > 30 && text.baseline < 50);
    assert.equal(topperText(font, { ...TOPPER, text: NOTHING }), null);
  });

  it("stands on one stake in the middle or two a quarter in", () => {
    const one = stakesOf(0, 100, 40, { ...TOPPER, stakes: 1 }, 2);
    assert.equal(one.length, 1);
    assert.deepEqual(one[0]?.[3], [50, 120]);
    const two = stakesOf(0, 100, 40, TOPPER, 2);
    assert.deepEqual(
      two.map((stake) => stake[3]),
      [
        [25, 120],
        [75, 120],
      ],
    );
    assert.deepEqual(two[0]?.[0], [22, 38]);
    assert.deepEqual(two[0]?.[2], [28, 108]);
  });

  it("adds a group that keeps its numbers, with one path of one piece", () => {
    const document = board([]);
    const layer = document.layers[0]?.id as string;
    const text = topperText(font, TOPPER);
    assert.ok(text);
    const made = topperEdit(document, TOPPER, text, kitGeometry, {
      x: 20,
      y: 30,
      layer,
    });
    assert.equal(typeof made, "object");
    if (typeof made === "string") {
      return;
    }
    assert.equal(made.label, "Add Topper 1");
    const done = after(document, made);
    assert.deepEqual(done.groups?.[made.group]?.topper, TOPPER);
    const drawn = done.objects[made.path] as DrawObject;
    assert.equal(drawn.process, "cut");
    assert.equal(drawn.group, made.group);
    const pieces = piecesShown(drawn);
    assert.equal(pieces.length, 1);
    // Its top left corner where asked, its stakes reaching below the letters.
    const box = outlinesOf(drawn).loops.flat();
    assert.ok(Math.abs(Math.min(...box.map(([x]) => x)) - 20) < 1e-6);
    assert.ok(Math.abs(Math.min(...box.map(([, y]) => y)) - 30) < 1e-6);
    assert.ok(Math.max(...box.map(([, y]) => y)) - 30 > 30 + 70);
    // The next one takes the next number, on a layer there is none of at its end.
    const next = topperEdit(
      done,
      { ...TOPPER, bar: false, stakes: 1 },
      text,
      kitGeometry,
      { x: 0, y: 0, layer: "nowhere" },
    );
    assert.equal(typeof next === "object" && next.label, "Add Topper 2");
    assert.equal(
      typeof next === "object" &&
        next.operations[1]?.type === "add-object" &&
        next.operations[1].index,
      0,
    );
  });

  it("draws the path of its group anew, and says why where it can't", () => {
    const document = board([]);
    const layer = document.layers[0]?.id as string;
    const text = topperText(font, TOPPER);
    assert.ok(text);
    const made = topperEdit(document, TOPPER, text, kitGeometry, {
      x: 0,
      y: 0,
      layer,
    });
    assert.equal(typeof made, "object");
    if (typeof made === "string") {
      return;
    }
    const done = after(document, made);
    const longer = { ...TOPPER, stakeLength: 120 };
    const changed = topperEdit(done, longer, text, kitGeometry, {
      group: made.group,
    });
    assert.equal(
      typeof changed === "object" && changed.label,
      "Change Topper 1",
    );
    const redone = after(done, changed);
    assert.deepEqual(redone.groups?.[made.group]?.topper, longer);
    const dOf = (shown: Document) =>
      (shown.objects[made.path] as DrawObject & { d: string }).d;
    assert.notEqual(dOf(redone), dOf(done));
    // A group of no topper, or one without its path, is none.
    const plain = board(
      [],
      [
        { type: "add-group", group: { id: "g", name: "G" } },
        { type: "add-group", group: { id: "h", name: "H", topper: TOPPER } },
      ],
    );
    assert.equal(
      topperEdit(plain, TOPPER, text, kitGeometry, { group: "g" }),
      "g is no cake topper.",
    );
    assert.equal(
      topperEdit(plain, TOPPER, text, kitGeometry, { group: "h" }),
      "h is no cake topper.",
    );
    assert.equal(
      topperEdit(plain, TOPPER, { ...text, d: "" }, kitGeometry, {
        group: "h",
      }),
      "None of the letters of the topper draws.",
    );
    assert.equal(topperOutline(TOPPER, { ...text, d: "" }, kitGeometry), null);
  });

  it("keeps its numbers in its group, which refuses wrong ones and undo takes back", () => {
    const document = board(
      [],
      [{ type: "add-group", group: { id: "h", name: "H", topper: TOPPER } }],
    );
    const changed = apply(document, {
      type: "update-group",
      id: "h",
      patch: { topper: { ...TOPPER, stakes: 1 } },
    });
    assert.equal(changed.document.groups?.h?.topper?.stakes, 1);
    assert.deepEqual(
      apply(changed.document, changed.inverse).document.groups?.h,
      document.groups?.h,
    );
    const renamed = apply(document, {
      type: "update-group",
      id: "h",
      patch: { name: "Torte" },
    });
    assert.deepEqual(renamed.document.groups?.h?.topper, TOPPER);
    assert.throws(
      () =>
        apply(document, {
          type: "update-group",
          id: "h",
          patch: { topper: { ...TOPPER, stakes: 3 as never } },
        }),
      /The topper of the group h is wrong: a topper stands on 1 or 2 stakes/,
    );
    assert.throws(
      () =>
        apply(document, {
          type: "add-group",
          group: { id: "k", name: "K", topper: { text: "" } as never },
        }),
      DocumentError,
    );
  });
});

describe("the letters in the window", () => {
  it("answers the chat for bridges, welding and a topper, and nothing for others", async () => {
    const document = board([words("t", "BOA"), words("w", "L i")]);
    const layer = document.layers[0]?.id as string;
    const text = topperText(font, TOPPER);
    assert.ok(text);
    assert.equal(
      (
        await lettersAnswer(
          document,
          { kind: "stencil", ids: ["t"] },
          kitGeometry,
          here,
        )
      )?.label,
      "Add bridges to Name",
    );
    assert.equal(
      await lettersAnswer(
        document,
        { kind: "stencil", ids: ["gone"] },
        kitGeometry,
        here,
      ),
      null,
    );
    assert.equal(
      (
        await lettersAnswer(
          document,
          { kind: "weld", ids: ["w"], bar: true },
          kitGeometry,
          here,
        )
      )?.label,
      "Join the letters of w",
    );
    assert.equal(
      (
        await lettersAnswer(
          document,
          {
            kind: "topper",
            ids: [],
            topper: TOPPER,
            text,
            place: { x: 0, y: 0, layer },
          },
          kitGeometry,
          here,
        )
      )?.label,
      "Add Topper 1",
    );
    assert.equal(
      await lettersAnswer(
        document,
        { kind: "stroke", ids: ["t"] },
        kitGeometry,
        here,
      ),
      null,
    );
  });

  it("finds the topper that a selection holds whole", () => {
    const document = board(
      [
        path("p", "M0 0 L1 0 L1 1 Z", { group: "h" }),
        words("t", "A", { group: "g" }),
        words("u", "B"),
      ],
      [
        { type: "add-group", group: { id: "h", name: "H", topper: TOPPER } },
        { type: "add-group", group: { id: "g", name: "G" } },
      ],
    );
    assert.equal(selectedTopper(document, ["p"]), "h");
    assert.equal(selectedTopper(document, []), null);
    assert.equal(selectedTopper(document, ["u"]), null);
    assert.equal(selectedTopper(document, ["t"]), null);
    const two = board(
      [
        path("p", "M0 0 L1 0 L1 1 Z", { group: "h" }),
        path("q", "M0 0 L1 0 L1 1 Z", { group: "h" }),
      ],
      [{ type: "add-group", group: { id: "h", name: "H", topper: TOPPER } }],
    );
    assert.equal(selectedTopper(two, ["p"]), null);
    assert.equal(selectedTopper(two, ["p", "q"]), "h");
  });

  it("shows the row of the letters for a text and its buttons in the inspector", () => {
    const document = board([words("t", "BOA"), words("l", "LIT")]);
    const shown = inspect(document, ["t"], () => null, "de");
    assert.deepEqual(shown.letters, { width: "1,68", islands: true });
    const html = inspectorHtml(shown, "de", null, false, new Set(["make"]));
    assert.match(html, /<span class="title">Buchstaben<\/span>/);
    assert.match(html, /name="letters-width" value="1,68"/);
    assert.match(html, /data-act="letters:stencil"[^>]*>Stege</);
    assert.match(html, /data-act="letters:weld"[^>]*>Verbinden</);
    assert.match(html, /type="checkbox" data-act="letters:bar"><span>Leiste/);
    // Without islands, no bridges.
    const plain = inspectorHtml(
      inspect(document, ["l"], () => null),
      "en",
      null,
      false,
      new Set(["make"]),
    );
    assert.doesNotMatch(plain, /letters:stencil/);
    assert.match(plain, /letters:weld/);
  });

  it("shows the numbers of a topper and its font, which change it", () => {
    const document = board(
      [path("p", "M0 0 L1 0 L1 1 Z", { group: "h" }), words("t", "A")],
      [
        {
          type: "add-group",
          group: { id: "h", name: "Topper 1", topper: TOPPER },
        },
      ],
    );
    const shown = inspect(document, ["p"], () => null, "de");
    assert.equal(shown.title, "Topper 1");
    assert.equal(shown.detail, "Tortenstecker");
    assert.equal(shown.font, "Inter");
    // Its list of fonts leaves out those of single lines, whose strokes cut no piece.
    const fonts = fontMenuHtml(
      { document: [], system: ["Georgia"] },
      "Inter",
      "en",
      false,
    );
    assert.doesNotMatch(fonts, /Hershey Sans/);
    assert.match(fonts, /Georgia/);
    assert.match(
      inspectorHtml(shown, "de"),
      /<input name="topperText" value="Mia" spellcheck="false" autocomplete="off">/,
    );
    assert.deepEqual(
      shown.fields.slice(0, 6).map((each) => [each.label, each.value]),
      [
        ["Name", "Mia"],
        ["Höhe", "30"],
        ["Stäbe", "2"],
        ["Länge", "80"],
        ["Breite", "6"],
        ["Spitze", "12"],
      ],
    );
    assert.deepEqual(shown.actions, [
      {
        act: "topper:bar",
        label: "Leiste unter der Schrift",
        pressed: true,
      },
    ]);
    assert.deepEqual(
      topperChange(document, ["p"], "topperText", " Ben ", "de"),
      { group: "h", topper: { ...TOPPER, text: "Ben" } },
    );
    assert.deepEqual(
      topperChange(document, ["p"], "stakeLength", "100,5", "de"),
      { group: "h", topper: { ...TOPPER, stakeLength: 100.5 } },
    );
    assert.deepEqual(topperChange(document, ["p"], "topper:bar", ""), {
      group: "h",
      topper: { ...TOPPER, bar: false },
    });
    assert.equal(
      topperChange(document, ["p"], "stakes", "3", "de"),
      "Ein Tortenstecker nimmt einen Namen in einer Zeile, 1 oder 2 Stäbe, Höhe und Stäbe über 0 mm und eine Spitze kürzer als die Stäbe.",
    );
    assert.equal(topperChange(document, ["p"], "x", "3"), null);
    assert.equal(topperChange(document, ["t"], "topperText", "B"), null);
  });

  it("asks for a topper in a sheet, with a button that opens the list of the fonts", () => {
    const html = topperSheetHtml("de");
    assert.match(
      html,
      /<span>Name<\/span><input name="text"[^>]*maxlength="40" placeholder="Alles Gute">/,
    );
    // The font as the inspector has it for a text: Inter first, kept in a field for
    // the form, and a button that opens the list.
    assert.match(
      html,
      /<div class="setting"><span>Schrift<\/span><input type="hidden" name="fontFamily" value="Inter"><button type="button" class="sheet-font" data-sheet-font aria-haspopup="listbox" aria-expanded="false"><span class="family sheet-font-family">Inter<\/span><svg class="lucide sheet-font-icon" [^>]*>.*?<\/svg><\/button><\/div>/,
    );
    assert.doesNotMatch(html, /<select name="fontFamily"/);
    assert.match(html, /name="height" value="30"/);
    assert.match(html, /<option value="2" selected>Zwei<\/option>/);
    assert.match(html, /name="bar" checked>/);
    assert.match(html, />Erstellen</);
    // Another family, its name escaped in the field and on the button.
    const chosen = sheetFontHtml("Font", "Bree & Co");
    assert.match(
      chosen,
      /^<div class="setting"><span>Font<\/span><input type="hidden" name="fontFamily" value="Bree &amp; Co">/,
    );
    assert.match(
      chosen,
      /<span class="family sheet-font-family">Bree &amp; Co<\/span>/,
    );
    assert.match(topperSheetHtml(), /Happy Birthday/);
    assert.match(topperSheetHtml(), /<span>Font<\/span>/);
    const values = {
      text: " Mia ",
      fontFamily: "Inter",
      height: "30",
      stakes: "2",
      stakeLength: "80",
      stakeWidth: "6",
      point: "12",
      bar: true,
    };
    assert.deepEqual(readTopperSheet(values), TOPPER);
    assert.deepEqual(
      readTopperSheet({ ...values, fontFamily: "", bar: false }),
      {
        ...TOPPER,
        bar: false,
      },
    );
    assert.equal(
      readTopperSheet({ ...values, text: "" }, "de"),
      "Der Tortenstecker braucht einen Namen in einer Zeile.",
    );
    assert.equal(
      readTopperSheet({ ...values, point: "90" }),
      "A cake topper takes a name on one line, 1 or 2 stakes, a height and stakes of more than 0 mm, and a point shorter than the stakes.",
    );
    assert.equal(
      typeof readTopperSheet({ fontFamily: "Inter", text: "A" }),
      "string",
    );
    assert.equal(typeof readTopperSheet({ fontFamily: "Inter" }), "string");
  });
});

describe("the tools of the letters for the chat", () => {
  /** A workspace whose window answers with CanvasKit, as the page does. */
  function space(document: Document, window = true): Workspace {
    return {
      history: new History(document),
      client: "Test agent",
      changed: () => {},
      ...(window
        ? {
            geometry: async (request, shown) =>
              lettersAnswer(shown as Document, request, kitGeometry, here),
          }
        : {}),
    } as Workspace;
  }
  const run = (workspace: Workspace, name: string, args: object) => {
    const tool = TOOLS.find((each) => each.name === name);
    assert.ok(tool);
    return tool.run(workspace, args as never) as Promise<unknown>;
  };

  it("adds bridges to lettering, and says why where none is needed", async () => {
    const workspace = space(board([words("t", "BOA"), words("l", "LIT")]));
    assert.deepEqual(
      await run(workspace, "add_stencil_bridges", { ids: ["Name"], width: 2 }),
      { changed: ["t"] },
    );
    assert.equal(workspace.history.document.objects.t?.kind, "path");
    await assert.rejects(
      async () => run(workspace, "add_stencil_bridges", { ids: ["l"] }),
      /None of the letters has an island inside it to hold/,
    );
  });

  it("welds letters, and says why where it can't", async () => {
    const workspace = space(
      board([
        words("t", "L i"),
        words("e", NOTHING),
        {
          id: "r",
          name: "Box",
          kind: "rect",
          width: 10,
          height: 10,
          cornerRadius: 0,
          transform: IDENTITY,
          style: BLACK,
          process: null,
        },
      ]),
    );
    assert.deepEqual(await run(workspace, "weld_letters", { id: "Name" }), {
      id: "t",
      pieces: 1,
    });
    await assert.rejects(
      async () => run(workspace, "weld_letters", { id: "Box" }),
      /Box is no text or path to weld/,
    );
    await assert.rejects(
      async () =>
        run(workspace, "weld_letters", { id: "e", bar: true, width: 1 }),
      /The letters of e can't be welded/,
    );
  });

  it("adds a cake topper onto the layer that cuts, below one that engraves", async () => {
    const drawn = board([]);
    const [first] = drawn.layers;
    assert.ok(first);
    const workspace = space(
      applyAll(drawn, [
        { type: "update-layer", id: first.id, patch: { process: "cut" } },
        {
          type: "add-layer",
          index: 1,
          layer: {
            ...first,
            id: "engrave",
            process: "engrave-vector",
            objects: [],
          },
        },
      ]).document,
    );
    const { path } = (await run(workspace, "add_cake_topper", {
      text: "Mia",
    })) as { path: string };
    assert.deepEqual(workspace.history.document.layers[0]?.objects, [path]);
  });

  it("adds a cake topper and changes its numbers", async () => {
    const workspace = space(board([]));
    const made = (await run(workspace, "add_cake_topper", {
      text: "Mia",
    })) as { group: string; path: string };
    const document = workspace.history.document;
    assert.deepEqual(document.groups?.[made.group]?.topper, TOPPER);
    assert.equal(document.objects[made.path]?.group, made.group);
    const second = (await run(workspace, "add_cake_topper", {
      text: "Ben",
      stakes: 1,
      bar: false,
      x: 100,
      y: 20,
      layer: document.layers[0]?.id,
    })) as { group: string; path: string };
    assert.notEqual(second.group, made.group);
    assert.deepEqual(
      await run(workspace, "update_cake_topper", {
        group: "Topper 1",
        stakeLength: 100,
        point: undefined,
      }),
      made,
    );
    assert.equal(
      workspace.history.document.groups?.[made.group]?.topper?.stakeLength,
      100,
    );
    assert.deepEqual(
      await run(workspace, "update_cake_topper", {
        group: made.group,
        text: "Mia Lou",
      }),
      made,
    );
    await assert.rejects(
      async () => run(workspace, "update_cake_topper", { group: "Topper 9" }),
      /The document has no cake topper Topper 9; add_cake_topper makes one/,
    );
    await assert.rejects(
      async () =>
        run(workspace, "update_cake_topper", { group: made.group, point: 100 }),
      /The topper can't be so: the height, the stakes/,
    );
    await assert.rejects(
      async () => run(workspace, "add_cake_topper", { text: NOTHING }),
      /None of the letters of the topper draws/,
    );
  });

  it("says why where the document has no topper to change", async () => {
    await assert.rejects(
      async () => run(space(board([])), "update_cake_topper", { group: "g" }),
      /The document has no cake topper g/,
    );
  });

  it("takes the window, which computes the geometry", async () => {
    await assert.rejects(
      async () =>
        run(space(board([words("t", "O")]), false), "add_stencil_bridges", {
          ids: ["t"],
        }),
      /This takes the window of Promptline/,
    );
  });
});
