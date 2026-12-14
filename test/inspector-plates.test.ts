import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  type Inspection,
  inspect,
  plateActionEdit,
} from "../src/renderer/inspector.ts";
import type { Document, DrawObject } from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { platesOf } from "../src/shared/document/plates.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

const bounds = () => null;

/** A drawing on a machine with a part to cut on its first plate, and as many plates as asked. */
function drawing(
  plates: number,
  machine: { width: number; height: number; machine?: string } = {
    width: 615,
    height: 320,
    machine: "x1",
  },
): Document {
  const welcome = welcomeDocument();
  const cut = welcome.layers[0]?.id as string;
  return applyAll(welcome, [
    { type: "set-artboard", artboard: machine },
    ...Object.keys(welcome.objects).map(
      (id) => ({ type: "remove-object", id }) as Operation,
    ),
    { type: "update-layer", id: cut, patch: { process: "cut" } },
    {
      type: "add-object",
      layer: cut,
      index: 0,
      object: {
        id: "part",
        kind: "rect",
        name: "Part",
        transform: [1, 0, 0, 1, 50, 50],
        style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
        process: null,
        width: 40,
        height: 40,
        cornerRadius: 0,
      } as DrawObject,
    },
    ...(plates > 1 ? [{ type: "set-plates", plates } as Operation] : []),
  ]).document;
}

/** What the inspector shows with nothing selected and a plate shown. */
function shown(document: Document, plate: number, locale: "en" | "de" = "en") {
  return inspect(
    document,
    [],
    bounds,
    locale,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    [],
    undefined,
    plate,
  ) as Inspection;
}

const acts = (inspection: Inspection) =>
  (inspection.actions ?? []).map((action) => action.act);

describe("the inspector of a plate", () => {
  it("shows the artboard on the first plate, with a button for both sides where there are plates", () => {
    const one = shown(drawing(1), 0);
    assert.ok(acts(one).includes("machine:x1"));
    assert.ok(!acts(one).includes("plate-back"));
    const two = shown(drawing(2), 0);
    assert.ok(acts(two).includes("plate-back"));
  });

  it("shows a plate after the first with its machine and the machines it can be made on", () => {
    const made = drawing(2);
    const plate = shown(made, 1, "de");
    assert.equal(plate.title, "Platte 2");
    assert.match(plate.detail, /615 × 320 mm/);
    assert.deepEqual(acts(plate), [
      "plate-machine:x1",
      "plate-machine:c1",
      "plate-machine:o1",
      "plate-machine:o1-small",
      "plate-back",
    ]);
    assert.equal(
      plate.actions?.find((action) => action.act === "plate-machine:x1")
        ?.pressed,
      true,
    );
    assert.deepEqual(plate.fields, []);
    // Made on the O1, it offers the machine of plate 1 again, and no back.
    const o1 = applyAll(
      made,
      (
        plateActionEdit(made, 1, "plate-machine:o1") as {
          operations: readonly Operation[];
        }
      ).operations,
    ).document;
    const printed = shown(o1, 1);
    assert.match(printed.detail, /330 × 420 mm · xTool O1/);
    assert.ok(acts(printed).includes("plate-machine:"));
    assert.ok(!acts(printed).includes("plate-back"));
    // On paper, a plate of its own size.
    const paper = shown(drawing(2, { width: 100, height: 80 }), 1);
    assert.match(paper.detail, /100 × 80 mm/);
    // A plate that the drawing doesn't take shows the artboard.
    assert.ok(acts(shown(made, 5)).includes("machine:x1"));
  });

  it("engraves a plate on both sides from its button and changes its sides from the others", () => {
    const made = drawing(1);
    const two = applyAll(made, [{ type: "set-plates", plates: 1 }]).document;
    const front = applyAll(
      two,
      (
        plateActionEdit(drawing(2), 0, "plate-back") as {
          operations: readonly Operation[];
        }
      ).operations,
    ).document;
    assert.equal(platesOf(front), 3);
    const first = shown(front, 0);
    assert.deepEqual(acts(first).slice(-5), [
      "plate-flip:sideways",
      "plate-flip:upside-down",
      "plate-align:jig",
      "plate-align:frame",
      "plate-one-side",
    ]);
    // The back shows whose back it is, without machines, and the same buttons.
    const back = shown(front, 1);
    assert.match(back.detail, /the back of plate 1/);
    assert.equal(acts(back)[0], "plate-flip:sideways");
    const flipped = applyAll(
      front,
      (
        plateActionEdit(front, 1, "plate-flip:upside-down") as {
          operations: readonly Operation[];
        }
      ).operations,
    ).document;
    assert.equal(flipped.plateBacks?.[0]?.flip, "upside-down");
    const framed = applyAll(
      flipped,
      (
        plateActionEdit(flipped, 0, "plate-align:frame") as {
          operations: readonly Operation[];
        }
      ).operations,
    ).document;
    assert.equal(framed.plateBacks?.[0]?.align, "frame");
    const one = applyAll(
      framed,
      (
        plateActionEdit(framed, 1, "plate-one-side") as {
          operations: readonly Operation[];
        }
      ).operations,
    ).document;
    assert.equal(platesOf(one), 2);
    // What it can't do, or doesn't know, changes nothing.
    assert.equal(plateActionEdit(one, 0, "plate-one-side"), null);
    assert.equal(plateActionEdit(one, 0, "plate-machine:o1"), null);
    assert.equal(plateActionEdit(one, 0, "plate-nothing"), null);
  });

  it("offers no jig on the C1, and no sides on the O1", () => {
    const c1 = drawing(2, { width: 304.8, height: 304.8, machine: "c1" });
    // Its button of both sides finds the blank by a frame.
    const sided = applyAll(
      c1,
      (
        plateActionEdit(c1, 0, "plate-back") as {
          operations: readonly Operation[];
        }
      ).operations,
    ).document;
    assert.equal(sided.plateBacks?.[0]?.align, "frame");
    assert.equal(plateActionEdit(c1, 0, "plate-align:jig"), null);
    const front = applyAll(c1, [
      {
        type: "set-plates",
        plates: 3,
        backs: [{ plate: 1, flip: "sideways", align: "frame" }],
      },
    ]).document;
    assert.deepEqual(
      acts(shown(front, 0)).filter((act) => act.startsWith("plate-align")),
      ["plate-align:frame"],
    );
    const o1 = drawing(2, { width: 330, height: 420, machine: "o1" });
    assert.ok(!acts(shown(o1, 0)).includes("plate-back"));
  });
});
