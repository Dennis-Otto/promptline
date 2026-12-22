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
import { cpuClock } from "./cpu-time.ts";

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

/** The pieces of path data. */
const piecesOf = (d: string, holes?: boolean) =>
  pieces(withPath(d).objects.p as DrawObject, holes);

describe("break apart", () => {
  it("makes a shape of each part, a hole staying with the part around it", () => {
    assert.deepEqual(piecesOf(PARTS), [
      "M 0 0 L 10 0 L 10 10 L 0 10 Z M 2 2 L 8 2 L 8 8 L 2 8 Z",
      "M 4 4 L 6 4 L 6 6 L 4 6 Z",
      "M 20 0 L 22 0 L 22 10 L 20 10 Z",
    ]);
    assert.equal(piecesOf("M0 0 L1 1"), null);
    assert.equal(piecesOf("M0 0 X"), null);
    assert.equal(piecesOf(PARTS, true)?.length, 4);
    // A ring is one shape: nothing to break, but for its hole where that is asked.
    const ring = "M0 0 H20 V20 H0 Z M5 5 H15 V15 H5 Z";
    assert.equal(piecesOf(ring), null);
    assert.equal(breakable(withPath(ring), ["p", "gone"]), false);
    assert.equal(piecesOf(ring, true)?.length, 2);
  });

  it("gives each shape all of its own holes, as the two of a B beside an O", () => {
    // The holes come after both outlines and in turns, so that each finds its own.
    const outlines = [
      "M 0 0 L 10 0 L 10 20 L 0 20 Z",
      "M 20 0 L 30 0 L 30 20 L 20 20 Z",
    ];
    const holes = [
      "M 2 2 L 8 2 L 8 8 L 2 8 Z",
      "M 22 2 L 28 2 L 28 18 L 22 18 Z",
      "M 2 12 L 8 12 L 8 18 L 2 18 Z",
    ];
    assert.deepEqual(piecesOf([...outlines, ...holes].join(" ")), [
      `${outlines[0]} ${holes[0]} ${holes[2]}`,
      `${outlines[1]} ${holes[1]}`,
    ]);
  });

  it("keeps apart what lies in the box of another part, but not in it", () => {
    // A square in the notch of an L, and a star beside a crescent, which its horns pass.
    const notch =
      "M0 0 L20 0 L20 40 L60 40 L60 60 L0 60 Z M35 10 L45 10 L45 20 L35 20 Z";
    const crescent =
      "M40 0 C -13 0 -13 80 40 80 C 10 70 10 10 40 0 Z M28 36 L36 36 L36 44 L28 44 Z";
    for (const d of [notch, crescent]) {
      const document = withPath(d);
      assert.equal(breakable(document, ["p"]), true);
      assert.equal(breakApartEdit(document, ["p"])?.ids.length, 2);
    }
  });

  it("leaves the pieces of a helper helpers, with their tabs and their group", () => {
    const document = applyAll(withPath(PARTS), [
      { type: "add-group", group: { id: "g", name: "G" } },
      {
        type: "update-object",
        id: "p",
        patch: {
          group: "g",
          helper: true,
          reserved: true,
          tabs: { count: 3, width: 1 },
          formulas: { width: "22" },
        },
      },
    ]).document;
    const made = breakApartEdit(document, ["p"]);
    assert.ok(made);
    const after = applyAll(document, made.edit.operations).document;
    for (const id of made.ids) {
      const { group, helper, reserved, tabs, formulas, locked } = after.objects[
        id
      ] as DrawObject;
      assert.deepEqual(
        { group, helper, reserved, tabs, formulas, locked },
        {
          group: "g",
          helper: true,
          reserved: true,
          tabs: { count: 3, width: 1 },
          formulas: undefined,
          locked: undefined,
        },
      );
    }
  });

  it("puts the pieces of several paths of a layer each in their place", () => {
    const two = "M0 0 H1 V1 H0 Z M5 0 H6 V1 H5 Z";
    const path = (id: string, d: string) => ({
      ...(withPath(d).objects.p as DrawObject),
      id,
      name: id,
    });
    const document = applyAll(createDocument(), [
      ...["path-1", "a", "path-2", "b"].map((id, index) => ({
        type: "add-object" as const,
        layer: "layer-1",
        index,
        object: path(id, id === "a" || id === "b" ? "M0 0 L1 1" : two),
      })),
    ]).document;
    const made = breakApartEdit(document, ["path-1", "path-2", "a"]);
    assert.ok(made);
    const after = applyAll(document, made.edit.operations).document;
    assert.deepEqual(
      after.layers[0]?.objects.map((id) => after.objects[id]?.name),
      ["path-1 1", "path-1 2", "a", "path-2 1", "path-2 2", "b"],
    );
  });

  it("asks for thousands of parts at once, and breaks them in a moment", () => {
    const d = Array.from({ length: 5000 }, (_, at) => {
      const [x, y] = [(at % 100) * 4, Math.floor(at / 100) * 4];
      return `M${x} ${y} h3 v3 h-3 Z`;
    }).join(" ");
    const document = withPath(d);
    const spent = cpuClock();
    const made = breakApartEdit(document, ["p"]);
    assert.ok(made);
    applyAll(document, made.edit.operations);
    assert.equal(made.ids.length, 5000);
    // Each right click after it takes the parts that are read already.
    for (let click = 0; click < 100; click += 1) {
      assert.equal(breakable(document, ["p"]), true);
    }
    // Some 200 ms here; it took 10 s for the pieces, and a second for each click.
    assert.ok(spent() < 4000, "It took too long.");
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
