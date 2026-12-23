import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { mainFont } from "../src/main/font.ts";
import {
  crosshairCursor,
  sketchCursor,
  textCursor,
} from "../src/renderer/cursors.ts";
import { typesText } from "../src/renderer/page.ts";
import {
  newTextEdit,
  type Outline,
  type TypedAhead,
  typeAhead,
  wordsEdit,
} from "../src/renderer/tools/text.ts";
import { History, leavesNothing } from "../src/shared/document/history.ts";
import type { DrawObject } from "../src/shared/document/model.ts";
import type { Operation } from "../src/shared/document/operations.ts";
import { textOutline } from "../src/shared/document/text.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

const font = mainFont();
const outline: Outline = (text, size) => textOutline(font, text, size);
const refused = { size: "no size", empty: "no letter" };

/** The SVG of a pointer of CSS, its hot spot and its fallback. */
function parts(cursor: string) {
  const found = cursor.match(
    /^url\("data:image\/svg\+xml,(.+)"\) (\d+) (\d+), ([a-z]+)$/,
  );
  assert.ok(found, `No pointer of an SVG: ${cursor}`);
  const svg = decodeURIComponent(found[1] as string);
  const size = svg.match(/width='(\d+)' height='(\d+)'/);
  return {
    svg,
    width: Number(size?.[1]),
    height: Number(size?.[2]),
    x: Number(found[2]),
    y: Number(found[3]),
    fallback: found[4],
  };
}

/** A value of CSS with its spaces and its breaks of line as one space, as the formatter may break it. */
const flat = (value: string) => value.replace(/\s+/g, " ").trim();

describe("the pointers that Promptline draws", () => {
  it("draws the crosshair dark with a white halo, a gap in its middle and its hot spot there", () => {
    const cross = parts(crosshairCursor());
    assert.equal(cross.fallback, "crosshair");
    assert.deepEqual(
      [cross.width, cross.height, cross.x, cross.y],
      [25, 25, 12, 12],
    );
    assert.match(cross.svg, /stroke='#ffffff' stroke-width='3'/);
    assert.match(cross.svg, /stroke='#1d1d1f' stroke-width='1'/);
    // Four lines along the axes, each short of the middle, so that the point under it shows.
    const [, drawn] = cross.svg.match(/<path d='([^']+)'/) ?? [];
    const lines = [
      ...(drawn ?? "").matchAll(/M([\d.]+) ([\d.]+)([hv])([\d.]+)/g),
    ].map(([, x, y, way, length]) => {
      const [across, along] =
        way === "h" ? [Number(y), Number(x)] : [Number(x), Number(y)];
      assert.equal(across, 12.5);
      return [along, along + Number(length)];
    });
    assert.equal(lines.length, 4);
    for (const [from = 0, to = 0] of lines) {
      assert.ok(to <= 12.5 - 2.5 || from >= 12.5 + 2.5, `${from} to ${to}`);
    }
    const beam = parts(textCursor());
    assert.equal(beam.fallback, "text");
    assert.deepEqual([beam.x, beam.y], [7, 12]);
  });

  it("are the same in the style of the window, which uses no crosshair of the system", () => {
    const style = readFileSync(
      new URL("../src/renderer/style.css", import.meta.url),
      "utf8",
    );
    const value = (name: string) =>
      flat(style.match(new RegExp(`${name}:([^;]+);`))?.[1] ?? "");
    assert.equal(value("--cursor-cross"), crosshairCursor());
    assert.equal(value("--cursor-text"), textCursor());
    for (const sheet of [
      style,
      readFileSync(
        new URL("../src/renderer/phone/phone.css", import.meta.url),
        "utf8",
      ),
    ]) {
      assert.ok(!/cursor:\s*crosshair/.test(sheet));
    }
  });

  it("shows the pen of the sketch as a dot of its colour and width in two rings", () => {
    const pen = parts(sketchCursor("pen", "#ff3b30", 8, 1));
    assert.equal(pen.fallback, "crosshair");
    assert.match(pen.svg, /r='4' fill='#ff3b30'/);
    assert.match(pen.svg, /r='4.75' fill='none' stroke='#ffffff'/);
    assert.match(pen.svg, /r='6' fill='none' stroke='#1d1d1f'/);
    // An odd size, with the hot spot in the pixel of its middle.
    assert.deepEqual([pen.width, pen.x, pen.y], [15, 7, 7]);
    // As large as it draws on the paper shown smaller, and never too small to see.
    assert.match(
      sketchCursor("pen", "#1d1d1f", 4, 0.5),
      /r='1' fill='%231d1d1f'/,
    );
    assert.match(
      sketchCursor("pen", "#1d1d1f", 2, 0),
      /r='1' fill='%231d1d1f'/,
    );
    assert.ok(parts(sketchCursor("pen", "#1d1d1f", 1000, 1)).width <= 127);
  });

  it("shows the eraser as a ring of what it takes away, the text as the I-beam, and the shapes as the crosshair", () => {
    const eraser = parts(sketchCursor("eraser", "#1d1d1f", 8, 1));
    assert.match(eraser.svg, /r='16' fill='none' stroke='#ffffff'/);
    assert.match(eraser.svg, /r='16' fill='none' stroke='#1d1d1f'/);
    assert.deepEqual([eraser.width, eraser.x], [37, 18]);
    assert.ok(parts(sketchCursor("eraser", "#1d1d1f", 100, 1)).width <= 127);
    assert.match(sketchCursor("eraser", "#1d1d1f", 2, 0), /r='1'/);
    for (const tool of ["line", "rect", "ellipse", "dimension"] as const) {
      assert.equal(sketchCursor(tool, "#ff3b30", 4, 1), crosshairCursor());
    }
    assert.equal(sketchCursor("text", "#ff3b30", 4, 1), textCursor());
  });
});

