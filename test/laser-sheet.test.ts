import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { LaserStatus } from "../src/main/x1/laser.ts";
import { steppedNumber } from "../src/renderer/inspector.ts";
import {
  alignedText,
  bedToggled,
  boardEdit,
  boardScannedText,
  boardText,
  chosenText,
  type DeviceStatuses,
  deviceButtonText,
  deviceEdit,
  deviceOf,
  followedMaterial,
  forgottenHeights,
  foundDevices,
  heightMarks,
  helpToggled,
  laserProblemText,
  laserSheetHtml,
  laserSheetState,
  machineDevice,
  measuredChanges,
  measuredShotChanges,
  measuredShotText,
  mosaicChanges,
  mosaicRequest,
  mosaicText,
  openingDevice,
  presetThickness,
  readThickness,
  scannedText,
  scanProgressText,
  sheetFields,
  shotText,
  suggestionText,
  takenSuggestion,
  unpaired,
} from "../src/renderer/laser-sheet.ts";
import type { Bed, BedPhoto } from "../src/shared/document/bed.ts";
import {
  CRYSTAL_DEFAULTS,
  crystalArtboard,
} from "../src/shared/document/crystal.ts";
import { MATERIALS, type Material } from "../src/shared/document/materials.ts";
import { createDocument } from "../src/shared/document/model.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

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

const NONE: DeviceStatuses = { x1: UNPAIRED, c1: UNPAIRED, o1: UNPAIRED };
const C1: LaserStatus = {
  paired: true,
  ip: "192.168.1.30",
  name: "Shop C1",
  serial: "C",
  busy: false,
};
const X1_ONLY: DeviceStatuses = { x1: PAIRED, c1: UNPAIRED, o1: UNPAIRED };
const BOTH: DeviceStatuses = { x1: PAIRED, c1: C1, o1: UNPAIRED };

