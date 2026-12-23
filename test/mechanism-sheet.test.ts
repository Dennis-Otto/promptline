import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  freeKitAt,
  KIT_MARGIN,
  livingSheetHtml,
  mechanismSheetHtml,
  readLivingSheet,
  readMechanismSheet,
} from "../src/renderer/mechanism-sheet.ts";
import { boxEdit } from "../src/shared/document/box.ts";
import { boxOfIds } from "../src/shared/document/measure.ts";
import {
  MECHANISM_DEFAULTS,
  mechanismEdit,
} from "../src/shared/document/mechanism.ts";
import { createDocument } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";

describe("the sheet of a hinge or a lock", () => {
  it("keeps the thickness, the play and the kerf typed for another kind", () => {
    const value = (html: string, name: string) =>
      new RegExp(`name="${name}" value="([^"]*)"`).exec(html)?.[1];
    const shown = (typed: Record<string, string>) => {
      const html = mechanismSheetHtml("de", "latch", {
        thickness: 3,
        kerf: 0.15,
        typed,
      });
      return ["thickness", "clearance", "kerf", "width"].map((name) =>
        value(html, name),
      );
    };
    // The bolt is as wide as the thickness typed needs it.
    assert.deepEqual(shown({}), ["3", "0,2", "0,15", "10"]);
    const thick = shown({ thickness: "8", clearance: "0,3", kerf: "" });
    assert.deepEqual(thick.slice(0, 3), ["8", "0,3", ""]);
    assert.equal(
      thick[3],
      value(mechanismSheetHtml("de", "latch", { thickness: 8 }), "width"),
    );
    assert.notEqual(thick[3], "10");
    // One that no kit takes stays in its field, as the user is at it.
    for (const thickness of ["", "0,1", "300", "x"]) {
      assert.deepEqual(shown({ thickness }), [thickness, "0,2", "0,15", "10"]);
    }
  });

  it("asks the kind, then only the numbers of that kind, each with a value that works", () => {
    const html = mechanismSheetHtml();
    assert.ok(
      html.startsWith(
        '<div class="settings-group"><label class="setting"><span>Kind</span><select name="kind" data-mechanism="kind">' +
          '<option value="pin-hinge" selected>Pin hinge for a lid</option><option value="latch">Sliding latch</option>' +
          '<option value="number-lock">Number lock</option></select></label>',
      ),
    );
    assert.ok(
      html.includes(
        '<label class="setting"><span>Thickness of the material</span><span class="with-unit"><input name="thickness" value="3" inputmode="decimal" autocomplete="off"><span class="unit">mm</span></span></label>' +
          '<label class="setting"><span>Play of what moves</span><span class="with-unit"><input name="clearance" value="0.2" inputmode="decimal" autocomplete="off"><span class="unit">mm</span></span></label>' +
          '<label class="setting"><span>Kerf of the laser</span><span class="with-unit"><input name="kerf" value="" inputmode="decimal" autocomplete="off" placeholder="As the layer"><span class="unit">mm</span></span></label>',
      ),
    );
    assert.ok(
      html.includes(
        '<label class="setting"><span>Knuckles</span><input name="knuckles" value="3" inputmode="numeric" autocomplete="off"></label>',
      ),
    );
    assert.ok(
      html.includes(
        '<input name="radius" value="" inputmode="decimal" autocomplete="off" placeholder="The least that holds">',
      ),
    );
    assert.ok(
      html.includes(
        '<input name="pin" value="" inputmode="decimal" autocomplete="off" placeholder="Square pin from the sheet">',
      ),
    );
    assert.ok(
      html.includes(
        '<input name="opening" value="110" inputmode="decimal" autocomplete="off"><span class="unit">°</span>',
      ),
    );
    assert.match(html, /<p class="hint">Knuckles on the lid and on the back/);
    assert.ok(
      html.endsWith(
        '<p class="refusal" role="alert" hidden></p><div class="alert-buttons"><button type="button" data-mechanism="cancel">Cancel</button>' +
          '<button type="submit" class="default">Make</button></div>',
      ),
    );
    assert.doesNotMatch(html, /name="width"|name="code"/);
    // A latch of thick material, on a layer with a kerf: a bolt wide enough for it.
    const latch = mechanismSheetHtml("en", "latch", {
      thickness: 10,
      kerf: 0.1,
    });
    assert.ok(latch.includes('<option value="latch" selected>'));
    for (const [name, value] of [
      ["thickness", "10"],
      ["kerf", "0.1"],
      ["width", "16.4"],
      ["length", "50"],
      ["travel", "12"],
    ]) {
      assert.ok(latch.includes(`<input name="${name}" value="${value}"`), name);
    }
    assert.doesNotMatch(latch, /name="knuckles"/);
    // A number lock in German, with decimal commas.
    const lock = mechanismSheetHtml("de", "number-lock", { thickness: 2.5 });
    assert.ok(
      lock.includes(
        '<option value="number-lock" selected>Zahlenschloss</option>',
      ),
    );
    assert.ok(lock.includes('<input name="thickness" value="2,5"'));
    assert.ok(lock.includes('<input name="clearance" value="0,2"'));
    assert.ok(
      lock.includes(
        '<label class="setting"><span>Code</span><input name="code" value="123" maxlength="6" autocomplete="off"></label>',
      ),
    );
    assert.ok(lock.includes('<input name="diameter" value="30"'));
    assert.ok(lock.includes(">Erstellen</button>"));
  });

  it("shows the numbers of a kit that it changes, those not given empty", () => {
    const hinge = mechanismSheetHtml("de", "pin-hinge", {
      thickness: 3,
      mechanism: {
        kind: "pin-hinge",
        thickness: 4,
        kerf: 0.15,
        knuckles: 7,
        opening: 120,
      },
    });
    assert.ok(hinge.includes('<input name="thickness" value="4"'));
    assert.ok(hinge.includes('<input name="kerf" value="0,15"'));
    assert.ok(hinge.includes('<input name="knuckles" value="7"'));
    assert.ok(hinge.includes('<input name="opening" value="120"'));
    assert.ok(hinge.includes('<input name="clearance" value="0,2"'));
    assert.ok(hinge.includes('<input name="radius" value=""'));
    const lock = mechanismSheetHtml("en", "number-lock", {
      thickness: 3,
      mechanism: {
        kind: "number-lock",
        thickness: 3,
        clearance: 0.3,
        code: "042",
        diameter: 36,
      },
    });
    assert.ok(lock.includes('<input name="code" value="042"'));
    assert.ok(lock.includes('<input name="clearance" value="0.3"'));
    // A kit that only gets another number keeps the others to a thousandth of a mm.
    const inch = mechanismSheetHtml("de", "pin-hinge", {
      thickness: 3,
      mechanism: { kind: "pin-hinge", thickness: 3.175, kerf: 0.125 } as never,
    });
    assert.ok(inch.includes('<input name="thickness" value="3,175"'));
    assert.ok(inch.includes('<input name="kerf" value="0,125"'));
    const start = mechanismSheetHtml("en", "latch", {
      thickness: 3.175,
      kerf: 0.125,
    });
    assert.ok(start.includes('<input name="thickness" value="3.175"'));
    assert.ok(start.includes('<input name="kerf" value="0.125"'));
    // Another kind chosen in the sheet starts with the numbers of that kind.
    const latch = mechanismSheetHtml("en", "latch", {
      thickness: 3,
      mechanism: { kind: "number-lock", thickness: 3, code: "1", diameter: 30 },
    });
    assert.ok(latch.includes('<input name="width"'));
    assert.ok(!latch.includes('name="code"'));
  });

  it("reads a mechanism, the empty numbers left to the kit", () => {
    assert.deepEqual(
      readMechanismSheet({
        kind: "pin-hinge",
        thickness: "3",
        clearance: "",
        kerf: "",
        knuckles: "5",
        radius: "",
        pin: "",
        opening: "120",
      }),
      { kind: "pin-hinge", thickness: 3, knuckles: 5, opening: 120 },
    );
    assert.deepEqual(
      readMechanismSheet(
        {
          kind: "pin-hinge",
          thickness: "4",
          clearance: "0,3",
          kerf: "0",
          knuckles: "3",
          radius: "6,5",
          pin: "5",
          opening: "90",
        },
        "de",
      ),
      {
        kind: "pin-hinge",
        thickness: 4,
        clearance: 0.3,
        kerf: 0,
        knuckles: 3,
        radius: 6.5,
        pin: 5,
        opening: 90,
      },
    );
    assert.deepEqual(
      readMechanismSheet({
        kind: "latch",
        thickness: "3",
        clearance: "0.2",
        width: "10",
        length: "50",
        travel: "12",
      }),
      {
        kind: "latch",
        thickness: 3,
        clearance: 0.2,
        width: 10,
        length: 50,
        travel: 12,
      },
    );
    assert.deepEqual(
      readMechanismSheet({
        kind: "number-lock",
        thickness: "3",
        code: " 0042 ",
        diameter: "32",
      }),
      { kind: "number-lock", thickness: 3, code: "0042", diameter: 32 },
    );
    // A kind it doesn't know is a pin hinge.
    assert.deepEqual(
      readMechanismSheet({
        kind: "gear",
        thickness: "3",
        knuckles: "2",
        opening: "100",
      }),
      { kind: "pin-hinge", thickness: 3, knuckles: 2, opening: 100 },
    );
  });

  it("says which field has no number, or what the numbers leave too thin", () => {
    const hinge = {
      kind: "pin-hinge",
      thickness: "3",
      knuckles: "3",
      opening: "110",
    };
    assert.equal(
      readMechanismSheet({ ...hinge, thickness: "" }),
      "Thickness of the material takes a number, more than 0.",
    );
    assert.equal(
      readMechanismSheet({ ...hinge, thickness: "0" }),
      "Thickness of the material takes a number, more than 0.",
    );
    assert.equal(
      readMechanismSheet({ ...hinge, clearance: "-0,1" }, "de"),
      "Spiel beweglicher Teile nimmt eine Zahl, 0 oder mehr.",
    );
    assert.equal(
      readMechanismSheet({ ...hinge, opening: "" }),
      "Opens by takes a number, more than 0.",
    );
    assert.equal(
      readMechanismSheet({ ...hinge, radius: "much" }),
      "Radius of a knuckle takes a number, more than 0.",
    );
    assert.equal(
      readMechanismSheet({ ...hinge, knuckles: "2,5" }, "de"),
      "Ein Stiftscharnier hat 2 bis 15 Glieder.",
    );
    assert.equal(
      readMechanismSheet({ ...hinge, radius: "3" }),
      "The knuckles would break round the pin: 3 mm material needs a radius of 4.9 mm at least.",
    );
    assert.equal(
      readMechanismSheet({
        kind: "number-lock",
        thickness: "3",
        code: "12x",
        diameter: "30",
      }),
      "The code takes 1 to 6 digits.",
    );
    assert.equal(
      readMechanismSheet(
        { kind: "number-lock", thickness: "3", diameter: "30" },
        "de",
      ),
      "Der Code nimmt 1 bis 6 Ziffern.",
    );
  });
});

