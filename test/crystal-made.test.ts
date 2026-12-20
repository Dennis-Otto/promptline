import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { PixelsOf } from "../src/shared/crystal/columns.ts";
import {
  blockOf,
  crystalMade,
  crystalObjects,
  crystalPieces,
  crystalSources,
} from "../src/shared/crystal/made.ts";
import { plyOf } from "../src/shared/crystal/ply.ts";
import { MOST_POINTS } from "../src/shared/crystal/points.ts";
import {
  CRYSTAL_DEFAULTS,
  crystalArtboard,
} from "../src/shared/document/crystal.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  type Picture,
  type Process,
  type Rect,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { decodePng, encodePng, type Pixels } from "../src/shared/png.ts";

/** A block of 20 mm each way, its points 0.5 mm apart, so that the tests stay quick. */
const crystal = { depth: 20, margin: 2, pitch: 0.5, layer: 0.5 };

/** A layer of a drawing, the engraving of its pictures unless it says another process. */
interface LayerOf {
  readonly id: string;
  readonly process?: Process;
  readonly visible?: boolean;
  readonly objects: readonly DrawObject[];
}

/** A drawing on the front of the block, its layers from the bottom up over the empty first one. */
function drawing(
  layers: readonly LayerOf[],
  more: readonly Operation[] = [],
): Document {
  const start = createDocument(crystalArtboard(20, 20, crystal));
  return applyAll(start, [
    ...more,
    ...layers.map(
      (layer, index): Operation => ({
        type: "add-layer",
        index: index + 1,
        layer: {
          id: layer.id,
          name: layer.id,
          visible: layer.visible ?? true,
          locked: false,
          process: layer.process ?? "engrave-raster",
          objects: [],
        },
      }),
    ),
    ...layers.flatMap((layer) =>
      layer.objects.map(
        (object, index): Operation => ({
          type: "add-object",
          layer: layer.id,
          index,
          object,
        }),
      ),
    ),
  ]).document;
}

/** A square filled, of a side, from its top left corner. */
function square(
  id: string,
  x: number,
  y: number,
  side = 10,
  more: Partial<Rect> = {},
): Rect {
  return {
    id,
    name: id,
    kind: "rect",
    transform: [1, 0, 0, 1, x, y],
    style: { fill: "#000000", stroke: null, strokeWidth: 0 },
    process: null,
    width: side,
    height: side,
    cornerRadius: 0,
    ...more,
  };
}

/** A PNG of one colour as a data URL, as the canvas keeps a picture. */
function png(grey: number, alpha = 255): string {
  const pixels: Pixels = {
    width: 4,
    height: 4,
    rgba: new Uint8Array(4 * 4 * 4).map((_, at) =>
      at % 4 === 3 ? alpha : grey,
    ),
  };
  return `data:image/png;base64,${Buffer.from(encodePng(pixels)).toString("base64")}`;
}

const LIGHT = png(230);
const DARK = png(60);
const HALF = png(128);

/** A picture of 16 × 16 mm in the middle of the front. */
function picture(
  id: string,
  src: string,
  more: Partial<Picture> = {},
): Picture {
  return {
    id,
    name: id,
    kind: "image",
    transform: [1, 0, 0, 1, 2, 2],
    style: { fill: null, stroke: null, strokeWidth: 0 },
    process: null,
    width: 16,
    height: 16,
    src,
    ...more,
  };
}

/** The pixels of a data URL of PNG, as the thread of the work reads them; null for another. */
const pixels: PixelsOf = (src) =>
  src.startsWith("data:image/png;base64,")
    ? decodePng(Buffer.from(src.slice(src.indexOf(",") + 1), "base64"))
    : null;

describe("the block of a drawing's crystal", () => {
  it("has the artboard as its front and the crystal of the artboard", () => {
    assert.deepEqual(blockOf(drawing([])), {
      width: 20,
      height: 20,
      ...crystal,
    });
  });

  it("is a cube of the smaller side of an artboard that keeps no crystal", () => {
    assert.deepEqual(blockOf(createDocument({ width: 30, height: 40 })), {
      width: 30,
      height: 40,
      depth: 30,
      ...CRYSTAL_DEFAULTS,
    });
  });
});

