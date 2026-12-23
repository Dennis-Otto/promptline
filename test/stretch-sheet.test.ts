import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  readStretchSheet,
  stretchSheetHtml,
} from "../src/renderer/stretch-sheet.ts";

describe("the sheet that stretches a path", () => {
  it("asks down or across, how far and where, the place found unless typed", () => {
    const html = stretchSheetHtml();
    assert.ok(
      html.startsWith(
        '<div class="settings-group"><label class="setting"><span>Direction</span><select name="axis">' +
          '<option value="y" selected>Down</option><option value="x">Across</option></select></label>',
      ),
    );
    assert.ok(
      html.includes(
        '<input name="by" value="" inputmode="decimal" autocomplete="off" placeholder="20 longer, -20 shorter"><span class="unit">mm</span>',
      ),
    );
    assert.ok(
      html.includes(
        '<span>Cut at</span><span class="with-unit"><input name="at" value="" inputmode="decimal" autocomplete="off" placeholder="Automatic">',
      ),
    );
    assert.match(html, /<p class="hint">Everything beyond the cut moves;/);
    assert.ok(
      html.endsWith(
        '<p class="refusal" role="alert" hidden></p><div class="alert-buttons"><button type="button" data-stretch="cancel">Cancel</button>' +
          '<button type="submit" class="default">Stretch</button></div>',
      ),
    );
    // In German, across, at a place with a decimal comma.
    const de = stretchSheetHtml("de", { axis: "x", at: 52.5 });
    assert.ok(
      de.includes(
        '<option value="y">Nach unten</option><option value="x" selected>Quer</option>',
      ),
    );
    assert.ok(de.includes('<input name="at" value="52,5"'));
    assert.ok(de.includes(">Strecken</button>"));
  });

  it("reads a stretch, or says why it isn't one", () => {
    assert.deepEqual(readStretchSheet({ axis: "y", by: "20", at: "" }), {
      axis: "y",
      by: 20,
    });
    assert.deepEqual(
      readStretchSheet({ axis: "x", by: "-12,5", at: " 40 " }, "de"),
      { axis: "x", by: -12.5, at: 40 },
    );
    assert.deepEqual(readStretchSheet({ by: "3" }), { axis: "y", by: 3 });
    for (const by of ["", "0", "much"]) {
      assert.equal(
        readStretchSheet({ axis: "y", by }),
        "Give how far it stretches in mm: more than 0 lengthens, less than 0 shortens.",
      );
    }
    assert.equal(readStretchSheet({}), readStretchSheet({ by: "" }));
    assert.equal(
      readStretchSheet({ axis: "y", by: "5", at: "low" }, "de"),
      "Der Schnitt nimmt eine Zahl in mm auf der Arbeitsfläche, oder er bleibt leer.",
    );
  });
});
