import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { darkInk } from "../src/shared/document/ink.ts";
import type { Matrix } from "../src/shared/document/model.ts";
import { parsePath } from "../src/shared/document/path-data.ts";
import {
  darkMask,
  darkThreshold,
  leastTurning,
  PLAIN_THRESHOLD,
  smoothLoop,
} from "../src/shared/document/trace.ts";
import { upscaled } from "../src/shared/document/upscale.ts";
import { vectorized } from "../src/shared/document/vectorize.ts";

/** The dark shapes of a picture as a drawing. */
function traceDrawing(
  rgba: Uint8Array,
  width: number,
  height: number,
  widthMm: number,
  heightMm: number,
  transform: Matrix = [1, 0, 0, 1, 0, 0],
  threshold = 128,
  pixel = 1,
  speck = 0,
): string | null {
  const ink = darkInk(rgba, width, height, threshold);
  return vectorized(ink, width, height, widthMm, heightMm, transform, {
    mode: "outline",
    smoothness: "fine",
    pixel,
    speck,
  });
}

/** A picture of width × height pixels, dark where the test says so, else white. */
function picture(
  width: number,
  height: number,
  dark: (x: number, y: number) => boolean,
  grey = 0,
): Uint8Array {
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const value = dark(x, y) ? grey : 255;
      rgba.set([value, value, value, 255], (y * width + x) * 4);
    }
  }
  return rgba;
}

