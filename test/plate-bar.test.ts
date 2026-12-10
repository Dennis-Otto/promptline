import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { laserPlatesHtml } from "../src/renderer/laser-sheet.ts";
import {
  canvasSvg,
  fitView,
  plateTagSize,
} from "../src/renderer/phone/view.ts";
import {
  plateBarHtml,
  plateBox,
  plateEdges,
  plateNameFieldHtml,
  plateTagAt,
  plateTagsHtml,
  plateWhat,
  wheelAcross,
} from "../src/renderer/plate-bar.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import { textOf } from "../src/shared/i18n.ts";
import { phoneCanvas } from "../src/shared/phone.ts";

const PLATES = [
  { at: 0, objects: 4, seconds: 200, name: "" },
  { at: 1, objects: 0, seconds: 0, name: "" },
  { at: 2, objects: 1, seconds: 30, name: "" },
];

describe("the bar of the plates", () => {
  it("is the button that adds a plate alone for a drawing of one plate", () => {
    const html = plateBarHtml(
      [{ at: 0, objects: 3, seconds: 9, name: "" }],
      0,
      "en",
    );
    assert.match(
      html,
      /^<button type="button" class="plate-add" data-plate-add/,
    );
    assert.doesNotMatch(html, /data-plate="/);
    assert.match(
      plateBarHtml([], 0, "de"),
      /Eine Platte hinter der letzten hinzufügen/,
    );
  });

  it("shows each plate with its parts and its time, the one shown pressed, and takes an empty one away", () => {
    const html = plateBarHtml(PLATES, 2, "en");
    assert.equal(html.match(/class="plate"/g)?.length, 3);
    assert.match(
      html,
      /data-plate="0" aria-pressed="false" title="Shows plate 1, which xTool Studio opens: 4 part\(s\) · 3 min 20 s. A double click names it."><b>Plate 1<\/b><span>4 part\(s\) · 3 min 20 s<\/span>/,
    );
    assert.match(html, /data-plate="2" aria-pressed="true"/);
    // Only the empty plate has the button that takes it away.
    assert.deepEqual(
      [...html.matchAll(/data-plate-remove="(\d)"/g)].map((match) => match[1]),
      ["1"],
    );
    assert.match(html, /Remove the empty plate 2/);
    assert.match(html, /class="plate-add"[^>]*>\+<\/button>$/);
    // The plates scroll in a track between two arrows; the button that adds one stays
    // outside it, in sight.
    assert.match(
      html,
      /^<button type="button" class="plate-scroll" data-plate-scroll="-1" aria-label="Earlier plates" title="Earlier plates">‹<\/button><div class="plate-track"><button type="button" class="plate" data-plate="0"/,
    );
    assert.match(
      html,
      /<\/button><\/div><button type="button" class="plate-scroll" data-plate-scroll="1" aria-label="Later plates" title="Later plates">›<\/button><button type="button" class="plate-add"/,
    );
    const german = plateBarHtml(PLATES, 0, "de");
    assert.match(german, /<b>Platte 2<\/b><span>leer<\/span>/);
    assert.match(german, /1 Teil\(e\) · 30 s/);
    assert.match(
      german,
      /aria-label="Frühere Platten"[\s\S]*aria-label="Spätere Platten"/,
    );
  });

  it("knows where more plates lie than the track shows, and scrolls them by the wheel", () => {
    // All in sight, half a pixel of rounding aside.
    assert.deepEqual(plateEdges(0, 400, 400.4), {
      more: false,
      before: false,
      after: false,
    });
    // At the start, in the middle, and at the end of 1563 pixels of plates.
    assert.deepEqual(plateEdges(0, 404, 1563), {
      more: true,
      before: false,
      after: true,
    });
    assert.deepEqual(plateEdges(500, 404, 1563), {
      more: true,
      before: true,
      after: true,
    });
    assert.deepEqual(plateEdges(1159, 404, 1563), {
      more: true,
      before: true,
      after: false,
    });
    // The wheel of a mouse turns up or down, a trackpad sideways.
    assert.equal(wheelAcross(0, 120), 120);
    assert.equal(wheelAcross(-40, 3), -40);
    assert.equal(wheelAcross(0, 0), 0);
  });

  it("shows the name of a plate beside its number, which a double click changes in a field", () => {
    const html = plateBarHtml(
      [
        PLATES[0] as (typeof PLATES)[number],
        { at: 1, objects: 1, seconds: 30, name: "Oak & <Ash>" },
      ],
      1,
      "de",
    );
    assert.match(html, /data-plate="0"[^>]*><b>Platte 1<\/b>/);
    assert.match(
      html,
      /data-plate="1"[^>]*Ein Doppelklick benennt sie\."><b>Platte 2 · Oak &amp; &lt;Ash&gt;<\/b>/,
    );
    assert.equal(
      plateNameFieldHtml(1, 'Eiche "alt"', "de"),
      '<input type="text" class="plate-name" data-plate-name="1" value="Eiche &quot;alt&quot;" maxlength="40" autocomplete="off" spellcheck="false" aria-label="Name von Platte 2" placeholder="Platte 2: ein Name, etwa Eiche">',
    );
    assert.match(
      plateNameFieldHtml(0, "", "en"),
      /placeholder="Plate 1: a name, such as Oak"/,
    );
  });

  it("says what lies on a plate", () => {
    assert.equal(
      plateWhat(PLATES[1] as (typeof PLATES)[number], "en"),
      "empty",
    );
    assert.equal(
      plateWhat(PLATES[2] as (typeof PLATES)[number], "de"),
      "1 Teil(e) · 30 s",
    );
  });

  it("names each plate over its corner, where there are several", () => {
    const drawing = applyAll(welcomeDocument(), [
      { type: "set-plates", plates: 3 },
    ]).document;
    const width = drawing.artboard.width;
    assert.equal(plateTagsHtml(1, "en"), "");
    assert.equal(
      plateTagsHtml(2, "de"),
      '<span class="plate-tag" data-plate="0">Platte 1</span><span class="plate-tag" data-plate="1">Platte 2</span>',
    );
    assert.equal(
      plateTagsHtml(3, "en", ["", "Oak"]),
      '<span class="plate-tag" data-plate="0">Plate 1</span><span class="plate-tag" data-plate="1">Plate 2 · Oak</span><span class="plate-tag" data-plate="2">Plate 3</span>',
    );
    assert.deepEqual(plateTagAt(drawing, 2), [2 * (width + 20), 0]);
    assert.deepEqual(plateBox(drawing, 1), {
      x: width + 20,
      y: 0,
      width,
      height: drawing.artboard.height,
    });
  });
});

describe("the plates in the sheet of the laser", () => {
  it("say which plate the laser runs, open it and the next, but past the last", () => {
    assert.equal(laserPlatesHtml(undefined, "en"), "");
    assert.equal(laserPlatesHtml({ at: 0, of: 1, what: "x" }, "en"), "");
    const first = laserPlatesHtml({ at: 0, of: 3, what: "4 part(s)" }, "en");
    assert.match(first, /<b>Plate 1 of 3<\/b> · 4 part\(s\)/);
    assert.match(
      first,
      /data-laser="plate-open"[^>]*>Open Plate 1 in xTool Studio/,
    );
    assert.match(
      first,
      /data-laser="plate-next" class="laser-step-button">Next Plate/,
    );
    const last = laserPlatesHtml(
      { at: 2, of: 3, what: "leer" },
      "de",
      " disabled",
    );
    assert.match(last, /<b>Platte 3 von 3<\/b> · leer/);
    assert.match(
      laserPlatesHtml({ at: 1, of: 3, what: "leer", name: "Eiche <1>" }, "de"),
      /<b>Platte 2 von 3 · Eiche &lt;1&gt;<\/b> · leer/,
    );
    assert.match(
      last,
      /data-laser="plate-open" class="laser-step-button" disabled>Platte 3 in xTool Studio öffnen/,
    );
    assert.match(
      last,
      /data-laser="plate-next" class="laser-step-button" disabled>Nächste Platte/,
    );
  });
});

describe("the plates on the phone", () => {
  it("lie side by side on its canvas, which shows them all", () => {
    const one = phoneCanvas(welcomeDocument());
    assert.equal("plates" in one, false);
    const drawing = applyAll(welcomeDocument(), [
      { type: "set-plates", plates: 2 },
    ]).document;
    const canvas = phoneCanvas(drawing);
    assert.equal(canvas.plates, 2);
    const { width, height } = drawing.artboard;
    assert.ok(
      canvasSvg(canvas, textOf("en")).startsWith(
        `<rect class="artboard" width="${width}" height="${height}"/><rect class="artboard" x="${width + 20}" width="${width}" height="${height}"/>`,
      ),
    );
    // Two plates take twice the width and the space between them, and room above for
    // their names.
    const box = { width: 2 * width + 20 + 32, height: 1000 };
    assert.equal(fitView(box, canvas).scale, 1);
    assert.equal(fitView(box, canvas).y, (1000 + 16 - height) / 2);
    assert.equal(fitView(box, { width, height }).scale > 1, true);
    const low = { width: 5000, height: height + 32 + 16 };
    assert.equal(fitView(low, canvas).scale, 1);
    assert.equal(fitView(low, canvas).y, 32);
  });

  it("are named over their corners by their numbers and names, as large on the screen as the view zooms", () => {
    const drawing = applyAll(welcomeDocument(), [
      { type: "set-plates", plates: 3, names: ["", "Oak <1>"] },
    ]).document;
    const canvas = phoneCanvas(drawing);
    assert.deepEqual(canvas.names, ["", "Oak <1>"]);
    const width = drawing.artboard.width;
    const svg = canvasSvg(canvas, textOf("de"));
    assert.ok(
      svg.endsWith(
        `<g class="plate-tags"><text class="plate-tag" x="0" y="0" dy="-0.45em">Platte 1</text><text class="plate-tag" x="${width + 20}" y="0" dy="-0.45em">Platte 2 · Oak &lt;1&gt;</text><text class="plate-tag" x="${2 * (width + 20)}" y="0" dy="-0.45em">Platte 3</text></g>`,
      ),
    );
    // One plate has no tag, nor a drawing without names any.
    assert.doesNotMatch(
      canvasSvg(phoneCanvas(welcomeDocument()), textOf("en")),
      /plate-tag/,
    );
    assert.equal("names" in phoneCanvas(welcomeDocument()), false);
    assert.equal(plateTagSize({ scale: 2, x: 0, y: 0 }), 6);
    assert.equal(plateTagSize({ scale: 3, x: 0, y: 0 }), 4);
    assert.equal(plateTagSize({ scale: 7, x: 0, y: 0 }), 1.714);
  });
});