describe("the objects of a crystal", () => {
  it("are those of the plate from the top layer down, without helpers, hidden layers or what makes nothing", () => {
    const document = drawing([
      {
        id: "below",
        objects: [
          square("bottom", 2, 2),
          square("helper", 2, 2, 10, { helper: true }),
          square("off", 2, 2, 10, { process: "none" }),
        ],
      },
      { id: "hidden", visible: false, objects: [square("unseen", 2, 2)] },
      { id: "none", process: "none", objects: [square("nothing", 2, 2)] },
      {
        id: "above",
        process: "none",
        objects: [
          square("own", 2, 2, 10, { process: "engrave-vector" }),
          square("top", 4, 4),
        ],
      },
    ]);
    assert.deepEqual(
      crystalObjects(document, 0).map((object) => object.id),
      ["own", "bottom"],
    );
  });

  it("are only those that lie on the plate", () => {
    const document = drawing(
      [
        {
          id: "shapes",
          objects: [square("first", 2, 2), square("second", 45, 5)],
        },
      ],
      [{ type: "set-plates", plates: 2 }],
    );
    assert.deepEqual(
      crystalObjects(document, 0).map((object) => object.id),
      ["first"],
    );
    assert.deepEqual(
      crystalObjects(document, 1).map((object) => object.id),
      ["second"],
    );
  });
});

describe("the pictures that a crystal reads", () => {
  it("are those of its pictures, each once, a depth map's own and that of the picture it was made from", () => {
    const document = drawing([
      {
        id: "pictures",
        objects: [
          picture("photo", LIGHT),
          picture("again", LIGHT),
          picture("map", HALF, {
            original: DARK,
            depth: { from: "photo", method: "local" },
          }),
          picture("bare", HALF, { depth: { from: "gone", method: "local" } }),
          picture("ball", LIGHT, {
            model: { solid: { shape: "sphere", r: 5 } },
          }),
          square("shape", 2, 2),
        ],
      },
    ]);
    // From the top down: the bare depth map, then the other with the photo it was made from.
    assert.deepEqual(crystalSources(document, 0), [HALF, DARK, LIGHT]);
  });

  it("leave out the picture of a depth map that was made from another kind of object", () => {
    const document = drawing([
      {
        id: "pictures",
        objects: [
          square("shape", 2, 2),
          picture("map", HALF, { depth: { from: "shape", method: "local" } }),
        ],
      },
    ]);
    assert.deepEqual(crystalSources(document, 0), [HALF]);
  });
});

describe("the pieces of a crystal", () => {
  it("are the objects that make points, the top first, each by its id and name", () => {
    const document = drawing([
      {
        id: "shapes",
        objects: [
          square("bottom", 2, 2),
          {
            id: "undrawn",
            name: "Undrawn",
            kind: "text",
            transform: [1, 0, 0, 1, 5, 5],
            style: { fill: "#000000", stroke: null, strokeWidth: 0 },
            process: null,
            text: "A",
            fontFamily: "Test",
            fontSize: 5,
          },
          square("top", 6, 6),
        ],
      },
    ]);
    assert.deepEqual(
      crystalPieces(document, 0, pixels).map((piece) => piece.id),
      ["top", "bottom"],
    );
  });

  it("lie in mm of their own plate", () => {
    const document = drawing(
      [{ id: "shapes", objects: [square("second", 45, 5)] }],
      [{ type: "set-plates", plates: 2 }],
    );
    const [piece] = crystalPieces(document, 1, pixels);
    assert.equal(piece?.columns.grid.x, 5);
    assert.equal(piece?.columns.grid.y, 5);
  });

  it("take the tone of a depth map from the picture that it was made from", () => {
    // The photo hidden under its depth map, as the depth map covers it.
    const document = drawing([
      { id: "photos", visible: false, objects: [picture("photo", DARK)] },
      {
        id: "pictures",
        objects: [
          picture("map", HALF, {
            depth: { from: "photo", method: "local" },
            crystal: { form: "relief" },
          }),
          picture("lost", HALF, {
            depth: { from: "gone", method: "local" },
            crystal: { form: "relief" },
          }),
        ],
      },
    ]);
    const pieces = crystalPieces(document, 0, pixels);
    assert.deepEqual(
      pieces.map((piece) => piece.id),
      ["lost", "map"],
    );
    // The hidden photo makes no points, and still gives the depth map its dark.
    const [lost, map] = pieces;
    assert.ok(lost?.columns.tone.every((tone) => tone === 1));
    assert.ok(
      map?.columns.tone.every((tone) => Math.abs(tone - 60 / 255) < 1e-6),
    );
  });
});

