import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readSlotsSheet, slotsSheetHtml } from "../src/renderer/slots-sheet.ts";

describe("the sheet that scales and keeps the slots", () => {
  it("asks one size, the thickness and the fit, these two filled in", () => {
    const html = slotsSheetHtml("en", { thickness: 3, fit: 0.1 });
    assert.ok(
      html.startsWith(
        '<div class="settings-group"><label class="setting"><span>Scale</span><span class="with-unit">' +
          '<input name="scale" value="" inputmode="decimal" autocomplete="off" placeholder="100"><span class="unit">%</span></span></label>' +
          '<label class="setting"><span>Width</span><span class="with-unit"><input name="width" value="" inputmode="decimal" autocomplete="off"><span class="unit">mm</span></span></label>',
      ),
    );
    assert.ok(
      html.includes(
        '<span>Thickness of the material</span><span class="with-unit"><input name="thickness" value="3" inputmode="decimal" autocomplete="off"><span class="unit">mm</span>',
      ),
    );
    assert.ok(
      html.includes(
        '<input name="fit" value="0.1" inputmode="decimal" autocomplete="off" placeholder="As drawn">',
      ),
    );
    assert.match(html, /<p class="hint">Slots stay as wide as the material/);
    assert.ok(
      html.endsWith(
        '<p class="refusal" role="alert" hidden></p><div class="alert-buttons"><button type="button" data-slots="cancel">Cancel</button>' +
          '<button type="submit" class="default">Apply</button></div>',
      ),
    );
    // In German with a decimal comma; without a fit, each slot as it is drawn.
    const de = slotsSheetHtml("de", { thickness: 3.5 });
    assert.ok(de.includes('<input name="thickness" value="3,5"'));
    assert.ok(
      de.includes(
        '<input name="fit" value="" inputmode="decimal" autocomplete="off" placeholder="Wie gezeichnet">',
      ),
    );
    assert.ok(de.includes(">Anwenden</button>"));
    assert.equal(slotsSheetHtml(), slotsSheetHtml("en", { thickness: 3 }));
  });

  it("reads one size, the thickness and the fit, or says why not", () => {
    assert.deepEqual(
      readSlotsSheet({
        scale: "150",
        width: "",
        height: " ",
        thickness: "3",
        fit: "",
      }),
      { scale: 1.5, thickness: 3 },
    );
    assert.deepEqual(
      readSlotsSheet({ width: "120,5", thickness: "3", fit: "0,1" }, "de"),
      { width: 120.5, thickness: 3, fit: 0.1 },
    );
    assert.deepEqual(
      readSlotsSheet({ height: "40", thickness: "4", fit: "-0.1" }),
      {
        height: 40,
        thickness: 4,
        fit: -0.1,
      },
    );
    // Without a field of the fit, as without a fit.
    assert.deepEqual(readSlotsSheet({ scale: "50", thickness: "3" }), {
      scale: 0.5,
      thickness: 3,
    });
    const one =
      "Give one size, a scale in %, a width or a height, or a thickness of the material other than the width of the slots.";
    assert.equal(readSlotsSheet({ thickness: "3" }), one);
    assert.equal(
      readSlotsSheet({ scale: "50", width: "10", thickness: "3" }),
      one,
    );
    assert.equal(
      readSlotsSheet({ scale: "0", thickness: "3" }),
      "Scale takes a number more than 0.",
    );
    assert.equal(
      readSlotsSheet({ height: "high", thickness: "3" }, "de"),
      "Höhe nimmt eine Zahl, mehr als 0.",
    );
    for (const thickness of [undefined, "0", "thick"]) {
      assert.equal(
        readSlotsSheet({
          width: "10",
          ...(thickness === undefined ? {} : { thickness }),
        }),
        "Thickness of the material takes a number more than 0.",
      );
    }
    for (const fit of ["loose", "-3"]) {
      assert.equal(
        readSlotsSheet({ width: "10", thickness: "3", fit }),
        "The fit takes a number of mm that leaves the slots wider than 0, or stays empty.",
      );
    }
  });
});
