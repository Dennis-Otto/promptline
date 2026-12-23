import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DEFAULT_STYLE, type Document } from "../src/shared/document/model.ts";
import {
  colorTracedEdit,
  quantized,
  traceColors,
} from "../src/shared/document/trace.ts";

/** Pixels in RGBA from rows of characters: r red, b blue, g dark green, w white, . clear. */
function pixels(rows: readonly string[]): {
  rgba: Uint8Array;
  width: number;
  height: number;
} {
  const colors: Record<string, [number, number, number, number]> = {
    r: [220, 20, 30, 255],
    b: [10, 40, 200, 255],
    g: [0, 90, 30, 255],
    w: [255, 255, 255, 255],
    ".": [0, 0, 0, 0],
  };
  const width = (rows[0] as string).length;
  const rgba = new Uint8Array(width * rows.length * 4);
  rows.forEach((row, y) => {
    [...row].forEach((char, x) => {
      rgba.set(colors[char] as number[], (y * width + x) * 4);
    });
  });
  return { rgba, width, height: rows.length };
}

const FLAG = pixels(["rrrrwwwwbb", "rrrrwwwwbb", "rrrrwwwwbb", "rrrrwg..bb"]);

describe("tracing a picture in colours", () => {
  it("finds the colours of a picture by the median cut, the same each time", () => {
    const { palette, labels } = quantized(
      FLAG.rgba,
      FLAG.width,
      FLAG.height,
      4,
    );
    assert.deepEqual(
      [...palette].sort(),
      [
        [0, 90, 30],
        [10, 40, 200],
        [220, 20, 30],
        [255, 255, 255],
      ].sort(),
    );
    assert.deepEqual(quantized(FLAG.rgba, FLAG.width, FLAG.height, 4), {
      palette,
      labels,
    });
    // A clear pixel takes no colour; each pixel the colour of its own.
    assert.equal(labels[36], -1);
    assert.deepEqual(palette[labels[0] as number], [220, 20, 30]);
    assert.deepEqual(palette[labels[9] as number], [10, 40, 200]);
  });

  it("takes no more colours than the picture has, and fewer where asked", () => {
    assert.equal(
      quantized(FLAG.rgba, FLAG.width, FLAG.height, 16).palette.length,
      4,
    );
    const two = quantized(FLAG.rgba, FLAG.width, FLAG.height, 2);
    assert.equal(two.palette.length, 2);
    const clear = pixels(["..", ".."]);
    assert.deepEqual(quantized(clear.rgba, 2, 2, 3), {
      palette: [],
      labels: new Int16Array([-1, -1, -1, -1]),
    });
  });

  it("splits the colours of the most pixels first where it takes fewer than the picture has", () => {
    // Four dark reds of 3 pixels each and two light ones of 5: the dark ones, 12
    // together, are split first, in two pairs of 6, then the light ones, 10 together.
    const reds = [
      [0, 3],
      [16, 3],
      [40, 3],
      [56, 3],
      [200, 5],
      [240, 5],
    ] as const;
    const rgba = new Uint8Array(
      reds.flatMap(([red, many]) =>
        Array.from({ length: many }, () => [red, 0, 0, 255]).flat(),
      ),
    );
    const taken = (count: number) =>
      quantized(rgba, 22, 1, count)
        .palette.map(([red]) => red)
        .sort((a, b) => a - b);
    assert.deepEqual(taken(3), [8, 48, 220]);
    assert.deepEqual(taken(4), [8, 48, 200, 240]);
  });

  it("traces each colour but the paper, the one of the most pixels first, specks left out", () => {
    const drawings = traceColors(FLAG.rgba, FLAG.width, FLAG.height, 10, 4);
    assert.deepEqual(
      drawings.map((each) => each.color),
      ["#dc141e", "#0a28c8"],
    );
    assert.equal(drawings[0]?.d, "M0 0 L4 0 L4 4 L0 4 Z");
    assert.equal(drawings[1]?.d, "M8 0 L10 0 L10 4 L8 4 Z");
    const white = pixels(["ww", "ww"]);
    assert.deepEqual(traceColors(white.rgba, 2, 2, 2, 2), []);
  });

  it("puts the drawings above the picture as one step, each in its colour", () => {
    const document: Document = {
      version: 1,
      artboard: { width: 100, height: 100 },
      layers: [
        {
          id: "l",
          name: "Layer",
          visible: true,
          locked: false,
          process: null,
          objects: ["photo", "path-1"],
        },
      ],
      objects: {
        photo: {
          id: "photo",
          kind: "image",
          name: "Flag",
          transform: [1, 0, 0, 1, 0, 0],
          style: DEFAULT_STYLE,
          process: null,
          group: "g1",
          width: 10,
          height: 4,
          src: "data:,",
        },
        "path-1": {
          id: "path-1",
          kind: "path",
          name: "Other",
          transform: [1, 0, 0, 1, 0, 0],
          style: DEFAULT_STYLE,
          process: null,
          d: "M0 0 L1 1",
        },
      },
    } as unknown as Document;
    const made = colorTracedEdit(
      document,
      "photo",
      [
        { color: "#dc141e", d: "M0 0 L4 0 L4 4 Z" },
        { color: "#0a28c8", d: "M8 0 L10 0 L10 4 Z" },
      ],
      "Flag traced",
    );
    assert.ok(made);
    assert.equal(made.label, "Trace Flag in colours");
    assert.deepEqual(made.ids, ["path-2", "path-3"]);
    assert.deepEqual(
      made.operations.map((operation) =>
        operation.type === "add-object"
          ? [
              operation.index,
              operation.object.name,
              operation.object.style.fill,
              operation.object.group,
            ]
          : null,
      ),
      [
        [1, "Flag traced #dc141e", "#dc141e", "g1"],
        [2, "Flag traced #0a28c8", "#0a28c8", "g1"],
      ],
    );
    assert.equal(colorTracedEdit(document, "photo", [], "x"), null);
    assert.equal(colorTracedEdit(document, "path-1", [], "x"), null);
    assert.equal(
      colorTracedEdit(document, "gone", [{ color: "#000000", d: "M0 0" }], "x"),
      null,
    );
    const ungrouped = {
      ...document,
      objects: {
        ...document.objects,
        photo: { ...document.objects.photo, group: undefined },
      },
    } as unknown as Document;
    const plain = colorTracedEdit(
      ungrouped,
      "photo",
      [{ color: "#000000", d: "M0 0 L1 0 L1 1 Z" }],
      "x",
    );
    assert.ok(plain?.operations[0]?.type === "add-object");
    assert.equal("group" in plain.operations[0].object, false);
    // Each id new beside those of the document and those before it, in a gap first;
    // the document's own record as it was.
    const gapped = {
      ...document,
      objects: {
        ...document.objects,
        "path-3": { ...document.objects["path-1"], id: "path-3" },
      },
    } as unknown as Document;
    const three = colorTracedEdit(
      gapped,
      "photo",
      ["#000000", "#ff0000", "#00ff00"].map((color) => ({
        color,
        d: "M0 0 L1 0 L1 1 Z",
      })),
      "x",
    );
    assert.deepEqual(three?.ids, ["path-2", "path-4", "path-5"]);
    assert.deepEqual(Object.keys(gapped.objects), [
      "photo",
      "path-1",
      "path-3",
    ]);
  });
});
