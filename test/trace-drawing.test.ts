import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parsePath } from "../src/shared/document/path-data.ts";
import {
  darkMask,
  smoothLoop,
  traceDrawing,
} from "../src/shared/document/trace.ts";
import { upscaled } from "../src/shared/document/upscale.ts";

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
    // The outer loop goes right first, the hole down first: the other way round.
    assert.match(d, /^M0 0 L10 0 L10 10 L0 10 Z/);
    assert.match(d, /L2\.5 2\.5 L2\.5 7\.5 L7\.5 7\.5 L7\.5 2\.5 Z$/);
    // Where the picture lies on the artboard.
    assert.match(
      traceDrawing(ring, 8, 8, 10, 10, [1, 0, 0, 1, 5, 7]) as string,
      /^M5 7 /,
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
