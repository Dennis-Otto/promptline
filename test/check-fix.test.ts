// The fix of a finding of the check with a click (src/shared/document/check-fix.ts):
// doubled objects and lines go and outlines close, each checked by the check itself
// after it; what takes a decision or is locked has none.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkListHtml } from "../src/renderer/check-list.ts";
import { checkDocument, type Finding } from "../src/shared/document/check.ts";
import { fixEdit, GAP_CLOSED } from "../src/shared/document/check-fix.ts";
import type { Document, DrawObject } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { textOf } from "../src/shared/i18n.ts";
import { design, layer, path, rect } from "./solid-geometry-fixtures.ts";

/** A drawing of objects on one layer that cuts. */
const cut = (...objects: DrawObject[]) =>
  design([[layer("cut", "cut"), objects]]);

/** The findings of a drawing, by their kinds. */
const kindsOf = (document: Document) =>
  checkDocument(document).map((finding) => finding.kind);

/** The drawing once the fix of its one finding of a kind ran, with the label of the step. */
function fixed(document: Document, kind: Finding["kind"]) {
  const finding = checkDocument(document).find((each) => each.kind === kind);
  assert.ok(finding, `no finding ${kind}`);
  const fix = fixEdit(document, finding);
  assert.ok(fix, `no fix for ${kind}`);
  return {
    label: fix.label,
    document: applyAll(document, fix.operations).document,
  };
}

/** Whether the first finding of a kind has a fix. */
function fixes(document: Document, kind: Finding["kind"]): boolean {
  const finding = checkDocument(document).find((each) => each.kind === kind);
  assert.ok(finding, `no finding ${kind}`);
  return fixEdit(document, finding) !== null;
}

describe("the fix of doubled objects", () => {
  it("keeps the lowest of several on each other", () => {
    const made = fixed(
      cut(
        rect("a", 10, 10, 20, 20),
        rect("b", 10, 10, 20, 20),
        rect("c", 10, 10, 20, 20),
        rect("other", 60, 10, 20, 20),
      ),
      "duplicate",
    );
    assert.equal(made.label, "Remove 2 doubled object(s)");
    assert.deepEqual(Object.keys(made.document.objects), ["a", "other"]);
    assert.deepEqual(kindsOf(made.document), []);
  });

  it("takes the free one of a pair, and the group that it leaves empty", () => {
    const grouped = applyAll(
      cut(rect("a", 10, 10, 20, 20), rect("b", 10, 10, 20, 20)),
      [
        { type: "add-group", group: { id: "g", name: "Copy" } },
        { type: "update-object", id: "a", patch: { group: "g" } },
        { type: "update-object", id: "b", patch: { locked: true } },
      ],
    ).document;
    const made = fixed(grouped, "duplicate").document;
    assert.deepEqual(Object.keys(made.objects), ["b"]);
    assert.equal(made.groups?.g, undefined);
    const both = applyAll(grouped, [
      { type: "update-object", id: "a", patch: { locked: true } },
    ]).document;
    assert.equal(fixes(both, "duplicate"), false);
    const layered = applyAll(grouped, [
      { type: "update-layer", id: "cut", patch: { locked: true } },
    ]).document;
    assert.equal(fixes(layered, "duplicate"), false);
  });
});

describe("the fix of doubled lines", () => {
  it("takes the second outline of a path away", () => {
    const square = "M10 10 H50 V50 H10 Z";
    const made = fixed(
      cut(path("a", `${square} ${square}`), path("b", "M70 10 h9 v9 h-9 Z")),
      "double-line",
    );
    assert.equal(made.label, "Remove the doubled lines");
    assert.equal(made.document.objects.b?.kind, "path");
    assert.deepEqual(kindsOf(made.document), []);
    assert.equal(
      (made.document.objects.a as { d: string }).d.match(/M/g)?.length,
      1,
    );
  });

  it("leaves two parts that share a line to the user, and a locked path", () => {
    // Of one path as of two: without the line, one of the squares would open.
    assert.equal(
      fixes(
        cut(path("a", "M10 10 h20 v20 h-20 Z M30 10 h20 v20 h-20 Z")),
        "double-line",
      ),
      false,
    );
    assert.equal(
      fixes(
        cut(rect("a", 10, 10, 20, 20), rect("b", 30, 10, 20, 20)),
        "double-line",
      ),
      false,
    );
    const square = "M10 10 H50 V50 H10 Z";
    assert.equal(
      fixes(
        cut(path("a", `${square} ${square}`, { locked: true })),
        "double-line",
      ),
      false,
    );
  });
});

