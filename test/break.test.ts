import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { contextMenu } from "../src/renderer/menu.ts";
import {
  breakApartEdit,
  breakable,
  pieces,
} from "../src/shared/document/break.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { apply, applyAll } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import { textOf } from "../src/shared/i18n.ts";

/** An O with its hole, a dot inside the hole, and a bar beside it. */
const PARTS =
  "M0 0 L10 0 L10 10 L0 10 Z M2 2 L8 2 L8 8 L2 8 Z M4 4 L6 4 L6 6 L4 6 Z M20 0 L22 0 L22 10 L20 10 Z";

function withPath(d: string): Document {
  const path: DrawObject = {
    id: "p",
    kind: "path",
    name: "Logo",
    transform: [1, 0, 0, 1, 5, 5],
    style: DEFAULT_STYLE,
    process: "cut",
    d,
  };
  return apply(createDocument(), {
    type: "add-object",
    layer: "layer-1",
    index: 0,
    object: path,
  }).document;
}

describe("break apart", () => {
  it("makes a shape of each part, a hole staying with the part around it", () => {
    assert.deepEqual(pieces(PARTS), [
      "M 0 0 L 10 0 L 10 10 L 0 10 Z M 2 2 L 8 2 L 8 8 L 2 8 Z",
      "M 4 4 L 6 4 L 6 6 L 4 6 Z",
      "M 20 0 L 22 0 L 22 10 L 20 10 Z",
    ]);
    assert.equal(pieces("M0 0 L1 1"), null);
    assert.equal(pieces("nonsense"), null);
  });

  it("puts the pieces in the place of the path, as one step, and selects them", () => {
    const document = withPath(PARTS);
    const made = breakApartEdit(document, ["p", "gone"]);
    assert.equal(made?.edit.label, "Break apart 1 object(s)");
    const after = applyAll(document, made?.edit.operations ?? []).document;
    assert.equal(after.objects.p, undefined);
    assert.deepEqual(after.layers[0]?.objects, made?.ids);
    const first = after.objects[made?.ids[0] as string] as DrawObject;
    assert.equal(first.name, "Logo 1");
    assert.deepEqual(first.transform, [1, 0, 0, 1, 5, 5]);
    assert.equal(first.process, "cut");
    assert.equal(breakApartEdit(withPath("M0 0 L1 1"), ["p"]), null);
  });

  it("breaks a text into its letters, keeps a group, and leaves the rest", () => {
    const welcome = welcomeDocument();
    assert.equal(breakable(welcome, ["title"]), true);
    assert.equal(breakable(welcome, ["frame"]), false);
    const grouped = applyAll(welcome, [
      { type: "add-group", group: { id: "g", name: "G" } },
      { type: "update-object", id: "title", patch: { group: "g" } },
    ]).document;
    const made = breakApartEdit(grouped, ["title", "frame"]);
    assert.ok(made && made.ids.length > 3);
    const after = applyAll(grouped, made.edit.operations).document;
    assert.ok(made.ids.every((id) => after.objects[id]?.group === "g"));
    assert.ok(after.objects.frame);
  });

  it("is in the context menu where the selection has such a path", () => {
    const labels = (breakableToo: boolean) =>
      contextMenu(
        {
          selected: 1,
          canPaste: false,
          gridShown: true,
          snapping: true,
          breakable: breakableToo,
        },
        "de",
      ).map((item) => ("label" in item ? item.label : "—"));
    assert.ok(labels(true).includes(textOf("de")("menu.breakApart")));
    assert.equal(labels(false).includes("Aufbrechen"), false);
  });
});
