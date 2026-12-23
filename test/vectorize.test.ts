import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS, type Workspace } from "../src/main/mcp/tools.ts";
import { inspect, inspectorHtml } from "../src/renderer/inspector.ts";
import { stepLabel } from "../src/renderer/step-labels.ts";
import {
  readVectorizeSheet,
  vectorizeAsk,
  vectorizeSheetHtml,
} from "../src/renderer/vectorize-sheet.ts";
import { History } from "../src/shared/document/history.ts";
import { createDocument, type Document } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { parsePath } from "../src/shared/document/path-data.ts";
import {
  cornersOf,
  fitLine,
  fitLoop,
  fitRun,
  type Segment,
  strokesOf,
  thinned,
  vectorized,
  vectorizedEdit,
} from "../src/shared/document/vectorize.ts";
import type { GeometryRequest } from "../src/shared/geometry-request.ts";
import { cpuClock } from "./cpu-time.ts";

type Point = readonly [number, number];

/** A picture of pixels in RGBA, dark where a test of its pixel centres says so. */
function picture(
  width: number,
  height: number,
  dark: (x: number, y: number) => boolean,
): Uint8Array {
  const rgba = new Uint8Array(width * height * 4).fill(255);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (dark(x + 0.5, y + 0.5)) {
        rgba.fill(0, (y * width + x) * 4, (y * width + x) * 4 + 3);
      }
    }
  }
  return rgba;
}

/** A mask of 0 and 1 from rows of text, # for set. */
function mask(rows: readonly string[]): {
  mask: Uint8Array;
  width: number;
  height: number;
} {
  const width = (rows[0] as string).length;
  return {
    mask: Uint8Array.from(rows.join("").split(""), (c) => (c === "#" ? 1 : 0)),
    width,
    height: rows.length,
  };
}

/** The point at t of a segment from a start. */
function at(from: Point, segment: Segment, t: number): Point {
  if (!("c1" in segment)) {
    return [
      from[0] + (segment.to[0] - from[0]) * t,
      from[1] + (segment.to[1] - from[1]) * t,
    ];
  }
  const s = 1 - t;
  const blend = (a: number, b: number, c: number, d: number) =>
    s * s * s * a + 3 * s * s * t * b + 3 * s * t * t * c + t * t * t * d;
  return [
    blend(from[0], segment.c1[0], segment.c2[0], segment.to[0]),
    blend(from[1], segment.c1[1], segment.c2[1], segment.to[1]),
  ];
}

const commands = (d: string, letter: string) =>
  (d.match(new RegExp(letter, "g")) ?? []).length;

