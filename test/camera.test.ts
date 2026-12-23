import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  boardError,
  type Camera,
  cameraCentre,
  cameraOf,
  pixelOf,
  type Rgba,
  rotationOf,
  straightened,
  turnedLeft,
} from "../src/shared/camera/lens.ts";
import {
  innermostPoint,
  MATERIAL_MARGIN,
  materialOf,
  zoneOf,
} from "../src/shared/camera/material.ts";
import { inZone } from "../src/shared/document/bed.ts";

/** A lens without distortion, a millimetre to a pixel at a metre. */
const LENS = {
  fx: 1000,
  fy: 1000,
  cx: 50,
  cy: 40,
  k1: 0,
  k2: 0,
  k3: 0,
  k4: 0,
  k5: 0,
  k6: 0,
  p1: 0,
  p2: 0,
};

/**
 * A calibration of a camera a metre above the frame, looking straight down, whose
 * board's pixels lie 2 to the left of and 3 below where the model puts them.
 */
const CALIBRATION = {
  once_calib: {
    camera_rvec: [[0], [0], [0]],
    camera_tvec: [[0], [0], [1000]],
    object_points: [
      [
        [0, 0, 0],
        [10, 0, 0],
        [0, 10, 0],
      ],
    ],
    img_points: [
      [
        [48, 43],
        [58, 43],
        [48, 53],
      ],
    ],
    img_w: 100,
    img_h: 80,
    work_w: 782,
    work_h: 360,
    z: 0,
  },
};

const near = (one: number, two: number, within = 1e-9) =>
  assert.ok(Math.abs(one - two) <= within, `${one} is not ${two}`);

