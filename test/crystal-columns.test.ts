import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  type Block,
  type Columns,
  columnsOf,
  oneSpan,
  type PixelsOf,
  pieceOf,
  placeOf,
  rounded,
} from "../src/shared/crystal/columns.ts";
import { CLOUD_URL } from "../src/shared/crystal/model3d.ts";
import { FORM_DEPTH, LAYER_GAP } from "../src/shared/document/crystal.ts";
import type {
  CrystalLook,
  DrawObject,
  Ellipse,
  Path,
  Picture,
  Rect,
  Text,
} from "../src/shared/document/model.ts";
import type { Pixels } from "../src/shared/png.ts";

/** A block of 20 mm each way, its points 0.5 mm apart, so that the tests stay quick. */
const block: Block = {
  width: 20,
  height: 20,
  depth: 20,
  margin: 2,
  pitch: 0.5,
  layer: 0.5,
};

const origin = [0, 0] as const;

const FILLED = { fill: "#000000", stroke: null, strokeWidth: 0 };

/** A square of 10 mm in the middle of the front, filled. */
function rect(crystal?: CrystalLook, more: Partial<Rect> = {}): Rect {
  return {
    id: "square",
    name: "Square",
    kind: "rect",
    transform: [1, 0, 0, 1, 5, 5],
    style: FILLED,
    process: null,
    width: 10,
    height: 10,
    cornerRadius: 0,
    ...(crystal ? { crystal } : {}),
    ...more,
  };
}

/** A circle of a radius of 4 mm round the middle of the front. */
function circle(style: Ellipse["style"]): Ellipse {
  return {
    id: "circle",
    name: "Circle",
    kind: "ellipse",
    transform: [1, 0, 0, 1, 10, 10],
    style,
    process: null,
    radiusX: 4,
    radiusY: 4,
  };
}

/** A picture of 10 × 10 mm in the middle of the front, of the pixels named by its src. */
function picture(src: string, more: Partial<Picture> = {}): Picture {
  return {
    id: "picture",
    name: "Picture",
    kind: "image",
    transform: [1, 0, 0, 1, 5, 5],
    style: { fill: null, stroke: null, strokeWidth: 0 },
    process: null,
    width: 10,
    height: 10,
    src,
    ...more,
  };
}

/** Pixels of a size, each of the colour that a function gives it, as RGBA. */
function pixelsOf(
  width: number,
  height: number,
  colour: (column: number, row: number) => readonly number[],
): Pixels {
  const rgba = new Uint8Array(width * height * 4);
  for (let row = 0; row < height; row += 1) {
    for (let column = 0; column < width; column += 1) {
      rgba.set(colour(column, row), (row * width + column) * 4);
    }
  }
  return { width, height, rgba };
}

const WHITE = [255, 255, 255, 255];
const BLACK = [0, 0, 0, 255];
const GREY = [128, 128, 128, 255];
const CLEAR = [255, 255, 255, 0];

/** The pictures of the tests, by their data URLs. */
const PICTURES: Record<string, Pixels> = {
  // White, black, grey and clear in its four quarters.
  quarters: pixelsOf(2, 2, (column, row) =>
    row === 0 ? (column === 0 ? WHITE : BLACK) : column === 0 ? GREY : CLEAR,
  ),
  // Near on the left, far on the right, as a depth map.
  leftNear: pixelsOf(2, 1, (column) => (column === 0 ? WHITE : BLACK)),
  // Light at the top, dark at the bottom, as a photo.
  topLight: pixelsOf(1, 2, (_, row) => (row === 0 ? WHITE : BLACK)),
  white: pixelsOf(1, 1, () => WHITE),
  grey: pixelsOf(1, 1, () => GREY),
  clear: pixelsOf(1, 1, () => CLEAR),
};

const pixels: PixelsOf = (src) => PICTURES[src] ?? null;

/** The spans of a cell of columns, each [front, back]. */
function spansAt(columns: Columns, column: number, row: number): number[][] {
  const cell = row * columns.grid.columns + column;
  const found: number[][] = [];
  for (
    let at = columns.start[cell] as number;
    at < (columns.start[cell + 1] as number);
    at += 1
  ) {
    found.push([
      columns.spans[at * 2] as number,
      columns.spans[at * 2 + 1] as number,
    ]);
  }
  return found;
}

/** The tone of a cell of columns. */
function toneAt(columns: Columns, column: number, row: number): number {
  return columns.tone[row * columns.grid.columns + column] as number;
}