describe("the list of the xTool devices", () => {
  it("names in the title bar the device that the drawing is set up for", () => {
    assert.equal(deviceButtonText("x1"), "xTool X1");
    assert.equal(deviceButtonText("c1", "de"), "xTool C1");
    for (const board of ["o1", "o1-small", "o1-rotary"]) {
      assert.equal(deviceButtonText(board), "xTool O1");
    }
    // An artboard of no xTool device, or of a machine of the user's own.
    assert.equal(deviceButtonText(undefined), "xTool devices");
    assert.equal(deviceButtonText("shop-laser", "de"), "xTool-Geräte");
  });

  it("knows a crystal as a drawing for the X1, and leaves it as it is", () => {
    const crystal = {
      ...createDocument(),
      artboard: crystalArtboard(60, 40, { depth: 40, ...CRYSTAL_DEFAULTS }),
    };
    const { machine } = crystal.artboard;
    assert.equal(machineDevice(machine), "x1");
    assert.equal(deviceButtonText(machine), "xTool X1");
    assert.equal(openingDevice(machine, NONE, "c1"), "x1");
    assert.equal(deviceEdit(crystal, "x1"), null);
    assert.equal(
      deviceEdit(crystal, "c1")?.operations[0]?.type,
      "set-artboard",
    );
    // The list says that it is used, with the area of its bed, not of the crystal.
    const html = laserSheetHtml(
      { ...laserSheetState(X1_ONLY, null), adding: false },
      undefined,
      "de",
      machine,
    );
    assert.match(
      html,
      /data-laser="use:x1"[\s\S]*?615 × 320[\s\S]*?class="device-used"/,
    );
  });

  it("shows the thickness of a material as the language writes it", () => {
    const state = { ...laserSheetState(X1_ONLY, null), thickness: "0.5" };
    assert.match(
      laserSheetHtml(state, undefined, "de"),
      /name="thickness" value="0,5"/,
    );
    assert.match(
      laserSheetHtml(state, undefined, "en"),
      /name="thickness" value="0.5"/,
    );
  });

  it("opens on the device of the artboard, and pairs one where none is", () => {
    assert.deepEqual(laserSheetState(X1_ONLY, "plywood-6"), {
      device: "x1",
      statuses: X1_ONLY,
      busy: false,
      adding: false,
      found: [],
      address: "",
      camera: "far",
      material: "plywood-6",
      thickness: "6",
      message: "",
      failed: false,
      suggestion: null,
      mosaic: null,
      help: null,
    });
    const other = laserSheetState(NONE, null);
    assert.equal(other.adding, true);
    assert.equal(other.material, "");
    assert.equal(other.thickness, "3");
    assert.equal(openingDevice("c1", X1_ONLY, "x1"), "c1");
    assert.equal(openingDevice("shop-laser", X1_ONLY, "c1"), "c1");
    assert.equal(
      openingDevice(
        undefined,
        { x1: UNPAIRED, c1: C1, o1: UNPAIRED },
        undefined,
      ),
      "c1",
    );
    assert.equal(openingDevice(undefined, NONE, undefined), "x1");
  });

  it("takes an address as text, which the arrows of a number would spoil", () => {
    const html = laserSheetHtml(
      { ...laserSheetState(NONE, null), address: "192.168" },
      undefined,
      "en",
    );
    const address = /<input name="address"[^>]*>/.exec(html)?.[0] ?? "";
    assert.match(address, /value="192\.168"/);
    // The window gives arrows, and the arrow keys, to each field with an inputmode.
    assert.doesNotMatch(address, /inputmode/);
    assert.equal(steppedNumber("192.168", "ArrowUp", {}), "193.17");
  });

  it("says, for a drawing of several plates, which one the laser runs, paired or not", () => {
    const plate = { at: 1, of: 2, what: "3 parts · 1 min 0 s" };
    const step =
      /<div class="laser-step laser-plates"><p class="hint"><b>Plate 2 of 2<\/b>/;
    // The X1, paired; the C1, paired; a device not paired yet.
    for (const [statuses, device] of [
      [X1_ONLY, "x1"],
      [{ x1: UNPAIRED, c1: C1, o1: UNPAIRED }, "c1"],
      [{ x1: UNPAIRED, c1: UNPAIRED, o1: UNPAIRED }, "x1"],
    ] as const) {
      const state = {
        ...laserSheetState(statuses, null),
        adding: false,
        device,
      };
      assert.match(laserSheetHtml(state, undefined, "en", device, plate), step);
      assert.doesNotMatch(laserSheetHtml(state, undefined, "en", device), step);
    }
  });

  it("lists each device: paired or not, its working area, and the one in use", () => {
    const html = laserSheetHtml(
      laserSheetState(X1_ONLY, null),
      undefined,
      "en",
      "x1",
    );
    assert.match(html, /<ul class="device-list" aria-label="Devices">/);
    assert.match(
      html,
      /<li class="device-row chosen paired"><button type="button" class="device-use" data-laser="use:x1" aria-current="true">/,
    );
    assert.match(
      html,
      /Shop X1<\/span><span class="device-detail">615 × 320 mm · 192\.168\.1\.20/,
    );
    assert.match(
      html,
      /class="device-used" title="The drawing is set up for this device"/,
    );
    assert.match(
      html,
      /data-laser="forget:x1" title="Remove the pairing of the X1" aria-label="Remove the pairing of the X1">/,
    );
    assert.match(
      html,
      /<li class="device-row"><button type="button" class="device-use" data-laser="use:c1">/,
    );
    assert.match(
      html,
      /xTool C1<\/span><span class="device-detail">304\.8 × 304\.8 mm · Not paired/,
    );
    assert.doesNotMatch(html, /forget:c1/);
    assert.match(html, /class="device-add" data-laser="add">.*Pair a device/);
    // Where the artboard is of no device, none has the check; while a call runs, the
    // list waits.
    const busy = laserSheetHtml(
      { ...laserSheetState(BOTH, null, "c1"), busy: true },
      undefined,
      "de",
    );
    assert.doesNotMatch(busy, /device-used/);
    assert.match(busy, /data-laser="use:c1" aria-current="true" disabled>/);
    assert.match(
      busy,
      /data-laser="forget:c1" title="Kopplung des C1 entfernen"/,
    );
    assert.match(busy, /304,8 × 304,8 mm · 192\.168\.1\.30/);
    assert.match(busy, /aria-label="Geräte"/);
  });

  it("pairs a new device: both are searched for, each found with its kind", () => {
    const state = laserSheetState(NONE, null);
    const empty = laserSheetHtml(state, undefined);
    assert.doesNotMatch(empty, /class="device-add"/);
    assert.doesNotMatch(empty, /aria-current/);
    assert.match(empty, /<h3 class="device-heading">Pair a device<\/h3>/);
    assert.match(empty, /looks for an X1 or a C1/);
    assert.doesNotMatch(empty, /laser-found/);
    assert.match(
      empty,
      /title="Where the search finds nothing, the address that the device shows/,
    );
    assert.match(
      empty,
      /data-laser="back">Back<\/button><button type="button" data-laser="pair-address">Pair by IP<\/button><button type="button" data-laser="search" class="primary">/,
    );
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
          {
            ip: "10.0.0.10",
            name: "Cutter",
            serial: "C",
            firmware: "",
            code: "DQ003",
          },
        ],
        message: "Durchsuche das Netzwerk …",
        busy: true,
      },
      undefined,
      "de",
    );
    // The kind stands only where the name doesn't say it.
    assert.match(found, /<span>&lt;X1&gt; · 10\.0\.0\.9/);
    assert.match(found, /Cutter · C1 · 10\.0\.0\.10/);
    assert.match(found, /data-laser="pair:1" class="laser-pair" disabled/);
    assert.match(found, /<p class="hint" role="status">Durchsuche/);
    assert.match(found, />Zurück</);
    assert.equal(deviceOf({ code: "DQ003" }), "c1");
    assert.equal(deviceOf({ code: "DT002" }), "o1");
    assert.equal(deviceOf({ code: "JS001" }), "x1");
    assert.equal(deviceOf({ code: "" }), "x1");
  });

  it("puts the searches of both devices together", () => {
    const x1 = {
      ip: "10.0.0.9",
      name: "X1",
      serial: "S",
      firmware: "",
      code: "JS001",
    };
    const c1 = {
      ip: "10.0.0.10",
      name: "C1",
      serial: "C",
      firmware: "",
      code: "DQ003",
    };
    const failed = {
      ok: false as const,
      problem: "unreachable" as const,
      message: "no",
    };
    assert.deepEqual(
      foundDevices([
        { ok: true, value: [x1] },
        { ok: true, value: [c1] },
      ]),
      { ok: true, value: [x1, c1] },
    );
    assert.deepEqual(foundDevices([failed, { ok: true, value: [] }]), failed);
    assert.deepEqual(foundDevices([failed, { ok: true, value: [c1] }]), {
      ok: true,
      value: [c1],
    });
    assert.deepEqual(
      foundDevices([
        { ok: true, value: [] },
        { ok: true, value: [] },
      ]),
      { ok: true, value: [] },
    );
  });

  it("leaves out of a search the devices that are paired already", () => {
    const found = (ip: string, serial: string, code = "JS001") => ({
      ip,
      name: "Sample",
      serial,
      firmware: "",
      code,
    });
    const x1 = found("192.168.1.20", "S");
    const c1 = found("192.168.1.30", "C", "DQ003");
    // The X1 paired, known by its serial number even at another address.
    const moved = found("192.168.1.40", "S");
    assert.deepEqual(
      unpaired([x1, c1, moved], { x1: PAIRED, c1: UNPAIRED, o1: UNPAIRED }),
      [c1],
    );
    // Another device at the paired one's old address still shows.
    const other = found("192.168.1.20", "T");
    assert.deepEqual(
      unpaired([other], { x1: PAIRED, c1: UNPAIRED, o1: UNPAIRED }),
      [other],
    );
    // A paired device that keeps no serial number is known by its address.
    const c1Paired = { ...PAIRED, ip: "192.168.1.30", serial: null };
    assert.deepEqual(
      unpaired([x1, c1], { x1: PAIRED, c1: c1Paired, o1: UNPAIRED }),
      [],
    );
    // Nothing paired: all of them.
    assert.deepEqual(
      unpaired([x1, c1], { x1: UNPAIRED, c1: UNPAIRED, o1: UNPAIRED }),
      [x1, c1],
    );
  });

  it("sets the drawing up for the device chosen, its artboard and its picture", () => {
    const paper = createDocument({ width: 100, height: 60 });
    assert.deepEqual(deviceEdit(paper, "c1"), {
      label: "Use the xTool C1",
      operations: [
        {
          type: "set-artboard",
          artboard: { width: 304.8, height: 304.8, machine: "c1" },
        },
      ],
    });
    const c1 = {
      ...paper,
      artboard: { width: 304.8, height: 304.8, machine: "c1" },
    };
    assert.equal(deviceEdit(c1, "c1"), null);
    // The photo of the X1's bed lies elsewhere than the mat of the C1: it goes.
    assert.deepEqual(deviceEdit({ ...c1, bed: BED }, "c1"), {
      label: "Use the xTool C1",
      operations: [{ type: "set-bed", bed: null }],
    });
    const scan = {
      ...BED,
      photo: { ...(BED.photo as BedPhoto), camera: "scan" as const },
    };
    assert.deepEqual(deviceEdit({ ...c1, bed: scan }, "x1"), {
      label: "Use the xTool X1",
      operations: [
        {
          type: "set-artboard",
          artboard: { width: 615, height: 320, machine: "x1" },
        },
        { type: "set-bed", bed: null },
      ],
    });
    assert.equal(deviceEdit({ ...c1, bed: scan }, "c1"), null);
    assert.equal(
      deviceEdit(
        {
          ...paper,
          artboard: { width: 615, height: 320, machine: "x1" },
          bed: BED,
        },
        "x1",
      ),
      null,
    );
  });
});

