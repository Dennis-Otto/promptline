import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dataUrlBytes } from "../src/shared/base64.ts";
import type { Block, Columns } from "../src/shared/crystal/columns.ts";
import { type Mesh, meshBox, writeModel } from "../src/shared/crystal/mesh.ts";
import {
  bytesUrl,
  CLOUD_URL,
  cloudPoints,
  fieldColumns,
  MESH_URL,
  type Model3d,
  meshColumns,
  model3dOf,
  modelDepth,
  modelPicture,
  modelSize,
  openShare,
  placeModel,
} from "../src/shared/crystal/model3d.ts";
import type { Grid } from "../src/shared/crystal/raster.ts";
import type { Picture } from "../src/shared/document/model.ts";
import type { Pixels } from "../src/shared/png.ts";

type Triple = [number, number, number];

/** That a number is another, but for the rounding of a computer. */
function near(actual: number, expected: number, within = 1e-4): void {
  assert.ok(
    Math.abs(actual - expected) <= within,
    `${actual} is ${expected} within ${within}`,
  );
}

/** A box of triangles from its least corner to its most, two triangles on each face. */
function boxMesh(min: Triple, max: Triple): Mesh {
  const positions: number[] = [];
  for (let corner = 0; corner < 8; corner += 1) {
    positions.push(
      corner & 1 ? max[0] : min[0],
      corner & 2 ? max[1] : min[1],
      corner & 4 ? max[2] : min[2],
    );
  }
  // Each face by its four corners in turn.
  const faces = [
    [0, 1, 3, 2],
    [4, 6, 7, 5],
    [0, 4, 5, 1],
    [2, 3, 7, 6],
    [0, 2, 6, 4],
    [1, 5, 7, 3],
  ];
  return {
    positions: Float32Array.from(positions),
    triangles: Uint32Array.from(
      faces.flatMap(([a, b, c, d]) => [
        a as number,
        b as number,
        c as number,
        a as number,
        c as number,
        d as number,
      ]),
    ),
  };
}

/** Meshes side by side in one. */
function joined(...meshes: Mesh[]): Mesh {
  const positions: number[] = [];
  const triangles: number[] = [];
  for (const mesh of meshes) {
    const base = positions.length / 3;
    positions.push(...mesh.positions);
    triangles.push(...Array.from(mesh.triangles, (index) => index + base));
  }
  return {
    positions: Float32Array.from(positions),
    triangles: Uint32Array.from(triangles),
  };
}

/** The data URL of a mesh, as a GLB. */
const glbUrl = (mesh: Mesh) => bytesUrl(MESH_URL, writeModel(mesh, "glb"));

/** The data URL of a cloud of points, as a PLY. */
const plyUrl = (points: number[]) =>
  bytesUrl(
    CLOUD_URL,
    writeModel(
      { positions: Float32Array.from(points), triangles: new Uint32Array() },
      "ply",
    ),
  );

/** A model of its own mesh, its box that of the mesh. */
const meshModel = (mesh: Mesh): Model3d => ({ mesh, box: meshBox(mesh) });

/** The picture of a model on the artboard, `width` by `height` mm from its corner at (x, y). */
function pictureOf(
  width: number,
  height: number,
  transform: Picture["transform"] = [1, 0, 0, 1, 0, 0],
): Picture {
  return {
    id: "model",
    kind: "image",
    name: "Model",
    transform,
    style: { fill: null, stroke: null, strokeWidth: 0 },
    process: null,
    width,
    height,
    src: "data:image/png;base64,",
  };
}

const BLOCK: Block = {
  width: 50,
  height: 50,
  depth: 30,
  margin: 2,
  pitch: 1,
  layer: 1,
};

/** The spans of a cell of columns, each its front and its back. */
function spansOf(columns: Columns, cell: number): [number, number][] {
  const spans: [number, number][] = [];
  for (
    let at = columns.start[cell] as number;
    at < (columns.start[cell + 1] as number);
    at += 1
  ) {
    spans.push([
      columns.spans[at * 2] as number,
      columns.spans[at * 2 + 1] as number,
    ]);
  }
  return spans;
}

