import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dataUrlBytes } from "../src/shared/base64.ts";
import { firstModelMiddle, joinModels } from "../src/shared/crystal/join.ts";
import {
  type Mesh,
  meshBox,
  readModel,
  writeModel,
} from "../src/shared/crystal/mesh.ts";
import {
  bytesUrl,
  CLOUD_URL,
  MESH_URL,
} from "../src/shared/crystal/model3d.ts";
import type { SolidNode } from "../src/shared/crystal/solid.ts";
import { crystalArtboard } from "../src/shared/document/crystal.ts";
import {
  createDocument,
  type Document,
  DocumentError,
  type DrawObject,
  type ModelOf,
  type Picture,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";

/** A cuboid from one corner to the other, its 12 triangles facing out. */
function cuboid(x: number, y: number, z: number): Mesh {
  return {
    positions: Float32Array.from(
      [0, 1, 2, 3, 4, 5, 6, 7].flatMap((corner) => [
        corner & 1 ? x : 0,
        corner & 2 ? y : 0,
        corner & 4 ? z : 0,
      ]),
    ),
    triangles: Uint32Array.from([
      0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6, 0, 1, 4, 1, 5, 4, 2, 6, 3, 3, 6, 7, 0,
      4, 2, 2, 4, 6, 1, 3, 5, 3, 7, 5,
    ]),
  };
}

const glbUrl = (mesh: Mesh) => bytesUrl(MESH_URL, writeModel(mesh, "glb"));

const DOG = glbUrl(cuboid(10, 20, 6));
const A = glbUrl(cuboid(1, 1, 1));
const B = glbUrl(cuboid(2, 1, 1));

/** A model of the drawing, as large as its frame and as deep as its look says. */
function modelOf(
  id: string,
  name: string,
  model: ModelOf,
  width: number,
  height: number,
  depth?: number,
): Picture {
  return {
    id,
    kind: "image",
    name,
    transform: [1, 0, 0, 1, 10, 10],
    style: { fill: null, stroke: null, strokeWidth: 0 },
    process: null,
    width,
    height,
    src: "data:image/png;base64,AAAA",
    model,
    ...(depth !== undefined ? { crystal: { form: "solid", depth } } : {}),
  };
}

/** A document of a crystal with these objects. */
function documentOf(...objects: DrawObject[]): Document {
  return applyAll(
    createDocument(
      crystalArtboard(50, 80, { depth: 50, margin: 2, pitch: 0.1, layer: 0.1 }),
    ),
    objects.map((object, index) => ({
      type: "add-object" as const,
      layer: "layer-1",
      index,
      object,
    })),
  ).document;
}

const RECT: DrawObject = {
  id: "rect-1",
  kind: "rect",
  name: "Frame",
  transform: [1, 0, 0, 1, 0, 0],
  style: { fill: "#000000", stroke: null, strokeWidth: 0 },
  process: null,
  width: 5,
  height: 5,
  cornerRadius: 0,
};

const join = (document: Document, solid: unknown) =>
  joinModels(document, solid as SolidNode);

describe("models of the drawing joined in a solid", () => {
  it("makes each shape model a mesh of the solid, as large as its model lies in the drawing", () => {
    const document = documentOf(
      modelOf("image-1", "Dog", { src: DOG, file: "dog.glb" }, 5, 10, 3),
      // Without a depth of its look, as deep as it is for its width and height: 1 × 2.
      modelOf("image-2", "Cat", { src: A }, 2, 2),
    );
    const joined = join(document, {
      shape: "union",
      smooth: 1,
      of: [
        { shape: "model", model: "Dog", at: [0, 1, 0], hollow: 0.5 },
        { shape: "box", size: [1, 1, 1] },
        { shape: "model", model: "image-2" },
      ],
    });
    assert.deepEqual(joined, {
      solid: {
        shape: "union",
        smooth: 1,
        of: [
          {
            shape: "model",
            at: [0, 1, 0],
            hollow: 0.5,
            size: [5, 10, 3],
            mesh: 0,
          },
          { shape: "box", size: [1, 1, 1] },
          { shape: "model", size: [2, 2, 2], mesh: 1 },
        ],
      },
      meshes: [DOG, A],
      used: ["image-1", "image-2"],
    });
  });

  it("takes the same model twice as one mesh, as large as three mm or its largest side say", () => {
    const document = documentOf(
      modelOf("image-1", "Dog", { src: DOG }, 5, 10, 3),
    );
    const joined = join(document, {
      shape: "union",
      of: [
        { shape: "model", model: "Dog" },
        { shape: "model", model: "image-1", size: 20, mirror: "x" },
        { shape: "model", model: "Dog", size: [1, 2, 3] },
      ],
    });
    assert.deepEqual(
      (
        joined.solid as unknown as { of: { size: number[]; mesh: number }[] }
      ).of.map((each) => [each.size, each.mesh]),
      [
        [[5, 10, 3], 0],
        [[10, 20, 6], 0],
        [[1, 2, 3], 0],
      ],
    );
    assert.deepEqual(joined.meshes, [DOG]);
    assert.deepEqual(joined.used, ["image-1"]);
  });

  it("turns the mesh of a model as the model lies", () => {
    const document = documentOf(
      modelOf("image-1", "Dog", { src: DOG, turn: [0, 90, 0] }, 6, 20, 10),
      modelOf("image-2", "Cat", { src: A, turn: [0, 0, 0] }, 1, 1, 1),
    );
    const joined = join(document, {
      shape: "union",
      of: [
        { shape: "model", model: "Dog" },
        { shape: "model", model: "Cat" },
      ],
    });
    const [turned, plain] = joined.meshes as [string, string];
    assert.ok(turned.startsWith(MESH_URL));
    assert.notEqual(turned, DOG);
    // Its width and its depth swap, about its middle.
    const { min, max } = meshBox(readModel(dataUrlBytes(turned), "glb"));
    assert.deepEqual(
      [0, 1, 2].map((axis) =>
        Math.round((max[axis] as number) - (min[axis] as number)),
      ),
      [6, 20, 10],
    );
    assert.equal(plain, A);
  });

  it("takes a solid of before with its shapes and its meshes numbered anew, turned as it lies", () => {
    const base: SolidNode = {
      shape: "union",
      of: [
        { shape: "model", size: [1, 1, 1], mesh: 1 },
        { shape: "box", size: [1, 1, 1] },
        {
          shape: "model",
          size: [2, 2, 2],
          solid: { shape: "model", size: [1, 1, 1], mesh: 0 },
        },
      ],
    };
    const document = documentOf(
      modelOf("image-1", "Dog", { src: DOG }, 5, 10, 3),
      modelOf(
        "image-2",
        "Base",
        { solid: base, meshes: [A, B], turn: [0, 0, 90] },
        4,
        4,
        2,
      ),
      modelOf("image-3", "Plain", { solid: base, meshes: [A, B] }, 4, 4, 2),
    );
    const joined = join(document, {
      shape: "union",
      of: [
        { shape: "model", model: "Dog" },
        { shape: "model", model: "Base", at: [0, -8, 0] },
        { shape: "model", model: "Plain", size: 8 },
      ],
    });
    const renumbered: SolidNode = {
      shape: "union",
      of: [
        { shape: "model", size: [1, 1, 1], mesh: 1 },
        { shape: "box", size: [1, 1, 1] },
        {
          shape: "model",
          size: [2, 2, 2],
          solid: { shape: "model", size: [1, 1, 1], mesh: 2 },
        },
      ],
    };
    assert.deepEqual(joined.solid, {
      shape: "union",
      of: [
        { shape: "model", size: [5, 10, 3], mesh: 0 },
        {
          shape: "model",
          at: [0, -8, 0],
          size: [4, 4, 2],
          solid: { shape: "union", of: [renumbered], turn: [0, 0, 90] },
        },
        { shape: "model", size: [8, 8, 4], solid: renumbered },
      ],
    });
    assert.deepEqual(joined.meshes, [DOG, B, A]);
    assert.deepEqual(joined.used, ["image-1", "image-2", "image-3"]);
    // A solid of shapes alone joins no meshes.
    const heart = documentOf(
      modelOf(
        "image-1",
        "Heart",
        { solid: { shape: "sphere", r: 1 } },
        4,
        4,
        4,
      ),
    );
    assert.deepEqual(join(heart, { shape: "model", model: "Heart" }), {
      solid: {
        shape: "model",
        size: [4, 4, 4],
        solid: { shape: "sphere", r: 1 },
      },
      meshes: [],
      used: ["image-1"],
    });
  });

  it("takes one mesh of a solid of before alone, as large as it lies in the drawing", () => {
    // A box of 9 × 2 × 2 mm, drawn twice as large.
    const base: SolidNode = {
      shape: "union",
      of: [
        { shape: "box", size: [2, 2, 2], at: [3, 0, 0] },
        { shape: "model", size: [1, 1, 1], mesh: 1 },
        {
          shape: "model",
          size: [4, 2, 2],
          at: [-3, 0, 0],
          solid: { shape: "model", size: [4, 2, 2], mesh: 0 },
        },
      ],
    };
    const document = documentOf(
      modelOf("image-1", "Base", { solid: base, meshes: [A, B] }, 18, 4, 4),
    );
    const alone = join(document, { shape: "model", model: "Base", mesh: 0 });
    assert.deepEqual(alone, {
      solid: { shape: "model", size: [8, 4, 4], mesh: 0 },
      meshes: [A],
      used: ["image-1"],
    });
    assert.deepEqual(
      join(document, { shape: "model", model: "Base", mesh: 1, size: 1 }).solid,
      { shape: "model", size: [1, 1, 1], mesh: 0 },
    );
  });

  it("takes a mesh of a turned solid as large as the solid is drawn, and a solid by the box that it fills", () => {
    // 9 × 2 × 2 mm on its side: 2 × 9 × 2 mm in its frame, drawn twice as large.
    const base: SolidNode = {
      shape: "union",
      of: [
        { shape: "box", size: [2, 2, 2], at: [3.5, 0, 0] },
        { shape: "model", size: [7, 2, 2], at: [-1, 0, 0], mesh: 0 },
      ],
    };
    const turn = [0, 0, 90] as const;
    const box = { min: [-1, -4.5, -1], max: [1, 4.5, 1] } as const;
    const document = documentOf(
      modelOf(
        "image-1",
        "Base",
        { solid: base, meshes: [A], turn, box },
        4,
        18,
        4,
      ),
    );
    const alone = join(document, { shape: "model", model: "Base", mesh: 0 });
    const { size } = alone.solid as { size: readonly number[] };
    assert.deepEqual(
      size.map((side) => Math.round(side * 1e6) / 1e6),
      [14, 4, 4],
    );
    // The whole keeps the box that its frame shows; one that the chat gives counts for nothing.
    assert.deepEqual(
      join(document, {
        shape: "model",
        model: "Base",
        box: { min: [0, 0, 0], max: [1, 1, 1] },
      }).solid,
      {
        shape: "model",
        size: [4, 18, 4],
        solid: { shape: "union", of: [base], turn },
        box,
      },
    );
  });

  it("refuses a shape model of no model of 3D, a cloud of points, or a mesh that its model hasn't", () => {
    const base: SolidNode = { shape: "model", size: [1, 1, 1], mesh: 0 };
    const document = documentOf(
      RECT,
      modelOf("image-1", "Dog", { src: DOG }, 5, 10, 3),
      modelOf("image-2", "Points", { src: `${CLOUD_URL}AAAA` }, 5, 5, 5),
      modelOf("image-3", "Base", { solid: base, meshes: [A] }, 5, 5, 5),
      (({ model: _, ...photo }) => photo)(
        modelOf("image-4", "Photo", { src: A }, 5, 5),
      ) as DrawObject,
    );
    const refusals: [unknown, RegExp][] = [
      [
        { shape: "model" },
        /^A shape model names a model of 3D of the drawing in model, by its id or name\.$/,
      ],
      [{ shape: "model", model: 7 }, /in model, by its id or name/],
      [
        { shape: "model", model: "Frame" },
        /^Frame is no model of 3D: a shape model takes one of the crystal\.$/,
      ],
      [{ shape: "model", model: "Photo" }, /^Photo is no model of 3D/],
      [
        { shape: "model", model: "Points" },
        /^Points is a cloud of points, which has no surface to join\.$/,
      ],
      [
        { shape: "model", model: "Dog", mesh: 0 },
        /^Dog is one mesh: mesh takes one of the meshes that a solid joins\.$/,
      ],
      [
        { shape: "model", model: "Base", mesh: 1 },
        /^Base joins 1 meshes: give mesh as the number of one, counted from 0\.$/,
      ],
      [{ shape: "model", model: "Base", mesh: "0" }, /^Base joins 1 meshes/],
      [
        {
          shape: "union",
          of: [
            { shape: "box", size: [1, 1, 1] },
            { shape: "model", model: "Nobody" },
          ],
        },
        /Nobody/,
      ],
    ];
    for (const [solid, message] of refusals) {
      assert.throws(
        () => join(document, solid),
        (error: Error) =>
          error instanceof DocumentError && message.test(error.message),
        JSON.stringify(solid),
      );
    }
  });

  it("joins at most eight meshes", () => {
    const models = Array.from({ length: 9 }, (_, at) =>
      modelOf(
        `image-${at + 1}`,
        `M${at}`,
        { src: glbUrl(cuboid(1 + at, 1, 1)) },
        1,
        1,
        1,
      ),
    );
    const document = documentOf(...models);
    const of = (count: number) => ({
      shape: "union",
      of: models
        .slice(0, count)
        .map((model) => ({ shape: "model", model: model.name })),
    });
    assert.equal(join(document, of(8)).meshes.length, 8);
    assert.throws(
      () => join(document, of(9)),
      (error: Error) =>
        error instanceof DocumentError &&
        error.message === "A solid joins at most 8 meshes of models.",
    );
  });
});

describe("the middle of the first model of a solid", () => {
  it("is where the shapes round it move and turn it, or none without a model", () => {
    assert.equal(firstModelMiddle({ shape: "sphere", r: 1 }), null);
    assert.deepEqual(
      firstModelMiddle({ shape: "model", size: [1, 1, 1], mesh: 0 }),
      [0, 0, 0],
    );
    assert.equal(
      firstModelMiddle({ shape: "union", of: [{ shape: "sphere", r: 1 }] }),
      null,
    );
    const middle = firstModelMiddle({
      shape: "union",
      at: [10, 0, 0],
      turn: [0, 0, 90],
      of: [
        { shape: "box", size: [1, 1, 1] },
        { shape: "model", size: [1, 1, 1], mesh: 0, at: [1, 0, 0] },
        { shape: "model", size: [1, 1, 1], mesh: 1, at: [5, 0, 0] },
      ],
    }) as unknown as number[];
    assert.deepEqual(
      middle.map((value) => Math.round(value * 1e9) / 1e9),
      [10, 1, 0],
    );
  });
});
