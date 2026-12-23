import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Block } from "../src/shared/crystal/columns.ts";
import { heartOutline } from "../src/shared/crystal/points.ts";
import {
  CRYSTAL_VIEWS,
  cameraOf,
  crystalPicture,
} from "../src/shared/crystal/render.ts";
import type { Pixels } from "../src/shared/png.ts";

/** A block of 20 mm each way. */
const block: Block = {
  width: 20,
  height: 20,
  depth: 20,
  margin: 2,
  pitch: 0.5,
  layer: 0.5,
};

type Corner = readonly [number, number, number];

/** A point of the block, in mm from its left, top and front, in the world round its middle. */
const world = (x: number, y: number, z: number) =>
  [x - 10, 10 - y, 10 - z] as const;

/** A tight cluster of points round a point of the block. */
function cluster(x: number, y: number, z: number): Float32Array {
  const points = new Float32Array(3 * 25);
  for (let at = 0; at < 25; at += 1) {
    points.set(
      [x + ((at % 5) - 2) * 0.1, y + (Math.floor(at / 5) - 2) * 0.1, z],
      at * 3,
    );
  }
  return points;
}

/** The corners of the block, those of its front first, each clockwise from its top left. */
const CORNERS = [0, 20].flatMap((z) => [
  [0, 0, z] as const,
  [20, 0, z] as const,
  [20, 20, z] as const,
  [0, 20, z] as const,
]);

/** How light a pixel of a picture is, from 0 to 255, by its green. */
function lightAt(picture: Pixels, x: number, y: number): number {
  const column = Math.round(x);
  const row = Math.round(y);
  return picture.rgba[(row * picture.width + column) * 4 + 1] as number;
}

describe("the views of a crystal", () => {
  it("look from the front, at an angle, from the side, from above and from the back", () => {
    assert.deepEqual(Object.keys(CRYSTAL_VIEWS), [
      "front",
      "angle",
      "side",
      "top",
      "back",
    ]);
    assert.deepEqual(CRYSTAL_VIEWS.back, { yaw: 180, pitch: 0 });
  });

  it("stand the camera in front of the middle of the block, its right to the right and its up up", () => {
    const { eye, project } = cameraOf(block, CRYSTAL_VIEWS.front, 200, 100);
    assert.equal(eye[0], 0);
    assert.equal(eye[1], 0);
    assert.ok(eye[2] > 10);
    const [x, y, depth] = project([0, 0, 0]);
    assert.ok(Math.abs(x - 100) < 1e-9 && Math.abs(y - 50) < 1e-9);
    assert.ok(Math.abs(depth - eye[2]) < 1e-9);
    const [right] = project([5, 0, 0]);
    const [, up] = project([0, 5, 0]);
    assert.ok(right > 100);
    assert.ok(up < 50);
  });

  it("stand it farther off for a narrow picture, so that the block still fits across", () => {
    const wide = cameraOf(block, CRYSTAL_VIEWS.front, 200, 100).eye[2];
    const narrow = cameraOf(block, CRYSTAL_VIEWS.front, 50, 100).eye[2];
    assert.ok(narrow > wide);
  });

  it("hold all of the block, in a wide picture as in a narrow one", () => {
    for (const view of Object.values(CRYSTAL_VIEWS)) {
      for (const [width, height] of [
        [200, 100],
        [100, 100],
        [50, 100],
      ] as const) {
        const { project } = cameraOf(block, view, width, height);
        for (const [x, y, z] of CORNERS) {
          const [column, row] = project(world(x, y, z));
          assert.ok(
            column > 0 && column < width && row > 0 && row < height,
            `${JSON.stringify(view)} at ${width} × ${height}: ${column}, ${row}`,
          );
        }
      }
    }
  });

  it("look from above at most from just short of straight down", () => {
    const top = cameraOf(block, { yaw: 0, pitch: 89 }, 100, 100).eye;
    const beyond = cameraOf(block, { yaw: 0, pitch: 120 }, 100, 100).eye;
    assert.deepEqual(beyond, top);
    assert.ok(top[1] > 0 && Math.abs(top[2]) < top[1]);
  });
});