/** The red, green, blue and alpha of a pixel of a picture. */
function pixel(pixels: Pixels, column: number, row: number): number[] {
  const at = (row * pixels.width + column) * 4;
  return Array.from(pixels.rgba.subarray(at, at + 4));
}

/** How many pixels of a picture are opaque. */
function opaque(pixels: Pixels): number {
  let count = 0;
  for (let at = 3; at < pixels.rgba.length; at += 4) {
    count += pixels.rgba[at] === 255 ? 1 : 0;
  }
  return count;
}

describe("the data URL of a model", () => {
  it("turns bytes into a data URL of base64 and back", () => {
    assert.equal(bytesUrl(MESH_URL, Uint8Array.of(1, 2, 3)), `${MESH_URL}AQID`);
    assert.deepEqual(dataUrlBytes(`${MESH_URL}AQID`), Uint8Array.of(1, 2, 3));
    // Many bytes go in pieces, which together are the same.
    const many = Uint8Array.from(
      { length: 100_000 },
      (_, at) => (at * 7) % 256,
    );
    const url = bytesUrl(CLOUD_URL, many);
    assert.ok(url.startsWith(CLOUD_URL));
    assert.deepEqual(dataUrlBytes(url), many);
  });
});

describe("a model as it lies", () => {
  it("reads the mesh of a GLB, its middle moved to where the axes cross", () => {
    const model = model3dOf({
      src: glbUrl(boxMesh([100, 200, 300], [120, 210, 304])),
    });
    assert.equal(model.field, undefined);
    assert.equal(model.mesh?.triangles.length, 36);
    [-10, -5, -2].forEach((value, axis) => {
      near(model.box.min[axis] as number, value);
      near(model.box.max[axis] as number, -value);
    });
    const [width, height, deep] = modelSize(model);
    near(width, 20);
    near(height, 10);
    near(deep, 4);
  });

  it("turns a mesh round its middle, so that its sides swap", () => {
    const src = glbUrl(boxMesh([100, 200, 300], [120, 210, 304]));
    // Round y by a quarter: its width becomes its depth.
    const [width, height, deep] = modelSize(
      model3dOf({ src, turn: [0, 90, 0] }),
    );
    near(width, 4);
    near(height, 10);
    near(deep, 20);
    near(modelSize(model3dOf({ src, turn: [90, 0, 0] }))[1], 4);
  });

  it("reads a model again from the last ones it read, and the same", () => {
    const clouds = Array.from({ length: 8 }, (_, at) =>
      plyUrl([0, 0, 0, at + 1, 2, 3]),
    );
    const sizes = () =>
      clouds.map((src) => modelSize(model3dOf({ src }))[0] as number);
    const expected = Array.from({ length: 8 }, (_, at) => at + 1);
    // Read first, then again while they are kept, and the first ones once more after
    // the later ones took their place.
    assert.deepEqual(sizes(), expected);
    assert.deepEqual(sizes(), expected);
    const src = clouds[7] as string;
    assert.deepEqual(model3dOf({ src }), model3dOf({ src }));
  });

  it("reads a cloud of points of a PLY, without triangles", () => {
    const model = model3dOf({ src: plyUrl([0, 0, 0, 10, 4, 2, 5, 1, 1]) });
    assert.equal(model.mesh?.triangles.length, 0);
    assert.equal(model.mesh?.positions.length, 9);
    assert.deepEqual(modelSize(model), [10, 4, 2]);
  });

  it("makes a solid its field and its box", () => {
    const model = model3dOf({ solid: { shape: "sphere", r: 5 } });
    assert.equal(model.mesh, undefined);
    near((model.field as NonNullable<Model3d["field"]>)(0, 0, 0), -5);
    assert.deepEqual(model.box, { min: [-5, -5, -5], max: [5, 5, 5] });
    // A turn of nothing leaves it as it is.
    assert.deepEqual(
      model3dOf({ solid: { shape: "sphere", r: 5 }, turn: [0, 0, 0] }).box,
      model.box,
    );
  });

  it("gives a solid the fields of the meshes that it joins, each made once while among the last few", () => {
    // Bars of 10 × 1 × 1 mm and a little longer each, so that each is a mesh of its own.
    const bars = [0, 1, 2, 3, 4].map((more) =>
      glbUrl(boxMesh([0, 0, 0], [10 + more, 1, 1])),
    );
    const joining = (mesh: number): Model3d =>
      model3dOf({
        solid: { shape: "model", size: [20, 2, 2], mesh },
        meshes: bars,
      });
    const first = joining(0).field as NonNullable<Model3d["field"]>;
    // Twice as large about its middle: 1 mm inside its long side, 0.2 beyond its end.
    near(first(0, 0, 0), -1, 0.01);
    near(first(10.2, 0, 0), 0.2, 0.01);
    for (const mesh of [0, 1, 2, 3, 4, 0]) {
      assert.ok(
        (joining(mesh).field as NonNullable<Model3d["field"]>)(0, 0, 0) < 0,
      );
    }
    assert.deepEqual(joining(0).box, { min: [-10, -1, -1], max: [10, 1, 1] });
  });

  it("turns a solid as it says, so that its sides swap", () => {
    const model = model3dOf({
      solid: { shape: "box", size: [20, 10, 4] },
      turn: [0, 90, 0],
    });
    const field = model.field as NonNullable<Model3d["field"]>;
    assert.ok(field(0, 0, 9) < 0);
    assert.ok(field(9, 0, 0) > 0);
    const [width, height, deep] = modelSize(model);
    near(width, 4);
    near(height, 10);
    near(deep, 20);
  });

  it("is never thinner than a hundredth of a mm", () => {
    assert.deepEqual(
      modelSize(model3dOf({ src: plyUrl([1, 2, 3, 1, 2, 3]) })),
      [0.01, 0.01, 0.01],
    );
  });
});

