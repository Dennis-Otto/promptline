import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { boxOf } from "../src/shared/document/check.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { laidFormulas } from "../src/shared/document/nest.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { orderPlan } from "../src/shared/document/order.ts";
import { parameterEdit } from "../src/shared/document/parametric.ts";
import {
  laidOperations,
  onMaterialEdit,
  piecesSeriesEdit,
} from "../src/shared/document/pieces.ts";
import type { Point } from "../src/shared/document/region.ts";
import { seriesEdit } from "../src/shared/document/series.ts";

const NAMES = [{ Name: "Anna" }, { Name: "Ben" }];

/** A rectangle of the bed from a corner. */
const piece = (x: number, y: number): Point[] => [
  [x, y],
  [x + 80, y],
  [x + 80, y + 50],
  [x, y + 50],
];

/** A tag whose place and width are formulas, on a bed of two pieces. */
function tag(): Document {
  return applyAll(createDocument({ width: 400, height: 300 }), [
    {
      type: "set-parameter",
      name: "edge",
      parameter: { name: "edge", expression: "10" },
    },
    {
      type: "set-parameter",
      name: "wide",
      parameter: { name: "wide", expression: "40" },
    },
    {
      type: "add-object",
      layer: "layer-1",
      index: 0,
      object: {
        id: "tag",
        kind: "rect",
        name: "Tag",
        transform: [1, 0, 0, 1, 10, 10],
        style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
        process: "cut",
        width: 40,
        height: 20,
        cornerRadius: 0,
        formulas: { x: "edge", y: "edge", width: "wide" },
      } as DrawObject,
    },
    {
      type: "set-bed",
      bed: { shown: true, kept: false, zone: [piece(20, 20), piece(200, 150)] },
    },
  ]).document;
}

/** The left edges and the widths of the tags once a step is made and the width then set to 42 mm. */
function widened(operations: readonly Operation[]) {
  const history = new History(tag());
  const author = { kind: "user" } as const;
  history.commit({ label: "Lay", author, operations });
  const boxes = () =>
    Object.values(history.document.objects).map((object) => boxOf(object));
  const laid = boxes().map((box) => box?.x);
  const edit = parameterEdit(history.document, "wide", "42");
  assert.ok(edit && typeof edit !== "string");
  history.commit({ ...edit, author });
  assert.deepEqual(
    boxes().map((box) => box?.x),
    laid,
  );
  return boxes().map((box) => box?.width);
}

describe("objects laid at a place", () => {
  it("let go of the formulas of the place that they leave, and keep the others", () => {
    const plain = tag().objects.tag as DrawObject;
    assert.deepEqual(laidFormulas(plain), { formulas: { width: "wide" } });
    assert.deepEqual(laidFormulas({ ...plain, formulas: { width: "1" } }), {});
    const { formulas: _formulas, ...bare } = plain;
    assert.deepEqual(laidFormulas(bare as DrawObject), {});
  });

  it("stay where a series, an order and the pieces on the bed laid them as a parameter changes", () => {
    const outline = () => null;
    const series = seriesEdit(tag(), ["tag"], NAMES, outline);
    assert.deepEqual(widened(series.operations), [42, 42]);
    const rates = {
      hourlyRate: 60,
      setupCost: 5,
      materialPrice: 25,
      margin: 0,
    };
    const order = orderPlan(tag(), ["tag"], NAMES, outline, rates);
    assert.deepEqual(widened(order.operations), [42, 42]);
    const pieces = piecesSeriesEdit(tag(), ["tag"], NAMES, outline);
    assert.deepEqual(widened(pieces.operations), [42, 42]);
    assert.deepEqual(widened(onMaterialEdit(tag(), ["tag"]).operations), [42]);
    // The design itself, as it goes onto the first blank or into the first pocket.
    const design = tag().objects.tag as DrawObject;
    const laid = laidOperations([design], [1, 0, 0, 1, 90, 50]);
    assert.deepEqual(widened(laid), [42]);
  });
});
