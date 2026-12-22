import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  chatEventHtml,
  nestLookText,
  thoughtHtml,
  writingHtml,
} from "../src/renderer/page.ts";
import { createDocument } from "../src/shared/document/model.ts";
import { textOf } from "../src/shared/i18n.ts";
import { MARKS_LOOK_LAYER, marksLook } from "../src/shared/nest-look.ts";

const board = createDocument({ width: 100, height: 100 });

describe("what a nesting tries, in words", () => {
  it("says the size that it tries and whether it fits, in the language of the user", () => {
    assert.deepEqual(
      nestLookText(
        { kind: "size", document: board, size: 126.5, fits: true },
        "de",
      ),
      { title: "Sucht die größte Größe", detail: "126,5 mm passt" },
    );
    assert.deepEqual(
      nestLookText(
        { kind: "size", document: board, size: 130, fits: false },
        "en",
      ),
      { title: "Finding the largest size", detail: "130 mm doesn't fit" },
    );
    assert.deepEqual(
      nestLookText({ kind: "placing", document: board, size: 126.5 }, "en"),
      { title: "Finding the largest size", detail: "Nesting at 126.5 mm" },
    );
  });

  it("says that the parts are put together in 3D", () => {
    const look = { kind: "assembling", document: board } as const;
    assert.deepEqual(nestLookText(look, "en"), {
      title: "Assembling in 3D",
      detail: "",
    });
    assert.equal(nestLookText(look, "de").title, "Setzt in 3D zusammen");
  });

  it("says how far aligning to marks came, and rings the marks found", () => {
    const look = marksLook(board, [[10, 20]], "close", 1, 3, true);
    assert.deepEqual(nestLookText(look, "de"), {
      title: "An Marken ausrichten",
      detail: "Marke 1 von 3 mit der Nahkamera",
    });
    assert.equal(look.kind === "marks" && look.window, true);
    assert.equal(look.document.layers.at(-1)?.id, MARKS_LOOK_LAYER);
    assert.equal(look.document.objects[`${MARKS_LOOK_LAYER}-0`]?.helper, true);
    assert.deepEqual(
      nestLookText(marksLook(board, [], "photo", 0, 0), "en").detail,
      "Taking the photo of the bed or fetching the scan",
    );
    const finding = marksLook(board, [], "finding", 0, 0);
    assert.equal("window" in finding, false);
    assert.equal(nestLookText(finding, "en").detail, "Finding the marks");
  });

  it("counts the ways that a nesting tried, none before the first", () => {
    assert.deepEqual(
      nestLookText({ kind: "nesting", document: board, tries: 3 }, "de"),
      { title: "Verschachtelt", detail: "Versuch 3" },
    );
    assert.deepEqual(
      nestLookText({ kind: "nesting", document: board, tries: 0 }, "en"),
      { title: "Nesting", detail: "" },
    );
  });

  it("says how many ways of how many it tried and the largest rest so far, and the plate after the first", () => {
    assert.deepEqual(
      nestLookText(
        {
          kind: "nesting",
          document: board,
          tries: 12,
          of: 40,
          best: 0.384,
          plate: 0,
        },
        "de",
      ),
      { title: "Verschachtelt", detail: "12 von 40 Wegen · bester Rest 38 %" },
    );
    assert.deepEqual(
      nestLookText(
        { kind: "nesting", document: board, tries: 3, of: 9, plate: 1 },
        "en",
      ),
      { title: "Nesting", detail: "Plate 2 · 3 of 9 ways · best rest 0 %" },
    );
  });

  it("counts the names of a series made so far", () => {
    assert.deepEqual(
      nestLookText({ kind: "series", document: board, made: 3, of: 40 }, "de"),
      { title: "Serie mit Namen", detail: "3 von 40 Namen" },
    );
    assert.deepEqual(
      nestLookText(
        { kind: "series", document: board, made: 0, of: 2, window: true },
        "en",
      ),
      { title: "Series of names", detail: "0 of 2 names" },
    );
  });

  it("counts the pairs that a combination has combined so far", () => {
    assert.deepEqual(
      nestLookText(
        { kind: "combining", document: board, done: 12, of: 63 },
        "en",
      ),
      { title: "Combining shapes", detail: "12 of 63 pairs" },
    );
    assert.deepEqual(
      nestLookText(
        { kind: "combining", document: board, done: 0, of: 2 },
        "de",
      ),
      { title: "Kombiniert Formen", detail: "0 von 2 Paaren" },
    );
  });

  it("says how many paths are made smooth", () => {
    assert.deepEqual(
      nestLookText({ kind: "smoothing", document: board, count: 120 }, "de"),
      { title: "Glättet Pfade", detail: "120 Pfade" },
    );
    assert.deepEqual(
      nestLookText({ kind: "smoothing", document: board, count: 12 }, "en"),
      { title: "Smoothing paths", detail: "12 paths" },
    );
  });

  it("counts the photos of a detail photo taken so far, then joins them", () => {
    assert.deepEqual(
      nestLookText(
        { kind: "mosaic", document: board, done: 4, of: 9, window: true },
        "de",
      ),
      { title: "Detailfoto", detail: "4 von 9 Fotos" },
    );
    assert.deepEqual(
      nestLookText({ kind: "mosaic", document: board, done: 9, of: 9 }, "en"),
      { title: "Detail photo", detail: "Joining the 9 photos" },
    );
  });

  it("counts the copies that fit so far, in the language of the user", () => {
    assert.deepEqual(
      nestLookText({ kind: "fitting", document: board, count: 7 }, "de"),
      { title: "Zählt, wie viele noch passen", detail: "7×" },
    );
    assert.deepEqual(
      nestLookText({ kind: "fitting", document: board, count: 2 }, "en"),
      { title: "Counting how many more fit", detail: "2×" },
    );
  });
});

