import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  alignedEdit,
  markGroups,
  marksEdit,
  printedAlready,
} from "../src/shared/document/align-marks.ts";
import { alongEdit } from "../src/shared/document/along.ts";
import { boxOf } from "../src/shared/document/check.ts";
import { LEFT_OUT } from "../src/shared/document/copied-relations.ts";
import {
  copyOf,
  duplicateEdit,
  pasteEdit,
} from "../src/shared/document/copies.ts";
import { History } from "../src/shared/document/history.ts";
import { laidCopies } from "../src/shared/document/laid-copies.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  type Id,
  type Matrix,
  type Path,
  type Picture,
  type Text as TextObject,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { laidOperations } from "../src/shared/document/pieces.ts";
import { depthMapOf } from "../src/shared/document/plate-passes.ts";
import { copiesAt } from "../src/shared/document/repeat.ts";
import { seriesEdit } from "../src/shared/document/series.ts";
import {
  insertTemplateEdit,
  templateOf,
} from "../src/shared/document/templates.ts";
import type { OutlineFont } from "../src/shared/document/text.ts";
import {
  pickVariantEdit,
  putInVariantEdit,
  startVariantsEdit,
} from "../src/shared/document/variants.ts";

const rect = (id: Id, x: number, fill: string | null): DrawObject => ({
  id,
  kind: "rect",
  name: id,
  transform: [1, 0, 0, 1, x, 60],
  style: { fill, stroke: fill ? null : "#ff0000", strokeWidth: 0.1 },
  process: null,
  width: 60,
  height: 40,
  cornerRadius: 0,
});

const picture = (id: Id, depthFrom?: Id): Picture => ({
  id,
  kind: "image",
  name: id,
  transform: [1, 0, 0, 1, 60, 120],
  style: { fill: null, stroke: null, strokeWidth: 0 },
  process: null,
  width: 50,
  height: 50,
  src: "data:image/png;base64,iVBORw0KGgo=",
  ...(depthFrom ? { depth: { from: depthFrom, method: "local" } } : {}),
});

/** A drawing on the O1 with a layer that prints and one that cuts, and objects on them. */
function drawing(printed: DrawObject[], cut: DrawObject[]): Document {
  return applyAll(createDocument({ width: 330, height: 420, machine: "o1" }), [
    {
      type: "update-layer",
      id: "layer-1",
      patch: { name: "Print", process: "print-and-cut" },
    },
    {
      type: "add-layer",
      index: 1,
      layer: {
        id: "cut",
        name: "Cut",
        visible: true,
        locked: false,
        process: "cut",
        objects: [],
      },
    },
    ...printed.map((object, index) => ({
      type: "add-object" as const,
      layer: "layer-1",
      index,
      object,
    })),
    ...cut.map((object, index) => ({
      type: "add-object" as const,
      layer: "cut",
      index,
      object,
    })),
  ]).document;
}

/** A print of the O1 that the X1 cuts out, with the marks that lay the cut onto it. */
function marked(): Document {
  const document = drawing(
    [rect("rect-1", 60, "#00aa00")],
    [rect("rect-2", 60, null)],
  );
  const marks = marksEdit(document, 0);
  assert.ok(marks.result === "placed");
  return applyAll(document, marks.operations).document;
}

/** The ids of the rectangles among ids. */
const rects = (ids: Iterable<Id>) =>
  [...ids].filter((id) => id.startsWith("rect"));

/** The drawing once the history took a step, which brings each object to where its relations say. */
function committed(
  document: Document,
  made: string | { readonly operations: readonly Operation[] } | null,
): Document {
  assert.ok(made !== null && typeof made !== "string", String(made));
  const history = new History(document);
  const { operations } = made;
  history.commit({ label: "Step", author: { kind: "user" }, operations });
  return history.document;
}

/** The step that puts all of a drawing into another as a template. */
function inserted(
  into: Document,
  source: Document,
  ids: Id[] = [],
  at: { x?: number; y?: number } = {},
) {
  const made = insertTemplateEdit(
    into,
    { name: "Schild", document: templateOf(source, ids) },
    {},
    () => null,
    at,
  );
  assert.ok(typeof made !== "string", made as string);
  return made;
}

