import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { inspect, inspectorHtml } from "../src/renderer/inspector.ts";
import {
  lengthsOf,
  outlineLength,
  processLengths,
  seedLength,
} from "../src/shared/document/length.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { apply, applyAll } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

const rect: DrawObject = {
  id: "r",
  kind: "rect",
  name: "Box",
  transform: [1, 0, 0, 1, 5, 5],
  style: DEFAULT_STYLE,
  process: null,
  width: 10,
  height: 20,
  cornerRadius: 0,
};
const near = (actual: number | null, expected: number, within = 0.01) =>
  assert.ok(
    actual !== null && Math.abs(actual - expected) <= within,
    `${actual} is not ${expected}`,
  );

describe("the length of the paths", () => {
  it("measures each outline on the artboard, its transform applied", () => {
    near(outlineLength(rect), 60);
    // Kept for the object, as long as it stays the same.
    near(outlineLength(rect), 60);
    near(outlineLength({ ...rect, transform: [2, 0, 0, 2, 0, 0] }), 120);
    near(
      outlineLength({
        ...rect,
        kind: "ellipse",
        radiusX: 10,
        radiusY: 10,
      } as DrawObject),
      2 * Math.PI * 10,
      0.1,
    );
    const open = { ...rect, kind: "path", d: "M0 0 L3 4" } as DrawObject;
    near(outlineLength(open), 5);
    near(outlineLength({ ...open, d: "M0 0 L3 0 L3 4 Z" } as DrawObject), 12);
    // Moved, path data keeps its length; turned or scaled, it is measured anew.
    const moved = (transform: DrawObject["transform"], d = "M0 0 L3 4") =>
      outlineLength({ ...open, d, transform } as DrawObject);
    near(moved([1, 0, 0, 1, 90, 40]), 5);
    near(moved([3, 0, 0, 3, 90, 40]), 15);
    near(moved([3, 0, 0, 3, -7, 2]), 15);
    assert.equal(moved([1, 0, 0, 1, 0, 0], "no path"), null);
    assert.equal(moved([1, 0, 0, 1, 8, 9], "no path"), null);
    near(
      outlineLength({
        ...open,
        d: "M0 0 L10 0 L10 20 L0 20 Z",
        tabs: { count: 2, width: 1 },
      } as DrawObject),
      58,
    );
    // Holding tabs leave their gaps out.
    near(outlineLength({ ...rect, tabs: { count: 2, width: 1 } }), 58);
    const picture = {
      ...rect,
      kind: "image",
      src: "data:image/png;base64,AA==",
    } as DrawObject;
    assert.equal(outlineLength(picture), null);
  });

  it("are taken as the thread that opened the drawing measured them", () => {
    const document = applyAll(createDocument(), [
      { type: "add-object", object: rect, layer: "layer-1", index: 0 },
      {
        type: "add-object",
        object: {
          id: "photo",
          kind: "image",
          name: "Photo",
          transform: [1, 0, 0, 1, 0, 0],
          style: DEFAULT_STYLE,
          process: null,
          width: 10,
          height: 10,
          src: "data:image/png;base64,AA==",
        } as unknown as DrawObject,
        layer: "layer-1",
        index: 1,
      },
    ]).document;
    const lengths = lengthsOf(document);
    // A picture has no outline.
    assert.deepEqual([...lengths], [60, Number.NaN]);
    const [first, second] = Object.values(
      structuredClone(document).objects,
    ) as [DrawObject, DrawObject];
    // Told apart from one measured here.
    seedLength(first, 1234);
    seedLength(second, Number.NaN);
    assert.deepEqual(
      [outlineLength(first), outlineLength(second)],
      [1234, null],
    );
    // One that is known already stays.
    seedLength(first, 5);
    assert.equal(outlineLength(first), 1234);
    // That of a path is known for its data too, as of the same path moved, but not turned.
    const path = {
      ...first,
      id: "path",
      kind: "path",
      d: "M0 0 L4321 0",
    } as unknown as DrawObject;
    seedLength(path, 4320);
    const at = (transform: DrawObject["transform"]) =>
      outlineLength({ ...path, transform });
    assert.equal(at([1, 0, 0, 1, 70, 80]), 4320);
    near(at([0, 1, -1, 0, 0, 0]), 4321);
  });

  it("adds them up by process, of the selection or of the visible layers", () => {
    // The welcome: the frame is cut; the star, the circle and the text are engraved.
    const welcome = welcomeDocument();
    const all = processLengths(welcome);
    assert.deepEqual(
      all.map((each) => each.process),
      ["cut", "engrave-vector"],
    );
    // Its corners are round, of 8 mm.
    near(all[0]?.length ?? null, 2 * (260 + 160) - (8 - 2 * Math.PI) * 8, 0.1);
    assert.deepEqual(
      processLengths(welcome, ["frame"]).map((each) => each.process),
      ["cut"],
    );
    // A hidden layer, a raster engraving and no process add nothing.
    const hidden = applyAll(welcome, [
      { type: "update-layer", id: "engrave", patch: { visible: false } },
    ]).document;
    assert.equal(processLengths(hidden).length, 1);
    const none: Document = apply(createDocument(), {
      type: "add-object",
      layer: "layer-1",
      index: 0,
      object: { ...rect, process: "engrave-raster" },
    }).document;
    assert.deepEqual(processLengths(none), []);
  });

  it("show in the inspector, of the selection or of the document", () => {
    const welcome = welcomeDocument();
    const bounds = () => [0, 0, 10, 10] as const;
    const html = inspectorHtml(inspect(welcome, ["frame"], bounds, "de"), "de");
    assert.match(
      html,
      /<div class="lengths"><span class="title">Länge der Wege<\/span><dl><dt>Schneiden<\/dt><dd>826,3 mm<\/dd><\/dl><\/div>/,
    );
    assert.match(
      inspectorHtml(inspect(welcome, [], bounds)),
      /<dt>Cut<\/dt><dd>826.3 mm<\/dd><dt>Engrave<\/dt>/,
    );
    assert.equal(inspect(createDocument(), [], bounds).lengths, undefined);
  });
});
