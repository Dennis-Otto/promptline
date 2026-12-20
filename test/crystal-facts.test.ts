import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { crystalControls, mmOf } from "../src/renderer/crystal3d/facts.ts";
import type { CrystalScene } from "../src/renderer/crystal3d/index.ts";
import { textOf } from "../src/shared/i18n.ts";

/** xTool's own crystal, 50 × 80 × 50 mm, with a ring in it, all its points shown. */
const RING: CrystalScene = {
  block: {
    width: 50,
    height: 80,
    depth: 50,
    shape: "block",
    margin: 2,
    pitch: 0.07,
    layer: 0.07,
  },
  count: 12_345,
  shown: 12_345,
  points: new Float32Array(),
  box: { x: [15, 35], y: [30, 50], z: [20, 30.25] },
  outside: 0,
  full: false,
};

/** A block thicker than the X1 takes on its whole bed, empty, with more points than it shows. */
const THICK: CrystalScene = {
  ...RING,
  block: { ...RING.block, depth: 60.5 },
  count: 2_000_000,
  shown: 150_000,
  box: null,
  outside: 40,
  full: true,
};

const en = { text: textOf("en"), locale: "en" };
const de = { text: textOf("de"), locale: "de" };
const ALL = ["angle", "front", "side", "top", "back"] as const;

/** The text of the HTML without its tags, its spaces made one. */
function words(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

describe("what the sheet of the crystal says", () => {
  it("writes mm in the language of the window, to a tenth", () => {
    assert.equal(mmOf(30.25, "en"), "30.3");
    assert.equal(mmOf(30.25, "de"), "30,3");
    assert.equal(mmOf(1234, "de"), "1.234");
  });

  it("offers the views with the chosen one, the export, the sizes and how to turn it", () => {
    const html = crystalControls(RING, en, { names: ALL, chosen: "side" });
    assert.equal(html.match(/class="crystal3d-view/g)?.length, 5);
    assert.match(
      html,
      /class="crystal3d-view chosen" data-crystal-view="side">Side</,
    );
    assert.equal(html.match(/crystal3d-view chosen/g)?.length, 1);
    assert.match(html, /data-crystal-export>Export for xTool Studio…</);
    assert.match(
      words(html),
      /Crystal 50 × 80 × 50 mm · engraving 20 × 20 × 10\.3 mm · 12,345 points/,
    );
    assert.match(html, /class="crystal3d-hint">Drag to turn it freely/);
    assert.doesNotMatch(html, /crystal3d-warning|WebGL/);
    // One note, empty, in which the export says where its file went.
    assert.deepEqual(html.match(/<p class="crystal3d-note"[^>]*>[^<]*</g), [
      '<p class="crystal3d-note" aria-live="polite"><',
    ]);
  });

  it("warns of points left out, of too many and of a block too thick, and of the points shown", () => {
    const html = crystalControls(THICK, de, { names: ALL, chosen: "angle" });
    assert.match(
      words(html),
      /Kristall 50 × 80 × 60,5 mm · noch erzeugt nichts Punkte · 2\.000\.000 Punkte, davon 150\.000 gezeigt/,
    );
    const warnings = [
      ...html.matchAll(/<p class="crystal3d-warning">([^<]*)</g),
    ].map((match) => match[1]);
    assert.deepEqual(warnings, [
      "Bis zu 40 Punkte lagen zu nah an einer Fläche des Glases und bleiben weg.",
      de.text("crystal.full"),
      de.text("crystal.thick"),
    ]);
  });

  it("says plainly that a system without WebGL shows no view, and keeps the facts and the export", () => {
    const html = crystalControls(RING, en, null);
    assert.doesNotMatch(html, /crystal3d-view|crystal3d-hint/);
    assert.match(html, /data-crystal-export>Export for xTool Studio…</);
    assert.match(words(html), /Crystal 50 × 80 × 50 mm · .* · 12,345 points/);
    // The note of the 3D view of the model, before the empty one of the export.
    assert.deepEqual(html.match(/<p class="crystal3d-note"[^>]*>[^<]*</g), [
      `<p class="crystal3d-note">The 3D view can&#39;t start: this system gives it no WebGL to draw with.<`,
      '<p class="crystal3d-note" aria-live="polite"><',
    ]);
    assert.match(
      crystalControls(THICK, de, null),
      /<p class="crystal3d-note">Die 3D-Ansicht startet nicht: Dieses System gibt ihr kein WebGL zum Zeichnen\.<\/p>/,
    );
  });

  it("escapes what it shows", () => {
    const html = crystalControls(
      RING,
      {
        text: (key) => (key === "crystal.view.angle" ? "<b>" : key),
        locale: "en",
      },
      { names: ["angle"], chosen: "front" },
    );
    assert.match(html, /data-crystal-view="angle">&lt;b&gt;</);
    assert.doesNotMatch(html, /chosen/);
  });
});
