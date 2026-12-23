/** A series on the O1's board from one round to the next: the design again, not its prints. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  fillJig,
  placeOnBlanks,
  printOntoCutParts,
  type SeriesDeps,
} from "../src/main/o1/series.ts";
import {
  blanksText,
  jigFillText,
  partsText,
} from "../src/renderer/laser-sheet.ts";
import type { BedShape } from "../src/shared/document/bed.ts";
import { scanUnderBoardPlate } from "../src/shared/document/board-plate.ts";
import { lookKey, nextRound } from "../src/shared/document/board-series.ts";
import { boxOf } from "../src/shared/document/check.ts";
import { documentFrom } from "../src/shared/document/file.ts";
import { History } from "../src/shared/document/history.ts";
import { makeJigEdit } from "../src/shared/document/jig.ts";
import {
  type Document,
  type DrawObject,
  type Id,
  plateLeft,
  type Rect,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import type { Point } from "../src/shared/document/region.ts";
import {
  circle,
  drawing,
  laid,
  pathOf,
  rectangle,
  rectOf,
  scanOf,
} from "./o1-series-fixtures.ts";

/** A keychain blank: a tag of 30 × 50 mm with a hole at its top, turned about its corner. */
function keychain(x: number, y: number, turn = 0): Point[][] {
  return laid(
    [rectangle(0, 0, 30, 50), circle(15, 8, 3).reverse()],
    turn,
    false,
    x,
    y,
  );
}

let scans = 9;

/** The drawing with a newer scan of the board under it. */
function rescanned(document: Document, shapes: readonly BedShape[]): Document {
  scans += 1;
  return scanUnderBoardPlate(
    document,
    scanOf(shapes, "o1", `2026-12-15T11:${scans}:00.000Z`),
    0,
  ).document;
}

/** What runs a series on a drawing, and the drawing after it. */
function on(document: Document, shown = 1) {
  const history = new History(document);
  const deps: SeriesDeps = {
    document: () => history.document,
    shown: () => shown,
    commit: (label, operations) => {
      history.commit({ label, author: { kind: "user" }, operations });
    },
  };
  return { deps, history };
}

const drawnOn = (document: Document, x: number, y: number): string[] =>
  Object.values(document.objects)
    .filter((object) => {
      const box = boxOf(object);
      const left = plateLeft(document, 1);
      return (
        box &&
        Math.abs(box.x + box.width / 2 - left - x) < 0.6 &&
        Math.abs(box.y + box.height / 2 - y) < 0.6
      );
    })
    .map((object) => object.id);