describe("how a model lies on the plate", () => {
  const cube = meshModel(boxMesh([-10, -5, -2], [10, 5, 2]));

  it("is as deep as it is for the width and the height of its picture, unless its look says", () => {
    // Twice its size each way, so twice as deep.
    near(modelDepth(cube, pictureOf(40, 20)), 8);
    near(modelDepth(cube, pictureOf(40, 10)), 4 * Math.SQRT2);
  });

  it("brings each point of the model to the front of the block and its depth to behind it, and back", () => {
    const place = placeModel(
      cube,
      pictureOf(40, 20, [1, 0, 0, 1, 15, 25]),
      { form: "solid" },
      BLOCK,
      [5, 5],
    );
    // Its top left corner where the picture's is, on the plate that starts at (5, 5).
    assert.deepEqual(place.front(-10, 5), [10, 20]);
    assert.deepEqual(place.front(10, -5), [50, 40]);
    assert.deepEqual(place.back(10, 20), [-10, 5]);
    assert.deepEqual(place.back(50, 40), [10, -5]);
    // 8 mm deep round the middle of the block, its front nearest.
    near(place.depth(2), 11);
    near(place.depth(-2), 19);
    const looked = placeModel(
      cube,
      pictureOf(40, 20),
      { form: "solid", z: 20, depth: 12 },
      BLOCK,
      [0, 0],
    );
    near(looked.depth(2), 14);
    near(looked.depth(-2), 26);
  });

  it("follows a picture that is turned", () => {
    const place = placeModel(
      cube,
      pictureOf(40, 20, [0, 1, -1, 0, 50, 0]),
      { form: "solid" },
      BLOCK,
      [3, 4],
    );
    // A quarter turn: the top edge of the picture runs down from its corner at (50, 0).
    assert.deepEqual(place.front(-10, 5), [47, -4]);
    assert.deepEqual(place.front(10, 5), [47, 36]);
    for (const [x, y] of [
      [0, 0],
      [-7, 3],
      [9.5, -4.5],
    ] as const) {
      const [u, v] = place.back(...place.front(x, y));
      near(u, x, 1e-9);
      near(v, y, 1e-9);
    }
  });
});

