import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  adjustHtml,
  adjustOf,
  SLIDERS,
  sliderKey,
  sliderName,
  sliderOf,
  valueOfSlider,
} from "../src/renderer/adjust.ts";
import { answer } from "../src/renderer/canvas/ditherer.ts";
import {
  CSS_PER_MM,
  compareHeadHtml,
  compareSheetHtml,
  compareStatus,
  panned,
  TILE,
  tilePlace,
  ZOOM_DOT,
} from "../src/renderer/compare-sheet.ts";
import { contextMenu, MENU_COMMANDS } from "../src/renderer/menu.ts";
import {
  COMPARE_MODES,
  COMPARE_PIXELS,
  compareAnswerProblem,
  compareArea,
  compareBase,
  fitted,
  lightens,
  middleOf,
  previewOf,
  shrunkTo,
  tinted,
} from "../src/shared/document/compare.ts";
import {
  ADJUSTMENTS,
  adjusts,
  engrave,
  engravingRaster,
  engravingSize,
  NEUTRAL,
  RASTER_MODES,
  rasterProblem,
  unadjusted,
} from "../src/shared/document/dither.ts";

/** Pixels of one grey, opaque, in RGBA. */
function flat(grey: number, width: number, height: number): Uint8Array {
  const rgba = new Uint8Array(width * height * 4);
  for (let at = 0; at < width * height; at += 1) {
    rgba.set([grey, grey, grey, 255], at * 4);
  }
  return rgba;
}

/** The share of the pixels of an engraving that the laser burns. */
function burnt(rgba: Uint8Array): number {
  let count = 0;
  for (let at = 3; at < rgba.length; at += 4) {
    count += rgba[at] === 255 ? 1 : 0;
  }
  return count / (rgba.length / 4);
}

/** How many dots apart from each other an engraving burns, side by side counting as one. */
function islands(rgba: Uint8Array, width: number, height: number): number {
  const seen = new Uint8Array(width * height);
  let count = 0;
  for (let start = 0; start < seen.length; start += 1) {
    if (seen[start] || rgba[start * 4 + 3] !== 255) {
      continue;
    }
    count += 1;
    const stack = [start];
    seen[start] = 1;
    while (stack.length > 0) {
      const at = stack.pop() as number;
      const [x, y] = [at % width, Math.floor(at / width)];
      for (const [nx, ny] of [
        [x - 1, y],
        [x + 1, y],
        [x, y - 1],
        [x, y + 1],
      ] as const) {
        const next = ny * width + nx;
        if (
          nx >= 0 &&
          ny >= 0 &&
          nx < width &&
          ny < height &&
          !seen[next] &&
          rgba[next * 4 + 3] === 255
        ) {
          seen[next] = 1;
          stack.push(next);
        }
      }
    }
  }
  return count;
}

/** Pixels numbered by their place, each channel the number, for a crop to show where it took them. */
function numbered(width: number, height: number) {
  const rgba = new Uint8Array(width * height * 4);
  for (let at = 0; at < width * height; at += 1) {
    rgba.fill(at, at * 4, at * 4 + 4);
  }
  return { rgba, width, height };
}

const PLYWOOD = { sheet: "#d8b98a", engrave: "#3a2a1a" };
const SLATE = { sheet: "#303438", engrave: "#c8ccd0" };