describe("the keys of the history", () => {
  it("stay with a field that the user types text into, and undo the drawing elsewhere", () => {
    const element = (tagName: string, more: object = {}) => ({
      tagName,
      ...more,
    });
    assert.equal(typesText(element("TEXTAREA")), true);
    assert.equal(typesText(element("INPUT", { type: "text" })), true);
    assert.equal(typesText(element("INPUT", { type: "number" })), true);
    assert.equal(typesText(element("INPUT")), true);
    assert.equal(typesText(element("DIV", { isContentEditable: true })), true);
    for (const type of ["checkbox", "range", "color", "button", "radio"]) {
      assert.equal(typesText(element("INPUT", { type })), false, type);
    }
    assert.equal(typesText(element("SELECT")), false);
    assert.equal(typesText(element("BUTTON")), false);
    assert.equal(typesText(element("CANVAS")), false);
    assert.equal(typesText(null), false);
    // The window as the target of a key has no name of a tag.
    assert.equal(typesText({}), false);
  });
});

describe("a text written with the text tool", () => {
  const welcome = welcomeDocument();
  const written = newTextEdit(welcome, [10, 10], "Text", outline);
  assert.ok(written);
  const added = written.operations[0] as Extract<
    Operation,
    { type: "add-object" }
  >;
  const id = added.object.id;

  it("takes its words as typed, and goes once nothing but spaces is left of them", () => {
    const document = new History(welcome).commit({
      ...written,
      author: { kind: "user" },
    });
    const words = wordsEdit(document, id, "Anna", outline, refused);
    assert.ok(words && typeof words !== "string");
    assert.equal(words.label, "Change the text");
    for (const empty of ["", "   "]) {
      const gone = wordsEdit(document, id, empty, outline, refused);
      assert.deepEqual(gone, {
        label: `Delete ${id}`,
        operations: [{ type: "remove-object", id }],
      });
    }
    // The same words change nothing; what is no text has no words.
    assert.equal(wordsEdit(document, id, "Text", outline, refused), null);
    assert.equal(wordsEdit(document, "star", "", outline, refused), null);
  });

  it("is one step with its first words, and none where it was emptied again", () => {
    const history = new History(welcome);
    const joins = `text:${id}`;
    history.commit({ ...written, author: { kind: "user" }, joins });
    const words = wordsEdit(history.document, id, "Anna", outline, refused);
    assert.ok(words && typeof words !== "string");
    history.commit({ ...words, author: { kind: "user" }, joins });
    assert.deepEqual(
      history.steps.map((step) => step.label),
      ["Write a text"],
    );
    assert.equal(
      (history.document.objects[id] as Extract<DrawObject, { kind: "text" }>)
        .text,
      "Anna",
    );
    const gone = wordsEdit(history.document, id, "", outline, refused);
    assert.ok(gone && typeof gone !== "string");
    history.commit({ ...gone, author: { kind: "user" }, joins });
    assert.equal(history.steps.length, 0);
    assert.deepEqual(history.document, welcome);
    assert.equal(history.canUndo, false);
  });
});

