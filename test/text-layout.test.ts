import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mainFont } from "../src/main/font.ts";
import { TOOLS, type Workspace } from "../src/main/mcp/tools.ts";
import { fieldEdit, inspect } from "../src/renderer/inspector.ts";
import { type Outline, textEdit } from "../src/renderer/tools/text.ts";
import { History } from "../src/shared/document/history.ts";
import { DocumentError, type Text } from "../src/shared/document/model.ts";
import { apply, applyAll } from "../src/shared/document/operations.ts";
import {
  layoutOf,
  layoutProblem,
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