describe("the halftone", () => {
  it("burns as much of each cell as its grey is dark, black all over and white not at all", () => {
    for (const grey of [0, 32, 64, 128, 192, 224, 255]) {
      const share = burnt(
        engrave(flat(grey, 60, 60), 60, 60, { mode: "halftone" }),
      );
      assert.ok(
        Math.abs(share - (1 - grey / 255)) < 0.05,
        `${grey}: ${share} burnt`,
      );
    }
  });

  it("spaces its dots by the cell in mm at the lines of the raster", () => {
    // A light grey makes one round dot in each cell: half as many dots each way where
    // the cell is twice as large, the same share burnt.
    const light = flat(200, 96, 96);
    const dots = (raster: Parameters<typeof engrave>[3]) => {
      const out = engrave(light, 96, 96, raster);
      return { out, count: islands(out, 96, 96), share: burnt(out) };
    };
    const fine = dots({ mode: "halftone" });
    const coarse = dots({ mode: "halftone", cell: 1.2, linesPerMm: 10 });
    assert.ok(
      fine.count > coarse.count * 3 && fine.count < coarse.count * 5,
      `${fine.count} and ${coarse.count} dots`,
    );
    for (const each of [fine, coarse]) {
      assert.ok(Math.abs(each.share - 55 / 255) < 0.06, String(each.share));
    }
    // The cell in pixels counts: 1.2 mm at 5 lines per mm is 0.6 mm at 10.
    assert.deepEqual(
      dots({ mode: "halftone", cell: 1.2, linesPerMm: 5 }).out,
      fine.out,
    );
  });

  it("is a mode of its own, whose cell takes 0.2 to 5 mm", () => {
    assert.ok(RASTER_MODES.includes("halftone"));
    assert.equal(rasterProblem({ mode: "halftone", cell: 0.2 }), null);
    assert.equal(rasterProblem({ mode: "halftone", cell: 5 }), null);
    assert.match(
      String(rasterProblem({ mode: "halftone", cell: 0.1 })),
      /cell is 0.2 to 5/,
    );
  });
});

describe("the adjustments of a picture", () => {
  it("tell whether a raster adjusts its greys, and leave its mode and the rest without them", () => {
    assert.deepEqual(ADJUSTMENTS, [
      "brightness",
      "contrast",
      "gamma",
      "sharpen",
    ]);
    assert.deepEqual(NEUTRAL, {
      brightness: 0,
      contrast: 0,
      gamma: 1,
      sharpen: 0,
    });
    assert.equal(adjusts({ mode: "grey" }), false);
    assert.equal(adjusts({ mode: "grey", gamma: 1, contrast: 0 }), false);
    assert.equal(adjusts({ mode: "grey", sharpen: 0.5 }), true);
    assert.equal(adjusts({ mode: "grey", levels: true, invert: true }), false);
    assert.deepEqual(
      unadjusted({
        mode: "stucki",
        brightness: 10,
        contrast: -5,
        gamma: 2,
        sharpen: 1,
        levels: true,
        invert: true,
        linesPerMm: 12,
      }),
      { mode: "stucki", levels: true, invert: true, linesPerMm: 12 },
    );
  });

  it("size a picture within fewer pixels where asked, as the sliders show it", () => {
    assert.deepEqual(engravingSize(100, 100, 10, 10_000), {
      width: 100,
      height: 100,
    });
    assert.deepEqual(engravingSize(100, 100, 20, 10_000), {
      width: 100,
      height: 100,
    });
  });

  it("stand as sliders, gamma by tenths of a tenfold, sharpen by tenths", () => {
    assert.deepEqual(SLIDERS.gamma, { min: -100, max: 100, step: 1 });
    assert.equal(sliderOf("gamma", 1), 0);
    assert.equal(sliderOf("gamma", 10), 100);
    assert.equal(sliderOf("gamma", 0.1), -100);
    assert.equal(sliderOf("brightness", 30), 30);
    assert.equal(valueOfSlider("gamma", 0), 1);
    assert.equal(valueOfSlider("gamma", 30), 2);
    assert.equal(valueOfSlider("gamma", -100), 0.1);
    assert.equal(valueOfSlider("sharpen", 1.24), 1.2);
    assert.equal(valueOfSlider("contrast", -40), -40);
    assert.equal(sliderName("contrast"), "adjust-contrast");
    assert.equal(sliderKey("adjust-contrast"), "contrast");
    assert.equal(sliderKey("adjust-threshold"), "threshold");
    assert.equal(sliderKey("adjust-levels"), null);
    assert.equal(sliderKey("contrast"), null);
  });

  it("show the threshold where that is the mode, each with its number, and Reset where they adjust", () => {
    assert.deepEqual(adjustOf({ mode: "threshold" }), {
      values: {
        threshold: 128,
        brightness: 0,
        contrast: 0,
        gamma: 1,
        sharpen: 0,
      },
      reset: false,
    });
    assert.deepEqual(adjustOf({ mode: "threshold", threshold: 90, gamma: 2 }), {
      values: {
        threshold: 90,
        brightness: 0,
        contrast: 0,
        gamma: 2,
        sharpen: 0,
      },
      reset: true,
    });
    const plain = adjustOf({ mode: "floyd-steinberg" });
    assert.equal(plain.values.threshold, undefined);
    const html = adjustHtml(plain);
    assert.match(html, /<span class="title">Adjust<\/span>/);
    assert.doesNotMatch(html, /adjust-threshold/);
    assert.equal(html.match(/type="range"/g)?.length, 4);
    assert.match(
      html,
      /name="adjust-gamma" min="-100" max="100" step="1" value="0"/,
    );
    assert.match(html, /data-act="raster:reset" title="[^"]+" disabled>Reset/);
    const german = adjustHtml(
      adjustOf({ mode: "threshold", sharpen: 0.5, gamma: 2 }),
      "de",
    );
    assert.match(german, /Helligkeit/);
    assert.match(german, /name="adjust-threshold"/);
    assert.match(german, /name="sharpen" value="0,5"/);
    assert.match(german, /name="adjust-gamma" [^>]*value="30"/);
    assert.match(german, /data-act="raster:reset" title="[^"]+">Zurücksetzen/);
  });
});