/** The middle of the box of an object, to a hundredth of a mm. */
function middle(document: Document, id: Id | undefined): [number, number] {
  const box = boxOf(document.objects[id as Id] as DrawObject);
  assert.ok(box, `${id} has no box`);
  const round = (value: number) => Math.round(value * 100) / 100;
  return [round(box.x + box.width / 2), round(box.y + box.height / 2)];
}

describe("a design copied as a whole", () => {
  const insert = (into: Document, source: Document, ids: Id[] = []) => {
    const made = inserted(into, source, ids);
    return {
      ids: made.ids,
      document: applyAll(into, made.operations).document,
    };
  };

  it("keeps its alignment marks on its own print and cut as a template, whatever ids the drawing has", () => {
    const into = drawing(
      [rect("rect-1", 200, "#0000aa")],
      [rect("rect-2", 200, null)],
    );
    const { document } = insert(into, marked());
    const [marks] = markGroups(document);
    assert.ok(marks);
    assert.deepEqual(marks.frames, ["rect-3", "rect-4"]);
    // The marks as found on the print move the cut of the design, and nothing else.
    const { moved } = alignedEdit(document, marks, [1, 0, 0, 1, 5, 3]);
    assert.deepEqual(rects(moved), ["rect-3", "rect-4"]);
    assert.deepEqual(rects(printedAlready(document)), ["rect-3"]);
  });

  it("has marks no more where a template leaves out what they frame", () => {
    const source = marked();
    const marks = Object.values(source.objects)
      .filter((object) => object.group)
      .map((object) => object.id);
    const { document } = insert(drawing([], []), source, marks);
    assert.equal(Object.keys(document.objects).length, marks.length);
    assert.deepEqual(markGroups(document), []);
  });

  it("keeps its alignment marks on its own print and cut as a variant", () => {
    const source = marked();
    const started = startVariantsEdit(source, [], 2);
    assert.ok(typeof started !== "string");
    const two = applyAll(source, started.operations).document;
    const picked = pickVariantEdit(two, "B");
    assert.ok(typeof picked !== "string");
    const document = applyAll(two, picked.operations).document;
    assert.deepEqual(rects(Object.keys(document.objects)), [
      "rect-3",
      "rect-4",
    ]);
    assert.deepEqual(
      markGroups(document).map((marks) => marks.frames),
      [["rect-3", "rect-4"]],
    );
  });

  it("keeps the depth map of a picture with it, and gives it to no other picture", () => {
    const into = drawing([picture("image-1")], []);
    const source = drawing(
      [picture("image-1"), picture("image-2", "image-1")],
      [],
    );
    const { ids, document } = insert(into, source);
    assert.deepEqual(ids, ["image-2", "image-3"]);
    const mapOf = (id: Id) =>
      depthMapOf(document, document.objects[id] as Picture)?.id;
    assert.equal(mapOf("image-2"), "image-3");
    assert.equal(mapOf("image-1"), undefined);
    // Without its picture it stays a depth map, of none that the drawing has or gets.
    const alone = insert(into, source, ["image-2"]);
    const map = alone.document.objects["image-2"] as Picture;
    assert.deepEqual(map.depth, { from: LEFT_OUT, method: "local" });
    // As a variant, beside its picture and without it.
    const both = startVariantsEdit(source, [], 2);
    const one = startVariantsEdit(source, ["image-2"], 2);
    assert.ok(typeof both !== "string" && typeof one !== "string");
    const beside = applyAll(source, both.operations).document;
    assert.equal((beside.objects["image-4"] as Picture).depth?.from, "image-3");
    const kept = applyAll(source, one.operations).document;
    assert.equal((kept.objects["image-3"] as Picture).depth?.from, "image-1");
  });
});

