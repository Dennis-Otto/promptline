import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { boxOf, checkDocument } from "../src/shared/document/check.ts";
import { packProject, unpackProject } from "../src/shared/document/file.ts";
import {
  createDocument,
  type Document,
  DocumentError,
  type DrawObject,
  type Id,
  MAX_PLATE_NAME,
  MAX_PLATES,
  PLATE_SPACE,
  plateCorner,
  plateNameOf,
  plateNamesProblem,
  plateSpaces,
  platesProblem,
  platesSize,
  tidyPlateName,
  withOnly,
  withoutHelpers,
} from "../src/shared/document/model.ts";
import { nestEdit } from "../src/shared/document/nest.ts";
import {
  apply,
  applyAll,
  type Operation,
} from "../src/shared/document/operations.ts";
import {
  addPlateEdit,
  looseParts,
  movedBy,
  type Nest,
  type NestSteps,
  namePlateEdit,
  nestParts,
  plateAt,
  plateDocument,
  plateLeft,
  plateMiddle,
  plateNestEdit,
  plateNestSteps,
  plateObjects,
  plateOf,
  plateSummaries,
  platesOf,
  plateTop,
  removePlateEdit,
} from "../src/shared/document/plates.ts";
import {
  cover,
  type NestTry,
  rasterOf,
  shapeNestEdit,
  shapeNestSteps,
  sheetOf,
  takenOf,
} from "../src/shared/document/shape-nest.ts";
import { startVariantsEdit } from "../src/shared/document/variants.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

/** A square of a side at a place, cut. */
function square(id: Id, x: number, y: number, side: number): DrawObject {
  return {
    id,
    kind: "rect",
    name: id,
    transform: [1, 0, 0, 1, x, y],
    style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
    process: null,
    width: side,
    height: side,
    cornerRadius: 0,
  } as DrawObject;
}

/** A document of an artboard of 100 × 100 mm with squares, and as many plates as asked. */
function board(squares: DrawObject[], plates = 1): Document {
  const welcome = welcomeDocument();
  const layer = welcome.layers[0]?.id as string;
  return applyAll(welcome, [
    { type: "set-artboard", artboard: { width: 100, height: 100 } },
    // Nothing of the welcome, only the squares.
    ...Object.keys(welcome.objects).map(
      (id) => ({ type: "remove-object", id }) as Operation,
    ),
    ...squares.map(
      (object, index) =>
        ({ type: "add-object", layer, index, object }) as Operation,
    ),
    ...(plates > 1 ? [{ type: "set-plates", plates } as Operation] : []),
  ]).document;
}

const STRIDE = 100 + PLATE_SPACE;

/** The box nesting of the window, its gap 2 mm. */
const byBoxes = (
  document: Document,
  ids: readonly Id[],
  _at?: number,
  _around?: readonly Id[],
) => nestEdit(document, ids, (object) => boxOf(object), 2, false, false);

describe("the middle of the design on a plate", () => {
  it("is the middle of the box around what the laser makes there, on the plate", () => {
    // Two squares on the second plate, the fourth plate under the first.
    const drawing = board(
      [
        square("left", STRIDE + 10, 10, 20),
        square("right", STRIDE + 50, 40, 20),
        square("below", 30, 100 + 2 * PLATE_SPACE + 30, 10),
        { ...square("guide", STRIDE + 90, 90, 5), helper: true } as DrawObject,
      ],
      4,
    );
    assert.deepEqual(plateMiddle(drawing, 1), [40, 35]);
    assert.deepEqual(plateMiddle(drawing, 3), [35, 35]);
    // An empty plate has none, nor one whose objects are hidden.
    assert.equal(plateMiddle(drawing, 2), null);
    const layer = drawing.layers[0]?.id as string;
    const hidden = applyAll(drawing, [
      { type: "update-layer", id: layer, patch: { visible: false } },
    ]).document;
    assert.equal(plateMiddle(hidden, 1), null);
  });
});

