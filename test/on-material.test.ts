import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { stepLabel } from "../src/renderer/step-labels.ts";
import type { Document, DrawObject } from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import {
  bedPieces,
  materialDesign,
  onMaterialEdit,
} from "../src/shared/document/pieces.ts";
import {
  liesInside,
  moved,
  outlinesOf,
  type Point,
} from "../src/shared/document/region.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

/** A rectangle from a corner, turned by degrees about its middle. */
function rectangle(
  x: number,
  y: number,
  width: number,
  height: number,
  degrees = 0,
): Point[] {
  const [cx, cy] = [x + width / 2, y + height / 2];
  const angle = (degrees * Math.PI) / 180;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return (
    [
      [x, y],
      [x + width, y],
      [x + width, y + height],
      [x, y + height],
    ] as Point[]
  ).map(([px, py]) => [
    cx + (px - cx) * cos - (py - cy) * sin,
    cy + (px - cx) * sin + (py - cy) * cos,
  ]);
}

/** A circle of points about a middle. */
function circle(x: number, y: number, radius: number): Point[] {
  return Array.from({ length: 64 }, (_, at) => [
    x + radius * Math.cos((at / 64) * 2 * Math.PI),
    y + radius * Math.sin((at / 64) * 2 * Math.PI),
  ]);
}

/** A plate of a design, width × height mm, in the corner, on a bed of pieces. */
function plateOn(zone: Point[][], width: number, height: number): Document {
  const welcome = welcomeDocument();
  return applyAll(welcome, [
    { type: "set-artboard", artboard: { width: 600, height: 400 } },
    {
      type: "add-object",
      layer: welcome.layers[0]?.id as string,
      index: 0,
      object: {
        id: "plate",
        kind: "rect",
        name: "Plate",
        transform: [1, 0, 0, 1, 5, 5],
        style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
        process: null,
        width,
        height,
        cornerRadius: 0,
      } as DrawObject,
    } as Operation,
    { type: "set-bed", bed: { shown: false, kept: false, zone } },
  ]).document;
}

/** The plate where the step lays it, and its turn in degrees. */
function laidPlate(document: Document, operations: Operation[]) {
  const plate = applyAll(document, operations).document.objects
    .plate as DrawObject;
  const [a, b, , , e, f] = plate.transform;
  return {
    plate,
    degrees: Math.round((Math.atan2(b, a) * 180) / Math.PI),
    scale: Math.hypot(a, b),
    at: [e, f] as Point,
  };
}

