import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  layerRows,
  PRESET_ACTIONS,
  presetSelectHtml,
} from "../src/renderer/layers.ts";
import {
  deletedMaterialsHtml,
  materialDetailHtml,
  materialListHtml,
  materialStep,
  materialsSheetHtml,
  presetAdded,
  presetNameFree,
  presetSheetHtml,
  sheetMaterial,
} from "../src/renderer/materials-sheet.ts";
import { laserText } from "../src/shared/document/laser-text.ts";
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
      'role="listbox" aria-label="Die Materialien der Bibliothek"',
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

  it("lists Promptline's materials that were deleted, each with a way back", () => {
    const deleted = (hidden: readonly string[], locale: "en" | "de") =>
      deletedMaterialsHtml(libraryView({ materials: [], hidden }), locale);
    assert.equal(deleted([], "en"), "");
    const html = deleted(["acrylic-3", "slate"], "de");
    assert.match(html, /Gelöscht von Promptline/);
    assert.match(
      html,
      /data-material-back="acrylic-3" aria-label="Acrylglas gegossen 3 mm zurückholen"/,
    );
    assert.match(html, /data-material-back="slate"/);
    assert.match(deleted(["slate"], "en"), /title="Bring Slate back"/);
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
    // The Tab key stops at the list once: at the one chosen, else at the first.
    for (const [list, id] of [
      [html, "own-cork"],
      [plain, "plywood-3"],
    ] as const) {
      assert.deepEqual(
        [...list.matchAll(/data-material="([^"]+)"[^>]*tabindex="0"/g)].map(
          (match) => match[1],
        ),
        [id],
      );
    }
    assert.equal(
      materialListHtml(
        { materials: [], deleted: [], restorable: false } as never,
        null,
        "en",
      ),
      "",
    );
  });

  it("goes through the list by the arrow keys, Home and End, and stays at its ends", () => {
    assert.equal(materialStep("ArrowDown", 0, 3), 1);
    assert.equal(materialStep("ArrowUp", 2, 3), 1);
    assert.equal(materialStep("Home", 2, 3), 0);
    assert.equal(materialStep("End", 0, 3), 2);
    assert.equal(materialStep("ArrowDown", 2, 3), null);
    assert.equal(materialStep("ArrowUp", 0, 3), null);
    assert.equal(materialStep("Home", -1, 3), null);
    assert.equal(materialStep("a", 0, 3), null);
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
      "<span>Rastergravur</span>",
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
        module: "55@co2",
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
    assert.equal(again.presets?.cut?.[1]?.module, "55@co2");
    // The values of a preset of the diode stay for the diode.
    const diode = presetAdded(
      { ...bare, presets: { cut: [{ ...DARK, module: "20@blue" }] } },
      "cut",
      "en",
    );
    assert.equal(diode.presets?.cut?.[1]?.module, "20@blue");
  });

  it("names the module of a preset that isn't for the CO2, and lets two modules share a name", () => {
    const both: Material = {
      ...PLYWOOD,
      presets: {
        "engrave-vector": [
          { ...DARK, module: "55@co2" },
          { ...DARK, id: "preset-2", module: "20@blue" },
        ],
      },
    };
    const html = materialDetailHtml(listed(both), "en", false);
    assert.deepEqual(
      [...html.matchAll(/material-preset-module">([^<]+)</g)].map(
        ([, name]) => name,
      ),
      ["Diode 20 W"],
    );
    const values = (names: [string, string]) =>
      Object.fromEntries([
        ["name", PLYWOOD.name.en],
        ["thickness", "3"],
        ["kerf", "0.15"],
        ...["preset-1", "preset-2"].flatMap((id, at) => [
          [`engrave-vector:${id}:name`, names[at]],
          [`engrave-vector:${id}:power`, "35"],
          [`engrave-vector:${id}:speed`, "300"],
          [`engrave-vector:${id}:passes`, "1"],
        ]),
      ]) as Record<string, string>;
    const read = sheetMaterial(both, values(["Dark", "Dark"]), "en");
    assert.ok("material" in read);
    assert.deepEqual(
      read.material.presets?.["engrave-vector"]?.map((each) => each.module),
      ["55@co2", "20@blue"],
    );
    assert.ok(
      "refused" in sheetMaterial(both, values(["Dark", "standard"]), "en"),
    );
    // Two of one module don't.
    const one: Material = {
      ...both,
      presets: {
        "engrave-vector": (both.presets?.["engrave-vector"] ?? []).map(
          (preset) => ({ ...preset, module: "55@co2" as const }),
        ),
      },
    };
    assert.deepEqual(sheetMaterial(one, values(["Dark", "dark"]), "en"), {
      refused: "materials.refused.presetName",
      field: "engrave-vector:preset-2:name",
    });
    // A layer of the diode offers its own alone.
    const select = presetSelectHtml(
      layer({ laser: DARK.laser, module: "20@blue" }),
      both,
      textOf("en"),
    );
    assert.ok(select.includes('value="preset-2" selected'));
    assert.ok(!select.includes('value="preset-1"'));
    assert.equal(
      presetNameFree(both, "engrave-vector", "dark", "preset-2"),
      true,
    );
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

  it("says what a preset keeps of the laser, as the panel of its module shows it", () => {
    const photo = {
      power: 12.5,
      speed: 100,
      passes: 1,
      lines: 140,
      dpi: 300,
      dot: 200,
      beam: "swing" as const,
    };
    assert.equal(
      laserText(photo, "engrave-raster", "20@blue", "de"),
      "Schwingend, 12,5 %, 200 µs, 300 DPI, 1×",
    );
    assert.equal(
      laserText(photo, "engrave-raster", "55@co2", "en"),
      "12.5 %, 100 mm/s, 140/cm, 1×",
    );
    // Values that the layer leaves to xTool Studio say nothing.
    const plain = { power: 20, speed: 300, passes: 2 };
    assert.equal(
      laserText(plain, "engrave-vector", "20@blue", "en"),
      "20 %, 300 mm/s, 2×",
    );
    assert.equal(laserText(plain, "cut", "55@co2", "en"), "20 %, 300 mm/s, 2×");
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

  it("take a price per sheet with its size, per m² or per piece, or none", () => {
    const priced = (values: Record<string, string>, material = PLYWOOD) =>
      sheetMaterial(material, { ...fields(material, "de"), ...values }, "de");
    assert.deepEqual(
      priced({
        "price-per": "sheet",
        "price-amount": "12,5",
        "price-width": "600",
        "price-height": "300",
      }),
      {
        material: {
          ...PLYWOOD,
          price: { per: "sheet", amount: 12.5, width: 600, height: 300 },
        },
      },
    );
    assert.deepEqual(priced({ "price-per": "m2", "price-amount": "40" }), {
      material: { ...PLYWOOD, price: { per: "m2", amount: 40 } },
    });
    const slate: Material = {
      ...PLYWOOD,
      price: { per: "piece", amount: 2.5 },
    };
    // None takes the price away; a price that came after the fields were drawn stays.
    assert.deepEqual(priced({ "price-per": "" }, slate), { material: PLYWOOD });
    assert.deepEqual(priced({}, slate), { material: slate });
    assert.deepEqual(priced({ "price-per": "m2", "price-amount": "" }), {
      refused: "materials.refused.price",
      field: "price-amount",
    });
    assert.deepEqual(
      priced({ "price-per": "sheet", "price-amount": "9", "price-width": "" }),
      { refused: "materials.refused.price", field: "price-width" },
    );
    assert.deepEqual(
      priced({
        "price-per": "sheet",
        "price-amount": "9",
        "price-width": "600",
        "price-height": "0",
      }),
      { refused: "materials.refused.price", field: "price-height" },
    );
    // An amount that is for nothing yet isn't thrown away without a word.
    assert.deepEqual(priced({ "price-per": "", "price-amount": "12,5" }), {
      refused: "materials.refused.priceFor",
      field: "price-per",
    });
  });

  it("show the price of a material in its fields", () => {
    const html = materialDetailHtml(
      listed({
        ...PLYWOOD,
        price: { per: "sheet", amount: 12.5, width: 600, height: 300 },
      }),
      "de",
      false,
    );
    assert.match(html, /name="price-amount" value="12,5"/);
    assert.match(html, /<option value="sheet" selected>Je Platte<\/option>/);
    assert.match(html, /name="price-width" value="600"/);
    assert.match(html, /name="price-height" value="300"/);
    const none = materialDetailHtml(listed(PLYWOOD), "en", false);
    assert.match(none, /<option value="" selected>No price<\/option>/);
    assert.match(none, /name="price-amount" value=""/);
    assert.match(none, /name="price-width" value=""/);
    const m2 = materialDetailHtml(
      listed({ ...PLYWOOD, price: { per: "m2", amount: 40 } }),
      "en",
      false,
    );
    assert.match(m2, /<option value="m2" selected>Per m²<\/option>/);
    assert.match(m2, /name="price-width" value=""/);
  });

  it("give the material back as it was where nothing changed", () => {
    assert.deepEqual(sheetMaterial(WITH_DARK, fields(WITH_DARK), "en"), {
      material: WITH_DARK,
    });
    assert.deepEqual(sheetMaterial(WITH_DARK, fields(WITH_DARK, "de"), "de"), {
      material: WITH_DARK,
    });
  });

  it("keep the numbers that they show rounded while the user types another", () => {
    const fine: Material = {
      ...PLYWOOD,
      thickness: 1.5875,
      kerf: 0.1524,
      laser: { cut: { power: 33.3333, speed: 12.3456, passes: 2 } },
      presets: {
        cut: [
          { ...DARK, laser: { power: 66.6667, speed: 7.77777, passes: 1 } },
        ],
      },
    };
    const values: Record<string, string> = {
      ...fields(fine, "de"),
      name: "Furnier",
    };
    assert.equal(values.thickness, "1,588");
    assert.deepEqual(sheetMaterial(fine, values, "de"), {
      material: { ...fine, name: { en: "Furnier", de: "Furnier" } },
    });
    const priced: Material = {
      ...fine,
      price: { per: "sheet", amount: 12.5, width: 304.8125, height: 609.6004 },
    };
    assert.deepEqual(
      sheetMaterial(
        priced,
        { ...fields(priced, "de"), "price-per": "sheet", kerf: "0,2" },
        "de",
      ),
      { material: { ...priced, kerf: 0.2, kerfMeasured: true } },
    );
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
    // A kerf typed in is the user's, no longer an estimate; one that stays is as it was.
    assert.equal(read.material.kerfMeasured, true);
    const typed = sheetMaterial(
      WITH_DARK,
      { ...fields(WITH_DARK), kerf: "0,12" },
      "en",
    );
    assert.ok("material" in typed);
    assert.deepEqual(
      [typed.material.kerf, typed.material.kerfMeasured],
      [0.12, true],
    );
    assert.equal(
      "kerfMeasured" in
        (
          sheetMaterial(WITH_DARK, fields(WITH_DARK), "en") as never as {
            material: object;
          }
        ).material,
      false,
    );
    const measured = { ...WITH_DARK, kerfMeasured: true as const };
    assert.deepEqual(sheetMaterial(measured, fields(measured), "en"), {
      material: measured,
    });
    // A material without a kerf keeps none, as nothing was typed.
    const { kerf: _none, ...uncut } = WITH_DARK;
    assert.deepEqual(sheetMaterial(uncut, fields(uncut), "en"), {
      material: uncut,
    });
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

  it("keep what they don't show: the lines, the dots and the beam of each value", () => {
    const photo = {
      id: "preset-1",
      name: "Photo",
      laser: {
        power: 30,
        speed: 100,
        passes: 1,
        dpi: 300,
        dot: 200,
        beam: "swing" as const,
      },
    };
    const area = { power: 55, speed: 550, passes: 1, lines: 140 };
    const material: Material = {
      ...PLYWOOD,
      laser: { ...PLYWOOD.laser, "engrave-vector": area },
      presets: { "engrave-raster": [photo] },
    };
    // Another thickness leaves every value of the laser as it was.
    assert.deepEqual(
      sheetMaterial(material, { ...fields(material), thickness: "4" }, "en"),
      { material: { ...material, thickness: 4 } },
    );
    // Another power changes the power alone.
    const read = sheetMaterial(
      material,
      {
        ...fields(material),
        "engrave-vector:standard:power": "60",
        "engrave-raster:preset-1:power": "35",
      },
      "en",
    );
    assert.ok("material" in read);
    assert.deepEqual(read.material.laser["engrave-vector"], {
      ...area,
      power: 60,
    });
    assert.deepEqual(read.material.presets?.["engrave-raster"], [
      { ...photo, laser: { ...photo.laser, power: 35 } },
    ]);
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
    for (const [field, value] of [
      ["cut:standard:power", ""],
      ["cut:standard:speed", "fast"],
      ["cut:standard:passes", "x"],
      ["engrave-vector:preset-1:speed", "0"],
    ] as const) {
      // The field that the page marks is one that the sheet has.
      assert.ok(field in right);
      assert.deepEqual(refused({ [field]: value }), {
        refused: "refused.laser",
        field,
      });
    }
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
