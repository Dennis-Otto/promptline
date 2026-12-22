import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CLOUD_URL, MESH_URL } from "../src/shared/crystal/model3d.ts";
import {
  CRYSTAL_BLOCKS,
  CRYSTAL_DEFAULTS,
  CRYSTAL_MACHINE,
  crystalArtboard,
  crystalOf,
  crystalProblem,
  isCrystal,
  lookProblem,
  MAX_MODEL_FILE,
  modelProblem,
} from "../src/shared/document/crystal.ts";
import { MACHINES } from "../src/shared/document/machines.ts";
import {
  createDocument,
  type Document,
  DocumentError,
  type DrawObject,
  type Picture,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { startDocument } from "../src/shared/document/start.ts";
import { encodePng } from "../src/shared/png.ts";

const block = { depth: 50, ...CRYSTAL_DEFAULTS };

/** A picture of one grey pixel, as a data URL. */
const PIXEL = `data:image/png;base64,${Buffer.from(
  encodePng({
    width: 1,
    height: 1,
    rgba: new Uint8Array([128, 128, 128, 255]),
  }),
).toString("base64")}`;

/** The front of a crystal of 50 × 80 × 50 mm with an object on its layer. */
function withObject(object: DrawObject): Document {
  const document = createDocument(crystalArtboard(50, 80, block));
  return applyAll(document, [
    {
      type: "add-object",
      layer: document.layers[0]?.id as string,
      index: 0,
      object,
    },
  ]).document;
}

const ellipse: DrawObject = {
  id: "ring",
  kind: "ellipse",
  name: "Ring",
  transform: [1, 0, 0, 1, 25, 40],
  style: { fill: null, stroke: "#000000", strokeWidth: 0.5 },
  process: null,
  radiusX: 10,
  radiusY: 10,
};

const picture: Picture = {
  id: "front",
  kind: "image",
  name: "Front",
  transform: [1, 0, 0, 1, 10, 10],
  style: { fill: null, stroke: null, strokeWidth: 0 },
  process: null,
  width: 20,
  height: 20,
  src: PIXEL,
};

describe("a block of crystal whose front the artboard is", () => {
  it("is a block of a depth, a shape, a margin and points apart, or says what is wrong", () => {
    assert.equal(crystalProblem(block), null);
    assert.equal(crystalProblem({ ...block, shape: "heart" }), null);
    assert.equal(crystalProblem(undefined), "it is 5 to 300 mm deep");
    assert.equal(
      crystalProblem({ ...block, depth: 301 }),
      "it is 5 to 300 mm deep",
    );
    assert.equal(
      crystalProblem({ ...block, depth: Number.NaN }),
      "it is 5 to 300 mm deep",
    );
    assert.equal(
      crystalProblem({ ...block, shape: "star" }),
      "its shape is block or heart",
    );
    assert.equal(
      crystalProblem({ ...block, margin: 0.1 }),
      "its margin is 0.5 to 20 mm",
    );
    assert.equal(
      crystalProblem({ ...block, pitch: "fine" }),
      "its pitch is 0.02 to 1 mm",
    );
    assert.equal(
      crystalProblem({ ...block, layer: 3 }),
      "its layer is 0.02 to 2 mm",
    );
  });

  it("makes the artboard its front, kept to a thousandth of a mm, a cuboid without a shape", () => {
    assert.deepEqual(
      crystalArtboard(50.00049, 80, { ...block, shape: "block" }),
      {
        width: 50,
        height: 80,
        machine: CRYSTAL_MACHINE,
        crystal: { depth: 50, margin: 2, pitch: 0.07, layer: 0.07 },
      },
    );
    assert.deepEqual(
      crystalArtboard(95, 80, { ...block, depth: 40, shape: "heart" }).crystal,
      { shape: "heart", depth: 40, margin: 2, pitch: 0.07, layer: 0.07 },
    );
    // Each block that is sold is one that the document takes.
    for (const [width, height, depth, shape] of Object.values(CRYSTAL_BLOCKS)) {
      assert.equal(
        crystalProblem(
          crystalArtboard(width, height, { ...block, depth, shape }).crystal,
        ),
        null,
      );
    }
  });

  it("knows an artboard of crystal by its machine, and takes a cube of its smaller side where it keeps no block", () => {
    const artboard = crystalArtboard(60, 90, { ...block, depth: 30 });
    assert.equal(isCrystal(artboard), true);
    assert.equal(isCrystal({ width: 50, height: 80 }), false);
    assert.deepEqual(crystalOf(artboard), artboard.crystal);
    assert.deepEqual(
      crystalOf({ width: 60.0004, height: 90, machine: CRYSTAL_MACHINE }),
      { depth: 60, ...CRYSTAL_DEFAULTS },
    );
  });

  it("refuses a document whose crystal is wrong", () => {
    assert.throws(
      () =>
        createDocument({
          width: 50,
          height: 80,
          machine: CRYSTAL_MACHINE,
          crystal: { ...block, depth: 0 },
        }),
      (error: unknown) =>
        error instanceof DocumentError &&
        error.message ===
          "The crystal of the artboard is wrong: it is 5 to 300 mm deep.",
    );
  });

  it("starts a document of the X1 inside crystal as xTool's block stood up, one layer of points", () => {
    const machine = MACHINES.find((each) => each.crystal);
    const document = startDocument("de", machine);
    assert.deepEqual(document.artboard, {
      width: 50,
      height: 80,
      machine: CRYSTAL_MACHINE,
      crystal: { depth: 50, margin: 2, pitch: 0.07, layer: 0.07 },
    });
    assert.deepEqual(
      document.layers.map((layer) => [layer.name, layer.process]),
      [["Kristall", "engrave-raster"]],
    );
    assert.equal(
      startDocument("en", machine).layers[0]?.name,
      "Crystal",
      "in English",
    );
  });
});

describe("how an object lies inside the crystal", () => {
  it("is a form with its depth, fill, light and layers, or says what is wrong", () => {
    assert.equal(
      lookProblem({
        form: "solid",
        z: 20,
        depth: 10,
        fill: "volume",
        invert: true,
        even: false,
        density: 0.5,
        layers: 3,
        gap: 0.3,
        cut: 0.2,
      }),
      null,
    );
    assert.equal(
      lookProblem(undefined),
      "its form is flat, extrude, relief, solid",
    );
    assert.equal(
      lookProblem({ form: "flat", z: -1 }),
      "its depth from the front is a number of mm in the block",
    );
    assert.equal(
      lookProblem({ form: "flat", density: 0 }),
      "its density is 0.05 to 1",
    );
    assert.equal(
      lookProblem({ form: "flat", layers: 2.5 }),
      "its layers are a whole number",
    );
    assert.equal(
      lookProblem({ form: "solid", fill: "full" }),
      "its fill is shell or volume",
    );
    assert.equal(
      lookProblem({ form: "flat", invert: "yes" }),
      "whether it is inverted is true or false",
    );
    assert.equal(
      lookProblem({ form: "flat", even: 1 }),
      "whether it is even is true or false",
    );
  });

  it("goes onto any object and changes with a step, and a wrong one is refused", () => {
    const document = withObject(ellipse);
    const solid = applyAll(document, [
      {
        type: "update-object",
        id: "ring",
        patch: { crystal: { form: "solid", depth: 6 } },
      },
    ]).document;
    assert.deepEqual(solid.objects.ring?.crystal, { form: "solid", depth: 6 });
    assert.throws(
      () => withObject({ ...ellipse, crystal: { form: "round" } as never }),
      (error: unknown) =>
        error instanceof DocumentError &&
        /^The look of .* in the crystal is wrong: its form is flat, extrude, relief, solid\.$/.test(
          error.message,
        ),
    );
  });
});

describe("the model of 3D that a picture is the front of", () => {
  const mesh = `${MESH_URL}AAAA`;
  const cloud = `${CLOUD_URL}AAAA`;

  it("is a mesh or a cloud of points in a data URL or a solid, with its file and its turn", () => {
    assert.equal(modelProblem({ src: mesh, file: "cat.stl" }), null);
    assert.equal(modelProblem({ src: cloud, turn: [0, 90, 0] }), null);
    assert.equal(
      modelProblem({ solid: { shape: "sphere", r: 5 }, turn: [10, 0, 0] }),
      null,
    );
    assert.equal(
      modelProblem({
        solid: { shape: "model", size: [1, 1, 1], mesh: 1 },
        meshes: [mesh, mesh],
      }),
      null,
    );
    const solid = { shape: "sphere", r: 5 };
    const box = { min: [-5, -5, -5], max: [5, 5, 5] };
    assert.equal(modelProblem({ solid, box }), null);
    for (const wrong of [
      { src: mesh, box },
      { solid, box: null },
      { solid, box: { min: box.min } },
      { solid, box: { min: [-5, -5], max: [5, 5] } },
      { solid, box: { min: [-5, -5, "a"], max: box.max } },
      { solid, box: { min: box.min, max: [5, 5, Number.NaN] } },
      { solid, box: { min: box.max, max: box.min } },
    ]) {
      assert.equal(
        modelProblem(wrong),
        "the box of its solid is its least and its most x, y and z, in mm",
        JSON.stringify(wrong),
      );
    }
    const joins =
      "the meshes that its solid joins are 1 to 8 meshes in data URLs";
    for (const wrong of [
      { src: mesh, meshes: [mesh] },
      { solid: { shape: "sphere", r: 5 }, meshes: [] },
      { solid: { shape: "sphere", r: 5 }, meshes: mesh },
      { solid: { shape: "sphere", r: 5 }, meshes: [cloud] },
      { solid: { shape: "sphere", r: 5 }, meshes: [7] },
      { solid: { shape: "sphere", r: 5 }, meshes: Array(9).fill(mesh) },
    ]) {
      assert.equal(modelProblem(wrong), joins, JSON.stringify(wrong));
    }
    assert.equal(
      modelProblem({ solid: { shape: "model", size: [1, 1, 1], mesh: 1 } }),
      "a model has the number of one of the 0 meshes that it may join",
    );
    const either =
      "it is either a mesh or a cloud of points in a data URL, or a solid";
    assert.equal(modelProblem(undefined), either);
    assert.equal(modelProblem({ src: PIXEL }), either);
    assert.equal(
      modelProblem({ src: mesh, solid: { shape: "sphere", r: 5 } }),
      either,
    );
    assert.match(
      modelProblem({ solid: { shape: "sphere" } }) as string,
      /\S/,
      "the problem of the solid",
    );
    assert.equal(
      modelProblem({ src: mesh, file: "x".repeat(MAX_MODEL_FILE + 1) }),
      `the name of its file has at most ${MAX_MODEL_FILE} characters`,
    );
    assert.equal(
      modelProblem({ src: mesh, file: 7 }),
      `the name of its file has at most ${MAX_MODEL_FILE} characters`,
    );
    for (const turn of [90, [0, 90], [0, Number.NaN, 0], [0, "90", 0]]) {
      assert.equal(
        modelProblem({ src: mesh, turn }),
        "its turn is three numbers of degrees",
      );
    }
  });

  it("goes onto a picture, which a step turns, and a wrong one is refused", () => {
    const document = withObject({
      ...picture,
      model: { solid: { shape: "sphere", r: 5 } },
    });
    const turned = applyAll(document, [
      {
        type: "update-object",
        id: "front",
        patch: {
          model: { solid: { shape: "sphere", r: 5 }, turn: [0, 90, 0] },
        },
      },
    ]).document;
    assert.deepEqual((turned.objects.front as Picture).model?.turn, [0, 90, 0]);
    assert.throws(
      () => withObject({ ...picture, model: { src: PIXEL } }),
      (error: unknown) =>
        error instanceof DocumentError &&
        /^The model of .* is wrong: it is either a mesh/.test(error.message),
    );
    // A shape has no model.
    assert.throws(
      () =>
        applyAll(withObject(ellipse), [
          {
            type: "update-object",
            id: "ring",
            patch: { model: { src: mesh } } as never,
          },
        ]),
      /An object of the kind ellipse has no model\./,
    );
  });
});
