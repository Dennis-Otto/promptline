import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { alongEdit, alongOperations } from "../src/shared/document/along.ts";
import { boxOf } from "../src/shared/document/check.ts";
import {
  copiedGroup,
  relatedCopy,
} from "../src/shared/document/copied-relations.ts";
import {
  copiesEdit,
  copyOf,
  duplicateEdit,
  freeName,
  layerCopyEdit,
  pasteEdit,
} from "../src/shared/document/copies.ts";
import {
  dimensionEdit,
  dimensionsOf,
} from "../src/shared/document/dimension.ts";
import { History } from "../src/shared/document/history.ts";
import { laidCopies } from "../src/shared/document/laid-copies.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
  type Id,
  type Matrix,
  newId,
  type Path,
  type Rect,
  type Text as TextObject,
} from "../src/shared/document/model.ts";
import { newIds } from "../src/shared/document/new-ids.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { laidOperations } from "../src/shared/document/pieces.ts";
import { copiesAt, repeatEdit } from "../src/shared/document/repeat.ts";
import { seriesEdit } from "../src/shared/document/series.ts";
import type { OutlineFont } from "../src/shared/document/text.ts";
import { cpuClock } from "./cpu-time.ts";

/** A rectangle of a size with its top left corner at a place. */
function rect(
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  more: Partial<Rect> = {},
): Rect {
  return {
    id,
    kind: "rect",
    name: id,
    transform: [1, 0, 0, 1, x, y],
    style: DEFAULT_STYLE,
    process: null,
    width,
    height,
    cornerRadius: 0,
    ...more,
  };
}

/** A path of its data. */
function path(id: string, d: string, more: Partial<Path> = {}): Path {
  return {
    id,
    kind: "path",
    name: id,
    transform: [1, 0, 0, 1, 0, 0],
    style: DEFAULT_STYLE,
    process: null,
    d,
    ...more,
  };
}

/** A drawing of the objects on its one layer. */
function drawing(...objects: DrawObject[]): Document {
  return applyAll(
    createDocument({ width: 600, height: 400 }),
    objects.map((object, index) => ({
      type: "add-object",
      layer: "layer-1",
      index,
      object,
    })),
  ).document;
}

/** The drawing once the history took a step, which brings each object to where its relations say. */
function committed(
  document: Document,
  operations: readonly Operation[],
  layout?: (document: Document) => Operation[],
): Document {
  const history = new History(document);
  history.layout = layout ?? null;
  history.commit({ label: "Step", author: { kind: "user" }, operations });
  return history.document;
}

/** The middle of the box of an object, to a hundredth of a mm. */
function middle(document: Document, id: Id | undefined): [number, number] {
  const box = boxOf(document.objects[id as Id] as DrawObject);
  assert.ok(box, `${id} has no box`);
  const round = (value: number) => Math.round(value * 100) / 100;
  return [round(box.x + box.width / 2), round(box.y + box.height / 2)];
}

/** A plaque at 20, 20 of 60 × 30 with a label on its middle and a slot on its upper edge. */
const plaque = () =>
  drawing(
    rect("plaque", 20, 20, 60, 30),
    rect("label", 40, 30, 20, 10, { centres: { id: "plaque" } }),
    rect("slot", 45, 18, 10, 4, {
      follows: { id: "plaque", side: 0, at: 0.5 },
    }),
  );
const PLAQUE = ["plaque", "label", "slot"];

/** A font whose letters are boxes, 6 mm wide at a size of 10 mm. */
const font: OutlineFont = {
  unitsPerEm: 1000,
  ascender: 800,
  charToGlyph: () => ({
    advanceWidth: 600,
    getPath: (x, y, size) => ({
      toPathData: () =>
        `M${x} ${y}L${x + size / 2} ${y}L${x + size / 2} ${y - size / 2}L${x} ${y - size / 2}Z`,
    }),
  }),
  getKerningValue: () => 0,
};

/** The step that duplicates objects, by an offset. */
function duplicated(document: Document, ids: Id[], offset: number) {
  const made = duplicateEdit(document, ids, offset);
  assert.ok(made);
  return { operations: made.edit.operations, ids: made.ids };
}