describe("fitting curves to points", () => {
  it("draws a straight run as one line, and a bend as curves within the tolerance", () => {
    const straight: Point[] = Array.from({ length: 20 }, (_, i) => [
      i,
      0.1 * (i % 2),
    ]);
    assert.deepEqual(fitRun(straight, 1), [{ to: [19, 0.1] }]);
    assert.deepEqual(
      fitRun(
        [
          [0, 0],
          [5, 5],
        ],
        1,
      ),
      [{ to: [5, 5] }],
    );
    // A half circle of radius 20, sampled every few degrees.
    const arc: Point[] = Array.from({ length: 61 }, (_, i) => {
      const angle = (Math.PI * i) / 60;
      return [20 * Math.cos(angle), 20 * Math.sin(angle)];
    });
    const segments = fitRun(arc, 0.2);
    assert.ok(segments.every((segment) => "c1" in segment));
    assert.ok(segments.length >= 1 && segments.length <= 4);
    // Every point of the curve lies on the circle, within the tolerance.
    let from: Point = arc[0] as Point;
    for (const segment of segments) {
      for (let t = 0; t <= 1; t += 0.1) {
        const [x, y] = at(from, segment, t);
        assert.ok(Math.abs(Math.hypot(x, y) - 20) < 0.3);
      }
      from = segment.to;
    }
    // A tighter tolerance takes more curves.
    assert.ok(fitRun(arc, 0.01).length > segments.length);
    // Points all in one place make a curve without a length.
    const still: Point[] = [
      [1, 1],
      [1, 1],
      [1, 1],
      [1, 2],
      [1, 1],
    ];
    assert.ok(fitRun(still, 0.1).length >= 1);
    // A run of one point many times is a curve that stays there.
    const same: Point[] = [
      [2, 2],
      [2, 2],
      [2, 2],
    ];
    assert.deepEqual(fitRun(same, 1, [1, 0], [-1, 0], false), [
      { c1: [2, 2], c2: [2, 2], to: [2, 2] },
    ]);
  });

  it("finds the corners of a square, none on a circle, nor on a nub of a pixel", () => {
    const square: Point[] = [];
    for (let i = 0; i < 20; i += 1) square.push([i + 0.5, 0]);
    for (let i = 0; i < 20; i += 1) square.push([20, i + 0.5]);
    for (let i = 0; i < 20; i += 1) square.push([19.5 - i, 20]);
    for (let i = 0; i < 20; i += 1) square.push([0, 19.5 - i]);
    assert.equal(cornersOf(square).length, 4);
    const circle: Point[] = Array.from({ length: 120 }, (_, i) => {
      const angle = (2 * Math.PI * i) / 120;
      return [30 * Math.cos(angle), 30 * Math.sin(angle)];
    });
    assert.deepEqual(cornersOf(circle), []);
    assert.deepEqual(cornersOf(square.slice(0, 8)), []);
    // The square keeps its corners: four lines, closed.
    const { start, segments } = fitLoop(square, 1);
    assert.ok(
      start[0] === 20 || start[0] === 0 || start[1] === 0 || start[1] === 20,
    );
    assert.equal(segments.length, 4);
    assert.ok(segments.every((segment) => !("c1" in segment)));
    // A drop has one corner, at its tip, and goes all round from it.
    const drop: Point[] = [
      ...Array.from({ length: 50 }, (_, i): Point => {
        const angle = Math.PI / 6 + ((2 * Math.PI - Math.PI / 3) * i) / 49;
        return [20 * Math.cos(angle), 20 * Math.sin(angle)];
      }),
      [30, -5],
      [40, 0],
      [30, 5],
    ];
    assert.equal(cornersOf(drop).length, 1);
    const tear = fitLoop(drop, 0.5);
    assert.deepEqual(tear.start, [40, 0]);
    assert.deepEqual(tear.segments.at(-1)?.to, [40, 0]);
    // Round the far side of the drop, not collapsed to its tip.
    let leftmost = Number.POSITIVE_INFINITY;
    let from: Point = tear.start;
    for (const segment of tear.segments) {
      for (let t = 0; t <= 1; t += 0.05) {
        leftmost = Math.min(leftmost, at(from, segment, t)[0]);
      }
      from = segment.to;
    }
    assert.ok(leftmost < -15);
    // A circle goes round smoothly, and ends where it starts.
    const round = fitLoop(circle, 0.5);
    assert.ok(round.segments.every((segment) => "c1" in segment));
    const end = round.segments.at(-1)?.to as Point;
    assert.ok(
      Math.hypot(end[0] - round.start[0], end[1] - round.start[1]) < 1e-9,
    );
  });

  it("fits an open line of few points as one straight line, from its first point to its last", () => {
    const short = fitLine(
      [
        [0, 0],
        [1, 0],
        [2, 0],
        [3, 0],
      ],
      0.5,
    );
    assert.deepEqual(short, { start: [0, 0], segments: [{ to: [3, 0] }] });
  });
});