describe("the picture of a crystal", () => {
  it("shows light where the points are, from the front, on a dark ground", () => {
    const points = cluster(5, 10, 10);
    const picture = crystalPicture(
      block,
      points,
      25,
      CRYSTAL_VIEWS.front,
      120,
      120,
    );
    assert.equal(picture.width, 120);
    assert.equal(picture.height, 120);
    assert.equal(picture.rgba.length, 120 * 120 * 4);
    const { project } = cameraOf(block, CRYSTAL_VIEWS.front, 120, 120);
    const [x, y] = project(world(5, 10, 10));
    const [mirrorX, mirrorY] = project(world(15, 10, 10));
    assert.ok(x < 60);
    assert.ok(lightAt(picture, x, y) > 200, `${lightAt(picture, x, y)}`);
    assert.ok(
      lightAt(picture, mirrorX, mirrorY) < 80,
      `${lightAt(picture, mirrorX, mirrorY)}`,
    );
    // Opaque throughout.
    for (let at = 3; at < picture.rgba.length; at += 4) {
      assert.equal(picture.rgba[at], 255);
    }
  });

  it("shows the points mirrored from the back", () => {
    const points = cluster(5, 10, 10);
    const picture = crystalPicture(
      block,
      points,
      25,
      CRYSTAL_VIEWS.back,
      120,
      120,
    );
    const { project } = cameraOf(block, CRYSTAL_VIEWS.back, 120, 120);
    const [x, y] = project(world(5, 10, 10));
    assert.ok(x > 60);
    assert.ok(lightAt(picture, x, y) > 200, `${lightAt(picture, x, y)}`);
  });

  it("draws only the points that it counts, and the same picture each time", () => {
    const points = cluster(5, 10, 10);
    const none = crystalPicture(block, points, 0, CRYSTAL_VIEWS.front, 80, 60);
    const again = crystalPicture(block, points, 0, CRYSTAL_VIEWS.front, 80, 60);
    assert.deepEqual(none.rgba, again.rgba);
    const { project } = cameraOf(block, CRYSTAL_VIEWS.front, 80, 60);
    const [x, y] = project(world(5, 10, 10));
    assert.ok(lightAt(none, x, y) < 80);
  });

  it("stands before a dark ground, lighter towards its middle, all of its light a touch blue", () => {
    for (const view of [CRYSTAL_VIEWS.front, CRYSTAL_VIEWS.angle]) {
      const picture = crystalPicture(
        block,
        new Float32Array(0),
        0,
        view,
        90,
        70,
      );
      for (let at = 0; at < picture.rgba.length; at += 4) {
        const [red, green, blue] = picture.rgba.subarray(
          at,
          at + 3,
        ) as unknown as [number, number, number];
        assert.ok(
          red > 10 && red < green && green < blue,
          `${at / 4}: ${red}, ${green}, ${blue}`,
        );
      }
      // Beside the block, near the middle of the height and in the corner.
      assert.ok(lightAt(picture, 4, 32) > lightAt(picture, 0, 69));
      assert.ok(lightAt(picture, 45, 1) > lightAt(picture, 89, 0));
    }
  });

  it("draws the edges of the glass as lines of light, a heart as a heart", () => {
    const empty = new Float32Array(0);
    const { project } = cameraOf(block, CRYSTAL_VIEWS.front, 100, 100);
    const cuboid = crystalPicture(
      block,
      empty,
      0,
      CRYSTAL_VIEWS.front,
      100,
      100,
    );
    const heart = crystalPicture(
      { ...block, shape: "heart" },
      empty,
      0,
      CRYSTAL_VIEWS.front,
      100,
      100,
    );
    // The top left corner of the front: an edge of the cuboid, beside the lobe of the heart.
    const [cornerX, cornerY] = project(world(0, 0, 0));
    assert.ok(lightAt(cuboid, cornerX, cornerY) > 120);
    assert.ok(lightAt(heart, cornerX, cornerY) < 80);
    // The middle of its bottom edge: the tip of the heart.
    const [tipX, tipY] = project(world(10, 20, 0));
    assert.ok(lightAt(heart, tipX, tipY) > 120);
    // The middle of the picture, inside the glass, stays dark.
    assert.ok(lightAt(cuboid, 50, 50) < 80);
  });

  it("draws every edge of the glass at an angle, those along its depth where a heart is widest", () => {
    const edges = (shape: Block, ends: (readonly [Corner, Corner])[]) => {
      const size = 160;
      const picture = crystalPicture(
        shape,
        new Float32Array(0),
        0,
        CRYSTAL_VIEWS.angle,
        size,
        size,
      );
      const { project } = cameraOf(shape, CRYSTAL_VIEWS.angle, size, size);
      for (const [from, to] of ends) {
        const middle = from.map(
          (value, axis) => (value + (to[axis] as number)) / 2,
        ) as unknown as Corner;
        const [x, y] = project(world(...middle));
        // The line is a pixel wide, so the lightest of those round its place.
        const lightest = Math.max(
          ...[-1, 0, 1].flatMap((dx) =>
            [-1, 0, 1].map((dy) => lightAt(picture, x + dx, y + dy)),
          ),
        );
        assert.ok(lightest > 110, `${from} to ${to}: ${lightest}`);
      }
    };
    edges(
      block,
      [0, 1, 2, 3].flatMap((at) => {
        const next = (at + 1) % 4;
        const corner = (index: number) => CORNERS[index] as Corner;
        return [
          [corner(at), corner(next)],
          [corner(at + 4), corner(next + 4)],
          [corner(at), corner(at + 4)],
        ] as const;
      }),
    );
    // The two lobes of the heart where each is widest, and its tip.
    const outline = heartOutline(20, 20);
    const across = outline.map(([x]) => x);
    const widest = [Math.max(...across), Math.min(...across)].map(
      (x) => outline[across.indexOf(x)] as [number, number],
    );
    edges(
      { ...block, shape: "heart" },
      [...widest, [10, 20] as const].map(
        ([x, y]) =>
          [
            [x, y, 0],
            [x, y, 20],
          ] as const,
      ),
    );
  });

  it("veils the sides that face the eye at an angle, from the side and from above", () => {
    const points = cluster(10, 10, 10);
    for (const view of [
      CRYSTAL_VIEWS.angle,
      CRYSTAL_VIEWS.side,
      CRYSTAL_VIEWS.top,
    ]) {
      const cuboid = crystalPicture(block, points, 25, view, 90, 70);
      const heart = crystalPicture(
        { ...block, shape: "heart" },
        points,
        25,
        view,
        90,
        70,
      );
      const { project } = cameraOf(block, view, 90, 70);
      const [x, y] = project(world(10, 10, 10));
      assert.ok(lightAt(cuboid, x, y) > 200);
      assert.ok(lightAt(heart, x, y) > 200);
    }
    // At an angle the top and the right side of a cuboid face the eye: lighter than the
    // ground beside the block.
    const angled = crystalPicture(
      block,
      new Float32Array(0),
      0,
      CRYSTAL_VIEWS.angle,
      90,
      70,
    );
    const { project } = cameraOf(block, CRYSTAL_VIEWS.angle, 90, 70);
    const [x, y] = project(world(20, 10, 10));
    assert.ok(lightAt(angled, x - 2, y) > lightAt(angled, 89, y));
  });

  it("leaves out what falls beyond a picture too small for the block", () => {
    const points = new Float32Array([
      0, 0, 0, 20, 20, 20, 10, 10, 10, -40, -40, 10,
    ]);
    const picture = crystalPicture(block, points, 4, CRYSTAL_VIEWS.front, 2, 2);
    assert.equal(picture.rgba.length, 16);
  });
});
