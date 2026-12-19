import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  liftedRegion,
  MOST_REDRAWN,
  objectsWithin,
  picturesRegion,
  redrawRegion,
} from "../src/renderer/canvas/redraw.ts";
import { boundsOf } from "../src/renderer/tools/select.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  type PlateBack,
} from "../src/shared/document/model.ts";

/** A rectangle at x, y of the size, with a line of the width. */
const rect = (
  id: string,
  x: number,
  y: number,
  size = 10,
  strokeWidth = 0,
): DrawObject =>
  ({
    id,
    kind: "rect",
    name: id,
    transform: [1, 0, 0, 1, x, y],
    style: { fill: "#cccccc", stroke: "#000000", strokeWidth },
    process: null,
    width: size,
    height: size,
    cornerRadius: 0,
  }) as DrawObject;

/** A document of 400 × 300 mm with the objects on one layer, and one hidden. */
function drawing(objects: DrawObject[], hidden: DrawObject[] = []): Document {
  const base = createDocument({ width: 400, height: 300 });
  return {
    ...base,
    layers: [
      {
        ...(base.layers[0] as Document["layers"][number]),
        objects: objects.map((each) => each.id),
      },
      {
        ...(base.layers[0] as Document["layers"][number]),
        id: "hidden",
        visible: false,
        objects: hidden.map((each) => each.id),
      },
    ],
    objects: Object.fromEntries(
      [...objects, ...hidden].map((each) => [each.id, each]),
    ),
  };
}

/** The document with objects changed in place, every other the same. */
function changed(document: Document, ...objects: DrawObject[]): Document {
  return {
    ...document,
    objects: {
      ...document.objects,
      ...Object.fromEntries(objects.map((each) => [each.id, each])),
    },
  };
}

// Paths measure as a box of 10 mm, but "M0" draws nothing.
const boxOf = (object: DrawObject) =>
  boundsOf(object, (d) => (d === "M0" ? null : [0, 0, 10, 10]));
// 2 pixels to a mm, from the corner of a canvas of 1000 × 800.
const VIEW = { scale: 2, offsetX: 0, offsetY: 0 };
const region = (before: Document, after: Document, line = 1.5) =>
  redrawRegion(before, after, VIEW, boxOf, line, 1000, 800);

