import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { realScale } from "../src/renderer/canvas/grid.ts";
import { MAX_SCALE, MIN_SCALE } from "../src/renderer/canvas/view.ts";
import {
  choiceAt,
  clampZoom,
  freeMiddle,
  movedChoice,
  NOTCH_FACTOR,
  percentOf,
  scaleOf,
  steppedZoom,
  typedZoom,
  wheelZoom,
  wheelZooms,
  ZOOM_LEVELS,
  zoomChoices,
  zoomChoicesHtml,
  zoomKey,
  zoomRange,
  zoomShown,
  zoomTyped,
} from "../src/renderer/canvas/zooming.ts";
import { textOf } from "../src/shared/i18n.ts";

const near = (actual: number, expected: number, what = "") =>
  assert.ok(
    Math.abs(actual - expected) < 1e-9,
    `${what} ${actual} is not ${expected}`,
  );

describe("the zoom of the wheel", () => {
  it("takes Ctrl, a pinch or ⌘ with the wheel, which alone pans", () => {
    assert.equal(wheelZooms({ ctrlKey: true, metaKey: false }), true);
    assert.equal(wheelZooms({ ctrlKey: false, metaKey: true }), true);
    assert.equal(wheelZooms({ ctrlKey: false, metaKey: false }), false);
  });

  it("zooms a notch of a mouse by 10 %, however many pixels the system makes of it", () => {
    // Chromium names the ticks of a notch as 120 besides its pixels, 100 or 125 or 150.
    for (const pixels of [100, 120, 125, 150, 33.3]) {
      near(wheelZoom({ deltaY: -pixels, deltaMode: 0, wheelDeltaY: 120 }), 1.1);
      near(
        wheelZoom({ deltaY: pixels, deltaMode: 0, wheelDeltaY: -120 }),
        1 / 1.1,
      );
    }
    // Two notches that come as one zoom as far as two one after the other.
    near(
      wheelZoom({ deltaY: -200, deltaMode: 0, wheelDeltaY: 240 }),
      NOTCH_FACTOR ** 2,
    );
    // A fine wheel sends a quarter of a notch at a time.
    near(
      wheelZoom({ deltaY: -25, deltaMode: 0, wheelDeltaY: 30 }),
      NOTCH_FACTOR ** 0.25,
    );
  });

  it("zooms a pinch of the trackpad as smoothly as before, in proportion to its small steps", () => {
    // Chromium sends a pinch as the wheel with Ctrl, a tick of a few pixels each.
    for (const pixels of [0.5, 1.6, 3.1, 12, 24]) {
      near(
        wheelZoom({ deltaY: -pixels, deltaMode: 0, wheelDeltaY: 120 }),
        Math.exp(pixels / 300),
      );
      near(
        wheelZoom({ deltaY: pixels, deltaMode: 0, wheelDeltaY: -120 }),
        Math.exp(-pixels / 300),
      );
    }
    // Small steps one after the other zoom as one step of their sum.
    near(
      wheelZoom({ deltaY: -2, deltaMode: 0, wheelDeltaY: 120 }) *
        wheelZoom({ deltaY: -3, deltaMode: 0, wheelDeltaY: 120 }),
      wheelZoom({ deltaY: -5, deltaMode: 0, wheelDeltaY: 120 }),
    );
    assert.equal(wheelZoom({ deltaY: 0, deltaMode: 0, wheelDeltaY: 0 }), 1);
  });

  it("reads the pixels alone where the wheel names no ticks", () => {
    near(wheelZoom({ deltaY: -100, deltaMode: 0 }), 1.1);
    near(wheelZoom({ deltaY: 250, deltaMode: 0, wheelDeltaY: 0 }), 1.1 ** -2.5);
    near(wheelZoom({ deltaY: -6, deltaMode: 0 }), Math.exp(6 / 300));
  });

  it("counts lines as a third of a notch and a page as a notch", () => {
    near(wheelZoom({ deltaY: -3, deltaMode: 1 }), 1.1);
    near(wheelZoom({ deltaY: 1, deltaMode: 1 }), 1.1 ** (-1 / 3));
    near(wheelZoom({ deltaY: -1, deltaMode: 2 }), 1.1);
    near(wheelZoom({ deltaY: 2, deltaMode: 2 }), 1.1 ** -2);
  });
});

