import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Drawn } from "../src/renderer/canvas/draw.ts";
import {
  liftedRegion,
  MADE_LINE,
  MOST_REDRAWN,
  objectsWithin,
  pictureRegions,
  type Region,
  redrawnObjects,
  redrawRegion,
  regionDrawings,
} from "../src/renderer/canvas/redraw.ts";
import { boundsOf } from "../src/renderer/tools/select.ts";
import { lookOf } from "../src/shared/document/look.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  type Layer,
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
/** The part of the canvas alone, without the objects counted anew. */
const partOf = (redrawn: Region | null): Region | null =>
  redrawn && {
    x: redrawn.x,
    y: redrawn.y,
    width: redrawn.width,
    height: redrawn.height,
  };
const region = (before: Document, after: Document, line = 1.5) =>
  partOf(redrawRegion(before, after, VIEW, boxOf, line, 1000, 800));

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

  it("reaches as far as the wider lines of a shape stretched one way", () => {
    // Four times as wide as it was drawn and a quarter as high: its line of 2 mm is 8 mm
    // wide where it runs down, 16 pixels, twice, and 3.
    const wide = (x: number) =>
      ({
        ...rect("wide", 0, 0, 10, 2),
        transform: [4, 0, 0, 0.25, x, 100],
      }) as DrawObject;
    const stretched = drawing([wide(50)]);
    assert.deepEqual(region(stretched, changed(stretched, wide(60))), {
      x: 65,
      y: 165,
      width: 170,
      height: 75,
    });
    // The thinnest line is as wide as that by the mean of both ways: here 6 pixels.
    const thin = { ...wide(50), style: { ...wide(50).style, strokeWidth: 0 } };
    const line = drawing([{ ...thin, transform: [4, 0, 0, 0.25, 50, 100] }]);
    const cover = redrawRegion(
      line,
      changed(line, { ...thin, name: "again" }),
      { ...VIEW, scale: 1 },
      boxOf,
      3,
      1000,
      800,
    );
    assert.equal(cover?.x, 50 - (2 * 12 + 3));
    // A shape squeezed flat has no way across, and its line stays as wide as it is.
    const flat = drawing([{ ...thin, transform: [0, 0, 0, 1, 50, 100] }]);
    assert.ok(
      region(
        flat,
        changed(flat, { ...thin, transform: [0, 0, 0, 1, 60, 100] }),
      ),
    );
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
      region(before, {
        ...before,
        layers: [
          ...before.layers,
          { ...(before.layers[0] as Layer), id: "more" },
        ],
      }),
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

  it("counts anew an object that would count otherwise, and none that no layer holds", () => {
    const path = {
      ...rect("p", 0, 0),
      kind: "path",
      d: "M1 1L5 5",
    } as unknown as DrawObject;
    const withPath = drawing([...many, path]);
    const broken = redrawRegion(
      withPath,
      changed(withPath, { ...path, d: "M0" } as DrawObject),
      VIEW,
      boxOf,
      1.5,
      1000,
      800,
    );
    // Where it was: "M0" measures as nothing.
    assert.deepEqual(broken, {
      x: 0,
      y: 0,
      width: 26,
      height: 26,
      gone: ["p"],
      come: ["p"],
    });
    const cut = redrawRegion(
      before,
      changed(before, { ...rect("r3", 0, 0), process: "cut" }),
      VIEW,
      boxOf,
      1.5,
      1000,
      800,
    );
    assert.deepEqual([cut?.gone, cut?.come], [["r3"], ["r3"]]);
    // An object that the layers don't hold yet draws nothing.
    assert.deepEqual(
      redrawRegion(
        before,
        changed(before, rect("new", 5, 5)),
        VIEW,
        boxOf,
        1.5,
        1000,
        800,
      ),
      { x: 0, y: 0, width: 0, height: 0, gone: [], come: [] },
    );
  });

  it("draws a picture that takes other data where it is, counted anew where either data fails", () => {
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
    assert.deepEqual(failing("data:other"), { ...at, gone: [], come: [] });
    assert.deepEqual(failing("data:old"), { ...at, gone: ["p"], come: ["p"] });
    assert.deepEqual(failing("data:new"), { ...at, gone: ["p"], come: ["p"] });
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
    pictureRegions(document, new Set(srcs), VIEW, boxOf, 1.5, 1000, 800);

  it("draws anew where each object that shows one lies", () => {
    // a at 30, 30 and 30 mm: 60 to 120 pixels, and 6 pixels of reach around.
    const a = { x: 54, y: 54, width: 72, height: 72 };
    assert.deepEqual(came(shown, "data:a"), [a]);
    // b twice: at 400 pixels across, at 60 and at 200 down, each a part of its own.
    assert.deepEqual(came(shown, "data:a", "data:b"), [
      a,
      { ...a, x: 394 },
      { ...a, x: 394, y: 194 },
    ]);
  });

  it("draws those that touch as one part, whole, also one that came before", () => {
    // A row of three beside each other, a mm apart, and one far away.
    const row = drawing([
      picture("a", 30, 30, "data:a"),
      picture("b", 61, 30, "data:b"),
      picture("c", 92, 30, "data:c"),
      picture("d", 200, 200, "data:d"),
    ]);
    const all = { x: 54, y: 54, width: 196, height: 72 };
    assert.deepEqual(came(row, "data:a", "data:b", "data:c"), [all]);
    // One that came touches one that didn't, which touches the next.
    assert.deepEqual(came(row, "data:c"), [all]);
    // Only what lies on the canvas, and nothing for a picture beyond it.
    const beyond = drawing([
      picture("a", -20, 30, "data:a"),
      picture("b", 900, 30, "data:b"),
    ]);
    assert.deepEqual(came(beyond, "data:a", "data:b"), [
      { x: 0, y: 54, width: 26, height: 72 },
    ]);
  });

  it("gives each part a drawing of the objects that reach into it, in their order", () => {
    const first = drawing([
      rect("under", 35, 35),
      picture("a", 30, 30, "data:a"),
      rect("elsewhere", 120, 120),
      rect("over", 50, 50),
      picture("b", 200, 30, "data:b"),
    ]);
    const [layer] = first.layers as [Document["layers"][number]];
    const over: Document = {
      ...first,
      layers: [
        { ...layer, objects: layer.objects.slice(0, 3) },
        { ...layer, id: "second", objects: layer.objects.slice(3) },
      ],
    };
    const regions = came(over, "data:a", "data:b");
    assert.ok(regions);
    const drawings = regionDrawings(over, regions, VIEW, boxOf, 1.5);
    assert.deepEqual(
      drawings.map(({ region }) => region),
      regions,
    );
    assert.deepEqual(
      drawings.map(({ document }) => document.layers.map((one) => one.objects)),
      [
        [["under", "a"], ["over"]],
        [[], ["b"]],
      ],
    );
    const drawn = (
      document: Document,
      box: (object: DrawObject) => ReturnType<typeof boxOf> = boxOf,
    ) =>
      regionDrawings(document, regions, VIEW, box, 1.5).map(({ redraw }) => [
        ...redraw,
      ]);
    assert.deepEqual(drawn(over), [["under", "a", "over"], ["b"]]);
    // Objects of a layer that doesn't show, or without a box, draw nothing there.
    const hidden: Document = {
      ...over,
      layers: over.layers.map((one, at) => ({ ...one, visible: at > 0 })),
    };
    assert.deepEqual(drawn(hidden), [["over"], ["b"]]);
    assert.deepEqual(
      drawn(over, () => null),
      [[], []],
    );
  });

  it("draws the whole anew for data that no picture shows, and where it must", () => {
    assert.equal(came(shown, "data:a", "data:the bed"), null);
    // Most of the canvas.
    const large = {
      ...picture("a", 0, 0, "data:a"),
      width: 450,
      height: 300,
    } as DrawObject;
    assert.equal(came(drawing([large]), "data:a"), null);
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

describe("a step that adds objects or takes them away, drawn by parts", () => {
  const many = Array.from({ length: 20 }, (_, at) =>
    rect(`r${at}`, (at % 5) * 40, Math.floor(at / 5) * 40),
  );
  const before = drawing(many, [rect("away", 0, 0)]);
  /** The document with an object added to the first layer, or a layer by its index, at a place. */
  const added = (
    document: Document,
    object: DrawObject,
    index = Number.POSITIVE_INFINITY,
    layer = 0,
  ): Document => ({
    ...document,
    layers: document.layers.map((each, at) => {
      if (at !== layer) {
        return { ...each };
      }
      const objects = [...each.objects];
      objects.splice(index, 0, object.id);
      return { ...each, objects };
    }),
    objects: { ...document.objects, [object.id]: object },
  });
  /** The document without an object. */
  const removed = (document: Document, id: string): Document => {
    const { [id]: _, ...objects } = document.objects;
    return {
      ...document,
      layers: document.layers.map((each) => ({
        ...each,
        objects: each.objects.filter((one) => one !== id),
      })),
      objects,
    };
  };
  const step = (
    one: Document,
    other: Document,
    drawn: Drawn = { objects: 20, skipped: 0 },
    look: Parameters<typeof redrawRegion>[9] = null,
  ) =>
    redrawRegion(
      one,
      other,
      VIEW,
      boxOf,
      1.5,
      1000,
      800,
      () => false,
      drawn,
      look,
    );

  it("draws anew where an object comes, and counts it", () => {
    // At 300, 200 mm, 10 mm: 600 to 620 pixels, 6 around.
    const one = rect("new", 300, 200);
    for (const index of [0, 7, 20]) {
      assert.deepEqual(step(before, added(before, one, index)), {
        x: 594,
        y: 394,
        width: 32,
        height: 32,
        gone: [],
        come: ["new"],
      });
    }
    // On a layer that doesn't show: nothing drawn, nothing counted.
    assert.deepEqual(step(before, added(before, one, 0, 1)), {
      x: 0,
      y: 0,
      width: 0,
      height: 0,
      gone: [],
      come: [],
    });
  });

  it("draws anew where an object went, and counts it as the drawing before did", () => {
    assert.deepEqual(step(before, removed(before, "r6")), {
      x: 74,
      y: 74,
      width: 32,
      height: 32,
      gone: ["r6"],
      come: [],
    });
    // One that the drawing before skipped, where it says which.
    const skipped: Drawn = { objects: 19, skipped: 1, skips: new Set(["r6"]) };
    assert.deepEqual(step(before, removed(before, "r6"), skipped)?.gone, [
      "r6",
    ]);
    // Where it doesn't say which it skipped, the whole is drawn.
    assert.equal(
      step(before, removed(before, "r6"), { objects: 19, skipped: 1 }),
      null,
    );
    // An object of a hidden layer drew nothing and counted nothing.
    assert.deepEqual(step(before, removed(before, "away"), skipped), {
      x: 0,
      y: 0,
      width: 0,
      height: 0,
      gone: [],
      come: [],
    });
  });

  it("counts an object that moves to another layer where it was and where it is", () => {
    const moved: Document = {
      ...before,
      layers: [
        {
          ...(before.layers[0] as Layer),
          objects: (before.layers[0] as Layer).objects.filter(
            (id) => id !== "r6",
          ),
        },
        {
          ...(before.layers[1] as Layer),
          visible: true,
          objects: [...(before.layers[1] as Layer).objects, "r6"],
        },
      ],
    };
    const shown = {
      ...before,
      layers: [
        before.layers[0] as Layer,
        { ...(before.layers[1] as Layer), visible: true },
      ],
    };
    const into = {
      ...moved,
      layers: [moved.layers[0] as Layer, { ...(moved.layers[1] as Layer) }],
    };
    const stepped = step(shown, into);
    assert.deepEqual([stepped?.gone, stepped?.come], [["r6"], ["r6"]]);
    assert.deepEqual(partOf(stepped), { x: 74, y: 74, width: 32, height: 32 });
  });

  it("counts anew an object that a layer lists and that comes into the document", () => {
    const lacking = { ...before, objects: { ...before.objects } };
    delete (lacking.objects as Record<string, DrawObject>).r6;
    const stepped = step(lacking, before);
    assert.deepEqual([stepped?.gone, stepped?.come], [[], ["r6"]]);
  });

  it("draws the whole where the order of those that stay changes, or the layers otherwise", () => {
    const first = before.layers[0] as Layer;
    const turned = {
      ...before,
      layers: [
        { ...first, objects: [...first.objects].reverse() },
        before.layers[1] as Layer,
      ],
    };
    assert.equal(step(before, turned), null);
    // One brought to the top, which lies over others now.
    const top = {
      ...before,
      layers: [
        {
          ...first,
          objects: [...first.objects.filter((id) => id !== "r0"), "r0"],
        },
        before.layers[1] as Layer,
      ],
    };
    assert.equal(step(before, top), null);
    for (const patch of [
      { id: "other" },
      { visible: false },
      { process: "cut" as const },
    ]) {
      assert.equal(
        step(before, {
          ...before,
          layers: [{ ...first, ...patch }, before.layers[1] as Layer],
        }),
        null,
      );
    }
    assert.equal(step(before, { ...before, layers: [first] }), null);
    assert.equal(step(before, before), null);
  });

  it("draws the whole where an object went that no layer gave up", () => {
    const { r6: _, ...objects } = before.objects;
    assert.equal(step(before, { ...before, objects }), null);
  });

  it("draws the whole where an object of a variant goes", () => {
    const variant = { ...rect("v", 80, 0), variant: "B" } as DrawObject;
    const withVariant = added(before, variant);
    assert.equal(step(withVariant, removed(withVariant, "v")), null);
  });

  it("counts made of its material only what is made", () => {
    const look = lookOf("plywood-3");
    const helper = { ...rect("helper", 300, 200), helper: true } as DrawObject;
    assert.deepEqual(
      step(before, added(before, helper), undefined, look)?.come,
      [],
    );
    assert.deepEqual(
      step(
        before,
        added(before, { ...rect("made", 300, 200), process: "cut" }),
        undefined,
        look,
      )?.come,
      ["made"],
    );
  });

  it("reaches as far as a cut made of its material draws", () => {
    // 0.3 mm at 20 pixels a mm are 6 pixels, twice, and 3.
    const near = { scale: 20, offsetX: 0, offsetY: 0 };
    const stepped = redrawRegion(
      before,
      added(before, rect("new", 30, 30, 1)),
      near,
      boxOf,
      1.5,
      1000,
      800,
    );
    assert.equal(MADE_LINE * near.scale, 6);
    assert.deepEqual(partOf(stepped), {
      x: 585,
      y: 585,
      width: 50,
      height: 50,
    });
  });
});

describe("the objects that a part drawn anew draws, and what the drawing counts then", () => {
  const many = Array.from({ length: 20 }, (_, at) =>
    rect(`r${at}`, (at % 5) * 40, Math.floor(at / 5) * 40),
  );
  const shown = drawing([
    ...many,
    rect("far", 900, 900),
    { ...rect("nothing", 900, 900), kind: "path", d: "M0" } as DrawObject,
  ]);
  const part = { x: 74, y: 74, width: 32, height: 32 };

  it("draws those that reach in, and counts as before for a step that counts none anew", () => {
    const parts = redrawnObjects(shown, part, VIEW, boxOf, 1.5, () => true);
    assert.deepEqual([...parts.redraw], ["r6"]);
    const before: Drawn = { objects: 22, skipped: 0 };
    assert.equal(parts.counted(before, { objects: 1, skipped: 0 }), before);
  });

  it("counts those that come and go, as the part and the drawing before drew them", () => {
    const redrawn = {
      ...part,
      width: 100,
      gone: ["old", "skipped"],
      come: ["r6", "r7"],
    };
    const parts = redrawnObjects(shown, redrawn, VIEW, boxOf, 1.5, () => true);
    assert.deepEqual([...parts.redraw].sort(), ["r6", "r7"]);
    const counted = parts.counted(
      { objects: 21, skipped: 1, skips: new Set(["skipped"]) },
      { objects: 1, skipped: 1, skips: new Set(["r7"]) },
    );
    assert.deepEqual(counted, {
      objects: 21,
      skipped: 1,
      skips: new Set(["r7"]),
    });
    assert.deepEqual(
      parts.counted(
        { objects: 21, skipped: 1, skips: new Set(["skipped"]) },
        { objects: 2, skipped: 0 },
      ),
      { objects: 22, skipped: 0 },
    );
  });

  it("draws those that come beyond the canvas, unless the drawing leaves them out, then counts them by their box", () => {
    const redrawn = { ...part, gone: [], come: ["far", "nothing"] };
    const drawn = redrawnObjects(shown, redrawn, VIEW, boxOf, 1.5, () => false);
    assert.deepEqual([...drawn.redraw].sort(), ["far", "nothing", "r6"]);
    assert.deepEqual(
      drawn.counted(
        { objects: 20, skipped: 0 },
        { objects: 2, skipped: 1, skips: new Set(["nothing"]) },
      ),
      { objects: 21, skipped: 1, skips: new Set(["nothing"]) },
    );
    let asked = 0;
    const culled = redrawnObjects(shown, redrawn, VIEW, boxOf, 1.5, () => {
      asked += 1;
      return true;
    });
    assert.deepEqual([...culled.redraw], ["r6"]);
    assert.deepEqual(
      culled.counted({ objects: 20, skipped: 0 }, { objects: 1, skipped: 0 }),
      { objects: 21, skipped: 1, skips: new Set(["nothing"]) },
    );
    assert.equal(asked, 1);
    // Asked only where some come beyond the part.
    redrawnObjects(
      shown,
      { ...part, gone: [], come: ["r6"] },
      VIEW,
      boxOf,
      1.5,
      () => {
        asked += 1;
        return true;
      },
    );
    assert.equal(asked, 1);
  });
});