/** A text on a wave, and the wave, as the history lays it. */
function waved(): {
  document: Document;
  layout: (document: Document) => Operation[];
} {
  const layout = (document: Document) => alongOperations(document, () => font);
  const text: TextObject = {
    id: "words",
    kind: "text",
    name: "words",
    transform: [1, 0, 0, 1, 0, 0],
    style: DEFAULT_STYLE,
    process: null,
    text: "WAVE",
    fontFamily: "Boxes",
    fontSize: 10,
    d: "M0 0 L1 0",
  };
  const plain = drawing(
    path("wave", "M20 100 C 60 20 100 20 140 100 C 180 180 220 180 260 100"),
    text,
  );
  const made = alongEdit(plain, "words", { id: "wave", at: 0.3 }, font);
  assert.ok(typeof made !== "string");
  return { document: committed(plain, made.operations, layout), layout };
}

describe("the relations of copies", () => {
  it("go to the copies of a duplicate, not back to the original", () => {
    const document = plaque();
    const made = duplicated(document, PLAQUE, 100);
    const after = committed(document, made.operations);
    const [copy, label, slot] = made.ids;
    assert.deepEqual(middle(after, copy), [150, 135]);
    assert.deepEqual(middle(after, label), [150, 135]);
    assert.deepEqual(middle(after, slot), [150, 120]);
    assert.deepEqual(middle(after, "label"), [50, 35]);
    assert.equal(after.objects[label as Id]?.centres?.id, copy);
    assert.equal(after.objects[slot as Id]?.follows?.id, copy);
  });

  it("let go of what isn't copied, unless the copy lies in place", () => {
    const document = plaque();
    const away = duplicated(document, ["label", "slot"], 100);
    const moved = committed(document, away.operations);
    assert.deepEqual(middle(moved, away.ids[0]), [150, 135]);
    assert.deepEqual(middle(moved, away.ids[1]), [150, 120]);
    assert.equal(moved.objects[away.ids[0] as Id]?.centres, undefined);
    assert.equal(moved.objects[away.ids[1] as Id]?.follows, undefined);
    // In place, as on a copy of its layer, it keeps to the same plaque.
    const still = duplicated(document, ["label", "slot"], 0);
    const kept = committed(document, still.operations);
    assert.equal(kept.objects[still.ids[0] as Id]?.centres?.id, "plaque");
    assert.equal(kept.objects[still.ids[1] as Id]?.follows?.id, "plaque");
  });

  it("hold to nothing of another drawing that they are pasted into, whatever its ids", () => {
    const words: TextObject = {
      id: "words",
      kind: "text",
      name: "words",
      transform: [1, 0, 0, 1, 30, 30],
      style: DEFAULT_STYLE,
      process: null,
      text: "RING",
      fontFamily: "Boxes",
      fontSize: 10,
      arcFrom: { id: "plaque", offset: 2 },
    };
    const from = applyAll(plaque(), [
      { type: "add-object", layer: "layer-1", index: 3, object: words },
    ]).document;
    const copied = copyOf(from, ["label", "slot", "words"]);
    // The other drawing has a plaque of its own, elsewhere.
    const other = drawing(rect("plaque", 300, 200, 90, 90));
    for (const offset of [0, 5]) {
      const made = pasteEdit(other, copied, offset, true);
      assert.ok(made);
      const after = committed(other, made.edit.operations);
      const [label, slot, text] = made.ids as [Id, Id, Id];
      assert.deepEqual(middle(after, label), [50 + offset, 35 + offset]);
      assert.deepEqual(middle(after, slot), [50 + offset, 20 + offset]);
      assert.equal(after.objects[label]?.centres, undefined);
      assert.equal(after.objects[slot]?.follows, undefined);
      assert.equal((after.objects[text] as TextObject).arcFrom, undefined);
    }
    // In its own drawing, a text goes on taking the radius of the original.
    const here = pasteEdit(from, copied, 5);
    assert.ok(here);
    const kept = applyAll(from, here.edit.operations).document;
    assert.equal(
      (kept.objects[here.ids[2] as Id] as TextObject).arcFrom?.id,
      "plaque",
    );
  });

  it("come as a group into another drawing where all of it was copied", () => {
    const grouped = applyAll(plaque(), [
      { type: "add-group", group: { id: "sign", name: "Sign 1" } },
      ...PLAQUE.map(
        (id): Operation => ({
          type: "update-object",
          id,
          patch: { group: "sign" },
        }),
      ),
    ]).document;
    const pasted = (ids: Id[], into: Document) => {
      const made = pasteEdit(into, copyOf(grouped, ids), 0, true);
      assert.ok(made);
      const after = committed(into, made.edit.operations);
      return {
        groups: made.ids.map((id) => after.objects[id]?.group),
        names: Object.values(after.groups ?? {}).map((group) => group.name),
      };
    };
    const empty = drawing();
    assert.deepEqual(pasted(PLAQUE, empty), {
      groups: ["group-1", "group-1", "group-1"],
      names: ["Sign 1"],
    });
    // Some of a group come loose, though the other drawing has a group of its id as large.
    const alike = applyAll(
      drawing(rect("a", 0, 0, 1, 1), rect("b", 0, 0, 1, 1)),
      [
        { type: "add-group", group: { id: "sign", name: "Other" } },
        { type: "update-object", id: "a", patch: { group: "sign" } },
        { type: "update-object", id: "b", patch: { group: "sign" } },
      ],
    ).document;
    assert.deepEqual(pasted(["plaque", "label"], alike), {
      groups: [undefined, undefined],
      names: ["Other"],
    });
  });

  it("leave the formulas of a place, which would put a duplicate back", () => {
    const document = drawing(
      rect("a", 10, 10, 20, 10, {
        formulas: { x: "10", y: "10", width: "20" },
      }),
    );
    const copies = (offset: number) =>
      committed(document, duplicated(document, ["a"], offset).operations)
        .objects["rect-1"]?.formulas;
    assert.deepEqual(copies(5), { width: "20" });
    assert.deepEqual(copies(0), { x: "10", y: "10", width: "20" });
  });

  it("go along with every copy of a repeat, in a grid and turned around a circle", () => {
    const document = plaque();
    const grid = repeatEdit(
      document,
      PLAQUE,
      { kind: "grid", columns: 3, rows: 1, gap: 5 },
      boxOf,
    );
    assert.ok(typeof grid !== "string");
    const rows = committed(document, grid.operations);
    assert.deepEqual(
      grid.ids.map((id) => middle(rows, id)),
      [
        [115, 35],
        [115, 35],
        [115, 20],
        [180, 35],
        [180, 35],
        [180, 20],
      ],
    );
    // A triangle, whose box has another middle once it is turned, with a label off it.
    const uneven = drawing(
      path("sign", "M100 60 L160 60 L100 90 Z"),
      rect("label", 105, 65, 10, 4, {
        centres: { id: "sign", dx: -20, dy: -8 },
      }),
    );
    const turned = repeatEdit(
      uneven,
      ["sign", "label"],
      { kind: "circle", count: 7, radius: 80 },
      boxOf,
    );
    assert.ok(typeof turned !== "string");
    const laid = applyAll(uneven, turned.operations).document;
    const after = committed(uneven, turned.operations);
    for (const id of turned.ids) {
      const [x, y] = middle(laid, id);
      const [u, v] = middle(after, id);
      assert.ok(Math.hypot(x - u, y - v) < 0.02, `${id} moved from its place`);
    }
    // One in the middle of the other, turned with it, keeps no distance.
    const round = drawing(
      rect("disc", 90, 40, 20, 20),
      rect("dot", 97, 47, 6, 6, { centres: { id: "disc" } }),
    );
    const quarter: Matrix = [0, 1, -1, 0, 200, 0];
    const dots = copiesAt(round, ["disc", "dot"], [quarter]);
    assert.deepEqual(
      applyAll(round, dots.operations).document.objects[dots.ids[1] as Id]
        ?.centres,
      { id: dots.ids[0] },
    );
  });

  it("keep the distance to the centre of the copy as the copies lie, turned over, scaled or leant", () => {
    const pair = drawing(
      rect("disc", 90, 40, 20, 20),
      rect("dot", 127, 57, 6, 6, { centres: { id: "disc", dx: 30, dy: 10 } }),
    );
    for (const [matrix, dx, dy] of [
      [[1, 0, 0, 1, 7, 9], 30, 10],
      [[-1, 0, 0, 1, 7, 9], -30, 10],
      [[1, 0, 0, -1, 7, 9], 30, -10],
      [[2, 0, 0, 1, 7, 9], 60, 10],
      [[1, 0, 0, 3, 7, 9], 30, 30],
      [[1, 2, 0, 1, 7, 9], 30, 70],
      [[1, 0, 3, 1, 7, 9], 60, 10],
      [[0, 1, 1, 0, 7, 9], 10, 30],
    ] as const) {
      const made = copiesAt(pair, ["disc", "dot"], [matrix]);
      const after = applyAll(pair, made.operations).document;
      assert.deepEqual(
        after.objects[made.ids[1] as Id]?.centres,
        { id: made.ids[0], dx, dy },
        `${matrix}`,
      );
    }
  });

  it("hold a pinned point on the copy, or where it lies", () => {
    const document = drawing(
      rect("post", 50, 50, 10, 10),
      path("line", "M0 0 L40 40", {
        transform: [1, 0, 0, 1, 10, 10],
        constraints: [
          { kind: "pin", from: 0, at: [0, 0] },
          {
            kind: "pin",
            from: 1,
            at: [40, 40],
            on: { id: "post", point: 0 },
            offset: [2, 3],
          },
        ],
      }),
    );
    const quarter: Matrix = [0, 1, -1, 0, 200, 0];
    const constraintsOf = (ids: Id[]) => {
      const made = copiesAt(document, ids, [quarter]);
      const id = made.ids.at(-1) as Id;
      const after = applyAll(document, made.operations).document;
      return (after.objects[id] as Path).constraints;
    };
    assert.deepEqual(constraintsOf(["post", "line"])?.[1], {
      kind: "pin",
      from: 1,
      at: [40, 40],
      on: { id: "rect-1", point: 0 },
      offset: [-3, 2],
    });
    assert.deepEqual(constraintsOf(["line"]), [
      { kind: "pin", from: 0, at: [0, 0] },
      { kind: "pin", from: 1, at: [40, 40] },
    ]);
    // Turned by another angle and scaled, the distance goes with the copy.
    const scaled = relatedCopy(
      document.objects,
      document.objects.line as DrawObject,
      { copyOf: () => "other", matrix: [3, 4, -8, 6, 0, 0], stays: false },
    ) as Path;
    assert.deepEqual(scaled.constraints?.[1]?.offset, [
      3 * 2 - 8 * 3,
      4 * 2 + 6 * 3,
    ]);
    // In place, it stays on the same post; and one without an offset gets none.
    const still = duplicated(document, ["line"], 0);
    const kept = applyAll(document, still.operations).document;
    assert.deepEqual(
      (kept.objects[still.ids[0] as Id] as Path).constraints,
      (document.objects.line as Path).constraints,
    );
    const bare = relatedCopy(
      document.objects,
      path("line", "M0 0 L40 40", {
        constraints: [
          { kind: "pin", from: 1, at: [40, 40], on: { id: "post", point: 0 } },
        ],
      }),
      { copyOf: () => "other", matrix: quarter, stays: false },
    ) as Path;
    assert.deepEqual(bare.constraints, [
      { kind: "pin", from: 1, at: [40, 40], on: { id: "other", point: 0 } },
    ]);
  });

  it("run a copied text along the copied curve, and let one alone stand by itself", () => {
    const { document, layout } = waved();
    const both = duplicated(document, ["wave", "words"], 50);
    const after = committed(document, both.operations, layout);
    const [x, y] = middle(document, "words");
    assert.deepEqual(middle(after, both.ids[1]), [x + 50, y + 50]);
    assert.equal(
      (after.objects[both.ids[1] as Id] as TextObject).along?.id,
      both.ids[0],
    );
    // Alone, it stands where it was put, its outline from its own corner.
    const alone = duplicated(document, ["words"], 50);
    const loose = committed(document, alone.operations, layout);
    const copy = loose.objects[alone.ids[0] as Id] as TextObject;
    assert.equal(copy.along, undefined);
    assert.deepEqual(middle(loose, copy.id), [x + 50, y + 50]);
    const corner = boxOf({ ...copy, transform: [1, 0, 0, 1, 0, 0] });
    assert.ok(corner && Math.abs(corner.x) < 1e-3 && Math.abs(corner.y) < 1e-3);
    // Before the font gave it an outline, it only lets go.
    const { d: _d, ...bare } = document.objects.words as TextObject;
    const blank = relatedCopy(document.objects, bare, {
      copyOf: () => undefined,
      matrix: [1, 0, 0, 1, 5, 5],
      stays: false,
    }) as TextObject;
    assert.equal(blank.along, undefined);
    assert.deepEqual(blank.transform, [1, 0, 0, 1, 5, 5]);
    // In place, it stays on the same curve.
    const still = duplicated(document, ["words"], 0);
    const kept = committed(document, still.operations, layout);
    assert.equal(
      (kept.objects[still.ids[0] as Id] as TextObject).along?.id,
      "wave",
    );
  });

  it("take the radius of the copied ring, or go on taking it of the original", () => {
    const text: TextObject = {
      id: "words",
      kind: "text",
      name: "words",
      transform: [1, 0, 0, 1, 0, 0],
      style: DEFAULT_STYLE,
      process: null,
      text: "RING",
      fontFamily: "Boxes",
      fontSize: 10,
      arcFrom: { id: "ring", offset: 2 },
    };
    const copy = (copied: Id | undefined) =>
      (
        relatedCopy({}, text, {
          copyOf: () => copied,
          matrix: [1, 0, 0, 1, 5, 5],
          stays: false,
        }) as TextObject
      ).arcFrom;
    assert.deepEqual(copy("ring-1"), { id: "ring-1", offset: 2 });
    assert.deepEqual(copy(undefined), { id: "ring", offset: 2 });
  });

  it("keep each name on its own blank, also one laid without its plaque", () => {
    const document = plaque();
    const places: Matrix[] = [
      [1, 0, 0, 1, 100, 0],
      [0, 1, -1, 0, 300, 100],
      [-1, 0, 0, 1, 500, 100],
    ];
    const alone = laidCopies(document, ["label"], places, () => "Name");
    const names = committed(document, alone.operations);
    assert.deepEqual(
      alone.copies.map(([id]) => middle(names, id)),
      [
        [150, 35],
        [265, 150],
        [450, 135],
      ],
    );
    const whole = laidCopies(document, PLAQUE, places, (at) => `Blank ${at}`);
    const all = committed(document, whole.operations);
    for (const copy of whole.copies) {
      for (const id of copy) {
        assert.deepEqual(middle(all, id), middle(whole.document, id), id);
      }
    }
    // The design itself, laid where the first blank lies, goes there too.
    const itself = laidCopies(document, ["label"], places, () => "", true);
    assert.deepEqual(
      middle(committed(document, itself.operations), "label"),
      [150, 35],
    );
    const { document: wave, layout } = waved();
    const [x, y] = middle(wave, "words");
    const words = [wave.objects.words as TextObject];
    const laid = committed(
      wave,
      laidOperations(words, places[0] as Matrix),
      layout,
    );
    assert.deepEqual(middle(laid, "words"), [x + 100, y]);
  });

  it("turn over the angle to a side with a copy that is turned over", () => {
    const copy = (matrix: Matrix, turn?: number) =>
      relatedCopy(
        {},
        rect("slot", 0, 0, 10, 4, {
          follows: {
            id: "side",
            side: 0,
            at: 0.5,
            ...(turn === undefined ? {} : { turn }),
          },
        }),
        { copyOf: (id) => id, matrix, stays: false },
      ).follows?.turn;
    assert.equal(copy([1, 0, 0, 1, 5, 5], 30), 30);
    assert.equal(copy([-1, 0, 0, 1, 5, 5], 30), -30);
    // Turned over and turned: what swaps the sides decides, not where they point.
    assert.equal(copy([0, 1, 1, 0, 5, 5], 30), -30);
    assert.equal(copy([0, 1, -1, 0, 5, 5], 30), 30);
    assert.equal(copy([-1, 0, 0, -1, 5, 5], 30), 30);
    assert.equal(copy([-1, 0, 0, 1, 5, 5]), undefined);
  });

  it("keep their distance as it was from an object that is gone or draws nothing", () => {
    const { d: _d, ...bare } = waved().document.objects.words as TextObject;
    for (const originals of [{}, { words: bare }]) {
      const label = relatedCopy(
        originals,
        rect("label", 0, 0, 10, 4, { centres: { id: "words", dx: 3 } }),
        { copyOf: () => "text-1", matrix: [0, 1, -1, 0, 5, 5], stays: false },
      );
      assert.deepEqual(label.centres, { id: "text-1", dx: 3 });
    }
  });

  it("don't pile the copies of a series up where the design holds to another object", () => {
    const document = plaque();
    const made = seriesEdit(
      document,
      ["label"],
      [{ Name: "A" }, { Name: "B" }, { Name: "C" }],
      () => null,
    );
    const after = committed(document, made.operations);
    const places = Object.values(after.objects)
      .filter((each) => each.name.startsWith("label"))
      .map((each) => middle(after, each.id).join());
    assert.equal(new Set(places).size, 3);
  });

  it("measure the copies with copied dimension lines, and frame them with copied marks", () => {
    const measured = dimensionEdit(
      plaque(),
      ["plaque"],
      () => "M0 0 H2 V3 Z",
      String,
    );
    const document = applyAll(plaque(), measured.operations).document;
    const lines = Object.values(document.objects)
      .filter((each) => each.group === measured.group)
      .map((each) => each.id);
    const made = duplicated(document, ["plaque", ...lines], 100);
    const after = committed(document, made.operations);
    const [copied] = dimensionsOf(after, [made.ids[0] as Id]);
    assert.ok(copied && copied !== measured.group);
    assert.deepEqual(dimensionsOf(after, ["plaque"]), [measured.group]);
    const copies = new Map([["a", "b"]]);
    const copy = (frames: Id[]) =>
      copiedGroup(
        {
          id: "g",
          name: "Size",
          measures: ["a", "c"],
          marks: { frames },
        },
        (id) => copies.get(id),
      );
    assert.deepEqual(copy(["a", "c"]), {
      id: "g",
      name: "Size",
      measures: ["b"],
      marks: { frames: ["b"] },
    });
    // Marks whose design has no copy are plain shapes.
    assert.deepEqual(copy(["c"]), { id: "g", name: "Size", measures: ["b"] });
  });
});