/** The cells of columns that have a span, as rows of # and . */
function cover(columns: Columns): string[] {
  const { grid } = columns;
  return Array.from({ length: grid.rows }, (_, row) =>
    Array.from({ length: grid.columns }, (_, column) =>
      spansAt(columns, column, row).length > 0 ? "#" : ".",
    ).join(""),
  );
}

/** The columns of an object that must make some. */
function columns(object: DrawObject, source?: Picture): Columns {
  const made = columnsOf(object, block, origin, pixels, source);
  assert.ok(made);
  return made;
}

const near = (actual: number, expected: number, within = 1e-4) =>
  assert.ok(
    Math.abs(actual - expected) <= within,
    `${actual} is not ${expected}`,
  );

describe("the rim of a round solid", () => {
  it("rises from 0 at the edge to 1 a radius in, round as a ball, and stays there", () => {
    assert.equal(rounded(0), 0);
    near(rounded(0.5), Math.sqrt(0.75));
    assert.equal(rounded(1), 1);
    assert.equal(rounded(3), 1);
  });
});

describe("where an object lies in the crystal", () => {
  it("is the middle of the block unless its look says a depth, and as deep as its form", () => {
    assert.deepEqual(placeOf({ form: "flat" }, block), { z: 10, depth: 0 });
    assert.deepEqual(placeOf({ form: "flat", z: 4, depth: 6 }, block), {
      z: 4,
      depth: 0,
    });
    assert.deepEqual(placeOf({ form: "extrude" }, block), {
      z: 10,
      depth: FORM_DEPTH.extrude,
    });
    assert.deepEqual(placeOf({ form: "solid", depth: 6 }, block), {
      z: 10,
      depth: 6,
    });
  });
});

describe("columns of one span a cell", () => {
  it("leave out the cells whose front is not a number", () => {
    const grid = { x: 0, y: 0, columns: 3, rows: 1, pitch: 1 };
    const made = oneSpan(
      grid,
      new Float32Array([1, Number.NaN, 3]),
      new Float32Array([2, Number.NaN, 4]),
      new Float32Array([1, 0, 0.5]),
    );
    assert.deepEqual(Array.from(made.start), [0, 1, 1, 2]);
    assert.deepEqual(Array.from(made.spans), [1, 2, 3, 4]);
    assert.deepEqual(spansAt(made, 2, 0), [[3, 4]]);
  });
});