describe("a design laid onto the material", () => {
  it("goes to the middle of the largest piece, turned with it, at its own size", () => {
    const document = plateOn(
      [rectangle(10, 10, 30, 20), rectangle(200, 100, 80, 40, 20)],
      40,
      10,
    );
    const laid = onMaterialEdit(document, ["plate"]);
    assert.equal(laid.fits, true);
    assert.equal(laid.label, "Place on the material");
    assert.equal(stepLabel(laid.label, "de"), "Aufs Material legen");
    const { plate, degrees, scale } = laidPlate(document, laid.operations);
    assert.equal(degrees, 20);
    assert.ok(Math.abs(scale - 1) < 1e-9);
    // Its middle on the middle of the piece.
    const middle = moved(plate.transform, [20, 5]);
    assert.ok(Math.abs(middle[0] - 240) < 1e-6);
    assert.ok(Math.abs(middle[1] - 120) < 1e-6);
    const largest = bedPieces(document.bed?.zone)[1];
    assert.ok(largest);
    assert.ok(liesInside(largest.loops, outlinesOf(plate), 2));
  });

  it("turns a quarter more where it lies wholly on the piece only so, either way", () => {
    for (const degrees of [0, 10]) {
      const document = plateOn([rectangle(100, 100, 20, 60, degrees)], 40, 10);
      const laid = onMaterialEdit(document, ["plate"]);
      assert.equal(laid.fits, true);
      const turned = laidPlate(document, laid.operations);
      assert.equal(Math.abs(turned.degrees - degrees), 90);
      assert.ok(Math.abs(turned.scale - 1) < 1e-9);
    }
  });

  it("stays upright on a round piece, and in the middle, larger than the piece, never smaller", () => {
    const round = plateOn([circle(300, 200, 30)], 20, 20);
    const onRound = onMaterialEdit(round, ["plate"]);
    assert.equal(onRound.fits, true);
    assert.equal(laidPlate(round, onRound.operations).degrees, 0);
    // The largest piece first, a smaller one after it.
    const large = plateOn(
      [rectangle(200, 100, 80, 40, 20), rectangle(400, 300, 30, 20)],
      200,
      10,
    );
    const tooLarge = onMaterialEdit(large, ["plate"]);
    assert.equal(tooLarge.fits, false);
    const { plate, degrees, scale } = laidPlate(large, tooLarge.operations);
    assert.equal(degrees, 0);
    assert.ok(Math.abs(scale - 1) < 1e-9);
    const middle = moved(plate.transform, [100, 5]);
    assert.ok(Math.abs(middle[0] - 240) < 1e-6);
    assert.ok(Math.abs(middle[1] - 120) < 1e-6);
    // The middle of a ring lies in its hole: the design goes to the middle of its box,
    // where it doesn't lie on the material.
    const ring = plateOn([circle(300, 200, 40), circle(300, 200, 15)], 10, 10);
    assert.equal(onMaterialEdit(ring, ["plate"]).fits, false);
  });

  it("says why where there is no piece, or nothing that draws", () => {
    const bare = applyAll(plateOn([], 40, 10), [
      { type: "set-bed", bed: null },
    ]).document;
    assert.throws(
      () => onMaterialEdit(bare, ["plate"]),
      /No pieces were found on the bed/,
    );
    const document = plateOn([rectangle(200, 100, 80, 40)], 40, 10);
    assert.throws(
      () => onMaterialEdit(document, ["missing"]),
      /The design draws nothing to lay onto the material/,
    );
  });
});

describe("what goes onto the material", () => {
  it("is the selection, else what is drawn and may be moved, without helpers or other variants", () => {
    const document = plateOn([], 40, 10);
    assert.deepEqual(materialDesign(document, ["plate"]), ["plate"]);
    const all = materialDesign(document, []);
    assert.ok(all.includes("plate"));
    const [first, second, third, fourth] = all.filter((id) => id !== "plate");
    assert.ok(first && second && third);
    const layer = document.layers.find((each) => each.objects.includes(first))
      ?.id as string;
    const changed = applyAll(document, [
      { type: "update-object", id: first, patch: { locked: true } },
      { type: "update-object", id: second, patch: { helper: true } },
      { type: "update-object", id: third, patch: { variant: "B" } },
      ...(fourth
        ? [
            {
              type: "update-object",
              id: fourth,
              patch: { variant: "C" },
            } as Operation,
          ]
        : []),
    ] as Operation[]).document;
    const left = materialDesign(changed, []);
    assert.ok(left.includes("plate"));
    for (const gone of [first, second, third, fourth]) {
      if (gone) {
        assert.ok(!left.includes(gone), `${gone} is left out`);
      }
    }
    // Hidden or locked layers hold nothing for it, nor a name with no object.
    const closed = applyAll(
      changed,
      changed.layers.map((each, index) => ({
        type: "update-layer",
        id: each.id,
        patch: index % 2 === 0 ? { visible: false } : { locked: true },
      })) as Operation[],
    ).document;
    assert.deepEqual(materialDesign(closed, []), []);
    const ghost: Document = {
      ...document,
      layers: document.layers.map((each) =>
        each.id === layer
          ? { ...each, objects: [...each.objects, "ghost"] }
          : each,
      ),
    };
    assert.ok(!materialDesign(ghost, []).includes("ghost"));
  });
});