describe("a step drawn anew only where it changed the drawing", () => {
  const many = Array.from({ length: 20 }, (_, at) =>
    rect(`r${at}`, (at % 5) * 40, Math.floor(at / 5) * 40),
  );
  const before = drawing(many, [rect("away", 0, 0)]);

  it("draws anew where a moved object was and is, with the reach of its line", () => {
    const after = changed(before, rect("r6", 60, 45));
    // Was at 40, 40 and is at 60, 45, 10 mm each, 20 pixels; the line reaches
    // 2 × 1.5 + 3 pixels around: from 80 - 6 to 140 + 6 across, 90 + 20 + 6 down.
    assert.deepEqual(region(before, after), {
      x: 74,
      y: 74,
      width: 72,
      height: 42,
    });
    // A thick line reaches further: 2 mm are 4 pixels, twice, and 3.
    const thick = changed(before, rect("r0", 0, 0, 10, 2));
    assert.deepEqual(region(before, thick), {
      x: 0,
      y: 0,
      width: 31,
      height: 31,
    });
  });

  it("draws a picture that reaches in anew whole, not cut by the edge", () => {
    const picture = (id: string, x: number, y: number) =>
      ({
        ...rect(id, x, y, 30),
        kind: "image",
        src: "data:image/png;base64,AA==",
        style: { fill: null, stroke: null, strokeWidth: 0 },
      }) as unknown as DrawObject;
    // A picture under r6 from 30 to 60 mm, and one far from it.
    const pictured = drawing([
      picture("under", 30, 30),
      picture("far", 300, 200),
      ...many,
    ]);
    const after = changed(pictured, rect("r6", 60, 45));
    // The part of the move, 74 to 146 across, 74 to 116 down, grows to the whole of
    // the picture, 60 to 120 pixels and 6 around it, and leaves the far one.
    assert.deepEqual(region(pictured, after), {
      x: 54,
      y: 54,
      width: 92,
      height: 72,
    });
  });

  it("draws nothing anew for what draws nothing, or where the canvas doesn't show it", () => {
    const path = {
      ...rect("p", 0, 0),
      kind: "path",
      d: "M0",
    } as unknown as DrawObject;
    const withPath = drawing([...many, path]);
    const moved = changed(withPath, {
      ...path,
      transform: [1, 0, 0, 1, 5, 5],
    } as DrawObject);
    assert.deepEqual(region(withPath, moved), {
      x: 0,
      y: 0,
      width: 0,
      height: 0,
    });
    const far = drawing([rect("far", 900, 900)]);
    assert.deepEqual(region(far, changed(far, rect("far", 950, 950))), {
      x: 1794,
      y: 1794,
      width: 0,
      height: 0,
    });
  });

  it("draws the whole where the step changes more than objects", () => {
    // Another artboard, other layers, a back of a plate, variants beside the artboard.
    assert.equal(
      region(before, { ...before, artboard: { width: 500, height: 300 } }),
      null,
    );
    assert.equal(
      region(before, { ...before, layers: [...before.layers] }),
      null,
    );
    const backed = {
      ...before,
      plateBacks: [{ plate: 1 } as unknown as PlateBack],
    };
    assert.equal(region(backed, changed(backed, rect("r1", 41, 0))), null);
    const variant = { ...rect("r2", 80, 0), variant: "B" } as DrawObject;
    const variants = changed(before, variant);
    assert.equal(
      region(variants, changed(variants, { ...variant, name: "B" })),
      null,
    );
  });

  it("draws the whole where an object would count otherwise, or is new", () => {
    const path = {
      ...rect("p", 0, 0),
      kind: "path",
      d: "M1 1L5 5",
    } as unknown as DrawObject;
    const withPath = drawing([...many, path]);
    assert.equal(
      region(withPath, changed(withPath, { ...path, d: "M0" } as DrawObject)),
      null,
    );
    assert.equal(
      region(before, changed(before, { ...rect("r3", 0, 0), process: "cut" })),
      null,
    );
    // An object that the layers don't hold yet.
    assert.equal(region(before, changed(before, rect("new", 5, 5))), null);
  });

  it("draws a picture that takes other data where it is, unless either data fails", () => {
    const picture = {
      ...rect("p", 30, 30, 30),
      kind: "image",
      src: "data:old",
      style: { fill: null, stroke: null, strokeWidth: 0 },
    } as unknown as DrawObject;
    const pictured = drawing([picture, ...many]);
    const after = changed(pictured, {
      ...picture,
      src: "data:new",
    } as DrawObject);
    const at = { x: 54, y: 54, width: 72, height: 72 };
    assert.deepEqual(region(pictured, after), at);
    const failing = (bad: string) =>
      redrawRegion(
        pictured,
        after,
        VIEW,
        boxOf,
        1.5,
        1000,
        800,
        (src) => src === bad,
      );
    assert.deepEqual(failing("data:other"), at);
    assert.equal(failing("data:old"), null);
    assert.equal(failing("data:new"), null);
  });

  it("draws the whole where the part would be most of the canvas", () => {
    // From the corner 350 mm, 706 × 706 pixels with its line, of 1000 × 800.
    const after = changed(before, rect("r0", 0, 0, 350));
    assert.equal(region(before, after), null);
    assert.ok(706 * 706 > MOST_REDRAWN * 1000 * 800);
    // 300 mm, 606 × 606 pixels, are less than half of it.
    assert.ok(region(before, changed(before, rect("r0", 0, 0, 300))));
  });

  it("draws anew the objects that reach into the part, those of layers that show", () => {
    const part = { x: 74, y: 74, width: 100, height: 100 };
    const within = objectsWithin(before, part, VIEW, boxOf, 1.5);
    // r6 at 40, 40 and its neighbours, whose lines reach a few pixels around them.
    assert.deepEqual([...within].sort(), ["r11", "r12", "r6", "r7"].sort());
    assert.equal(within.has("away"), false);
    assert.equal(
      objectsWithin(before, { ...part, width: 0 }, VIEW, boxOf, 1.5).size,
      0,
    );
    const path = {
      ...rect("p", 80, 80),
      kind: "path",
      d: "M0",
    } as unknown as DrawObject;
    assert.equal(
      objectsWithin(drawing([path]), part, VIEW, boxOf, 1.5).size,
      0,
    );
    // An object that the layer lists and the document lacks draws nothing.
    const lacking = drawing([rect("gone", 40, 40)]);
    assert.equal(
      objectsWithin({ ...lacking, objects: {} }, part, VIEW, boxOf, 1.5).size,
      0,
    );
  });
});