describe("the columns of a shape", () => {
  it("are a plane in the middle of the block for a flat shape, of the full tone", () => {
    for (const square of [rect(), rect({ form: "flat" })]) {
      const made = columns(square);
      assert.deepEqual(made.grid, {
        x: 5,
        y: 5,
        columns: 20,
        rows: 20,
        pitch: 0.5,
      });
      assert.equal(made.spans.length, 400 * 2);
      assert.ok(made.spans.every((depth) => depth === 10));
      assert.ok(made.tone.every((tone) => tone === 1));
    }
    assert.ok(
      columns(rect({ form: "flat", z: 4 })).spans.every((depth) => depth === 4),
    );
  });

  it("reach as deep as an extrusion, half in front of its depth and half behind", () => {
    const made = columns(rect({ form: "extrude" }));
    assert.deepEqual(spansAt(made, 0, 0), [[8, 12]]);
    assert.deepEqual(spansAt(made, 10, 10), [[8, 12]]);
    assert.deepEqual(
      spansAt(columns(rect({ form: "extrude", depth: 2, z: 5 })), 3, 7),
      [[4, 6]],
    );
  });

  it("swell from the outline of a relief, its middle nearest the front", () => {
    const made = columns(rect({ form: "relief" }));
    const [[middle, middleBack]] = spansAt(made, 10, 10) as [[number, number]];
    const [[rim, rimBack]] = spansAt(made, 0, 10) as [[number, number]];
    // A sheet of no depth: 4 mm in front of the middle of the block, a radius in.
    assert.equal(middle, middleBack);
    assert.equal(rim, rimBack);
    near(middle, 6);
    near(rim, 6 + (1 - rounded(0.5 / 4)) * 8);
  });

  it("make a shape a solid as round as a ball at its rim, as thick as its depth inside", () => {
    // 8 mm deep: its rim rounds over the 4 mm next to its outline, and its middle lies 5 mm in.
    const made = columns(rect({ form: "solid", depth: 8 }));
    assert.deepEqual(spansAt(made, 10, 10), [[6, 14]]);
    const [[front, back]] = spansAt(made, 0, 10) as [[number, number]];
    const half = 4 * rounded(0.5 / 4);
    near(front, 10 - half);
    near(back, 10 + half);
    // 16 mm deep, as a solid is by default: the middle of the square of 10 mm is still in its rim.
    const deep = columns(rect({ form: "solid" }));
    const [[deepFront, deepBack]] = spansAt(deep, 10, 10) as [[number, number]];
    near(deepBack - deepFront, 16 * rounded(5 / 8));
  });

  it("take the share of the points that the density of the look says", () => {
    const made = columns(rect({ form: "extrude", density: 0.25 }));
    assert.ok(made.tone.every((tone) => tone === 0.25));
  });

  it("keep every cell of a flat shape or an extrusion whatever its cut", () => {
    assert.equal(columns(rect({ form: "flat", cut: 0.5 })).spans.length, 800);
    assert.equal(
      columns(rect({ form: "extrude", cut: 0.5 })).spans.length,
      800,
    );
  });

  it("leave out the rim of a relief of a shape that is nearer the back than its cut", () => {
    const made = columns(rect({ form: "relief", cut: 0.9 }));
    assert.deepEqual(spansAt(made, 0, 10), []);
    assert.equal(spansAt(made, 10, 10).length, 1);
  });

  it("are a ring along the outline of a circle with a stroke and no fill, and include the stroke's width", () => {
    const made = columns(
      circle({ fill: null, stroke: "#000000", strokeWidth: 1 }),
    );
    // The box of the circle and half of its stroke on each side: 9 mm, 18 cells.
    assert.deepEqual(made.grid, {
      x: 5.5,
      y: 5.5,
      columns: 18,
      rows: 18,
      pitch: 0.5,
    });
    assert.deepEqual(spansAt(made, 9, 9), []);
    assert.deepEqual(spansAt(made, 1, 9), [[10, 10]]);
    assert.deepEqual(spansAt(made, 0, 0), []);
  });

  it("fill a circle with a fill alone, and stroke it as a hairline with neither", () => {
    const filled = cover(columns(circle(FILLED)));
    const hairline = cover(
      columns(circle({ fill: null, stroke: null, strokeWidth: 0 })),
    );
    assert.equal(filled[8]?.[8], "#");
    assert.equal(hairline[8]?.[8], ".");
    assert.equal(hairline[8]?.[0], "#");
    const count = (rows: string[]) => rows.join("").split("#").length - 1;
    assert.ok(count(hairline) < count(filled) / 2);
  });

  it("fill a shape that has a gradient in place of its colour", () => {
    const gradient = {
      kind: "linear" as const,
      angle: 0,
      stops: [
        { offset: 0, color: "#000000" },
        { offset: 1, color: "#ffffff" },
      ],
    };
    const made = cover(
      columns(circle({ fill: null, stroke: null, strokeWidth: 0, gradient })),
    );
    assert.equal(made[8]?.[8], "#");
    const none = cover(
      columns(
        circle({ fill: null, stroke: null, strokeWidth: 0, gradient: null }),
      ),
    );
    assert.equal(none[8]?.[8], ".");
  });

  it("are a band as wide as the stroke of an open path", () => {
    const line: Path = {
      id: "line",
      name: "Line",
      kind: "path",
      transform: [1, 0, 0, 1, 0, 0],
      style: { fill: null, stroke: "#000000", strokeWidth: 1 },
      process: null,
      d: "M 4 10 L 16 10",
    };
    const made = columns(line);
    assert.deepEqual(made.grid, {
      x: 3.5,
      y: 9.5,
      columns: 26,
      rows: 2,
      pitch: 0.5,
    });
    assert.deepEqual(cover(made), ["#".repeat(26), "#".repeat(26)]);
    // The same on a block that stands elsewhere on the plate, all of its width kept.
    const moved = columnsOf(
      { ...line, transform: [1, 0, 0, 1, 7, 30] },
      block,
      [7, 30],
      pixels,
    );
    assert.deepEqual(moved, made);
  });

  it("fill the letters of a text by their outline, and make nothing of a text without one", () => {
    const letter = (d?: string): Text => ({
      id: "letter",
      name: "O",
      kind: "text",
      transform: [1, 0, 0, 1, 0, 0],
      style: FILLED,
      process: null,
      text: "O",
      fontFamily: "Test",
      fontSize: 10,
      ...(d === undefined ? {} : { d }),
    });
    // An O: its outline, and its hole wound the other way.
    const made = cover(
      columns(
        letter("M 6 6 L 14 6 L 14 14 L 6 14 Z M 8 8 L 8 12 L 12 12 L 12 8 Z"),
      ),
    );
    assert.equal(made[1]?.[1], "#");
    assert.equal(made[8]?.[8], ".");
    const undrawn = letter();
    assert.equal(columnsOf(undrawn, block, origin, pixels), null);
    assert.equal(pieceOf(undrawn, block, origin, pixels), null);
  });

  it("are cut to the front of the block, and none for a shape beside it", () => {
    const half = columns(rect(undefined, { transform: [1, 0, 0, 1, 15, -5] }));
    assert.deepEqual(half.grid, {
      x: 15,
      y: 0,
      columns: 10,
      rows: 10,
      pitch: 0.5,
    });
    const beside = rect(undefined, { transform: [1, 0, 0, 1, 25, 5] });
    assert.equal(columnsOf(beside, block, origin, pixels), null);
    // On a plate whose corner lies at (25, 0), it lies on the front.
    assert.ok(columnsOf(beside, block, [25, 0], pixels));
  });
});

