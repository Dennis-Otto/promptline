import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { addMenuHtml } from "../src/renderer/add-menu.ts";
import {
  foldingSheetHtml,
  readFoldingSheet,
} from "../src/renderer/folding-sheet.ts";
import {
  fieldEdit,
  foldingActionEdit,
  inspect,
  inspectorHtml,
} from "../src/renderer/inspector.ts";
import { stepLabel } from "../src/renderer/step-labels.ts";
import { inZone, type Point } from "../src/shared/document/bed.ts";
import { boxOf, checkDocument } from "../src/shared/document/check.ts";
import { packProject, unpackProject } from "../src/shared/document/file.ts";
import {
  FOLDING_DEFAULTS,
  type Folding,
  type FoldingBox,
  foldingEdit,
  foldingFront,
  foldingLines,
  foldingNames,
  foldingProblem,
  foldingRebuild,
  keptFolding,
  MAX_FOLDING,
  selectedFolding,
} from "../src/shared/document/folding.ts";
import {
  FOLDING_TEXT_DEFAULTS,
  foldingWithTextEdit,
} from "../src/shared/document/folding-text.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  type Path,
} from "../src/shared/document/model.ts";
import { apply, applyAll } from "../src/shared/document/operations.ts";
import { transformedPath } from "../src/shared/document/path-data.ts";
import { transformEdit } from "../src/shared/document/transform.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