describe("the O1 in the list of the xTool devices", () => {
  const O1: LaserStatus = {
    paired: true,
    ip: "192.168.1.40",
    name: "xTool O1",
    serial: "O",
    busy: false,
  };
  const paper = createDocument({ width: 100, height: 60 });
  const on = (machine: string, width: number, height: number) => ({
    ...paper,
    artboard: { width, height, machine },
  });
  const boardBed: Bed = {
    ...BED,
    photo: { ...(BED.photo as BedPhoto), camera: "board" },
  };

  it("is the device of each of its boards, and opens on it", () => {
    for (const board of ["o1", "o1-small", "o1-rotary"]) {
      assert.equal(machineDevice(board), "o1");
      assert.equal(openingDevice(board, NONE, "x1"), "o1");
    }
    assert.equal(machineDevice("c1"), "c1");
    assert.equal(machineDevice("shop-laser"), undefined);
  });

  it("sets the drawing up for the O1, keeping the board or the cup that it shows", () => {
    assert.deepEqual(deviceEdit(paper, "o1"), {
      label: "Use the xTool O1",
      operations: [
        {
          type: "set-artboard",
          artboard: { width: 330, height: 420, machine: "o1" },
        },
      ],
    });
    assert.equal(deviceEdit(on("o1-small", 330, 122), "o1"), null);
    const cup = {
      ...paper,
      artboard: {
        width: 272.97,
        height: 135.66,
        machine: "o1-rotary",
        cup: { top: 86.89, bottom: 67.1, handle: 0 },
      },
    };
    assert.equal(deviceEdit(cup, "o1"), null);
    // The photo of the X1's bed lies elsewhere than the O1's board, and the other way.
    assert.deepEqual(deviceEdit({ ...cup, bed: BED }, "o1")?.operations, [
      { type: "set-bed", bed: null },
    ]);
    assert.equal(
      deviceEdit({ ...on("o1", 330, 420), bed: boardBed }, "o1"),
      null,
    );
    assert.deepEqual(
      deviceEdit({ ...on("x1", 615, 320), bed: boardBed }, "x1")?.operations,
      [{ type: "set-bed", bed: null }],
    );
    // The board that the O1 says lies in it.
    assert.deepEqual(boardEdit(paper, "o1-small"), {
      label: "Use the board in the xTool O1",
      operations: [
        {
          type: "set-artboard",
          artboard: { width: 330, height: 122, machine: "o1-small" },
        },
      ],
    });
    assert.equal(boardEdit(on("o1-small", 330, 122), "o1-small"), null);
    assert.notEqual(boardEdit(on("o1-small", 122, 330), "o1-small"), null);
    assert.notEqual(boardEdit(on("o1", 330, 122), "o1-small"), null);
  });

  it("fetches xTool Studio's scan unpaired, and reads the board in it once paired", () => {
    const statuses = { x1: UNPAIRED, c1: UNPAIRED, o1: UNPAIRED };
    const unpairedHtml = laserSheetHtml(
      { ...laserSheetState(statuses, null, "o1"), adding: false },
      undefined,
      "de",
      "o1-small",
    );
    assert.match(unpairedHtml, /Kopple deinen O1 über seine Taste/);
    // The scan starts first, untried on a real O1; the last scan comes from Studio or Promptline.
    assert.match(
      unpairedHtml,
      /data-laser="board-start-scan" class="laser-action-button" title="Die Platte im O1 jetzt scannen">[\s\S]*?Scan starten<\/span><span class="experimental" title="Noch nicht an einem echten O1 oder C1 getestet/,
    );
    assert.match(
      unpairedHtml,
      /data-laser="board-scan" class="laser-action-button" title="Den letzten Scan der Platte holen, aus xTool Studio oder von Promptline">[\s\S]*?Letzten Scan holen</,
    );
    assert.doesNotMatch(unpairedHtml, /data-laser="board"/);
    assert.match(unpairedHtml, /data-laser="add">Koppeln</);
    // The row of the O1: its board in use, its size.
    assert.match(
      unpairedHtml,
      /data-laser="use:o1" aria-current="true">[\s\S]*?330 × 122 mm[\s\S]*?device-used/,
    );
    const paired = laserSheetHtml(
      {
        ...laserSheetState({ ...statuses, o1: O1 }, null, "o1"),
        help: "board",
      },
      boardBed,
      "en",
      "x1",
    );
    assert.doesNotMatch(paired, /Pair your O1/);
    assert.match(
      paired,
      /data-laser="board" [^>]*>[\s\S]*?Take the board in the O1</,
    );
    assert.match(paired, /Promptline only reads it, and nothing moves/);
    assert.match(paired, /name="shown"/);
    assert.match(
      paired,
      /data-laser="use:o1" aria-current="true">[\s\S]*?330 × 420 mm · 192\.168\.1\.40/,
    );
  });

  it("says what the scan and the board were, and why there is no scan", () => {
    const scanned = { width: 330, height: 122, pieces: [{}], area: 3550 };
    assert.equal(
      boardScannedText({ ...scanned, board: "o1-small" }, "de"),
      "Der Scan der kleinen Platte liegt unter der Zeichnung, 330 × 122 mm. 1 Materialstück gefunden: 35,5 cm² zum Bedrucken.",
    );
    assert.equal(
      boardScannedText(
        { ...scanned, height: 420, pieces: [], board: "o1" },
        "en",
      ),
      "The scan of the large board lies under the drawing, 330 × 420 mm. No material found: tell the chat where it lies.",
    );
    assert.equal(
      boardText("o1-small"),
      "The small board lies in the O1: the artboard is that board.",
    );
    assert.equal(
      boardText("o1", "de"),
      "Im O1 liegt die große Platte: Die Arbeitsfläche ist jetzt diese Platte.",
    );
    assert.match(boardText(null, "de"), /etwa die für Textilien/);
    const none = {
      ok: false as const,
      problem: "no-scan" as const,
      message: "",
    };
    assert.match(
      laserProblemText(none, "en", "o1"),
      /^There is no scan of the O1's board yet: start one with Start scan/,
    );
    assert.match(laserProblemText(none, "en", "c1"), /^The C1 has no scan yet/);
  });
});

