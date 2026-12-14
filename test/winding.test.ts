import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import { kitGeometry, windingData } from "../src/renderer/canvas/geometry.ts";
import type { Kit, Path } from "../src/renderer/canvas/kit.ts";
import { booleanEdit } from "../src/renderer/tools/boolean.ts";
import {
  createDocument,
  type DrawObject,
  IDENTITY,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";

const require = createRequire(import.meta.url);
const init = require("canvaskit-wasm") as (options: {
  locateFile(file: string): string;
}) => Promise<
  Kit & {
    Path: {
      MakeFromSVGString(d: string): (Path & Filled) | null;
    };
  }
>;
/** What CanvasKit has beyond what the window uses: whether a point is filled. */
interface Filled {
  contains(x: number, y: number): boolean;
}
const kit = await init({
  locateFile: (file) => require.resolve(`canvaskit-wasm/bin/${file}`),
});
const geometry = kitGeometry(kit);

/** Whether the point is filled as the canvas fills path data: by the winding number. */
function filled(d: string, x: number, y: number): boolean {
  const path = kit.Path.MakeFromSVGString(d) as Path & Filled;
  const inside = path.contains(x, y);
  path.delete();
  return inside;
}

const square = (
  id: string,
  x: number,
  y: number,
  size: number,
): DrawObject => ({
  id,
  kind: "rect",
  name: id,
  transform: [1, 0, 0, 1, x, y],
  style: { fill: "#000000", stroke: null, strokeWidth: 0 },
  process: null,
  width: size,
  height: size,
  cornerRadius: 0,
});

describe("the geometry of CanvasKit", () => {
  it("keeps the hole that subtract makes a hole when the canvas fills it", () => {
    const ring = geometry.combine(
      "M0 0H20V20H0Z",
      "M5 5H15V15H5Z",
      "subtract",
    ) as string;
    assert.equal(filled(ring, 2, 2), true);
    assert.equal(filled(ring, 10, 10), false);
  });

  it("keeps the opening of a ring that is united with another shape", () => {
    const ring = geometry.combine(
      "M0 0H20V20H0Z",
      "M5 5H15V15H5Z",
      "subtract",
    ) as string;
    // A shape apart, and one over the corner of the ring: the opening stays open.
    for (const other of ["M30 0H40V10H30Z", "M15 -5H25V5H15Z"]) {
      const united = geometry.combine(ring, other, "union") as string;
      assert.equal(filled(united, 10, 10), false);
      assert.equal(filled(united, 2, 2), true);
    }
    // An island in the opening stays filled, and the opening around it open.
    const island = geometry.combine(ring, "M8 8H12V12H8Z", "union") as string;
    assert.equal(filled(island, 10, 10), true);
    assert.equal(filled(island, 6, 6), false);
  });

  it("unites a ring of the document with a square into one path that keeps the opening", async () => {
    const document = applyAll(createDocument(), [
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: {
          id: "ring",
          kind: "path",
          name: "Ring",
          transform: IDENTITY,
          style: { fill: "#000000", stroke: null, strokeWidth: 0 },
          process: null,
          // The opening runs the other way round, as a drawing by hand has it.
          d: "M0 0H20V20H0Z M5 5V15H15V5Z",
        },
      },
      {
        type: "add-object",
        layer: "layer-1",
        index: 1,
        object: square("tab", 15, -5, 10),
      },
    ]).document;
    const edit = await booleanEdit(
      document,
      ["ring", "tab"],
      "union",
      geometry,
    );
    const added = edit?.operations.at(-1) as { object: { d: string } };
    assert.equal(filled(added.object.d, 10, 10), false);
    assert.equal(filled(added.object.d, 20, 0), true);
  });

  it("outlines rectangles, round ones, ellipses, paths and texts where they lie, and nothing else", () => {
    const rect = geometry.outline(square("a", 10, 20, 5)) as string;
    assert.equal(filled(rect, 12, 22), true);
    assert.equal(filled(rect, 2, 2), false);
    const round = geometry.outline({
      ...square("b", 0, 0, 10),
      cornerRadius: 3,
    } as DrawObject) as string;
    assert.equal(filled(round, 5, 5), true);
    assert.equal(filled(round, 0.2, 0.2), false);
    const ellipse = geometry.outline({
      id: "e",
      kind: "ellipse",
      name: "E",
      transform: [1, 0, 0, 1, 50, 50],
      style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
      process: null,
      radiusX: 10,
      radiusY: 5,
    }) as string;
    assert.equal(filled(ellipse, 58, 50), true);
    assert.equal(filled(ellipse, 50, 57), false);
    const path: DrawObject = {
      id: "p",
      kind: "path",
      name: "P",
      transform: [2, 0, 0, 2, 0, 0],
      style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
      process: null,
      d: "M0 0H10V10H0Z",
    };
    assert.equal(filled(geometry.outline(path) as string, 15, 15), true);
    assert.equal(geometry.outline({ ...path, d: "nonsense" }), null);
    assert.equal(geometry.outline({ ...path, d: "" }), null);
    const text = {
      id: "t",
      kind: "text",
      name: "T",
      transform: IDENTITY,
      style: { fill: "#000000", stroke: null, strokeWidth: 0 },
      process: null,
      text: "A",
      fontFamily: "Inter",
      fontSize: 10,
    } as DrawObject;
    assert.equal(geometry.outline(text), null);
    assert.ok(geometry.outline({ ...text, d: "M0 0H4V8H0Z" } as DrawObject));
    assert.equal(
      geometry.outline({
        id: "i",
        kind: "image",
        name: "I",
        transform: IDENTITY,
        style: { fill: null, stroke: null, strokeWidth: 0 },
        process: null,
        width: 10,
        height: 10,
        src: "data:image/png;base64,",
      }),
      null,
    );
  });

  it("grows and shrinks outlines, and leaves nothing of what is too thin or not a path", () => {
    const grown = geometry.offset("M0 0H10V10H0Z", 2) as string;
    assert.equal(filled(grown, -1, 5), true);
    const shrunk = geometry.offset("M0 0H10V10H0Z", -2) as string;
    assert.equal(filled(shrunk, 1, 5), false);
    assert.equal(filled(shrunk, 5, 5), true);
    assert.equal(geometry.offset("M0 0H10V10H0Z", -6), null);
    assert.equal(geometry.offset("nonsense", 2), null);
    assert.equal(geometry.combine("nonsense", "M0 0H1V1Z", "union"), null);
  });

  it("gives the area of a stroke, with sharp or round ends", () => {
    const flat = geometry.stroke("M0 0L10 0", 2) as string;
    assert.equal(filled(flat, -0.5, 0), false);
    const round = geometry.stroke("M0 0L10 0", 2, true) as string;
    assert.equal(filled(round, -0.5, 0), true);
    assert.equal(geometry.stroke("nonsense", 2), null);
  });

  it("keeps a path as it is where its holes can't be turned, and gives nothing of none", () => {
    const deleted: string[] = [];
    const path = (data: string, empty: boolean, turned: Path | null): Path =>
      ({
        isEmpty: () => empty,
        makeAsWinding: () => turned,
        toSVGString: () => data,
        delete: () => deleted.push(data),
      }) as unknown as Path;
    assert.equal(windingData(path("M0 0H1V1Z", false, null)), "M0 0H1V1Z");
    assert.equal(
      windingData(path("M0 0", false, path("M1 1", false, null))),
      "M1 1",
    );
    assert.equal(windingData(path("", true, null)), null);
    assert.equal(windingData(null), null);
    assert.deepEqual(deleted, ["M0 0H1V1Z", "M1 1", "M0 0", ""]);
  });

  it("leaves nothing of an outline whose stroke CanvasKit can't make", () => {
    const unstroked = {
      ...kit,
      Path: {
        ...kit.Path,
        MakeFromSVGString: () =>
          ({ makeStroked: () => null, delete: () => {} }) as unknown as Path,
      },
    } as Kit;
    assert.equal(kitGeometry(unstroked).offset("M0 0H10V10Z", 2), null);
  });
});
