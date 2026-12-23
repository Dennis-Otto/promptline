import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mainFont } from "../src/main/font.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { fieldEdit, inspect } from "../src/renderer/inspector.ts";
import { type Outline, textEdit } from "../src/renderer/tools/text.ts";
import { History } from "../src/shared/document/history.ts";
import { DocumentError, type Text } from "../src/shared/document/model.ts";
import { apply, applyAll } from "../src/shared/document/operations.ts";
import {
  layoutOf,
  layoutProblem,
  movedPath,
  type TextLayout,
  textOutline,
} from "../src/shared/document/text.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

/** A font whose glyphs are half an em wide and draw a move to where they start. */
const flat = {
  unitsPerEm: 1000,
  ascender: 800,
  charToGlyph: () => ({
    advanceWidth: 500,
    getPath: (x: number, y: number) => ({ toPathData: () => `M${x} ${y}` }),
  }),
  getKerningValue: () => 0,
};
const at = (text: string, layout?: TextLayout) =>
  textOutline(flat, text, 10, layout);

const outline: Outline = (text, size, layout) =>
  textOutline(mainFont(), text, size, layout);
const refused = { size: "no size", empty: "no letter", layout: "no height" };

describe("the layout of a text", () => {
  it("spaces the letters, the lines, and lines them up on a side", () => {
    assert.equal(at("ab"), "M0 8 M5 8");
    assert.equal(at("ab", { letterSpacing: 1 }), "M0 8 M6 8");
    assert.equal(at("a\na"), "M0 8 M0 20");
    assert.equal(at("a\na", { lineHeight: 2 }), "M0 8 M0 28");
    assert.equal(at("ab\na", { align: "center" }), "M0 8 M5 8 M2.5 20");
    assert.equal(at("ab\na", { align: "right" }), "M0 8 M5 8 M5 20");
    assert.equal(at("ab\na", { align: "left" }), "M0 8 M5 8 M0 20");
  });

  it("moves the points of absolute path data, as opentype.js writes it", () => {
    assert.equal(
      movedPath("M1 2L3 4Q5 6 7 8C1 1 2 2 3 3Z", (x, y) => [x + 1, y * 2]),
      "M 2 4 L 4 8 Q 6 12 8 16 C 2 2 3 4 4 6 Z",
    );
    assert.equal(
      movedPath("", (x, y) => [x, y]),
      "",
    );
  });

  it("runs along a circle, its middle at the top, or at the bottom below 0", () => {
    const points = (text: string, layout: TextLayout) =>
      (at(text, layout) ?? "")
        .split("M")
        .filter(Boolean)
        .map((each) => each.trim().split(" ").map(Number));
    // Each point is where a glyph starts, its left edge on the line: a at the left
    // end, b at the middle, where the circle is at its top.
    const [a, b] = points("ab", { arc: 100 });
    assert.ok(a && b);
    assert.ok(Math.abs((a[0] as number) - 0) < 0.01);
    assert.ok(Math.abs((b[0] as number) - 5) < 0.01);
    // Along the top of a circle, the left end drops below the line.
    assert.ok((a[1] as number) > 8.05 && (a[1] as number) < 8.15);
    assert.ok((b[1] as number) < 8);
    // Along the bottom of one, it rises above it.
    const [low] = points("ab", { arc: -100 });
    assert.ok(low && (low[1] as number) < 7.95);
    // 0 is straight; a second line lies a line height below the first.
    assert.equal(at("ab", { arc: 0 }), at("ab"));
    const two = points("a\na", { arc: 100, align: "center" });
    assert.ok((two[1]?.[1] as number) > (two[0]?.[1] as number) + 11);
    const right = points("ab\na", { arc: 100, align: "right" });
    assert.ok((right[2]?.[0] as number) > (right[0]?.[0] as number));
    // Glyphs that draw nothing, as spaces, leave nothing on the arc either.
    const blank = {
      ...flat,
      charToGlyph: () => ({
        advanceWidth: 250,
        getPath: () => ({ toPathData: () => "" }),
      }),
    };
    assert.equal(textOutline(blank, "  ", 10, { arc: 50 }), null);
    // A glyph without an advance turns about where it starts.
    const narrow = {
      ...flat,
      charToGlyph: () => ({
        getPath: (x: number, y: number) => ({ toPathData: () => `M${x} ${y}` }),
      }),
    };
    assert.equal(textOutline(narrow, "a", 10, { arc: 50 }), "M 0 8");
    assert.match(String(layoutProblem({ arc: Number.NaN })), /arc/);
  });

  it("refuses a spacing that is no length, a height of nothing, and a side it doesn't know", () => {
    assert.equal(layoutProblem({ letterSpacing: -0.5, lineHeight: 1 }), null);
    assert.match(
      String(layoutProblem({ letterSpacing: Number.NaN })),
      /letter spacing/,
    );
    assert.match(String(layoutProblem({ lineHeight: 0 })), /line height/);
    assert.match(
      String(layoutProblem({ align: "justify" as never })),
      /left, the center or the right/,
    );
    assert.deepEqual(layoutOf({ lineHeight: 1.5, letterSpacing: undefined }), {
      lineHeight: 1.5,
    });
    const document = welcomeDocument();
    assert.throws(
      () =>
        apply(document, {
          type: "update-object",
          id: "title",
          patch: { lineHeight: 0 },
        }),
      /layout of the object title is wrong/,
    );
    assert.throws(
      () =>
        apply(document, {
          type: "update-object",
          id: "frame",
          patch: { align: "center" },
        }),
      DocumentError,
    );
  });

  it("changes in the inspector and its outline with it", () => {
    const document = welcomeDocument();
    const spaced = textEdit(
      document,
      "title",
      { letterSpacing: 1 },
      outline,
      refused,
    );
    assert.ok(spaced && typeof spaced !== "string");
    assert.equal(spaced.label, "Change the layout of the text");
    const after = applyAll(document, spaced.operations).document;
    const title = after.objects.title as Text;
    assert.equal(title.letterSpacing, 1);
    assert.notEqual(title.d, (document.objects.title as Text).d);
    assert.equal(
      textEdit(after, "title", { letterSpacing: 1 }, outline, refused),
      null,
    );
    assert.equal(
      textEdit(document, "title", { lineHeight: 0 }, outline, refused),
      "no height",
    );
    assert.equal(
      textEdit(document, "title", { lineHeight: -1 }, outline, {
        size: "no size",
        empty: "no letter",
      }),
      "no size",
    );
    const bounds = () => [0, 0, 1, 1] as const;
    const inspection = inspect(after, ["title"], bounds, "de");
    assert.deepEqual(
      inspection.fields
        .filter((each) => ["letterSpacing", "lineHeight"].includes(each.key))
        .map((each) => [each.label, each.value]),
      [
        ["Zeichenabstand", "1"],
        ["Zeilenhöhe", "1,2"],
      ],
    );
    assert.deepEqual(
      inspection.actions?.map((action) => [action.act, action.pressed]),
      [
        ["textAlign:left", true],
        ["textAlign:center", false],
        ["textAlign:right", false],
      ],
    );
    assert.equal(fieldEdit(after, ["title"], "lineHeight", "2", bounds), null);
  });

  it("comes from the chat, on a new text and on one that is there", () => {
    const space: Workspace = {
      history: new History(welcomeDocument()),
      client: "Test agent",
      changed: () => {},
    };
    const call = (name: string, args: Record<string, unknown>) =>
      TOOLS.find((each) => each.name === name)?.run(space, args as never) as {
        id: string;
      };
    const { id } = call("add_text", {
      text: "Two\nlines",
      x: 10,
      y: 10,
      letterSpacing: 0.5,
      align: "center",
    });
    const written = space.history.document.objects[id] as Text;
    assert.equal(written.letterSpacing, 0.5);
    assert.equal(written.align, "center");
    assert.equal(written.lineHeight, undefined);
    call("update_object", { id, lineHeight: 1.5 });
    call("update_object", { id, arc: 60 });
    assert.equal((space.history.document.objects[id] as Text).arc, 60);
    const changed = space.history.document.objects[id] as Text;
    assert.equal(changed.lineHeight, 1.5);
    assert.equal(changed.align, "center");
    assert.notEqual(changed.d, written.d);
    // The side alone outlines the text anew too.
    call("update_object", { id, align: "right" });
    const right = space.history.document.objects[id] as Text;
    assert.equal(right.align, "right");
    assert.notEqual(right.d, changed.d);
  });
});
