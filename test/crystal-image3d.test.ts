import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  FEATURES,
  type Field3,
  fieldSurface,
  MODEL_MM,
  PLANES,
  pictureMesh,
  promptlineMesh,
  RADIUS,
  sampleField,
  subjectOf,
  THRESHOLD,
  TRIPOSR_SIZE,
  type Triposr,
  triplaneFeatures,
  triposrInput,
} from "../src/shared/crystal/image3d.ts";
import type { Mesh } from "../src/shared/crystal/mesh.ts";
import type { Pixels } from "../src/shared/png.ts";

/** A picture of `width` × `height` pixels, each as `colour` gives it, RGBA in 0 to 255. */
function picture(
  width: number,
  height: number,
  colour: (x: number, y: number) => [number, number, number, number],
): Pixels {
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      rgba.set(colour(x, y), (y * width + x) * 4);
    }
  }
  return { width, height, rgba };
}

/** The colour of the input of TripoSR at a pixel, RGB in 0 to 1. */
function inputAt(input: Float32Array, x: number, y: number): number[] {
  const plane = TRIPOSR_SIZE * TRIPOSR_SIZE;
  return [0, 1, 2].map(
    (channel) => input[channel * plane + y * TRIPOSR_SIZE + x] as number,
  );
}

/**
 * Planes whose first channels hold where their cells lie, in the units of the model:
 * the plane of x and y holds x and y, that of x and z x and z, that of y and z y and
 * z, so that sampled features say where a point lies, between the cells exactly.
 */
function placePlanes(): Float32Array {
  const { count, channels, size } = PLANES;
  const planes = new Float32Array(count * channels * size * size);
  const at = (cell: number) => (((2 * cell + 1) / size - 1) * RADIUS) as number;
  for (let plane = 0; plane < count; plane += 1) {
    for (let row = 0; row < size; row += 1) {
      for (let column = 0; column < size; column += 1) {
        const base = plane * channels * size * size + row * size + column;
        planes[base] = at(column);
        planes[base + size * size] = at(row);
      }
    }
  }
  return planes;
}

/** Where features say that their points lie: x and y from the first plane, z from the second. */
function placesOf(features: Float32Array): [number, number, number][] {
  const places: [number, number, number][] = [];
  for (let at = 0; at < features.length; at += FEATURES) {
    places.push([
      features[at] as number,
      features[at + 1] as number,
      features[at + PLANES.channels + 1] as number,
    ]);
  }
  return places;
}

/** A TripoSR that sees placePlanes in every picture and decodes a ball of a radius round the middle. */
function ballTriposr(radius: number, seen: Float32Array[] = []): Triposr {
  return {
    see: async (input) => {
      seen.push(input);
      return placePlanes();
    },
    decode: async (features) =>
      Float32Array.from(
        placesOf(features),
        ([x, y, z]) => THRESHOLD + 100 * (radius - Math.hypot(x, y, z)),
      ),
  };
}

/** Whether a mesh is closed: each edge of a triangle is that of exactly one other, turned the other way. */
function closed(mesh: Mesh): boolean {
  const edges = new Map<string, number>();
  const { triangles } = mesh;
  for (let at = 0; at < triangles.length; at += 3) {
    for (let corner = 0; corner < 3; corner += 1) {
      const a = triangles[at + corner] as number;
      const b = triangles[at + ((corner + 1) % 3)] as number;
      edges.set(`${a}>${b}`, (edges.get(`${a}>${b}`) ?? 0) + 1);
    }
  }
  return [...edges].every(([edge, count]) => {
    const [a, b] = edge.split(">");
    return count === 1 && edges.get(`${b}>${a}`) === 1;
  });
}

/** The volume that a closed mesh holds, positive where its faces face outward. */
function volumeOf(mesh: Mesh): number {
  const { positions: p, triangles: t } = mesh;
  let volume = 0;
  for (let at = 0; at < t.length; at += 3) {
    const [a, b, c] = [0, 1, 2].map((corner) => (t[at + corner] as number) * 3);
    const [ax, ay, az] = [
      p[a as number],
      p[(a as number) + 1],
      p[(a as number) + 2],
    ] as number[];
    const [bx, by, bz] = [
      p[b as number],
      p[(b as number) + 1],
      p[(b as number) + 2],
    ] as number[];
    const [cx, cy, cz] = [
      p[c as number],
      p[(c as number) + 1],
      p[(c as number) + 2],
    ] as number[];
    volume +=
      ((ax as number) *
        ((by as number) * (cz as number) - (bz as number) * (cy as number)) -
        (ay as number) *
          ((bx as number) * (cz as number) - (bz as number) * (cx as number)) +
        (az as number) *
          ((bx as number) * (cy as number) - (by as number) * (cx as number))) /
      6;
  }
  return volume;
}