describe("the sheet of the X1", () => {
  it("asks to pair an X1 chosen that isn't paired yet", () => {
    const html = laserSheetHtml(
      laserSheetState({ x1: UNPAIRED, c1: C1, o1: UNPAIRED }, null),
      undefined,
    );
    assert.match(html, /Pair your X1 to photograph its bed/);
    assert.match(
      html,
      /data-laser="close">Close<\/button><button type="button" data-laser="add" class="primary">Pair<\/button>/,
    );
  });

  it("photographs the bed of a paired X1, and shows the boxes of its photo", () => {
    const state = {
      ...laserSheetState(X1_ONLY, "plywood-3"),
      message: "The X1 doesn't answer.",
      failed: true,
    };
    const html = laserSheetHtml(state, BED);
    assert.match(html, /<option value="far" selected>Overview \(lid\)/);
    assert.match(html, /<option value="plywood-3" selected>/);
    // Other is the placeholder while no material is chosen, not a choice beside them.
    assert.doesNotMatch(html, /<option value="">Other/);
    assert.match(html, /name="shown" checked/);
    assert.match(html, /name="kept">/);
    // The boxes show the photo as the toggle of the status bar does, beside the button
    // that removes it; what was found has its box where there is any.
    assert.match(
      laserSheetHtml(state, BED, "en", undefined, undefined, undefined, null, {
        photo: false,
        found: true,
      }),
      /name="shown">/,
    );
    assert.doesNotMatch(html, /name="found"/);
    assert.match(
      html,
      /class="bed-remove" data-laser="remove-photo"><svg[^>]*>[\s\S]*?<\/svg><span>Remove the photo or scan<\/span>/,
    );
    assert.match(
      html,
      /<p class="refusal" role="status">The X1 doesn&#39;t answer/,
    );
    const plain = laserSheetHtml(
      {
        ...laserSheetState(
          {
            x1: { ...PAIRED, name: null, ip: null },
            c1: UNPAIRED,
            o1: UNPAIRED,
          },
          null,
        ),
        camera: "near",
      },
      { shown: true, kept: false },
      "de",
    );
    assert.match(
      plain,
      /xTool X1<\/span><span class="device-detail">615 × 320 mm · </,
    );
    assert.match(plain, /<option value="" selected>Anderes/);
    assert.match(plain, /<option value="near" selected>/);
    assert.doesNotMatch(plain, /name="shown"|remove-photo/);
    // What the X1 does, as a calm list of buttons in the order a user goes: the photo,
    // the photo with its height, the design onto the material, the height, the detail
    // photo, the cut around the print on the photo under the drawing, the alignment.
    // Each has its tooltip and its "?", no paragraph of text.
    assert.deepEqual(
      [
        ...html.matchAll(
          /class="laser-action-button" title="[^"]*"(?: aria-pressed="false")?>.*?<span class="laser-action-label">([^<]*)</g,
        ),
      ].map((match) => match[1]),
      [
        "Take photo",
        "Live video",
        "Photo with Height",
        "Place on Material",
        "Measure Height",
        "Detail Photo (Close Camera)",
        "Cut around print",
        "Align the camera",
      ],
    );
    assert.match(
      html,
      /<ul class="laser-actions" aria-label="What the device does"><li class="laser-row laser-action main"><button type="button" data-laser="capture" class="laser-action-button" title="Photograph the bed and find the material on it"><span class="laser-action-icon"><svg [^>]*>[\s\S]*?<\/svg><\/span><span class="laser-action-label">Take photo<\/span><\/button><button type="button" data-laser="help:capture" class="laser-action-help" aria-expanded="false" aria-label="What “Take photo” does" title="What “Take photo” does"><svg/,
    );
    assert.doesNotMatch(html, /<p class="hint">/);
    assert.doesNotMatch(html, /laser-step|flask/);
    // What moves the head and never ran on a real X1 has a small, quiet tag.
    assert.equal(
      html.match(
        /<span class="experimental" title="Not yet tested on a real X1: [^"]*">Experimental<\/span>/g,
      )?.length,
      4,
    );
    assert.match(
      html,
      /data-laser="capture-measured" class="laser-action-button" title="A photo, then the height of the largest piece by the red dot">[\s\S]*?<span class="laser-action-label">Photo with Height<\/span><span class="experimental"/,
    );
    // Two buttons of the red dot: one measures where the user then clicks, the other
    // at several points that the user clicks first.
    assert.match(
      html,
      /<span class="laser-action-label">Measure Height<\/span><span class="experimental"[^>]*>Experimental<\/span><\/button><button type="button" data-laser="measure-points" class="laser-action-more">Several Points<\/button><button type="button" data-laser="help:measure"/,
    );
    assert.doesNotMatch(html, /measure-bed|measure-material/);
    // The test cross beside the alignment, which it prepares.
    assert.match(
      html,
      /<span class="laser-action-label">Align the camera<\/span><\/button><button type="button" data-laser="cross" class="laser-action-more">Add test cross<\/button>/,
    );
    // Without a height measured, there is no line of it.
    assert.doesNotMatch(html, /laser-height|forget-height/);
    assert.doesNotMatch(plain, /laser-height/);
    // At the bottom, only the button that closes.
    assert.match(
      html,
      /<div class="sheet-buttons"><button type="button" data-laser="close">Close<\/button><\/div>$/,
    );
    assert.match(
      plain,
      /<span class="laser-action-label">Foto mit Höhe<\/span><span class="experimental" [^>]*>Experimentell<\/span>/,
    );
    assert.doesNotMatch(html, /Not yet tested on an X1/);
    assert.match(plain, />Höhe messen<\/span>.*?<button [^>]*>Mehrere Punkte</);
    // While a call runs, every action waits, but its explanation still opens.
    const busy = laserSheetHtml({ ...state, busy: true }, BED);
    assert.match(
      busy,
      /data-laser="capture" class="laser-action-button" title="[^"]*" disabled>/,
    );
    assert.match(
      busy,
      /data-laser="cross" class="laser-action-more" disabled>/,
    );
    assert.match(
      busy,
      /data-laser="help:capture" class="laser-action-help" aria-expanded="false" [^>]*><svg/,
    );
  });

  it("opens the live picture under its button, one camera at a time", () => {
    const state = laserSheetState(X1_ONLY, null);
    const closed = laserSheetHtml(state, BED);
    assert.match(
      closed,
      /data-laser="live" class="laser-action-button" title="Watch a camera of the X1 live" aria-pressed="false">/,
    );
    assert.doesNotMatch(closed, /laser-live-row/);
    const open = laserSheetHtml(
      {
        ...state,
        live: {
          status: { state: "starting", camera: "near" },
          stats: {
            fps: 0,
            frames: 0,
            dropped: 0,
            camera: null,
            width: 0,
            height: 0,
          },
          camera: "near",
          stills: { far: null, near: null },
          unsupported: false,
        },
      },
      BED,
      "de",
    );
    assert.match(
      open,
      /data-laser="live" class="laser-action-button" title="Eine Kamera des X1 live ansehen" aria-pressed="true">[\s\S]*?<span class="laser-action-label">Livebild<\/span><\/button><button type="button" data-laser="help:live"[^>]*><svg[\s\S]*?<\/svg><\/button><\/li><li class="laser-row laser-live-row"><div class="laser-live"><div class="live-cameras" role="group" aria-label="Kamera">/,
    );
    assert.match(
      open,
      /<p class="live-note" role="status">Livebild startet …<\/p>/,
    );
    assert.match(open, /Übersicht · Standbild · tippen für Livebild/);
  });

  it('opens the explanation of an action under it by its "?", and closes it again', () => {
    const state = laserSheetState(X1_ONLY, null);
    const open = helpToggled(state, "measure");
    assert.equal(open.help, "measure");
    assert.equal(helpToggled(open, "measure").help, null);
    assert.equal(helpToggled(open, "align").help, "align");
    const html = laserSheetHtml(open, BED, "de");
    assert.match(
      html,
      /data-laser="help:measure" class="laser-action-help" aria-expanded="true" aria-label="Was „Höhe messen“ macht"[^>]*><svg[\s\S]*?<\/svg><\/button><\/li><li class="laser-row laser-action-hint"><p class="laser-help-text">Miss die Höhe wie in xTool Studio: [^<]*<\/p><\/li><li class="laser-row laser-action"><button type="button" data-laser="capture-mosaic"/,
    );
    assert.equal(html.match(/laser-help-text/g)?.length, 1);
    // The photo has its explanation too.
    assert.match(
      laserSheetHtml(helpToggled(state, "capture"), BED),
      /<p class="laser-help-text">Takes a photo of the bed with the camera chosen, [^<]*nesting then fills\.<\/p>/,
    );
  });

  it("shows the material of the drawing in the same picker as the layers panel, and follows it", () => {
    // The thickness is the material's where it is named; the picker groups the
    // materials, edits them on its last line, and says each thickness once.
    const state = laserSheetState(X1_ONLY, "slate");
    assert.equal(state.thickness, "5");
    const html = laserSheetHtml(state, BED, "de");
    assert.match(
      html,
      /<span>Material<\/span><select name="material" data-picker data-chosen="slate" data-none="Anderes"><optgroup label="Von Promptline"><option value="plywood-3">Birkensperrholz 3 mm<\/option>/,
    );
    assert.match(
      html,
      /<option value="slate" selected>Schiefer · 5 mm<\/option>/,
    );
    assert.doesNotMatch(html, /3 mm · 3 mm|value="">Anderes/);
    assert.match(
      html,
      /<hr><option value="::edit">Materialien bearbeiten …<\/option><\/select>/,
    );
    // A material of the drawing that the library lacks shows by its name, as in the
    // layers panel.
    assert.match(
      laserSheetHtml(
        { ...state, material: "own-cork" },
        BED,
        "de",
        undefined,
        undefined,
        undefined,
        { id: "own-cork", name: "Kork", material: null },
      ),
      /<select name="material" data-picker data-chosen="own-cork" data-missing="Kork" data-none="Anderes"><option value="own-cork" selected disabled>Kork \(nicht in der Materialbibliothek\)<\/option>/,
    );
    assert.match(
      laserSheetHtml({ ...state, material: "own-cork" }, BED),
      /<option value="own-cork" selected disabled>own-cork \(not in the library\)/,
    );
    // Without a material, the placeholder says Other.
    assert.match(
      laserSheetHtml(
        laserSheetState(X1_ONLY, null),
        BED,
        "en",
        undefined,
        undefined,
        undefined,
        null,
      ),
      /data-none="Other"><option value="" selected>Other<\/option>/,
    );
    // The drawing names another material, as after a choice in the layers panel or an
    // undo: the sheet takes it and its thickness. The same one leaves a thickness typed.
    const typed = { ...state, thickness: "5,2" };
    assert.equal(followedMaterial(typed, "slate"), typed);
    const plywood = followedMaterial(typed, "plywood-6");
    assert.deepEqual([plywood.material, plywood.thickness], ["plywood-6", "6"]);
    const none = followedMaterial(typed, null);
    assert.deepEqual([none.material, none.thickness], ["", "5,2"]);
    const missing = followedMaterial(typed, "own-cork");
    assert.deepEqual(
      [missing.material, missing.thickness],
      ["own-cork", "5,2"],
    );
    // What choosing a material did, in a line.
    const slate = MATERIALS.find((each) => each.id === "slate") as Material;
    assert.equal(
      chosenText(slate, 2, "de"),
      "Die Ebenen haben jetzt die Werte für Schiefer.",
    );
    assert.equal(
      chosenText(slate, 0),
      "Slate is chosen; no layer has a process that it has values for.",
    );
  });

  it("shows the height that the red dot measured, with a button that forgets it", () => {
    const measured: Bed = {
      ...BED,
      heights: [
        { x: 100, y: 50, height: 49.3 },
        { x: 200, y: 60, height: 49.36 },
      ],
    };
    // The photos lie at the mean, to 0.1 mm, under the buttons of the red dot.
    const html = laserSheetHtml(laserSheetState(X1_ONLY, null), measured, "de");
    assert.match(
      html,
      /<\/ul><div class="laser-height" role="note"><span>Fotos liegen auf der gemessenen Höhe von 49,3 mm\.<\/span><button type="button" data-laser="forget-height" class="laser-step-button">Verwerfen<\/button><\/div>/,
    );
    // While a call runs, its button waits.
    assert.match(
      laserSheetHtml(
        { ...laserSheetState(X1_ONLY, null), busy: true },
        measured,
      ),
      /<span>Photos lie at the measured height of 49\.3 mm\.<\/span><button type="button" data-laser="forget-height" class="laser-step-button" disabled>Forget</,
    );
    // Forgotten, the bed is as it was before the red dot measured.
    assert.deepEqual(forgottenHeights(measured), BED);
    assert.deepEqual(forgottenHeights(BED), BED);
    assert.doesNotMatch(
      laserSheetHtml(
        laserSheetState(X1_ONLY, null),
        forgottenHeights(measured),
      ),
      /laser-height/,
    );
  });

  it("marks on the canvas the points chosen to measure, and where the red dot measured when asked", () => {
    const one: Bed = { ...BED, heights: [{ x: 100, y: 50, height: 49.34 }] };
    // The heights stay off the canvas unless the step of the measurement asks for them.
    assert.deepEqual(heightMarks(one, null, "de"), []);
    // One height without a number, in the language.
    assert.deepEqual(heightMarks(one, null, "de", true), [
      { at: [100, 50], text: "49,3 mm", pending: false },
    ]);
    // Several, numbered; the points chosen for the next measurement after them.
    const several: Bed = {
      ...BED,
      heights: [
        { x: 100, y: 50, height: 49.3 },
        { x: 200, y: 60, height: 50 },
      ],
    };
    const chosen: [number, number][] = [
      [10, 20],
      [30, 40],
    ];
    assert.deepEqual(heightMarks(several, chosen, "en", true), [
      { at: [100, 50], text: "1 · 49.3 mm", pending: false },
      { at: [200, 60], text: "2 · 50 mm", pending: false },
      { at: [10, 20], text: "1", pending: true },
      { at: [30, 40], text: "2", pending: true },
    ]);
    // The points chosen show always.
    assert.deepEqual(heightMarks(several, chosen), [
      { at: [10, 20], text: "1", pending: true },
      { at: [30, 40], text: "2", pending: true },
    ]);
    // A photo that the toggle of the status bar hides, or none, marks only the points
    // chosen, whatever an older drawing said.
    assert.deepEqual(heightMarks(several, [[5, 6]], "en", true, false), [
      { at: [5, 6], text: "1", pending: true },
    ]);
    assert.equal(
      heightMarks({ ...several, shown: false }, null, "en", true).length,
      2,
    );
    assert.deepEqual(heightMarks(undefined, [[5, 6]], "en", true), [
      { at: [5, 6], text: "1", pending: true },
    ]);
    assert.deepEqual(heightMarks(BED, null, "en", true), []);
    assert.deepEqual(heightMarks(undefined, []), []);
  });

  it("takes a detail photo with the close camera, says how far it is and cancels it", () => {
    const html = laserSheetHtml(laserSheetState(X1_ONLY, null), BED, "de");
    assert.match(
      html,
      /<button type="button" data-laser="capture-mosaic" class="laser-action-button" title="Ein scharfes Foto der Auswahl mit der Nahkamera">[\s\S]*?<span class="laser-action-label">Detailfoto \(Nahkamera\)<\/span><span class="experimental" [^>]*>Experimentell<\/span><\/button>/,
    );
    assert.match(
      laserSheetHtml(
        { ...laserSheetState(X1_ONLY, null), help: "capture-mosaic" },
        BED,
        "de",
      ),
      /<p class="laser-help-text">Detailfoto: Die Nahkamera fotografiert die Auswahl, [^<]*Übersichtskamera\.<\/p>/,
    );
    // While it runs: its bar, how far it is, and its button that cancels, which works
    // while the others wait.
    const running = laserSheetHtml(
      {
        ...laserSheetState(X1_ONLY, null),
        busy: true,
        mosaic: { done: 3, of: 15 },
        message: "Detailfoto: 3 von 15 Fotos …",
      },
      BED,
      "de",
    );
    assert.match(
      running,
      /<div class="laser-progress" role="status"><progress max="15" value="3"><\/progress><span>Detailfoto: 3 von 15 Fotos …<\/span><button type="button" data-laser="cancel-mosaic" class="laser-step-button">Detailfoto abbrechen<\/button><\/div>/,
    );
    assert.match(
      running,
      /data-laser="capture-mosaic" class="laser-action-button" title="[^"]*" disabled/,
    );
    // Once it ended, the line says what it did.
    assert.doesNotMatch(
      laserSheetHtml(
        { ...laserSheetState(X1_ONLY, null), mosaic: { done: 3, of: 15 } },
        BED,
      ),
      /laser-progress/,
    );
    const taken = {
      result: "taken" as const,
      stops: 4,
      pieces: [
        {
          box: { x: 0, y: 0, width: 10, height: 10 },
          area: 4000,
          grey: 150,
          holes: 0,
        },
      ],
      loops: 1,
      area: 4000,
      material: null,
    };
    assert.equal(
      mosaicText(taken, "de"),
      "1 Materialstück gefunden: 40 cm² zum Platzieren. Aus 4 Fotos der Nahkamera zusammengesetzt.",
    );
    assert.equal(
      mosaicText({ result: "declined" }),
      "The head stayed: no detail photo.",
    );
    assert.equal(
      mosaicText({ result: "cancelled", done: 2, of: 6 }),
      "Cancelled after 2 of 6 photos; the head went home, and the bed photo stays as it was.",
    );
    assert.deepEqual(mosaicChanges(taken), { mosaic: null, suggestion: null });
    const guess = {
      kind: "poplar" as const,
      material: "poplar-3",
      certainty: 0.7,
      surface: { hue: 40, chroma: 0.2, lightness: 0.7, texture: 4 },
    };
    assert.deepEqual(mosaicChanges({ ...taken, material: guess }), {
      mosaic: null,
      suggestion: guess,
    });
    // A shot of before the suggestions has none.
    const { material: _none, ...older } = taken;
    assert.deepEqual(mosaicChanges(older), {
      mosaic: null,
      suggestion: null,
    });
    assert.deepEqual(mosaicChanges({ result: "declined" }), { mosaic: null });
  });

  it("photographs in detail the selection, else the largest piece, else the whole bed", () => {
    const zone = [
      [
        [100, 50],
        [300, 50],
        [300, 150],
        [100, 150],
      ],
    ] as const;
    const selected = { x: 10, y: 20, width: 30, height: 40 };
    assert.equal(mosaicRequest(selected, zone), selected);
    assert.deepEqual(mosaicRequest(null, zone), {
      x: 100,
      y: 50,
      width: 200,
      height: 100,
    });
    assert.equal(mosaicRequest(null, undefined), null);
    // A selection beyond the bed, on each side, is refused with why.
    for (const beyond of [
      { x: 615, y: 0, width: 10, height: 10 },
      { x: 0, y: 320, width: 10, height: 10 },
      { x: -20, y: 0, width: 20, height: 10 },
      { x: 0, y: -20, width: 10, height: 20 },
    ]) {
      assert.equal(
        mosaicRequest(beyond, undefined, "de"),
        "Die Auswahl liegt außerhalb des Betts des X1: Wähle etwas darauf aus, oder nichts für das ganze Bett.",
      );
    }
  });

  it("suggests the material that the photo looks like, and takes it as one step", () => {
    const guess = {
      kind: "poplar" as const,
      material: "poplar-3",
      certainty: 0.72,
      surface: { hue: 42, chroma: 0.2, lightness: 0.72, texture: 4 },
    };
    const state = {
      ...laserSheetState(X1_ONLY, "plywood-3"),
      suggestion: guess,
    };
    const html = laserSheetHtml(state, BED, "de");
    assert.match(
      html,
      /<div class="laser-suggestion" role="note" title="Eine Vermutung aus Farbe und Maserung des größten Stücks, zu 72 % sicher\. Prüfe sie vor dem Schneiden\."><span>Sieht aus wie Pappelsperrholz<\/span><button type="button" data-laser="take" class="laser-step-button">Übernehmen<\/button><\/div>/,
    );
    // Less sure, it says perhaps; while a call runs, its button waits.
    assert.equal(
      suggestionText({ ...guess, kind: "acrylic-white", certainty: 0.4 }),
      "Perhaps white acrylic",
    );
    assert.match(
      laserSheetHtml({ ...state, busy: true }, BED),
      /Looks like poplar plywood<\/span><button type="button" data-laser="take" class="laser-step-button" disabled>Use</,
    );
    // Once the preset is chosen, or without a suggestion, there is nothing to take.
    assert.doesNotMatch(
      laserSheetHtml({ ...state, material: "poplar-3" }, BED),
      /laser-suggestion/,
    );
    assert.doesNotMatch(
      laserSheetHtml(laserSheetState(X1_ONLY, null), BED),
      /laser-suggestion/,
    );
    // Taken, the sheet chooses the preset and the layers get its values in one step;
    // the thickness stays, as the photo was made straight for it.
    const document = welcomeDocument();
    const taken = takenSuggestion(state, document, "de");
    assert.deepEqual(taken.changes, {
      material: "poplar-3",
      suggestion: null,
      message: "Die Ebenen haben jetzt die Werte für Pappelsperrholz 3 mm.",
      failed: false,
    });
    assert.equal(taken.edit?.label, "Set the material Poplar plywood 3 mm");
    assert.ok((taken.edit?.operations.length ?? 0) > 0);
    // Without a layer that the material has values for, the drawing takes the
    // material alone, so that both pickers show it.
    const scored = takenSuggestion(
      { ...state, suggestion: { ...guess, material: "slate", kind: "slate" } },
      {
        ...document,
        layers: document.layers.map((layer) => ({
          ...layer,
          process: "cut" as const,
        })),
      },
    );
    assert.deepEqual(scored.edit?.operations, [
      { type: "set-material", material: { id: "slate", name: "Slate" } },
    ]);
    assert.equal(
      scored.changes.message,
      "Slate is chosen; no layer has a process that it has values for.",
    );
    // A suggestion of no preset there is takes nothing.
    assert.deepEqual(
      takenSuggestion(
        { ...state, suggestion: { ...guess, material: "gold" } },
        document,
      ),
      { changes: { suggestion: null }, edit: null },
    );
    assert.deepEqual(
      takenSuggestion(laserSheetState(X1_ONLY, null), document),
      { changes: { suggestion: null }, edit: null },
    );
  });

  it("says the height that the red dot measured, and leaves the thickness in the field", () => {
    assert.deepEqual(measuredChanges(null), {
      message: "Nothing was measured.",
      failed: false,
    });
    // One point: its height as xTool Studio shows it, to 0.1 mm in the language, and
    // the photo made straight at it now.
    assert.deepEqual(
      measuredChanges(
        {
          heights: [{ x: 100, y: 50, height: 49.34 }],
          height: 49.34,
          straightened: true,
        },
        "de",
      ),
      {
        message:
          "Höhe 49,3 mm gemessen, wie xTool Studio sie zeigt. Das Foto liegt jetzt auf dieser Höhe.",
        failed: false,
      },
    );
    // Several points: how many, the lowest, the highest and their mean; the photo
    // that the X1 no longer has lies at it next time.
    assert.deepEqual(
      measuredChanges({
        heights: [
          { x: 100, y: 50, height: 49.6 },
          { x: 200, y: 50, height: 49.1 },
          { x: 300, y: 50, height: 49.3 },
        ],
        height: 49.33,
        straightened: false,
      }),
      {
        message:
          "Measured 3 points from 49.1 to 49.6 mm, 49.3 mm on average. The next photo lies at this height.",
        failed: false,
      },
    );
  });

  it("takes a photo with its height: the camera and the suggestion, the thickness as it is", () => {
    const shot = {
      pieces: [
        {
          box: { x: 0, y: 0, width: 100, height: 80 },
          area: 8000,
          grey: 200,
          holes: 0,
        },
      ],
      loops: 1,
      area: 8000,
      material: null,
      height: 49.34,
    };
    const measured = {
      ...shot,
      measured: {
        result: "measured" as const,
        at: [50, 40] as [number, number],
        height: 49.34,
      },
    };
    assert.equal(
      measuredShotText(measured, "de"),
      "1 Materialstück gefunden: 80 cm² zum Platzieren. Höhe 49,3 mm gemessen, wie xTool Studio sie zeigt. Das Foto liegt jetzt auf dieser Höhe.",
    );
    // The thickness in the field stays: the height is the document's.
    assert.deepEqual(measuredShotChanges(measured), {
      camera: "far",
      suggestion: null,
      failed: false,
    });
    // Nothing measured, and a failure shows as one.
    const declined = {
      ...shot,
      height: null,
      measured: {
        result: "declined" as const,
        at: [50, 40] as [number, number],
      },
    };
    assert.match(measuredShotText(declined), / Nothing was measured\.$/);
    assert.deepEqual(measuredShotChanges(declined), {
      camera: "far",
      suggestion: null,
      failed: false,
    });
    assert.equal(
      measuredShotText({
        ...shot,
        pieces: [],
        measured: { result: "no-piece" },
      }),
      "No material found. Clear acrylic shows the honeycomb: tell the chat where it lies. Nothing was measured: no material lies where the red dot reaches.",
    );
    const failed = {
      ...shot,
      material: {
        kind: "poplar" as const,
        material: "poplar-4",
        certainty: 0.7,
        surface: { hue: 42, chroma: 0.2, lightness: 0.72, texture: 4 },
      },
      measured: {
        result: "failed" as const,
        at: [50, 40] as [number, number],
        problem: "unreachable" as const,
        message: "gone",
      },
    };
    assert.match(
      measuredShotText(failed),
      /Nothing was measured: The X1 doesn't answer\. Is it on and in the same network\?$/,
    );
    assert.deepEqual(measuredShotChanges(failed), {
      camera: "far",
      suggestion: failed.material,
      failed: true,
    });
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
    // An error of Promptline's own is no refusal of the X1.
    assert.equal(
      laserProblemText({ ok: false, problem: "failed", message: "odd" }, "de"),
      "Promptline konnte das nicht abschließen: odd",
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
      "2 Materialstücke gefunden: 123,5 cm² zum Platzieren.",
    );
    assert.equal(
      alignedText({ found: 4, of: 5, off: 0.3, alignment: [0, 0], bedZ: 0 }),
      "Found 4 of 5 crosses; the camera is aligned, each cross within 0.3 mm.",
    );
    assert.match(
      alignedText(
        { found: 4, of: 5, off: 0.3, alignment: [0, 0], bedZ: 0 },
        "de",
      ),
      /ausgerichtet, jedes Kreuz auf 0,3 mm genau/,
    );
    // One cross has no other that says how exact it is.
    assert.equal(
      alignedText({ found: 1, of: 5, off: 0, alignment: [0, 0], bedZ: 0 }),
      "Found 1 of 5 crosses; the camera is aligned.",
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
    // Showing the photo is the toggle of the status bar, no step of the drawing.
    assert.equal(bedToggled(BED, "shown", false), null);
    assert.equal(bedToggled(BED, "kept", false), null);
    assert.equal(bedToggled(BED, "thickness", true), null);
    assert.equal(bedToggled(undefined, "shown", false), null);
    assert.deepEqual(
      sheetFields({
        address: "10.0.0.9",
        camera: "near",
        material: "",
        thickness: "4",
      }),
      { address: "10.0.0.9", camera: "near", thickness: "4" },
    );
    assert.deepEqual(sheetFields({ camera: "far" }), { camera: "far" });
    assert.deepEqual(sheetFields({ camera: "side" }), {});
  });
});