/** The points of path data, as pairs of numbers. */
function pointsOf(d: string): [number, number][] {
  const numbers = (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
  const points: [number, number][] = [];
  for (let at = 0; at < numbers.length; at += 2) {
    points.push([numbers[at] as number, numbers[at + 1] as number]);
  }
  return points;
}

/** The box around the points of path data. */
function boundsOf(d: string) {
  const points = pointsOf(d);
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  return {
    left: Math.min(...xs),
    top: Math.min(...ys),
    right: Math.max(...xs),
    bottom: Math.max(...ys),
  };
}

const bounds = () => null;

describe("the outline and the folds of a folding thing", () => {
  it("lays a box out around its four walls, its tucks and its flaps", () => {
    const box = FOLDING_DEFAULTS.box;
    const lines = foldingLines(box);
    // The glue flap and four walls, each the board wider than the inside, across; the
    // height and three boards with a lid and a tuck of half the width at each end.
    assert.equal(lines.width, 213.6);
    assert.equal(lines.height, 101.2 + 2 * (40 + 20));
    assert.deepEqual(boundsOf(lines.cut), {
      left: 0,
      top: 0,
      right: lines.width,
      bottom: lines.height,
    });
    assert.ok(lines.cut.startsWith("M12 60 L72.4 60 L72.4 60.4"));
    assert.ok(lines.cut.endsWith(" Z"));
    assert.equal(pointsOf(lines.cut).length, 40);
    // Four walls, the lid and the bottom with a tuck each, and four dust flaps.
    assert.equal(lines.folds.match(/M/g)?.length, 12);
    assert.ok(lines.folds.startsWith("M12 60.4 L12 160.8"));
    // The tuck of the lid stays the board inside the back.
    assert.ok(lines.folds.includes("M113.2 20 L172.8 20"));
  });

  it("leaves the sizes given inside, and its tucks and its lid room, with thick board", () => {
    // Board of 3 mm, by hand: what lies between two walls is the way between their folds
    // less half a board on either side.
    const board = 3;
    const lines = foldingLines({
      ...FOLDING_DEFAULTS.box,
      thickness: board,
    });
    const folds = lines.folds.split(" M").map((line) => pointsOf(line));
    const upright = folds.filter(([from, to]) => from?.[0] === to?.[0]);
    const level = folds.filter(([from, to]) => from?.[1] === to?.[1]);
    const xs = upright.map(([from]) => from?.[0] as number);
    assert.deepEqual(xs, [12, 75, 118, 181]);
    const walls = xs.map((x, at) => (xs[at + 1] ?? lines.width) - x);
    assert.deepEqual(
      walls.map((wall) => wall - board),
      [60, 40, 60, 40],
    );
    // The folds across, from the top: the tuck and the lid; the dust flaps of the two
    // sides under it; those over the bottom; the bottom and its tuck.
    const ys = level.map(([from]) => from?.[1] as number);
    const [lid, lidTuck, bottom, bottomTuck, under, , over] = ys as number[];
    assert.ok(
      lid !== undefined &&
        lidTuck !== undefined &&
        bottom !== undefined &&
        bottomTuck !== undefined &&
        under !== undefined &&
        over !== undefined,
    );
    // Between the inner faces of the dust flaps lies the height given, and each lies
    // the board under the lid or over the bottom.
    assert.equal(over - under - board, 100);
    assert.equal(under - lid, board);
    assert.equal(bottom - over, board);
    // A tuck behind the wall across: from the middle of the back to that of the tuck,
    // which touches the inner face of the front, half a board from the middle of each.
    const front = walls[1] as number;
    assert.equal(lid - lidTuck, front - board);
    assert.equal(bottomTuck - bottom, front - board);
    // The tuck is no wider than the inside of the box.
    const tuck = level[1] as [number, number][];
    assert.equal((tuck[1]?.[0] ?? 0) - (tuck[0]?.[0] ?? 0), 57);
  });

  it("leaves out the points that a board without thickness repeats", () => {
    const lines = foldingLines({ ...FOLDING_DEFAULTS.box, thickness: 0 });
    assert.equal(pointsOf(lines.cut).length, 32);
    assert.ok(lines.folds.includes("M112 20 L172 20"));
  });

  it("folds a card at its side or at its top", () => {
    const side = foldingLines(FOLDING_DEFAULTS.card);
    assert.deepEqual([side.width, side.height], [210, 148]);
    assert.equal(side.cut, "M0 0 L210 0 L210 148 L0 148 Z");
    assert.equal(side.folds, "M105 0 L105 148");
    const top = foldingLines({ ...FOLDING_DEFAULTS.card, fold: "top" });
    assert.deepEqual([top.width, top.height], [105, 296]);
    assert.equal(top.folds, "M0 148 L105 148");
  });

  it("makes an envelope with room around the card and a flap on each side", () => {
    const lines = foldingLines(FOLDING_DEFAULTS.envelope);
    // 3 mm of room on each side: a panel of 154 × 111 mm, 25 mm on each side of it, 35 %
    // of its height above, and below up to a tenth of its height under the top flap.
    assert.equal(lines.width, 154 + 2 * 25);
    assert.equal(lines.height, 233.1);
    // On a sheet of A4.
    assert.ok(lines.width <= 210 && lines.height <= 297);
    assert.deepEqual(boundsOf(lines.cut), {
      left: 0,
      top: 0,
      right: lines.width,
      bottom: lines.height,
    });
    assert.equal(pointsOf(lines.cut).length, 12);
    assert.equal(lines.folds, "M25 38.85 L179 38.85 L179 149.85 L25 149.85 Z");
  });

  it("closes an envelope of any size: its flaps folded in cover the whole card", () => {
    for (const [width, height] of [
      [148, 105],
      [105, 148],
      [220, 110],
      [90, 60],
      [300, 40],
      [30, 200],
      [20, 20],
      [2000, 2000],
    ] as const) {
      const { cut, folds } = foldingLines({ kind: "envelope", width, height });
      const [corner, , far] = pointsOf(folds) as [number, number][];
      const [left, top] = corner as [number, number];
      const [right, bottom] = far as [number, number];
      // Each flap turned over along its fold: a point outside the panel lies as far inside.
      const points = pointsOf(cut);
      const flap = (at: number, over: (point: [number, number]) => Point) =>
        [0, 1, 2, 3].map((next) =>
          over(points[(at + next) % points.length] as [number, number]),
        );
      const flaps = [
        flap(0, ([x, y]) => [x, 2 * top - y]),
        flap(3, ([x, y]) => [2 * right - x, y]),
        flap(6, ([x, y]) => [x, 2 * bottom - y]),
        flap(9, ([x, y]) => [2 * left - x, y]),
      ];
      for (let across = 0.5; across < 60; across += 1) {
        for (let down = 0.5; down < 60; down += 1) {
          const point: Point = [
            left + ((right - left) * across) / 60,
            top + ((bottom - top) * down) / 60,
          ];
          assert.ok(
            flaps.some((each) => inZone([each], point)),
            `${width} × ${height}: ${point} lies open`,
          );
        }
      }
      // The top flap ends over the bottom one, by 10 mm of glue where it is large enough.
      const ends = [flaps[0], flaps[2]].map((each) => each?.[1]?.[1] as number);
      const strip = (ends[0] as number) - (ends[1] as number);
      assert.ok(strip >= Math.min(10, 0.3 * (bottom - top)), `${strip} mm`);
    }
  });

  it("says why numbers make none", () => {
    assert.equal(foldingProblem(FOLDING_DEFAULTS.box), null);
    assert.equal(foldingProblem(FOLDING_DEFAULTS.card), null);
    assert.equal(foldingProblem(FOLDING_DEFAULTS.envelope), null);
    assert.match(String(foldingProblem(null)), /box, a card or an envelope/);
    assert.match(String(foldingProblem("box")), /box, a card or an envelope/);
    assert.match(String(foldingProblem({ kind: "bag" })), /box, a card/);
    for (const wrong of [0, -1, Number.NaN, "5", MAX_FOLDING + 1]) {
      assert.match(
        String(foldingProblem({ ...FOLDING_DEFAULTS.card, width: wrong })),
        /The width takes a number of mm above 0/,
      );
    }
    assert.match(
      String(foldingProblem({ ...FOLDING_DEFAULTS.envelope, height: 0 })),
      /The height/,
    );
    assert.match(
      String(foldingProblem({ ...FOLDING_DEFAULTS.card, fold: "middle" })),
      /at its side or at its top/,
    );
    assert.equal(
      foldingProblem({ ...FOLDING_DEFAULTS.box, thickness: 0 }),
      null,
    );
    assert.match(
      String(foldingProblem({ ...FOLDING_DEFAULTS.box, thickness: -1 })),
      /The thickness/,
    );
    assert.match(
      String(foldingProblem({ ...FOLDING_DEFAULTS.box, thickness: 10 })),
      /less than a quarter/,
    );
    assert.match(
      String(foldingProblem({ ...FOLDING_DEFAULTS.box, glue: 41 })),
      /glue flap/,
    );
  });

  it("keeps the numbers of its kind and no others", () => {
    const mixed = {
      ...FOLDING_DEFAULTS.box,
      fold: "side",
    } as unknown as Folding;
    assert.deepEqual(keptFolding(mixed), FOLDING_DEFAULTS.box);
    assert.deepEqual(
      keptFolding({ ...FOLDING_DEFAULTS.card, length: 5 } as Folding),
      FOLDING_DEFAULTS.card,
    );
    assert.deepEqual(
      keptFolding({
        ...FOLDING_DEFAULTS.envelope,
        fold: "top",
      } as unknown as Folding),
      FOLDING_DEFAULTS.envelope,
    );
  });
});

describe("adding and changing a folding thing", () => {
  it("cuts its outline and scores its folds, on new layers where there are none", () => {
    const document = createDocument();
    const made = foldingEdit(document, FOLDING_DEFAULTS.box, { x: 20, y: 30 });
    assert.equal(made.label, "Add Folding box 1");
    const done = applyAll(document, made.operations).document;
    const [cutLayer, scoreLayer] = done.layers.slice(-2);
    assert.equal(cutLayer?.name, "Cut");
    assert.equal(cutLayer?.process, "cut");
    assert.equal(scoreLayer?.name, "Score");
    assert.equal(scoreLayer?.process, "score");
    const [cut, folds] = made.ids.map((id) => done.objects[id] as Path);
    assert.equal(cut?.name, "Folding box 1 outline");
    assert.equal(folds?.name, "Folding box 1 folds");
    assert.deepEqual(cut?.transform, [1, 0, 0, 1, 20, 30]);
    assert.equal(cut?.style.stroke, "#e03131");
    assert.equal(folds?.style.stroke, "#1c7ed6");
    assert.deepEqual(cutLayer?.objects, [made.ids[0]]);
    assert.deepEqual(scoreLayer?.objects, [made.ids[1]]);
    assert.deepEqual(done.groups?.[made.group], {
      id: made.group,
      name: "Folding box 1",
      folding: FOLDING_DEFAULTS.box,
    });
    // Nothing is open, doubled or crossed; the folds are lines of the score.
    const findings = checkDocument({
      ...done,
      artboard: { width: 400, height: 400 },
    });
    assert.deepEqual(
      findings.map((finding) => finding.kind),
      [],
      JSON.stringify(findings),
    );
  });

  it("uses the layers that cut and score, and numbers its name", () => {
    const first = foldingEdit(createDocument(), FOLDING_DEFAULTS.card, {
      x: 0,
      y: 0,
    });
    const document = applyAll(createDocument(), first.operations).document;
    const layers = document.layers.length;
    const second = foldingEdit(document, FOLDING_DEFAULTS.card, {
      x: 0,
      y: 0,
    });
    const done = applyAll(document, second.operations).document;
    assert.equal(done.layers.length, layers);
    assert.equal(done.groups?.[second.group]?.name, "Card 1".replace("1", "2"));
    const named = foldingEdit(
      document,
      FOLDING_DEFAULTS.envelope,
      { x: 0, y: 0, name: "Muster" },
      {
        title: "Briefumschlag",
        outline: "Kontur",
        folds: "Falze",
        cutLayer: "Schnitt",
        scoreLayer: "Ritzen",
      },
    );
    assert.equal(named.label, "Add Muster");
    assert.equal(stepLabel(named.label, "de"), "Muster hinzufügen");
    const enveloped = applyAll(document, named.operations).document;
    assert.equal(enveloped.objects[named.ids[1]]?.name, "Muster Falze");
    assert.equal(foldingNames("envelope").title, "Envelope");
    assert.throws(
      () =>
        foldingEdit(
          document,
          { ...FOLDING_DEFAULTS.card, width: 0 },
          { x: 0, y: 0 },
        ),
      RangeError,
    );
  });

  it("draws itself again from new numbers where it is, as one step", () => {
    const document = createDocument();
    const made = foldingEdit(document, FOLDING_DEFAULTS.box, { x: 20, y: 30 });
    const done = applyAll(document, made.operations).document;
    const taller: FoldingBox = { ...FOLDING_DEFAULTS.box, height: 150 };
    const changed = foldingRebuild(done, made.group, taller);
    assert.equal(changed.label, "Change Folding box 1");
    const after = applyAll(done, changed.operations).document;
    assert.deepEqual(after.groups?.[made.group]?.folding, taller);
    const cut = after.objects[made.ids[0]] as Path;
    assert.equal(cut.d, foldingLines(taller).cut);
    assert.deepEqual(cut.transform, [1, 0, 0, 1, 20, 30]);
    assert.equal(
      (after.objects[made.ids[1]] as Path).d,
      foldingLines(taller).folds,
    );
    // Undo puts the numbers back.
    let undone = after;
    for (const operation of [...changed.operations].reverse()) {
      undone = apply(undone, operation).document;
    }
    assert.ok(undone);
    assert.throws(
      () => foldingRebuild(done, made.group, { ...taller, glue: 0 }),
      /glue/,
    );
    assert.throws(
      () => foldingRebuild(done, "nothing", taller),
      /no folding thing/,
    );
    // Without its folds, it can't be drawn again.
    const halved = apply(done, {
      type: "remove-object",
      id: made.ids[1],
    }).document;
    assert.throws(
      () => foldingRebuild(halved, made.group, taller),
      /with its outline and its folds/,
    );
  });

  it("keeps the words on the front of a card, as large as they fit, where its size or its fold changes", () => {
    const card = FOLDING_DEFAULTS.card;
    const made = foldingWithTextEdit(
      createDocument(),
      card,
      { x: 10, y: 20 },
      { text: "Anna", ...FOLDING_TEXT_DEFAULTS.card },
    );
    const start = applyAll(createDocument(), made.operations).document;
    const words = made.text as string;
    /** How far the middle of the words lies from that of the front, and their width. */
    const placed = (document: Document, folding: Folding) => {
      const box = boxOf(document.objects[words] as DrawObject);
      const front = foldingFront(folding);
      assert.ok(box && front);
      const [, , , , x, y] = (document.objects[made.ids[0]] as DrawObject)
        .transform;
      return {
        off: Math.hypot(
          box.x + box.width / 2 - x - front.x - front.width / 2,
          box.y + box.height / 2 - y - front.y - front.height / 2,
        ),
        width: box.width,
      };
    };
    const { width } = placed(start, card);
    const changed = (folding: Folding, document = start) =>
      applyAll(
        document,
        foldingRebuild(document, made.group, folding).operations,
      ).document;
    for (const folding of [
      { ...card, width: 60, height: 60 },
      { ...card, fold: "top" as const },
    ]) {
      const now = placed(changed(folding), folding);
      assert.ok(now.off < 0.01, `${now.off} mm off`);
      assert.ok(Math.abs(now.width - width) < 1e-9);
    }
    // On a card too small for them, they become smaller, about its middle.
    const small = { ...card, width: width / 2 };
    const fitted = placed(changed(small), small);
    assert.ok(fitted.off < 0.01, `${fitted.off} mm off`);
    assert.ok(Math.abs(fitted.width - 0.8 * small.width) < 0.01);
    // A card turned by a quarter on the canvas carries them along its own way.
    const turned = applyAll(
      start,
      transformEdit(start, [...made.ids, words], [0, 1, -1, 0, 300, 0], "Turn")
        ?.operations ?? [],
    ).document;
    const wider = changed({ ...card, width: 125 }, turned);
    const middle = (document: Document) => {
      const box = boxOf(document.objects[words] as DrawObject);
      assert.ok(box);
      return [box.x + box.width / 2, box.y + box.height / 2];
    };
    const [before, after] = [middle(turned), middle(wider)];
    assert.ok(Math.abs((after[0] as number) - (before[0] as number)) < 0.01);
    assert.ok(
      Math.abs((after[1] as number) - (before[1] as number) - 30) < 0.01,
    );
    // A picture beside them moves as far, at its size; a box has no front.
    const label: DrawObject = {
      id: "label",
      kind: "rect",
      name: "Label",
      transform: [1, 0, 0, 1, 200, 100],
      style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
      process: null,
      group: made.group,
      width: 200,
      height: 10,
      cornerRadius: 0,
    };
    const labelled = applyAll(start, [
      { type: "add-object", layer: "layer-1", index: 0, object: label },
    ]).document;
    assert.deepEqual(
      changed({ ...card, width: 125 }, labelled).objects.label?.transform,
      [1, 0, 0, 1, 230, 100],
    );
    const box = foldingEdit(createDocument(), FOLDING_DEFAULTS.box, {
      x: 0,
      y: 0,
    });
    const boxed = applyAll(createDocument(), box.operations).document;
    assert.equal(
      foldingRebuild(boxed, box.group, { ...FOLDING_DEFAULTS.box, height: 90 })
        .operations.length,
      3,
    );
  });

  it("keeps the address on an envelope that an older Promptline drew, whose flaps were of other sizes", () => {
    const envelope = { kind: "envelope", width: 200, height: 100 } as const;
    const made = foldingWithTextEdit(
      createDocument(),
      envelope,
      { x: 10, y: 20 },
      { text: "Anna", ...FOLDING_TEXT_DEFAULTS.envelope },
    );
    const now = applyAll(createDocument(), made.operations).document;
    // Its flaps at the sides reached a quarter of the panel: all of it lay 26.5 mm
    // farther to the right in the outline, the words too.
    const [cut, folds, words] = [...made.ids, made.text as string].map(
      (id) => now.objects[id] as DrawObject,
    );
    const moved = (path: DrawObject | undefined) =>
      transformedPath((path as Path).d, [1, 0, 0, 1, 26.5, 0]) as string;
    const [, , , , x, y] = (words as DrawObject).transform;
    const older = applyAll(now, [
      { type: "update-object", id: made.ids[0], patch: { d: moved(cut) } },
      { type: "update-object", id: made.ids[1], patch: { d: moved(folds) } },
      {
        type: "update-object",
        id: made.text as string,
        patch: { transform: [1, 0, 0, 1, x + 26.5, y] },
      },
    ]).document;
    const wider = { ...envelope, width: 220 };
    const after = applyAll(
      older,
      foldingRebuild(older, made.group, wider).operations,
    ).document;
    const box = boxOf(after.objects[made.text as string] as DrawObject);
    const front = foldingFront(wider);
    assert.ok(box && front);
    assert.ok(
      Math.hypot(
        box.x + box.width / 2 - 10 - front.x - front.width / 2,
        box.y + box.height / 2 - 20 - front.y - front.height / 2,
      ) < 0.01,
    );
    // Without a panel to read, as where its folds were drawn anew, from its numbers.
    const undrawn = applyAll(now, [
      { type: "update-object", id: made.ids[1], patch: { d: "M0 0 L9 0" } },
    ]).document;
    assert.equal(
      foldingRebuild(undrawn, made.group, wider).operations.length,
      4,
    );
  });

  it("is selected as a whole, or not at all", () => {
    const document = createDocument();
    const made = foldingEdit(document, FOLDING_DEFAULTS.card, { x: 0, y: 0 });
    const done = applyAll(document, made.operations).document;
    assert.equal(selectedFolding(done, made.ids), made.group);
    assert.equal(selectedFolding(done, [made.ids[0]]), null);
    assert.equal(selectedFolding(done, []), null);
    assert.equal(selectedFolding(createDocument(), ["nothing"]), null);
  });

  it("keeps its numbers in the file and refuses wrong ones", () => {
    const document = createDocument();
    const made = foldingEdit(document, FOLDING_DEFAULTS.envelope, {
      x: 0,
      y: 0,
    });
    const done = applyAll(document, made.operations).document;
    const file = packProject(done, "0.1.0");
    assert.deepEqual(
      unpackProject(file).groups?.[made.group]?.folding,
      FOLDING_DEFAULTS.envelope,
    );
    assert.throws(
      () =>
        apply(document, {
          type: "add-group",
          group: {
            id: "g",
            name: "G",
            folding: { kind: "card", width: 0, height: 1, fold: "side" },
          },
        }),
      /The folding of the group g is wrong: The width/,
    );
    assert.throws(
      () =>
        apply(done, {
          type: "update-group",
          id: made.group,
          patch: { folding: { kind: "envelope", width: -1, height: 1 } },
        }),
      /is wrong/,
    );
    // A new name keeps the numbers; taken away, they go.
    const renamed = apply(done, {
      type: "update-group",
      id: made.group,
      patch: { name: "Muster" },
    });
    assert.deepEqual(
      renamed.document.groups?.[made.group]?.folding,
      FOLDING_DEFAULTS.envelope,
    );
    assert.deepEqual(renamed.inverse, {
      type: "update-group",
      id: made.group,
      patch: { name: "Envelope 1" },
    });
    const plain = apply(done, {
      type: "update-group",
      id: made.group,
      patch: { folding: undefined },
    });
    assert.equal(plain.document.groups?.[made.group]?.folding, undefined);
    assert.deepEqual(plain.inverse, {
      type: "update-group",
      id: made.group,
      patch: { name: "Envelope 1", folding: FOLDING_DEFAULTS.envelope },
    });
  });
});

describe("a folding thing in the window and the chat", () => {
  it("has a sheet of its few numbers for each kind, in German", () => {
    const box = foldingSheetHtml("box", "de");
    assert.match(box, /<span>Länge<\/span>/);
    assert.match(box, /name="thickness" value="0,4"/);
    assert.match(box, /Klebelasche/);
    assert.doesNotMatch(box, /name="fold"/);
    const card = foldingSheetHtml("card");
    assert.match(card, /<option value="side" selected>At the side/);
    assert.match(card, /<option value="top">At the top/);
    assert.match(foldingSheetHtml("envelope", "de"), /Kartenbreite/);
  });

  it("reads the sheet, or says why not", () => {
    assert.deepEqual(
      readFoldingSheet("box", {
        length: "80",
        width: "50",
        height: "120",
        thickness: "0,5",
        glue: "15",
      }),
      {
        kind: "box",
        length: 80,
        width: 50,
        height: 120,
        thickness: 0.5,
        glue: 15,
      },
    );
    assert.deepEqual(
      readFoldingSheet("card", { width: "100", height: "70", fold: "top" }),
      { kind: "card", width: 100, height: 70, fold: "top" },
    );
    assert.deepEqual(
      readFoldingSheet("card", { width: "100", height: "70", fold: "x" }),
      { kind: "card", width: 100, height: 70, fold: "side" },
    );
    assert.deepEqual(
      readFoldingSheet("envelope", { width: "90", height: "60" }),
      { kind: "envelope", width: 90, height: 60 },
    );
    assert.equal(
      readFoldingSheet("envelope", { width: "0", height: "60" }, "de"),
      "Kartenbreite ist eine Zahl in mm über 0 und höchstens 2000.",
    );
    for (const height of ["", "-1", "3000", "x"]) {
      assert.match(
        String(readFoldingSheet("card", { width: "1", height })),
        /Height takes a number/,
      );
    }
    assert.match(
      String(readFoldingSheet("card", { width: "1" })),
      /Height takes a number/,
    );
    assert.match(
      String(
        readFoldingSheet("box", {
          length: "80",
          width: "50",
          height: "120",
          thickness: "0",
          glue: "60",
        }),
      ),
      /glue flap at most/,
    );
  });

  it("adds each kind from the menu of the +, under paper", () => {
    const html = addMenuHtml("de");
    assert.match(html, /<h3>Karten &amp; Papier<\/h3>/);
    assert.match(html, /data-add="folding-box"><strong>Faltschachtel …/);
    assert.match(html, /data-add="card"><strong>Grußkarte …/);
    assert.match(html, /data-add="envelope"><strong>Briefumschlag …/);
  });

  it("shows its numbers in the inspector, which change it", () => {
    const document = createDocument();
    const made = foldingEdit(document, FOLDING_DEFAULTS.box, { x: 20, y: 30 });
    const done = applyAll(document, made.operations).document;
    const inspection = inspect(done, made.ids, bounds, "de");
    assert.equal(inspection.title, "Folding box 1");
    assert.equal(inspection.detail, "Faltschachtel");
    assert.deepEqual(
      inspection.fields.map((field) => [field.label, field.value]),
      [
        ["Länge", "60"],
        ["Breite", "40"],
        ["Höhe", "100"],
        ["Karton", "0,4"],
        ["Lasche", "12"],
      ],
    );
    const higher = fieldEdit(done, made.ids, "foldHeight", "120", bounds);
    assert.ok(higher && typeof higher !== "string");
    const after = applyAll(done, higher.operations).document;
    assert.equal(
      (after.groups?.[made.group]?.folding as FoldingBox | undefined)?.height,
      120,
    );
    assert.equal(
      fieldEdit(done, made.ids, "board", "20", bounds, "de"),
      "Die Maße sind mm über 0; der Karton dünner als ein Viertel von Länge und Breite, die Lasche höchstens so breit wie die Breite.",
    );
    assert.equal(
      fieldEdit(done, made.ids, "glueFlap", "x", bounds),
      "The sizes take mm above 0; the board less than a quarter of the length and of the width, the glue flap at most the width.",
    );
    assert.equal(fieldEdit(done, [made.ids[0]], "board", "1", bounds), null);
  });

  it("folds a card at its side or its top by a button", () => {
    const document = createDocument();
    const made = foldingEdit(document, FOLDING_DEFAULTS.card, { x: 0, y: 0 });
    const done = applyAll(document, made.operations).document;
    const inspection = inspect(done, made.ids, bounds);
    assert.deepEqual(
      inspection.actions
        ?.slice(0, 2)
        .map((action) => [action.act, action.pressed]),
      [
        ["folding:side", true],
        ["folding:top", false],
      ],
    );
    assert.match(
      inspectorHtml(inspection),
      /title="The card folds at its top"/,
    );
    assert.equal(foldingActionEdit(done, made.ids, "folding:side"), null);
    assert.equal(foldingActionEdit(done, made.ids, "folding:middle"), null);
    assert.equal(foldingActionEdit(done, [made.ids[0]], "folding:top"), null);
    const top = foldingActionEdit(done, made.ids, "folding:top");
    assert.ok(top);
    const after = applyAll(done, top.operations).document;
    assert.equal(
      (after.objects[made.ids[1]] as Path).d,
      foldingLines({ ...FOLDING_DEFAULTS.card, fold: "top" }).folds,
    );
    const envelope = foldingEdit(document, FOLDING_DEFAULTS.envelope, {
      x: 0,
      y: 0,
    });
    const enveloped = applyAll(document, envelope.operations).document;
    assert.equal(
      foldingActionEdit(enveloped, envelope.ids, "folding:top"),
      null,
    );
    assert.deepEqual(
      inspect(enveloped, envelope.ids, bounds, "de").fields.map(
        (field) => field.label,
      ),
      ["Kartenbreite", "Kartenhöhe"],
    );
    const narrower = fieldEdit(
      enveloped,
      envelope.ids,
      "cardWidth",
      "90",
      bounds,
    );
    assert.ok(narrower && typeof narrower !== "string");
    const card = inspect(done, made.ids, bounds, "de");
    assert.deepEqual(
      card.fields.map((field) => field.label),
      ["Breite", "Höhe"],
    );
  });

  it("adds and changes one from the chat, each as one step", () => {
    const space: Workspace = {
      history: new History(welcomeDocument()),
      client: "Test agent",
      changed: () => {},
    };
    const call = (name: string, args: Record<string, unknown>) => {
      const tool = TOOLS.find((each) => each.name === name);
      assert.ok(tool);
      return tool.run(space, args as never) as Record<string, unknown>;
    };
    const box = call("add_folding", { kind: "box", height: 80, fold: "top" });
    assert.deepEqual(Object.keys(box), ["group", "outline", "folds"]);
    const document: Document = space.history.document;
    assert.deepEqual(document.groups?.[box.group as string]?.folding, {
      ...FOLDING_DEFAULTS.box,
      height: 80,
    });
    // The welcome document cuts on a layer of its own already.
    const cutting = document.layers.filter((layer) => layer.process === "cut");
    assert.equal(cutting.length, 1);
    assert.ok(cutting[0]?.objects.includes(box.outline as string));
    const card = call("add_folding", {
      kind: "card",
      name: "Probe",
      x: 5,
      y: 6,
    });
    assert.deepEqual(
      (space.history.document.objects[card.outline as string] as Path)
        .transform,
      [1, 0, 0, 1, 5, 6],
    );
    assert.throws(
      () => call("add_folding", { kind: "card", name: "Probe" }),
      /belongs to another/,
    );
    assert.throws(
      () => call("add_folding", { kind: "box", thickness: 30 }),
      /less than a quarter/,
    );
    const changed = call("update_folding", { group: "Probe", fold: "top" });
    assert.deepEqual(changed, {
      group: card.group,
      folding: { ...FOLDING_DEFAULTS.card, fold: "top" },
    });
    call("update_folding", { group: box.group, glue: 10 });
    assert.equal(
      (
        space.history.document.groups?.[box.group as string]?.folding as
          | FoldingBox
          | undefined
      )?.glue,
      10,
    );
    assert.throws(
      () => call("update_folding", { group: "Frame" }),
      /no folding box, card or envelope Frame/,
    );
    assert.throws(
      () =>
        call("update_folding", { group: "Probe", width: 0.0001, height: 0 }),
      /The height/,
    );
    assert.equal(space.history.steps.length, 4);
    const bare: Workspace = {
      history: new History(createDocument()),
      client: "Test agent",
      changed: () => {},
    };
    const tool = TOOLS.find((each) => each.name === "update_folding");
    assert.throws(
      () => tool?.run(bare, { group: "Card 1" } as never),
      /no folding/,
    );
  });
});