describe("the marks of the copies of a design", () => {
  const all = (document: Document) => Object.keys(document.objects);
  const SHIFTED: Matrix = [1, 0, 0, 1, 80, 0];
  /** What the marks of a drawing frame, each set of them. */
  const framed = (document: Document) =>
    markGroups(document).map((marks) => rects(marks.frames));

  it("frame each copy, so that the job of the cutter leaves its print out too", () => {
    const document = marked();
    const copies: [string, readonly Operation[] | undefined][] = [
      ["duplicate", duplicateEdit(document, all(document))?.edit.operations],
      ["repeat", copiesAt(document, all(document), [SHIFTED]).operations],
      [
        "laid",
        laidCopies(document, all(document), [SHIFTED], () => "Blank 1")
          .operations,
      ],
    ];
    for (const [name, operations] of copies) {
      const after = committed(document, { operations: operations ?? [] });
      assert.deepEqual(
        framed(after),
        [
          ["rect-1", "rect-2"],
          ["rect-3", "rect-4"],
        ],
        name,
      );
      assert.deepEqual(rects(printedAlready(after)), ["rect-1", "rect-3"]);
    }
  });

  it("stay a group of their own beside each copy laid, of one object too", () => {
    const document = marked();
    const places = [SHIFTED, [1, 0, 0, 1, 0, 150] as Matrix];
    const laid = laidCopies(document, all(document), places, (at) => `B${at}`);
    const groups = (copy: Id[] | undefined) =>
      [
        ...new Set(
          copy?.map((id) => laid.document.objects[id]?.group ?? undefined),
        ),
      ].map((group) => group && laid.document.groups?.[group]?.name);
    assert.deepEqual(laid.copies.map(groups), [
      ["B0", "Alignment marks 1"],
      ["B1", "Alignment marks 2"],
    ]);
    // The print alone with its marks needs no group for itself.
    const marks = markGroups(document)[0]?.objects ?? [];
    const one = laidCopies(document, ["rect-1", ...marks], [SHIFTED], String);
    assert.deepEqual(framed(one.document).at(-1), ["rect-3"]);
    assert.equal(one.document.objects["rect-3"]?.group, undefined);
    // The marks alone are plain shapes of one group.
    const bare = laidCopies(document, marks, [SHIFTED], () => "Rings");
    assert.equal(framed(bare.document).length, 1);
    assert.equal(
      bare.document.groups?.[
        bare.document.objects[bare.copies[0]?.[0] as Id]?.group as Id
      ]?.name,
      "Rings",
    );
  });

  it("give way to one set round all that the plate prints, as a photo wouldn't tell them apart", () => {
    const document = marked();
    const repeated = committed(
      document,
      copiesAt(document, all(document), [SHIFTED]),
    );
    const placed = marksEdit(repeated, 0);
    assert.ok(placed.result === "placed" && placed.again);
    const after = committed(repeated, placed);
    assert.deepEqual(framed(after), [["rect-1", "rect-3", "rect-2", "rect-4"]]);
    // No ring of a copy is left on the print, and the new ones take the ids of the old.
    assert.equal(all(after).length, 4 + 6);
    assert.equal(all(after).filter((id) => /^path-[123]$/.test(id)).length, 3);
    assert.equal(marksEdit(after, 0).result, "kept");
  });

  it("are those of the drawing copied from, not of a group with the same id in the one pasted into", () => {
    const source = marked();
    const copied = copyOf(source, all(source));
    // The other drawing has a set of its own, of the same ids, round one more shape.
    const other = drawing(
      [rect("rect-1", 60, "#0000aa"), rect("rect-3", 140, "#0000aa")],
      [rect("rect-2", 60, null)],
    );
    const placed = marksEdit(other, 0);
    assert.ok(placed.result === "placed");
    const into = committed(other, placed);
    assert.deepEqual(Object.keys(into.groups ?? {}), ["group-1"]);
    const after = committed(into, pasteEdit(into, copied)?.edit ?? null);
    assert.deepEqual(framed(after), [
      ["rect-1", "rect-3", "rect-2"],
      ["rect-4", "rect-5"],
    ]);
  });
});