describe("the plates of a drawing", () => {
  it("are a whole number from 1 to 50, which the document keeps without one", () => {
    assert.equal(platesProblem(1), null);
    assert.equal(platesProblem(MAX_PLATES), null);
    for (const wrong of [0, MAX_PLATES + 1, 1.5, "2", null]) {
      assert.match(platesProblem(wrong) ?? "", /whole number from 1 to 50/);
    }
    const two = apply(board([]), { type: "set-plates", plates: 2 });
    assert.equal(two.document.plates, 2);
    assert.deepEqual(two.inverse, { type: "set-plates", plates: 1 });
    const one = apply(two.document, { type: "set-plates", plates: 1 });
    assert.equal("plates" in one.document, false);
    assert.deepEqual(one.inverse, { type: "set-plates", plates: 2 });
    assert.throws(
      () => apply(board([]), { type: "set-plates", plates: 0 }),
      DocumentError,
    );
  });

  it("go into the file and come out of it again", () => {
    const three = board([], 3);
    assert.equal(unpackProject(packProject(three, "1.4.0")).plates, 3);
    assert.equal(
      unpackProject(packProject(board([]), "1.4.0")).plates,
      undefined,
    );
  });

  it("lie in rows of three, each taking half of the space around it", () => {
    const three = board([], 3);
    assert.equal(platesOf(board([])), 1);
    assert.equal(platesOf(three), 3);
    assert.equal(plateLeft(three, 2), 2 * STRIDE);
    assert.equal(plateTop(three, 2), 0);
    assert.equal(plateAt(three, -50, -50), 0);
    assert.equal(plateAt(three, 100 + PLATE_SPACE / 2 - 0.01, 50), 0);
    assert.equal(plateAt(three, 100 + PLATE_SPACE / 2, 50), 1);
    assert.equal(plateAt(three, 2 * STRIDE + 50, 50), 2);
    // Past the last plate is the last plate, and one plate takes everything.
    assert.equal(plateAt(three, 10 * STRIDE, 500), 2);
    assert.equal(plateAt(board([]), 10 * STRIDE, 500), 0);
    // The fourth begins the next row, under the first, the space between the rows
    // twice that beside them on a small board; the empty places after the last plate
    // in its row are the last plate's.
    const four = board([], 4);
    assert.equal(plateLeft(four, 3), 0);
    assert.equal(plateTop(four, 3), 100 + 2 * PLATE_SPACE);
    assert.equal(plateAt(four, 50, 100 + PLATE_SPACE - 0.01), 0);
    assert.equal(plateAt(four, 50, 100 + PLATE_SPACE), 3);
    assert.equal(plateAt(four, 2 * STRIDE + 50, 150), 3);
    assert.equal(plateAt(four, 2 * STRIDE + 50, 50), 2);
    assert.deepEqual(platesSize(four.artboard, 4), {
      width: 3 * STRIDE - PLATE_SPACE,
      height: 2 * 100 + 2 * PLATE_SPACE,
    });
    assert.deepEqual(platesSize(four.artboard, 2), {
      width: 2 * STRIDE - PLATE_SPACE,
      height: 100,
    });
    // On the bed of an X1 the spaces grow with the plate, to round millimetres: a
    // tenth of its width beside, a fifth of its height under.
    assert.deepEqual(plateSpaces({ width: 430, height: 390 }), {
      across: 45,
      down: 80,
    });
    assert.deepEqual(plateCorner({ width: 430, height: 390 }, 4), [475, 470]);
  });

  it("hold the objects whose middle lies on them, a text without letters by its origin", () => {
    const three = board(
      [
        square("a", 10, 10, 20),
        // Its middle lies on the second plate, though it starts on the first.
        square("b", 90, 10, 40),
        square("c", 2 * STRIDE + 10, 10, 20),
      ],
      3,
    );
    assert.deepEqual(plateObjects(three, 0), ["a"]);
    assert.deepEqual(plateObjects(three, 1), ["b"]);
    assert.deepEqual(plateObjects(three, 2), ["c"]);
    assert.equal(plateOf(three, "gone"), 0);
    // A draft B beside the artboard is a choice, on no plate; a draft A is on the first.
    const drafts = applyAll(three, [
      { type: "update-object", id: "b", patch: { variant: "B" } },
      { type: "update-object", id: "a", patch: { variant: "A" } },
    ]).document;
    assert.deepEqual(plateObjects(drafts, 1), []);
    assert.deepEqual(plateObjects(drafts, 0), ["a"]);
    const text = applyAll(three, [
      {
        type: "add-object",
        layer: three.layers[0]?.id as string,
        index: 0,
        object: {
          id: "words",
          kind: "text",
          name: "words",
          transform: [1, 0, 0, 1, STRIDE + 5, 5],
          style: { fill: "#000000", stroke: null, strokeWidth: 0 },
          process: null,
          text: "Hi",
          fontFamily: "Inter",
          fontSize: 5,
        } as DrawObject,
      },
    ]).document;
    assert.equal(plateOf(text, "words"), 1);
  });

  it("each make a document alone, moved onto the artboard, the photo of the bed with the first only", () => {
    const bed = { shown: true, kept: false, zone: [] };
    const drawing = applyAll(
      board([square("a", 10, 10, 20), square("c", 2 * STRIDE + 10, 30, 20)], 3),
      [{ type: "set-bed", bed } as Operation],
    ).document;
    const first = plateDocument(drawing, 0);
    assert.deepEqual(Object.keys(first.objects), ["a"]);
    assert.deepEqual(first.bed, bed);
    assert.equal("plates" in first, false);
    const third = plateDocument(drawing, 2);
    assert.deepEqual(Object.keys(third.objects), ["c"]);
    assert.deepEqual(third.objects.c?.transform, [1, 0, 0, 1, 10, 30]);
    assert.equal("bed" in third, false);
    assert.equal(
      "bed" in plateDocument(board([square("a", 1, 1, 1)]), 0),
      false,
    );
    // An object that isn't there moves nowhere.
    assert.deepEqual(movedBy(drawing, ["gone"], 5, 0), []);
  });

  it("keeps an object of the id __proto__ as an object of its own, on its plate and alone", () => {
    // No operation adds one, but a record may hold it as an own key.
    const drawing = board([square("a", 10, 10, 20), square("b", 40, 10, 5)]);
    const objects = { ...drawing.objects };
    Object.defineProperty(objects, "__proto__", {
      value: { ...square("__proto__", 60, 10, 5), helper: true },
      writable: true,
      enumerable: true,
      configurable: true,
    });
    const layer = drawing.layers[0] as Document["layers"][number];
    const odd = {
      ...drawing,
      layers: [
        { ...layer, objects: [...layer.objects, "__proto__"] },
        ...drawing.layers.slice(1),
      ],
      objects,
    } as Document;
    for (const made of [
      plateDocument(odd, 0).objects,
      withOnly(odd, ["__proto__", "a"]).objects,
    ]) {
      assert.ok(Object.hasOwn(made, "__proto__"));
      assert.equal(Object.getPrototypeOf(made), Object.prototype);
    }
    assert.deepEqual(Object.keys(withOnly(odd, ["__proto__", "a"]).objects), [
      "a",
      "__proto__",
    ]);
    // A helper goes, whatever its id; the others stay, in their order.
    const plain = withoutHelpers({
      ...odd,
      objects: {
        ...objects,
        b: { ...(objects.b as DrawObject), helper: true },
      },
    });
    assert.deepEqual(Object.keys(plain.objects), ["a"]);
    const kept = { ...objects };
    Object.defineProperty(kept, "__proto__", {
      value: square("__proto__", 60, 10, 5),
      writable: true,
      enumerable: true,
      configurable: true,
    });
    const shown = withoutHelpers({
      ...odd,
      objects: { ...kept, b: { ...(kept.b as DrawObject), helper: true } },
    });
    assert.deepEqual(Object.keys(shown.objects), ["a", "__proto__"]);
    assert.equal(Object.getPrototypeOf(shown.objects), Object.prototype);
  });

  it("each make the document that moving its objects by steps would make, once for each document", () => {
    // A square with formulas of its place and its size, another, and a square on the
    // second plate.
    const placed = {
      ...square("a", 10, 10, 20),
      formulas: { x: "10", y: "10", w: "20" },
    } as DrawObject;
    const drawing = board(
      [placed, square("b", 40, 10, 5), square("c", STRIDE + 5, 5, 5)],
      2,
    );
    const ids = plateObjects(drawing, 0);
    const bySteps = applyAll(
      { ...drawing, layers: drawing.layers, objects: drawing.objects },
      movedBy(drawing, ids, -plateLeft(drawing, 0), -plateTop(drawing, 0)),
    ).document;
    const first = plateDocument(drawing, 0);
    assert.deepEqual(Object.keys(first.objects), ["a", "b"]);
    for (const id of ids) {
      assert.deepEqual(first.objects[id], bySteps.objects[id]);
    }
    assert.deepEqual(first.objects.a?.formulas, { w: "20" });
    // The same document and plate give the same document again.
    assert.equal(plateDocument(drawing, 0), first);
    // A step on another plate leaves this one as it was made: all it is made of is the same.
    const later = applyAll(drawing, [
      { type: "update-object", id: "c", patch: { name: "Moved" } },
    ]).document;
    assert.equal(plateDocument(later, 0), first);
    // A step on this plate makes it anew, each object that stayed the same object moved.
    const renamed = applyAll(later, [
      { type: "update-object", id: "b", patch: { name: "Renamed" } },
    ]).document;
    const again = plateDocument(renamed, 0);
    assert.notEqual(again, first);
    assert.equal(again.objects.a, first.objects.a);
    assert.equal(again.objects.b?.name, "Renamed");
    // So does a step of a layer, of the order of the objects or of the drawing's fields.
    const steps: Operation[][] = [
      [{ type: "update-layer", id: "layer-1", patch: { name: "Cuts" } }],
      [{ type: "move-object", id: "b", layer: "layer-1", index: 0 }],
      [{ type: "move-object", id: "b", layer: "engrave", index: 0 }],
      [{ type: "set-artboard", artboard: { width: 100, height: 90 } }],
    ];
    for (const operations of steps) {
      const changed = plateDocument(applyAll(drawing, operations).document, 0);
      assert.notEqual(changed, first);
      assert.deepEqual(
        changed,
        plateDocument(
          applyAll(structuredClone(drawing), operations).document,
          0,
        ),
      );
    }
    // The few asked for last of each plate are kept, the drawing's and those of its steps.
    const named = (name: string) =>
      plateDocument(
        applyAll(drawing, [
          { type: "update-layer", id: "layer-1", patch: { name } },
        ]).document,
        0,
      );
    const one = named("One");
    assert.equal(named("One"), one);
    for (const name of ["Two", "Three", "Four"]) {
      named(name);
    }
    assert.equal(named("One"), one);
    for (const name of ["Five", "Six", "Seven", "Eight"]) {
      named(name);
    }
    assert.notEqual(named("One"), one);
    assert.deepEqual(named("One"), one);
    // Once the plates lie elsewhere, the objects are moved anew.
    const second = plateDocument(drawing, 1);
    assert.deepEqual(second.objects.c?.transform, [1, 0, 0, 1, 5, 5]);
    const narrower = applyAll(drawing, [
      { type: "set-artboard", artboard: { width: 90, height: 100 } },
    ]).document;
    const moved = plateDocument(narrower, 1);
    assert.notEqual(moved.objects.c, second.objects.c);
    assert.deepEqual(moved.objects.c?.transform, [1, 0, 0, 1, 15, 5]);
    // The objects of each plate, as a list of its own for each caller.
    const list = plateObjects(drawing, 0);
    list.push("added");
    assert.deepEqual(plateObjects(drawing, 0), ["a", "b"]);
    assert.deepEqual(plateObjects(drawing, 5), []);
  });

  it("tell how many objects each holds and how long the laser runs it", () => {
    const drawing = board(
      [
        square("a", 10, 10, 20),
        square("b", 20, 40, 20),
        square("c", STRIDE, 0, 5),
      ],
      3,
    );
    const all = plateSummaries(drawing);
    assert.deepEqual(
      all.map(({ at, objects }) => [at, objects]),
      [
        [0, 2],
        [1, 1],
        [2, 0],
      ],
    );
    assert.ok((all[0]?.seconds ?? 0) > (all[1]?.seconds ?? 0));
    assert.equal(all[2]?.seconds, 0);
    // The same document, the same answer, counted once.
    assert.equal(plateSummaries(drawing), all);
  });

  it("grow by one at the end, up to 50", () => {
    assert.deepEqual(addPlateEdit(board([])), {
      label: "Add plate 2",
      operations: [{ type: "set-plates", plates: 2 }],
    });
    assert.equal(addPlateEdit(board([], MAX_PLATES)), null);
  });

  it("lose an empty plate, those after it moving one place to the left", () => {
    const drawing = board(
      [square("a", 10, 10, 20), square("c", 2 * STRIDE + 10, 10, 20)],
      3,
    );
    const edit = removePlateEdit(drawing, 1);
    assert.equal(edit?.label, "Remove plate 2");
    const after = applyAll(drawing, edit?.operations ?? []).document;
    assert.equal(after.plates, 2);
    assert.deepEqual(after.objects.c?.transform, [1, 0, 0, 1, STRIDE + 10, 10]);
    assert.deepEqual(after.objects.a?.transform, [1, 0, 0, 1, 10, 10]);
    // Not a plate that holds something, not the only one, not one that isn't there.
    assert.equal(removePlateEdit(drawing, 0), null);
    assert.equal(removePlateEdit(board([]), 0), null);
    for (const at of [-1, 3, 0.5]) {
      assert.equal(removePlateEdit(board([], 3), at), null);
    }
    // The last plate, with nothing after it.
    assert.equal(
      applyAll(drawing, removePlateEdit(board([], 3), 2)?.operations ?? [])
        .document.plates,
      2,
    );
  });
});

