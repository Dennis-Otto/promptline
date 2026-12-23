import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  paperOf,
  quantized,
  type Rgb,
  withoutSoftEdges,
} from "../src/shared/document/color-areas.ts";
import { DEFAULT_STYLE, type Document } from "../src/shared/document/model.ts";
import {
  colorTracedEdit,
  traceColors,
} from "../src/shared/document/trace-colors.ts";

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
  it("finds the colours of a picture, the same each time", () => {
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

  it("splits the colours that scatter most first where it takes fewer than the picture has", () => {
    // Four dark reds of 3 pixels each and two light ones of 5: the dark ones lie further
    // from their mean and are split first, in two pairs, then the light ones, which take
    // the first of the two until then, as neither has more pixels.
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
    assert.deepEqual(taken(3), [8, 48, 200]);
    assert.deepEqual(taken(4), [8, 48, 200, 240]);
  });

  it("traces each colour but the paper, the one of the most pixels first, specks left out", () => {
    const trace = ({ rgba, width, height }: typeof FLAG, speck = 0) =>
      traceColors(
        rgba,
        { width, height, widthMm: width, heightMm: height },
        [1, 0, 0, 1, 0, 0],
        { count: 6, speck },
      );
    const drawings = trace(FLAG);
    assert.deepEqual(
      drawings.map((each) => each.color),
      ["#dc141e", "#0a28c8"],
    );
    assert.equal(drawings[0]?.d, "M0 0 L4 0 L4 4 L0 4 Z");
    assert.equal(drawings[1]?.d, "M8 0 L10 0 L10 4 L8 4 Z");
    // The blue of 8 mm² is a speck where asked.
    assert.deepEqual(
      trace(FLAG, 10).map((each) => each.color),
      ["#dc141e"],
    );
    assert.deepEqual(trace(pixels(["ww", "ww"])), []);
  });

  /** A logo of a red disc, a blue and a black bar on paper, its edges soft, with grain and a shade. */
  function logo(grain: number, shade: number, paper: Rgb = [255, 255, 255]) {
    const [width, height] = [120, 80];
    const rgba = new Uint8Array(width * height * 4);
    let seed = 11;
    const colorAt = (x: number, y: number): Rgb =>
      Math.hypot(x - 35, y - 40) < 25
        ? [211, 47, 47]
        : x > 70 && x < 110 && y > 15 && y < 35
          ? [21, 101, 192]
          : x > 70 && x < 110 && y > 45 && y < 65
            ? [0, 0, 0]
            : paper;
    for (let at = 0; at < width * height; at += 1) {
      const [x, y] = [at % width, Math.floor(at / width)];
      // The mean of nine places over two pixels, as a soft edge has it.
      const sum: Rgb = [0, 0, 0];
      for (let part = 0; part < 9; part += 1) {
        const color = colorAt(
          x + 0.5 + ((part % 3) - 1) * 0.7,
          y + 0.5 + (Math.floor(part / 3) - 1) * 0.7,
        );
        color.forEach((value, channel) => {
          sum[channel] = (sum[channel] as number) + value / 9;
        });
      }
      seed = (seed * 16_807) % 2_147_483_647;
      const off =
        (seed / 2_147_483_647 - 0.5) * 2 * grain - (shade * (x + y)) / 200;
      rgba.set([...sum.map((value) => clamped(value + off)), 255], at * 4);
    }
    return { rgba, width, height };
  }
  const clamped = (value: number) => Math.max(0, Math.min(255, value));

  it("traces each colour of a logo once, without rings of its soft edges, grain or paper", () => {
    for (const [name, drawn] of [
      ["clean", logo(0, 0)],
      ["grained", logo(10, 0)],
      ["photographed", logo(6, 45, [240, 238, 232])],
    ] as const) {
      const made = traceColors(
        drawn.rgba,
        { ...drawn, widthMm: 120, heightMm: 80 },
        [1, 0, 0, 1, 0, 0],
        { count: 6 },
      );
      assert.equal(
        made.length,
        3,
        `${name}: ${made.map((each) => each.color)}`,
      );
      assert.deepEqual(
        made.map((each) => each.d.split("M").length - 1),
        [1, 1, 1],
        name,
      );
      // Red first, as its disc has the most pixels, then the two bars.
      const [red, green, blue] = [1, 3, 5].map((at) =>
        Number.parseInt(String(made[0]?.color).slice(at, at + 2), 16),
      ) as [number, number, number];
      assert.ok(red > 160 && green < 60 && blue < 60, made[0]?.color);
    }
    assert.equal(
      traceColors(
        logo(0, 0).rgba,
        { width: 120, height: 80, widthMm: 120, heightMm: 80 },
        [1, 0, 0, 1, 0, 0],
        { count: 6 },
      )[0]?.color,
      "#d32f2f",
    );
  });

  it("gives a soft edge to the nearer of its two colours, and keeps a thin line of a colour of its own", () => {
    // White, a pink of the edge, red; and a thin blue line in the white.
    const row = "wwwwwwwbwwwwwpprrrrrrrr";
    const colors: Record<string, Rgb> = {
      w: [255, 255, 255],
      p: [240, 160, 160],
      r: [220, 20, 30],
      b: [10, 40, 200],
    };
    const [width, height] = [row.length, 9];
    const rgba = new Uint8Array(width * height * 4);
    for (let at = 0; at < width * height; at += 1) {
      rgba.set([...(colors[row[at % width] as string] as Rgb), 255], at * 4);
    }
    const areas = quantized(rgba, width, height, 4);
    const own = withoutSoftEdges(areas, rgba, width, height);
    const shown = [...own.subarray(0, width)]
      .map((label) => {
        const color = areas.palette[label] as Rgb;
        return color[2] > 230
          ? "w"
          : color[2] > 180
            ? "b"
            : color[1] > 90
              ? "p"
              : "r";
      })
      .join("");
    assert.equal(shown, "wwwwwwwbwwwwwwwrrrrrrrr");
    // An area of the same pink stays.
    const wide = Int16Array.from(areas.labels, (_, at) =>
      at % width > 10 ? (areas.labels[13] as number) : 0,
    );
    assert.deepEqual(
      withoutSoftEdges({ ...areas, labels: wide }, rgba, width, height),
      wide,
    );
  });

  it("takes a colour that only edges have for its neighbour, not a line of a colour of its own", () => {
    // Red on white with a darker rim of two pixels, as a JPEG leaves it, a green line, and
    // one of the dark red apart from the red.
    const row = "wwwwgwwwwwwwddrrrrrrrrddwwwwwwwwdwwww";
    const colors: Record<string, Rgb> = {
      w: [255, 255, 255],
      d: [180, 40, 45],
      r: [212, 47, 47],
      g: [20, 160, 60],
    };
    const [width, height] = [row.length, 8];
    const rgba = new Uint8Array(width * height * 4);
    for (let at = 0; at < width * height; at += 1) {
      rgba.set([...(colors[row[at % width] as string] as Rgb), 255], at * 4);
    }
    // The last pixel is clear, which stays clear.
    rgba[rgba.length - 1] = 0;
    const areas = quantized(rgba, width, height, 6);
    assert.equal(areas.palette.length, 4);
    const own = withoutSoftEdges(areas, rgba, width, height);
    const shown = [...own.subarray(0, width)]
      .map((label) => {
        const [red, green] = areas.palette[label] as Rgb;
        return red > 230 ? "w" : green > 100 ? "g" : red > 200 ? "r" : "d";
      })
      .join("");
    assert.equal(shown, "wwwwgwwwwwwwrrrrrrrrrrrrwwwwwwwwdwwww");
    assert.equal(own.at(-1), -1);
  });

  it("takes for paper what is nearly white, and what is light and along the edge", () => {
    const palette: Rgb[] = [
      [250, 250, 250],
      [205, 204, 198],
      [200, 200, 200],
      [255, 200, 150],
      [90, 90, 90],
    ];
    // A frame of the second and the fourth and the last, the third in the middle.
    const labels = new Int16Array(100).fill(2);
    for (let at = 0; at < 10; at += 1) {
      labels[at] = 1;
      labels[90 + at] = 3;
      labels[at * 10] = 4;
      labels[at * 10 + 9] = -1;
    }
    assert.deepEqual([...paperOf({ palette, labels }, 10, 10)], [0, 1]);
  });

  it("splits a gradient evenly, and tells two tones of hardly any contrast apart", () => {
    const grey = (value: (x: number) => number) => {
      const rgba = new Uint8Array(256 * 4);
      for (let x = 0; x < 256; x += 1) {
        rgba.set([value(x), value(x), value(x), 255], x * 4);
      }
      return quantized(rgba, 256, 1, 8).palette.map(([red]) => red);
    };
    const steps = grey((x) => x).sort((a, b) => a - b);
    assert.equal(steps.length, 8);
    for (const [at, step] of steps.entries()) {
      assert.ok(Math.abs(step - (16 + at * 32)) < 14, `${steps}`);
    }
    assert.deepEqual(
      grey((x) => (x < 128 ? 100 : 130)).sort((a, b) => a - b),
      [100, 130],
    );
    // Of 10 steps apart, they are the grain of one.
    assert.equal(grey((x) => (x < 128 ? 100 : 108)).length, 1);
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