describe("the objects that a drag lifts off the picture of the drawing", () => {
  const many = Array.from({ length: 20 }, (_, at) =>
    rect(`r${at}`, (at % 5) * 40, Math.floor(at / 5) * 40),
  );
  const shown = drawing(many);
  const lifted = (document: Document, ...ids: string[]) =>
    liftedRegion(document, new Set(ids), VIEW, boxOf, 1.5, 1000, 800);

  it("draws the others anew where the lifted ones lay, with the reach of their lines", () => {
    // r6 at 40, 40 and r7 at 80, 40, 10 mm each: 80 to 180 pixels across, 80 to 100
    // down, and 6 pixels of reach around.
    assert.deepEqual(lifted(shown, "r6", "r7"), {
      x: 74,
      y: 74,
      width: 112,
      height: 32,
    });
    // A picture that reaches in, whole.
    const picture = {
      ...rect("under", 30, 30, 30),
      kind: "image",
      src: "data:image/png;base64,AA==",
      style: { fill: null, stroke: null, strokeWidth: 0 },
    } as unknown as DrawObject;
    assert.deepEqual(lifted(drawing([picture, ...many]), "r6"), {
      x: 54,
      y: 54,
      width: 72,
      height: 72,
    });
  });

  it("draws nothing anew for what draws nothing, and the whole where it must", () => {
    const path = {
      ...rect("p", 0, 0),
      kind: "path",
      d: "M0",
    } as unknown as DrawObject;
    assert.deepEqual(lifted(drawing([...many, path]), "p", "gone"), {
      x: 0,
      y: 0,
      width: 0,
      height: 0,
    });
    // Most of the canvas, a back of a plate, variants beside the artboard.
    assert.equal(lifted(drawing([rect("big", 0, 0, 350)]), "big"), null);
    const backed = {
      ...shown,
      plateBacks: [{ plate: 1 } as unknown as PlateBack],
    };
    assert.equal(lifted(backed, "r1"), null);
    const variants = changed(shown, {
      ...rect("r2", 80, 0),
      variant: "B",
    } as DrawObject);
    assert.equal(lifted(variants, "r1"), null);
  });
});

describe("the pictures that came decoded since the canvas drew", () => {
  /** A picture of 30 mm at x, y, of the data. */
  const picture = (id: string, x: number, y: number, src: string) =>
    ({
      ...rect(id, x, y, 30),
      kind: "image",
      src,
      style: { fill: null, stroke: null, strokeWidth: 0 },
    }) as unknown as DrawObject;
  const shown = drawing([
    picture("a", 30, 30, "data:a"),
    picture("b", 200, 30, "data:b"),
    picture("b again", 200, 100, "data:b"),
    rect("r", 0, 0),
  ]);
  const came = (document: Document, ...srcs: string[]) =>
    picturesRegion(document, new Set(srcs), VIEW, boxOf, 1.5, 1000, 800);

  it("draws anew where each object that shows one lies", () => {
    // a at 30, 30 and 30 mm: 60 to 120 pixels, and 6 pixels of reach around.
    assert.deepEqual(came(shown, "data:a"), {
      x: 54,
      y: 54,
      width: 72,
      height: 72,
    });
    // b twice: from 400 pixels across, from 60 to 260 down.
    assert.deepEqual(came(shown, "data:a", "data:b"), {
      x: 54,
      y: 54,
      width: 412,
      height: 212,
    });
  });

  it("draws the whole anew for data that no picture shows, and where it must", () => {
    assert.equal(came(shown, "data:a", "data:the bed"), null);
    const backed = {
      ...shown,
      plateBacks: [{ plate: 1 } as unknown as PlateBack],
    };
    assert.equal(came(backed, "data:a"), null);
    const variants = changed(shown, {
      ...rect("r", 80, 0),
      variant: "B",
    } as DrawObject);
    assert.equal(came(variants, "data:a"), null);
  });
});
