import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  EDIT_MATERIALS,
  layerRows,
  materialPickerHtml,
  PRESET_ACTIONS,
  presetSelectHtml,
} from "../src/renderer/layers.ts";
import {
  materialDetailHtml,
  materialListHtml,
  materialsSheetHtml,
  presetAdded,
  presetNameFree,
  presetSheetHtml,
  sheetMaterial,
} from "../src/renderer/materials-sheet.ts";
import {
  type ListedMaterial,
  libraryView,
  MAX_PRESETS,
  MAX_SAMPLES,
} from "../src/shared/document/material-library.ts";
import {
  MATERIALS,
  type Material,
  type Sample,
} from "../src/shared/document/materials.ts";
import type { Layer } from "../src/shared/document/model.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import { textOf } from "../src/shared/i18n.ts";

const PLYWOOD = MATERIALS[0] as Material;
const DARK = {
  id: "preset-1",
  name: "Dark",
  laser: { power: 35, speed: 300, passes: 1 },
};
const WITH_DARK: Material = {
  ...PLYWOOD,
  presets: { "engrave-vector": [DARK] },
};

function layer(overrides: Partial<Layer> = {}): Layer {
  return {
    id: "engrave",
    name: "Engrave",
    visible: true,
    locked: false,
    process: "engrave-vector",
    objects: [],
    laser: PLYWOOD.laser["engrave-vector"],
    ...overrides,
  };
}

function listed(material: Material, origin: ListedMaterial["origin"] = "own") {
  return { ...material, origin };
}

const sample = (id: string, source: Sample["source"], taken: string) => ({
  id,
  source,
  taken,
  surface: { hue: 40, chroma: 0.2, lightness: 0.7, texture: 4 },
  thumbnail: "data:image/jpeg;base64,AAAA",
});

describe("the material picker of the layers", () => {
  it("shows the material of the drawing, else the word, and the line that edits them", () => {
    const none = materialPickerHtml(null, MATERIALS, "de");
    assert.match(none, /^<option value="" selected>Material …<\/option>/);
    assert.match(
      none,
      /<hr><option value="::edit">Materialien bearbeiten …<\/option>$/,
    );
    assert.equal(EDIT_MATERIALS, "::edit");
    const chosen = materialPickerHtml(
      { id: "plywood-3", name: "Birch plywood 3 mm", material: PLYWOOD },
      MATERIALS,
      "en",
    );
    assert.doesNotMatch(chosen, /value=""/);
    assert.match(
      chosen,
      /<option value="plywood-3" selected>Birch plywood 3 mm<\/option>/,
    );
    assert.match(chosen, /Edit Materials…/);
  });

  it("names a material that the library lacks by the name the drawing keeps", () => {
    const html = materialPickerHtml(
      { id: "own-cork", name: "Kork <vom Markt>", material: null },
      MATERIALS,
      "de",
    );
    assert.match(
      html,
      /<option value="own-cork" selected disabled>Kork &lt;vom Markt&gt; \(nicht in der Sammlung\)<\/option><hr>/,
    );
  });
});