describe("operations that leave nothing", () => {
  const object = welcomeDocument().objects.star as DrawObject;
  const add = (id: string): Operation => ({
    type: "add-object",
    object: { ...object, id },
    layer: "engrave",
    index: 0,
  });
  const update = (id: string): Operation => ({
    type: "update-object",
    id,
    patch: { name: "Muster" },
  });
  const remove = (id: string): Operation => ({ type: "remove-object", id });

  it("add objects, change only those and remove each again", () => {
    assert.equal(leavesNothing([add("a"), update("a"), remove("a")]), true);
    assert.equal(
      leavesNothing([add("a"), add("b"), remove("b"), remove("a")]),
      true,
    );
  });

  it("are none of the others", () => {
    assert.equal(leavesNothing([]), false);
    assert.equal(leavesNothing([add("a")]), false);
    assert.equal(leavesNothing([add("a"), add("b"), remove("a")]), false);
    assert.equal(leavesNothing([add("a"), remove("a"), update("a")]), false);
    assert.equal(leavesNothing([add("a"), remove("a"), remove("a")]), false);
    assert.equal(leavesNothing([add("a"), add("a"), remove("a")]), false);
    assert.equal(leavesNothing([remove("star")]), false);
    assert.equal(leavesNothing([update("star"), add("a"), remove("a")]), false);
    assert.equal(
      leavesNothing([
        add("a"),
        { type: "set-guides", guides: [] },
        remove("a"),
      ]),
      false,
    );
  });

  it("keep a joined step that changes the drawing", () => {
    const history = new History(welcomeDocument());
    const user = { kind: "user" } as const;
    history.commit({
      label: "Add",
      author: user,
      operations: [add("a")],
      joins: "k",
    });
    history.commit({
      label: "Name",
      author: user,
      operations: [update("a")],
      joins: "k",
    });
    assert.deepEqual(
      history.steps.map((step) => step.label),
      ["Add"],
    );
    assert.equal(history.document.objects.a?.name, "Muster");
  });
});

describe("the words typed before the field of a new text is there", () => {
  const key = (name: string, more: object = {}) => ({
    key: name,
    ctrlKey: false,
    metaKey: false,
    ...more,
  });
  const start: TypedAhead = { words: null, leave: false };

  it("gather the letters, Backspace and the wish to leave", () => {
    let typed = start;
    for (const letter of ["A", "n", "n", "a", "😀"]) {
      typed = typeAhead(typed, key(letter)) ?? typed;
    }
    assert.deepEqual(typed, { words: "Anna😀", leave: false });
    typed = typeAhead(typed, key("Backspace")) ?? typed;
    assert.equal(typed.words, "Anna");
    // Backspace before any letter empties the words that were there to type over.
    assert.deepEqual(typeAhead(start, key("Backspace")), {
      words: "",
      leave: false,
    });
    assert.deepEqual(typeAhead(typed, key("Escape")), {
      words: "Anna",
      leave: true,
    });
    assert.deepEqual(typeAhead(start, key("Enter")), {
      words: null,
      leave: true,
    });
  });

  it("let shortcuts and other keys pass, and every key once they left", () => {
    assert.equal(typeAhead(start, key("z", { ctrlKey: true })), null);
    assert.equal(typeAhead(start, key("z", { metaKey: true })), null);
    assert.equal(typeAhead(start, key("Shift")), null);
    assert.equal(typeAhead(start, key("ArrowLeft")), null);
    assert.equal(typeAhead({ words: "A", leave: true }, key("b")), null);
  });
});
