import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  cuts,
  EDIT_MATERIALS,
  materialOptionsHtml,
  materialPickerHtml,
  pickerChoiceOf,
} from "../src/renderer/material-picker.ts";
import { materialLabel } from "../src/shared/document/material-library.ts";
import { MATERIALS, type Material } from "../src/shared/document/materials.ts";
import { STAMP_RUBBER } from "../src/shared/document/stamp.ts";

/** A material of the user's own, of cork, whose name lacks its thickness. */
const CORK: Material = {
  id: "own-cork",
  name: { en: "Cork", de: "Kork" },
  thickness: 2.5,
  laser: { "engrave-vector": { power: 15, speed: 250, passes: 1 } },
};
const LIBRARY = [...MATERIALS, CORK];

/** The labels of the options of a group of a picker, by the label of the group. */
function group(html: string, label: string): string[] {
  const found = html.match(
    new RegExp(`<optgroup label="${label}">(.*?)</optgroup>`),
  );
  return [
    ...(found?.[1] ?? "").matchAll(/<option [^>]*>([^<]*)<\/option>/g),
  ].map((match) => match[1] as string);
}

describe("the label of a material", () => {
  it("adds the thickness only where the name doesn't say it", () => {
    const plywood = MATERIALS[0] as Material;
    assert.equal(materialLabel(plywood, "de"), "Birkensperrholz 3 mm");
    assert.equal(materialLabel(plywood, "en"), "Birch plywood 3 mm");
    const slate = MATERIALS.find((each) => each.id === "slate") as Material;
    assert.equal(materialLabel(slate, "de"), "Schiefer · 5 mm");
    // German writes the decimal comma, and a name may say it either way.
    assert.equal(materialLabel(CORK, "de"), "Kork · 2,5 mm");
    assert.equal(materialLabel(CORK, "en"), "Cork · 2.5 mm");
    assert.equal(
      materialLabel(
        { ...CORK, name: { en: "Cork 2,5mm", de: "Kork 2.5 MM" } },
        "de",
      ),
      "Kork 2.5 MM",
    );
    // A name of another thickness says the real one after it.
    assert.equal(
      materialLabel(
        { ...CORK, name: { en: "Cork 3 mm", de: "Kork 3 mm" } },
        "en",
      ),
      "Cork 3 mm · 2.5 mm",
    );
  });
});