describe("the presets of a layer", () => {
  const text = textOf("en");

  it("list the standard values and the user's, the one of the layer's values chosen", () => {
    const html = presetSelectHtml(
      layer({ laser: DARK.laser }),
      WITH_DARK,
      text,
    );
    assert.match(
      html,
      /^<select class="preset" data-act="preset" aria-label="Preset of Engrave"/,
    );
    assert.match(html, /<option value="standard">Standard<\/option>/);
    assert.match(html, /<option value="preset-1" selected>Dark<\/option>/);
    assert.match(html, /<hr><option value="::save">Save as Preset…<\/option>/);
    assert.match(html, /<option value="::rename">Rename “Dark”…<\/option>/);
    assert.match(
      html,
      /<option value="::delete">Delete “Dark”<\/option><\/select>$/,
    );
    assert.deepEqual(PRESET_ACTIONS, {
      save: "::save",
      rename: "::rename",
      delete: "::delete",
    });
  });

  it("say Custom values where none matches, and offer no renaming of the standard values", () => {
    const standard = presetSelectHtml(layer(), WITH_DARK, text);
    assert.match(standard, /<option value="standard" selected>Standard/);
    assert.doesNotMatch(standard, /::rename|::delete/);
    const custom = presetSelectHtml(
      layer({ laser: { power: 99, speed: 300, passes: 1 } }),
      WITH_DARK,
      text,
    );
    assert.match(
      custom,
      /<option value="" selected disabled>Custom values<\/option>/,
    );
    // A layer without values keeps none to save.
    const bare = presetSelectHtml(layer({ laser: undefined }), WITH_DARK, text);
    assert.match(bare, /Custom values/);
    assert.doesNotMatch(bare, /<hr>|::save/);
    // Nothing for a process of no presets on a layer of no values.
    assert.equal(
      presetSelectHtml(
        layer({ process: "cut", laser: undefined }),
        {
          ...PLYWOOD,
          laser: {},
        },
        text,
      ),
      "",
    );
  });

  it("show on each layer of a process of the material of the drawing", () => {
    const document = {
      ...welcomeDocument(),
      material: { id: "plywood-3", name: "Birch plywood 3 mm" },
    };
    const rows = layerRows(document, text, undefined, [WITH_DARK]);
    assert.equal(rows.match(/data-act="preset"/g)?.length, 2);
    // Not where the library lacks the material, nor on a layer of no process.
    assert.doesNotMatch(
      layerRows(document, text, undefined, []),
      /data-act="preset"/,
    );
    assert.doesNotMatch(
      layerRows(welcomeDocument(), text),
      /data-act="preset"/,
    );
    const none = {
      ...document,
      layers: document.layers.map((each) => ({
        ...each,
        process: "none" as const,
      })),
    };
    assert.doesNotMatch(
      layerRows(none, text, undefined, [WITH_DARK]),
      /data-act="preset"/,
    );
  });
});