describe("the plates of a large drawing", () => {
  it("are counted again after a step in a small part of the time of the first count", () => {
    // 3000 paths of 40 corners each, over four plates, each outline of its own, as
    // no other test reads them before.
    const seed = Math.random();
    const paths = Array.from({ length: 3000 }, (_, index) => {
      const corners = Array.from({ length: 40 }, (_, at) => {
        const turn = (at / 40) * 2 * Math.PI;
        const radius = 4 + ((index * 7 + at * 3 + seed) % 2);
        return `${at === 0 ? "M" : "L"}${(5 + radius * Math.cos(turn)).toFixed(3)} ${(5 + radius * Math.sin(turn)).toFixed(3)}`;
      });
      return {
        id: `p${index}`,
        kind: "path",
        name: `p${index}`,
        transform: [
          1,
          0,
          0,
          1,
          (plateCorner({ width: 100, height: 100 }, index % 4)[0] as number) +
            (index % 9) * 10,
          (plateCorner({ width: 100, height: 100 }, index % 4)[1] as number) +
            (Math.floor(index / 36) % 9) * 10,
        ],
        style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
        process: null,
        d: `${corners.join(" ")} Z`,
      } as DrawObject;
    });
    const drawing = board(paths, 4);
    // The first count reads each outline.
    const started = performance.now();
    plateSummaries(drawing);
    const cold = performance.now() - started;
    // After a step, the quickest of two counts, as a busy computer slows one now and
    // then; each count of a new document, as a step makes.
    const warm = Math.min(
      ...[1, 2].map((moved) => {
        const next = applyAll(drawing, [
          {
            type: "update-object",
            id: "p0",
            patch: { transform: [1, 0, 0, 1, moved, 0] },
          },
        ]).document;
        const begun = performance.now();
        plateSummaries(next);
        return performance.now() - begun;
      }),
    );
    // Measured against the first count on the same computer at the same time, so that a
    // load that slows both doesn't fail it: before, each count read every outline
    // again, as long as the first.
    assert.ok(
      warm < cold / 3,
      `a count after a step took ${warm.toFixed(1)} ms, the first ${cold.toFixed(1)} ms`,
    );
    assert.deepEqual(
      plateSummaries(drawing).map((plate) => plate.objects),
      [750, 750, 750, 750],
    );
  });
});

