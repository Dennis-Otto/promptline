import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { contextMenu } from "../src/renderer/menu.ts";
import type { Gradient } from "../src/shared/document/gradient.ts";
import {
  documentMaterial,
  grainPath,
  LOOKS,
  light,
  lookedObject,
  lookOf,
  mixColour,
} from "../src/shared/document/look.ts";
import { MATERIALS, materialEdit } from "../src/shared/document/materials.ts";
import type { DrawObject } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

const wood = LOOKS["plywood-3"];
const slate = LOOKS.slate;

const shape = (style: Partial<DrawObject["style"]>, more = {}) =>
  ({
    id: "a",
    kind: "rect",
    name: "a",
    transform: [1, 0, 0, 1, 0, 0],
    style: { fill: null, stroke: "#000000", strokeWidth: 0.1, ...style },
    process: null,
    width: 1,
    height: 1,
    cornerRadius: 0,
    ...more,
  }) as DrawObject;

/** A gradient from black to white. */
const fade: Gradient = {
  kind: "linear",
  angle: 0,
  stops: [
    { offset: 0, color: "#000000" },
    { offset: 1, color: "#ffffff" },
  ],
};

describe("the look of a material", () => {
  it("knows each material, and the material of a document by the laser of its layers", () => {
    for (const material of MATERIALS) {
      assert.equal(LOOKS[material.id]?.material, material.id);
    }
    const welcome = welcomeDocument();
    assert.equal(documentMaterial(welcome), null);
    const slate = MATERIALS.find((each) => each.id === "slate");
    assert.ok(slate);
    const engraved = applyAll(
      welcome,
      materialEdit(welcome, slate).operations,
    ).document;
    assert.equal(documentMaterial(engraved), "slate");
    assert.equal(lookOf(null), wood);
    assert.equal(lookOf("unknown"), wood);
    assert.equal(lookOf("slate").material, "slate");
  });

  it("draws what is made in the colours of the burn, and leaves out what isn't", () => {
    assert.ok(wood);
    assert.equal(lookedObject(shape({}, { helper: true }), "cut", wood), null);
    assert.equal(lookedObject(shape({}), "none", wood), null);
    const picture = { ...shape({}), kind: "image" } as unknown as DrawObject;
    assert.equal(lookedObject(picture, "engrave-raster", wood), picture);
    // No machine makes anything of a picture along a line.
    assert.equal(lookedObject(picture, "cut", wood), null);
    assert.equal(lookedObject(picture, "score", wood, true), null);
    assert.deepEqual(
      lookedObject(shape({ fill: "#ff0000" }), "cut", wood)?.style,
      {
        fill: null,
        stroke: wood.cut,
        strokeWidth: 0.3,
      },
    );
    assert.deepEqual(lookedObject(shape({}), "score", wood)?.style, {
      fill: null,
      stroke: wood.score,
      strokeWidth: 0.2,
    });
    // What is printed keeps its colours; its edge is cut.
    assert.deepEqual(
      lookedObject(shape({ fill: "#ff0000" }), "print-and-cut", wood)?.style,
      { fill: "#ff0000", stroke: wood.cut, strokeWidth: 0.3 },
    );
    assert.deepEqual(
      lookedObject(shape({ fill: "#202020" }), "engrave-vector", wood)?.style,
      { fill: wood.engrave, stroke: null, strokeWidth: 0.15 },
    );
    // White burns like black, as the laser goes by the layer; a gradient burns whole.
    assert.deepEqual(
      lookedObject(
        shape({ fill: "#ffffff", stroke: null }),
        "engrave-vector",
        wood,
      )?.style,
      { fill: wood.engrave, stroke: null, strokeWidth: 0.15 },
    );
    assert.deepEqual(
      lookedObject(
        shape({ stroke: null, gradient: fade }),
        "engrave-vector",
        wood,
      )?.style,
      { fill: wood.engrave, stroke: null, strokeWidth: 0.15 },
    );
    // A line alone, without an area: as thin as the beam, however wide it is drawn and
    // whatever its colour.
    for (const style of [
      {},
      { strokeWidth: 3 },
      { stroke: "#ffffff" },
      { stroke: null },
    ]) {
      assert.deepEqual(
        lookedObject(shape(style), "engrave-vector", wood)?.style,
        { fill: null, stroke: wood.engrave, strokeWidth: 0.15 },
      );
    }
    // Nor has one whose gradient was taken away, as the inspector leaves it.
    assert.deepEqual(
      lookedObject(shape({ gradient: null } as never), "engrave-vector", wood)
        ?.style,
      { fill: null, stroke: wood.engrave, strokeWidth: 0.15 },
    );
    assert.equal(light("#f5f0e6"), true);
    assert.equal(light("#808080"), false);
    assert.equal(light("red"), false);
  });

  it("keeps what is printed as it is drawn, but for what is cut, and how each looks", () => {
    assert.ok(wood && slate);
    const red = shape({ fill: "#ff0000", strokeWidth: 2 });
    for (const process of [
      "engrave-vector",
      "engrave-raster",
      "print-and-cut",
    ] as const) {
      assert.equal(lookedObject(red, process, wood, true), red);
    }
    const cut = lookedObject(red, "cut", wood, true);
    assert.equal(cut?.style.stroke, wood.cut);
    // The same for the same object, so that what is worked out for it stays.
    assert.equal(lookedObject(red, "cut", wood, true), cut);
    assert.equal(lookedObject(red, "cut", slate)?.style.stroke, slate.cut);
    assert.equal(lookedObject(red, "score", slate)?.style.stroke, slate.score);
  });

  it("burns an engraving in greys as deep as each colour is dark, also along a gradient", () => {
    assert.ok(wood);
    const burnt = (style: Partial<DrawObject["style"]>) =>
      lookedObject(shape(style), "engrave-raster", wood)?.style;
    const fill = (color: string) => burnt({ fill: color })?.fill as string;
    assert.equal(fill("#ffffff"), wood.sheet);
    assert.equal(fill("#000000"), wood.engrave);
    // A colour that doesn't read burns whole.
    assert.equal(fill("red"), wood.engrave);
    // Day, twilight and night of the sample: each darker than the one before.
    const tones = ["#ffffff", "#a8845a", "#4a2c14", "#000000"].map((color) =>
      Number.parseInt(fill(color).slice(1, 3), 16),
    );
    assert.deepEqual(
      tones,
      [...new Set(tones)].sort((a, b) => b - a),
    );
    // Lines burn the same way, at least as wide as the point of the laser.
    assert.deepEqual(burnt({ stroke: "#808080" }), {
      fill: null,
      stroke: mixColour(wood.sheet, wood.engrave, 127 / 255),
      strokeWidth: 0.15,
    });
    // A gradient keeps its stops, each in the tone of its grey.
    assert.deepEqual(burnt({ fill: "#000000", stroke: null, gradient: fade }), {
      fill: wood.engrave,
      stroke: null,
      strokeWidth: 0.15,
      gradient: {
        kind: "linear",
        angle: 0,
        stops: [
          { offset: 0, color: wood.engrave },
          { offset: 1, color: wood.sheet },
        ],
      },
    });
  });

  it("draws the grain of wood within the sheet, the same each time", () => {
    const grain = grainPath(100, 60);
    assert.equal(grainPath(100, 60), grain);
    assert.notEqual(grainPath(100, 61), grain);
    const ys = [...grain.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map((match) =>
      Number(match[2]),
    );
    assert.ok(ys.length > 100);
    assert.ok(Math.min(...ys) > 0 && Math.max(...ys) < 60);
  });

  it("is in the menu of the canvas, with a picture to save", () => {
    const items = contextMenu({
      selected: 0,
      canPaste: false,
      gridShown: true,
      snapping: true,
      materialView: true,
    });
    const view = items.find(
      (item) => "id" in item && item.id === "material-view",
    );
    assert.ok(view && "checked" in view && view.checked);
    assert.ok(items.some((item) => "id" in item && item.id === "save-preview"));
    const off = contextMenu({
      selected: 0,
      canPaste: false,
      gridShown: true,
      snapping: true,
    });
    const unchecked = off.find(
      (item) => "id" in item && item.id === "material-view",
    );
    assert.ok(unchecked && "checked" in unchecked && !unchecked.checked);
  });
});
