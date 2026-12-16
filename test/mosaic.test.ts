import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Camera, Point, Rgba, View } from "../src/shared/camera/lens.ts";
import {
  emptyMosaic,
  frameView,
  type GreyTile,
  greyTile,
  LIGHT_BLOCK,
  laidPhoto,
  layPhoto,
  MOSAIC_MAX_PIXELS,
  MOSAIC_REACH,
  mosaicArea,
  mosaicFit,
  mosaicImage,
  mosaicPairs,
  mosaicPlan,
  mosaicPreview,
  type PairOffset,
  PREVIEW_SCALE,
  pairOffset,
  refitted,
  SECONDS_PER_STOP,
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
    assert.equal(plan.seconds, 15 * SECONDS_PER_STOP + 3);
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
        seconds: SECONDS_PER_STOP + 3,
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

  it("lays the light of two photos over all of their overlap, and their detail at a sharp seam in its middle", () => {
    // Two frames 60 mm wide, 20 mm apart, far taller than the detail photo, so that
    // only their sides count: the first a light grey with stripes a pixel wide, the
    // second lighter with fainter stripes the other way round.
    const mosaic = emptyMosaic({ x: 0, y: 0, width: 100, height: 20 }, 1);
    assert.deepEqual(
      [mosaic.width, mosaic.height, mosaic.block, mosaic.light.width],
      [100, 20, LIGHT_BLOCK, 50],
    );
    const striped = (grey: number, stripe: number) => {
      const made = photo(60, 20, 0);
      for (let at = 0; at < 60 * 20; at += 1) {
        made.data.fill(
          grey + (at % 2 === 0 ? stripe : -stripe),
          at * 4,
          at * 4 + 3,
        );
      }
      return made;
    };
    layPhoto(mosaic, striped(100, 20), [0, 0], {
      x: 0,
      y: -50,
      width: 60,
      height: 120,
    });
    layPhoto(mosaic, striped(140, -10), [40, 0], {
      x: 40,
      y: -50,
      width: 60,
      height: 120,
    });
    const image = mosaicImage(mosaic);
    const grey = (x: number) =>
      image.data[(10 * image.width + x) * 4] as number;
    // Each alone at its end, its stripes and all.
    assert.deepEqual(
      [grey(10), grey(11), grey(90), grey(91)],
      [120, 80, 130, 150],
    );
    // The light: the mean of each pair of stripes, from the one's to the other's over
    // all of the overlap, about half and half in its middle.
    const light = Array.from(
      { length: 50 },
      (_, pair) => (grey(2 * pair) + grey(2 * pair + 1)) / 2,
    );
    assert.deepEqual([light[19], light[30]], [100, 140]);
    for (let pair = 20; pair <= 30; pair += 1) {
      assert.ok(
        (light[pair] as number) >= (light[pair - 1] as number),
        `${light}`,
      );
    }
    assert.ok(Math.abs((light[25] as number) - 122) <= 4, `${light}`);
    // The detail: the first's stripes, 40 apart, until a few mm before the middle;
    // the second's, 20 apart the other way, from a few mm after it.
    assert.ok(Math.abs(grey(46) - grey(47) - 40) <= 3);
    assert.ok(Math.abs(grey(54) - grey(55) + 20) <= 3);
    assert.equal(image.data[(10 * image.width + 50) * 4 + 3], 255);
  });

  it("lays a photo made straight where its frame lies, with its grey and the preview asked, and nothing where it misses", () => {
    const area = { x: 0, y: 0, width: 4, height: 2 };
    const raw = photo(8, 4, 80);
    // Made straight as it is, by the view that it was asked for.
    const views: View[] = [];
    const straighten = (given: Rgba, _camera: Camera, view: View) => {
      views.push(view);
      return given;
    };
    const camera = {} as Camera;
    const mosaic = emptyMosaic(area, 2);
    const laid = laidPhoto(
      { mosaic, photo: raw, camera, frame: area, z: 5, preview: true },
      straighten,
    );
    const expected = emptyMosaic(area, 2);
    layPhoto(expected, raw, [0, 0], area);
    assert.equal(laid.mosaic, mosaic);
    assert.deepEqual(laid.mosaic, expected);
    assert.deepEqual(laid.grey, greyTile(raw, [0, 0], 2));
    assert.deepEqual(laid.preview, mosaicPreview(expected));
    assert.deepEqual(views, [
      { left: 0, top: 0, width: 4, height: 2, z: 5, scale: 2 },
    ]);
    // A frame beyond the detail photo leaves it as it was and makes nothing straight.
    const frame = { x: 50, y: 50, width: 4, height: 2 };
    assert.deepEqual(
      laidPhoto(
        { mosaic, photo: raw, camera, frame, z: 5, preview: false },
        straighten,
      ),
      { mosaic, grey: null, preview: null },
    );
    assert.deepEqual(mosaic, expected);
    assert.equal(views.length, 1);
  });

  it("passes over what a photo doesn't see, and the detail photo stays clear there", () => {
    const mosaic = emptyMosaic({ x: 10, y: 10, width: 4, height: 2 }, 2);
    const frame = { x: 10, y: 10, width: 4, height: 2 };
    // Its first column unseen.
    layPhoto(mosaic, photo(8, 4, 80, true), [0, 0], frame);
    const image = mosaicImage(mosaic);
    assert.deepEqual(greyAt(image, 0, 0), [0, 0]);
    assert.deepEqual(greyAt(image, 1, 0), [80, 255]);
    assert.deepEqual(greyAt(image, 7, 3), [80, 255]);
    assert.equal(mosaic.weights[0], 0);
    // A photo that shows nothing at all leaves it all as it was.
    const blind = emptyMosaic({ x: 0, y: 0, width: 4, height: 4 }, 1);
    const nothing = photo(4, 4, 90);
    for (let at = 3; at < nothing.data.length; at += 4) {
      nothing.data[at] = 0;
    }
    layPhoto(blind, nothing, [0, 0], { x: 0, y: 0, width: 4, height: 4 });
    assert.ok(mosaicImage(blind).data.every((value) => value === 0));
    assert.ok(blind.light.weights.every((weight) => weight === 0));
  });

  it("finds the part of a frame that lies on the detail photo, on its own pixels", () => {
    const mosaic = emptyMosaic({ x: 100, y: 50, width: 20, height: 10 }, 2);
    // A frame half before the area: from its 10.25th mm on, the middle of the
    // detail photo's first pixel at 0.25 mm.
    assert.deepEqual(
      frameView(mosaic, { x: 90, y: 45, width: 20, height: 30 }),
      {
        left: 10,
        top: 5,
        width: 10,
        height: 10,
        at: [0, 0],
      },
    );
    // A frame from 110.3 mm: the first pixel whose middle it covers begins at 110.5.
    const inside = frameView(mosaic, { x: 110.3, y: 52, width: 5, height: 5 });
    assert.ok(inside);
    assert.ok(Math.abs(inside.left - 0.2) < 1e-9);
    assert.deepEqual(
      [inside.top, inside.width, inside.height, inside.at],
      [0, 5, 5, [21, 4]],
    );
    assert.equal(
      frameView(mosaic, { x: 130, y: 50, width: 5, height: 5 }),
      null,
    );
    assert.equal(
      frameView(mosaic, { x: 100, y: 0, width: 5, height: 40 }),
      null,
    );
  });

  it("finds how two photos lie against each other where they overlap, along each axis where it can tell", () => {
    const scale = 4;
    // A material with marks at random, each 1.5 mm across, at a scale of 4 px/mm.
    let seed = 7;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const marks = Array.from({ length: 160 }, () => [
      random() * 120,
      random() * 80,
    ]);
    const textured = (x: number, y: number) =>
      marks.some(
        ([mx, my]) => Math.hypot(x - (mx as number), y - (my as number)) < 0.75,
      )
        ? 40
        : 200;
    // Lines down only, here and there: nothing to tell along them.
    const lines = Array.from({ length: 30 }, () => random() * 120);
    const lined = (x: number) =>
      lines.some((line) => Math.abs(x - line) < 0.4) ? 40 : 200;
    // A tile of a scene, its first pixel at a pixel of the detail photo, what it shows
    // shifted by some mm.
    const tile = (
      scene: (x: number, y: number) => number,
      [atX, atY]: Point,
      [width, height]: Point,
      [shiftX, shiftY]: Point = [0, 0],
    ): GreyTile => {
      const made = photo(width, height, 0);
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          made.data.fill(
            scene(
              (atX + x + 0.5) / scale - shiftX,
              (atY + y + 0.5) / scale - shiftY,
            ),
            (y * width + x) * 4,
            (y * width + x) * 4 + 3,
          );
        }
      }
      return greyTile(made, [atX, atY], scale);
    };
    const one = tile(textured, [0, 0], [240, 240]);
    // The second 30 mm on, its material shown 1.25 mm right of and 0.5 mm above the
    // first's.
    const two = tile(textured, [120, 40], [240, 240], [1.25, -0.5]);
    const found = pairOffset(one, two, scale);
    assert.ok(found);
    assert.deepEqual(found.weight, [1, 1]);
    assert.ok(Math.abs(found.offset[0] - 1.25) < 0.05, `${found.offset}`);
    assert.ok(Math.abs(found.offset[1] + 0.5) < 0.05, `${found.offset}`);
    // Along lines down, only across them.
    const across = pairOffset(
      tile(lined, [0, 0], [240, 240]),
      tile(lined, [120, 40], [240, 240], [0.75, 0]),
      scale,
    );
    assert.ok(across);
    assert.deepEqual(across.weight, [1, 0]);
    assert.ok(Math.abs(across.offset[0] - 0.75) < 0.05, `${across.offset}`);
    // Shifted farther than the reach, it matches best at its end, which may lie
    // beyond: that axis counts for nothing.
    const far = pairOffset(
      one,
      tile(textured, [120, 40], [240, 240], [MOSAIC_REACH + 0.2, 0]),
      scale,
    );
    assert.deepEqual(far?.weight[0], 0);
    // Plain photos, and photos that hardly overlap, match nowhere.
    const plain = (_x: number, _y: number) => 128;
    assert.equal(
      pairOffset(
        tile(plain, [0, 0], [240, 240]),
        tile(plain, [120, 40], [240, 240]),
        scale,
      ),
      null,
    );
    assert.equal(
      pairOffset(one, tile(textured, [200, 0], [240, 240]), scale),
      null,
    );
    assert.equal(
      pairOffset(one, tile(textured, [0, 200], [240, 240]), scale),
      null,
    );
    // Each two that overlap, by their numbers.
    const pairs = mosaicPairs(
      [one, two, tile(textured, [400, 0], [240, 240])],
      scale,
    );
    assert.deepEqual(
      pairs.map((pair) => [pair.one, pair.two]),
      [[0, 1]],
    );
  });

  it("finds the detail through the light: a grey that changes slowly counts for nothing, nor does what a photo doesn't see", () => {
    const made = photo(10, 10, 0);
    for (let y = 0; y < 10; y += 1) {
      for (let x = 0; x < 10; x += 1) {
        made.data.fill(50 + 10 * x, (y * 10 + x) * 4, (y * 10 + x) * 4 + 3);
        // The left half unseen.
        made.data[(y * 10 + x) * 4 + 3] = x < 5 ? 0 : 255;
      }
    }
    const tile = greyTile(made, [3, 4], 2);
    assert.deepEqual([tile.width, tile.height, tile.at], [10, 10, [3, 4]]);
    assert.equal(tile.seen[4], 0);
    assert.equal(tile.seen[5], 1);
    // Unseen and far from what is seen: nothing.
    assert.equal(tile.grey[0], 0);
    // A ramp, as the light that falls off: in the middle of what is seen, nothing.
    assert.ok(Math.abs(tile.grey[5 * 10 + 7] as number) < 1e-4);
  });

  it("finds a scale and a shift of each photo from how they match, leaving out a match far off", () => {
    // Nine photos 80 mm apart across and 100 mm down; the material 1 % farther than
    // the photos were made straight for shows it 1 % smaller, and the head stopped a
    // little off at each.
    const corners: Point[] = [];
    for (let row = 0; row < 3; row += 1) {
      for (let column = 0; column < 3; column += 1) {
        corners.push([column * 80, row * 100]);
      }
    }
    const shifts: Point[] = corners.map(([x, y]) => [
      0.2 * Math.sin(x + y),
      0.2 * Math.cos(x - 2 * y),
    ]);
    const pairs: PairOffset[] = [];
    corners.forEach((one, at) => {
      corners.forEach((two, other) => {
        if (other > at) {
          pairs.push({
            one: at,
            two: other,
            offset: ([0, 1] as const).map(
              (axis) =>
                two[axis] * 0.01 -
                one[axis] * 0.01 +
                (shifts[other] as Point)[axis] -
                (shifts[at] as Point)[axis],
            ) as unknown as Point,
            weight: [1, 1],
          });
        }
      });
    });
    // One match far off, and one along an axis that couldn't tell.
    pairs.push({ one: 0, two: 4, offset: [3, -2], weight: [1, 1] });
    pairs.push({ one: 1, two: 2, offset: [0, 9], weight: [1, 0] });
    const fit = mosaicFit(corners, pairs);
    // Matches alone can't tell the scale from shifts that grow across the photos, which
    // the scale takes: all photos agree as they were, but the one far off.
    assert.ok(Math.abs(fit.scale - 0.01) < 0.002, `${fit.scale}`);
    const agreed = (pair: PairOffset, axis: 0 | 1) =>
      ((corners[pair.two] as Point)[axis] -
        (corners[pair.one] as Point)[axis]) *
        fit.scale +
      (fit.shifts[pair.two] as Point)[axis] -
      (fit.shifts[pair.one] as Point)[axis] -
      pair.offset[axis];
    for (const pair of pairs.slice(0, -2)) {
      assert.ok(Math.abs(agreed(pair, 0)) < 0.01, `${pair.one}, ${pair.two}`);
      assert.ok(Math.abs(agreed(pair, 1)) < 0.01, `${pair.one}, ${pair.two}`);
    }
    assert.ok(Math.abs(agreed(pairs.at(-2) as PairOffset, 0)) > 2);
    assert.ok(Math.abs(agreed(pairs.at(-2) as PairOffset, 1)) > 2);
    assert.ok(Math.abs(agreed(pairs.at(-1) as PairOffset, 1)) > 8);
    // Without matches, or where they say what can't be, nothing changes.
    assert.deepEqual(mosaicFit(corners, []), {
      scale: 0,
      shifts: corners.map(() => [0, 0]),
    });
    assert.deepEqual(
      mosaicFit(
        [
          [0, 0],
          [80, 0],
        ],
        [{ one: 0, two: 1, offset: [20, 0], weight: [1, 1] }],
      ),
      {
        scale: 0,
        shifts: [
          [0, 0],
          [0, 0],
        ],
      },
    );
  });

  it("makes a photo straight again where the material lies and the head stopped", () => {
    // The camera's centre 120 mm before the frame's origin: a photo made straight at
    // 80 mm, showing the material 1 % smaller, lies at 82 mm; its shift was 1 % less
    // than the head's error.
    const again = refitted([100, 50], 80, -120, {
      scale: 0.01,
      shift: [0.99, -0.495],
    });
    assert.ok(Math.abs(again.z - (-120 + 200 / 0.99)) < 1e-9);
    assert.ok(Math.abs((again.corner[0] as number) - 99) < 1e-9);
    assert.ok(Math.abs((again.corner[1] as number) - 50.5) < 1e-9);
  });

  it("shows the detail photo as it grows, small, clear where no photo lies yet", () => {
    const mosaic = emptyMosaic({ x: 0, y: 0, width: 20, height: 10 }, 8);
    layPhoto(mosaic, photo(80, 80, 120), [0, 0], {
      x: 0,
      y: 0,
      width: 10,
      height: 10,
    });
    const { image, scale } = mosaicPreview(mosaic);
    assert.equal(scale, PREVIEW_SCALE);
    assert.deepEqual([image.width, image.height], [40, 20]);
    assert.deepEqual(greyAt(image, 0, 0), [120, 255]);
    assert.deepEqual(greyAt(image, 19, 19), [120, 255]);
    assert.deepEqual(greyAt(image, 20, 0), [0, 0]);
    // A detail photo coarser than the window's is shown as it is.
    assert.equal(mosaicPreview(emptyMosaic(mosaic.area, 1)).scale, 1);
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
      const frame = { x: hx - 10, y: hy - 5, width: 40, height: 30 };
      const view = frameView(mosaic, frame);
      assert.ok(view);
      // What the camera sees there, cut from the picture.
      const seen = photo(view.width, view.height, 0);
      for (let y = 0; y < view.height; y += 1) {
        for (let x = 0; x < view.width; x += 1) {
          seen.data[(y * view.width + x) * 4] = source.data[
            ((view.at[1] + 5 + y) * 120 + view.at[0] + 5 + x) * 4
          ] as number;
        }
      }
      layPhoto(mosaic, seen, view.at, frame);
    }
    const image = mosaicImage(mosaic);
    let worst = 0;
    for (let y = 0; y < 60; y += 1) {
      for (let x = 0; x < 100; x += 1) {
        const [grey, alpha] = greyAt(image, x, y);
        assert.equal(alpha, 255);
        worst = Math.max(
          worst,
          Math.abs(
            (grey as number) -
              (source.data[((y + 5) * 120 + x + 5) * 4] as number),
          ),
        );
      }
    }
    assert.ok(worst <= 1, `${worst}`);
  });
});