describe("the refusals of the sheet of a hinge or a lock", () => {
  it("say each reason in the language of the window, with the least that works", () => {
    const hinge = {
      kind: "pin-hinge",
      thickness: "3",
      knuckles: "3",
      opening: "110",
    };
    const latch = {
      kind: "latch",
      thickness: "3",
      width: "10",
      length: "50",
      travel: "12",
    };
    const lock = {
      kind: "number-lock",
      thickness: "3",
      code: "12",
      diameter: "50",
    };
    const cases: [Record<string, string>, RegExp][] = [
      [{ ...hinge, thickness: "30" }, /ist 0,5 bis 20 mm stark/],
      [{ ...hinge, kerf: "2" }, /Schnittfuge ist 0 bis 1 mm breit/],
      [{ ...hinge, clearance: "1" }, /Spiel ist 0 bis 0,5 mm/],
      [{ ...hinge, radius: "200" }, /Radius eines Glieds/],
      [{ ...hinge, radius: "3" }, /einen Radius von mindestens 4,9 mm/],
      [{ ...hinge, pin: "60" }, /höchstens 50 mm dick/],
      [{ ...hinge, opening: "200" }, /höchstens 180 Grad/],
      [{ ...latch, travel: "300" }, /gleitet höchstens 200 mm weit/],
      [{ ...latch, width: "2" }, /eine Breite von mindestens 5,2 mm/],
      [{ ...latch, travel: "2" }, /Der Weg braucht mindestens 3 mm/],
      [{ ...latch, length: "15" }, /eine Länge von mindestens 2\d(,\d+)? mm/],
      [{ ...lock, diameter: "400" }, /höchstens 300 mm Durchmesser/],
      [{ ...lock, diameter: "15" }, /mindestens \d+ mm Durchmesser/],
      [{ ...latch, clearance: "0" }, /mindestens 0,1 mm Spiel/],
    ];
    for (const [values, reason] of cases) {
      const german = readMechanismSheet(values, "de");
      assert.match(String(german), reason);
      const english = readMechanismSheet(values, "en");
      assert.equal(typeof english, "string");
      assert.doesNotMatch(`${german} ${english}`, /[{}]/);
    }
  });
});