describe("the sheet of the C1", () => {
  it("asks to pair a C1 chosen that isn't paired yet", () => {
    const html = laserSheetHtml(
      laserSheetState(X1_ONLY, "plywood-3", "c1"),
      undefined,
    );
    assert.match(html, /Pair your C1 to scan its mat or fetch its last scan/);
    assert.doesNotMatch(html, /Pair your X1/);
    assert.match(html, /data-laser="add" class="primary">Pair</);
  });

  it("fetches the last scan of a paired C1, and shows the boxes of its photo", () => {
    const html = laserSheetHtml(
      { ...laserSheetState(BOTH, null, "c1"), message: "Fetching the scan …" },
      BED,
      "en",
      "c1",
    );
    assert.match(html, /data-laser="use:c1" aria-current="true">/);
    // Its actions as the X1's, the scan first; a scan that isn't under the drawing has
    // no free area to find.
    assert.deepEqual(
      [
        ...html.matchAll(/data-laser="([^"]*)" class="laser-action-button"/g),
      ].map((match) => match[1]),
      ["start-scan", "scan", "cut-scan"],
    );
    // Starting a scan comes first; fetching the last one stays beside it.
    assert.match(
      html,
      /<li class="laser-row laser-action main"><button type="button" data-laser="start-scan" class="laser-action-button" title="Scan the mat loaded in the C1 now">[\s\S]*?Start scan<\/span><span class="experimental" title="Not yet tested on a real O1 or C1/,
    );
    assert.match(
      html,
      /<button type="button" data-laser="scan" class="laser-action-button" title="Fetch the last scan of the mat from the C1">/,
    );
    assert.doesNotMatch(html, /as a scan pulls the mat through/);
    assert.match(
      laserSheetHtml(
        { ...laserSheetState(BOTH, null, "c1"), help: "scan" },
        BED,
      ),
      /<p class="laser-help-text">Promptline fetches the last scan that the C1 keeps, whether Start scan, the C1 itself or xTool Studio made it/,
    );
    assert.match(
      laserSheetHtml(
        { ...laserSheetState(BOTH, null, "c1"), help: "start-scan" },
        BED,
      ),
      /<p class="laser-help-text">The C1 pulls the loaded mat through its scanner[^<]*A window asks first/,
    );
    assert.match(html, /name="shown" checked/);
    assert.match(html, /<p class="hint" role="status">Fetching the scan/);
    assert.match(
      html,
      /<div class="sheet-buttons"><button type="button" data-laser="close">Close<\/button><\/div>$/,
    );
    const scanned = laserSheetHtml(
      laserSheetState(BOTH, null, "c1"),
      { ...BED, photo: { ...(BED.photo as BedPhoto), camera: "scan" } },
      "de",
      "c1",
    );
    assert.match(
      scanned,
      /data-laser="free" class="laser-action-button" title="Finden, was von einem benutzten Bogen noch frei ist">[\s\S]*?Freie Fläche finden</,
    );
    assert.doesNotMatch(html, /name="camera"/);
    assert.doesNotMatch(html, /measure-bed/);
    const plain = laserSheetHtml(
      laserSheetState(
        { x1: UNPAIRED, c1: { ...C1, name: null }, o1: UNPAIRED },
        null,
        "c1",
      ),
      undefined,
      "de",
    );
    assert.match(
      plain,
      /xTool C1<\/span><span class="device-detail">304,8 × 304,8 mm · 192\.168\.1\.30/,
    );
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
    // A camera without a calibration, and a photo without crosses, say what to do, not
    // that a picture didn't arrive.
    assert.match(
      laserProblemText({ ok: false, problem: "calibration", message: "" }),
      /^The camera of the X1 has no calibration.*Open the X1 once in xTool Studio/,
    );
    assert.match(
      laserProblemText({ ok: false, problem: "no-cross", message: "" }),
      /^Too few crosses found.*so it stays as it was/,
    );
    // The O1 that didn't go home says what to check, and the way through xTool Studio.
    const home = {
      ok: false as const,
      problem: "home-failed" as const,
      message:
        "The O1 couldn't go home, the first move of its scan: it answered 1.",
    };
    assert.match(
      laserProblemText(home, "en", "o1"),
      /^The O1 couldn't go home.*lid and doors.*start the scan again.*xTool Studio.*Fetch last scan\.$/,
    );
    assert.match(
      laserProblemText(home, "de", "o1"),
      /^Der O1 konnte nicht in seine Ausgangsposition fahren.*„Letzten Scan holen“\.$/,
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
      "Der Scan der Matte liegt unter der Zeichnung, 304,8 × 304,8 mm. 1 Materialstück gefunden: 287,1 cm² zum Platzieren.",
    );
  });
});