describe("the columns of a mesh", () => {
  const grid: Grid = { x: -2, y: -2, columns: 14, rows: 14, pitch: 1 };

  it("gives each cell over a cube one span, as deep as the cube is", () => {
    const model = model3dOf({ src: glbUrl(boxMesh([0, 0, 0], [10, 10, 10])) });
    const place = placeModel(
      model,
      pictureOf(10, 10),
      { form: "solid" },
      BLOCK,
      [0, 0],
    );
    const columns = meshColumns(model.mesh as Mesh, place, grid, 0.5);
    assert.equal(columns.grid, grid);
    assert.equal(columns.start.length, 14 * 14 + 1);
    assert.equal(columns.spans.length, 100 * 2);
    for (let row = 0; row < 14; row += 1) {
      for (let column = 0; column < 14; column += 1) {
        const spans = spansOf(columns, row * 14 + column);
        // The cells whose middles lie between 0 and 10 mm.
        const over = column >= 2 && column < 12 && row >= 2 && row < 12;
        if (over) {
          assert.equal(spans.length, 1);
          near(spans[0]?.[0] as number, 10);
          near(spans[0]?.[1] as number, 20);
        } else {
          assert.deepEqual(spans, []);
        }
      }
    }
    assert.ok(columns.tone.every((tone) => tone === 0.5));
  });

  it("gives a cell a span in each body that its ray goes through, and none for a face that closes nothing", () => {
    const mesh = joined(
      boxMesh([0, 0, 2], [10, 10, 4]),
      boxMesh([0, 0, -4], [10, 10, -2]),
      // A lone triangle over the left half, which a ray only enters.
      {
        positions: Float32Array.of(-1, -1, 0, 5, -1, 0, -1, 11, 0),
        triangles: Uint32Array.of(0, 1, 2),
      },
    );
    const model = meshModel(mesh);
    const place = placeModel(
      model,
      pictureOf(11, 12, [1, 0, 0, 1, -1, -1]),
      { form: "solid", z: 15, depth: 8 },
      BLOCK,
      [0, 0],
    );
    const columns = meshColumns(mesh, place, grid, 1);
    // The cell whose middle is at (7.5, 5.5) mm: the triangle doesn't reach it.
    const spans = spansOf(columns, 7 * 14 + 9);
    assert.equal(spans.length, 2);
    near(spans[0]?.[0] as number, 11);
    near(spans[0]?.[1] as number, 13);
    near(spans[1]?.[0] as number, 17);
    near(spans[1]?.[1] as number, 19);
    // Where the triangle adds a fifth crossing, the cell keeps the first four in pairs.
    assert.equal(spansOf(columns, 7 * 14 + 3).length, 2);
  });

  it("gives each cell of a relief without a back its surface, a span of no depth", () => {
    // A roof over 10 by 10 mm, 4 mm high along its middle, open below.
    const relief: Mesh = {
      positions: Float32Array.of(
        ...[0, 0, 0, 5, 0, 4, 10, 0, 0],
        ...[0, 10, 0, 5, 10, 4, 10, 10, 0],
      ),
      triangles: Uint32Array.of(0, 1, 4, 0, 4, 3, 1, 2, 5, 1, 5, 4),
    };
    const place = placeModel(
      meshModel(relief),
      pictureOf(10, 10),
      { form: "solid", z: 15, depth: 4 },
      BLOCK,
      [0, 0],
    );
    const columns = meshColumns(
      relief,
      place,
      { x: 0, y: 0, columns: 10, rows: 10, pitch: 1 },
      1,
    );
    for (let cell = 0; cell < 100; cell += 1) {
      const spans = spansOf(columns, cell);
      assert.equal(spans.length, 1, `${cell}`);
      const [front, back] = spans[0] as [number, number];
      assert.equal(front, back);
      // The ridge lies 13 mm behind the front, the edges 17.
      const across = (cell % 10) + 0.5;
      assert.ok(
        Math.abs(front - (17 - 0.8 * Math.min(across, 10 - across))) < 0.01,
      );
    }
  });

  it("says which share of a mesh has no back, seen from its front", () => {
    const closed = boxMesh([0, 0, 0], [10, 6, 4]);
    // A sheet beside it, as high and as wide as the half of it.
    const sheet: Mesh = {
      positions: Float32Array.of(10, 0, 2, 15, 0, 2, 15, 6, 2, 10, 6, 2),
      triangles: Uint32Array.of(0, 1, 2, 0, 2, 3),
    };
    assert.equal(openShare(closed), 0);
    assert.equal(openShare(sheet), 1);
    near(openShare(joined(closed, sheet)), 1 / 3);
    // A cloud of points has no surface at all.
    assert.equal(
      openShare({ positions: sheet.positions, triangles: new Uint32Array(0) }),
      0,
    );
  });

  it("swaps the width and the depth of a turned model", () => {
    const src = glbUrl(boxMesh([0, 0, 0], [10, 10, 4]));
    const depthOf = (turn: Triple, width: number) => {
      const model = model3dOf({ src, turn });
      const place = placeModel(
        model,
        pictureOf(width, 10),
        { form: "solid" },
        BLOCK,
        [0, 0],
      );
      const columns = meshColumns(
        model.mesh as Mesh,
        place,
        { x: 0, y: 0, columns: width, rows: 10, pitch: 1 },
        1,
      );
      const depths = [];
      for (let cell = 0; cell < width * 10; cell += 1) {
        const spans = spansOf(columns, cell);
        assert.equal(spans.length, 1);
        depths.push((spans[0]?.[1] as number) - (spans[0]?.[0] as number));
      }
      return depths;
    };
    for (const depth of depthOf([0, 0, 0], 10)) {
      near(depth, 4);
    }
    for (const depth of depthOf([0, 90, 0], 4)) {
      near(depth, 10);
    }
  });
});