describe("the columns of a picture", () => {
  it("take the light of a flat picture as the share of its points, and leave out what is clear", () => {
    const made = columns(picture("quarters"));
    assert.deepEqual(made.grid, {
      x: 5,
      y: 5,
      columns: 20,
      rows: 20,
      pitch: 0.5,
    });
    near(toneAt(made, 0, 0), 1);
    near(toneAt(made, 19, 0), 0);
    near(toneAt(made, 0, 19), 128 / 255);
    assert.deepEqual(spansAt(made, 0, 0), [[10, 10]]);
    assert.deepEqual(spansAt(made, 19, 0), [[10, 10]]);
    assert.deepEqual(spansAt(made, 19, 19), []);
  });

  it("take the dark where the look inverts it, and the full tone where it is even", () => {
    const inverted = columns(
      picture("quarters", { crystal: { form: "flat", invert: true } }),
    );
    near(toneAt(inverted, 0, 0), 0);
    near(toneAt(inverted, 19, 0), 1);
    near(toneAt(inverted, 0, 19), 1 - 128 / 255);
    const even = columns(
      picture("quarters", {
        crystal: { form: "flat", even: true, invert: true },
      }),
    );
    assert.equal(toneAt(even, 0, 0), 1);
    assert.equal(toneAt(even, 19, 0), 1);
    assert.equal(toneAt(even, 19, 19), 0);
  });

  it("leave out the corners of the box of a turned picture, which lie off it", () => {
    const turn = Math.SQRT1_2;
    const made = columns(
      picture("white", {
        width: 8,
        height: 8,
        transform: [turn, turn, -turn, turn, 10, 4.5],
      }),
    );
    const rows = cover(made);
    assert.equal(rows[0]?.[0], ".");
    assert.equal(rows[rows.length - 1]?.[0], ".");
    assert.equal(
      rows[Math.floor(rows.length / 2)]?.[Math.floor(rows.length / 2)],
      "#",
    );
  });

  it("make none of a picture whose pixels can't be read, or that is clear throughout", () => {
    assert.equal(columnsOf(picture("missing"), block, origin, pixels), null);
    assert.equal(pieceOf(picture("missing"), block, origin, pixels), null);
    assert.equal(pieceOf(picture("clear"), block, origin, pixels), null);
  });

  it("set a relief by the grey of a picture: white nearest the front, black farthest", () => {
    const made = columns(picture("quarters", { crystal: { form: "relief" } }));
    assert.deepEqual(spansAt(made, 0, 0), [[6, 6]]);
    assert.deepEqual(spansAt(made, 19, 0), [[14, 14]]);
    near(spansAt(made, 0, 19)[0]?.[0] as number, 6 + (1 - 128 / 255) * 8);
  });

  it("leave out what a relief of a picture sets behind its cut", () => {
    const made = columns(
      picture("quarters", { crystal: { form: "relief", cut: 0.6 } }),
    );
    assert.equal(spansAt(made, 0, 0).length, 1);
    assert.deepEqual(spansAt(made, 19, 0), []);
    assert.deepEqual(spansAt(made, 0, 19), []);
  });

  it("make a solid of a picture as thick as it is near, its background left out and its rim round", () => {
    // 4 mm deep, its rim rounds over the 2 mm next to its outline.
    const made = columns(
      picture("quarters", { crystal: { form: "solid", depth: 4 } }),
    );
    // White, 3 mm inside the outline: the full depth.
    assert.deepEqual(spansAt(made, 5, 5), [[8, 12]]);
    // Grey: a quarter of the depth, and three quarters by its nearness.
    const [[greyFront, greyBack]] = spansAt(made, 5, 14) as [[number, number]];
    near(greyBack - greyFront, 4 * (0.25 + 0.75 * (128 / 255)));
    // Black is the background of a solid, left out.
    assert.deepEqual(spansAt(made, 14, 5), []);
    // At the rim, round.
    const [[rimFront, rimBack]] = spansAt(made, 0, 5) as [[number, number]];
    near(rimBack - rimFront, 4 * rounded(0.5 / 2));
    // A cut of 0 keeps the black, a quarter of the depth thick.
    const kept = columns(
      picture("quarters", { crystal: { form: "solid", depth: 4, cut: 0 } }),
    );
    const [[blackFront, blackBack]] = spansAt(kept, 14, 5) as [
      [number, number],
    ];
    near(blackBack - blackFront, 1);
  });

  it("place a depth map by its own grey, and take its tone from the picture it was made from", () => {
    const photo = picture("topLight", { id: "photo" });
    const map = picture("engraving", {
      id: "map",
      original: "leftNear",
      depth: { from: "photo", method: "local" },
      crystal: { form: "relief" },
    });
    const made = columns(map, photo);
    // Left near, right far, by the depth map.
    assert.deepEqual(spansAt(made, 0, 0), [[6, 6]]);
    assert.deepEqual(spansAt(made, 19, 0), [[14, 14]]);
    // Light at the top, dark at the bottom, by the photo.
    near(toneAt(made, 0, 0), 1);
    near(toneAt(made, 0, 19), 0);
    const inverted = columns(
      { ...map, crystal: { form: "relief", invert: true } },
      photo,
    );
    near(toneAt(inverted, 0, 0), 0);
    near(toneAt(inverted, 0, 19), 1);
  });

  it("give a depth map the full tone where the picture it was made from is gone or can't be read", () => {
    const map = picture("leftNear", {
      id: "map",
      depth: { from: "photo", method: "local" },
      crystal: { form: "relief" },
    });
    for (const made of [
      columns(map),
      columns(map, picture("missing", { id: "photo" })),
    ]) {
      assert.ok(made.tone.every((tone) => tone === 1));
      assert.deepEqual(spansAt(made, 0, 0), [[6, 6]]);
    }
  });

  it("turn a depth map round where near is black in it", () => {
    const map = picture("leftNear", {
      depth: { from: "photo", method: "local", invert: true },
      crystal: { form: "relief" },
    });
    const made = columns(map);
    assert.deepEqual(spansAt(made, 0, 0), [[14, 14]]);
    assert.deepEqual(spansAt(made, 19, 0), [[6, 6]]);
  });
});