describe("the sheet of the laser with the user's library", () => {
  const felt = {
    id: "own-felt",
    name: { en: "Felt", de: "Filz" },
    thickness: 4,
    laser: { "engrave-vector": { power: 12, speed: 200, passes: 1 } },
  };
  const library = [felt];

  it("offers the materials of the library, with their thickness", () => {
    const state = laserSheetState(X1_ONLY, "own-felt", "x1", library);
    assert.equal(state.material, "own-felt");
    assert.equal(state.thickness, "4");
    const html = laserSheetHtml(
      state,
      BED,
      "de",
      undefined,
      undefined,
      library,
    );
    assert.match(
      html,
      /<option value="own-felt" selected>Filz · 4 mm<\/option>/,
    );
    assert.doesNotMatch(html, /plywood-3/);
    assert.equal(presetThickness("own-felt", library), "4");
    assert.equal(presetThickness("own-felt"), null);
  });

  it("names a material that an example photo suggests by its own name, and takes it", () => {
    const guess = {
      kind: "sample" as const,
      material: "own-felt",
      name: felt.name,
      certainty: 0.8,
      surface: { hue: 130, chroma: 0.3, lightness: 0.4, texture: 5 },
    };
    assert.equal(suggestionText(guess, "de"), "Sieht aus wie Filz");
    assert.equal(suggestionText({ ...guess, certainty: 0.3 }), "Perhaps Felt");
    const state = { ...laserSheetState(X1_ONLY, null), suggestion: guess };
    const taken = takenSuggestion(state, welcomeDocument(), "en", library);
    assert.equal(taken.changes.material, "own-felt");
    assert.deepEqual(taken.edit?.operations.at(-1), {
      type: "set-material",
      material: { id: "own-felt", name: "Felt" },
    });
  });
});

