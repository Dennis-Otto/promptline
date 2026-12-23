import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { laserPlatesHtml } from "../src/renderer/laser-sheet.ts";
import {
  canvasSvg,
  fitView,
  plateInView,
  plateNamePlaces,
  plateNamesHtml,
  plateView,
  viewBetween,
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
import { plateCorner, plateSpaces } from "../src/shared/document/model.ts";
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
    // Alone at the end of the status bar, a plus says in a word what it adds.
    assert.match(
      html,
      /<b class="plate-plus" aria-hidden="true">\+<\/b><span class="word">Plate<\/span><\/button>$/,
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
      /data-plate="0" aria-pressed="false" title="Shows plate 1, which xTool Studio opens: 4 parts · 3 min 20 s. A double click names it."><b>Plate 1<\/b><span>4 parts · 3 min 20 s<\/span>/,
    );
    assert.match(html, /data-plate="2" aria-pressed="true"/);
    // Only the empty plate has the button that takes it away.
    assert.deepEqual(
      [...html.matchAll(/data-plate-remove="(\d)"/g)].map((match) => match[1]),
      ["1"],
    );
    assert.match(html, /Remove the empty plate 2/);
    assert.match(
      html,
      /class="plate-add"[^>]*><b class="plate-plus" aria-hidden="true">\+<\/b><\/button>$/,
    );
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
    assert.match(german, /1 Teil · 30 s/);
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
      "1 Teil · 30 s",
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
      '<button type="button" class="plate-tag" data-plate="0" tabindex="-1" aria-pressed="false" title="Macht Platte 1 zur aktiven Platte, die xTool Studio öffnet. Ein Doppelklick benennt sie."><span>Platte 1</span></button><button type="button" class="plate-tag" data-plate="1" tabindex="-1" aria-pressed="false" title="Macht Platte 2 zur aktiven Platte, die xTool Studio öffnet. Ein Doppelklick benennt sie."><span>Platte 2</span></button>',
    );
    assert.equal(
      plateTagsHtml(3, "en", ["", "Oak"]),
      [1, 2, 3]
        .map(
          (at) =>
            `<button type="button" class="plate-tag" data-plate="${at - 1}" tabindex="-1" aria-pressed="false" title="Makes plate ${at} the one shown, which xTool Studio opens. A double click names it."><span>Plate ${at}${at === 2 ? " · Oak" : ""}</span></button>`,
        )
        .join(""),
    );
    const { across, down } = plateSpaces(drawing.artboard);
    assert.deepEqual(plateTagAt(drawing, 2), [2 * (width + across), 0]);
    assert.deepEqual(plateBox(drawing, 1), {
      x: width + across,
      y: 0,
      width,
      height: drawing.artboard.height,
    });
    // The fourth begins the second row, under the first.
    const four = applyAll(drawing, [
      { type: "set-plates", plates: 4 },
    ]).document;
    assert.deepEqual(plateTagAt(four, 3), [0, drawing.artboard.height + down]);
  });
});

