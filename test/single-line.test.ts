import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { knownFont, mainFont } from "../src/main/font.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { fontMenuHtml, fontPreviewSvg } from "../src/renderer/inspector.ts";
import { type Outline, textEdit } from "../src/renderer/tools/text.ts";
import { History } from "../src/shared/document/history.ts";
import type { DrawObject, Style } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import {
  isSingleLine,
  paintFor,
  SINGLE_LINE_FAMILIES,
  SINGLE_LINE_STROKE,
  singleLineFont,
} from "../src/shared/document/single-line.ts";
import {
  capShare,
  missingCharacters,
  type OutlineFont,
  sizeForCaps,
  textOutline,
  textWidth,
} from "../src/shared/document/text.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

/** The height of path data, in mm. */
function heightOf(d: string): number {
  const numbers = d.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [];
  const ys = numbers.filter((_, at) => at % 2 === 1);
  return Math.max(...ys) - Math.min(...ys);
}

describe("the single-line fonts", () => {
  it("are four, each a font of the text whose glyphs are open strokes", () => {
    assert.deepEqual(SINGLE_LINE_FAMILIES, [
      "Hershey Sans",
      "Hershey Script",
      "EMS Readability",
      "EMS Allure",
    ]);
    assert.equal(isSingleLine("Hershey Sans"), true);
    assert.equal(isSingleLine("Inter"), false);
    assert.equal(isSingleLine("constructor"), false);
    assert.equal(singleLineFont("Inter"), null);
    for (const family of SINGLE_LINE_FAMILIES) {
      const font = singleLineFont(family);
      assert.ok(font, family);
      // Made once.
      assert.equal(singleLineFont(family), font);
      // Strokes, never closed, with the umlauts and the sharp s of German.
      const d = textOutline(font, "Größe Äpfel", 10) ?? "";
      assert.match(d, /^M/, family);
      assert.doesNotMatch(d, /[Zz]/, family);
      for (const character of "ÄÖÜäöüß") {
        assert.ok(textOutline(font, character, 10), `${family} ${character}`);
      }
    }
  });

  it("know the height of their capitals, and lay out what they lack as a space", () => {
    const font = singleLineFont("Hershey Sans");
    assert.ok(font);
    // The H of Hershey Sans is 662 of 1000 high.
    assert.equal(capShare(font), 0.662);
    const size = sizeForCaps(font, 10);
    assert.ok(
      Math.abs(heightOf(textOutline(font, "H", size) ?? "") - 10) < 0.01,
    );
    // A character that no glyph has, and a space, draw nothing but take a place.
    assert.equal(textOutline(font, "→ ", 10), null);
    const apart = textOutline(font, "H→H", 10) ?? "";
    const close = textOutline(font, "HH", 10) ?? "";
    assert.notEqual(apart, close);
    // The main process has them at hand, as the texts along a curve need them.
    assert.equal(
      knownFont(welcomeDocument(), "Hershey Script"),
      singleLineFont("Hershey Script"),
    );
    assert.equal(knownFont(welcomeDocument(), "Inter"), mainFont());
  });

  it("draw the quotes, the apostrophe and the dots that they lack by others of theirs", () => {
    for (const family of SINGLE_LINE_FAMILIES) {
      const font = singleLineFont(family) as OutlineFont;
      assert.deepEqual(
        missingCharacters(font, "Anna’s ‘Café’ ‚so‘ „Hallo“ … STRAẞE"),
        [],
        family,
      );
      const strokes = (words: string) => textOutline(font, words, 10);
      assert.equal(strokes("Anna’s"), strokes("Anna's"), family);
      // Two commas close to each other on the line, three points apart.
      const parts = (words: string) => strokes(words)?.split("M").length ?? 0;
      assert.equal(parts("„") - 1, 2 * (parts(",") - 1), family);
      assert.equal(parts("…") - 1, 3 * (parts(".") - 1), family);
      assert.ok(textWidth(font, "„", 10) < 2 * textWidth(font, ",", 10));
      assert.equal(heightOf(strokes("„") ?? ""), heightOf(strokes(",") ?? ""));
      // One that they have none for stays missing.
      assert.deepEqual(missingCharacters(font, "a→"), ["→"]);
    }
  });

  it("make the letters with marks that they lack of those that they have, in their own hand", () => {
    const names = [
      "Łukasz Jiří Đorđe Şükrü Yıldız İnci Žofie Gergő Ștefan Ďábel Ľuboš ťuk",
      "Ærø Œuvre Æsop cœur Søren Åse ąęćńśźżłđ ůğăį Ķīļģā ŰŐ",
      "a\u2010b\u2011c\u2009d\u202Fe 5 − 3 • x",
    ];
    for (const family of SINGLE_LINE_FAMILIES) {
      const font = singleLineFont(family) as OutlineFont;
      for (const words of names) {
        assert.deepEqual(missingCharacters(font, words), [], family);
      }
      const strokes = (letter: string) => textOutline(font, letter, 100) ?? "";
      const box = (d: string) => {
        const numbers = (d.match(/-?\d+(?:\.\d+)?/g) as string[]).map(Number);
        const xs = numbers.filter((_, at) => at % 2 === 0);
        const ys = numbers.filter((_, at) => at % 2 === 1);
        return {
          left: Math.min(...xs),
          right: Math.max(...xs),
          top: Math.min(...ys),
          bottom: Math.max(...ys),
        };
      };
      for (const [letter, own] of [
        ["ć", "c"],
        ["ř", "r"],
        ["ŵ", "w"],
        ["ő", "o"],
        ["ğ", "g"],
        ["ż", "z"],
        ["ů", "u"],
        ["ī", "ı"],
        ["Ň", "N"],
      ] as const) {
        // The letter as it is, and its mark clear above it, over its middle.
        const [whole, plain] = [strokes(letter), strokes(own)];
        assert.ok(whole.startsWith(plain), `${family} ${letter}`);
        assert.doesNotMatch(whole, /[Zz]/);
        const [mark, under] = [box(whole.slice(plain.length)), box(plain)];
        assert.ok(mark.bottom < under.top, `${family} ${letter}`);
        assert.ok(
          mark.left > under.left - 12 && mark.right < under.right + 12,
          `${family} ${letter}`,
        );
        assert.equal(textWidth(font, letter, 100), textWidth(font, own, 100));
      }
      for (const [letter, own] of [
        ["ș", "s"],
        ["Ţ", "T"],
        ["ę", "e"],
      ] as const) {
        const [whole, plain] = [strokes(letter), strokes(own)];
        assert.ok(whole.startsWith(plain), `${family} ${letter}`);
        assert.ok(box(whole).bottom > box(plain).bottom, `${family} ${letter}`);
      }
      // An ı is an i without its dot, and a dotted letter gives it up for its mark.
      assert.equal(box(strokes("ı")).bottom, box(strokes("i")).bottom);
      assert.ok(box(strokes("ı")).top > box(strokes("i")).top);
      // A stroke goes through the letter, and the caron of a tall one stands beside it.
      for (const [letter, own] of [
        ["ł", "l"],
        ["Đ", "D"],
      ] as const) {
        assert.equal(
          strokes(letter).split("M").length - strokes(own).split("M").length,
          1,
        );
        assert.equal(box(strokes(letter)).top, box(strokes(own)).top);
      }
      assert.ok(textWidth(font, "ľ", 100) > textWidth(font, "l", 100));
      // The two letters of an æ meet, no wider than one after the other.
      assert.ok(textWidth(font, "æ", 100) <= textWidth(font, "ae", 100));
      // One with two marks, one with a mark that no font of these has, and one of
      // another script stay missing.
      assert.deepEqual(missingCharacters(font, "ǖảЖ"), ["ǖ", "ả", "Ж"]);
    }
    // The Å of the script is of the script, not that of the sans.
    const [sans, script] = ["Hershey Sans", "Hershey Script"].map((family) =>
      textOutline(singleLineFont(family) as OutlineFont, "Åå", 10),
    );
    assert.notEqual(sans, script);
  });

  it("stroke a text that goes into one, and fill it again out of it", () => {
    const filled: Style = { fill: "#112233", stroke: null, strokeWidth: 0 };
    assert.equal(paintFor(filled, "Inter", "Arial"), null);
    assert.equal(paintFor(filled, "Hershey Sans", "EMS Allure"), null);
    assert.deepEqual(paintFor(filled, "Inter", "Hershey Sans"), {
      fill: null,
      stroke: "#112233",
      strokeWidth: SINGLE_LINE_STROKE,
    });
    assert.deepEqual(
      paintFor(
        { fill: "#112233", stroke: "#445566", strokeWidth: 0.5 },
        "Inter",
        "Hershey Sans",
      ),
      { fill: null, stroke: "#445566", strokeWidth: 0.5 },
    );
    assert.deepEqual(
      paintFor(
        { fill: null, stroke: null, strokeWidth: 0 },
        "Inter",
        "Hershey Sans",
      ),
      { fill: null, stroke: "#000000", strokeWidth: SINGLE_LINE_STROKE },
    );
    const stroked: Style = { fill: null, stroke: "#aa0000", strokeWidth: 0.3 };
    assert.equal(paintFor(stroked, "Inter", "Hershey Sans"), null);
    assert.deepEqual(paintFor(stroked, "Hershey Sans", "Inter"), {
      fill: "#aa0000",
      stroke: null,
      strokeWidth: 0,
    });
    assert.deepEqual(
      paintFor(
        { fill: null, stroke: null, strokeWidth: 0 },
        "Hershey Sans",
        "Inter",
      ),
      { fill: "#000000", stroke: null, strokeWidth: 0 },
    );
    assert.equal(paintFor(filled, "Hershey Sans", "Inter"), null);
  });

  it("are written by the chat as strokes on a layer that scores", () => {
    const space: Workspace = {
      history: new History(welcomeDocument()),
      client: "Test agent",
      changed: () => {},
    };
    const call = (name: string, args: Record<string, unknown>) =>
      (TOOLS.find((each) => each.name === name) as (typeof TOOLS)[number]).run(
        space,
        args as never,
      ) as Record<string, unknown>;
    const layers = () => space.history.document.layers;
    const before = layers().length;
    const first = call("add_text", {
      text: "Für Oma",
      x: 10,
      y: 10,
      fontFamily: "EMS Allure",
      capHeight: 8,
    });
    // A new layer that scores, as there was none.
    assert.equal(layers().length, before + 1);
    const score = layers().at(-1);
    assert.deepEqual([score?.process, score?.name], ["score", "Score"]);
    assert.equal(first.layer, score?.id);
    const text = space.history.document.objects[
      first.id as string
    ] as DrawObject & { d: string };
    assert.deepEqual(text.style, {
      fill: null,
      stroke: "#000000",
      strokeWidth: SINGLE_LINE_STROKE,
    });
    assert.doesNotMatch(text.d, /[Zz]/);
    // The next one takes that layer, in its colour and width.
    const second = call("add_text", {
      text: "Hallo",
      x: 0,
      y: 30,
      fontFamily: "Hershey Sans",
      fill: "#ff0000",
      strokeWidth: 0.1,
    });
    assert.equal(second.layer, score?.id);
    assert.deepEqual(
      space.history.document.objects[second.id as string]?.style,
      { fill: null, stroke: "#ff0000", strokeWidth: 0.1 },
    );
    // A layer that is given is taken.
    const third = call("add_text", {
      text: "Hi",
      x: 0,
      y: 50,
      fontFamily: "Hershey Sans",
      layer: "engrave",
    });
    assert.equal(third.layer, "engrave");
    // A text of Inter goes into one and out of it again, stroked and then filled.
    call("update_object", { id: "title", fontFamily: "Hershey Script" });
    const title = () =>
      space.history.document.objects.title as DrawObject & {
        d: string;
        fontFamily: string;
      };
    assert.equal(title().fontFamily, "Hershey Script");
    assert.equal(title().style.fill, null);
    assert.ok(title().style.stroke);
    call("update_object", { id: "title", fontFamily: "Inter" });
    assert.ok(title().style.fill);
    call("update_object", { id: "title", fontSize: 9 });
    assert.ok(title().style.fill);
  });

  it("are listed for the chat and in the menu of the fonts", async () => {
    const space: Workspace = {
      history: new History(welcomeDocument()),
      client: "Test agent",
      changed: () => {},
    };
    const listed = (await (
      TOOLS.find((each) => each.name === "list_fonts") as (typeof TOOLS)[number]
    ).run(space, {} as never)) as { singleLine: string[] };
    assert.deepEqual(listed.singleLine, SINGLE_LINE_FAMILIES);
    const menu = fontMenuHtml(
      { document: [], system: ["Arial", "Hershey Sans"] },
      "Inter",
      "de",
    );
    assert.match(menu, /Einlinig, zum Linien-Gravieren/);
    assert.equal(menu.split('data-family="Hershey Sans"').length, 2);
    assert.match(
      fontPreviewSvg("M0 0L1 1", [0, 0, 1, 1], true),
      /fill="none" stroke="currentColor"/,
    );
    assert.match(
      fontPreviewSvg("M0 0L1 1", [0, 0, 1, 1]),
      /fill="currentColor"/,
    );
  });

  it("stroke a text whose font the inspector changes", () => {
    const document = welcomeDocument();
    const outline: Outline = (words, size, layout, family) => {
      const font = singleLineFont(family ?? "Inter") ?? (mainFont() as never);
      return textOutline(font, words, size, layout);
    };
    const refused = { size: "no size", empty: "no letter" };
    const edit = textEdit(
      document,
      "title",
      { fontFamily: "EMS Readability" },
      outline,
      refused,
    );
    assert.ok(edit && typeof edit !== "string");
    const after = applyAll(document, edit.operations).document.objects.title;
    assert.equal(after?.style.fill, null);
    // A change of the size alone leaves the paint.
    const sized = textEdit(
      document,
      "title",
      { fontSize: 20 },
      outline,
      refused,
    );
    assert.ok(sized && typeof sized !== "string");
    assert.equal(
      "style" in
        (sized.operations[0] as { patch: Record<string, unknown> }).patch,
      false,
    );
  });
});