describe("the material picker", () => {
  it("lists the user's own first, then Promptline's, and ends with the line that edits them", () => {
    const html = materialOptionsHtml(LIBRARY, "de", {
      chosen: "plywood-3",
      none: "Material …",
    });
    assert.match(
      html,
      /^<optgroup label="Eigene Materialien"><option value="own-cork">Kork · 2,5 mm<\/option><\/optgroup><optgroup label="Von Promptline"><option value="plywood-3" selected>Birkensperrholz 3 mm<\/option>/,
    );
    assert.deepEqual(group(html, "Von Promptline").slice(-2), [
      "Eloxiertes Aluminium · 1 mm",
      "Schiefer · 5 mm",
    ]);
    // No label repeats the thickness.
    assert.doesNotMatch(html, /mm · \d/);
    assert.match(
      html,
      /<\/optgroup><hr><option value="::edit">Materialien bearbeiten …<\/option>$/,
    );
    assert.equal(EDIT_MATERIALS, "::edit");
    // Without materials of the user's own, only Promptline's group.
    assert.doesNotMatch(
      materialOptionsHtml(MATERIALS, "en", { chosen: null }),
      /Your materials/,
    );
  });

  it("shows no material as a placeholder while none is chosen, or always where it may be chosen", () => {
    const placeholder = materialOptionsHtml(MATERIALS, "de", {
      chosen: null,
      none: "Material …",
    });
    assert.match(
      placeholder,
      /^<option value="" selected>Material …<\/option><optgroup/,
    );
    // Chosen, the placeholder goes, as in the layers panel.
    assert.doesNotMatch(
      materialOptionsHtml(MATERIALS, "de", {
        chosen: "slate",
        none: "Material …",
      }),
      /value=""/,
    );
    // A test may be of no material, so its line stays.
    assert.match(
      materialOptionsHtml(MATERIALS, "en", {
        chosen: "slate",
        none: "No material",
        noneAlways: true,
      }),
      /^<option value="">No material<\/option>/,
    );
    // Without a line of none, a material is always chosen.
    assert.doesNotMatch(
      materialOptionsHtml(MATERIALS, "en", { chosen: null }),
      /value=""/,
    );
  });

  it("names a material of the drawing that the library lacks by the name the drawing keeps", () => {
    const html = materialOptionsHtml(MATERIALS, "de", {
      chosen: "own-cork",
      missing: "Kork <vom Markt>",
      none: "Anderes",
    });
    assert.match(
      html,
      /^<option value="own-cork" selected disabled>Kork &lt;vom Markt&gt; \(nicht in der Materialbibliothek\)<\/option><optgroup/,
    );
    assert.doesNotMatch(html, /Anderes/);
    // Where the library has it, the name of the library counts.
    assert.match(
      materialOptionsHtml(LIBRARY, "en", {
        chosen: "own-cork",
        missing: "Old",
      }),
      /<option value="own-cork" selected>Cork · 2.5 mm/,
    );
  });

  it("offers only what the place takes, and what it adds to the library", () => {
    const cutting = materialOptionsHtml(MATERIALS, "en", {
      chosen: null,
      cutsOnly: true,
    });
    assert.doesNotMatch(cutting, /slate|anodised/);
    assert.equal(cuts(MATERIALS[0] as Material), true);
    // The rubber of a stamp, which the library lacks, among the user's own.
    const stamp = materialOptionsHtml(MATERIALS, "de", {
      chosen: STAMP_RUBBER.id,
      extra: [STAMP_RUBBER],
    });
    assert.match(
      stamp,
      /^<optgroup label="Eigene Materialien"><option value="own-stamp-rubber" selected>Stempelgummi · 2,3 mm<\/option><\/optgroup>/,
    );
    // Once the library has it, it shows once.
    const kept = materialOptionsHtml([...MATERIALS, STAMP_RUBBER], "en", {
      chosen: null,
      extra: [STAMP_RUBBER],
    });
    assert.equal(kept.match(/own-stamp-rubber/g)?.length, 1);
  });

  it("keeps in its attributes what it chose from, so that the page draws it again", () => {
    const html = materialPickerHtml("base", LIBRARY, "en", {
      chosen: "plywood-3",
      missing: 'Old "oak"',
      none: "No material",
      noneAlways: true,
      cutsOnly: true,
      extra: [STAMP_RUBBER],
    });
    assert.match(
      html,
      /^<select name="base" data-picker data-chosen="plywood-3" data-missing="Old &quot;oak&quot;" data-none="No material" data-none-always data-cuts-only data-extra="own-stamp-rubber"><option value="">No material<\/option>/,
    );
    assert.match(html, /<\/option><\/select>$/);
    const plain = materialPickerHtml("material", MATERIALS, "en", {
      chosen: null,
    });
    assert.match(
      plain,
      /^<select name="material" data-picker data-chosen=""><optgroup/,
    );
    // Read back from the attributes, as the page has them, with the material shown now.
    assert.deepEqual(
      pickerChoiceOf(
        {
          picker: "",
          chosen: "plywood-3",
          missing: "Old",
          none: "No material",
          noneAlways: "",
          cutsOnly: "",
          extra: "own-stamp-rubber",
        },
        "walnut-3",
        [STAMP_RUBBER, CORK],
      ),
      {
        chosen: "walnut-3",
        missing: "Old",
        none: "No material",
        noneAlways: true,
        cutsOnly: true,
        extra: [STAMP_RUBBER],
      },
    );
    assert.deepEqual(pickerChoiceOf({ picker: "", chosen: "" }, ""), {
      chosen: null,
      noneAlways: false,
      cutsOnly: false,
      extra: [],
    });
  });
});