describe("the plates in the sheet of the laser", () => {
  it("say which plate the laser runs, open it and the next, but past the last", () => {
    assert.equal(laserPlatesHtml(undefined, "en"), "");
    assert.equal(laserPlatesHtml({ at: 0, of: 1, what: "x" }, "en"), "");
    const first = laserPlatesHtml({ at: 0, of: 3, what: "4 parts" }, "en");
    assert.match(first, /<b>Plate 1 of 3<\/b> · 4 parts/);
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
  it("lie in rows of three on its canvas, which shows them all", () => {
    const one = phoneCanvas(welcomeDocument());
    assert.equal("plates" in one, false);
    const drawing = applyAll(welcomeDocument(), [
      { type: "set-plates", plates: 2 },
    ]).document;
    const canvas = phoneCanvas(drawing);
    assert.equal(canvas.plates, 2);
    const { width, height } = drawing.artboard;
    const { across, down } = plateSpaces(drawing.artboard);
    assert.ok(
      canvasSvg(canvas).startsWith(
        `<rect class="artboard" width="${width}" height="${height}"/><rect class="artboard" x="${width + across}" width="${width}" height="${height}"/>`,
      ),
    );
    // The fourth plate begins the next row, under the first.
    assert.match(
      canvasSvg({ ...canvas, plates: 4 }),
      new RegExp(
        `<rect class="artboard" y="${height + down}" width="${width}" height="${height}"/><g class="drawing">`,
      ),
    );
    // Two plates take twice the width and the space between them, and room above for
    // their names.
    const box = { width: 2 * width + across + 32, height: 1000 };
    assert.equal(fitView(box, canvas).scale, 1);
    assert.equal(fitView(box, canvas).y, (1000 + 16 - height) / 2);
    assert.equal(fitView(box, { width, height }).scale > 1, true);
    const low = { width: 5000, height: height + 32 + 16 };
    assert.equal(fitView(low, canvas).scale, 1);
    assert.equal(fitView(low, canvas).y, 32);
  });

  it("are named over their corners by their numbers and whole names, which stand where the view shows the plates", () => {
    const drawing = applyAll(welcomeDocument(), [
      { type: "set-plates", plates: 4, names: ["", "Oak <1>"] },
    ]).document;
    const canvas = phoneCanvas(drawing);
    assert.deepEqual(canvas.names, ["", "Oak <1>"]);
    const { width, height } = drawing.artboard;
    const { across, down } = plateSpaces(drawing.artboard);
    assert.equal(
      plateNamesHtml(canvas, textOf("de")),
      '<span class="plate-tag" aria-current="true">Platte 1</span><span class="plate-tag">Platte 2 · Oak &lt;1&gt;</span><span class="plate-tag">Platte 3</span><span class="plate-tag">Platte 4</span>',
    );
    // In pixels of the canvas on the screen: each at the corner of its plate, as wide
    // as the plate and the space beside it.
    const view = { scale: 0.5, x: 10, y: 30 };
    const places = plateNamePlaces(canvas, view);
    assert.equal(places.length, 4);
    assert.deepEqual(places[0], {
      left: 10,
      top: 30,
      width: (width + across) / 2,
    });
    assert.deepEqual(places[3], {
      left: 10,
      top: 30 + (height + down) / 2,
      width: (width + across) / 2,
    });
    assert.equal(places[1]?.left, 10 + (width + across) / 2);
    // One plate has no name over it, and a drawing of one plate no names.
    assert.equal(
      plateNamesHtml(phoneCanvas(welcomeDocument()), textOf("en")),
      "",
    );
    assert.deepEqual(plateNamePlaces(phoneCanvas(welcomeDocument()), view), [
      { left: 10, top: 30, width: (width + across) / 2 },
    ]);
    assert.equal("names" in phoneCanvas(welcomeDocument()), false);
    // The plate in the middle of the view is the one that a sketch takes first, in
    // the second row as in the first.
    const whole = { width: 100, height: 100 };
    const at = (x: number, y: number) =>
      plateInView({ scale: 1, x: 50 - x, y: 50 - y }, whole, canvas);
    assert.equal(at(width / 2, height / 2), 0);
    assert.equal(at(width + across + 10, 10), 1);
    assert.equal(at(10, height + down + 10), 3);
  });
});

describe("the plate that the window shows, on the phone", () => {
  const drawing = applyAll(welcomeDocument(), [
    { type: "set-plates", plates: 5, names: ["", "Oak"] },
  ]).document;
  const canvas = phoneCanvas(drawing);

  it("marks the name of the plate that the window shows", () => {
    const tags = plateNamesHtml(canvas, textOf("en"), 1);
    assert.equal(tags.match(/aria-current/g)?.length, 1);
    assert.match(
      tags,
      /<span class="plate-tag" aria-current="true">Plate 2 · Oak<\/span>/,
    );
  });

  it("shows a plate of a machine of its own as large as that plate is", () => {
    // The place of each plate is as large as the largest; the second is a small one.
    const mixed = {
      ...canvas,
      width: 500,
      height: 400,
      plates: 2,
      sizes: [
        { width: 500, height: 400 },
        { width: 100, height: 50 },
      ],
    };
    const view = plateView({ width: 232, height: 348 }, mixed, 1);
    const [left, top] = plateCorner(mixed, 1);
    assert.equal(view.scale, 2);
    assert.ok(Math.abs(view.x + left * 2 - 16) < 1e-9);
    assert.ok(Math.abs(view.y + top * 2 - (348 + 16 - 100) / 2) < 1e-9);
  });

  it("glides to the plate shown, whole in the middle with room for its name", () => {
    const box = { width: 400, height: 300 };
    const { width, height } = drawing.artboard;
    const view = plateView(box, canvas, 4);
    const [left, top] = plateCorner(drawing.artboard, 4);
    // The plate fills the box but the margins and the room above for its name.
    assert.equal(
      view.scale,
      Math.min((400 - 32) / width, (300 - 32 - 16) / height),
    );
    const onScreen = {
      x: view.x + left * view.scale,
      y: view.y + top * view.scale,
    };
    assert.ok(Math.abs(onScreen.x * 2 + width * view.scale - 400) < 1e-9);
    assert.ok(Math.abs(onScreen.y * 2 + height * view.scale - 316) < 1e-9);
    // On its way fast at first, its zoom by the same factor each moment; there at the end.
    const from = { scale: 1, x: 0, y: 0 };
    const to = { scale: 4, x: -100, y: 40 };
    assert.deepEqual(viewBetween(from, to, 0), from);
    assert.deepEqual(viewBetween(from, to, 1), to);
    assert.deepEqual(viewBetween(from, to, 2), to);
    assert.deepEqual(viewBetween(from, to, -1), from);
    const half = viewBetween(from, to, 0.5);
    assert.equal(half.scale, 4 ** 0.875);
    assert.equal(half.x, -87.5);
    assert.equal(half.y, 35);
  });
});