describe("the sheet of the materials", () => {
  it("has the list, the details and its buttons", () => {
    const html = materialsSheetHtml("de");
    for (const words of [
      'role="listbox" aria-label="Die Materialien der Sammlung"',
      'data-materials-act="new"',
      "Neues Material",
      'data-materials-act="delete">Löschen',
      'data-materials-act="restore">Standard wiederherstellen',
      'data-materials-act="done">Fertig',
      'class="materials-detail"',
    ]) {
      assert.ok(html.includes(words), words);
    }
  });

  it("lists the materials with their thickness, the one shown chosen", () => {
    const view = libraryView({
      materials: [
        { ...PLYWOOD, thickness: 3.25 },
        { ...PLYWOOD, id: "own-cork", name: { en: "Cork", de: "Kork" } },
      ],
      hidden: [],
    });
    const html = materialListHtml(view, "own-cork", "de");
    assert.match(html, /data-material="plywood-3" aria-selected="false"/);
    assert.match(html, /3,25 mm/);
    assert.match(html, /title="Von Promptline, geändert">●/);
    assert.match(
      html,
      /data-material="own-cork" aria-selected="true" title="Kork"/,
    );
    assert.match(html, /title="Eigenes Material">●/);
    // Promptline's as they came have no mark.
    const plain = materialListHtml(
      libraryView({ materials: [], hidden: [] }),
      null,
      "en",
    );
    assert.doesNotMatch(plain, /●/);
    assert.doesNotMatch(plain, /aria-selected="true"/);
  });

  it("shows the details of a material with each process and its example photos", () => {
    const material = listed(
      {
        ...WITH_DARK,
        samples: [
          sample("sample-1", "bed", "2026-12-08T10:00:00.000Z"),
          sample("sample-2", "file", "not a date"),
        ],
      },
      "edited",
    );
    const html = materialDetailHtml(material, "de", true);
    for (const words of [
      'name="name" value="Birkensperrholz 3 mm"',
      'name="thickness" value="3"',
      'name="kerf" value="0,15"',
      "Von Promptline, geändert",
      "<span>Schneiden</span>",
      "<span>Ritzen</span>",
      "<span>Gravieren</span>",
      "<span>Raster</span>",
      'name="cut:standard:power" value="60"',
      'name="engrave-vector:preset-1:name" value="Dark"',
      'name="engrave-vector:preset-1:power" value="35"',
      'aria-label="Leistung von Dark"',
      'data-preset-delete="engrave-vector:preset-1" aria-label="Dark löschen"',
      'data-preset-add="cut"',
      "Bettfoto vom 8.12.2026",
      "Bilddatei vom not a date",
      'data-sample-delete="sample-2"',
      'data-materials-act="sample-bed" title="Nimmt die Auswahl',
    ]) {
      assert.ok(html.includes(words), words);
    }
    assert.doesNotMatch(html, /sample-bed"[^>]*disabled/);
    assert.doesNotMatch(html, /Noch keine Beispielfotos/);
  });

  it("offers a photo of the bed only where the drawing has one, and no more than it keeps", () => {
    const { kerf: _kerf, ...noKerf } = PLYWOOD;
    const own = listed({ ...noKerf, laser: {} });
    const html = materialDetailHtml(own, "en", false);
    assert.match(html, /name="kerf" value="" placeholder/);
    assert.match(html, /name="cut:standard:power" value=""/);
    assert.match(html, /No example photos yet\./);
    assert.match(
      html,
      /sample-bed" title="Take a photo of the bed with the X1 first" disabled/,
    );
    assert.doesNotMatch(html, /sample-file"[^>]*disabled/);
    const full = listed({
      ...PLYWOOD,
      samples: Array.from({ length: MAX_SAMPLES }, (_, at) =>
        sample(`sample-${at}`, "bed", "2026-12-08T10:00:00.000Z"),
      ),
      presets: {
        cut: Array.from({ length: MAX_PRESETS }, (_, at) => ({
          ...DARK,
          id: `preset-${at}`,
          name: `P ${at}`,
        })),
      },
    });
    const crowded = materialDetailHtml(full, "en", true);
    assert.match(crowded, /sample-bed"[^>]*disabled/);
    assert.match(crowded, /sample-file"[^>]*disabled/);
    assert.match(crowded, /data-preset-add="cut" disabled/);
  });

  it("names a new preset by a number that no other of the process has", () => {
    const first = presetAdded(PLYWOOD, "engrave-vector", "de");
    assert.deepEqual(first.presets?.["engrave-vector"], [
      {
        id: "preset-1",
        name: "Preset 1",
        laser: PLYWOOD.laser["engrave-vector"],
      },
    ]);
    const second = presetAdded(first, "engrave-vector", "de");
    assert.deepEqual(
      second.presets?.["engrave-vector"]?.map((each) => [each.id, each.name]),
      [
        ["preset-1", "Preset 1"],
        ["preset-2", "Preset 2"],
      ],
    );
    // Without standard values, from the last preset, else from plain ones.
    const bare = { ...PLYWOOD, laser: {} };
    const plain = presetAdded(bare, "cut", "en");
    assert.deepEqual(plain.presets?.cut?.[0]?.laser, {
      power: 50,
      speed: 100,
      passes: 1,
    });
    const again = presetAdded(
      { ...bare, presets: { cut: [DARK] } },
      "cut",
      "en",
    );
    assert.deepEqual(again.presets?.cut?.[1]?.laser, DARK.laser);
  });

  it("has a small sheet that names a preset", () => {
    const html = presetSheetHtml(
      {
        title: "presets.saveTitle",
        detail: "Birch · Engrave: 35 %",
        name: "Dark <1>",
        button: "presets.saveButton",
      },
      "de",
    );
    assert.match(html, /<h2 id="preset-title">Als Preset speichern<\/h2>/);
    assert.match(html, /Birch · Engrave: 35 %/);
    assert.match(html, /value="Dark &lt;1&gt;" placeholder="Dunkel"/);
    assert.match(html, /Abbrechen.*Speichern/);
  });

  it("knows which names a preset may take", () => {
    assert.equal(
      presetNameFree(WITH_DARK, "engrave-vector", " Light ", null),
      true,
    );
    assert.equal(presetNameFree(WITH_DARK, "engrave-vector", " ", null), false);
    assert.equal(
      presetNameFree(WITH_DARK, "engrave-vector", "STANDARD", null),
      false,
    );
    // Keeping values under a name it has changes that preset.
    assert.equal(
      presetNameFree(WITH_DARK, "engrave-vector", "dark", null),
      true,
    );
    assert.equal(
      presetNameFree(WITH_DARK, "engrave-vector", "dark", "preset-1"),
      true,
    );
    assert.equal(
      presetNameFree(WITH_DARK, "engrave-vector", "dark", "preset-2"),
      false,
    );
    assert.equal(presetNameFree(PLYWOOD, "cut", "dark", "preset-2"), true);
  });
});

describe("the fields of the details", () => {
  /** The fields of a material as its details show them. */
  function fields(material: Material, locale: "en" | "de" = "en") {
    const values: Record<string, string> = {};
    for (const [, name, value] of materialDetailHtml(
      listed(material),
      locale,
      false,
    ).matchAll(/<input class="[^"]*" name="([^"]+)" value="([^"]*)"/g)) {
      values[name as string] = value as string;
    }
    return values;
  }

  it("give the material back as it was where nothing changed", () => {
    assert.deepEqual(sheetMaterial(WITH_DARK, fields(WITH_DARK), "en"), {
      material: WITH_DARK,
    });
    assert.deepEqual(sheetMaterial(WITH_DARK, fields(WITH_DARK, "de"), "de"), {
      material: WITH_DARK,
    });
  });

  it("take a new name for both languages, the thickness and the kerf with a comma", () => {
    const read = sheetMaterial(
      WITH_DARK,
      { ...fields(WITH_DARK), name: "  Oak  ", thickness: "4,5", kerf: "" },
      "en",
    );
    assert.ok("material" in read);
    assert.deepEqual(read.material.name, { en: "Oak", de: "Oak" });
    assert.equal(read.material.thickness, 4.5);
    assert.equal("kerf" in read.material, false);
  });

  it("take values of a process, the speed and the passes as a layer takes them", () => {
    const values = {
      ...fields(PLYWOOD),
      "score:standard:power": "",
      "score:standard:speed": "",
      "score:standard:passes": "",
      "engrave-vector:standard:power": "22",
      "engrave-vector:standard:speed": "",
      "engrave-vector:standard:passes": "",
    };
    const read = sheetMaterial(PLYWOOD, values, "en");
    assert.ok("material" in read);
    assert.equal(read.material.laser.score, undefined);
    assert.deepEqual(read.material.laser["engrave-vector"], {
      power: 22,
      speed: 100,
      passes: 1,
    });
  });

  it("change the user's presets by their fields, and keep one that came since", () => {
    const values = {
      ...fields(WITH_DARK),
      "engrave-vector:preset-1:name": " Darker ",
      "engrave-vector:preset-1:power": "45",
    };
    const later = { id: "preset-2", name: "Later", laser: DARK.laser };
    const material = {
      ...WITH_DARK,
      presets: { "engrave-vector": [DARK, later] },
    };
    const read = sheetMaterial(material, values, "en");
    assert.ok("material" in read);
    assert.deepEqual(read.material.presets?.["engrave-vector"], [
      { ...DARK, name: "Darker", laser: { ...DARK.laser, power: 45 } },
      later,
    ]);
  });

  it("say which field is wrong", () => {
    const right = fields(WITH_DARK);
    const refused = (changes: Record<string, string>) =>
      sheetMaterial(WITH_DARK, { ...right, ...changes }, "en");
    assert.deepEqual(refused({ name: " " }), {
      refused: "materials.refused.name",
      field: "name",
    });
    for (const thickness of ["", "0", "61", "abc"]) {
      assert.deepEqual(refused({ thickness }), {
        refused: "materials.refused.thickness",
        field: "thickness",
      });
    }
    for (const kerf of ["-1", "3", "x"]) {
      assert.deepEqual(refused({ kerf }), {
        refused: "materials.refused.kerf",
        field: "kerf",
      });
    }
    assert.deepEqual(refused({ "cut:standard:power": "" }), {
      refused: "refused.laser",
      field: "cut:standard",
    });
    assert.deepEqual(refused({ "cut:standard:speed": "fast" }), {
      refused: "refused.laser",
      field: "cut:standard",
    });
    assert.deepEqual(refused({ "cut:standard:passes": "x" }), {
      refused: "refused.laser",
      field: "cut:standard",
    });
    for (const name of [" ", "Standard"]) {
      assert.deepEqual(refused({ "engrave-vector:preset-1:name": name }), {
        refused: "materials.refused.presetName",
        field: "engrave-vector:preset-1:name",
      });
    }
    for (const changes of [
      {
        "engrave-vector:preset-1:power": "",
        "engrave-vector:preset-1:speed": "",
        "engrave-vector:preset-1:passes": "",
      },
      { "engrave-vector:preset-1:power": "500" },
    ]) {
      assert.deepEqual(refused(changes), {
        refused: "refused.laser",
        field: "engrave-vector:preset-1:power",
      });
    }
    // Fields that are not there are empty.
    assert.deepEqual(sheetMaterial(WITH_DARK, {}, "en"), {
      refused: "materials.refused.name",
      field: "name",
    });
  });
});