describe("tracing a picture into a drawing", () => {
  it("traces a circle of few pixels, made four times larger, as a true circle", () => {
    // 24 pixels over 24 mm: a circle of radius 10 mm round the middle.
    const coarse = picture(
      24,
      24,
      (x, y) => Math.hypot(x + 0.5 - 12, y + 0.5 - 12) <= 10,
    );
    const larger = upscaled(coarse, 24, 24, 4);
    const d = traceDrawing(
      larger.rgba,
      larger.width,
      larger.height,
      24,
      24,
      [1, 0, 0, 1, 0, 0],
      128,
      4,
    );
    assert.ok(d);
    assert.equal(d.split("C").length - 1, 4);
    const [part] = parsePath(d) ?? [];
    assert.ok(part);
    for (const anchor of part.anchors) {
      const off = Math.hypot(anchor.at[0] - 12, anchor.at[1] - 12) - 10;
      assert.ok(Math.abs(off) < 0.3, `${off}`);
    }
  });

  it("draws a dot of a few pixels as a true circle, and a square one with its corners", () => {
    const dot = picture(10, 10, (x, y) => Math.hypot(x - 4.5, y - 4.5) < 3.2);
    const round = traceDrawing(dot, 10, 10, 10, 10) as string;
    assert.equal(round.split("C").length - 1, 4);
    const box = picture(10, 10, (x, y) => x >= 2 && x < 5 && y >= 3 && y < 7);
    assert.equal(traceDrawing(box, 10, 10, 10, 10), "M2 3 L5 3 L5 7 L2 7 Z");
  });

  it("takes the pixels darker than a threshold", () => {
    const rgba = picture(2, 1, (x) => x === 0, 100);
    assert.deepEqual([...darkMask(rgba, 2, 1, 128)], [1, 0]);
    assert.deepEqual([...darkMask(rgba, 2, 1, 50)], [0, 0]);
  });

  it("outlines each shape with its holes, which turn the other way", () => {
    // A ring of 8 × 8 pixels with a hole of 4 × 4, on a picture of 10 mm.
    const ring = picture(8, 8, (x, y) => !(x >= 2 && x < 6 && y >= 2 && y < 6));
    const d = traceDrawing(ring, 8, 8, 10, 10);
    assert.ok(d);
    const loops = d.split("Z").filter((part) => part.trim() !== "");
    assert.equal(loops.length, 2);
    // The outer loop goes down on the right, the hole up there: the other way round.
    assert.match(d, /^M10 0 L10 10 L0 10 L0 0 L10 0 Z/);
    // Where the picture lies on the artboard.
    assert.match(
      traceDrawing(ring, 8, 8, 10, 10, [1, 0, 0, 1, 5, 7]) as string,
      /^M15 7 L15 17 /,
    );
  });

  it("drops specks and finds nothing in a white picture", () => {
    const speck = picture(6, 6, (x, y) => x === 3 && y === 3);
    assert.equal(traceDrawing(speck, 6, 6, 6, 6), null);
    assert.equal(
      traceDrawing(
        picture(4, 4, () => false),
        4,
        4,
        4,
        4,
      ),
      null,
    );
    // A light grey is dark below a higher threshold.
    const light = picture(4, 4, () => true, 200);
    assert.equal(traceDrawing(light, 4, 4, 4, 4), null);
    assert.ok(traceDrawing(light, 4, 4, 4, 4, undefined, 220));
  });

  it("drops the shapes and the holes smaller than an area, on the artboard", () => {
    // A square of 6 pixels with a hole of 2, and one of 3 pixels, half a mm a pixel.
    const drawn = picture(
      16,
      10,
      (x, y) =>
        (x >= 1 &&
          x < 7 &&
          y >= 1 &&
          y < 7 &&
          !(x > 2 && x < 5 && y > 2 && y < 5)) ||
        (x >= 10 && x < 13 && y >= 1 && y < 4),
    );
    const shapes = (speck: number, scale = 1) =>
      traceDrawing(
        drawn,
        16,
        10,
        8,
        5,
        [scale, 0, 0, scale, 0, 0],
        128,
        1,
        speck,
      )?.split("M").length;
    assert.equal(shapes(0), 4);
    // The hole of 1 mm² goes, then the square of 2.25.
    assert.equal(shapes(1.5), 3);
    assert.equal(shapes(2.5), 2);
    // Drawn twice as large, they are four times that.
    assert.equal(shapes(2.5, 2), 4);
    // A picture flattened to nothing has no specks to tell.
    assert.equal(
      leastTurning(
        { width: 2, height: 2, widthMm: 1, heightMm: 1 },
        [0, 0, 0, 0, 0, 0],
        5,
      ),
      8,
    );
  });

  it("takes as dark what lies halfway between the ink and the paper of the picture", () => {
    const line = (x: number, y: number) => y === 20 && x > 4 && x < 36;
    /** A picture of ink on paper that grows darker to the right, grained. */
    const sheet = (ink: number, paper: number, shade: number) => {
      const rgba = new Uint8Array(40 * 40 * 4);
      let seed = 7;
      for (let at = 0; at < 1600; at += 1) {
        const [x, y] = [at % 40, Math.floor(at / 40)];
        seed = (seed * 16_807) % 2_147_483_647;
        const grain = (seed / 2_147_483_647 - 0.5) * 10;
        const grey = (line(x, y) ? ink : paper) - (shade * x) / 40 + grain;
        rgba.set([grey, grey, grey, 255], at * 4);
      }
      return rgba;
    };
    // Black on white, a faint pencil, and a pencil on a sheet in the light of a room.
    for (const [ink, paper, shade] of [
      [10, 245, 0],
      [175, 240, 0],
      [120, 225, 40],
    ] as const) {
      const rgba = sheet(ink, paper, shade);
      const mask = darkMask(rgba, 40, 40, darkThreshold(rgba, 40, 40));
      assert.deepEqual(
        [...mask],
        Array.from({ length: 1600 }, (_, at) =>
          Number(line(at % 40, Math.floor(at / 40))),
        ),
        `${ink} on ${paper}`,
      );
    }
    // Empty paper has no ink, whatever its grain.
    const empty = sheet(240, 240, 20);
    assert.equal(darkThreshold(empty, 40, 40), PLAIN_THRESHOLD);
    // Without a threshold, the drawing takes that of the picture.
    const faint = sheet(175, 240, 0);
    const own = darkInk(faint, 40, 40);
    const options = { mode: "outline" } as const;
    const place: Matrix = [1, 0, 0, 1, 0, 0];
    assert.ok(vectorized(own, 40, 40, 40, 40, place, options));
    assert.equal(
      vectorized(darkInk(faint, 40, 40, 128), 40, 40, 40, 40, place, options),
      null,
    );
  });

  it("goes on smoothly through gentle turns, and keeps the corners", () => {
    // An octagon turns by 45 degrees at each point: curves all round.
    const octagon: [number, number][] = [
      [1, 0],
      [2, 0],
      [3, 1],
      [3, 2],
      [2, 3],
      [1, 3],
      [0, 2],
      [0, 1],
    ];
    const round = smoothLoop(octagon);
    assert.equal(round.split("C").length - 1, 8);
    assert.equal(round.includes("L"), false);
    // A square turns by 90: straight sides, the last closed by Z.
    assert.equal(
      smoothLoop([
        [0, 0],
        [2, 0],
        [2, 2],
        [0, 2],
      ]),
      "M0 0 L2 0 L2 2 L0 2 Z",
    );
    // Too few points, or a point twice, stay straight.
    assert.equal(
      smoothLoop([
        [0, 0],
        [1, 1],
      ]),
      "M0 0 L1 1 Z",
    );
    assert.equal(
      smoothLoop([
        [0, 0],
        [0, 0],
        [1, 0],
      ]).includes("C"),
      false,
    );
  });
});
