import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as fc from "fast-check";
import {
  formatPosition,
  GRID_SPACINGS,
  gridLines,
  gridSpacing,
  LABEL_PIXELS,
  labelStep,
  MAX_LINES,
  MIN_MINOR_PIXELS,
  minorStrength,
  realScale,
  rulerTicks,
  snapToGrid,
  zoomPercent,
} from "../src/renderer/canvas/grid.ts";

describe("the grid", () => {
  it("follows the zoom in decades, its thin lines at least a few pixels apart", async () => {
    assert.deepEqual(gridSpacing("auto", 100), { minor: 0.1, major: 1 });
    assert.deepEqual(gridSpacing("auto", 10), { minor: 1, major: 10 });
    assert.deepEqual(gridSpacing("auto", 3), { minor: 10, major: 100 });
    assert.deepEqual(gridSpacing("auto", 0.05), { minor: 1000, major: 10000 });
    await fc.assert(
      fc.property(fc.double({ min: 0.06, max: 400, noNaN: true }), (scale) => {
        const { minor, major } = gridSpacing("auto", scale);
        assert.ok(minor * scale >= MIN_MINOR_PIXELS);
        assert.ok(minor === 0.1 || (minor / 10) * scale < MIN_MINOR_PIXELS);
        assert.equal(major, Number((minor * 10).toPrecision(12)));
      }),
    );
  });

  it("takes a spacing that the user sets, with a thick line every tenth", () => {
    assert.deepEqual(gridSpacing(5, 100), { minor: 5, major: 50 });
    assert.deepEqual(gridSpacing(0.1, 1), { minor: 0.1, major: 1 });
    assert.deepEqual([...GRID_SPACINGS], [0.1, 0.5, 1, 2, 5, 10]);
  });

  it("fades its thin lines in as the zoom spreads them", () => {
    const spacing = { minor: 1, major: 10 };
    assert.equal(minorStrength(spacing, 4), 0);
    assert.equal(minorStrength(spacing, 12), 0.5);
    assert.equal(minorStrength(spacing, 40), 1);
  });

  it("lays its lines across the artboard, a thick one every tenth, without drift", () => {
    const lines = gridLines({ minor: 0.1, major: 1 }, 2.05);
    assert.deepEqual(lines.major, [0, 1, 2]);
    assert.equal(lines.minor.length, 18);
    assert.equal(lines.minor[2], 0.3);
    const coarse = gridLines({ minor: 10, major: 100 }, 300);
    assert.deepEqual(coarse.major, [0, 100, 200, 300]);
    assert.equal(coarse.minor.length, 27);
    const huge = gridLines({ minor: 0.1, major: 1 }, 10_000);
    assert.equal(huge.major.length + huge.minor.length, MAX_LINES + 1);
    // The part of a side that shows alone, to the end of the working area of the X1,
    // its thick lines counted from the corner.
    const end = gridLines({ minor: 0.1, major: 1 }, 615, 613.75, 700);
    assert.deepEqual(end.major, [614, 615]);
    assert.equal(end.minor[0], 613.8);
    assert.equal(end.minor.at(-1), 614.9);
    assert.deepEqual(gridLines({ minor: 1, major: 10 }, 20, 30, 40), {
      minor: [],
      major: [],
    });
  });

  it("snaps a point to its nearest line", () => {
    assert.deepEqual(snapToGrid([12.34, -0.04], 0.5), [12.5, 0]);
    assert.deepEqual(snapToGrid([0.29, 0.31], 0.1), [0.3, 0.3]);
    assert.deepEqual(snapToGrid([14, 26], 10), [10, 30]);
  });
});

describe("the rulers", () => {
  it("put a label every 1, 2 or 5 times a power of ten, far enough apart", async () => {
    assert.equal(labelStep(100), 1);
    assert.equal(labelStep(30), 2);
    assert.equal(labelStep(3), 20);
    assert.equal(labelStep(1000), 0.1);
    assert.equal(labelStep(0.00001), 1_000_000);
    await fc.assert(
      fc.property(fc.double({ min: 0.01, max: 400, noNaN: true }), (scale) => {
        assert.ok(labelStep(scale) * scale >= LABEL_PIXELS);
      }),
    );
  });

  it("count from the corner of the artboard, with labels, half ticks and ticks", () => {
    const view = { scale: 10, offsetX: 40, offsetY: -25 };
    // 10 pixels per mm: a label every 10 mm, a tick every mm, a half tick at 5.
    const ticks = rulerTicks(view, "x", 300);
    const zero = ticks.find((tick) => tick.label === "0");
    assert.equal(zero?.at, 40);
    assert.equal(ticks.find((tick) => tick.label === "10")?.at, 140);
    assert.equal(
      ticks.find((tick) => tick.label === "-0"),
      undefined,
    );
    assert.equal(ticks.find((tick) => tick.at === 90)?.size, "half");
    assert.equal(ticks.find((tick) => tick.at === 50)?.size, "tick");
    // The ruler starts at the left edge of the screen, at -4 mm.
    assert.equal(ticks[0]?.at, 0);
    assert.ok(ticks.every((tick) => tick.at >= -10 && tick.at <= 310));
    // Down, the offset of y; at a step of 2, four parts and a half tick at 1.
    const down = rulerTicks({ scale: 30, offsetX: 0, offsetY: 0 }, "y", 120);
    assert.deepEqual(
      down.slice(0, 5).map((tick) => [tick.size, tick.label]),
      [
        ["label", "0"],
        ["tick", undefined],
        ["half", undefined],
        ["tick", undefined],
        ["label", "2"],
      ],
    );
    // At a step of 5, five parts and no half tick.
    const five = rulerTicks({ scale: 12, offsetX: 0, offsetY: 0 }, "x", 70);
    assert.deepEqual(
      five.slice(0, 6).map((tick) => tick.size),
      ["label", "tick", "tick", "tick", "tick", "label"],
    );
  });
});

describe("the status bar", () => {
  it("shows the zoom as the percentage of the real size, and positions with one decimal", () => {
    assert.equal(zoomPercent(96 / 25.4, 1), 100);
    assert.equal(zoomPercent(realScale(2), 2), 100);
    assert.equal(zoomPercent((2 * 96) / 25.4, 2), 100);
    assert.equal(zoomPercent(96 / 25.4 / 2, 1), 50);
    assert.equal(formatPosition(12.345), "12.3");
    assert.equal(formatPosition(-0.01), "0.0");
    assert.equal(formatPosition(7), "7.0");
  });
});