describe("the crystal of a plate, made", () => {
  it("is a plane of points for a flat square, inside the margin of the block", () => {
    const { block, made } = crystalMade(
      drawing([{ id: "shapes", objects: [square("square", 5, 5)] }]),
      0,
      pixels,
    );
    assert.deepEqual(block, { width: 20, height: 20, ...crystal });
    assert.equal(made.count, 400);
    assert.equal(made.full, false);
    assert.deepEqual(made.pieces, [
      { id: "square", name: "square", count: 400, outside: 0 },
    ]);
    for (let at = 0; at < made.count; at += 1) {
      assert.ok(Math.abs((made.points[at * 3 + 2] as number) - 10) <= 0.125);
    }
  });

  it("gives the top of two objects that overlap the cells that both would take", () => {
    const { made } = crystalMade(
      drawing([
        { id: "below", objects: [square("below", 5, 5)] },
        { id: "above", objects: [square("above", 5, 5, 5)] },
      ]),
      0,
      pixels,
    );
    assert.deepEqual(
      made.pieces.map((piece) => [piece.id, piece.count]),
      [
        ["above", 100],
        ["below", 300],
      ],
    );
  });

  it("makes fewer points of a darker picture, and more of it inverted", () => {
    const count = (src: string, invert = false) =>
      crystalMade(
        drawing([
          {
            id: "pictures",
            objects: [
              picture("picture", src, { crystal: { form: "flat", invert } }),
            ],
          },
        ]),
        0,
        pixels,
      ).made.count;
    const light = count(LIGHT);
    const dark = count(DARK);
    assert.ok(dark < light / 2, `${dark} of ${light}`);
    assert.ok(count(DARK, true) > count(LIGHT, true) * 2);
    // All of the light picture would be 32 × 32 points: 230 of 255 of them.
    assert.ok(Math.abs(light - 1024 * (230 / 255)) < 30, `${light}`);
  });

  it("makes nothing of helpers, hidden layers or a picture that can't be read", () => {
    const { made } = crystalMade(
      drawing([
        {
          id: "shapes",
          objects: [square("helper", 5, 5, 10, { helper: true })],
        },
        { id: "hidden", visible: false, objects: [square("hidden", 5, 5)] },
        { id: "pictures", objects: [picture("clear", png(255, 0))] },
      ]),
      0,
      () => null,
    );
    assert.equal(made.count, 0);
    assert.deepEqual(made.pieces, []);
  });

  it("goes into a PLY that counts its points, the deepest first, turned front face up", () => {
    const { block, made } = crystalMade(
      drawing([
        {
          id: "shapes",
          objects: [
            square("near", 2, 2, 4, { crystal: { form: "flat", z: 5 } }),
            square("deep", 12, 12, 4, { crystal: { form: "flat", z: 15 } }),
          ],
        },
      ]),
      0,
      pixels,
    );
    const text = new TextDecoder().decode(
      plyOf(made.points, made.count, block),
    );
    const [header, body] = text.split("end_header\n") as [string, string];
    assert.match(header, /^element vertex 128$/m);
    const lines = body.trim().split("\n");
    assert.equal(lines.length, 128);
    // The first point is of the deep square, at the bottom right of the front: in the
    // PLY low, as y runs up the front, and near the back face, from which z runs.
    const [x, y, z] = (lines[0] as string).split(" ").map(Number) as [
      number,
      number,
      number,
    ];
    assert.ok(x > 12 && x < 16 && y > 4 && y < 8, `${x}, ${y}`);
    assert.ok(Math.abs(z - 5) <= 0.125, `${z}`);
    const [, , last] = (lines[127] as string).split(" ").map(Number) as [
      number,
      number,
      number,
    ];
    assert.ok(Math.abs(last - 15) <= 0.125, `${last}`);
  });

  it("stops at the most points that it is given, and says that it is full", () => {
    const document = drawing([
      { id: "shapes", objects: [square("square", 5, 5)] },
    ]);
    const { made } = crystalMade(document, 0, pixels, 50);
    assert.equal(made.count, 50);
    assert.equal(made.full, true);
    assert.equal(
      crystalMade(document, 0, pixels, MOST_POINTS).made.full,
      false,
    );
  });
});