describe("the middle lines of strokes", () => {
  it("thins a bar to a line, and walks it from end to end", () => {
    const bar = mask([
      "...............",
      ".#############.",
      ".#############.",
      ".#############.",
      "...............",
    ]);
    const lines = thinned(bar.mask, bar.width, bar.height);
    assert.ok(lines.reduce((sum, on) => sum + on, 0) < 15);
    const strokes = strokesOf(lines, bar.width, bar.height);
    assert.equal(strokes.length, 1);
    assert.equal(strokes[0]?.closed, false);
    // A bar against the edges of the picture thins as well.
    const edge = mask(["#########", "#########", "#########"]);
    const thin = thinned(edge.mask, edge.width, edge.height);
    assert.equal(strokesOf(thin, edge.width, edge.height).length, 1);
  });

  it("thins as Zhang and Suen do, each round of every pixel, asking only those that can go", () => {
    /** A round of the thinning as they give it: every pixel asked, in two passes. */
    const plainly = (mask: Uint8Array, width: number, height: number) => {
      const lines = Uint8Array.from(mask);
      const at = (x: number, y: number) =>
        x >= 0 && y >= 0 && x < width && y < height
          ? (lines[y * width + x] as number)
          : 0;
      for (let changed = true; changed; ) {
        changed = false;
        for (const pass of [0, 1]) {
          const gone: number[] = [];
          for (let index = 0; index < lines.length; index += 1) {
            const [x, y] = [index % width, Math.floor(index / width)];
            const n = [
              [0, -1],
              [1, -1],
              [1, 0],
              [1, 1],
              [0, 1],
              [-1, 1],
              [-1, 0],
              [-1, -1],
            ].map(([dx, dy]) => at(x + (dx as number), y + (dy as number)));
            const count = n.reduce((sum, each) => sum + each, 0);
            const runs = n.filter(
              (each, turn) => each === 0 && n[(turn + 1) % 8] === 1,
            ).length;
            const all = (...sides: number[]) =>
              sides.every((side) => n[side] === 1);
            const stays =
              pass === 0
                ? all(0, 2, 4) || all(2, 4, 6)
                : all(0, 2, 6) || all(0, 4, 6);
            if (at(x, y) && count >= 2 && count <= 6 && runs === 1 && !stays) {
              gone.push(index);
            }
          }
          for (const index of gone) {
            lines[index] = 0;
          }
          changed ||= gone.length > 0;
        }
      }
      return lines;
    };
    // The same numbers each time, of the generator of Lehmer.
    let seed = 7;
    const next = (most: number) => {
      seed = (seed * 48_271) % 2_147_483_647;
      return seed % most;
    };
    for (let round = 0; round < 60; round += 1) {
      const [width, height] = [1 + next(30), 1 + next(30)];
      const discs = Array.from({ length: next(5) }, () => [
        next(width),
        next(height),
        next(12),
      ]);
      const dark = Uint8Array.from({ length: width * height }, (_, index) =>
        Number(
          next(20) === 0 ||
            discs.some(
              ([x, y, r]) =>
                Math.hypot(
                  (index % width) - (x as number),
                  Math.floor(index / width) - (y as number),
                ) < (r as number),
            ),
        ),
      );
      assert.deepEqual(
        thinned(dark, width, height),
        plainly(dark, width, height),
      );
    }
    // A dark area of 1,000 pixels across, in hundreds of rounds of its rim alone.
    const size = 1000;
    const area = Uint8Array.from({ length: size * size }, (_, index) =>
      Number(
        Math.hypot((index % size) - 500, Math.floor(index / size) - 500) < 480,
      ),
    );
    const spent = cpuClock();
    assert.ok(thinned(area, size, size).some((pixel) => pixel === 1));
    const took = spent();
    assert.ok(took < 8000, `${took} ms`);
  });

  it("keeps a ring closed, a cross connected, and drops spurs and specks", () => {
    const ring = mask([
      "..#####..",
      ".#.....#.",
      "#.......#",
      "#.......#",
      "#.......#",
      ".#.....#.",
      "..#####..",
    ]);
    const closed = strokesOf(ring.mask, ring.width, ring.height);
    assert.equal(closed.length, 1);
    assert.equal(closed[0]?.closed, true);
    const cross = mask([
      "....#....",
      "....#....",
      "....#....",
      "....#....",
      "#########",
      "....#....",
      "....#....",
      "....#....",
      "....#....",
    ]);
    const arms = strokesOf(cross.mask, cross.width, cross.height);
    assert.equal(arms.length, 4);
    // A spur of two pixels from a line, and a speck alone, go.
    const spur = mask([
      "...........",
      "...........",
      "#########..",
      "....#......",
      "...........",
      "..........#",
    ]);
    const kept = strokesOf(spur.mask, spur.width, spur.height);
    assert.ok(kept.every(({ points }) => points.length >= 4));
  });
});