describe("the names of the plates", () => {
  it("are names on one line of at most 40 characters, a list no longer than the plates may be", () => {
    assert.equal(plateNamesProblem([]), null);
    assert.equal(
      plateNamesProblem(["", "Oak", "x".repeat(MAX_PLATE_NAME)]),
      null,
    );
    for (const wrong of [
      null,
      "Oak",
      [1],
      ["x".repeat(MAX_PLATE_NAME + 1)],
      [" Oak"],
      ["Oak\nAsh"],
      ["Oak  Ash"],
      Array.from({ length: MAX_PLATES + 1 }, () => ""),
    ]) {
      assert.match(plateNamesProblem(wrong) ?? "", /at most 50 names/);
    }
    assert.equal(tidyPlateName("  Oak \n\t Ash\u0007 "), "Oak Ash");
    assert.equal(tidyPlateName(`${"x".repeat(39)} y`), "x".repeat(39));
    assert.equal(tidyPlateName("   "), "");
    // An emoji that the name has no room for goes whole, never by half.
    assert.equal(tidyPlateName(`${"x".repeat(39)}😀`), "x".repeat(39));
    assert.equal(tidyPlateName(`${"x".repeat(38)}😀`), `${"x".repeat(38)}😀`);
  });

  it("go with a step of the plates, which undo takes back, and those of plates that go with them", () => {
    const three = board([], 3);
    const named = apply(three, {
      type: "set-plates",
      plates: 3,
      names: ["Oak", "", "Ash", ""],
    });
    // Names past the plates, and empty ones at the end, stay out.
    assert.deepEqual(named.document.plateNames, ["Oak", "", "Ash"]);
    assert.deepEqual(named.inverse, {
      type: "set-plates",
      plates: 3,
      names: [],
    });
    assert.equal(plateNameOf(named.document, 0), "Oak");
    assert.equal(plateNameOf(named.document, 1), "");
    assert.equal(plateNameOf(three, 0), "");
    const back = apply(named.document, named.inverse);
    assert.equal("plateNames" in back.document, false);
    // Fewer plates without names given: those of the plates that go go.
    const two = apply(named.document, { type: "set-plates", plates: 2 });
    assert.deepEqual(two.document.plateNames, ["Oak"]);
    assert.deepEqual(two.inverse, {
      type: "set-plates",
      plates: 3,
      names: ["Oak", "", "Ash"],
    });
    assert.deepEqual(apply(two.document, two.inverse).document.plateNames, [
      "Oak",
      "",
      "Ash",
    ]);
    // One plate may have a name too.
    const one = apply(board([]), {
      type: "set-plates",
      plates: 1,
      names: ["Oak"],
    });
    assert.equal("plates" in one.document, false);
    assert.deepEqual(one.document.plateNames, ["Oak"]);
    assert.throws(
      () => apply(three, { type: "set-plates", plates: 3, names: [" x"] }),
      /The plates are wrong: they are a list of at most 50 names/,
    );
  });

  it("are given and taken away by a step, the name tidied, but not one that is there", () => {
    const three = board([], 3);
    const edit = namePlateEdit(three, 1, "  Oak\n  for Anna ");
    assert.deepEqual(edit, {
      label: "Name plate 2",
      operations: [
        { type: "set-plates", plates: 3, names: ["", "Oak for Anna", ""] },
      ],
    });
    const named = applyAll(three, edit?.operations ?? []).document;
    assert.deepEqual(named.plateNames, ["", "Oak for Anna"]);
    assert.equal(namePlateEdit(named, 1, "Oak for Anna"), null);
    for (const at of [-1, 3, 0.5]) {
      assert.equal(namePlateEdit(three, at, "Oak"), null);
    }
    const away = namePlateEdit(named, 1, " ");
    assert.equal(away?.label, "Take the name of plate 2");
    assert.equal(
      "plateNames" in applyAll(named, away?.operations ?? []).document,
      false,
    );
    assert.deepEqual(
      plateSummaries(named).map((plate) => plate.name),
      ["", "Oak for Anna", ""],
    );
  });

  it("move along with their plates as one goes, and stay out of a plate alone", () => {
    const drawing = applyAll(board([square("c", 2 * STRIDE + 10, 10, 20)], 3), [
      { type: "set-plates", plates: 3, names: ["Oak", "Spare", "Ash"] },
    ]).document;
    const after = applyAll(
      drawing,
      removePlateEdit(drawing, 1)?.operations ?? [],
    ).document;
    assert.equal(after.plates, 2);
    assert.deepEqual(after.plateNames, ["Oak", "Ash"]);
    assert.equal("plateNames" in plateDocument(drawing, 2), false);
    assert.equal("plates" in plateDocument(drawing, 2), false);
  });

  it("go into the file and come out of it again, and wrong ones only go", () => {
    const named = applyAll(board([], 3), [
      { type: "set-plates", plates: 3, names: ["", "Oak"] },
    ]).document;
    const again = unpackProject(packProject(named, "1.11.0"));
    assert.equal(again.plates, 3);
    assert.deepEqual(again.plateNames, ["", "Oak"]);
    const one = applyAll(board([]), [
      { type: "set-plates", plates: 1, names: ["Oak"] },
    ]).document;
    assert.deepEqual(unpackProject(packProject(one, "1.11.0")).plateNames, [
      "Oak",
    ]);
    const wrong = unpackProject(
      packProject({ ...named, plateNames: ["Oak\nAsh"] } as Document, "1.11.0"),
    );
    assert.equal(wrong.plates, 3);
    assert.equal("plateNames" in wrong, false);
  });
});