describe("the steps of a scan of the O1 or the C1", () => {
  it("say what the device does, and how far it is", () => {
    assert.equal(
      scanProgressText({ step: "home", done: 0, of: 5 }),
      "The O1 goes home … (1 of 5)",
    );
    assert.equal(
      scanProgressText({ step: "measure", done: 1, of: 8 }, "de"),
      "Der O1 misst, wie hoch die Platte steht … (2 von 8)",
    );
    assert.equal(
      scanProgressText({ step: "scan", done: 1, of: 3 }, "en", "c1"),
      "The C1 scans … (2 of 3)",
    );
    assert.equal(
      scanProgressText({ step: "check", done: 0, of: 3 }, "de", "c1"),
      "Prüfe den C1 …",
    );
  });

  it("word the problems of a scan for each device", () => {
    const problem = (
      problem:
        | "busy"
        | "wrong-board"
        | "no-material"
        | "scan-failed"
        | "lid-open",
      device: "o1" | "c1",
      locale: "en" | "de" = "en",
    ) => laserProblemText({ ok: false, problem, message: "" }, locale, device);
    assert.match(problem("busy", "c1"), /^The C1 is busy with something else/);
    assert.match(
      problem("wrong-board", "o1"),
      /large or the small print board/,
    );
    assert.match(problem("no-material", "c1", "de"), /keine Matte eingelegt/);
    assert.match(problem("scan-failed", "o1"), /^The O1 couldn't scan/);
    assert.match(
      problem("lid-open", "o1", "de"),
      /^Der Deckel des O1 ist offen/,
    );
  });

  it("say that the bed of the X1 may stand raised after a measurement that broke off", () => {
    const raised = {
      ok: false as const,
      problem: "bed-raised" as const,
      message: "The link closed.",
    };
    assert.match(
      laserProblemText(raised, "en", "x1"),
      /^The measurement broke off, and the bed of the X1 may still stand raised\. .*lowers the bed first\.$/,
    );
    assert.match(
      laserProblemText(raised, "de", "x1"),
      /das Bett des X1 steht vielleicht noch angehoben\. .*senkt das Bett zuerst ab\.$/,
    );
  });
});
