import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  actionEdit,
  artboardEdit,
  crystalActEdit,
  fieldEdit,
  inspect,
  inspectorHtml,
  machineName,
} from "../src/renderer/inspector.ts";
import type { PathBounds } from "../src/renderer/tools/select.ts";
import type { Edit } from "../src/renderer/tools/shapes.ts";
import {
  CRYSTAL_BLOCKS,
  CRYSTAL_DEFAULTS,
  crystalArtboard,
} from "../src/shared/document/crystal.ts";
import { MACHINES } from "../src/shared/document/machines.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  type Picture,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { textOf } from "../src/shared/i18n.ts";
import { encodePng } from "../src/shared/png.ts";

const bounds: PathBounds = () => [0, 0, 100, 90];
const block = { depth: 50, ...CRYSTAL_DEFAULTS };

const ring: DrawObject = {
  id: "ring",
  kind: "ellipse",
  name: "Ring",
  transform: [1, 0, 0, 1, 25, 40],
  style: { fill: "#000000", stroke: null, strokeWidth: 0 },
  process: null,
  radiusX: 10,
  radiusY: 10,
};

const ball: Picture = {
  id: "ball",
  kind: "image",
  name: "Ball",
  transform: [1, 0, 0, 1, 10, 10],
  style: { fill: null, stroke: null, strokeWidth: 0 },
  process: null,
  width: 10,
  height: 10,
  src: `data:image/png;base64,${Buffer.from(
    encodePng({ width: 1, height: 1, rgba: new Uint8Array(4) }),
  ).toString("base64")}`,
  model: { solid: { shape: "sphere", r: 5 } },
};

/** The front of a crystal of 50 × 80 × 50 mm with objects on its layer. */
function crystal(...objects: DrawObject[]): Document {
  const document = createDocument(crystalArtboard(50, 80, block));
  return applyAll(
    document,
    objects.map((object, index) => ({
      type: "add-object" as const,
      layer: document.layers[0]?.id as string,
      index,
      object,
    })),
  ).document;
}

/** The document after a step. */
const after = (document: Document, edit: Edit | string | null) =>
  applyAll(document, (edit as Edit).operations).document;

const rows = (document: Document, ids: string[] = []) =>
  inspect(document, ids, bounds, "de").crystal?.rows.map((row) =>
    row.map((action) => [action.act, action.pressed]),
  );

