import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkListHtml, countOf, worstOf } from "../src/renderer/check-list.ts";
import {
  boxOf,
  checkDocument,
  outlineOf,
} from "../src/shared/document/check.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import { textOf } from "../src/shared/i18n.ts";

const common = {
  transform: [1, 0, 0, 1, 10, 10],
  style: DEFAULT_STYLE,
  process: null,
} as const;
const path = (id: string, d: string, extra: Partial<DrawObject> = {}) =>
  ({ id, name: id, kind: "path", d, ...common, ...extra }) as DrawObject;
const rect = (id: string, width: number, height: number, x = 10) =>
  ({
    id,
    name: id,
    kind: "rect",
    width,
    height,
    cornerRadius: 0,
    ...common,
    transform: [1, 0, 0, 1, x, 10],
  }) as DrawObject;
/** A document of one layer of the process, with the objects on it. */
function plate(process: "cut" | "score" | "none", objects: DrawObject[]) {
  const operations: Operation[] = [
    { type: "update-layer", id: "layer-1", patch: { process } },
    ...objects.map(
      (object, index): Operation => ({
        type: "add-object",
        layer: "layer-1",
        index,
        object,
      }),
    ),
  ];
  return applyAll(createDocument({ width: 100, height: 100 }), operations)
    .document;
}
const kinds = (document: Document) =>
  checkDocument(document).map((finding) => [finding.kind, finding.ids]);

describe("the outline of path data", () => {
  it("takes every point and handle, absolute, and knows whether each part closes", () => {
    assert.deepEqual(outlineOf("M0 0 L10 0 l0 10 h-10 v-5 z"), {
      points: [
        [0, 0],
        [10, 0],
        [10, 10],
        [0, 10],
        [0, 5],
      ],
      closed: true,
    });
    assert.deepEqual(outlineOf("m5 5 10 0 C0 0 1 1 2 2 s3 3 4 4")?.points, [
      [5, 5],
      [15, 5],
      [0, 0],
      [1, 1],
      [2, 2],
      [5, 5],
      [6, 6],
    ]);
    assert.equal(outlineOf("M0 0 L1 1")?.closed, false);
    assert.equal(outlineOf("M0 0 L1 1 Z M5 5 L6 6")?.closed, false);
    assert.equal(outlineOf("M0 0 L1 1 Z M5 5 L6 6 Z Z")?.closed, true);
    assert.equal(outlineOf("")?.closed, false);
    // An arc stays within its radius of its ends.
    assert.deepEqual(outlineOf("M0 0 A5 5 0 0 1 10 0")?.points, [
      [0, 0],
      [-5, -5],
      [15, 5],
      [10, 0],
    ]);
    assert.deepEqual(outlineOf("M0 0 H4 V3")?.points, [
      [0, 0],
      [4, 0],
      [4, 3],
    ]);
    for (const broken of ["X1 1", "M1", "1 1", "M0 0 Z 1 1"]) {
      assert.equal(outlineOf(broken), null, broken);
    }
  });

  it("measures the box of each kind on the artboard; text has none yet", () => {
    assert.deepEqual(boxOf(rect("a", 20, 10)), {
      x: 10,
      y: 10,
      width: 20,
      height: 10,
    });
    const welcome = welcomeDocument();
    assert.deepEqual(boxOf(welcome.objects.circle as DrawObject), {
      x: 170,
      y: 60,
      width: 80,
      height: 80,
    });
    assert.deepEqual(boxOf(path("p", "M0 0 L5 5")), {
      x: 10,
      y: 10,
      width: 5,
      height: 5,
    });
    assert.equal(boxOf(path("p", "M")), null);
    // A text without an outline has none; with one, the box of its outline.
    const { d: _outline, ...bare } = welcome.objects.title as DrawObject & {
      d: string;
    };
    assert.equal(boxOf(bare as DrawObject), null);
    assert.ok(boxOf(welcome.objects.title as DrawObject));
  });
});

describe("the check for the machine", () => {
  it("finds what reaches beyond the artboard, the errors first", () => {
    const document = plate("cut", [
      path("open", "M0 0 L5 5"),
      rect("wide", 200, 10),
    ]);
    assert.deepEqual(kinds(document), [
      ["outside", ["wide"]],
      ["open-cut", ["open"]],
    ]);
  });

  it("finds shapes that lie on each other, and parts too small to cut", () => {
    const document = plate("cut", [
      rect("a", 10, 10),
      rect("b", 10, 10),
      rect("c", 10, 10, 50),
      rect("speck", 0.2, 3),
    ]);
    assert.deepEqual(kinds(document), [
      ["duplicate", ["a", "b"]],
      ["tiny", ["speck"]],
    ]);
    // Scored lines count as twice too; an engraved shape not.
    assert.deepEqual(
      kinds(plate("score", [rect("a", 9, 9), rect("b", 9, 9)])),
      [["duplicate", ["a", "b"]]],
    );
  });

  it("notes layers without a process, hidden ones, and text in the welcome", () => {
    const welcome = welcomeDocument();
    assert.deepEqual(kinds(welcome), []);
    const { d: _outline, ...bare } = welcome.objects.title as DrawObject & {
      d: string;
    };
    const unwritten = applyAll(welcome, [
      { type: "remove-object", id: "title" },
      {
        type: "add-object",
        layer: "engrave",
        index: 2,
        object: bare as DrawObject,
      },
    ]).document;
    assert.deepEqual(kinds(unwritten), [["text", ["title"]]]);
    const document = applyAll(welcome, [
      { type: "update-layer", id: "engrave", patch: { process: "none" } },
      {
        type: "update-object",
        id: "star",
        patch: { process: "engrave-vector" },
      },
      { type: "update-layer", id: "layer-1", patch: { visible: false } },
    ]).document;
    const findings = checkDocument(document);
    assert.deepEqual(
      findings.map((finding) => [finding.kind, finding.ids, finding.layer]),
      [
        ["hidden", ["frame"], "layer-1"],
        ["no-process", ["circle", "title"], "engrave"],
      ],
    );
    // Hidden or empty without a process, there is nothing to say.
    assert.deepEqual(kinds(plate("none", [])), []);
    const hiddenNone = applyAll(plate("none", [rect("a", 5, 5)]), [
      { type: "update-layer", id: "layer-1", patch: { visible: false } },
    ]).document;
    assert.deepEqual(kinds(hiddenNone), []);
  });

  it("counts and lists the findings for the status bar", () => {
    const text = textOf("de");
    const welcome = welcomeDocument();
    assert.equal(worstOf([]), "ok");
    assert.match(checkListHtml([], welcome, text), /Bereit für xTool Studio/);
    const document = applyAll(plate("cut", [rect("wide", 200, 10)]), [
      {
        type: "add-layer",
        layer: {
          id: "plain",
          name: "<Notes>",
          visible: true,
          locked: false,
          process: "none",
          objects: [],
        },
        index: 1,
      },
      {
        type: "add-object",
        layer: "plain",
        index: 0,
        object: rect("note", 5, 5),
      },
    ]).document;
    const findings = checkDocument(document);
    assert.equal(worstOf(findings), "error");
    assert.equal(countOf(findings), 1);
    const html = checkListHtml(findings, document, text);
    assert.match(
      html,
      /<button type="button" class="finding error" data-finding="0"><span class="mark" aria-hidden="true"><\/span>1 Objekt\(e\) ragen über die Arbeitsfläche hinaus\.<\/button>/,
    );
    assert.match(
      html,
      /Die Ebene „&lt;Notes&gt;“ hat für 1 Objekt\(e\) keinen Prozess\./,
    );
  });
});