describe("the thoughts and words of the agent as they come", () => {
  const de = textOf("de");

  it("shows a thought open while it grows, and closed under its heading once thought", () => {
    const growing = thoughtHtml(
      "**Checking the sizes**\n\nThe <bed> is",
      true,
      de,
    );
    assert.match(growing, /^<li class="thought" data-live="true"/);
    assert.match(growing, /<details open><summary>Denkt nach<\/summary>/);
    assert.match(growing, /<strong>Checking the sizes<\/strong>/);
    assert.match(growing, /&lt;bed&gt;/);
    const thought = thoughtHtml(
      "**Checking the sizes**\n\nThe bed is free.",
      false,
      de,
    );
    assert.doesNotMatch(thought, /data-live/);
    assert.match(thought, /<details><summary>Checking the sizes<\/summary>/);
    // Without a heading, its first sentence, cut where it is long.
    assert.match(
      thoughtHtml("I'm sizing up the 92.7 mm star. Then the rest.", false),
      /<summary>I&#39;m sizing up the 92\.7 mm star\.<\/summary>/,
    );
    assert.match(
      thoughtHtml(`${"Long ".repeat(20)}words.\nMore.`, false),
      /<summary>(Long ){11}Long…<\/summary>/,
    );
    // Without a word, a thought.
    assert.match(thoughtHtml(" ", false), /<summary>Thought<\/summary>/);
    assert.match(thoughtHtml("", false, de), /<summary>Gedanken<\/summary>/);
  });

  it("shows the words of the answer as they come, and a tool as its call starts", () => {
    assert.equal(
      writingHtml("No, 391 **is** <not>"),
      '<li class="message agent" data-live="true" data-text="No, 391 **is** &lt;not&gt;"><p>No, 391 <strong>is</strong> &lt;not&gt;</p></li>',
    );
    const calling = chatEventHtml({
      type: "calling",
      id: "t-1",
      name: "nest_objects",
    });
    assert.equal(
      calling,
      chatEventHtml({
        type: "tool",
        id: "t-1",
        name: "nest_objects",
        input: {},
      }),
    );
    assert.match(calling ?? "", /data-call="t-1"/);
    // Neither the words nor the thought have a row of their own here.
    assert.equal(
      chatEventHtml({ type: "delta", kind: "text", text: "No" }),
      null,
    );
    assert.equal(chatEventHtml({ type: "thinking", text: "Hm." }), null);
  });
});
