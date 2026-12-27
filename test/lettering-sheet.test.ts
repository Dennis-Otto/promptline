import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { inspect } from "../src/renderer/inspector.ts";
import {
  areaBetween,
  areaNudged,
  FIRST_AREA,
  frameOf,
  letteringSheetHtml,
  letteringValues,
} from "../src/renderer/lettering-sheet.ts";
import { LEAST_AREA } from "../src/shared/document/lettering.ts";
import { MARKED, SIGN, signDocument } from "./lettering-fixtures.ts";

const BOX = { x: 0, y: 0, width: 100, height: 80 };

describe("the sheet of the name in a design", () => {
  it("shows the outline with the frame round its name, the fields and the buttons", () => {
    const html = letteringSheetHtml(
      { d: SIGN, box: BOX, ...MARKED, marked: true },
      "de",
    );
    assert.match(html, /viewBox="-3 -3 106 86"/);
    assert.match(html, /<rect x="10" y="52" width="80" height="12">/);
    assert.match(html, /name="lettering-text" value="Muster"/);
    assert.match(html, /name="lettering-new" value=""/);
    assert.match(html, /name="lettering-template"[^>]*maxlength="60"/);
    assert.match(html, /data-lettering="remove">Markierung entfernen</);
    assert.match(html, /data-lettering="done">Sichern</);
    const first = letteringSheetHtml(
      { d: SIGN, box: BOX, text: "", area: FIRST_AREA, marked: false },
      "en",
    );
    assert.doesNotMatch(first, /data-lettering="remove"/);
    assert.match(first, /placeholder="As it is written in the design"/);
  });

  it("opens from the inspector of a design with a name, as another name is at hand there", () => {
    const acts = (marked: typeof MARKED | null) =>
      inspect(signDocument(marked), ["sign"], () => null, "de").actions ?? [];
    assert.deepEqual(acts(MARKED), [
      { act: "lettering", label: "Namen ändern …" },
      { act: "names", label: "Namen aus einer Liste …" },
    ]);
    assert.deepEqual(acts(null), []);
  });

  it("draws the frame between two points of the outline, whichever comes first", () => {
    const drawn = { x: 0.1, y: 0.65, width: 0.8, height: 0.15 };
    assert.deepEqual(areaBetween([10, 52], [90, 64], BOX), drawn);
    assert.deepEqual(areaBetween([90, 64], [10, 52], BOX), drawn);
    assert.deepEqual(frameOf(drawn, BOX), {
      x: 10,
      y: 52,
      width: 80,
      height: 12,
    });
    // It ends at the edges of the outline, and a click is a small one, also at its end.
    assert.deepEqual(areaBetween([-20, -20], [300, 300], BOX), {
      x: 0,
      y: 0,
      width: 1,
      height: 1,
    });
    assert.deepEqual(areaBetween([100, 80], [100, 80], BOX), {
      x: 1 - LEAST_AREA,
      y: 1 - LEAST_AREA,
      width: LEAST_AREA,
      height: LEAST_AREA,
    });
  });

  it("moves the frame with the arrow keys, and sizes it with Shift", () => {
    const { area } = MARKED;
    const near = (made: typeof area | null, expected: Partial<typeof area>) =>
      assert.deepEqual(made, { ...area, ...expected });
    near(areaNudged(area, "ArrowLeft", false), { x: 0.09 });
    near(areaNudged(area, "ArrowRight", false), { x: 0.11 });
    near(areaNudged(area, "ArrowUp", false), { y: 0.64 });
    near(areaNudged(area, "ArrowDown", false), { y: 0.66 });
    near(areaNudged(area, "ArrowLeft", true), { width: 0.79 });
    near(areaNudged(area, "ArrowDown", true), { height: 0.16 });
    assert.equal(areaNudged(area, "Enter", false), null);
    // It stays within the outline.
    const wide = { x: 0, y: 0, width: 1, height: LEAST_AREA };
    assert.deepEqual(areaNudged(wide, "ArrowRight", false), wide);
    assert.deepEqual(areaNudged(wide, "ArrowUp", true), wide);
  });

  it("reads the name that stands there, another to draw and the name of a template", () => {
    const read = (fields: Record<string, string>) =>
      letteringValues((name) => fields[`${name}`] ?? null);
    assert.deepEqual(
      read({
        "lettering-text": " Muster ",
        "lettering-new": " Sommer",
        "lettering-template": "Familienschild",
      }),
      { text: "Muster", next: "Sommer", template: "Familienschild" },
    );
    assert.deepEqual(
      read({ "lettering-text": "Muster", "lettering-new": "Muster" }),
      { text: "Muster", next: null, template: null },
    );
    assert.deepEqual(read({}), { text: "", next: null, template: null });
  });
});