describe("the sheet of a living hinge", () => {
  it("asks the radius and the angle of the bend, for the thickness of the material", () => {
    const html = livingSheetHtml();
    assert.ok(
      html.startsWith(
        '<div class="settings-group"><label class="setting"><span>Line of the bend</span><select name="line"><option value="down">Down the part</option><option value="across">Across the part</option></select></label>' +
          '<label class="setting"><span>Radius of the bend</span><span class="with-unit"><input name="radius" value="23" inputmode="decimal" autocomplete="off"><span class="unit">mm</span></span></label>' +
          '<label class="setting"><span>Angle of the bend</span><span class="with-unit"><input name="angle" value="90" inputmode="decimal" autocomplete="off"><span class="unit">°</span></span></label>' +
          '<input type="hidden" name="thickness" value="3"></div>',
      ),
    );
    assert.match(
      html,
      /as long as the middle of the 3 mm material round the bend/,
    );
    assert.ok(
      html.endsWith(
        '<p class="refusal" role="alert" hidden></p><div class="alert-buttons"><button type="button" data-living="cancel">Cancel</button>' +
          '<button type="submit" class="default">Make</button></div>',
      ),
    );
    assert.match(html, /From a radius of about 23 mm on they leave room/);
    // As much of a radius as the part takes for a quarter bend, at least the thickness.
    const short = livingSheetHtml("en", {
      thickness: 3,
      kerf: 0.2,
      length: 26,
    });
    assert.ok(short.includes('<input name="radius" value="15"'));
    assert.match(short, /From a radius of about 17 mm on/);
    const de = livingSheetHtml("de", { thickness: 12.5, length: 20 });
    assert.ok(de.includes('<input name="radius" value="12,5"'));
    assert.ok(
      de.includes('<input type="hidden" name="thickness" value="12.5">'),
    );
    assert.match(de, /des 12,5 mm starken Materials/);
  });

  it("reads the bend, or says why it isn't one", () => {
    assert.deepEqual(
      readLivingSheet({ radius: "10", angle: "90", thickness: "3" }),
      { radius: 10, angle: 90, line: "down" },
    );
    assert.deepEqual(
      readLivingSheet({ radius: "2,5", angle: "180", line: "across" }, "de"),
      { radius: 2.5, angle: 180, line: "across" },
    );
    for (const radius of ["", "0", "-2", "much"]) {
      assert.equal(
        readLivingSheet({ radius, angle: "90" }),
        "Radius of the bend takes a number, more than 0.",
      );
    }
    assert.equal(
      readLivingSheet({ angle: "90" }),
      "Radius of the bend takes a number, more than 0.",
    );
    assert.equal(
      readLivingSheet({ radius: "10" }),
      "The bend takes an angle of more than 0 and up to 360 degrees.",
    );
    for (const angle of ["", "0", "400"]) {
      assert.equal(
        readLivingSheet({ radius: "10", angle }),
        "The bend takes an angle of more than 0 and up to 360 degrees.",
      );
    }
    assert.equal(
      readLivingSheet({ radius: "2,5", angle: "90", thickness: "3" }, "de"),
      "Eine Biegung von 2,5 mm ist enger, als sich 3 mm starkes Material biegt: ein Radius von mindestens 3 mm.",
    );
    assert.equal(
      readLivingSheet({ radius: "2", angle: "90", thickness: "3" }),
      "A bend of 2 mm is tighter than 3 mm material bends: a radius of 3 mm at least.",
    );
  });
});