describe("the cameras of the X1", () => {
  it("turns as a rotation vector says", () => {
    assert.deepEqual(rotationOf([0, 0, 0]), [1, 0, 0, 0, 1, 0, 0, 0, 1]);
    const quarter = rotationOf([0, 0, Math.PI / 2]);
    [0, -1, 0, 1, 0, 0, 0, 0, 1].forEach((value, at) => {
      near(quarter[at] as number, value);
    });
  });

  it("reads the lens and the calibration, and says what they lack", () => {
    const camera = cameraOf(
      JSON.stringify(LENS),
      JSON.stringify(CALIBRATION),
    ) as Camera;
    assert.deepEqual(camera.shift, [2, -3]);
    assert.deepEqual(camera.photo, { width: 100, height: 80 });
    assert.deepEqual(camera.frame, { width: 782, height: 360 });
    assert.equal(camera.boardZ, 0);
    assert.deepEqual(pixelOf(camera, 0, 0, 0), [48, 43]);
    assert.deepEqual(pixelOf(camera, 10, 10, 0), [58, 53]);
    near(boardError(camera, CALIBRATION), 0);
    near(boardError(camera, JSON.stringify(CALIBRATION)), 0);
    assert.match(cameraOf("{", CALIBRATION) as string, /no JSON object/);
    assert.match(cameraOf(5, CALIBRATION) as string, /no JSON object/);
    assert.match(
      cameraOf({ ...LENS, k6: "0" }, CALIBRATION) as string,
      /lacks one of fx/,
    );
    assert.match(cameraOf(LENS, "{") as string, /has no once_calib/);
    assert.match(
      cameraOf(LENS, { once_calib: "x" }) as string,
      /has no once_calib/,
    );
    const wrong = (patch: Record<string, unknown>) =>
      cameraOf(LENS, { once_calib: { ...CALIBRATION.once_calib, ...patch } });
    for (const patch of [
      { camera_rvec: [1, 2] },
      { camera_tvec: "x" },
      { object_points: [[[0, 0, Number.NaN]]] },
      { object_points: [] },
      { object_points: [[0, 0]] },
      { img_points: [[0, 0]] },
      { img_w: 0 },
      { z: null },
    ]) {
      assert.match(
        wrong(patch) as string,
        /lacks its turn/,
        JSON.stringify(patch),
      );
    }
  });

  it("reads a calibration of the photo turned a quarter, as the close camera's sensor lies on its side, its lens turned with it", () => {
    const lens = { ...LENS, fy: 1010, cx: 60, p1: 0.01, p2: 0.02 };
    // The board's pixels on the photo turned left, 80 × 100: the lens's middle at
    // 60, 40 of the photo lies at 40, 39 of the turned one.
    const calibration = {
      once_calib: {
        ...CALIBRATION.once_calib,
        img_points: [
          [40, 39],
          [50.1, 39],
          [40, 49],
        ],
      },
    };
    const turned = cameraOf(lens, calibration, true) as Camera;
    assert.deepEqual(turned.lens, {
      fx: 1010,
      fy: 1000,
      cx: 40,
      cy: 39,
      k: [0, 0, 0, 0, 0, 0],
      p1: -0.02,
      p2: 0.01,
    });
    assert.deepEqual(turned.photo, { width: 80, height: 100 });
    // The board's pixels lie where the turned model puts them, within a hundredth.
    near(turned.shift[0], 0, 0.01);
    near(turned.shift[1], 0, 0.01);
    near(boardError(turned, calibration), 0, 0.01);
    // Read as a photo that isn't turned, they lie some 20 pixels off.
    const flat = cameraOf(lens, calibration) as Camera;
    near(flat.shift[0], 20, 0.05);
    near(flat.shift[1], 1, 0.05);
  });

  it("puts a point where the lens bends it", () => {
    const bent = (lens: Partial<typeof LENS>) =>
      cameraOf({ ...LENS, ...lens }, CALIBRATION) as Camera;
    // Without the shift that the board gives each lens.
    const at = (camera: Camera) => {
      const [u, v] = pixelOf(camera, 100, 0, 0);
      return [u + camera.shift[0], v + camera.shift[1]];
    };
    const [u, v] = at(bent({ k1: 0.1, p1: 0.01 }));
    near(u as number, 150.1, 1e-9);
    near(v as number, 40.1, 1e-9);
    const [u2, v2] = at(bent({ k1: 0.1, k4: 0.1, p2: 0.01 }));
    near(u2 as number, 150.3, 1e-9);
    near(v2 as number, 40, 1e-9);
  });

  it("puts a point where a camera that leans sees it through every bend of its lens", () => {
    const camera = cameraOf(
      {
        fx: 1000,
        fy: 1100,
        cx: 50,
        cy: 40,
        k1: 0.3,
        k2: -0.2,
        k3: 0.15,
        k4: 0.1,
        k5: -0.12,
        k6: 0.08,
        p1: 0.004,
        p2: -0.003,
      },
      {
        once_calib: {
          ...CALIBRATION.once_calib,
          camera_rvec: [[0.3], [-0.2], [0.5]],
          camera_tvec: [[12], [-7], [900]],
        },
      },
    ) as Camera;
    // The numbers come from OpenCV's formulas worked out apart from this code, the turn
    // as the series of its matrix.
    for (const [[x, y, z], u, v] of [
      [[200, -150, 30], 323.12393787614025, -23.556976404977533],
      [[-300, 250, -40], -401.9342515072429, 153.61544983609537],
    ] as const) {
      const pixel = pixelOf(camera, x, y, z);
      near(pixel[0] + camera.shift[0], u, 1e-6);
      near(pixel[1] + camera.shift[1], v, 1e-6);
    }
    [-241.439376, -197.80594018, -844.25875047].forEach((value, axis) => {
      near(cameraCentre(camera)[axis] as number, value, 1e-6);
    });
  });

  it("makes a photo straight onto the frame, black where the photo ends", () => {
    const camera = cameraOf(LENS, {
      once_calib: {
        ...CALIBRATION.once_calib,
        img_points: [
          [
            [50, 40],
            [60, 40],
            [50, 50],
          ],
        ],
      },
    }) as Camera;
    const photo: Rgba = {
      width: 100,
      height: 80,
      data: Uint8ClampedArray.from({ length: 100 * 80 * 4 }, (_, at) => {
        const [pixel, channel] = [Math.floor(at / 4), at % 4];
        return [(pixel % 100) * 2, Math.floor(pixel / 100) * 2, 7, 255][
          channel
        ] as number;
      }),
    };
    const view = straightened(photo, camera, {
      left: -50,
      top: -40,
      width: 120,
      height: 100,
      z: 0,
      scale: 1,
    });
    assert.equal(view.width, 120);
    assert.equal(view.height, 100);
    const pixel = (x: number, y: number) =>
      Array.from(view.data.subarray((y * 120 + x) * 4, (y * 120 + x) * 4 + 4));
    assert.deepEqual(pixel(0, 0), [1, 1, 7, 255]);
    assert.deepEqual(pixel(5, 3), [11, 7, 7, 255]);
    assert.deepEqual(pixel(10, 20), [21, 41, 7, 255]);
    assert.deepEqual(pixel(98, 78), [197, 157, 7, 255]);
    // Clear where the photo ends.
    assert.deepEqual(pixel(99, 20), [0, 0, 0, 0]);
    assert.deepEqual(pixel(10, 99), [0, 0, 0, 0]);
    assert.deepEqual(
      straightened(photo, camera, {
        left: 0,
        top: 0,
        width: 0.1,
        height: 0.1,
        z: 0,
        scale: 1,
      }).width,
      1,
    );
  });
});