describe("many copies at once", () => {
  /** So many rectangles, in groups of four called "Sticker 1", "Sticker 2" and so on. */
  function stickers(count: number, grouped: boolean): Document {
    const empty = createDocument({ width: 600, height: 400 });
    const objects = Array.from({ length: count }, (_, at) =>
      rect(`rect-${at + 1}`, (at % 100) * 4, Math.floor(at / 100) * 4, 3, 3, {
        name: `Path ${at + 1}`,
        ...(grouped ? { group: `group-${Math.floor(at / 4) + 1}` } : {}),
      }),
    );
    return applyAll(empty, [
      ...(grouped
        ? Array.from(
            { length: Math.ceil(count / 4) },
            (_, at): Operation => ({
              type: "add-group",
              group: { id: `group-${at + 1}`, name: `Sticker ${at + 1}` },
            }),
          )
        : []),
      ...objects.map(
        (object, index): Operation => ({
          type: "add-object",
          layer: "layer-1",
          index,
          object,
        }),
      ),
    ]).document;
  }

  /** Runs a step and asks that it takes a time in the number of its objects, not in its square. */
  function quickly<T>(run: () => T): T {
    const spent = cpuClock();
    const made = run();
    // Some 100 ms here; the square took from 14 s to minutes.
    assert.ok(spent() < 5000, "The step took too long.");
    return made;
  }

  it("duplicate 4,000 objects in 1,000 groups, each group with a name of its own", () => {
    const document = stickers(4000, true);
    const ids = Object.keys(document.objects);
    const made = quickly(() => {
      const copies = duplicateEdit(document, ids);
      assert.ok(copies);
      return applyAll(document, copies.edit.operations).document;
    });
    assert.equal(Object.keys(made.objects).length, 8000);
    assert.equal(made.objects["rect-8000"]?.group, "group-2000");
    assert.equal(made.groups?.["group-2000"]?.name, "Sticker 2000");
  });

  it("copies a layer, a repeat and laid copies as quickly", () => {
    const document = stickers(5000, false);
    const layer = quickly(() => layerCopyEdit(document, "layer-1", String));
    assert.equal(layer?.edit.operations.length, 5001);
    const few = Object.keys(document.objects).slice(0, 10);
    const shift = (at: number): Matrix => [1, 0, 0, 1, at, 0];
    const places = Array.from({ length: 100 }, (_, at) => shift(at));
    const repeated = quickly(() => copiesAt(document, few, places));
    assert.equal(repeated.ids.at(-1), "rect-6000");
    const laid = quickly(() => laidCopies(document, few, places, String));
    assert.equal(laid.copies.length, 100);
    assert.equal(laid.document.layers[0]?.objects.length, 6000);
  });

  it("names and takes away 5,000 groups as quickly, the ids of a prototype among them", () => {
    const document = stickers(4, true);
    const ids = [
      "__proto__",
      "constructor",
      "7",
      ...Array.from({ length: 5000 }, (_, at) => `set-${at + 1}`),
    ];
    const made = quickly(() =>
      applyAll(document, [
        ...ids.map(
          (id): Operation => ({ type: "add-group", group: { id, name: id } }),
        ),
        ...ids.map(
          (id): Operation => ({
            type: "update-group",
            id,
            patch: { name: `${id}!` },
          }),
        ),
      ]),
    );
    const groups = made.document.groups ?? {};
    // A key of a number comes first, as in any record.
    assert.deepEqual(Object.keys(groups).slice(0, 5), [
      "7",
      "group-1",
      "__proto__",
      "constructor",
      "set-1",
    ]);
    assert.equal(Object.getPrototypeOf(groups), Object.prototype);
    assert.equal(groups["set-5000"]?.name, "set-5000!");
    // The document that the step began with keeps its own groups.
    assert.deepEqual(Object.keys(document.groups ?? {}), ["group-1"]);
    const back = quickly(() => applyAll(made.document, made.inverses).document);
    assert.deepEqual(back, document);
    assert.equal(groups["set-5000"]?.name, "set-5000!");
  });

  it("finds a free name with one look through the names", () => {
    const document = stickers(3000, false);
    let reads = 0;
    const objects = Object.fromEntries(
      Object.entries(document.objects).map(([id, object]) => [
        id,
        Object.defineProperty({ ...object }, "name", {
          get: () => {
            reads += 1;
            return object.name;
          },
        }),
      ]),
    ) as Document["objects"];
    assert.equal(freeName({ ...document, objects }, "Path"), "Path 3001");
    assert.equal(reads, 3000);
  });
});