describe("nesting onto plates", () => {
  it("lays what doesn't fit on the first plate onto as many more as it takes", () => {
    // Five squares of 45 mm: four fit on a plate of 100 mm, the fifth takes a second.
    const drawing = board(
      Array.from({ length: 5 }, (_, at) =>
        square(`s${at}`, 300 + at * 50, 300, 45),
      ),
    );
    const edit = plateNestEdit(
      drawing,
      Object.keys(drawing.objects).map((id) => [id]),
      byBoxes,
    );
    assert.equal(edit?.plates, 2);
    assert.equal(edit?.left, 0);
    assert.equal(edit?.turned, 0);
    assert.equal(edit?.label, "Nest 5 part(s) onto 2 plates");
    const after = applyAll(drawing, edit?.operations ?? []).document;
    assert.equal(after.plates, 2);
    assert.equal(plateObjects(after, 0).length, 4);
    assert.equal(plateObjects(after, 1).length, 1);
    // The one on the second plate lies at its top left, as on an artboard of its own.
    const [moved] = plateObjects(after, 1);
    const box = boxOf(after.objects[moved as string] as DrawObject);
    assert.deepEqual([box?.x, box?.y], [STRIDE, 0]);
  });

  it("keeps the plates where all fits on the first, and leaves what no plate takes", () => {
    const drawing = board(
      [square("a", 300, 0, 10), square("huge", 300, 50, 150)],
      2,
    );
    const edit = plateNestEdit(drawing, [["a"], ["huge"]], byBoxes);
    assert.equal(edit?.plates, 2);
    assert.equal(edit?.left, 1);
    assert.equal(edit?.label, "Nest 2 part(s) onto 2 plates");
    assert.equal(
      edit?.operations.some((operation) => operation.type === "set-plates"),
      false,
    );
    const single = plateNestEdit(
      board([square("a", 300, 0, 10)]),
      [["a"]],
      byBoxes,
    );
    assert.equal(single?.label, "Nest 1 part(s)");
    assert.equal(plateNestEdit(drawing, [], byBoxes), null);
  });

  it("passes a plate that what lies on it fills, and lays each plate as an artboard of its own", () => {
    // The first plate is full of a square that stays; a nesting that sees it lays nothing
    // there, and the part goes onto the second plate.
    const drawing = board([
      square("full", 0, 0, 100),
      square("part", 400, 0, 30),
    ]);
    const seen: { at: number; ids: string[]; around: string[] }[] = [];
    const aware: Nest = (view, ids, at, around) => {
      seen.push({
        at,
        ids: Object.keys(view.objects).sort(),
        around: [...around],
      });
      return around.includes("full")
        ? { operations: [], left: ids.length, turned: 0 }
        : byBoxes(view, ids, at, around);
    };
    const edit = plateNestEdit(drawing, [["part"]], aware);
    assert.deepEqual(seen, [
      { at: 0, ids: ["full", "part"], around: ["full"] },
      { at: 1, ids: ["part"], around: [] },
    ]);
    assert.equal(edit?.plates, 2);
    const after = applyAll(drawing, edit?.operations ?? []).document;
    assert.deepEqual(plateObjects(after, 1), ["part"]);
    // A nesting that lays nothing, nowhere, leaves all where it is.
    const none = plateNestEdit(drawing, [["part"]], () => null);
    assert.equal(none?.left, 1);
    assert.deepEqual(none?.operations, []);
  });

  it("moves only what the nesting laid, a group as one, and counts the turns", () => {
    const drawing = board([square("a", 300, 0, 10), square("b", 320, 0, 10)]);
    const turning: Nest = (view, ids, at) => {
      const nested = byBoxes(view, ids, at, []);
      return nested
        ? {
            ...nested,
            turned: 1,
            // A step for an object it didn't lay is no part of the plate.
            operations: [
              ...nested.operations,
              { type: "set-guides", guides: [] } as Operation,
            ],
          }
        : null;
    };
    const edit = plateNestEdit(drawing, [["a", "b"]], turning);
    assert.equal(edit?.turned, 1);
    assert.equal(edit?.left, 0);
    const after = applyAll(drawing, edit?.operations ?? []).document;
    assert.deepEqual(plateObjects(after, 0).sort(), ["a", "b"]);
  });
});