describe("a picture made into a drawing", () => {
  const W = 60;
  const H = 40;
  // A disc and a square, dark on white.
  const rgba = picture(
    W,
    H,
    (x, y) =>
      Math.hypot(x - 15, y - 20) < 10 || (x > 35 && x < 55 && y > 10 && y < 30),
  );

  it("traces outlines as smooth curves and straight sides, in mm where the picture lies", () => {
    const d = vectorized(rgba, W, H, 30, 20, [1, 0, 0, 1, 100, 50], {
      mode: "outline",
    }) as string;
    assert.equal(commands(d, "M"), 2);
    assert.equal(commands(d, "Z"), 2);
    assert.ok(commands(d, "C") >= 2);
    assert.ok(commands(d, "L") >= 4);
    // Every number in mm on the artboard, within the picture.
    const numbers = (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
    const xs = numbers.filter((_, i) => i % 2 === 0);
    const ys = numbers.filter((_, i) => i % 2 === 1);
    assert.ok(xs.every((x) => x >= 100 && x <= 130));
    assert.ok(ys.every((y) => y >= 50 && y <= 70));
    // Far fewer points than the pixels' steps.
    assert.ok(commands(d, "[MLC]") < 40);
    const strong = vectorized(rgba, W, H, 30, 20, [1, 0, 0, 1, 0, 0], {
      mode: "outline",
      smoothness: "strong",
      threshold: 200,
    }) as string;
    assert.ok(commands(strong, "[MLC]") <= commands(d, "[MLC]"));
  });

  it("traces the middle lines of strokes as open lines, and nothing where nothing is dark", () => {
    const strokes = picture(
      W,
      H,
      (x, y) => Math.abs(y - 20) < 2 && x > 5 && x < 55,
    );
    const d = vectorized(strokes, W, H, 60, 40, [1, 0, 0, 1, 0, 0], {
      mode: "centerline",
    }) as string;
    assert.equal(commands(d, "M"), 1);
    assert.equal(commands(d, "Z"), 0);
    const ring = picture(
      W,
      H,
      (x, y) => Math.abs(Math.hypot(x - 30, y - 20) - 12) < 2,
    );
    const round = vectorized(ring, W, H, 60, 40, [1, 0, 0, 1, 0, 0], {
      mode: "centerline",
    }) as string;
    assert.equal(commands(round, "Z"), 1);
    // The dots of an ä stay, as wide as half of each and in its middle, a speck goes.
    const dotted = (x: number, y: number) =>
      [20, 40].some((at) => Math.hypot(x - at, y - 8) < 3);
    const letter = picture(
      W,
      H,
      (x, y) =>
        dotted(x, y) ||
        (Math.abs(y - 25) < 2 && x > 5 && x < 55) ||
        (x < 2 && y < 1),
    );
    const made = vectorized(letter, W, H, 60, 40, [1, 0, 0, 1, 0, 0], {
      mode: "centerline",
    }) as string;
    const [, ...dots] = parsePath(made) ?? [];
    assert.deepEqual(
      dots.map((dot) => dot.closed),
      [true, true],
    );
    for (const [at, dot] of dots.entries()) {
      for (const { at: point } of dot.anchors) {
        const off = Math.hypot(point[0] - 20 * (at + 1), point[1] - 8);
        assert.ok(Math.abs(off - 1.5) < 0.1, `${off} mm`);
      }
    }
    // Dots alone too, one at the corner of the picture among them.
    const alone = vectorized(
      picture(W, H, (x, y) => dotted(x, y) || (x < 4 && y < 4)),
      W,
      H,
      60,
      40,
      [1, 0, 0, 1, 0, 0],
      { mode: "centerline" },
    ) as string;
    assert.equal(commands(alone, "Z"), 3);
    const white = picture(W, H, () => false);
    assert.equal(
      vectorized(white, W, H, 6, 4, [1, 0, 0, 1, 0, 0], { mode: "outline" }),
      null,
    );
    assert.equal(
      vectorized(white, W, H, 6, 4, [1, 0, 0, 1, 0, 0], { mode: "centerline" }),
      null,
    );
  });
});

/** A document with a picture on a raster layer. */
function withPicture(): Document {
  const document = createDocument({ width: 300, height: 200 });
  return applyAll(document, [
    {
      type: "update-layer",
      id: "layer-1",
      patch: { process: "engrave-raster" },
    },
    {
      type: "add-object",
      layer: "layer-1",
      index: 0,
      object: {
        id: "photo",
        kind: "image",
        name: "Photo",
        transform: [1, 0, 0, 1, 0, 0],
        style: { fill: null, stroke: null, strokeWidth: 0 },
        process: null,
        width: 10,
        height: 10,
        src: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      },
    },
  ] as never).document;
}

describe("the step of a drawing for the laser", () => {
  it("puts outlines on a layer that engraves vectors, middle lines on one that scores, and the picture goes", () => {
    const document = withPicture();
    const options = { name: "Vector of Photo", layerName: "Vector engraving" };
    const made = vectorizedEdit(document, "photo", "M0 0 L1 1 Z", {
      ...options,
      mode: "outline",
      keepPicture: false,
    });
    assert.ok(made);
    assert.equal(made.label, "Vectorize Photo (outline)");
    const done = applyAll(document, made.operations).document;
    const layer = done.layers.find((each) => each.objects.includes(made.id));
    assert.equal(layer?.process, "engrave-vector");
    assert.equal(layer?.name, "Vector engraving");
    assert.equal(done.objects.photo, undefined);
    assert.equal(done.objects[made.id]?.style.fill, "#000000");
    // A second goes on the same layer; a middle line on a layer that scores.
    const again = vectorizedEdit(
      applyAll(done, [
        {
          type: "add-object",
          layer: "layer-1",
          index: 0,
          object: {
            ...(document.objects.photo as object),
            id: "photo",
          } as never,
        },
      ]).document,
      "photo",
      "M0 0 L2 2",
      { ...options, mode: "centerline", keepPicture: true, layerName: "Lines" },
    );
    assert.ok(again);
    assert.equal(again.operations[0]?.type, "add-layer");
    assert.ok(again.operations.every((each) => each.type !== "remove-object"));
    const scored = again.operations.find((each) => each.type === "add-object");
    assert.equal(
      scored?.type === "add-object" && scored.object.style.stroke,
      "#000000",
    );
    const reuse = vectorizedEdit(done, "gone", "M0 0", {
      ...options,
      mode: "outline",
      keepPicture: false,
    });
    assert.equal(reuse, null);
    // The existing layer that engraves vectors is used again.
    const onLayer = applyAll(
      withPicture(),
      made.operations.slice(0, 1),
    ).document;
    const second = vectorizedEdit(onLayer, "photo", "M0 0 Z", {
      ...options,
      mode: "outline",
      keepPicture: true,
    });
    assert.equal(second?.operations[0]?.type, "add-object");
    assert.equal(
      stepLabel("Vectorize Photo (outline)", "de"),
      "Photo als Umrisse vektorisieren",
    );
    assert.equal(
      stepLabel("Vectorize Photo (centerline)", "de"),
      "Photo als Mittellinien vektorisieren",
    );
  });
});

describe("the sheet of vectorizing", () => {
  it("asks for the result, the AI, the smoothness, the darkness, the picture and the file", () => {
    const html = vectorizeSheetHtml(140, "de");
    assert.match(html, /<option value="outline" selected>Umrisse/);
    assert.match(html, /<option value="centerline">Mittellinien/);
    assert.match(html, /<option value="line-art">Als Strichzeichnung/);
    assert.match(html, /<option value="medium" selected>Mittel/);
    assert.match(html, /name="threshold" value="140"/);
    assert.match(html, /name="keepPicture"/);
    assert.match(html, /name="svg"/);
    assert.match(vectorizeSheetHtml(), /name="threshold" value="128"/);
    assert.deepEqual(
      readVectorizeSheet({
        mode: "centerline",
        prepare: "silhouette",
        smoothness: "fine",
        threshold: "100",
        keepPicture: true,
        svg: true,
      }),
      {
        mode: "centerline",
        prepare: "silhouette",
        smoothness: "fine",
        threshold: 100,
        keepPicture: true,
        svg: true,
      },
    );
    assert.deepEqual(readVectorizeSheet({ threshold: "128" }), {
      mode: "outline",
      prepare: "none",
      smoothness: "medium",
      threshold: 128,
      keepPicture: false,
      svg: false,
    });
    assert.equal(
      readVectorizeSheet({ threshold: "300" }, "de"),
      "Der Wert liegt zwischen 1 und 254.",
    );
    assert.equal(readVectorizeSheet({}), "The value is 1 to 254.");
    const ask = vectorizeAsk(
      "Photo",
      {
        mode: "outline",
        prepare: "line-art",
        smoothness: "medium",
        threshold: 128,
        keepPicture: false,
        svg: true,
      },
      "de",
    );
    assert.match(ask, /Photo als saubere schwarze Strichzeichnung/);
    assert.match(ask, /vectorize_picture: mode outline/);
    assert.match(ask, /saveSvg true/);
    assert.match(
      vectorizeAsk("Photo", {
        mode: "centerline",
        prepare: "silhouette",
        smoothness: "strong",
        threshold: 90,
        keepPicture: true,
        svg: false,
      }),
      /as a solid black silhouette/,
    );
  });

  it("is offered for a picture, with what it does as its tooltip", () => {
    const document = withPicture();
    const html = inspectorHtml(
      inspect(document, ["photo"], () => [0, 0, 10, 10] as const, "de"),
      "de",
    );
    assert.match(
      html,
      /data-act="vectorize" title="Das Bild in glatte Vektorlinien[^"]*">Für Laser vektorisieren …</,
    );
  });
});