describe("the fix of outlines left open", () => {
  it("closes a gap that is a slip, and leaves a wider one", () => {
    const gap = (width: number) =>
      cut(path("a", `M10 10 H50 V50 H10 V${10 + width}`));
    const made = fixed(gap(GAP_CLOSED - 0.1), "open-cut");
    assert.equal(made.label, "Close 1 outline(s)");
    assert.deepEqual(kindsOf(made.document), []);
    assert.match((made.document.objects.a as { d: string }).d, /Z$/);
    assert.equal(fixes(gap(GAP_CLOSED + 0.1), "open-cut"), false);
  });

  it("joins single lines that meet all round into the lowest of them", () => {
    const made = fixed(
      cut(
        path("a", "M10 10 H50"),
        path("b", "M50 50 V10"),
        path("c", "M50 50 H10"),
        path("d", "M10 50 V10"),
        // Another outline of two lines apart from them, and a line that stays one.
        path("e", "M70 10 H90 V30"),
        path("f", "M90 30 H70 V10.3"),
        path("g", "M100 10 H120"),
      ),
      "open-cut",
    );
    assert.equal(made.label, "Close 2 outline(s)");
    assert.deepEqual(Object.keys(made.document.objects), ["a", "e", "g"]);
    assert.deepEqual(
      checkDocument(made.document).map(({ kind, ids }) => [kind, ids]),
      [["open-cut", ["g"]]],
    );
  });

  it("joins no lines of two layers, groups or processes, nor locked ones", () => {
    const lines = [
      path("a", "M10 10 H50 V50"),
      path("b", "M50 50 H10 V10"),
    ] as const;
    const together = cut(...lines);
    assert.equal(fixes(together, "open-cut"), true);
    const apart = applyAll(together, [
      { type: "add-group", group: { id: "g", name: "Part" } },
      { type: "update-object", id: "b", patch: { group: "g" } },
    ]).document;
    assert.equal(fixes(apart, "open-cut"), false);
    const locked = applyAll(together, [
      { type: "update-object", id: "b", patch: { locked: true } },
    ]).document;
    assert.equal(fixes(locked, "open-cut"), false);
    assert.equal(
      fixes(
        design([
          [layer("cut", "cut"), [lines[0]]],
          [layer("cut-2", "cut"), [lines[1]]],
        ]),
        "open-cut",
      ),
      false,
    );
  });
});

describe("the button of a fix in the list of the check", () => {
  it("stands on a finding that has one, and says what it does", () => {
    const document = cut(
      rect("a", 10, 10, 20, 20),
      rect("b", 10, 10, 20, 20),
      path("open", "M100 100 H120"),
    );
    const html = checkListHtml(
      checkDocument(document),
      document,
      textOf("de"),
      "de",
    );
    assert.deepEqual(html.match(/<button[^>]*data-fix="\d+">[^<]*/g), [
      '<button type="button" class="fix" data-fix="1">Doppelte entfernen',
    ]);
    // Findings of the drawing before, whose objects are gone by now, have none.
    const gone = applyAll(document, [
      { type: "remove-object", id: "b" },
      { type: "remove-object", id: "open" },
    ]).document;
    assert.match(
      checkListHtml(checkDocument(document), gone, textOf("en")),
      /Remove Doubles/,
    );
    const empty = cut();
    assert.doesNotMatch(
      checkListHtml(checkDocument(document), empty, textOf("en")),
      /data-fix/,
    );
  });
});
