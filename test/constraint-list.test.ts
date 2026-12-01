import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  constraintLabel,
  inspect,
  inspectorHtml,
} from "../src/renderer/inspector.ts";
import type { SideConstraint } from "../src/shared/document/constraints.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
} from "../src/shared/document/model.ts";
import { apply } from "../src/shared/document/operations.ts";

const KEPT: SideConstraint[] = [
  { kind: "horizontal", from: 0 },
  { kind: "vertical", from: 1 },
  { kind: "length", from: 0, length: 40.256 },
  { kind: "parallel", from: 2, other: 0 },
  { kind: "perpendicular", from: 1, other: 0 },
  { kind: "equal", from: 3, other: 1 },
  { kind: "angle", from: 1, other: 0, angle: -60 },
  { kind: "pin", from: 2, at: [35, 30] },
];

function withPath(constraints?: SideConstraint[]): Document {
  return apply(createDocument(), {
    type: "add-object",
    layer: "layer-1",
    index: 0,
    object: {
      id: "p",
      kind: "path",
      name: "Plate",
      transform: [1, 0, 0, 1, 0, 0],
      style: DEFAULT_STYLE,
      process: "cut",
      d: "M0 0 L40 0 L40 30 L0 30 Z",
      ...(constraints ? { constraints } : {}),
    } as never,
  }).document;
}

const bounds = () => null;

describe("the list of the constraints of a path", () => {
  it("says each constraint with its sides and points counted from 1", () => {
    assert.deepEqual(
      KEPT.map((each) => constraintLabel(each, "de")),
      [
        "Seite 1: waagerecht",
        "Seite 2: senkrecht",
        "Seite 1: 40,26 mm lang",
        "Seite 3: parallel zu Seite 1",
        "Seite 2: rechtwinklig zu Seite 1",
        "Seite 4: so lang wie Seite 2",
        "Seite 2: 60° zu Seite 1",
        "Punkt 3: festgehalten",
      ],
    );
    assert.equal(
      constraintLabel({ kind: "length", from: 4, length: 12 }),
      "Side 5: 12 mm long",
    );
  });

  it("shows below the fields of one path, each with the button that takes it off", () => {
    const document = withPath(KEPT);
    const inspection = inspect(document, ["p"], bounds, "de");
    assert.equal(inspection.constraints?.length, 8);
    assert.deepEqual(inspection.constraints?.[7], {
      from: 2,
      kind: "pin",
      label: "Punkt 3: festgehalten",
    });
    const html = inspectorHtml(inspection, "de");
    assert.match(
      html,
      /<div class="constraint-list"><span class="title">Bedingungen<\/span><ul class="constraint-rows"><li class="constraint-row"><span>Seite 1: waagerecht<\/span><button type="button" class="remove-constraint" data-act="unconstrain:0:horizontal" aria-label="Entfernen: Seite 1: waagerecht"/,
    );
    // A path without constraints, and more than one object, list none.
    assert.equal(inspect(withPath(), ["p"], bounds).constraints, undefined);
    assert.equal(
      inspectorHtml(inspect(withPath(), ["p"], bounds)).includes(
        "constraint-list",
      ),
      false,
    );
    assert.equal(inspect(document, [], bounds).constraints, undefined);
  });
});