describe("the next round of a series on blanks", () => {
  // The logo beside the hole of the tag, not in its middle.
  const start = () => {
    const before = drawing([rectOf("logo", 20, 20, 10, 10)]);
    const scanned = rescanned(before, [keychain(20, 20), keychain(100, 20)]);
    return applyAll(scanned, [
      {
        type: "update-object",
        id: "logo",
        patch: { transform: [1, 0, 0, 1, plateLeft(scanned, 1) + 22, 55] },
      },
    ]).document;
  };

  it("takes the design, lays it as it lay on its blank, and takes the prints away", async () => {
    const first = on(start());
    const placed = await placeOnBlanks(first.deps, {});
    assert.deepEqual(
      [placed.from, "removed" in placed, "stayed" in placed],
      [1, false, false],
    );
    assert.equal(Object.keys(first.history.document.objects).length, 2);
    // The next blanks lie elsewhere, one of them under where the design lay.
    const next = on(
      rescanned(first.history.document, [
        keychain(15, 40),
        keychain(120, 60),
        keychain(200, 20),
      ]),
    );
    const again = await placeOnBlanks(next.deps, {});
    assert.deepEqual(
      [again.blanks, again.removed, again.from, again.smaller],
      [3, 1, null, 0],
    );
    const { document } = next.history;
    assert.equal(Object.keys(document.objects).length, 3);
    // On each as on the first blank: 7 mm from its left edge, 40 mm from its top.
    for (const [x, y] of [
      [15, 40],
      [120, 60],
      [200, 20],
    ] as const) {
      assert.equal(drawnOn(document, x + 7, y + 40).length, 1, `${x} ${y}`);
    }
    assert.deepEqual(document.series?.design, ["logo"]);
    // Undo brings the round before back whole, what it kept for this one too.
    next.history.undo();
    assert.deepEqual(
      next.history.document.series,
      first.history.document.series,
    );
    assert.equal(Object.keys(next.history.document.objects).length, 2);
  });

  it("is the same with the design, a print of it or all of them chosen", async () => {
    const first = on(start());
    const { copies } = await placeOnBlanks(first.deps, {});
    const [print] = copies[1] as [Id];
    const scanned = rescanned(first.history.document, [
      keychain(15, 40),
      keychain(120, 60),
    ]);
    for (const ids of [["logo"], [print], ["logo", print]]) {
      const next = on(scanned);
      const again = await placeOnBlanks(next.deps, { ids });
      assert.equal(again.removed, 1, ids.join(" "));
      assert.equal(Object.keys(next.history.document.objects).length, 2);
    }
    // Drawn with something new beside it, both go on.
    const more = applyAll(scanned, [
      {
        type: "add-object",
        layer: "engrave",
        index: 0,
        object: rectOf("dot", plateLeft(scanned, 1) + 34, 22, 3, 3),
      },
    ]).document;
    const both = on(more);
    assert.equal((await placeOnBlanks(both.deps, {})).copies[0]?.length, 2);
    // Nothing chosen on a plate with prints and something new: that goes on without them.
    const beside = nextRound(more, [print, "dot"], true);
    assert.deepEqual([beside.ids, beside.removed], [["dot"], 1]);
    assert.deepEqual(nextRound(more, ["dot"], true).ids, ["dot"]);
    // Another design leaves the prints, as a second one on the same blanks.
    const other = on(more);
    const second = await placeOnBlanks(other.deps, { ids: ["dot"] });
    assert.equal("removed" in second, false);
    assert.ok(other.history.document.objects[print]);
    assert.deepEqual(other.history.document.series?.design, ["dot"]);
  });

  it("leaves a print that somebody changed or locked, and says how many", async () => {
    const first = on(start());
    const { copies } = await placeOnBlanks(first.deps, {});
    const [print] = copies[1] as [Id];
    const changed = (patch: Partial<Rect>) =>
      rescanned(
        applyAll(first.history.document, [
          { type: "update-object", id: print, patch: patch as never },
        ]).document,
        [keychain(15, 40), keychain(120, 60)],
      );
    const named = on(changed({ width: 12 }));
    const again = await placeOnBlanks(named.deps, {});
    assert.deepEqual([again.stayed, "removed" in again], [1, false]);
    assert.ok(named.history.document.objects[print]);
    assert.equal(
      (await placeOnBlanks(on(changed({ locked: true })).deps, {})).stayed,
      1,
    );
    // Only moved, it goes: the blank that it lay on is gone.
    const moved = on(
      changed({
        transform: [
          1,
          0,
          0,
          1,
          plateLeft(first.history.document, 1) + 250,
          200,
        ],
      }),
    );
    assert.equal((await placeOnBlanks(moved.deps, {})).removed, 1);
    // Deleted already, it is missed by nobody; without its design, a print is a design.
    const gone = applyAll(first.history.document, [
      { type: "remove-object", id: print },
    ]).document;
    assert.deepEqual(nextRound(gone, ["logo"], false).removed, 0);
    const orphan = applyAll(first.history.document, [
      { type: "remove-object", id: "logo" },
    ]).document;
    assert.deepEqual(nextRound(orphan, [print], false).ids, [print]);
  });

  it("takes the design from another plate, and groups of prints whole", async () => {
    const two = drawing([
      rectOf("logo", 20, 20, 10, 10),
      rectOf("line", 20, 32, 10, 1),
    ]);
    const first = on(rescanned(two, [keychain(20, 20), keychain(100, 20)]));
    await placeOnBlanks(first.deps, { ids: ["logo", "line"] });
    assert.equal(first.history.document.series?.blank, undefined);
    assert.equal(Object.keys(first.history.document.groups ?? {}).length, 2);
    // Nothing chosen on the board, which holds only prints: the design of the round before.
    const next = on(rescanned(first.history.document, [keychain(60, 60)]));
    const again = await placeOnBlanks(next.deps, {});
    assert.equal(again.removed, 4);
    assert.equal(Object.keys(next.history.document.objects).length, 4);
    assert.equal(Object.keys(next.history.document.groups ?? {}).length, 1);
    // Nothing drawn at all is no round.
    assert.deepEqual(nextRound(first.history.document, [], true).ids, []);
  });

  it("lays a design moved off its blank as a new one, in the middle", async () => {
    const first = on(start());
    await placeOnBlanks(first.deps, {});
    const moved = applyAll(first.history.document, [
      {
        type: "update-object",
        id: "logo",
        patch: {
          transform: [
            1,
            0,
            0,
            1,
            plateLeft(first.history.document, 1) + 280,
            300,
          ],
        },
      },
    ]).document;
    const next = on(rescanned(moved, [keychain(15, 40)]));
    await placeOnBlanks(next.deps, {});
    assert.deepEqual(
      drawnOn(next.history.document, 15 + 15, 40 + 25).length,
      1,
    );
  });
});