describe("the depth map of a copied picture", () => {
  const source = () =>
    drawing([picture("image-1"), picture("image-2", "image-1")], []);
  /** The picture whose depth map each depth map is. */
  const maps = (document: Document) =>
    Object.fromEntries(
      Object.values(document.objects).flatMap((object) =>
        object.kind === "image" && object.depth
          ? [[object.id, object.depth.from]]
          : [],
      ),
    );

  it("is the copy of its map, in each way to copy, and the original keeps its own", () => {
    const document = source();
    const both = ["image-1", "image-2"];
    const shift: Matrix = [1, 0, 0, 1, 80, 0];
    const rows = [{ Name: "A" }, { Name: "B" }];
    for (const made of [
      duplicateEdit(document, both)?.edit ?? null,
      copiesAt(document, both, [shift]),
      laidCopies(document, both, [shift], () => "Blank 1"),
      seriesEdit(document, both, rows, () => null),
    ]) {
      assert.deepEqual(maps(committed(document, made)), {
        "image-2": "image-1",
        "image-4": "image-3",
      });
    }
    // Moved as a whole, the design keeps its map; and a map alone is still one of its picture.
    const objects = both.map((id) => document.objects[id] as DrawObject);
    const operations = laidOperations(objects, shift);
    assert.deepEqual(maps(committed(document, { operations })), {
      "image-2": "image-1",
    });
    assert.deepEqual(
      maps(committed(document, copiesAt(document, ["image-2"], [shift]))),
      { "image-2": "image-1", "image-3": "image-1" },
    );
  });

  it("is of no picture once a variant took its picture away", () => {
    const document = source();
    const two = committed(document, startVariantsEdit(document, [], 2));
    // The map of B is made of the picture of A by hand, which goes with A.
    const crossed = applyAll(two, [
      {
        type: "update-object",
        id: "image-4",
        patch: { depth: { from: "image-1", method: "local" } },
      },
    ]).document;
    assert.deepEqual(maps(committed(crossed, pickVariantEdit(crossed, "B"))), {
      "image-4": LEFT_OUT,
    });
    assert.deepEqual(maps(committed(two, pickVariantEdit(two, "B"))), {
      "image-4": "image-3",
    });
  });
});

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

/** A path on the artboard. */
const line = (id: Id, d: string, more: Partial<Path> = {}): Path => ({
  id,
  kind: "path",
  name: id,
  transform: [1, 0, 0, 1, 0, 0],
  style: { fill: null, stroke: "#ff0000", strokeWidth: 0.1 },
  process: null,
  d,
  ...more,
});