/** A cube of 10 mm round its middle as a PLY in text, and its corners alone as a cloud. */
const CUBE = [
  [-5, -5, -5],
  [5, -5, -5],
  [5, 5, -5],
  [-5, 5, -5],
  [-5, -5, 5],
  [5, -5, 5],
  [5, 5, 5],
  [-5, 5, 5],
];
const FACES = [
  [0, 3, 2, 1],
  [4, 5, 6, 7],
  [0, 1, 5, 4],
  [1, 2, 6, 5],
  [2, 3, 7, 6],
  [3, 0, 4, 7],
];

function plyUrl(
  vertices: readonly number[][],
  faces: readonly number[][],
): string {
  const text = [
    "ply",
    "format ascii 1.0",
    `element vertex ${vertices.length}`,
    "property float x",
    "property float y",
    "property float z",
    ...(faces.length > 0
      ? [
          `element face ${faces.length}`,
          "property list uchar int vertex_indices",
        ]
      : []),
    "end_header",
    ...vertices.map((vertex) => vertex.join(" ")),
    ...faces.map((face) => `${face.length} ${face.join(" ")}`),
    "",
  ].join("\n");
  return CLOUD_URL + Buffer.from(text).toString("base64");
}

describe("the columns of a model of 3D", () => {
  it("cross a solid that the chat described where a ray through each cell enters and leaves it", () => {
    const ball = picture("front", {
      model: { solid: { shape: "sphere", r: 5 } },
    });
    const made = columns(ball);
    // A ball of 10 mm across, as deep as it is wide in its frame, round the middle of the block.
    const [[front, back]] = spansAt(made, 10, 10) as [[number, number]];
    near(front, 10 - Math.sqrt(25 - 0.125), 0.01);
    near(back, 10 + Math.sqrt(25 - 0.125), 0.01);
    assert.deepEqual(spansAt(made, 0, 0), []);
    assert.ok(made.tone.every((tone) => tone === 1));
    const faint = columns({
      ...ball,
      crystal: { form: "solid", density: 0.5 },
    });
    assert.ok(faint.tone.every((tone) => tone === 0.5));
  });

  it("cross a mesh where a ray through each cell meets its triangles", () => {
    const cube = picture("front", { model: { src: plyUrl(CUBE, FACES) } });
    const made = columns(cube);
    assert.deepEqual(spansAt(made, 0, 0), [[5, 15]]);
    assert.deepEqual(spansAt(made, 19, 19), [[5, 15]]);
    const piece = pieceOf(cube, block, origin, pixels);
    assert.ok(piece);
    assert.equal(piece.cloud, undefined);
    // A model shows its own surface: no dither of a picture's front.
    assert.equal(piece.dither, false);
  });

  it("take the points of a cloud as they are, in mm of the block", () => {
    const corners = [
      [-1, -1, -1],
      [1, 1, 1],
      [0, 0, 0],
    ];
    const cloud = picture("front", {
      model: { src: plyUrl(corners, []) },
      crystal: { form: "solid", density: 0.5 },
    });
    const piece = pieceOf(cloud, block, origin, pixels);
    assert.ok(piece);
    assert.deepEqual(
      Array.from(piece.cloud ?? []),
      [5, 15, 15, 15, 5, 5, 10, 10, 10],
    );
    assert.equal(piece.density, 0.5);
    assert.equal(piece.columns.spans.length, 0);
    assert.deepEqual(
      {
        fill: piece.fill,
        dither: piece.dither,
        layers: piece.layers,
        gap: piece.gap,
      },
      { fill: "shell", dither: false, layers: 1, gap: LAYER_GAP },
    );
    assert.equal(
      pieceOf({ ...cloud, crystal: undefined }, block, origin, pixels)?.density,
      1,
    );
    // The columns of a cloud cross nothing.
    assert.equal(columns(cloud).spans.length, 0);
  });

  it("make nothing of a model that lies beside the block", () => {
    const beside = picture("front", {
      transform: [1, 0, 0, 1, 30, 5],
      model: { src: plyUrl(CUBE, []) },
    });
    assert.equal(pieceOf(beside, block, origin, pixels), null);
  });
});