describe("a photo turned", () => {
  it("turns a quarter counter-clockwise, the right edge to the top", () => {
    // 3 × 2 pixels, each red as its number, its green, blue and alpha by it as well.
    const image: Rgba = {
      width: 3,
      height: 2,
      data: Uint8ClampedArray.from(
        { length: 24 },
        (_, at) => Math.floor(at / 4) + (at % 4) * 50,
      ),
    };
    const turned = turnedLeft(image);
    assert.equal(turned.width, 2);
    assert.equal(turned.height, 3);
    assert.deepEqual(
      Array.from(turned.data),
      [2, 5, 1, 4, 0, 3].flatMap((pixel) =>
        [0, 50, 100, 150].map((channel) => pixel + channel),
      ),
    );
  });
});

/** A rectangle in mm holds a point in mm. */
const within = (
  [x, y]: readonly [number, number],
  left: number,
  top: number,
  width: number,
  height: number,
) => x >= left && y >= top && x < left + width && y < top + height;

/**
 * A straight photo at 4 pixels per mm of 200 × 120 mm of honeycomb, dark cells of
 * 6 mm in bright walls, with, where asked: a sheet of wood with a hole and a burn, a
 * sheet of black acrylic, and a scrap too small to count.
 */
function bed(material: boolean): Rgba {
  const scale = 4;
  const [width, height] = [200 * scale, 120 * scale];
  const data = new Uint8ClampedArray(width * height * 4);
  let seed = 11;
  const noise = () => {
    seed = (seed * 16_807) % 2_147_483_647;
    return (seed / 2_147_483_647 - 0.5) * 6;
  };
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const mm = [(x + 0.5) / scale, (y + 0.5) / scale] as const;
      let grey = mm[0] % 6 < 1 || mm[1] % 6 < 1 ? 225 : 35;
      if (material) {
        if (within(mm, 10, 10, 100, 70) && !within(mm, 82, 45, 14, 14)) {
          grey = 170;
          // Burns: a speck, smaller than MIN_HOLE and so the wood's own as the specks
          // of a grain are, a mark and a patch as large as a sheet of its own.
          if (
            within(mm, 90, 22, 0.5, 0.5) ||
            within(mm, 24, 24, 8, 8) ||
            within(mm, 42, 40, 26, 26)
          ) {
            grey = 50;
          }
        }
        if (within(mm, 125, 20, 60, 50)) {
          grey = 30;
        }
        if (within(mm, 125, 90, 15, 15)) {
          grey = 150;
        }
      }
      const at = (y * width + x) * 4;
      const value = grey + noise();
      data[at] = value;
      data[at + 1] = value;
      data[at + 2] = value;
      data[at + 3] = 255;
    }
  }
  return { data, width, height };
}