describe("plates beside the rest of the drawing", () => {
  it("check each object on its own plate, and the material of the camera on the first", () => {
    const zone = [
      [
        [0, 0],
        [50, 0],
        [50, 50],
        [0, 50],
      ] as [number, number][],
    ];
    const drawing = applyAll(
      board(
        [
          square("first", 10, 10, 20),
          square("second", STRIDE + 60, 60, 30),
          // Across the edge of the second plate, into the space between.
          square("across", 2 * STRIDE - 15, 10, 20),
        ],
        3,
      ),
      [
        {
          type: "set-bed",
          bed: { shown: true, kept: false, zone },
        } as Operation,
      ],
    ).document;
    const findings = checkDocument(drawing);
    const of = (kind: string) =>
      findings.find((finding) => finding.kind === kind)?.ids ?? [];
    assert.deepEqual(of("outside"), ["across"]);
    // The second plate is fresh material: its square lies off the zone of the first, but
    // nothing says so.
    assert.deepEqual(of("off-material"), []);
    const off = applyAll(drawing, [
      {
        type: "update-object",
        id: "first",
        patch: { transform: [1, 0, 0, 1, 40, 40] },
      },
    ]).document;
    assert.deepEqual(
      checkDocument(off).find((finding) => finding.kind === "off-material")
        ?.ids,
      ["first"],
    );
  });

  it("move an object across without its formula of x, which would put it back", () => {
    const drawing = applyAll(
      board([square("a", 0, 0, 10), square("b", 0, 20, 10)]),
      [
        {
          type: "update-object",
          id: "a",
          patch: { formulas: { x: "10", y: "5" } },
        },
      ],
    ).document;
    const [a, b] = movedBy(drawing, ["a", "b"], STRIDE, 140) as Extract<
      Operation,
      { type: "update-object" }
    >[];
    assert.deepEqual(a?.patch, {
      transform: [1, 0, 0, 1, STRIDE, 140],
      formulas: {},
    });
    assert.deepEqual(b?.patch, { transform: [1, 0, 0, 1, STRIDE, 160] });
  });

  it("aren't added while variants lie where they would, and variants want one plate", () => {
    const drawing = board([square("a", 10, 10, 20)]);
    const started = startVariantsEdit(drawing, [], 2);
    assert.notEqual(typeof started, "string");
    const drafts = applyAll(
      drawing,
      (started as { operations: Operation[] }).operations,
    ).document;
    assert.equal(addPlateEdit(drafts), null);
    // A nesting keeps to the one plate while the drafts lie beside it.
    const big = applyAll(drafts, [
      {
        type: "add-object",
        layer: drafts.layers[0]?.id as string,
        index: 0,
        object: square("x", 0, 0, 90),
      },
      {
        type: "add-object",
        layer: drafts.layers[0]?.id as string,
        index: 0,
        object: square("y", 0, 0, 90),
      },
    ] as Operation[]).document;
    const edit = plateNestEdit(big, [["x"], ["y"]], byBoxes);
    assert.equal(edit?.plates, 1);
    assert.equal(edit?.left, 1);
    assert.match(
      startVariantsEdit(board([square("a", 10, 10, 20)], 2), [], 2) as string,
      /several plates/,
    );
  });

  it("nest by the shapes clear of what lies on the plate already", () => {
    const drawing = board([
      square("lying", 3, 3, 60),
      square("part", 300, 0, 30),
    ]);
    const measure = (object: DrawObject) => boxOf(object);
    const blind = shapeNestEdit(drawing, ["part"], measure, 2, false, null);
    const aware = shapeNestEdit(
      drawing,
      ["part"],
      measure,
      2,
      false,
      null,
      3,
      false,
      undefined,
      ["lying"],
    );
    const at = (edit: typeof blind) => {
      const moved = applyAll(drawing, edit?.operations ?? []).document;
      return boxOf(moved.objects.part as DrawObject);
    };
    // Without what lies there, the part goes into the corner, onto the square.
    assert.ok((at(blind)?.x ?? 99) < 63);
    // Aware of it, the part keeps its gap of 2 mm beside or below it.
    const box = at(aware);
    assert.ok(
      (box?.x ?? 0) >= 65 - 1e-6 || (box?.y ?? 0) >= 65 - 1e-6,
      JSON.stringify(box),
    );
    // An object takes the cells it reaches into, and only inside the sheet.
    const sheet = sheetOf({ width: 10, height: 10 }, 1, 1, null);
    const taken = takenOf(sheet);
    cover(
      sheet,
      taken,
      rasterOf(
        [
          [
            [-50, 2.2],
            [2.5, 2.2],
            [2.5, 2.8],
            [-50, 2.8],
            [-50, 2.2],
          ],
        ],
        1,
      ),
    );
    const set: number[][] = [];
    for (let row = 0; row < sheet.rows; row += 1) {
      for (let column = 0; column < sheet.columns; column += 1) {
        if (
          ((taken.bits[row * sheet.stride + (column >> 5)] as number) >>
            (column & 31)) &
          1
        ) {
          set.push([column, row]);
        }
      }
    }
    // Cells begin a cell and the margin of one before the artboard: the silhouette,
    // a cell larger all round than the bar, reaches from the left edge of the sheet
    // to 3.5 mm across and from 1 mm to 4 mm down.
    assert.ok(set.length > 0);
    assert.ok(
      set.every(
        ([column, row]) =>
          (column as number) <= 5 &&
          (row as number) >= 3 &&
          (row as number) <= 5,
      ),
      JSON.stringify(set),
    );
    assert.ok(set.some(([column]) => column === 0));
  });
});