describe("the levels of the zoom", () => {
  const least = 1.3;
  const most = 10_000;

  it("steps to the next level nearer and farther from any zoom", () => {
    assert.equal(steppedZoom(100, "in", least, most), 150);
    assert.equal(steppedZoom(100, "out", least, most), 75);
    assert.equal(steppedZoom(37, "in", least, most), 50);
    assert.equal(steppedZoom(37, "out", least, most), 25);
    assert.equal(steppedZoom(10, "in", least, most), 25);
    assert.equal(steppedZoom(400, "in", least, most), 800);
    // Every level, in and back out.
    for (const [at, level] of ZOOM_LEVELS.entries()) {
      const next = ZOOM_LEVELS[at + 1];
      if (next !== undefined) {
        assert.equal(steppedZoom(level, "in", least, most), next);
        assert.equal(steppedZoom(next, "out", least, most), level);
      }
    }
  });

  it("steps on past a level that the field shows, though the zoom lies a little off it", () => {
    assert.equal(steppedZoom(99.8, "in", least, most), 150);
    assert.equal(steppedZoom(100.3, "out", least, most), 75);
    assert.equal(steppedZoom(99, "in", least, most), 100);
    assert.equal(steppedZoom(101, "out", least, most), 100);
  });

  it("doubles past the last level and halves before the first, within the least and the most", () => {
    assert.equal(steppedZoom(800, "in", least, most), 1600);
    assert.equal(steppedZoom(2000, "in", least, most), 3200);
    assert.equal(steppedZoom(6400, "in", least, most), most);
    assert.equal(steppedZoom(most, "in", least, most), most);
    assert.equal(steppedZoom(3200, "out", least, most), 1600);
    assert.equal(steppedZoom(20_000, "out", least, most), 6400);
    assert.equal(steppedZoom(1000, "out", least, most), 800);
    assert.equal(steppedZoom(10, "out", least, most), 5);
    assert.equal(steppedZoom(4, "out", least, most), 2.5);
    assert.equal(steppedZoom(2.5, "out", least, most), least);
    assert.equal(steppedZoom(least, "out", least, most), least);
    assert.equal(steppedZoom(0.5, "in", least, most), 2.5);
    assert.equal(steppedZoom(2.5, "in", least, most), 5);
    assert.equal(steppedZoom(8, "in", least, most), 10);
    // Without a least or a most, the steps still end.
    assert.equal(steppedZoom(0, "out", 0, Infinity), 0);
    assert.equal(steppedZoom(Infinity, "in", 0, Infinity), Infinity);
  });

  it("holds a zoom between the least and the most of the canvas", () => {
    const { least: low, most: high } = zoomRange(1);
    near(low, (MIN_SCALE / realScale(1)) * 100);
    near(high, (MAX_SCALE / realScale(1)) * 100);
    assert.equal(clampZoom(0.1, low, high), low);
    assert.equal(clampZoom(1e9, low, high), high);
    assert.equal(clampZoom(150, low, high), 150);
    near(percentOf(realScale(2) * 1.5, 2), 150);
    near(scaleOf(150, 2), realScale(2) * 1.5);
  });

  it("keeps the middle of the canvas between the controls", () => {
    assert.deepEqual(
      freeMiddle(1000, 600, { top: 40, right: 300, bottom: 60, left: 50 }),
      [375, 290],
    );
  });
});

