import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { LaserStatus } from "../src/main/x1/laser.ts";
import {
  alignedText,
  bedToggled,
  laserProblemText,
  laserSheetHtml,
  laserSheetState,
  measuredChanges,
  presetThickness,
  readThickness,
  scannedText,
  sheetFields,
  shotText,
} from "../src/renderer/laser-sheet.ts";
import type { Bed } from "../src/shared/document/bed.ts";

const UNPAIRED: LaserStatus = {
  paired: false,
  ip: null,
  name: null,
  serial: null,
  busy: false,
};
const PAIRED: LaserStatus = {
  paired: true,
  ip: "192.168.1.20",
  name: "Shop X1",
  serial: "S",
  busy: false,
};
const BED: Bed = {
  shown: true,
  kept: false,
  photo: {
    src: "data:image/jpeg;base64,AAAA",
    x: 0,
    y: 0,
    width: 615,
    height: 320,
    taken: "2026-12-05T10:00:00.000Z",
    camera: "far",
    thickness: 3,
  },
};

describe("the sheet of the X1", () => {
  it("opens for the material of the document, by the overview camera", () => {
    assert.deepEqual(laserSheetState(PAIRED, "plywood-6"), {
      device: "x1",
      status: PAIRED,
      found: [],
      address: "192.168.1.20",
      camera: "far",
      material: "plywood-6",
      thickness: "6",
      bedDistance: null,
      message: "",
      failed: false,
    });
    const other = laserSheetState(UNPAIRED, null);
    assert.equal(other.material, "");
    assert.equal(other.thickness, "3");
    assert.equal(other.address, "");
  });

  it("finds and pairs an X1 that isn't paired yet", () => {
    const state = laserSheetState(UNPAIRED, null);
    const empty = laserSheetHtml(state, undefined);
    assert.match(empty, /Pair your X1/);
    assert.doesNotMatch(empty, /laser-found/);
    assert.match(empty, /data-laser="search" class="primary"/);
    assert.match(empty, /data-laser="pair-address">Pair by IP/);
    const found = laserSheetHtml(
      {
        ...state,
        found: [
          {
            ip: "10.0.0.9",
            name: "<X1>",
            serial: "S",
            firmware: "40",
            code: "JS001",
          },
        ],
        message: "Searching the network …",
        status: { ...UNPAIRED, busy: true },
      },
      undefined,
      "de",
    );
    assert.match(found, /&lt;X1&gt; · 10\.0\.0\.9/);
    assert.match(found, /data-laser="pair:0" class="laser-pair" disabled/);
    assert.match(found, /<p class="hint" role="status">Searching/);
    assert.match(found, /Kopple deinen X1/);
  });

  it("photographs the bed of a paired X1, and shows the boxes of its photo", () => {
    const state = {
      ...laserSheetState(PAIRED, "plywood-3"),
      message: "The X1 doesn't answer.",
      failed: true,
    };
    const html = laserSheetHtml(state, BED);
    assert.match(html, /Paired with Shop X1 at 192\.168\.1\.20/);
    assert.match(html, /class="laser-forget"/);
    assert.match(html, /<option value="far" selected>Overview \(lid\)/);
    assert.match(html, /<option value="plywood-3" selected>/);
    assert.match(html, /<option value="">Other/);
    assert.match(html, /name="shown" checked/);
    assert.match(html, /name="kept">/);
    assert.match(
      html,
      /<p class="refusal" role="status">The X1 doesn&#39;t answer/,
    );
    const plain = laserSheetHtml(
      {
        ...laserSheetState({ ...PAIRED, name: null, ip: null }, null),
        camera: "near",
      },
      { shown: true, kept: false },
      "de",
    );
    assert.match(plain, /Gekoppelt mit X1 unter \./);
    assert.match(plain, /<option value="" selected>Anderes/);
    assert.match(plain, /<option value="near" selected>/);
    assert.doesNotMatch(plain, /name="shown"/);
    // The two buttons of the red dot, which ask before they measure.
    assert.match(
      html,
      /<button type="button" data-laser="measure-bed" class="laser-measure">Measure the bed<\/button>/,
    );
    assert.match(html, /data-laser="measure-material" class="laser-measure">/);
    assert.match(html, /Not yet tested on an X1/);
    assert.match(plain, />Material messen</);
  });

  it("takes the thickness from the bed and the material that the red dot measured", () => {
    assert.deepEqual(measuredChanges(null, "bed", null), {
      message: "Nothing was measured.",
      failed: false,
    });
    assert.deepEqual(measuredChanges(null, "bed", 301.26), {
      bedDistance: 301.26,
      message:
        "The bed lies 301.3 mm from the red dot. Now place the material under the head and measure it.",
      failed: false,
    });
    assert.deepEqual(measuredChanges(null, "material", 298), {
      message: "Measure the empty bed first.",
      failed: true,
    });
    assert.deepEqual(measuredChanges(301.25, "material", 298.04, "de"), {
      thickness: "3.2",
      message:
        "Das Material ist 3,2 mm dick, das Feld zeigt es jetzt; prüfe es einmal.",
      failed: false,
    });
    for (const distance of [302, 301.25, 200]) {
      const odd = measuredChanges(301.25, "material", distance);
      assert.equal(odd.failed, true);
      assert.match(String(odd.message), /can't be: measure the bed/);
    }
  });

  it("words the answers of the X1", () => {
    assert.equal(
      laserProblemText({ ok: false, problem: "input", message: "Odd." }),
      "Odd.",
    );
    assert.equal(
      laserProblemText({ ok: false, problem: "refused", message: "busy" }),
      "The X1 refused: busy",
    );
    assert.match(
      laserProblemText(
        { ok: false, problem: "pairing-timeout", message: "" },
        "de",
      ),
      /Taste am X1/,
    );
    assert.equal(
      shotText({ pieces: [], loops: 0, area: 0 }),
      "No material found. Clear acrylic shows the honeycomb: tell the chat where it lies.",
    );
    const piece = {
      box: { x: 0, y: 0, width: 1, height: 1 },
      area: 1,
      grey: 1,
      holes: 0,
    };
    assert.equal(
      shotText({ pieces: [piece, piece], loops: 1, area: 12_345 }, "de"),
      "2 Materialstück(e) gefunden: 123,5 cm² zum Platzieren.",
    );
    assert.equal(
      alignedText({ found: 4, of: 5, alignment: [0, 0], bedZ: 0 }),
      "Found 4 of 5 crosses; the camera is aligned.",
    );
    assert.match(
      alignedText({ found: 0, of: 5, alignment: [0, 0], bedZ: 0 }),
      /No cross found/,
    );
  });

  it("reads the thickness, the preset, the boxes and the fields", () => {
    assert.equal(readThickness("2,5"), 2.5);
    assert.equal(readThickness(" 0 "), 0);
    for (const wrong of ["", "abc", "-1", "61"]) {
      assert.equal(
        readThickness(wrong),
        "The thickness is a number from 0 to 60 mm.",
      );
    }
    assert.equal(presetThickness("plywood-6"), "6");
    assert.equal(presetThickness(""), null);
    assert.deepEqual(bedToggled(BED, "kept", true), { ...BED, kept: true });
    assert.equal(bedToggled(BED, "shown", true), null);
    assert.equal(bedToggled(BED, "thickness", true), null);
    assert.equal(bedToggled(undefined, "shown", false), null);
    assert.deepEqual(
      sheetFields({
        address: "10.0.0.9",
        camera: "near",
        material: "",
        thickness: "4",
      }),
      { address: "10.0.0.9", camera: "near", material: "", thickness: "4" },
    );
    assert.deepEqual(sheetFields({ camera: "far" }), { camera: "far" });
    assert.deepEqual(sheetFields({ camera: "side" }), {});
  });
});

describe("the sheet of the C1", () => {
  const C1: LaserStatus = {
    paired: true,
    ip: "192.168.1.30",
    name: "Shop C1",
    serial: "C",
    busy: false,
  };

  it("switches between the X1 and the C1", () => {
    const html = laserSheetHtml(laserSheetState(UNPAIRED, null), undefined);
    assert.match(
      html,
      /<div class="device-switch" role="tablist" aria-label="Device">/,
    );
    assert.match(
      html,
      /data-laser="device:x1" aria-selected="true">X1 camera<\/button>/,
    );
    assert.match(
      html,
      /data-laser="device:c1" aria-selected="false">C1 scanner<\/button>/,
    );
    const busy = laserSheetHtml(
      laserSheetState({ ...UNPAIRED, busy: true }, null, "c1"),
      undefined,
      "de",
    );
    assert.match(
      busy,
      /data-laser="device:c1" aria-selected="true" disabled>C1-Scanner/,
    );
  });

  it("pairs a C1 that isn't paired yet", () => {
    const state = laserSheetState(UNPAIRED, "plywood-3", "c1");
    assert.equal(state.device, "c1");
    const html = laserSheetHtml(state, undefined);
    assert.match(html, /Pair your C1 to fetch its last scan/);
    assert.doesNotMatch(html, /Pair your X1/);
    assert.match(html, /title="[^"]*C1[^"]*">IP address/);
    assert.match(html, /data-laser="search" class="primary"/);
  });

  it("fetches the last scan of a paired C1, and shows the boxes of its photo", () => {
    const html = laserSheetHtml(
      { ...laserSheetState(C1, null, "c1"), message: "Fetching the scan …" },
      BED,
    );
    assert.match(html, /Paired with Shop C1 at 192\.168\.1\.30/);
    assert.match(html, /class="laser-forget"/);
    assert.match(html, /starts none, as a scan pulls the mat through/);
    assert.match(html, /name="shown" checked/);
    assert.match(html, /<p class="hint" role="status">Fetching the scan/);
    assert.match(
      html,
      /data-laser="close">Close<\/button><button type="button" data-laser="scan" class="primary">Fetch last scan<\/button>/,
    );
    assert.doesNotMatch(html, /name="camera"/);
    assert.doesNotMatch(html, /measure-bed/);
    const plain = laserSheetHtml(
      laserSheetState({ ...C1, name: null }, null, "c1"),
      undefined,
      "de",
    );
    assert.match(plain, /Gekoppelt mit C1 unter 192\.168\.1\.30/);
    assert.match(plain, /Letzten Scan holen/);
    assert.doesNotMatch(plain, /name="shown"/);
  });

  it("words the answers of the C1 and its scan", () => {
    assert.equal(
      laserProblemText(
        { ok: false, problem: "refused", message: "busy" },
        "en",
        "c1",
      ),
      "The C1 refused: busy",
    );
    assert.match(
      laserProblemText(
        { ok: false, problem: "pairing-timeout", message: "" },
        "de",
        "c1",
      ),
      /Taste am C1/,
    );
    assert.match(
      laserProblemText({ ok: false, problem: "no-scan", message: "" }, "en"),
      /The C1 has no scan yet/,
    );
    assert.equal(
      scannedText({ width: 304.8, height: 609.6, pieces: [], area: 0 }),
      "The scan of the mat lies under the drawing, 304.8 × 609.6 mm. No material found: tell the chat where it lies.",
    );
    assert.equal(
      scannedText(
        { width: 304.8, height: 304.8, pieces: [{}], area: 28_708 },
        "de",
      ),
      "Der Scan der Matte liegt unter der Zeichnung, 304,8 × 304,8 mm. 1 Materialstück(e) gefunden: 287,1 cm² zum Platzieren.",
    );
  });
});