describe("the piece of an object", () => {
  it("has the id and the name of the object, a shell, and one layer unless it is flat", () => {
    const flat = pieceOf(
      rect({ form: "flat", layers: 3, gap: 0.5 }),
      block,
      origin,
      pixels,
    );
    assert.ok(flat);
    assert.deepEqual(
      {
        id: flat.id,
        name: flat.name,
        fill: flat.fill,
        dither: flat.dither,
        layers: flat.layers,
        gap: flat.gap,
      },
      {
        id: "square",
        name: "Square",
        fill: "shell",
        dither: false,
        layers: 3,
        gap: 0.5,
      },
    );
    const solid = pieceOf(
      rect({ form: "solid", fill: "volume", layers: 3 }),
      block,
      origin,
      pixels,
    );
    assert.ok(solid);
    assert.deepEqual(
      { fill: solid.fill, layers: solid.layers, gap: solid.gap },
      { fill: "volume", layers: 1, gap: LAYER_GAP },
    );
    assert.equal(pieceOf(rect(), block, origin, pixels)?.layers, 1);
  });

  it("dithers the front of a picture by its tone, unless the picture is even", () => {
    assert.equal(pieceOf(picture("grey"), block, origin, pixels)?.dither, true);
    assert.equal(
      pieceOf(
        picture("grey", { crystal: { form: "flat", even: true } }),
        block,
        origin,
        pixels,
      )?.dither,
      false,
    );
  });

  it("takes the tone of a depth map from the picture that it was made from", () => {
    const photo = picture("topLight", { id: "photo" });
    const map = picture("leftNear", {
      depth: { from: "photo", method: "local" },
    });
    const piece = pieceOf(map, block, origin, pixels, photo);
    assert.ok(piece);
    assert.equal(toneAt(piece.columns, 0, 19), 0);
  });
});