/** The smallest and the largest of each axis of a mesh. */
function boxOf(mesh: Mesh): { min: number[]; max: number[] } {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let at = 0; at < mesh.positions.length; at += 3) {
    for (let axis = 0; axis < 3; axis += 1) {
      const value = mesh.positions[at + axis] as number;
      min[axis] = Math.min(min[axis] as number, value);
      max[axis] = Math.max(max[axis] as number, value);
    }
  }
  return { min, max };
}

/** Steps of a field small enough for a test. */
const SMALL = { coarse: 12, fine: 2, chunk: 500 };

describe("the input of TripoSR", () => {
  it("puts the subject in the middle of grey, filling its share of the square", () => {
    // A red bar of 40 × 20 on a clear picture, a pixel half clear at its corner.
    const bar = picture(100, 60, (x, y) =>
      x >= 30 && x < 70 && y >= 20 && y < 40
        ? x === 30 && y === 20
          ? [255, 0, 0, 128]
          : [255, 0, 0, 255]
        : [0, 0, 255, 0],
    );
    const input = triposrInput(bar) as Float32Array;
    assert.equal(input.length, 3 * TRIPOSR_SIZE * TRIPOSR_SIZE);
    const middle = TRIPOSR_SIZE / 2;
    assert.deepEqual(
      inputAt(input, middle, middle).map(
        (value) => Math.round(value * 100) / 100,
      ),
      [1, 0, 0],
    );
    // Grey round it, never the blue of the clear pixels.
    assert.deepEqual(inputAt(input, 2, 2), [0.5, 0.5, 0.5]);
    assert.deepEqual(inputAt(input, middle, 60), [0.5, 0.5, 0.5]);
    // The bar is 0.85 of the side across: red from about 38 to 473.
    const row = Array.from(
      { length: TRIPOSR_SIZE },
      (_, x) => inputAt(input, x, middle)[1] as number,
    );
    const red = row.filter((green) => green < 0.25).length;
    assert.ok(Math.abs(red - 0.85 * TRIPOSR_SIZE) < 4, `${red} red pixels`);
    const [first, last] = [
      row.findIndex((green) => green < 0.25),
      row.findLastIndex((green) => green < 0.25),
    ];
    assert.ok(Math.abs(first - 38) < 8 && Math.abs(last - 473) < 8);
  });

  it("makes a large picture smaller, each pixel counted", () => {
    const large = picture(1200, 900, (x) =>
      x % 2 === 0 ? [255, 255, 255, 255] : [0, 0, 0, 255],
    );
    const input = triposrInput(large) as Float32Array;
    // Stripes of one pixel average to grey once the picture is smaller.
    const [r] = inputAt(input, TRIPOSR_SIZE / 2, TRIPOSR_SIZE / 2);
    assert.ok(Math.abs((r as number) - 0.5) < 0.1, `${r}`);
  });

  it("is none where no pixel is of the subject", () => {
    assert.equal(triposrInput(picture(8, 8, () => [255, 255, 255, 3])), null);
  });
});

describe("the features of points", () => {
  it("are the cells of the three planes, between them as grid_sample gives", () => {
    const planes = placePlanes();
    const step = (2 * RADIUS) / PLANES.size;
    // At the middle of a cell, and between four.
    const centre = -RADIUS + step / 2;
    const features = triplaneFeatures(
      planes,
      Float32Array.of(centre, centre + 3 * step, centre + step, 0.1, -0.2, 0.3),
    );
    assert.equal(features.length, 2 * FEATURES);
    const [first, second] = placesOf(features);
    assert.deepEqual(
      first?.map((value) => Math.round(value * 1e4) / 1e4),
      [centre, centre + 3 * step, centre + step].map(
        (value) => Math.round(value * 1e4) / 1e4,
      ),
    );
    assert.deepEqual(
      second?.map((value) => Math.round(value * 1e4) / 1e4),
      [0.1, -0.2, 0.3],
    );
    // The third plane holds y and z.
    assert.ok(
      Math.abs((features[FEATURES + 2 * PLANES.channels] as number) + 0.2) <
        1e-5,
    );
  });

  it("fade to nothing beyond the edge of the planes", () => {
    const planes = new Float32Array(placePlanes().length).fill(1);
    const outside = triplaneFeatures(planes, Float32Array.of(2, 2, 2));
    assert.ok(outside.every((value) => value === 0));
    // Half a cell beyond the edge, half of the cell at the edge.
    const step = (2 * RADIUS) / PLANES.size;
    const edge = triplaneFeatures(planes, Float32Array.of(RADIUS, 0, 0));
    assert.ok(Math.abs((edge[0] as number) - 0.5) < 1e-5, `${edge[0]}`);
    const within = triplaneFeatures(
      planes,
      Float32Array.of(RADIUS - step / 2, 0, 0),
    );
    assert.ok(Math.abs((within[0] as number) - 1) < 1e-5);
  });
});