describe("the comparison of the raster methods", () => {
  it("compares grey and every method that makes dots, each once", () => {
    assert.equal(COMPARE_MODES[0], "grey");
    assert.equal(new Set(COMPARE_MODES).size, RASTER_MODES.length);
    assert.ok(RASTER_MODES.every((mode) => COMPARE_MODES.includes(mode)));
  });

  it("starts from the picture's own raster, else what suits the material", () => {
    assert.equal(lightens(PLYWOOD), false);
    assert.equal(lightens(SLATE), true);
    // A colour it can't read counts as black.
    assert.equal(lightens({ sheet: "wood", engrave: "#ffffff" }), true);
    const own = { mode: "atkinson", brightness: 20 } as const;
    assert.equal(compareBase(own, SLATE), own);
    assert.deepEqual(compareBase(undefined, PLYWOOD), engravingRaster("light"));
    assert.deepEqual(compareBase(undefined, SLATE), engravingRaster("dark"));
  });

  it("compares a picture whole, or the middle of a large one in its proportions", () => {
    assert.deepEqual(compareArea(60, 45, 10), {
      x: 0,
      y: 0,
      width: 60,
      height: 45,
      dots: { width: 600, height: 450 },
    });
    const large = compareArea(400, 300, 10);
    assert.ok(large.width < 400 && large.height < 300);
    assert.ok(Math.abs(large.width / large.height - 4 / 3) < 1e-9);
    assert.ok(Math.abs(large.x - (400 - large.width) / 2) < 1e-9);
    assert.ok(Math.abs(large.y - (300 - large.height) / 2) < 1e-9);
    assert.ok(
      Math.abs(large.dots.width * large.dots.height - COMPARE_PIXELS) <
        COMPARE_PIXELS / 1000,
    );
    assert.deepEqual(compareArea(0.01, 0.01, 10).dots, { width: 1, height: 1 });
    assert.equal(compareArea(100, 100, 10, 2500).dots.width, 50);
  });

  it("shows the dots in the colours of the material, opaque, the greys between", () => {
    const engraved = new Uint8Array([0, 0, 0, 0, 0, 0, 0, 255, 0, 0, 0, 128]);
    assert.deepEqual(
      [...tinted(engraved, { sheet: "#ffffff", engrave: "#000000" })],
      [255, 255, 255, 255, 0, 0, 0, 255, 127, 127, 127, 255],
    );
    assert.deepEqual(
      [...tinted(new Uint8Array([0, 0, 0, 255]), PLYWOOD)],
      [0x3a, 0x2a, 0x1a, 255],
    );
    // The worker tints where the job asks, and leaves the dots alone where it doesn't.
    const job = {
      id: 1,
      pixels: flat(0, 2, 1),
      width: 2,
      height: 1,
      raster: { mode: "threshold" } as const,
    };
    assert.deepEqual([...answer(job).pixels], [0, 0, 0, 255, 0, 0, 0, 255]);
    assert.deepEqual(
      [...answer({ ...job, tint: PLYWOOD }).pixels],
      [0x3a, 0x2a, 0x1a, 255, 0x3a, 0x2a, 0x1a, 255],
    );
  });

  it("makes dots smaller as the eye sees them from a step back, never larger", () => {
    const pixels = numbered(4, 2);
    assert.equal(shrunkTo(pixels, 4, 2), pixels);
    assert.equal(shrunkTo(pixels, 8, 8), pixels);
    const half = shrunkTo(pixels, 2, 1);
    assert.deepEqual([half.width, half.height], [2, 1]);
    // The means of 0, 1, 4 and 5, and of 2, 3, 6 and 7, rounded.
    assert.deepEqual([...half.rgba], [3, 3, 3, 3, 5, 5, 5, 5]);
    // Smaller one way only, as large as it is the other.
    const narrow = shrunkTo(pixels, 2, 5);
    assert.deepEqual([narrow.width, narrow.height], [2, 2]);
    assert.deepEqual(
      [...narrow.rgba].filter((_, at) => at % 4 === 0),
      [1, 3, 5, 7],
    );
  });

  it("fits a preview within its longer side, and takes the middle at the real dots", () => {
    assert.deepEqual(fitted(600, 450, 256), { width: 256, height: 192 });
    assert.deepEqual(fitted(100, 50, 256), { width: 100, height: 50 });
    assert.deepEqual(fitted(1000, 1, 10), { width: 10, height: 1 });
    const pixels = numbered(4, 4);
    const middle = middleOf(pixels, 2);
    assert.deepEqual([middle.width, middle.height], [2, 2]);
    assert.deepEqual(
      [...middle.rgba].filter((_, at) => at % 4 === 0),
      [5, 6, 9, 10],
    );
    assert.deepEqual([...middleOf(pixels, 9).rgba], [...pixels.rgba]);
    assert.deepEqual(previewOf(pixels, "detail", 2), middle);
    const whole = previewOf(pixels, "whole", 2);
    assert.deepEqual([whole.width, whole.height], [2, 2]);
    assert.deepEqual(
      [...whole.rgba].filter((_, at) => at % 4 === 0),
      [3, 5, 11, 13],
    );
  });

  it("takes the window's answer only where it has the previews as PNG", () => {
    const good = {
      lines: 10,
      whole: true,
      raster: { mode: "grey" },
      area: { x: 0, y: 0, width: 10, height: 10 },
      previews: [{ mode: "grey", png: new Uint8Array([1]) }],
    };
    assert.equal(compareAnswerProblem(good), null);
    for (const bad of [
      null,
      { ...good, lines: "10" },
      { ...good, whole: 1 },
      { ...good, raster: null },
      { ...good, area: null },
      { ...good, previews: "none" },
      { ...good, previews: [{ mode: "grey", png: [1] }] },
      { ...good, previews: [null] },
    ]) {
      assert.equal(compareAnswerProblem(bad), "the window compared nothing");
    }
  });
});