describe("nesting onto plates way by way", () => {
  it("groups the parts as the nesting does", () => {
    const drawing = applyAll(
      board([
        square("a", 0, 0, 10),
        square("b", 0, 20, 10),
        square("c", 0, 40, 10),
        square("d", 0, 60, 10),
      ]),
      [
        { type: "add-group", group: { id: "g", name: "Sign" } },
        {
          type: "add-group",
          group: {
            id: "box",
            name: "Box",
            box: { width: 60, depth: 40, height: 40, thickness: 3 },
          },
        },
        { type: "update-object", id: "a", patch: { group: "g" } },
        { type: "update-object", id: "b", patch: { group: "g" } },
        { type: "update-object", id: "c", patch: { group: "box" } },
      ] as Operation[],
    ).document;
    assert.deepEqual(nestParts(drawing, ["a", "b", "c", "d", "gone"]), [
      ["a", "b"],
      ["c"],
      ["d"],
    ]);
    // A single group nests its members each on its own.
    assert.deepEqual(nestParts(drawing, ["a", "b"]), [["a"], ["b"]]);
    assert.deepEqual(nestParts(drawing, ["d"]), [["d"]]);
  });

  it("shows each way it tries, a new plate with it, and keeps to its limit", () => {
    const drawing = board(
      Array.from({ length: 5 }, (_, at) =>
        square(`s${at}`, 300 + at * 50, 300, 45),
      ),
    );
    const parts = Object.keys(drawing.objects).map((id) => [id]);
    const trying: NestSteps = function* (view, ids, at, around) {
      const nested = byBoxes(view, ids, at, around);
      if (nested) {
        yield nested;
      }
      return nested;
    };
    const steps = plateNestSteps(drawing, parts, trying);
    const tries: { at: number; plates: number[] }[] = [];
    let next = steps.next();
    while (!next.done) {
      tries.push({
        at: next.value.at,
        plates: next.value.operations.flatMap((operation) =>
          operation.type === "set-plates" ? [operation.plates] : [],
        ),
      });
      next = steps.next();
    }
    // The way on the second plate shows that plate, which the drawing takes only then.
    assert.deepEqual(tries, [
      { at: 0, plates: [] },
      { at: 1, plates: [2] },
    ]);
    assert.equal(next.value?.plates, 2);
    // Kept to the first plate, the fifth square stays where it is.
    const kept = plateNestEdit(drawing, parts, byBoxes, 1);
    assert.equal(kept?.plates, 1);
    assert.equal(kept?.left, 1);
  });

  it("fills a plate with the most of the parts by area where another plate takes the rest", () => {
    // A square of 90 mm and three of 44 mm: a plate of 100 mm takes the large one, or
    // the three small ones.
    const drawing = board([
      square("large", 300, 0, 90),
      ...[0, 1, 2].map((at) => square(`small${at}`, 300 + at * 50, 200, 44)),
    ]);
    const parts = Object.keys(drawing.objects).map((id) => [id]);
    const seen: boolean[] = [];
    const shapes: NestSteps<NestTry> = (view, ids, _at, around, onward) => {
      seen.push(onward);
      return shapeNestSteps(
        view,
        ids,
        (object) => boxOf(object),
        2,
        false,
        null,
        3,
        false,
        around,
        () => false,
        onward,
      );
    };
    const laid = (limit?: number) => {
      const steps = plateNestSteps(drawing, parts, shapes, limit);
      let next = steps.next();
      while (!next.done) {
        next = steps.next();
      }
      return {
        made: next.value,
        after: applyAll(drawing, next.value?.operations ?? []).document,
      };
    };
    // With a plate after it, the first takes the large square, the most material, and
    // the small ones go together onto the second.
    const onto = laid();
    assert.deepEqual(seen, [true, true]);
    assert.equal(onto.made?.plates, 2);
    assert.equal(onto.made?.left, 0);
    assert.deepEqual(plateObjects(onto.after, 0), ["large"]);
    assert.deepEqual(plateObjects(onto.after, 1).sort(), [
      "small0",
      "small1",
      "small2",
    ]);
    // Kept to the first plate, it lays as many parts as fit: the three small ones.
    seen.length = 0;
    const kept = laid(1);
    assert.deepEqual(seen, [false]);
    assert.equal(kept.made?.left, 1);
    assert.deepEqual(
      kept.after.objects.large?.transform,
      drawing.objects.large?.transform,
    );
    // A way that lays all the parts still beats one that lays more of them by area:
    // the first way here leaves one out, a later one lays all four.
    const four = board(
      [
        [30, 35],
        [50, 25],
        [25, 45],
        [35, 60],
      ].map(([width, height], at) => ({
        ...square(`r${at}`, 300 + at * 100, 0, width as number),
        height,
      })) as DrawObject[],
    );
    const ways = shapeNestSteps(
      four,
      Object.keys(four.objects),
      (object) => boxOf(object),
      2,
      false,
      null,
      3,
      false,
      [],
      () => false,
      true,
    );
    const lefts: number[] = [];
    let way = ways.next();
    while (!way.done) {
      lefts.push(way.value.left);
      way = ways.next();
    }
    assert.ok(lefts.includes(1) && lefts.includes(0), lefts.join());
    assert.equal(way.value?.left, 0);
  });

  it("lets plates at the end go that the nesting emptied, and keeps those empty before", () => {
    // Four plates, the second empty, a square on the third and one on the fourth.
    const drawing = board(
      [
        square("third", 2 * STRIDE + 10, 10, 20),
        // The fourth plate begins the second row, under the first.
        square("fourth", 10, 100 + 2 * PLATE_SPACE + 10, 20),
      ],
      4,
    );
    const both = plateNestEdit(drawing, [["third"], ["fourth"]], byBoxes);
    // Both go onto the first plate: the fourth and the third plate go, the second stays.
    assert.equal(both?.plates, 2);
    assert.equal(both?.label, "Nest 2 part(s) onto 2 plates");
    assert.deepEqual(both?.operations.at(-1), {
      type: "set-plates",
      plates: 2,
    });
    const after = applyAll(drawing, both?.operations ?? []).document;
    assert.deepEqual(plateObjects(after, 0).sort(), ["fourth", "third"]);
    // What stays on the last plate keeps it, and the plates before it.
    const one = plateNestEdit(drawing, [["third"]], byBoxes);
    assert.equal(one?.plates, 4);
    assert.equal(
      one?.operations.some((operation) => operation.type === "set-plates"),
      false,
    );
    // Onto one plate, the drawing has no plates beside the artboard any more.
    const two = board(
      [square("a", 10, 10, 20), square("b", STRIDE + 10, 10, 20)],
      2,
    );
    const single = plateNestEdit(two, [["a"], ["b"]], byBoxes);
    assert.equal(single?.plates, 1);
    assert.equal(single?.label, "Nest 2 part(s)");
    assert.equal(platesOf(applyAll(two, single?.operations ?? []).document), 1);
  });
});