describe("the field of a model", () => {
  it("is sampled finely only near its surface, and closed at the faces of its cube", async () => {
    let asked = 0;
    const shares: number[] = [];
    const field = await sampleField(
      async (points) => {
        asked += points.length / 3;
        return Float32Array.from(
          { length: points.length / 3 },
          (_, at) =>
            THRESHOLD +
            100 *
              (0.5 -
                Math.hypot(
                  points[at * 3] as number,
                  points[at * 3 + 1] as number,
                  points[at * 3 + 2] as number,
                )),
        );
      },
      SMALL,
      (share) => shares.push(share),
    );
    assert.equal(field.side, 25);
    // Fewer points than the fine grid holds.
    assert.ok(asked < 13 ** 3 + 25 ** 3, `${asked}`);
    assert.equal(shares.at(-1), 1);
    assert.ok(
      shares.every(
        (share, index) =>
          index === 0 || share >= (shares[index - 1] as number) - 0.5,
      ),
    );
    // The middle inside, a corner outside.
    assert.ok((field.level[(12 * 25 + 12) * 25 + 12] as number) > 0);
    assert.ok((field.level[0] as number) < 0);
  });

  it("holds what the model says at every point near its surface, however fine the surface is", async () => {
    // A ball with a wave on it that the coarse grid alone would lose.
    const level = (x: number, y: number, z: number) =>
      0.45 - Math.hypot(x, y, z) + 0.05 * Math.sin(14 * x) * Math.sin(11 * y);
    const steps = { coarse: 12, fine: 3, chunk: 400 };
    const { side, level: levels } = await sampleField(
      async (points) =>
        Float32Array.from(
          { length: points.length / 3 },
          (_, at) =>
            THRESHOLD +
            level(
              points[at * 3] as number,
              points[at * 3 + 1] as number,
              points[at * 3 + 2] as number,
            ),
        ),
      steps,
    );
    const cell = (2 * RADIUS) / (side - 1);
    const at = (index: number) => -RADIUS + index * cell;
    let near = 0;
    for (let k = 1; k < side - 1; k += 1) {
      for (let j = 1; j < side - 1; j += 1) {
        for (let i = 1; i < side - 1; i += 1) {
          const truth = level(at(i), at(j), at(k));
          if (Math.abs(truth) < cell) {
            near += 1;
            const got = levels[(k * side + j) * side + i] as number;
            assert.ok(Math.abs(got - truth) < 1e-4, `${[i, j, k]}: ${got}`);
          }
        }
      }
    }
    assert.ok(near > 1000, `${near}`);
  });

  it("keeps the faces of its cube outside, where the model fills it", async () => {
    const field = await sampleField(
      async (points) =>
        new Float32Array(points.length / 3).fill(THRESHOLD + 10),
      SMALL,
    );
    const { side, level } = field;
    assert.ok((level[(12 * side + 12) * side + 12] as number) > 0);
    assert.ok((level[(0 * side + 12) * side + 12] as number) < 0);
    assert.ok((level[(12 * side + 12) * side + side - 1] as number) < 0);
    const mesh = fieldSurface(field);
    assert.ok(closed(mesh));
  });
});