describe("the columns of a field", () => {
  const sphere = model3dOf({ solid: { shape: "sphere", r: 5 } });
  const grid: Grid = { x: -2, y: -2, columns: 14, rows: 14, pitch: 1 };
  const place = placeModel(
    sphere,
    pictureOf(10, 10),
    { form: "solid" },
    BLOCK,
    [0, 0],
  );

  it("finds where the ray through each cell enters a sphere and leaves it, deepest at its middle", () => {
    const columns = fieldColumns(sphere, place, grid, 0.75);
    let deepest = 0;
    let deepestCell = -1;
    for (let row = 0; row < 14; row += 1) {
      for (let column = 0; column < 14; column += 1) {
        const cell = row * 14 + column;
        const spans = spansOf(columns, cell);
        // The middle of the cell in mm of the sphere.
        const x = column - 2 + 0.5 - 5;
        const y = 5 - (row - 2 + 0.5);
        const reach = 25 - x * x - y * y;
        if (reach <= 0) {
          assert.deepEqual(spans, [], `cell ${cell}`);
          continue;
        }
        assert.equal(spans.length, 1, `cell ${cell}`);
        const [front, back] = spans[0] as [number, number];
        // Round the middle of the block, at 15 mm, as deep as the sphere is there.
        near(front, 15 - Math.sqrt(reach), 0.01);
        near(back, 15 + Math.sqrt(reach), 0.01);
        if (back - front > deepest) {
          deepest = back - front;
          deepestCell = cell;
        }
      }
    }
    assert.ok(
      [6 * 14 + 6, 6 * 14 + 7, 7 * 14 + 6, 7 * 14 + 7].includes(deepestCell),
    );
    assert.ok(columns.tone.every((tone) => tone === 0.75));
  });

  it("finds the front wall and the back wall of a hollow sphere, and nothing in its middle", () => {
    const hollow = model3dOf({ solid: { shape: "sphere", r: 5, hollow: 1 } });
    const columns = fieldColumns(hollow, place, grid, 1);
    // The cell whose middle is at (0.5, 0.5) mm from the middle of the sphere.
    const spans = spansOf(columns, 6 * 14 + 7);
    assert.equal(spans.length, 2);
    const reach = (r: number) => Math.sqrt(r * r - 0.5);
    near(spans[0]?.[0] as number, 15 - reach(5), 0.01);
    near(spans[0]?.[1] as number, 15 - reach(4), 0.01);
    near(spans[1]?.[0] as number, 15 + reach(4), 0.01);
    near(spans[1]?.[1] as number, 15 + reach(5), 0.01);
  });

  it("ends a span at the back of the box where the field reaches past it", () => {
    // A slab 4 mm wide that runs on beyond its box in height and depth.
    const slab: Model3d = {
      field: (x) => Math.abs(x) - 2,
      box: { min: [-2, -2, -2], max: [2, 2, 2] },
    };
    const columns = fieldColumns(
      slab,
      placeModel(slab, pictureOf(4, 4), { form: "solid" }, BLOCK, [0, 0]),
      { x: 0, y: 0, columns: 4, rows: 4, pitch: 1 },
      1,
    );
    for (let cell = 0; cell < 16; cell += 1) {
      const spans = spansOf(columns, cell);
      assert.equal(spans.length, 1);
      near(spans[0]?.[0] as number, 13, 0.01);
      near(spans[0]?.[1] as number, 17);
    }
  });
});

