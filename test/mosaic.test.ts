import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Rgba } from "../src/shared/camera/lens.ts";
import {
  emptyMosaic,
  layPhoto,
  MOSAIC_MAX_PIXELS,
  mosaicArea,
  mosaicPlan,
} from "../src/shared/camera/mosaic.ts";

const BED = { width: 615, height: 320 };
const FRAME = { width: 150, height: 130 };
const OFFSET = [-95, -80] as const;

/** A photo of one grey at a scale, all of it seen, or with its first column unseen. */
function photo(width: number, height: number, grey: number, blind = false) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let at = 0; at < width * height; at += 1) {
    data.set([grey, grey, grey, blind && at % width === 0 ? 0 : 255], at * 4);
  }
  return { data, width, height } satisfies Rgba;
}

/** The grey of a pixel of a picture. */
const greyAt = (image: Rgba, x: number, y: number) => [
  image.data[(y * image.width + x) * 4],
  image.data[(y * image.width + x) * 4 + 3],
];

describe("the detail photo of the close camera", () => {
  it("covers the whole bed in rows of stops, each row the other way, at a scale that fits", () => {
    const plan = mosaicPlan(null, BED, FRAME, OFFSET, 8);
    assert.ok(plan);
    assert.deepEqual(plan.area, { x: 0, y: 0, width: 615, height: 320 });
    // 4920 × 2560 px at 8 px/mm would be too many: 6.37 px/mm keeps within them.
    assert.equal(plan.scale, 6.37);
    assert.ok(615 * 320 * plan.scale ** 2 <= MOSAIC_MAX_PIXELS);
    assert.equal(plan.seconds, 15 * 6 + 3);
    assert.deepEqual(plan.stops.slice(0, 6), [
      [95, 80],
      [211.25, 80],
      [327.5, 80],
      [443.75, 80],
      [560, 80],
      [560, 175],
    ]);
    assert.deepEqual(plan.stops.at(-1), [560, 270]);
    assert.equal(plan.stops.length, 15);
  });

  it("keeps the area and the head within the bed, and takes none beyond it", () => {
    // A corner of the bed: one photo in the middle of the part on the bed, the head
    // at its edge.
    assert.deepEqual(
      mosaicPlan(
        { x: -50, y: 300, width: 100, height: 100 },
        BED,
        FRAME,
        OFFSET,
        8,
      ),
      {
        area: { x: 0, y: 300, width: 50, height: 20 },
        stops: [[45, 320]],
        scale: 8,
        seconds: 9,
      },
    );
    assert.equal(
      mosaicPlan(
        { x: 700, y: 0, width: 10, height: 10 },
        BED,
        FRAME,
        OFFSET,
        8,
      ),
      null,
    );
    assert.equal(
      mosaicPlan(
        { x: 10, y: 10, width: 0.5, height: 10 },
        BED,
        FRAME,
        OFFSET,
        8,
      ),
      null,
    );
  });

  it("takes the selection, else the largest piece of the zone, else the whole bed", () => {
    const chosen = { x: 1, y: 2, width: 3, height: 4 };
    assert.equal(mosaicArea(chosen, []), chosen);
    const zone = [
      [
        [10, 10],
        [20, 10],
        [20, 20],
        [10, 20],
      ],
      [
        [100, 50],
        [300, 50],
        [300, 150],
        [100, 150],
      ],
      // A hole of the large piece.
      [
        [150, 80],
        [150, 90],
        [160, 90],
      ],
    ] as const;
    assert.deepEqual(mosaicArea(null, zone), {
      x: 100,
      y: 50,
      width: 200,
      height: 100,
    });
    assert.equal(mosaicArea(null, []), null);
    assert.equal(mosaicArea(null, undefined), null);
  });

  it("lays the photos where the head was, their seam blended over the overlap", () => {
    const mosaic = emptyMosaic({ x: 0, y: 0, width: 10, height: 5 }, 1);
    assert.deepEqual(
      [mosaic.image.width, mosaic.image.height, mosaic.weights.length],
      [10, 5, 50],
    );
    layPhoto(mosaic, photo(6, 5, 100), 1, [0, 0]);
    layPhoto(mosaic, photo(6, 5, 200), 1, [4, 0]);
    // Each alone at its end; in the overlap, more of the one whose middle is nearer.
    assert.deepEqual(greyAt(mosaic.image, 0, 2), [100, 255]);
    assert.deepEqual(greyAt(mosaic.image, 9, 2), [200, 255]);
    assert.deepEqual(greyAt(mosaic.image, 4, 2), [125, 255]);
    assert.deepEqual(greyAt(mosaic.image, 5, 2), [175, 255]);
  });

  it("passes over what a photo doesn't see, and what lies beyond the detail photo", () => {
    const mosaic = emptyMosaic({ x: 10, y: 10, width: 4, height: 2 }, 2);
    // A finer photo, half of it before the area, its first column unseen.
    layPhoto(mosaic, photo(12, 4, 80, true), 4, [9, 10]);
    assert.deepEqual(greyAt(mosaic.image, 0, 0), [80, 255]);
    assert.deepEqual(greyAt(mosaic.image, 3, 1), [80, 255]);
    assert.deepEqual(greyAt(mosaic.image, 4, 0), [0, 0]);
    const blind = emptyMosaic({ x: 0, y: 0, width: 2, height: 1 }, 1);
    layPhoto(blind, photo(1, 1, 90, true), 1, [0, 0]);
    assert.deepEqual(greyAt(blind.image, 0, 0), [0, 0]);
    assert.equal(blind.weights[0], 0);
  });

  it("puts a picture together again from the photos that a plan takes of it", () => {
    // A picture of the bed at 1 px/mm, a pattern of greys, and a camera of 40 × 30 mm
    // beside the head, which a plan moves over an area of it.
    const bed = { width: 120, height: 80 };
    const source = photo(120, 80, 0);
    for (let at = 0; at < 120 * 80; at += 1) {
      source.data[at * 4] = (at * 37) % 251;
    }
    const plan = mosaicPlan(
      { x: 5, y: 5, width: 100, height: 60 },
      bed,
      { width: 40, height: 30 },
      [-10, -5],
      1,
    );
    assert.ok(plan);
    assert.equal(plan.stops.length, 16);
    const mosaic = emptyMosaic(plan.area, plan.scale);
    for (const [hx, hy] of plan.stops) {
      const [cx, cy] = [hx - 10, hy - 5];
      // What the camera sees there, cut from the picture.
      const seen = photo(40, 30, 0);
      for (let y = 0; y < 30; y += 1) {
        for (let x = 0; x < 40; x += 1) {
          seen.data[(y * 40 + x) * 4] = source.data[
            ((cy + y) * 120 + cx + x) * 4
          ] as number;
        }
      }
      layPhoto(mosaic, seen, 1, [cx, cy]);
    }
    const wrong: number[][] = [];
    for (let y = 0; y < 60; y += 1) {
      for (let x = 0; x < 100; x += 1) {
        const [grey, alpha] = greyAt(mosaic.image, x, y);
        if (
          alpha !== 255 ||
          grey !== source.data[((y + 5) * 120 + x + 5) * 4]
        ) {
          wrong.push([x, y]);
        }
      }
    }
    assert.deepEqual(wrong, []);
  });
});