describe("the surface of a field", () => {
  /** A field of balls on a grid of a side, each [x, y, z, radius] in the units of the model. */
  const balls = (side: number, of: number[][]): Field3 => {
    const level = new Float32Array(side ** 3);
    const step = (2 * RADIUS) / (side - 1);
    for (let k = 0; k < side; k += 1) {
      for (let j = 0; j < side; j += 1) {
        for (let i = 0; i < side; i += 1) {
          const [x, y, z] = [i, j, k].map((index) => -RADIUS + index * step);
          level[(k * side + j) * side + i] = Math.max(
            ...of.map(
              ([bx, by, bz, r]) =>
                (r as number) -
                Math.hypot(
                  (x as number) - (bx as number),
                  (y as number) - (by as number),
                  (z as number) - (bz as number),
                ),
            ),
          );
        }
      }
    }
    return { side, level };
  };

  it("is closed, faces outward and as large as the field's body", () => {
    const mesh = fieldSurface(balls(30, [[0, 0, 0, 0.5]]));
    assert.ok(closed(mesh));
    const volume = volumeOf(mesh);
    const ball = (4 / 3) * Math.PI * 0.5 ** 3;
    assert.ok(Math.abs(volume - ball) / ball < 0.08, `${volume} of ${ball}`);
    // Every point of it lies on the ball, to a small part of a cell of the grid.
    const cell = (2 * RADIUS) / 29;
    for (let at = 0; at < mesh.positions.length; at += 3) {
      const r = Math.hypot(...mesh.positions.subarray(at, at + 3));
      assert.ok(Math.abs(r - 0.5) < 0.15 * cell, `${r}`);
    }
    const { min, max } = boxOf(mesh);
    for (let axis = 0; axis < 3; axis += 1) {
      assert.ok(Math.abs((max[axis] as number) - 0.5) < 0.05);
      assert.ok(Math.abs((min[axis] as number) + 0.5) < 0.05);
    }
  });

  it("turns into the frame of Promptline in mm, without the specks", () => {
    // A ball in front of the eye, at x of the model, and a speck far from it.
    const surface = fieldSurface(
      balls(40, [
        [0.3, 0, 0, 0.3],
        [-0.6, 0.6, 0.6, 0.04],
      ]),
    );
    const mesh = promptlineMesh(surface);
    assert.ok(closed(mesh));
    assert.ok(mesh.triangles.length < surface.triangles.length);
    const { min, max } = boxOf(mesh);
    // x of the model is z of Promptline, towards the eye.
    assert.ok(Math.abs((max[2] as number) - 0.6 * MODEL_MM) < 2, `${max[2]}`);
    assert.ok(Math.abs((min[2] as number) - 0 * MODEL_MM) < 2, `${min[2]}`);
    assert.ok(Math.abs((max[0] as number) - 0.3 * MODEL_MM) < 2);
    assert.ok(volumeOf(mesh) > 0);
  });

  it("is empty where the field is all outside", () => {
    const mesh = promptlineMesh(fieldSurface(balls(8, [[0, 0, 0, -1]])));
    assert.equal(mesh.triangles.length, 0);
    assert.equal(mesh.positions.length, 0);
  });
});

describe("a model of a picture", () => {
  const subject = picture(40, 40, (x, y) =>
    Math.hypot(x - 20, y - 20) < 15 ? [200, 120, 40, 255] : [0, 0, 0, 0],
  );

  it("is TripoSR's body, closed, in mm, each stage told", async () => {
    const seen: Float32Array[] = [];
    const stages: string[] = [];
    const mesh = (await pictureMesh(
      subject,
      ballTriposr(0.4, seen),
      (stage) => stages.push(stage.stage),
      SMALL,
    )) as Mesh;
    assert.equal(seen.length, 1);
    assert.equal(seen[0]?.length, 3 * TRIPOSR_SIZE * TRIPOSR_SIZE);
    assert.ok(closed(mesh));
    const { min, max } = boxOf(mesh);
    for (let axis = 0; axis < 3; axis += 1) {
      assert.ok(
        Math.abs((max[axis] as number) - 0.4 * MODEL_MM) < 3,
        `${max[axis]}`,
      );
      assert.ok(Math.abs((min[axis] as number) + 0.4 * MODEL_MM) < 3);
    }
    assert.equal(stages[0], "seeing");
    assert.ok(stages.slice(1).every((stage) => stage === "shaping"));
  });

  it("is none for a picture without a subject, or where TripoSR finds no body", async () => {
    assert.equal(
      await pictureMesh(
        picture(4, 4, () => [0, 0, 0, 0]),
        ballTriposr(0.4),
      ),
      null,
    );
    assert.equal(
      await pictureMesh(subject, ballTriposr(-1), undefined, SMALL),
      null,
    );
  });
});

describe("the subject of a picture", () => {
  it("is the picture where its background is clear", () => {
    const clear = picture(20, 20, (x, y) =>
      x > 5 && x < 15 && y > 5 && y < 15 ? [9, 9, 9, 255] : [0, 0, 0, 0],
    );
    assert.equal(subjectOf(clear), clear);
  });

  it("clears a plain background", () => {
    const plain = picture(20, 20, (x, y) =>
      x > 5 && x < 15 && y > 5 && y < 15
        ? [200, 30, 30, 255]
        : [255, 255, 255, 255],
    );
    const subject = subjectOf(plain) as Pixels;
    assert.equal(subject.rgba[3], 0);
    assert.equal(subject.rgba[(10 * 20 + 10) * 4 + 3], 255);
  });

  it("is none for a photo, whose edge shows no one colour", () => {
    const photo = picture(20, 20, (x, y) => [
      (x * 37 + y * 11) % 256,
      (x * 13 + y * 59) % 256,
      (x * 71 + y * 23) % 256,
      255,
    ]);
    assert.equal(subjectOf(photo), null);
  });
});