describe("the points of a cloud", () => {
  it("brings each point to the front of the block and behind it", () => {
    const cloud = model3dOf({
      src: plyUrl([-5, -5, -5, 5, 5, 5, 5, -5, 0]),
    });
    const points = cloudPoints(
      cloud.mesh as Mesh,
      placeModel(
        cloud,
        pictureOf(10, 10, [1, 0, 0, 1, 20, 30]),
        { form: "solid", z: 10, depth: 10 },
        BLOCK,
        [0, 0],
      ),
    );
    assert.deepEqual(Array.from(points), [20, 40, 15, 30, 30, 5, 30, 40, 10]);
  });
});

describe("the picture of the front of a model", () => {
  it("shades a mesh by a light from the upper left, its nearest faces in front", () => {
    // A cube turned an eighth round y shows two faces: the left one to the light.
    const model = model3dOf({
      src: glbUrl(boxMesh([0, 0, 0], [10, 10, 10])),
      turn: [0, 45, 0],
    });
    const picture = modelPicture(model, 20);
    assert.equal(picture.width, 20);
    assert.equal(picture.height, 14);
    const left = pixel(picture, 4, 7);
    const right = pixel(picture, 15, 7);
    assert.equal(left[3], 255);
    assert.equal(right[3], 255);
    assert.ok((left[0] as number) > (right[0] as number) + 60);
    // Turned an eighth round x: the upper one to the light.
    const tipped = modelPicture(
      model3dOf({
        src: glbUrl(boxMesh([0, 0, 0], [10, 10, 10])),
        turn: [45, 0, 0],
      }),
      20,
    );
    assert.equal(tipped.width, 14);
    const [upper, lower] = [pixel(tipped, 7, 4), pixel(tipped, 7, 15)];
    assert.deepEqual([upper[3], lower[3]], [255, 255]);
    assert.ok((upper[0] as number) > (lower[0] as number) + 60);
  });

  it("is clear where a mesh isn't, and grey where it is", () => {
    const picture = modelPicture(
      meshModel(
        joined(
          boxMesh([0, 0, 0], [4, 10, 10]),
          boxMesh([6, 0, 0], [10, 10, 10]),
        ),
      ),
      20,
    );
    assert.equal(picture.width, 20);
    assert.equal(picture.height, 20);
    // Each front faces the eye: 0.28 + 0.72 × 0.74 of a light grey.
    for (let row = 0; row < 20; row += 1) {
      for (let column = 0; column < 20; column += 1) {
        const gap = column >= 8 && column < 12;
        assert.deepEqual(
          pixel(picture, column, row),
          gap ? [0, 0, 0, 0] : [189, 192, 197, 255],
        );
      }
    }
  });

  it("leaves out a triangle of no area", () => {
    const mesh = {
      positions: Float32Array.of(0, 0, 0, 10, 0, 0, 0, 10, 0, 5, 5, 0),
      triangles: Uint32Array.of(0, 1, 2, 3, 3, 3),
    };
    const picture = modelPicture(meshModel(mesh), 10);
    // Half of the square below its diagonal, the rest clear.
    assert.deepEqual(pixel(picture, 1, 8), [189, 192, 197, 255]);
    assert.deepEqual(pixel(picture, 8, 1), [0, 0, 0, 0]);
  });

  it("draws each point of a cloud, the nearer ones lighter", () => {
    const cloud = {
      // Three points in the bottom left pixel, the nearest second, and one top right.
      positions: Float32Array.of(0, 0, 0, 0, 0, 10, 0, 0, 5, 10, 10, 5),
      triangles: new Uint32Array(),
    };
    const picture = modelPicture(meshModel(cloud), 10);
    assert.equal(picture.width, 10);
    assert.deepEqual(pixel(picture, 0, 9), [232, 236, 242, 255]);
    assert.deepEqual(pixel(picture, 9, 0), [178, 181, 185, 255]);
    assert.equal(opaque(picture), 2);
    // A flat cloud, all at one depth, still shows its points, each as far as the farthest.
    const flat = modelPicture(
      model3dOf({ src: plyUrl([0, 0, 1, 4, 2, 1]) }),
      4,
    );
    assert.deepEqual(pixel(flat, 0, 1), [123, 126, 129, 255]);
    assert.equal(opaque(flat), 2);
  });

  it("shows a solid as its surface seen from the front, lighter to the upper left", () => {
    const picture = modelPicture(
      model3dOf({ solid: { shape: "sphere", r: 5 } }),
      16,
    );
    assert.equal(picture.width, 16);
    assert.equal(picture.height, 16);
    for (const [column, row] of [
      [0, 0],
      [15, 0],
      [0, 15],
      [15, 15],
    ] as const) {
      assert.deepEqual(pixel(picture, column, row), [0, 0, 0, 0]);
    }
    const [red, green, blue, alpha] = pixel(picture, 8, 8) as number[];
    assert.equal(alpha, 255);
    // A light grey, a touch blue.
    assert.ok(
      (red as number) > 150 &&
        (red as number) <= (green as number) &&
        (green as number) <= (blue as number),
    );
    const upperLeft = pixel(picture, 5, 5)[0] as number;
    const lowerRight = pixel(picture, 10, 10)[0] as number;
    assert.ok(upperLeft > lowerRight + 40);
    // Above the middle and beside it each lighter than on the other side of it.
    const redAt = (column: number, row: number) =>
      pixel(picture, column, row)[0] as number;
    assert.ok(redAt(8, 4) > redAt(8, 11) + 40);
    assert.ok(redAt(4, 8) > redAt(11, 8) + 40);
  });

  it("shades a field without a slope in its darkest grey, and gives up on a ray that creeps along a surface", () => {
    const full: Model3d = {
      field: () => -1,
      box: { min: [-1, -1, -1], max: [1, 1, 1] },
    };
    const dark = modelPicture(full, 2);
    assert.deepEqual(
      Array.from(dark.rgba),
      [65, 66, 68, 255, 65, 66, 68, 255, 65, 66, 68, 255, 65, 66, 68, 255],
    );
    // Always a hair outside: each step is so short that the ray never gets through.
    const grazing: Model3d = {
      field: () => 0.02,
      box: { min: [-1, -1, -5], max: [1, 1, 5] },
    };
    assert.ok(modelPicture(grazing, 2).rgba.every((value) => value === 0));
  });
});