describe("vectorizing from the chat", () => {
  const space = (
    answer: (request: GeometryRequest) => unknown,
    extra: Partial<Workspace> = {},
  ) => {
    const asked: GeometryRequest[] = [];
    drawn = 0;
    const workspace: Workspace = {
      history: new History(withPicture()),
      client: "Test agent",
      changed: () => {},
      geometry: async (request) => {
        asked.push(request);
        return answer(request) as never;
      },
      ...extra,
    };
    const tool = TOOLS.find((each) => each.name === "vectorize_picture");
    assert.ok(tool);
    return {
      workspace,
      asked,
      call: (args: object) =>
        tool.run(workspace, args as never) as Promise<unknown>,
    };
  };
  let drawn = 0;
  const drawing = () => {
    drawn += 1;
    return drawingOf(drawn);
  };
  /** A drawing of each vectorize, and neither ISNet nor the model of line drawings. */
  const withoutIsnet = (request: GeometryRequest) =>
    request.kind === "background"
      ? { unavailable: "ISNet didn't come: offline" }
      : request.kind === "lines"
        ? { unavailable: "The model of line drawings didn't come: offline" }
        : drawing();
  const drawingOf = (number: number) => ({
    label: "Vectorize Photo (outline)",
    operations: [
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: {
          id: `path-${number}`,
          kind: "path",
          name: "Vector of Photo",
          transform: [1, 0, 0, 1, 0, 0],
          style: { fill: "#000000", stroke: null, strokeWidth: 0 },
          process: null,
          d: "M0 0 L1 1 Z",
        },
      },
    ],
  });

  it("asks the window with the defaults, and saves an SVG where asked", async () => {
    const saved: string[][] = [];
    const { call, asked } = space(drawing, {
      saveSvg: async (ids) => {
        saved.push([...(ids ?? [])]);
        return true;
      },
    });
    assert.deepEqual(await call({ id: "Photo", saveSvg: true }), {
      id: "path-1",
      svgSaved: true,
    });
    assert.deepEqual(asked, [
      {
        kind: "vectorize",
        ids: ["photo"],
        mode: "outline",
        threshold: 128,
        smoothness: "medium",
        keepPicture: false,
      },
    ]);
    assert.deepEqual(saved, [["path-1"]]);
  });

  it("makes a silhouette here with ISNet, in its own step before the drawing", async () => {
    let drawnBy = 0;
    const { call, asked, workspace } = space(
      (request) =>
        request.kind === "background"
          ? {
              label: "Remove the background of Photo",
              operations: [
                {
                  type: "update-object",
                  id: "photo",
                  patch: { src: "data:image/png;base64,black" },
                },
              ],
            }
          : drawing(),
      {
        generate: async () => {
          drawnBy += 1;
          return { files: [] };
        },
      },
    );
    assert.deepEqual(await call({ id: "photo", prepare: "silhouette" }), {
      id: "path-1",
      prepared: "silhouette",
      preparedBy: "ISNet",
    });
    assert.equal(drawnBy, 0);
    assert.deepEqual(asked[0], {
      kind: "background",
      ids: ["photo"],
      tolerance: 0.12,
      upscale: 1,
      method: "subject",
      silhouette: true,
    });
    assert.equal(asked[1]?.kind, "vectorize");
    assert.ok(
      workspace.history.steps.some(
        (step) => step.label === "Remove the background of Photo",
      ),
    );
  });

  it("draws a line drawing here with the model of line drawings, in its own step before the drawing", async () => {
    let drawnBy = 0;
    const { call, asked, workspace } = space(
      (request) =>
        request.kind === "lines"
          ? {
              label: "Draw Photo as lines",
              operations: [
                {
                  type: "update-object",
                  id: "photo",
                  patch: { src: "data:image/png;base64,lines" },
                },
              ],
            }
          : drawing(),
      {
        generate: async () => {
          drawnBy += 1;
          return { files: [] };
        },
      },
    );
    assert.deepEqual(
      await call({ id: "photo", prepare: "line-art", mode: "centerline" }),
      {
        id: "path-1",
        prepared: "line-art",
        preparedBy: "model of line drawings",
      },
    );
    assert.equal(drawnBy, 0);
    assert.deepEqual(asked[0], { kind: "lines", ids: ["photo"] });
    assert.equal(asked[1]?.kind === "vectorize" && asked[1].mode, "centerline");
    assert.ok(
      workspace.history.steps.some(
        (step) => step.label === "Draw Photo as lines",
      ),
    );
  });

  it("has the picture model prepare the picture first", async () => {
    const prompts: string[] = [];
    const { call, asked, workspace } = space(withoutIsnet, {
      generate: async (prompt) => {
        prompts.push(prompt);
        return { files: ["/chat/prepared.png"] };
      },
      attachment: () =>
        Uint8Array.from(
          atob(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
          ),
          (c) => c.charCodeAt(0),
        ),
    });
    assert.deepEqual(
      await call({
        id: "photo",
        prepare: "silhouette",
        mode: "centerline",
        threshold: 100,
        smoothness: "fine",
        keepPicture: true,
      }),
      {
        id: "path-1",
        prepared: "silhouette",
        preparedBy: "picture model",
      },
    );
    assert.match(prompts[0] as string, /silhouette/);
    assert.equal(asked[0]?.kind, "background");
    assert.equal(asked[1]?.kind === "vectorize" && asked[1].mode, "centerline");
    assert.ok(
      workspace.history.steps.some((step) =>
        step.label.startsWith("Replace the picture"),
      ),
    );
    await call({ id: "photo", prepare: "line-art" });
    assert.match(prompts[1] as string, /line art/);
  });

  it("warns where the drawing still has the steps of the pixels of the picture", async () => {
    // The picture has one pixel over 10 mm; the drawing goes down in steps of it.
    const stairs = (id: string) => ({
      label: "Vectorize Photo (outline)",
      operations: [
        {
          type: "add-object",
          layer: "layer-1",
          index: 0,
          object: {
            id,
            kind: "path",
            name: "Vector of Photo",
            transform: [1, 0, 0, 1, 0, 0],
            style: { fill: "#000000", stroke: null, strokeWidth: 0 },
            process: null,
            d: "M0 0 L10 0 L10 10 L20 10 L20 20 L30 20 L30 30 L40 30 L40 40",
          },
        },
      ],
    });
    let answer: () => unknown = () => stairs("path-9");
    const { call, workspace } = space(() => answer());
    const made = (await call({ id: "photo" })) as { warning?: string };
    assert.match(
      made.warning as string,
      /still has 6 steps of the pixels of Photo, a pixel being 10 mm: smooth_path/,
    );
    const trace = TOOLS.find((each) => each.name === "trace_picture");
    assert.ok(trace);
    answer = () => stairs("path-10");
    const traced = (await trace.run(workspace, { id: "photo" } as never)) as {
      warning?: string;
    };
    assert.match(traced.warning as string, /still has 6 steps/);
    // A picture that can't be read counts as fine as a tenth of a mm; a picture made is no drawing.
    workspace.history.commit({
      label: "Spoil the picture",
      author: { kind: "user" },
      operations: [
        {
          type: "update-object",
          id: "photo",
          patch: { src: "data:image/png;base64,AAAA" },
        },
      ],
    });
    answer = () => ({
      label: "Trace Photo",
      operations: [
        {
          type: "add-object",
          layer: "layer-1",
          index: 0,
          object: {
            id: "copy",
            kind: "image",
            name: "Copy",
            transform: [1, 0, 0, 1, 0, 0],
            style: { fill: null, stroke: null, strokeWidth: 0 },
            process: null,
            width: 10,
            height: 10,
            src: "data:image/png;base64,AAAA",
          },
        },
      ],
    });
    assert.deepEqual(await trace.run(workspace, { id: "photo" } as never), {
      id: "copy",
    });
  });

  it("gives the drawing the size asked for, from its top left corner, in the same step", async () => {
    const { call, workspace } = space(drawing);
    const steps = workspace.history.steps.length;
    assert.deepEqual(await call({ id: "photo", width: 50 }), {
      id: "path-1",
      box: { x: 0, y: 0, width: 50, height: 50 },
    });
    assert.equal(workspace.history.steps.length, steps + 1);
    assert.equal(
      workspace.history.steps.at(-1)?.label,
      "Vectorize Photo (outline)",
    );
    // A drawing without a round part has no diameter, and nothing is added.
    await assert.rejects(
      call({ id: "photo", diameter: 50 }),
      /has no round part: it has no closed outline/,
    );
    assert.equal(workspace.history.steps.length, steps + 1);
    await assert.rejects(
      call({ id: "photo", diameter: 50, height: 20 }),
      /Give a width or a height \(or both\), or a diameter\./,
    );
  });

  it("says why it can't", async () => {
    const { call } = space(() => null);
    await assert.rejects(call({ id: "layer-1" }), /no object/);
    await assert.rejects(call({ id: "photo" }), /dark enough to vectorize/);
    // Where the window reads nothing of the picture, why, and no picture model.
    await assert.rejects(
      call({ id: "photo", prepare: "line-art" }),
      /Photo couldn't be read, so it wasn't drawn as lines/,
    );
    const refused = space(withoutIsnet, {
      generate: async () => ({ why: "the picture model is off" }),
    });
    await assert.rejects(
      refused.call({ id: "photo", prepare: "line-art" }),
      /The picture model prepared no picture: the picture model is off/,
    );
    const empty = space(withoutIsnet, {
      generate: async () => ({ files: [] }),
    });
    await assert.rejects(
      empty.call({ id: "photo", prepare: "silhouette" }),
      /none came/,
    );
    // Without the model of line drawings and the picture model, why the model didn't come.
    await assert.rejects(
      space(withoutIsnet).call({ id: "photo", prepare: "line-art" }),
      /The model of line drawings didn't come: offline/,
    );
    // Without ISNet and without the picture model, why ISNet didn't come.
    await assert.rejects(
      space(withoutIsnet).call({ id: "photo", prepare: "silhouette" }),
      /ISNet didn't come: offline/,
    );
    // A failure of the window itself, not of a model, is no reason for the picture
    // model: it goes on as it is.
    const broken = space(
      () => {
        throw new Error("the window is gone");
      },
      { generate: async () => ({ files: ["made.png"] }) },
    );
    await assert.rejects(
      broken.call({ id: "photo", prepare: "line-art" }),
      /the window is gone/,
    );
    // Without the hook, no SVG is saved, and nothing says it was; a drawing is no picture.
    const plain = space(drawing);
    const made = (await plain.call({ id: "photo", saveSvg: true })) as {
      id: string;
    };
    assert.deepEqual(Object.keys(made), ["id"]);
    await assert.rejects(
      plain.call({ id: made.id }),
      /only a picture is vectorized/,
    );
  });
});
