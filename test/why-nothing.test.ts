import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { whyNothing } from "../src/shared/document/why-nothing.ts";

const base = {
  transform: [1, 0, 0, 1, 0, 0],
  style: { fill: "#000000", stroke: null, strokeWidth: 0 },
  process: null,
} as const;

/** A drawing of samples, from the bottom up. */
function drawing(objects: Partial<DrawObject>[]): Document {
  return applyAll(
    createDocument(),
    objects.map((object, index) => ({
      type: "add-object" as const,
      layer: "layer-1",
      index,
      object: { ...base, name: object.id, ...object } as DrawObject,
    })),
  ).document;
}

const square = (id: string, x: number, y: number, size = 10) =>
  ({
    id,
    kind: "path",
    d: `M${x} ${y}H${x + size}V${y + size}H${x}Z`,
  }) as Partial<DrawObject>;

const picture = {
  id: "Photo",
  kind: "image",
  width: 10,
  height: 10,
  src: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAAAJRU5ErkJggg==",
} as Partial<DrawObject>;
const bareText = {
  id: "Word",
  kind: "text",
  text: "Muster",
  fontFamily: "Inter",
  fontSize: 5,
} as Partial<DrawObject>;

describe("why nothing would change", () => {
  it("names shapes without an outline, which take no part", () => {
    const document = drawing([square("A", 0, 0), picture, bareText]);
    assert.equal(
      whyNothing(document, {
        kind: "combine",
        ids: ["A", "Photo", "Word"],
        op: "union",
      }),
      'Nothing would change: "Photo" is a picture; "Word" is a text not drawn yet: only rectangles, ellipses, paths and texts with their outline combine, so one shape is left to combine. Trace or vectorize a picture first.',
    );
    assert.match(
      whyNothing(document, {
        kind: "combine",
        ids: ["Photo", "Word"],
        op: "union",
      }),
      /no shapes are left/,
    );
  });

  it("names open lines, which have no area to combine", () => {
    const document = drawing([
      square("A", 0, 0),
      { id: "Line", kind: "path", d: "M0 0L10 10" },
      { id: "Line 2", kind: "path", d: "M0 5L10 5" },
    ]);
    assert.equal(
      whyNothing(document, {
        kind: "combine",
        ids: ["A", "Line"],
        op: "union",
      }),
      'Nothing would change: "Line" is an open line without an area, which combine with nothing: close it with join_paths, or give the stroke an area with outline_stroke first.',
    );
    assert.match(
      whyNothing(document, {
        kind: "combine",
        ids: ["A", "Line", "Line 2"],
        op: "union",
      }),
      /"Line" and "Line 2" are open lines without an area.*close them/,
    );
  });

  it("says that shapes apart don't overlap, and what else leaves nothing", () => {
    const document = drawing([
      square("A", 0, 0),
      square("B", 50, 0),
      square("C", 5, 5),
      { id: "D", kind: "rect", width: 10, height: 10, cornerRadius: 0 },
      {
        id: "E",
        kind: "ellipse",
        radiusX: 2,
        radiusY: 2,
        transform: [1, 0, 0, 1, 8, 8],
      },
    ]);
    for (const [ids, pattern] of [
      [["A", "B"], /"A" and "B" don't overlap.*use union/],
      [["B", "A"], /"A" and "B" don't overlap/],
      [["A", "C", "D", "E"], /"A", "C", "D" and 1 more have no area/],
    ] as const) {
      assert.match(
        whyNothing(document, { kind: "combine", ids, op: "intersect" }),
        pattern,
      );
    }
    // Apart up and down, too.
    const stacked = drawing([square("A", 0, 0), square("B", 0, 50)]);
    for (const ids of [
      ["A", "B"],
      ["B", "A"],
    ]) {
      assert.match(
        whyNothing(stacked, { kind: "combine", ids, op: "intersect" }),
        /don't overlap/,
      );
    }
    assert.match(
      whyNothing(document, {
        kind: "combine",
        ids: ["C", "A"],
        op: "subtract",
      }),
      /cover all of "A", the bottom one/,
    );
    assert.match(
      whyNothing(document, { kind: "combine", ids: ["A", "C"], op: "exclude" }),
      /"A" and "C" cover each other exactly/,
    );
  });

  it("says that a contour inside leaves nothing of thin shapes, and names their size", () => {
    const document = drawing([
      square("Thin", 0, 0, 3),
      square("Wide", 20, 0, 30),
      { id: "Line", kind: "path", d: "M0 40L30 40" },
      picture,
      bareText,
    ]);
    assert.equal(
      whyNothing(document, { kind: "contour", ids: ["Thin"], distance: -2 }),
      'Nothing would change: a contour 2 mm inside leaves nothing of "Thin": no part of it is wider than 4 mm ("Thin" is 3 × 3 mm). Take a smaller distance, or a positive one for a contour outside.',
    );
    assert.match(
      whyNothing(document, {
        kind: "contour",
        ids: ["Wide", "Line"],
        distance: -2,
      }),
      /of "Wide" and "Line": no part of them is wider than 4 mm \("Line" is 30 × 0 mm\), and an open line has no inside at all/,
    );
    assert.match(
      whyNothing(document, { kind: "contour", ids: ["Thin"], distance: 0 }),
      /0 mm away lies on the shape itself/,
    );
    assert.match(
      whyNothing(document, { kind: "contour", ids: ["Photo"], distance: 2 }),
      /"Photo" shows nothing dark to follow/,
    );
    assert.match(
      whyNothing(document, { kind: "contour", ids: ["Word"], distance: 2 }),
      /"Word" is a text not drawn yet: it has no outline/,
    );
  });

  it("names every picture that shows nothing, and leaves a box out of a path that doesn't read", () => {
    const document = drawing([
      picture,
      { ...picture, id: "Photo 2" },
      { id: "Odd", kind: "path", d: "M" },
    ]);
    assert.match(
      whyNothing(document, {
        kind: "contour",
        ids: ["Photo", "Photo 2"],
        distance: 2,
      }),
      /"Photo" and "Photo 2" show nothing dark/,
    );
    assert.match(
      whyNothing(document, { kind: "contour", ids: ["Odd"], distance: -1 }),
      /of "Odd": no part of it is wider than 2 mm, and an open line/,
    );
  });
});

describe("the tools that combine and contour", () => {
  it("say why nothing would change, from the document", async () => {
    const space: Workspace = {
      history: new History(drawing([square("A", 0, 0), square("B", 50, 0)])),
      client: "Test agent",
      changed: () => {},
      geometry: async () => null,
    };
    const run = (name: string, args: Record<string, unknown>) =>
      (TOOLS.find((each) => each.name === name) as (typeof TOOLS)[number]).run(
        space,
        args as never,
      );
    await assert.rejects(
      async () => run("combine_shapes", { ids: ["A", "B"], op: "intersect" }),
      /Nothing would change: "A" and "B" don't overlap/,
    );
    await assert.rejects(
      async () => run("outline_stroke", { ids: ["A"] }),
      /Nothing would change: nothing is left of the shapes, or none has an outline/,
    );
  });
});