describe("where a new kit goes", () => {
  it("goes into the free room of the plate, clear of a box at its corner, or at the corner of a full plate", () => {
    const hinge = MECHANISM_DEFAULTS["pin-hinge"];
    // On an empty plate, at its top left, a margin in.
    const empty = createDocument({ width: 400, height: 300 });
    assert.deepEqual(freeKitAt(empty, hinge, "layer-1", 0), [
      KIT_MARGIN,
      KIT_MARGIN,
    ]);
    // Beside the parts of a box at the corner, not on them.
    const boxed = applyAll(
      empty,
      boxEdit(
        empty,
        { width: 100, depth: 80, height: 50, thickness: 3, lid: true },
        { x: 10, y: 10, layer: "layer-1" },
      ).operations,
    ).document;
    const [x, y] = freeKitAt(boxed, hinge, "layer-1", 0);
    const kit = mechanismEdit(boxed, hinge, { x, y, layer: "layer-1" });
    const after = applyAll(boxed, kit.operations).document;
    const kitBox = boxOfIds(after, kit.parts) as {
      x: number;
      y: number;
      width: number;
      height: number;
    };
    const panels = Object.values(after.objects).filter(
      (object) => object.group !== kit.group,
    );
    const panelBox = boxOfIds(
      after,
      panels.map((object) => object.id),
    ) as typeof kitBox;
    assert.ok(
      kitBox.y >= panelBox.y + panelBox.height ||
        kitBox.x >= panelBox.x + panelBox.width,
      JSON.stringify({ kitBox, panelBox }),
    );
    // A plate too small for it: its top left corner.
    const small = createDocument({ width: 20, height: 20 });
    assert.deepEqual(freeKitAt(small, hinge, "layer-1", 0), [10, 10]);
  });
});
