import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  arcSegments,
  circleOf,
  circleSegments,
  roundOf,
  sweepOf,
} from "../src/shared/document/arcs.ts";
import {
  MOST_TRACE_PIXELS,
  traceScale,
  upscaled,
} from "../src/shared/document/upscale.ts";

/** A picture of grey pixels, each opaque. */
function greys(values: readonly number[]): Uint8Array {
  return Uint8Array.from(values.flatMap((grey) => [grey, grey, grey, 255]));
}

describe("a small picture made larger", () => {
  it("keeps a picture of one grey as it is, and the pixels where the factor is 1", () => {
    const one = greys([90, 90, 90, 90]);
    const made = upscaled(one, 2, 2, 3);
    assert.equal(made.width, 6);
    assert.equal(made.height, 6);
    assert.ok(
      [...made.rgba].every((value, at) => value === (at % 4 === 3 ? 255 : 90)),
    );
    assert.equal(upscaled(one, 2, 2, 1).rgba, one);
  });

  it("runs an edge between the pixels, smoothly and without going beyond black and white", () => {
    // Black on the left, white on the right.
    const edge = greys([0, 0, 255, 255]);
    const made = upscaled(edge, 4, 1, 4);
    const row = Array.from(
      { length: 16 },
      (_, x) => made.rgba[x * 4] as number,
    );
    // Rising from black to white, across the middle of the picture.
    assert.equal(row[0], 0);
    assert.equal(row[15], 255);
    assert.ok(
      row.every((grey, x) => x === 0 || grey >= (row[x - 1] as number)),
    );
    assert.ok((row[7] as number) < 128 && (row[8] as number) > 128);
  });

  it("traces a coarse picture at its own pixels, made larger up to four times", () => {
    // 20 pixels over 40 mm: half a pixel per mm, made four times larger.
    assert.deepEqual(traceScale({ width: 20, height: 10 }, 40, 20, 10), {
      width: 20,
      height: 10,
      factor: 4,
    });
    // 4 pixels per mm: twice, which is 8 per mm.
    assert.deepEqual(traceScale({ width: 40, height: 40 }, 10, 10, 10), {
      width: 40,
      height: 40,
      factor: 2,
    });
    // A picture as fine as the drawing, or finer, at the density of the drawing.
    assert.deepEqual(traceScale({ width: 200, height: 100 }, 20, 10, 10), {
      width: 200,
      height: 100,
      factor: 1,
    });
    assert.deepEqual(
      traceScale({ width: 2000, height: 2000 }, 1000, 1000, 10),
      {
        width: 2000,
        height: 2000,
        factor: 1,
      },
    );
    // Too many pixels to make larger: no more than the most.
    const many = traceScale({ width: 1500, height: 1500 }, 1000, 1000, 10);
    assert.equal(many.factor, 1);
    assert.ok(many.width * many.height * many.factor ** 2 <= MOST_TRACE_PIXELS);
    // Too many pixels of its own: drawn at fewer.
    const huge = traceScale({ width: 3000, height: 3000 }, 1000, 1000, 10);
    assert.deepEqual(huge, { width: 2000, height: 2000, factor: 1 });
  });
});

describe("circles and arcs in points", () => {
  const ring = (count: number, r: number, from = 0, to = 2 * Math.PI) =>
    Array.from({ length: count }, (_, at): [number, number] => {
      const angle = from + ((to - from) * at) / (count - 1);
      return [5 + r * Math.cos(angle), 7 + r * Math.sin(angle)];
    });

  it("finds the circle through points, and how far the farthest lies off it", () => {
    const found = circleOf(ring(40, 10));
    assert.ok(found);
    assert.ok(Math.abs(found.circle.cx - 5) < 1e-9);
    assert.ok(Math.abs(found.circle.cy - 7) < 1e-9);
    assert.ok(Math.abs(found.circle.r - 10) < 1e-9);
    assert.ok(found.off < 1e-9);
    assert.equal(
      circleOf([
        [0, 0],
        [1, 1],
      ]),
      null,
    );
    assert.equal(
      circleOf([
        [0, 0],
        [1, 1],
        [2, 2],
      ]),
      null,
    );
  });

  it("finds a circle in the steps of pixels, but not in a square or in few points", () => {
    // The middles of the edges of the pixels of a circle of radius 10 pixels.
    const steps: [number, number][] = [];
    for (let at = 0; at < 720; at += 1) {
      const angle = (at / 720) * 2 * Math.PI;
      const point: [number, number] = [
        Math.round(10 * Math.cos(angle)) + 0.5,
        Math.round(10 * Math.sin(angle)) + 0.5,
      ];
      const last = steps.at(-1);
      if (!last || last[0] !== point[0] || last[1] !== point[1]) {
        steps.push(point);
      }
    }
    const round = roundOf(steps, 1);
    assert.ok(round);
    assert.ok(Math.abs(round.r - 10) < 0.5);
    const square = Array.from({ length: 40 }, (_, at): [number, number] => {
      const side = Math.floor(at / 10);
      const along = at % 10;
      return (
        [
          [along, 0],
          [10, along],
          [10 - along, 10],
          [0, 10 - along],
        ] as [number, number][]
      )[side] as [number, number];
    });
    assert.equal(roundOf(square, 1), null);
    assert.equal(roundOf(steps.slice(0, 8), 1), null);
  });

  it("says how far points go round, either way", () => {
    const circle = { cx: 5, cy: 7, r: 10 };
    assert.ok(
      Math.abs(sweepOf(ring(20, 10, 0, Math.PI), circle) - Math.PI) < 1e-9,
    );
    assert.ok(
      Math.abs(sweepOf(ring(20, 10, Math.PI, 0), circle) + Math.PI) < 1e-9,
    );
    // Across the left, where the angle jumps from one side to the other.
    assert.ok(
      Math.abs(
        sweepOf(ring(20, 10, Math.PI / 2, 1.5 * Math.PI), circle) - Math.PI,
      ) < 1e-9,
    );
    assert.ok(
      Math.abs(
        sweepOf(ring(20, 10, 1.5 * Math.PI, Math.PI / 2), circle) + Math.PI,
      ) < 1e-9,
    );
  });

  it("draws an arc as curves of a quarter at most that stay on the circle", () => {
    const circle = { cx: 0, cy: 0, r: 10 };
    const half = arcSegments(circle, [10, 0], Math.PI, [-10, 0]);
    assert.equal(half.length, 2);
    assert.deepEqual(half[1]?.to, [-10, 0]);
    const first = half[0] as {
      c1: [number, number];
      c2: [number, number];
      to: [number, number];
    };
    // The middle of a quarter lies on the circle, within a thousandth.
    const middle = [
      (10 + 3 * first.c1[0] + 3 * first.c2[0] + first.to[0]) / 8,
      (0 + 3 * first.c1[1] + 3 * first.c2[1] + first.to[1]) / 8,
    ];
    assert.ok(
      Math.abs(Math.hypot(middle[0] as number, middle[1] as number) - 10) <
        0.01,
    );
    // Down on the screen first, as the angle grows.
    assert.ok(first.c1[1] > 0);
    const whole = circleSegments(circle, [3, 0], false);
    assert.deepEqual(whole.start, [10, 0]);
    assert.equal(whole.segments.length, 4);
    assert.deepEqual(whole.segments.at(-1)?.to, [10, 0]);
    const other = whole.segments[0] as {
      readonly c1: readonly [number, number];
    };
    assert.ok(other.c1[1] < 0);
  });
});