describe("what holds to another object, in a template and in variants", () => {
  /** A line whose end is pinned on the corner of a post, and a text along the line. */
  function bound(): Document {
    const text: TextObject = {
      id: "words",
      kind: "text",
      name: "words",
      transform: [1, 0, 0, 1, 0, 0],
      style: { fill: "#000000", stroke: null, strokeWidth: 0 },
      process: null,
      text: "WAVE",
      fontFamily: "Boxes",
      fontSize: 10,
      d: "M0 0 L1 0",
    };
    const plain = drawing(
      [
        line("post", "M100 100 H120 V120 H100 Z"),
        line("line", "M20 40 L90 90", {
          constraints: [
            {
              kind: "pin",
              from: 1,
              at: [90, 90],
              on: { id: "post", point: 0 },
              offset: [-10, -10],
            },
          ],
        }),
        text,
      ],
      [],
    );
    const along = alongEdit(plain, "words", { id: "line", at: 0.5 }, font);
    assert.ok(typeof along !== "string");
    return applyAll(plain, along.operations).document;
  }
  /** What the end of a line is pinned on, or where. */
  const pin = (document: Document, id: Id | undefined) => {
    const [first] = (document.objects[id as Id] as Path).constraints ?? [];
    assert.ok(first?.kind === "pin");
    return first.on?.id ?? null;
  };
  const along = (document: Document, id: Id | undefined) =>
    (document.objects[id as Id] as TextObject).along?.id ?? null;

  it("holds to the copy of that object in a template", () => {
    const source = bound();
    const empty = drawing([line("path-1", "M0 0 H5 V5 Z")], []);
    const made = inserted(empty, source, [], { x: 150 });
    const [post, bar, words] = made.ids;
    const after = committed(empty, made);
    assert.equal(pin(after, bar), post);
    assert.equal(along(after, words), bar);
    // Moved with its post, the line has the same length as before.
    assert.deepEqual(middle(after, bar), [185, 65]);
  });

  it("stays where it stands in a template without that object", () => {
    const source = bound();
    const kept = templateOf(source, ["line"]);
    assert.equal(pin(kept, "line"), null);
    const words = templateOf(source, ["words"]).objects.words as TextObject;
    assert.equal("along" in words, false);
    assert.deepEqual(
      middle(templateOf(source, ["words"]), "words"),
      middle(source, "words"),
    );
    // Its outline starts at its own corner, where new words are drawn too.
    const corner = boxOf({ ...words, transform: [1, 0, 0, 1, 0, 0] });
    assert.ok(corner && Math.abs(corner.x) < 1e-3 && Math.abs(corner.y) < 1e-3);
  });

  it("takes no radius of an object with the same id in the drawing that the template goes into", () => {
    const source = applyAll(bound(), [
      { type: "update-object", id: "words", patch: { along: undefined } },
      {
        type: "update-object",
        id: "words",
        patch: { arc: 30, arcFrom: { id: "post" } },
      },
    ]).document;
    const radius = (ids: Id[]) => {
      const into = drawing([line("post", "M0 0 H5 V5 Z")], []);
      const made = inserted(into, source, ids);
      const after = applyAll(into, made.operations).document;
      return (after.objects[made.ids.at(-1) as Id] as TextObject).arcFrom?.id;
    };
    assert.equal(radius([]), "path-1");
    assert.equal(radius(["words"]), undefined);
  });

  it("holds to the copy of that object in a variant, and lets go of one that goes", () => {
    const source = bound();
    const started = startVariantsEdit(source, [], 2);
    assert.ok(typeof started !== "string");
    const [post, bar, words] = started.variants[1]?.ids ?? [];
    const two = committed(source, started);
    assert.equal(pin(two, bar), post);
    assert.deepEqual(middle(two, bar), [55 + 350, 65]);
    const picked = committed(two, pickVariantEdit(two, "B"));
    assert.equal(pin(picked, bar), post);
    assert.equal(along(picked, words), bar);
    assert.deepEqual(middle(picked, bar), [55, 65]);
    // Put along the line of A by hand, the text of B stays where it stands as A goes.
    const crossed = applyAll(two, [
      {
        type: "update-object",
        id: words as Id,
        patch: { along: { id: "line", at: 0.5 } },
      },
    ]).document;
    const loose = applyAll(
      crossed,
      (pickVariantEdit(crossed, "B") as { operations: Operation[] }).operations,
    ).document;
    assert.equal(along(loose, words), null);
    const [before, now] = [middle(crossed, words), middle(loose, words)];
    assert.ok(Math.abs(before[0] - 350 - now[0]) < 0.011);
    assert.ok(Math.abs(before[1] - now[1]) < 0.011);
  });

  it("goes into the place of a variant without the object that it held to, and with one there", () => {
    const document = drawing(
      [
        rect("plaque", 60, "#00aa00"),
        {
          ...rect("label", 80, "#0000aa"),
          width: 20,
          centres: { id: "plaque" },
        } as DrawObject,
      ],
      [],
    );
    const alone = committed(
      document,
      putInVariantEdit(document, ["label"], "B"),
    );
    assert.equal(alone.objects.label?.centres, undefined);
    assert.deepEqual(middle(alone, "label"), [90 + 350, 80]);
    const both = committed(
      document,
      putInVariantEdit(document, ["label", "plaque"], "B"),
    );
    assert.equal(both.objects.label?.centres?.id, "plaque");
    assert.deepEqual(middle(both, "label"), [90 + 350, 80]);
    // Drawn on the plaque of B, it stays there once it is of B itself.
    const there = committed(alone, {
      operations: [
        ...putInVariantEdit(document, ["plaque"], "B").operations,
        {
          type: "update-object",
          id: "label",
          patch: { variant: undefined, centres: { id: "plaque" } },
        },
      ],
    });
    const still = committed(there, putInVariantEdit(there, ["label"], "B"));
    assert.equal(still.objects.label?.centres?.id, "plaque");
    assert.deepEqual(middle(still, "label"), [90 + 350, 80]);
  });
});