describe("the crystal in the inspector", () => {
  it("shows the block whose front the artboard is: its depth, margin and points, its shape, the blocks that are sold and its view in 3D", () => {
    const document = crystal();
    const inspection = inspect(document, [], bounds, "de");
    assert.deepEqual(
      inspection.fields.map((field) => [field.key, field.value]),
      [
        ["artboardWidth", "50"],
        ["artboardHeight", "80"],
        ["crystalDepth", "50"],
        ["crystalMargin", "2"],
        ["crystalPitch", "0,07"],
        ["crystalLayer", "0,07"],
      ],
    );
    assert.equal(inspection.crystal?.title, "Kristall");
    const [shapes, blocks, show] = rows(document) ?? [];
    assert.deepEqual(shapes, [
      ["crystal-shape:block", true],
      ["crystal-shape:heart", false],
    ]);
    assert.equal(blocks?.length, Object.keys(CRYSTAL_BLOCKS).length);
    assert.deepEqual(blocks?.[0], ["crystal-block:rectangle-50x80", true]);
    assert.equal(
      inspection.crystal?.rows[1]?.at(-1)?.label,
      "125 × 105 × 60 · Herz",
    );
    assert.deepEqual(show, [["crystal-show", undefined]]);
    // The machine says itself in the language of the window.
    assert.match(inspection.detail, /xTool X1 · Kristall-Innengravur/);
    assert.equal(
      machineName(MACHINES.find((each) => each.crystal) as never),
      "xTool X1 · inside crystal",
    );
    // Its rows of buttons under the fields, the chosen one pressed.
    const html = inspectorHtml(inspection, "de");
    assert.match(
      html,
      /<div class="crystal-look" role="group" aria-label="Kristall"><span class="crystal-look-title">Kristall<\/span>/,
    );
    assert.match(
      html,
      /data-act="crystal-shape:block" aria-pressed="true">Quader<\/button>/,
    );
    assert.match(
      html,
      /data-act="crystal-show" aria-pressed="false">In 3D zeigen/,
    );
    // An artboard of no crystal has none of it.
    const plain = inspect(createDocument(), [], bounds, "de");
    assert.equal(plain.crystal, undefined);
    assert.doesNotMatch(inspectorHtml(plain, "de"), /data-act="crystal-/);
  });

  it("changes the shape of the block or makes it one that is sold, keeping its margin and points", () => {
    const document = crystal();
    const heart = after(
      document,
      crystalActEdit(document, [], "crystal-shape:heart"),
    );
    assert.deepEqual(heart.artboard.crystal, { shape: "heart", ...block });
    const sold = after(
      document,
      crystalActEdit(document, [], "crystal-block:heart-125x105"),
    );
    assert.deepEqual(
      [sold.artboard.width, sold.artboard.height, sold.artboard.crystal],
      [125, 105, { shape: "heart", ...block, depth: 60 }],
    );
    // A margin that would leave a block no room, and an artboard of no crystal, change nothing.
    const wide = after(
      document,
      fieldEdit(document, [], "crystalMargin", "18", bounds),
    );
    assert.equal(
      crystalActEdit(wide, [], "crystal-block:heart-95x80") === null,
      false,
      "18 mm of 40 leave room",
    );
    const widest = applyAll(document, [
      {
        type: "set-artboard",
        artboard: crystalArtboard(60, 60, { ...block, depth: 60, margin: 20 }),
      },
    ]).document;
    assert.equal(crystalActEdit(widest, [], "crystal-block:heart-95x80"), null);
    assert.equal(
      crystalActEdit(createDocument(), [], "crystal-shape:heart"),
      null,
    );
  });

  it("takes the depth, the margin and the points of the block as typed, and says why where they don't fit", () => {
    const document = crystal();
    const text = textOf("de");
    const deeper = fieldEdit(
      document,
      [],
      "crystalDepth",
      "60,5",
      bounds,
      "de",
    );
    assert.equal((deeper as Edit).label, "Set the depth of the crystal");
    assert.equal(after(document, deeper).artboard.crystal?.depth, 60.5);
    assert.equal(
      after(document, fieldEdit(document, [], "crystalPitch", "0.1", bounds))
        .artboard.crystal?.pitch,
      0.1,
    );
    assert.equal(
      fieldEdit(document, [], "crystalLayer", "3", bounds, "de"),
      text("refused.crystal"),
    );
    // A margin of 18 mm leaves no room in a block of 30 mm.
    const wide = after(
      document,
      fieldEdit(document, [], "crystalMargin", "18", bounds),
    );
    assert.equal(
      fieldEdit(wide, [], "crystalDepth", "30", bounds, "de"),
      text("refused.crystal"),
    );
    assert.equal(
      fieldEdit(document, [], "crystalDepth", "tief", bounds, "de"),
      text("refused.length", { example: "12,5" }),
    );
    // Not on an artboard of no crystal.
    assert.equal(
      fieldEdit(createDocument(), [], "crystalDepth", "40", bounds),
      null,
    );
    // The size of the front keeps the block; another machine leaves it.
    const taller = after(
      document,
      fieldEdit(document, [], "artboardHeight", "100", bounds),
    );
    assert.deepEqual(taller.artboard.crystal, block);
    assert.equal(
      after(document, actionEdit(document, "machine:x1", bounds)).artboard
        .crystal,
      undefined,
    );
    assert.equal(
      artboardEdit(taller, 50, 100),
      null,
      "nothing changes where the size stays",
    );
  });

  it("shows how the selection lies inside the crystal: its depth, thickness or layers, its density, its form, its fill and whether a picture inverts", () => {
    const flat = crystal(ring, ball);
    const inspection = inspect(flat, ["ring"], bounds, "de");
    assert.deepEqual(
      inspection.fields
        .filter((field) => field.key.startsWith("crystal"))
        .map((field) => [field.key, field.value]),
      [
        ["crystalZ", "25"],
        ["crystalLayers", "1"],
        ["crystalDensity", "1"],
      ],
    );
    assert.equal(inspection.crystal?.title, "Im Kristall");
    assert.deepEqual(rows(flat, ["ring"]), [
      [
        ["crystal-form:flat", true],
        ["crystal-form:extrude", false],
        ["crystal-form:relief", false],
        ["crystal-form:solid", false],
      ],
      [["crystal-show", undefined]],
    ]);
    // A model is a body by itself, as deep as it is for its size; a picture inverts.
    const model = inspect(flat, ["ball"], bounds, "de");
    assert.deepEqual(
      model.fields
        .filter((field) => field.key.startsWith("crystal"))
        .map((field) => [field.key, field.value]),
      [
        ["crystalZ", "25"],
        ["crystalReach", "10"],
        ["crystalDensity", "1"],
      ],
    );
    assert.deepEqual(rows(flat, ["ball"])?.[1], [
      ["crystal-fill:shell", true],
      ["crystal-fill:volume", false],
      ["crystal-invert", false],
      ["crystal-show", undefined],
    ]);
    // A shape as an extrusion of its own depth, at its own depth.
    const extruded = crystal({
      ...ring,
      crystal: {
        form: "extrude",
        z: 12.5,
        depth: 3,
        fill: "volume",
        density: 0.4,
      },
    });
    assert.deepEqual(
      inspect(extruded, ["ring"], bounds, "en")
        .fields.filter((field) => field.key.startsWith("crystal"))
        .map((field) => [field.key, field.value]),
      [
        ["crystalZ", "12.5"],
        ["crystalReach", "3"],
        ["crystalDensity", "0.4"],
      ],
    );
    // A relief without a depth reaches as deep as its form does.
    const relief = crystal({ ...ring, crystal: { form: "relief" } });
    assert.equal(
      inspect(relief, ["ring"], bounds, "en").fields.find(
        (field) => field.key === "crystalReach",
      )?.value,
      "8",
    );
    // Without a crystal, nothing of it.
    const plain = applyAll(createDocument(), [
      { type: "add-object", layer: "layer-1", index: 0, object: ring },
    ]).document;
    assert.equal(inspect(plain, ["ring"], bounds).crystal, undefined);
  });

  it("offers a 3D model of a flat picture, made by TripoSR, and of no picture that has one", () => {
    const { model: _model, ...photo } = ball;
    const flat = crystal(ring, { ...photo, id: "photo" });
    assert.deepEqual(rows(flat, ["photo"])?.at(-1)?.slice(-2), [
      ["crystal-model3d", undefined],
      ["crystal-show", undefined],
    ]);
    assert.match(
      inspectorHtml(inspect(flat, ["photo"], bounds, "de"), "de"),
      /data-act="crystal-model3d" aria-pressed="false">3D-Modell erstellen<\/button>/,
    );
    assert.equal(
      inspect(flat, ["photo"], bounds, "en")
        .crystal?.rows.at(-1)
        ?.find((action) => action.act === "crystal-model3d")?.label,
      "Make a 3D model",
    );
    // Not for a picture that is a model, two pictures or a shape.
    const made = crystal(ball, { ...photo, id: "photo" });
    for (const ids of [["ball"], ["ball", "photo"], ["ring"]]) {
      assert.ok(
        !rows(ids[0] === "ring" ? flat : made, ids)
          ?.flat()
          .some(([act]) => act === "crystal-model3d"),
        ids.join(),
      );
    }
  });

  it("changes the form, the fill and the inverting of every selected object in one step", () => {
    const document = crystal(ring, ball);
    const solid = after(
      document,
      crystalActEdit(document, ["ring", "ball"], "crystal-form:solid"),
    );
    assert.deepEqual(solid.objects.ring?.crystal, { form: "solid" });
    assert.deepEqual(solid.objects.ball?.crystal, { form: "solid" });
    const filled = after(
      solid,
      crystalActEdit(solid, ["ring"], "crystal-fill:volume"),
    );
    assert.deepEqual(filled.objects.ring?.crystal, {
      form: "solid",
      fill: "volume",
    });
    // Inverted where not all are, and back where all are.
    const inverted = after(
      filled,
      crystalActEdit(filled, ["ring", "ball"], "crystal-invert"),
    );
    assert.equal(inverted.objects.ball?.crystal?.invert, true);
    const back = after(
      inverted,
      crystalActEdit(inverted, ["ring", "ball"], "crystal-invert"),
    );
    assert.equal(back.objects.ring?.crystal?.invert, false);
    assert.equal(crystalActEdit(document, [], "crystal-form:solid"), null);
  });

  it("takes where the selection lies, how thick, how dense and in how many layers as typed, within the block", () => {
    const document = crystal(ring);
    const text = textOf("en");
    const deeper = after(
      document,
      fieldEdit(document, ["ring"], "crystalZ", "12", bounds),
    );
    assert.deepEqual(deeper.objects.ring?.crystal, { form: "flat", z: 12 });
    const thick = after(
      deeper,
      fieldEdit(deeper, ["ring"], "crystalReach", "6", bounds),
    );
    assert.equal(thick.objects.ring?.crystal?.depth, 6);
    const faint = after(
      thick,
      fieldEdit(thick, ["ring"], "crystalDensity", "0.5", bounds),
    );
    assert.equal(faint.objects.ring?.crystal?.density, 0.5);
    const layered = after(
      faint,
      fieldEdit(faint, ["ring"], "crystalLayers", "3", bounds),
    );
    assert.equal(layered.objects.ring?.crystal?.layers, 3);
    assert.equal(
      fieldEdit(document, ["ring"], "crystalZ", "51", bounds),
      text("refused.crystalLook", { least: "0", most: "50" }),
    );
    assert.equal(
      fieldEdit(document, ["ring"], "crystalLayers", "2.5", bounds),
      text("refused.crystalLook", { least: "1", most: "5" }),
    );
    assert.equal(
      fieldEdit(document, ["ring"], "crystalDensity", "0", bounds),
      text("refused.crystalLook", { least: "0.05", most: "1" }),
    );
    assert.equal(
      fieldEdit(document, ["ring"], "crystalReach", "301", bounds),
      text("refused.crystalLook", { least: "0", most: "300" }),
    );
    assert.equal(fieldEdit(document, [], "crystalZ", "12", bounds), null);
  });
});