describe("the sheet Compare", () => {
  const sheet = {
    name: "Muster <1>",
    lines: 12.7,
    material: "Plywood",
    modes: ["grey", "halftone"] as const,
    chosen: "halftone" as const,
    view: "fit" as const,
    part: null,
  };

  it("says what it shows, at which lines on which material, and of which part", () => {
    const head = compareHeadHtml(sheet, "en");
    assert.match(
      head,
      /Muster &lt;1&gt; as it engraves at 12.7 lines\/mm on Plywood\./,
    );
    assert.doesNotMatch(head, /compare-part/);
    assert.match(head, /data-view="fit" aria-pressed="true">Whole/);
    assert.match(head, /data-view="real" aria-pressed="false">Actual Size/);
    assert.match(head, /0 of 2 ready/);
    const german = compareHeadHtml(
      { ...sheet, material: null, part: { width: 163.33, height: 122.5 } },
      "de",
    );
    assert.match(
      german,
      /Muster &lt;1&gt;, wie es mit 12,7 Linien\/mm graviert/,
    );
    assert.match(german, /seine Mitte von 163,33 × 122,5 mm/);
    assert.match(german, /Echte Größe/);
  });

  it("has a tile for each method, the chosen one pressed, and the hint to drag where it zooms", () => {
    const html = compareSheetHtml(sheet, "de");
    assert.equal(html.match(/class="compare-tile"/g)?.length, 2);
    assert.match(html, /data-mode="grey" aria-pressed="false" title="[^"]+"/);
    assert.match(html, /data-mode="halftone" aria-pressed="true"/);
    assert.match(html, /<span class="compare-name">Halbton<\/span>/);
    assert.match(html, /<p class="hint compare-pan" hidden>/);
    assert.match(html, /value="done">Fertig<\/button>/);
    assert.match(
      compareSheetHtml({ ...sheet, view: "zoom" }, "en"),
      /<p class="hint compare-pan">Drag/,
    );
  });

  it("opens from the menu of one picture, in German too", () => {
    const state = {
      selected: 1,
      canPaste: false,
      gridShown: true,
      snapping: true,
      picture: true,
    };
    const items = (shown: typeof state) =>
      contextMenu(shown, "de").flatMap((item) =>
        "separator" in item ? [] : [[item.id, item.label]],
      );
    assert.ok(MENU_COMMANDS.includes("compare-engraving"));
    assert.deepEqual(
      items(state).find(([id]) => id === "compare-engraving"),
      ["compare-engraving", "Rastermethoden vergleichen …"],
    );
    assert.equal(
      items({ ...state, picture: false }).find(
        ([id]) => id === "compare-engraving",
      ),
      undefined,
    );
  });

  it("counts the methods that are ready", () => {
    assert.equal(compareStatus(3, 8, "en"), "3 of 8 ready");
    assert.equal(compareStatus(8, 8, "en"), "All 8 ready");
    assert.equal(compareStatus(8, 8, "de"), "Alle 8 fertig");
  });

  it("places an engraving whole in its tile, at its size in mm, or with its dots zoomed", () => {
    const dots = { width: 600, height: 450 };
    const area = { width: 60, height: 45 };
    const fit = tilePlace("fit", dots, area, [0.5, 0.5], 2);
    assert.deepEqual(fit, {
      width: TILE,
      height: 138,
      left: 0,
      top: 23,
      drawn: { width: 368, height: 276 },
    });
    // At its size: 60 mm is wider than the tile, which shows its middle; 45 mm not.
    const real = tilePlace("real", dots, area, [0.5, 0.5], 2);
    assert.ok(Math.abs(real.width - 60 * CSS_PER_MM) < 1e-9);
    assert.ok(Math.abs(real.left - (TILE / 2 - real.width / 2)) < 1e-9);
    assert.ok(Math.abs(real.top - (TILE - 45 * CSS_PER_MM) / 2) < 1e-9);
    assert.deepEqual(real.drawn, { width: 454, height: 340 });
    // Zoomed to the top left corner, as far as the dots fill the tile, at its own dots.
    const zoom = tilePlace("zoom", dots, area, [0, 1], 2);
    assert.equal(zoom.width, 600 * ZOOM_DOT);
    assert.equal(zoom.left, 0);
    assert.equal(zoom.top, TILE - 450 * ZOOM_DOT);
    assert.deepEqual(zoom.drawn, dots);
    assert.deepEqual(
      tilePlace("fit", dots, area, [0.5, 0.5], 0.0001, 100).drawn,
      { width: 1, height: 1 },
    );
  });

  it("moves the middle against a drag, within the engraving", () => {
    const place = { width: 1800, height: 1350 };
    const [x, y] = panned([0.5, 0.5], [90, -45], place);
    assert.ok(
      Math.abs(x - 0.45) < 1e-9 && Math.abs(y - (0.5 + 45 / 1350)) < 1e-9,
    );
    assert.deepEqual(
      panned([0.1, 0.9], [1000, -1000], { width: 100, height: 100 }),
      [0, 1],
    );
  });
});