describe("the next round in a jig and on cut parts", () => {
  it("fills the jig with the design again, not with its prints", async () => {
    const before = drawing([rectOf("logo", 300, 200, 10, 10)]);
    const jig = makeJigEdit(before, rectangle(0, 0, 30, 50), 0, { count: 3 });
    const { deps, history } = on(applyAll(before, jig.operations).document, 0);
    const filled = await fillJig(deps, { ids: ["logo"] });
    assert.deepEqual([filled.pockets, "removed" in filled], [3, false]);
    const objects = Object.keys(history.document.objects).length;
    const again = await fillJig(deps, { ids: ["logo"] });
    assert.equal(again.removed, 3);
    assert.equal(Object.keys(history.document.objects).length, objects);
    assert.match(
      jigFillText(again),
      /^The design lies in 3 pockets.* The prints of the round before are gone\.$/,
    );
  });

  it("prints the parts of one plate again, and leaves those of another", async () => {
    const plate = drawing([
      rectOf("tag", 20, 20, 30, 50, "cut"),
      rectOf("print", 25, 30, 8, 8),
    ]);
    const first = on(rescanned(plate, [[rectangle(40, 40, 30, 50)]]));
    const printed = await printOntoCutParts(first.deps, {});
    assert.deepEqual([printed.printed, "removed" in printed], [1, false]);
    const next = on(
      rescanned(first.history.document, [[rectangle(140, 90, 30, 50)]]),
    );
    const again = await printOntoCutParts(next.deps, {});
    assert.deepEqual([again.printed, again.removed], [1, 1]);
    assert.match(
      partsText(again),
      /The prints of the round before are gone\.$/,
    );
    assert.equal(Object.keys(next.history.document.objects).length, 3);
    // The parts of another plate go beside them.
    const left = plateLeft(first.history.document, 2);
    const more = applyAll(first.history.document, [
      { type: "set-plates", plates: 3, machines: ["", "o1", ""] },
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: rectOf("disc", left + 20, 20, 60, 20),
      },
      {
        type: "add-object",
        layer: "engrave",
        index: 0,
        object: rectOf("mark", left + 30, 25, 8, 8),
      },
    ] as Operation[]).document;
    const other = on(rescanned(more, [[rectangle(40, 40, 60, 20)]]));
    const beside = await printOntoCutParts(other.deps, { plate: 2 });
    assert.deepEqual([beside.printed, "removed" in beside], [1, false]);
  });
});

