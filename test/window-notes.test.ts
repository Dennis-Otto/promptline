import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { NOTE_GAP, notePlace } from "../src/renderer/field-note.ts";
import { lockedAt, openLayerEdit, unlockEdit } from "../src/renderer/locked.ts";
import { refusedStep } from "../src/renderer/refused-step.ts";
import { hasWords } from "../src/renderer/settings-find.ts";
import { wordsToReplace } from "../src/renderer/start-page.ts";
import { pastedEdit } from "../src/renderer/tools/edit.ts";
import { handleAt, handlesOf } from "../src/renderer/tools/transform.ts";
import type { Document } from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { startDocument } from "../src/shared/document/start.ts";
import { textOf } from "../src/shared/i18n.ts";

const start = startDocument("en");
const [cut, engrave] = start.layers.map((layer) => layer.id) as [
  string,
  string,
];
const rect = (id: string, layer: string, x: number): Operation => ({
  type: "add-object",
  layer,
  index: 0,
  object: {
    id,
    kind: "rect",
    name: id,
    transform: [1, 0, 0, 1, x, 10],
    style: { fill: "#000000", stroke: null, strokeWidth: 0 },
    process: null,
    width: 20,
    height: 20,
    cornerRadius: 0,
  },
});
const drawn = applyAll(start, [
  rect("rect-1", cut, 10),
  rect("rect-2", engrave, 50),
]).document;
const change = (document: Document, ...operations: Operation[]) =>
  applyAll(document, operations).document;

describe("what is locked under the pointer", () => {
  const none = () => null;

  it("is the object, or the layer that holds it", () => {
    const document = change(
      drawn,
      { type: "update-object", id: "rect-1", patch: { locked: true } },
      { type: "update-layer", id: engrave, patch: { locked: true } },
    );
    const object = lockedAt(document, [15, 15], 1, none);
    assert.equal(object?.object.id, "rect-1");
    assert.equal(object?.layer, null);
    const layer = lockedAt(document, [55, 15], 1, none);
    assert.equal(layer?.layer?.id, engrave);
    assert.equal(lockedAt(document, [200, 200], 1, none), null);
    assert.ok(object && layer);
    const open = change(
      document,
      ...(unlockEdit(document, object)?.operations ?? []),
      ...(unlockEdit(document, layer)?.operations ?? []),
    );
    assert.equal(open.objects["rect-1"]?.locked, false);
    assert.equal(open.layers[1]?.locked, false);
    // Nothing locked lies there any more, and one that is gone needs nothing.
    assert.equal(lockedAt(open, [15, 15], 1, none), null);
    assert.equal(
      unlockEdit(change(document, { type: "remove-object", id: "rect-1" }), {
        object: object.object,
        layer: null,
      }),
      null,
    );
  });

  it("opens the top layer that shows, where every layer is locked", () => {
    const lock = (visible: boolean): Document =>
      change(
        drawn,
        { type: "update-layer", id: cut, patch: { locked: true, visible } },
        {
          type: "update-layer",
          id: engrave,
          patch: { locked: true, visible: false },
        },
      );
    const opened = (document: Document) =>
      openLayerEdit(document)?.operations[0];
    assert.deepEqual(opened(lock(true)), {
      type: "update-layer",
      id: cut,
      patch: { locked: false },
    });
    assert.deepEqual(opened(lock(false)), {
      type: "update-layer",
      id: engrave,
      patch: { locked: false },
    });
    assert.equal(openLayerEdit({ ...drawn, layers: [] }), null);
  });
});

describe("why the drawing took no step", () => {
  it("is said in the words of the window", () => {
    const cases = {
      "The step is of the drawing of another tab.": "refusedStep.tab",
      "The document has no object rect-9.": "refusedStep.gone",
      "The formula of width gives -3.": "refusedStep.formula",
      "The constraints of the path don't hold.": "refusedStep.constraint",
      "The index 9 of the layer lies outside 0 to 2.": "refusedStep.other",
    } as const;
    for (const [refusal, key] of Object.entries(cases)) {
      assert.equal(refusedStep(refusal), key);
      assert.notEqual(textOf("de")(key), textOf("en")(key));
    }
  });
});

describe("the note beside a field", () => {
  const field = { left: 700, top: 300, right: 900, bottom: 326 };
  const note = { width: 200, height: 60 };
  const window = { width: 1024, height: 700 };

  it("stands beside the panel, at the height of the field", () => {
    const panel = { left: 690, top: 80, right: 1010, bottom: 690 };
    assert.deepEqual(notePlace(field, panel, note, window), {
      left: 690 - 200 - NOTE_GAP,
      top: 283,
      side: "beside",
    });
    // At the edge of the window, within it.
    const low = { ...field, top: 680, bottom: 699 };
    assert.equal(notePlace(low, panel, note, window).top, 700 - 60 - NOTE_GAP);
  });

  it("stands below the field where the sheet leaves no room beside it", () => {
    const sheet = { left: 100, top: 0, right: 1000, bottom: 700 };
    assert.deepEqual(notePlace(field, sheet, note, window), {
      left: 700,
      top: 326 + NOTE_GAP / 2,
      side: "below",
    });
  });
});

describe("the ideas of the start page", () => {
  it("have the words to replace in quotes, in both languages", () => {
    for (const locale of ["en", "de"] as const) {
      const text = textOf(locale);
      const prompt = text("start.idea.plate.prompt");
      const words = wordsToReplace(prompt);
      assert.ok(words);
      assert.match(prompt.slice(words.from, words.to), /^(The|Familie) \w+/);
      assert.match(prompt[words.from - 1] as string, /[“„]/);
      assert.equal(wordsToReplace(text("start.idea.coaster.prompt")), null);
    }
  });
});

describe("the handles of something small", () => {
  it("are at its corners alone, so that they leave it in sight", () => {
    assert.equal(handlesOf(100, 100, 36).length, 9);
    // As a line of text: neither in the middle of its long sides nor of its short ones.
    assert.deepEqual(handlesOf(60, 12, 36), ["nw", "ne", "se", "sw", "rotate"]);
    // Lower than a handle needs at its left, high enough for one above.
    assert.ok(handlesOf(60, 20, 36).includes("n"));
    assert.ok(!handlesOf(60, 20, 36).includes("e"));
    assert.ok(handlesOf(20, 60, 36).includes("e"));
    const box = { x: 0, y: 0, width: 60, height: 12 };
    assert.equal(handleAt(box, [30, 0], 1, 24, 36), null);
    assert.equal(handleAt(box, [30, 0], 1, 24), "n");
  });
});

describe("the search of the settings", () => {
  it("finds each word wherever it stands, without accents and case", () => {
    const setting = "Preise Flasche weiße Tinte, fest Zu 290 ml Größe";
    assert.ok(hasWords(setting, ""));
    assert.ok(hasWords(setting, "TINTE preis"));
    assert.ok(hasWords(setting, "grosse, tinte") === false);
    assert.ok(hasWords(setting, "große"));
    assert.ok(!hasWords(setting, "tinte lack"));
  });
});

describe("a picture pasted", () => {
  it("is no larger than the artboard", () => {
    const pasted = (width: number, height: number) => {
      const [operation] =
        pastedEdit(start, {
          shapes: [],
          picture: { src: "data:image/png;base64,iVBORw0KGgo=", width, height },
        })?.edit.operations ?? [];
      return operation?.type === "add-object" &&
        operation.object.kind === "image"
        ? [operation.object.width, operation.object.height]
        : null;
    };
    assert.deepEqual(pasted(60, 40), [60, 40]);
    assert.deepEqual(pasted(1230, 400), [615, 200]);
  });
});