describe("the new ids of a step", () => {
  it("are those that newId gives one after the other, freed ones first", () => {
    const document = applyAll(
      drawing(rect("path-1", 0, 0, 1, 1), rect("path-4", 0, 0, 1, 1)),
      [{ type: "add-group", group: { id: "path-2", name: "G" } }],
    ).document;
    const ids = newIds(document);
    assert.equal(ids.next("path"), newId(document, "path"));
    assert.equal(ids.next("path"), "path-5");
    assert.equal(ids.next("layer"), "layer-2");
    ids.free("path-4");
    ids.free("path-1");
    assert.deepEqual(
      [ids.next("path"), ids.next("path")],
      ["path-1", "path-4"],
    );
    assert.equal(ids.next("path"), "path-6");
    // The id of a group that the step takes away is free as well.
    ids.free("path-2");
    assert.equal(ids.next("path"), "path-2");
    // One freed before its number came is found on the way, and any other id is none.
    const early = newIds(document);
    early.free("path-1");
    early.free("frame");
    assert.equal(early.next("path"), "path-1");
    early.free("path-1");
    early.free("path-4");
    assert.deepEqual(
      [early.next("path"), early.next("path"), early.next("path")],
      ["path-1", "path-3", "path-4"],
    );
  });

  it("come from the function alone, each looked for from the last of its kind", () => {
    const document = applyAll(
      drawing(rect("path-2", 0, 0, 1, 1), rect("path-4", 0, 0, 1, 1)),
      [{ type: "add-group", group: { id: "path-1", name: "Set" } }],
    ).document;
    const { next } = newIds(document);
    assert.deepEqual(
      ["path", "layer", "path", "rect", "path", "layer"].map(next),
      ["path-3", "layer-2", "path-5", "rect-1", "path-6", "layer-3"],
    );
    let looked = 0;
    const counted = newIds({
      ...document,
      objects: new Proxy(document.objects, {
        get: (objects, id) => {
          looked += 1;
          return objects[id as Id];
        },
      }),
    });
    const ids = Array.from({ length: 5000 }, () => counted.next("path"));
    assert.equal(ids.at(-1), "path-5003");
    // Once for each number, those of the two objects among them, the group no object, and
    // once at the start for each of the two, for what it names.
    assert.equal(looked, 5005);
  });

  it("gives the copies of a paste onto a locked or missing layer the top open one", () => {
    const document = plaque();
    const copied = copyOf(document, ["plaque"]).map((each) => ({
      ...each,
      layer: "gone",
    }));
    const made = copiesEdit(document, copied, 1, 1, "Paste");
    assert.ok(made);
    assert.equal(
      (made.edit.operations[0] as { layer?: string }).layer,
      "layer-1",
    );
  });
});