describe("what a series says", () => {
  it("tells of the prints that went and of those that stay", () => {
    const placed = { plate: 1, blanks: 2, smaller: 0, removed: 2, stayed: 1 };
    assert.equal(
      blanksText(placed),
      "The design lies on 2 blanks, on plate 2. The prints of the round before are gone. 1 object of the round before that you changed stays and prints again: delete it if it is printed.",
    );
    assert.match(
      blanksText({ ...placed, removed: 0, stayed: 2 }, "de"),
      /2 Objekte der letzten Runde, die du geändert hast, bleiben und werden noch einmal gedruckt: Lösch sie, wenn sie schon gedruckt sind\.$/,
    );
  });
});

describe("what the drawing keeps of a series", () => {
  it("tells an object by what it shows, not by where it lies or what it is called", () => {
    const logo = rectOf("logo", 20, 20, 10, 10) as Rect;
    const key = lookKey(logo);
    assert.match(key, /^[0-9a-f]{16}$/);
    assert.equal(
      lookKey({
        ...logo,
        id: "x",
        name: "x",
        group: "g",
        transform: [2, 0, 0, 2, 0, 0],
      }),
      key,
    );
    assert.notEqual(lookKey({ ...logo, width: 11 }), key);
    // The outline of a text comes from its font later; its words tell it.
    const text = {
      ...logo,
      kind: "text",
      text: "Ada",
      fontFamily: "Inter",
      fontSize: 8,
    } as unknown as DrawObject;
    assert.equal(
      lookKey({ ...text, d: "M0 0 L1 1" } as DrawObject),
      lookKey(text),
    );
    assert.notEqual(
      lookKey({ ...text, text: "Ben" } as DrawObject),
      lookKey(text),
    );
    // A path goes by its data, a picture by the length and the ends of its data.
    const path = pathOf("p", [rectangle(0, 0, 5, 5)]);
    assert.notEqual(
      lookKey({ ...path, d: "M0 0 L1 1" } as DrawObject),
      lookKey(path),
    );
    const picture = (src: string) =>
      lookKey({ ...logo, kind: "image", src } as unknown as DrawObject);
    assert.equal(picture("a".repeat(5000)), picture("a".repeat(5000)));
    assert.notEqual(picture("a".repeat(5000)), picture(`${"a".repeat(4999)}b`));
  });

  it("is saved with the project, and a wrong one only goes", async () => {
    const { deps, history } = on(
      rescanned(drawing([rectOf("logo", 20, 20, 10, 10)]), [keychain(20, 20)]),
      0,
    );
    await placeOnBlanks(deps, {});
    const text = JSON.stringify(history.document);
    assert.deepEqual(
      documentFrom(JSON.parse(text)).series,
      history.document.series,
    );
    const raw = JSON.parse(text);
    for (const series of [
      null,
      { design: "logo", copies: {} },
      { design: [1], copies: {} },
      { design: [] },
      { design: [], copies: { a: 1 } },
      { design: [], copies: { a: "x".repeat(41) } },
      { design: [], copies: {}, blank: 3 },
      { design: [], copies: {}, blank: [3] },
      { design: [], copies: {}, blank: [[[1]]] },
      { design: [], copies: {}, blank: [[["a", 1]]] },
    ]) {
      const opened = documentFrom({ ...raw, series });
      assert.equal(opened.series, undefined, JSON.stringify(series));
      if (series) {
        assert.throws(
          () =>
            applyAll(history.document, [
              { type: "set-series", series: series as never },
            ]),
          /^DocumentError: The series is wrong: /,
        );
      }
    }
    const none = applyAll(history.document, [
      { type: "set-series", series: null },
    ]);
    assert.equal(none.document.series, undefined);
  });
});