describe("plates that differ", () => {
  it("lay what the material on the bed has no room for onto the next plate", () => {
    const zone = [
      [
        [0, 0],
        [30, 0],
        [30, 30],
        [0, 30],
      ] as [number, number][],
    ];
    const drawing = applyAll(board([square("a", 10, 10, 45)]), [
      { type: "set-bed", bed: { shown: true, kept: false, zone } } as Operation,
    ]).document;
    // The piece on the bed takes nothing larger than itself; the plates after it are
    // fresh material.
    const small: Nest = (view, ids, at, around) =>
      at === 0
        ? { operations: [], left: ids.length, turned: 0 }
        : byBoxes(view, ids, at, around);
    const edit = plateNestEdit(drawing, [["a"]], small);
    assert.deepEqual([edit?.plates, edit?.left], [2, 0]);
    const after = applyAll(drawing, edit?.operations ?? []).document;
    assert.deepEqual(plateObjects(after, 1), ["a"]);
    // Kept to the first plate, or where even fresh material has no room, it is left.
    assert.equal(plateNestEdit(drawing, [["a"]], small, 1)?.left, 1);
    const huge = applyAll(drawing, [
      {
        type: "update-object",
        id: "a",
        patch: { width: 150, height: 150 },
      } as Operation,
    ]).document;
    const none = plateNestEdit(huge, [["a"]], small);
    assert.deepEqual([none?.plates, none?.left], [1, 1]);
  });

  it("lay a part too large for the first plate onto a later one with more room", () => {
    const wide = { ...square("long", 1000, 10, 60), width: 400 } as DrawObject;
    const drawing = applyAll(board([wide], 4), [
      {
        type: "set-artboard",
        artboard: { width: 304.8, height: 304.8, machine: "c1" },
      },
      { type: "set-plates", plates: 4, machines: ["", "", "x1"] },
    ]).document;
    const tried: number[] = [];
    const counted: Nest = (view, ids, at, around) => {
      tried.push(at);
      return byBoxes(view, ids, at, around);
    };
    const edit = plateNestEdit(drawing, [["long"]], counted);
    const after = applyAll(drawing, edit?.operations ?? []).document;
    assert.equal(plateOf(after, "long"), 2);
    assert.deepEqual(tried, [0, 1, 2]);
    // One that no plate has room for: none of those after the largest is tried.
    tried.length = 0;
    const longer = applyAll(drawing, [
      { type: "update-object", id: "long", patch: { width: 700 } } as Operation,
    ]).document;
    assert.equal(plateNestEdit(longer, [["long"]], counted)?.left, 1);
    assert.deepEqual(tried, [0, 1, 2]);
    // A plate of two sides takes no part, however large it is.
    const sided = applyAll(drawing, [
      {
        type: "set-plates",
        plates: 4,
        backs: [{ plate: 3, flip: "sideways", align: "jig" }],
      },
    ]).document;
    tried.length = 0;
    assert.equal(plateNestEdit(sided, [["long"]], counted)?.left, 1);
    assert.deepEqual(tried, [0]);
  });

  it("keep the parts of a plate of two sides out of a nesting", () => {
    const drawing = applyAll(
      board(
        [
          square("front", 10, 10, 20),
          square("back", STRIDE + 10, 10, 20),
          square("loose", 2 * STRIDE + 10, 10, 20),
          // Beside the plates, where parts wait for their place.
          square("above", 10, -90, 20),
          square("below", 10, 300, 20),
          square("left", -90, 10, 20),
          square("between", STRIDE + 95, 10, 20),
        ],
        3,
      ),
      [
        {
          type: "set-plates",
          plates: 3,
          backs: [{ plate: 1, flip: "sideways", align: "jig" }],
        },
      ],
    ).document;
    assert.deepEqual(
      looseParts(
        drawing,
        Object.keys(drawing.objects).map((id) => [id]),
      ),
      {
        parts: [["loose"], ["above"], ["below"], ["left"], ["between"]],
        kept: 2,
      },
    );
    // A group stays whole where one of it lies there.
    assert.deepEqual(looseParts(drawing, [["loose", "front"]]), {
      parts: [],
      kept: 1,
    });
  });
});

describe("the plate of an object", () => {
  it("follows the number and the size of the plates, for the same object", () => {
    const base = createDocument({ width: 100, height: 100 });
    const part = {
      id: "part",
      kind: "rect",
      name: "part",
      transform: [1, 0, 0, 1, 150, 10],
      style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
      process: null,
      width: 10,
      height: 10,
      cornerRadius: 0,
    } as DrawObject;
    const one = {
      ...base,
      layers: base.layers.map((layer, at) =>
        at === 0 ? { ...layer, objects: ["part"] } : layer,
      ),
      objects: { part },
    } as Document;
    const two = { ...one, plates: 2 };
    // The same object, kept from one drawing to the next, as a step keeps it.
    assert.equal(plateOf(one, "part"), 0);
    assert.equal(plateOf(two, "part"), 1);
    assert.equal(plateOf(two, "part"), 1);
    assert.equal(
      plateOf({ ...two, artboard: { width: 300, height: 100 } }, "part"),
      0,
    );
    assert.equal(
      plateOf({ ...two, artboard: { width: 100, height: 300 } }, "part"),
      1,
    );
    assert.equal(plateOf(two, "part"), 1);
    assert.equal(plateOf(one, "part"), 0);
  });
});