describe("the material on the bed", () => {
  it("finds the sheets, their holes and burns, and not the honeycomb or a scrap", () => {
    const found = materialOf(bed(true), 4);
    assert.equal(found.pieces.length, 2);
    const [wood, acrylic] = found.pieces as [
      (typeof found.pieces)[number],
      (typeof found.pieces)[number],
    ];
    // Its outline, the hole, the mark and the patch.
    assert.equal(wood.loops.length, 4);
    near(wood.area, 100 * 70 - 14 * 14 - 26 * 26 - 8 * 8, 200);
    near(wood.box.x, 10, 1);
    near(wood.box.y, 10, 1);
    near(wood.box.width, 100, 1.5);
    near(wood.box.height, 70, 1.5);
    near(wood.grey, 170, 3);
    // A dark sheet loses an edge as wide as the window of the measure, never more.
    assert.ok(acrylic.box.x >= 125 && acrylic.box.x <= 128, `${acrylic.box.x}`);
    assert.ok(acrylic.box.y >= 20 && acrylic.box.y <= 23, `${acrylic.box.y}`);
    assert.ok(acrylic.box.x + acrylic.box.width <= 185, `${acrylic.box.width}`);
    assert.ok(
      acrylic.box.y + acrylic.box.height <= 70,
      `${acrylic.box.height}`,
    );
    assert.ok(acrylic.box.width >= 54 && acrylic.box.height >= 44);
    near(acrylic.grey, 30, 3);
    // The zone keeps the margin from each edge, the hole and each burn.
    const zone = zoneOf(found.mask);
    assert.equal(zone.length, 5);
    for (const [point, inside] of [
      [[20, 60], true],
      [[10 + MATERIAL_MARGIN / 2, 40], false],
      [[89, 52], false],
      [[55, 53], false],
      [[28, 28], false],
      [[90.25, 22.25], true],
      [[155, 45], true],
      [[132, 97], false],
      [[115, 100], false],
    ] as const) {
      assert.equal(inZone(zone, point), inside, `${point}`);
    }
  });

  it("cuts a burn with soft edges out of the wood around it", () => {
    // A sheet over all the photo, scorched in its middle, darkest at the centre.
    const [width, height] = [480, 480];
    let seed = 5;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let at = 0; at < width * height; at += 1) {
      seed = (seed * 16_807) % 2_147_483_647;
      const [x, y] = [
        ((at % width) + 0.5) / 4 - 60,
        (Math.floor(at / width) + 0.5) / 4 - 60,
      ];
      const r = Math.hypot(x, y);
      const value =
        Math.min(170, 50 + Math.max(0, (120 * (r - 6)) / 25)) +
        (seed / 2_147_483_647 - 0.5) * 4;
      data.fill(value, at * 4, at * 4 + 3);
      data[at * 4 + 3] = 255;
    }
    const found = materialOf({ data, width, height }, 4);
    assert.equal(found.pieces.length, 1);
    // Its outline and the burn's, and maybe a speck where the burn's edge meets the noise.
    assert.ok((found.pieces[0]?.loops.length as number) >= 2);
    const zone = zoneOf(found.mask);
    assert.equal(zone.length, 2);
    assert.equal(inZone(zone, [60, 60]), false);
    assert.equal(inZone(zone, [60, 60 + 15]), false);
    assert.equal(inZone(zone, [60, 60 + 25]), true);
    assert.equal(inZone(zone, [10, 10]), true);
  });

  it("finds none where the photo ends, nor outside the area asked for", () => {
    // The bare honeycomb, its right part clear black as a straight photo ends.
    const photo = bed(false);
    for (let at = 0; at < photo.width * photo.height; at += 1) {
      if (at % photo.width >= 150 * 4) {
        (photo.data as Uint8ClampedArray).fill(0, at * 4, at * 4 + 4);
      }
    }
    assert.equal(materialOf(photo, 4).pieces.length, 0);
    // The wood within the area, cut at its edge, and the acrylic beyond it.
    const found = materialOf(bed(true), 4, {
      x: 0,
      y: 0,
      width: 60,
      height: 120,
    });
    assert.equal(found.pieces.length, 1);
    near(found.pieces[0]?.box.x as number, 10, 1);
    assert.ok((found.pieces[0]?.box.width as number) <= 50.5);
    // The zone keeps the margin from the wood's edge, not from the area's.
    const zone = zoneOf(found.mask, MATERIAL_MARGIN, {
      x: 0,
      y: 0,
      width: 60,
      height: 120,
    });
    assert.equal(inZone(zone, [58, 20]), true);
    assert.equal(inZone(zone, [61, 20]), false);
    assert.equal(inZone(zone, [11, 20]), false);
    assert.equal(inZone(zoneOf(found.mask), [58, 20]), false);
    const [width] = [found.mask.width];
    found.mask.cells.forEach((on, at) => {
      if (on) {
        assert.ok((at % width) / 2 < 60.5);
      }
    });
  });

  it("takes no patch too dark to tell for material", () => {
    // The honeycomb, a corner of it in shadow where its walls are lost.
    const photo = bed(false);
    for (let at = 0; at < photo.width * photo.height; at += 1) {
      if (at % photo.width < 60 * 4 && at < photo.width * 60 * 4) {
        (photo.data as Uint8ClampedArray).fill(
          3 + (at % 3),
          at * 4,
          at * 4 + 3,
        );
      }
    }
    assert.equal(materialOf(photo, 4).pieces.length, 0);
  });

  it("finds nothing on the bare honeycomb", () => {
    const found = materialOf(bed(false), 4);
    assert.equal(found.pieces.length, 0);
    assert.equal(
      found.mask.cells.some((on) => on === 1),
      false,
    );
    assert.deepEqual(zoneOf(found.mask, 1), []);
  });

  it("finds the point deepest inside a piece, away from its holes, where it may lie", () => {
    // A plate of 100 × 40 mm with a hole of 20 mm square at its left.
    const piece = {
      loops: [
        [
          [10, 10],
          [110, 10],
          [110, 50],
          [10, 50],
        ],
        [
          [20, 20],
          [40, 20],
          [40, 40],
          [20, 40],
        ],
      ] as [number, number][][],
      box: { x: 10, y: 10, width: 100, height: 40 },
    };
    const [x, y] = innermostPoint(piece) as [number, number];
    // 20 mm from the long edges, the first of the two middle rows, and beyond the hole.
    assert.equal(y, 29.5);
    assert.ok(x >= 59 && x <= 90, `${x}`);
    // Only where the point may lie: to the right of 95 mm, nearer the edge.
    const [right] = innermostPoint(piece, ([x]) => x > 95) as [number, number];
    assert.equal(right, 95.5);
    assert.equal(
      innermostPoint(piece, () => false),
      null,
    );
  });
});