describe("the field of the zoom", () => {
  it("shows a whole percent, and one decimal below 10 %", () => {
    assert.equal(zoomShown(100.4, "en"), "100");
    assert.equal(zoomShown(149.6, "de"), "150");
    assert.equal(zoomShown(2.54, "en"), "2.5");
    assert.equal(zoomShown(2.54, "de"), "2,5");
    assert.equal(zoomShown(9.96, "en"), "10");
    assert.equal(zoomShown(10, "en"), "10");
  });

  it("keeps the digits and one decimal mark of what is typed or pasted, and the place of the cursor", () => {
    assert.deepEqual(zoomTyped("150", 3), { text: "150", caret: 3 });
    assert.deepEqual(zoomTyped("1a50", 2), { text: "150", caret: 1 });
    assert.deepEqual(zoomTyped("abc", 3), { text: "", caret: 0 });
    assert.deepEqual(zoomTyped("12,5.3", 6), { text: "12,53", caret: 5 });
    assert.deepEqual(zoomTyped("1.2.", 4), { text: "1.2", caret: 3 });
    assert.deepEqual(zoomTyped(" 200 %", 6), { text: "200", caret: 3 });
    assert.deepEqual(zoomTyped("-5e2", 0), { text: "52", caret: 0 });
  });

  it("reads the zoom typed with a comma or a point, and nothing that is none", () => {
    assert.equal(typedZoom("150"), 150);
    assert.equal(typedZoom("12,5"), 12.5);
    assert.equal(typedZoom("12.5"), 12.5);
    assert.equal(typedZoom(",5"), 0.5);
    assert.equal(typedZoom("5."), 5);
    assert.equal(typedZoom(" 75 "), 75);
    assert.equal(typedZoom(""), null);
    assert.equal(typedZoom("   "), null);
    assert.equal(typedZoom("."), null);
    assert.equal(typedZoom("0"), null);
    assert.equal(typedZoom("0,0"), null);
    assert.equal(typedZoom("abc"), null);
  });

  it("offers fitting, the selection where there is one, and the levels", () => {
    assert.deepEqual(zoomChoices(false).slice(0, 2), [
      { command: "zoom-fit" },
      { level: 10 },
    ]);
    const chosen = zoomChoices(true);
    assert.deepEqual(chosen.slice(0, 3), [
      { command: "zoom-fit" },
      { command: "zoom-selection" },
      { level: 10 },
    ]);
    assert.equal(chosen.length, 2 + ZOOM_LEVELS.length);
    assert.deepEqual(
      ZOOM_LEVELS,
      [10, 25, 50, 75, 100, 150, 200, 300, 400, 800],
    );
    assert.equal(choiceAt(chosen, 199.7), 2 + ZOOM_LEVELS.indexOf(200));
    assert.equal(choiceAt(chosen, 130), -1);
  });

  it("lists them as the options of a listbox, the one reached and the one shown marked", () => {
    const html = zoomChoicesHtml(zoomChoices(true), 1, 200, textOf("de"));
    assert.match(
      html,
      /<div role="option" id="zoom-choice-0" class="zoom-choice" aria-selected="false" data-zoom-command="zoom-fit">Arbeitsfläche einpassen<\/div>/,
    );
    assert.match(
      html,
      /id="zoom-choice-1" class="zoom-choice" aria-selected="true" data-zoom-command="zoom-selection">Auswahl einpassen</,
    );
    assert.match(
      html,
      /id="zoom-choice-8" class="zoom-choice current" aria-selected="false" data-zoom-level="200">200 %</,
    );
    assert.equal(html.match(/role="option"/g)?.length, 12);
    assert.doesNotMatch(
      zoomChoicesHtml(zoomChoices(false), -1, 130, textOf("en")),
      /current|aria-selected="true"/,
    );
  });

  it("goes through the list with the keys, from none to the first or the last", () => {
    assert.equal(movedChoice(-1, "next", 12), 0);
    assert.equal(movedChoice(3, "next", 12), 4);
    assert.equal(movedChoice(11, "next", 12), 11);
    assert.equal(movedChoice(-1, "previous", 12), 11);
    assert.equal(movedChoice(3, "previous", 12), 2);
    assert.equal(movedChoice(0, "previous", 12), 0);
    assert.equal(movedChoice(5, "first", 12), 0);
    assert.equal(movedChoice(5, "last", 12), 11);
  });

  it("takes the keys of a combobox, the arrows stepping the zoom while the list is closed", () => {
    assert.equal(zoomKey("ArrowUp", false, false), "in");
    assert.equal(zoomKey("ArrowDown", false, false), "out");
    assert.equal(zoomKey("ArrowDown", true, false), "open");
    assert.equal(zoomKey("F4", false, false), "open");
    assert.equal(zoomKey("Enter", false, false), "apply");
    assert.equal(zoomKey("Escape", false, false), "restore");
    assert.equal(zoomKey("5", false, false), null);
    assert.equal(zoomKey("ArrowDown", false, true), "next");
    assert.equal(zoomKey("ArrowUp", false, true), "previous");
    assert.equal(zoomKey("ArrowUp", true, true), "close");
    assert.equal(zoomKey("Home", false, true), "first");
    assert.equal(zoomKey("End", false, true), "last");
    assert.equal(zoomKey("Enter", false, true), "apply");
    assert.equal(zoomKey("Escape", false, true), "close");
    assert.equal(zoomKey("F4", false, true), "close");
    assert.equal(zoomKey("a", false, true), null);
  });
});
