import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  builtIn,
  chosenMaterial,
  EMPTY_LIBRARY,
  freeName,
  libraryFrom,
  libraryMaterials,
  libraryView,
  MAX_OWN_MATERIALS,
  MAX_PRESETS,
  MAX_SAMPLES,
  matchingPreset,
  materialFrom,
  materialName,
  materialPriceFrom,
  newMaterial,
  newMaterialId,
  ownPresetNamed,
  presetEdit,
  presetName,
  presetNamed,
  presetsOf,
  renamedPreset,
  restoredLibrary,
  shownMaterial,
  surfaceFrom,
  withMaterial,
  withMaterialValues,
  withoutMaterial,
  withoutPreset,
  withoutSample,
  withPreset,
  withSample,
} from "../src/shared/document/material-library.ts";
import {
  DEFAULT_MODULES,
  type LaserModule,
  MATERIALS,
  type Material,
  type Sample,
} from "../src/shared/document/materials.ts";
import type {
  Document,
  DocumentMaterial,
  Group,
  Layer,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import { germanRefusal } from "./refused.ts";

const PLYWOOD = MATERIALS[0] as Material;
const THUMBNAIL = "data:image/png;base64,iVBORw0KGgo=";
const SURFACE = { hue: 40, chroma: 0.2, lightness: 0.7, texture: 4 };

/** A material of the user's own, of cork, with values for engraving alone. */
function cork(overrides: Partial<Material> = {}): Material {
  return {
    id: "own-cork",
    name: { en: "Cork 3 mm", de: "Kork 3 mm" },
    thickness: 3,
    laser: { "engrave-vector": { power: 15, speed: 250, passes: 1 } },
    ...overrides,
  };
}

function sample(id: string, overrides: Partial<Sample> = {}): Sample {
  return {
    id,
    surface: SURFACE,
    source: "bed",
    thumbnail: THUMBNAIL,
    taken: "2026-12-08T10:00:00.000Z",
    ...overrides,
  };
}

describe("the library of materials", () => {
  it("tells Promptline's materials from the user's own", () => {
    assert.equal(builtIn("plywood-3"), true);
    assert.equal(builtIn("own-cork"), false);
  });

  it("tidies the names that the user types", () => {
    assert.equal(materialName("  Oak   4 mm "), "Oak 4 mm");
    assert.equal(materialName("x".repeat(80)).length, 60);
    assert.equal(presetName("  Very   dark "), "Very dark");
    assert.equal(presetName(" ".repeat(5)), "");
  });

  it("reads how a material looks only where every number is right", () => {
    assert.deepEqual(surfaceFrom({ ...SURFACE, extra: 1 }), SURFACE);
    assert.equal(surfaceFrom({ ...SURFACE, hue: 400 }), null);
    assert.equal(surfaceFrom({ ...SURFACE, texture: Number.NaN }), null);
    assert.equal(surfaceFrom(null), null);
  });

  it("reads a material leniently: wrong parts go and the rest stays", () => {
    const read = materialFrom({
      id: "own-cork",
      name: "  Cork   3 mm ",
      thickness: 3,
      kerf: 0.1,
      laser: {
        cut: { power: 40, speed: 20, passes: 1 },
        score: { power: 0, speed: 20, passes: 1 },
        "print-and-cut": { power: 40, speed: 20, passes: 1 },
      },
      presets: {
        cut: [
          {
            id: "preset-1",
            name: "Deep",
            laser: { power: 60, speed: 10, passes: 2 },
            kerf: 0.2,
          },
          {
            id: "preset-2",
            name: "deep",
            laser: { power: 60, speed: 10, passes: 1 },
          },
          {
            id: "preset-1",
            name: "Again",
            laser: { power: 60, speed: 10, passes: 1 },
          },
          {
            id: "standard",
            name: "Standard",
            laser: { power: 60, speed: 10, passes: 1 },
          },
          {
            id: "Wrong Id",
            name: "Wrong",
            laser: { power: 60, speed: 10, passes: 1 },
          },
          { id: 7, name: "Number", laser: { power: 60, speed: 10, passes: 1 } },
          {
            id: "preset-3",
            name: " ",
            laser: { power: 60, speed: 10, passes: 1 },
          },
          { id: "preset-4", name: "No laser" },
          null,
        ],
        "engrave-vector": [
          {
            id: "preset-5",
            name: "Dark",
            laser: { power: 30, speed: 200, passes: 1 },
            kerf: 0.2,
          },
        ],
        score: "not a list",
      },
      samples: [
        sample("sample-1"),
        sample("sample-1"),
        null,
        sample("sample-2", { source: "file" }),
        { ...sample("sample-3"), surface: { hue: 1 } },
        { ...sample("sample-4"), source: "phone" },
        { ...sample("sample-5"), thumbnail: "https://example.com/x.png" },
        {
          ...sample("sample-6"),
          thumbnail: `data:image/png;base64,${"A".repeat(60_000)}`,
        },
        { ...sample("sample-7"), thumbnail: 7 },
        { ...sample("sample-8"), taken: 7 },
        { ...sample("sample-9"), taken: "x".repeat(41) },
        { ...sample("sample-10"), id: "Wrong" },
        { ...sample("sample-11"), id: 7 },
      ],
    });
    assert.deepEqual(read, {
      id: "own-cork",
      name: { en: "Cork 3 mm", de: "Cork 3 mm" },
      thickness: 3,
      laser: { cut: { power: 40, speed: 20, passes: 1 } },
      kerf: 0.1,
      presets: {
        cut: [
          {
            id: "preset-1",
            name: "Deep",
            laser: { power: 60, speed: 10, passes: 2 },
            kerf: 0.2,
          },
        ],
        // Only a cut keeps a kerf.
        "engrave-vector": [
          {
            id: "preset-5",
            name: "Dark",
            laser: { power: 30, speed: 200, passes: 1 },
          },
        ],
      },
      samples: [sample("sample-1"), sample("sample-2", { source: "file" })],
    });
  });

  it("keeps presets of which one has the name that is the id of another", () => {
    const laser = { power: 10, speed: 20, passes: 1 };
    const presets = [
      { id: "preset-1", name: "Preset-2", laser },
      { id: "preset-2", name: "Dark", laser },
    ];
    const read = materialFrom({
      id: "own-cork",
      name: "Cork",
      thickness: 3,
      laser: {},
      // The third has the name of the second, in another case.
      presets: { cut: [...presets, { ...presets[1], id: "x", name: "DARK" }] },
    });
    assert.deepEqual(read?.presets?.cut, presets);
  });

  it("keeps a material without presets, samples or kerf as small as it is", () => {
    assert.deepEqual(
      materialFrom({
        id: "own-felt",
        name: { en: "Felt", de: "Filz" },
        thickness: 2,
        kerf: 5,
      }),
      {
        id: "own-felt",
        name: { en: "Felt", de: "Filz" },
        thickness: 2,
        laser: {},
      },
    );
  });

  it("reads the price of a material by the sheet of its size, the m² or the piece, to a cent", () => {
    assert.deepEqual(
      materialPriceFrom({
        per: "sheet",
        amount: 12.346,
        width: 600,
        height: 300,
      }),
      { per: "sheet", amount: 12.35, width: 600, height: 300 },
    );
    // A size goes with a sheet alone.
    assert.deepEqual(materialPriceFrom({ per: "m2", amount: 40, width: 600 }), {
      per: "m2",
      amount: 40,
    });
    assert.deepEqual(materialPriceFrom({ per: "piece", amount: 2.5 }), {
      per: "piece",
      amount: 2.5,
    });
    for (const wrong of [
      null,
      "6 €",
      { per: "box", amount: 6 },
      { per: "m2", amount: 0 },
      { per: "m2", amount: 100_001 },
      { per: "m2", amount: "6" },
      { per: "sheet", amount: 6, width: 600 },
      { per: "sheet", amount: 6, width: 0, height: 300 },
      { per: "sheet", amount: 6, width: 600, height: 10_001 },
    ]) {
      assert.equal(materialPriceFrom(wrong), null, JSON.stringify(wrong));
    }
    // A material keeps its price, and loses a wrong one.
    const felt = { id: "own-felt", name: "Felt", thickness: 2, laser: {} };
    assert.deepEqual(
      materialFrom({ ...felt, price: { per: "m2", amount: 18 } })?.price,
      { per: "m2", amount: 18 },
    );
    assert.equal(
      materialFrom({ ...felt, price: { per: "m2", amount: -1 } })?.price,
      undefined,
    );
  });

  it("refuses a material whose id, name or thickness is wrong", () => {
    const right = { id: "own-felt", name: "Felt", thickness: 2, laser: {} };
    assert.notEqual(materialFrom(right), null);
    for (const wrong of [
      { ...right, id: "Felt" },
      { ...right, id: 7 },
      { ...right, name: " " },
      { ...right, name: { en: "Felt" } },
      { ...right, name: { en: "Felt", de: 7 } },
      { ...right, name: 7 },
      { ...right, thickness: 0 },
      { ...right, thickness: 61 },
      { ...right, thickness: "2" },
    ]) {
      assert.equal(materialFrom(wrong), null, JSON.stringify(wrong));
    }
    assert.equal(materialFrom(null), null);
  });

  it("reads the file of a library leniently", () => {
    const edited = { ...PLYWOOD, thickness: 3.2 };
    const stored = libraryFrom({
      materials: [cork(), cork(), edited, { id: "Broken" }, MATERIALS[1]],
      hidden: ["plywood-6", "plywood-6", "own-cork", 7, "nothing"],
    });
    // The edit of a material that is also deleted stays deleted.
    assert.deepEqual(stored, {
      materials: [cork(), edited],
      hidden: ["plywood-6"],
    });
    assert.deepEqual(libraryFrom(null), EMPTY_LIBRARY);
    assert.deepEqual(
      libraryFrom({ materials: "x", hidden: "y" }),
      EMPTY_LIBRARY,
    );
  });

  it("keeps at most so many of the user's own materials", () => {
    const many = Array.from({ length: MAX_OWN_MATERIALS + 5 }, (_, at) =>
      cork({ id: `own-${at}`, name: { en: `M ${at}`, de: `M ${at}` } }),
    );
    const stored = libraryFrom({ materials: [...many, PLYWOOD] });
    assert.equal(stored.materials.length, MAX_OWN_MATERIALS + 1);
    assert.throws(
      () => withMaterial(stored, cork({ id: "own-more" })),
      /at most 200 materials/,
    );
    // An edit of one of Promptline's and of one that is there is no new one.
    withMaterial(stored, { ...(MATERIALS[2] as Material), thickness: 3.1 });
    withMaterial(stored, cork({ id: "own-0" }));
  });

  it("lists Promptline's materials as edited, without those deleted, then the user's own", () => {
    const edited = { ...PLYWOOD, thickness: 3.2 };
    const stored = { materials: [cork(), edited], hidden: ["slate"] };
    const listed = libraryMaterials(stored);
    assert.equal(listed[0], edited);
    assert.equal(listed.at(-1), stored.materials[0]);
    assert.equal(
      listed.some((each) => each.id === "slate"),
      false,
    );
    assert.equal(listed.length, MATERIALS.length);
    const view = libraryView(stored);
    assert.deepEqual(
      view.materials
        .map((each) => each.origin)
        .filter((each) => each !== "built-in"),
      ["edited", "own"],
    );
    assert.equal(view.restorable, true);
    assert.deepEqual(view.deleted, [
      { id: "slate", name: { en: "Slate", de: "Schiefer" } },
    ]);
    assert.equal(
      libraryView({ materials: [], hidden: ["slate"] }).restorable,
      true,
    );
    assert.equal(
      libraryView({ materials: [cork()], hidden: [] }).restorable,
      false,
    );
  });

  it("edits, deletes and restores materials", () => {
    let stored = withMaterial(EMPTY_LIBRARY, cork());
    stored = withMaterial(stored, cork({ thickness: 4 }));
    assert.deepEqual(stored.materials, [cork({ thickness: 4 })]);
    // Deleting one of Promptline's hides it; editing it brings it back.
    stored = withoutMaterial(stored, "slate");
    stored = withoutMaterial(stored, "slate");
    assert.deepEqual(stored.hidden, ["slate"]);
    const slate = MATERIALS.find((each) => each.id === "slate") as Material;
    stored = withMaterial(stored, { ...slate, thickness: 6 });
    assert.deepEqual(stored.hidden, []);
    stored = withoutMaterial(stored, "own-cork");
    stored = withoutMaterial(stored, "plywood-6");
    assert.deepEqual(stored, {
      materials: [{ ...slate, thickness: 6 }],
      hidden: ["plywood-6"],
    });
    stored = withMaterial(stored, cork());
    // One alone: every other stays deleted or changed, and the user's own stay his.
    stored = withoutMaterial(stored, "acrylic-3");
    assert.deepEqual(restoredLibrary(stored, ["plywood-6", "own-cork"]), {
      ...stored,
      hidden: ["acrylic-3"],
    });
    assert.deepEqual(restoredLibrary(stored, ["slate"]), {
      materials: [cork()],
      hidden: ["plywood-6", "acrylic-3"],
    });
    assert.deepEqual(restoredLibrary(stored), {
      materials: [cork()],
      hidden: [],
    });
  });

  it("makes ids of new materials from their names", () => {
    assert.equal(
      newMaterialId("Eiche geölt 4 mm", []),
      "own-eiche-geoelt-4-mm",
    );
    assert.equal(newMaterialId("Größe Übung", []), "own-groesse-uebung");
    assert.equal(newMaterialId("Crème brûlée", []), "own-creme-brulee");
    assert.equal(newMaterialId("!!!", []), "own-material");
    assert.equal(newMaterialId("Oak", ["own-oak", "own-oak-2"]), "own-oak-3");
  });

  it("makes a new material from a name and values", () => {
    const made = newMaterial(
      " Kork ",
      { thickness: 3, laser: PLYWOOD.laser, kerf: 0.1 },
      ["own-kork"],
    );
    assert.deepEqual(made, {
      id: "own-kork-2",
      name: { en: "Kork", de: "Kork" },
      thickness: 3,
      laser: PLYWOOD.laser,
      kerf: 0.1,
    });
    assert.equal(
      "kerf" in newMaterial("Felt", { thickness: 2, laser: {} }, []),
      false,
    );
    assert.throws(
      () => newMaterial(" ", { thickness: 2, laser: {} }, []),
      /needs a name/,
    );
  });

  it("finds a name that no material has", () => {
    assert.equal(freeName("Cork", MATERIALS), "Cork");
    assert.equal(freeName("schiefer", MATERIALS), "schiefer 2");
    assert.equal(
      freeName("Kork 3 mm", [
        cork(),
        cork({ id: "x", name: { en: "Kork 3 mm 2", de: "y" } }),
      ]),
      "Kork 3 mm 3",
    );
  });
});

describe("the presets of a material", () => {
  const dark = {
    id: "preset-1",
    name: "Dark",
    laser: { power: 35, speed: 300, passes: 1 },
  };
  const deep = {
    id: "preset-2",
    name: "Deep",
    laser: { power: 70, speed: 10, passes: 1 },
    kerf: 0.25,
  };
  const plywood = {
    ...PLYWOOD,
    presets: { "engrave-vector": [dark], cut: [deep] },
  };

  it("list the standard values first, with the kerf for a cut, then the user's", () => {
    assert.deepEqual(presetsOf(plywood, "cut"), [
      { id: "standard", name: null, laser: PLYWOOD.laser.cut, kerf: 0.15 },
      deep,
    ]);
    assert.deepEqual(presetsOf(plywood, "engrave-vector"), [
      { id: "standard", name: null, laser: PLYWOOD.laser["engrave-vector"] },
      dark,
    ]);
    assert.deepEqual(presetsOf(cork(), "cut"), []);
    const { kerf: _kerf, ...noKerf } = plywood;
    assert.deepEqual(presetsOf(noKerf, "cut")[0], {
      id: "standard",
      name: null,
      laser: PLYWOOD.laser.cut,
    });
  });

  it("find the preset whose values a layer has", () => {
    const layer = {
      process: "engrave-vector" as const,
      laser: { power: 35, speed: 300, passes: 1 },
    };
    assert.equal(matchingPreset(plywood, layer), dark);
    assert.equal(
      matchingPreset(plywood, {
        ...layer,
        laser: PLYWOOD.laser["engrave-vector"],
      })?.id,
      "standard",
    );
    assert.equal(
      matchingPreset(plywood, {
        ...layer,
        laser: { power: 36, speed: 300, passes: 1 },
      }),
      null,
    );
    assert.equal(matchingPreset(plywood, { process: "cut" }), null);
    // A cut matches where its kerf does too.
    const cut = { process: "cut" as const, laser: deep.laser };
    assert.equal(matchingPreset(plywood, { ...cut, kerf: 0.25 }), deep);
    assert.equal(matchingPreset(plywood, { ...cut, kerf: 0.15 }), null);
    assert.equal(
      matchingPreset(plywood, {
        ...cut,
        laser: PLYWOOD.laser.cut,
        speed: 0,
      } as never)?.id,
      undefined,
    );
  });

  it("tell the presets of pictures and areas apart by their dots, lines and beam", () => {
    const values = { power: 30, speed: 100, passes: 1 };
    const kept =
      (name: string, more: object, module: LaserModule = "20@blue") =>
      (material: Material) =>
        withPreset(
          material,
          "engrave-raster",
          name,
          { ...values, ...more },
          undefined,
          module,
        ).material;
    const material = [
      kept("Fine", { dot: 100, dpi: 500 }),
      kept("Coarse", { dot: 400, dpi: 200 }),
      kept("Straight", { lines: 140, beam: "vertical" }),
      kept("Plain", { lines: 140 }, "55@co2"),
    ].reduce((made, keep) => keep(made), cork());
    const named = (more: object, module: "20@blue" | "55@co2" = "20@blue") =>
      matchingPreset(
        material,
        { process: "engrave-raster", laser: { ...values, ...more } },
        module,
      )?.name;
    assert.equal(named({ dot: 100, dpi: 500 }), "Fine");
    assert.equal(named({ dot: 400, dpi: 200 }), "Coarse");
    // The beam swings unless told otherwise, and the diode's dots have no speed.
    assert.equal(named({ dot: 400, dpi: 200, beam: "swing" }), "Coarse");
    assert.equal(named({ speed: 250, dot: 400, dpi: 200 }), "Coarse");
    assert.equal(named({ dot: 400, dpi: 250 }), undefined);
    assert.equal(named({ lines: 140, beam: "vertical" }), "Straight");
    assert.equal(named({ lines: 150, beam: "vertical" }), undefined);
    // The CO2 engraves a picture by its speed and its lines.
    assert.equal(named({ lines: 140 }, "55@co2"), "Plain");
  });

  it("find a preset by its id or its name in any case", () => {
    assert.equal(presetNamed(plywood, "engrave-vector", "preset-1"), dark);
    assert.equal(presetNamed(plywood, "engrave-vector", " dARK "), dark);
    assert.equal(
      presetNamed(plywood, "engrave-vector", "Standard")?.id,
      "standard",
    );
    assert.equal(presetNamed(plywood, "engrave-vector", "Light"), undefined);
  });

  it("set a layer to a preset in one step, which undo takes back", () => {
    const document = welcomeDocument();
    const step = presetEdit(document, "engrave", plywood, "preset-1");
    assert.equal(step.label, "Set Engrave to Dark of Birch plywood 3 mm");
    assert.deepEqual(step.operations, [
      { type: "update-layer", id: "engrave", patch: { laser: dark.laser } },
    ]);
    const cut = presetEdit(document, "layer-1", plywood, "standard");
    assert.equal(
      cut.label,
      "Set Cut to the standard values of Birch plywood 3 mm",
    );
    assert.deepEqual(cut.operations[0], {
      type: "update-layer",
      id: "layer-1",
      patch: { laser: PLYWOOD.laser.cut, kerf: 0.15 },
    });
    const after = applyAll(document, cut.operations).document;
    assert.equal(after.layers[0]?.kerf, 0.15);
    assert.throws(
      () => presetEdit(document, "nothing", plywood, "standard"),
      /no layer nothing/,
    );
    assert.throws(
      () => presetEdit(document, "engrave", plywood, "preset-2"),
      /no preset preset-2 for engrave-vector/,
    );
  });

  it("keep the values of a layer under a name, in place of one of the same name", () => {
    const light = { power: 12, speed: 300, passes: 1 };
    const first = withPreset(cork(), "engrave-vector", "  Light ", light);
    assert.deepEqual(first.preset, {
      id: "preset-1",
      name: "Light",
      laser: light,
      module: "55@co2",
    });
    assert.deepEqual(first.material.presets, {
      "engrave-vector": [first.preset],
    });
    // The same name again changes that preset; another gets the next free id.
    const again = withPreset(first.material, "engrave-vector", "light", {
      ...light,
      power: 14,
    });
    assert.deepEqual(again.material.presets?.["engrave-vector"], [
      {
        id: "preset-1",
        name: "light",
        laser: { ...light, power: 14 },
        module: "55@co2",
      },
    ]);
    const cut = withPreset(
      again.material,
      "cut",
      "Through",
      { power: 80, speed: 8, passes: 1, extra: 1 } as never,
      0.2,
    );
    assert.deepEqual(cut.preset, {
      id: "preset-2",
      name: "Through",
      laser: { power: 80, speed: 8, passes: 1 },
      module: "55@co2",
      kerf: 0.2,
    });
    // The lines, the dots and the beam of an engraving are kept as well.
    const photo = { ...light, dpi: 300, dot: 200, beam: "swing" as const };
    assert.deepEqual(
      withPreset(cork(), "engrave-raster", "Photo", photo).preset.laser,
      photo,
    );
    const area = { ...light, lines: 140 };
    assert.deepEqual(
      withPreset(cork(), "engrave-vector", "Area", area).preset.laser,
      area,
    );
    assert.equal(
      "kerf" in withPreset(cork(), "cut", "No kerf", light, 5).preset,
      false,
    );
    assert.equal(
      "kerf" in withPreset(cork(), "score", "Line", light, 0.2).preset,
      false,
    );
  });

  it("belong to the module that ran them, and go onto no layer of another", () => {
    const hot = { power: 100, speed: 20, passes: 3 };
    const mild = { power: 60, speed: 12, passes: 1 };
    const diode = withPreset(PLYWOOD, "cut", "Deep", hot, 0.1, "20@blue");
    const both = withPreset(diode.material, "cut", "deep", mild).material;
    const names = (module?: LaserModule) =>
      presetsOf(both, "cut", module).map((each) => each.id);
    assert.deepEqual(names("20@blue"), ["standard", "preset-1"]);
    assert.deepEqual(names(), ["standard", "preset-2"]);
    assert.deepEqual(names("30@red"), []);
    assert.deepEqual(presetNamed(both, "cut", "Deep", "20@blue")?.laser, hot);
    assert.equal(presetNamed(both, "cut", "Deep")?.id, "preset-2");
    assert.equal(ownPresetNamed(both, "cut", "preset-2")?.module, "55@co2");
    assert.equal(ownPresetNamed(both, "cut", " DEEP ")?.id, "preset-1");
    assert.equal(ownPresetNamed(both, "score", "Deep"), undefined);
    assert.throws(
      () =>
        presetEdit(welcomeDocument(), "layer-1", both, "preset-1", undefined),
      /no preset preset-1 for cut/,
    );
    // A file keeps the module and both of the name; one of a module unknown here goes,
    // and one of an older Promptline, which kept none, is for any.
    const old = { id: "preset-3", name: "Old", laser: mild };
    const read = materialFrom({
      ...both,
      presets: {
        cut: [
          ...(both.presets?.cut ?? []),
          { id: "preset-9", name: "New", laser: hot, module: "90@green" },
          old,
        ],
      },
    });
    assert.deepEqual(read?.presets?.cut, [...(both.presets?.cut ?? []), old]);
    const aged = { ...both, presets: { cut: [old] } };
    assert.equal(presetsOf(aged, "cut", "20@blue").at(-1), old);
    assert.equal(presetsOf(aged, "cut").at(-1), old);
    // Kept again under its name, it is the module's from then on.
    const renewed = withPreset(aged, "cut", "Old", hot, undefined, "20@blue");
    assert.deepEqual(renewed.material.presets?.cut, [
      { ...old, laser: hot, module: "20@blue" },
    ]);
    // Renamed, two of one module can't share a name, two of different modules can.
    const third = withPreset(both, "cut", "Other", mild).material;
    assert.throws(
      () => renamedPreset(third, "cut", "preset-3", "deep"),
      /has a preset deep for cut already/,
    );
    const fourth = withPreset(both, "cut", "Mine", hot, 0, "30@red").material;
    assert.equal(
      renamedPreset(fourth, "cut", "preset-3", "Deep").presets?.cut?.[2]?.name,
      "Deep",
    );
  });

  it("refuse a preset without a name, named Standard, of wrong values, or one too many", () => {
    const light = { power: 12, speed: 300, passes: 1 };
    assert.throws(() => withPreset(cork(), "cut", " ", light), /needs a name/);
    assert.throws(
      () => withPreset(cork(), "cut", "standard", light),
      /Standard names/,
    );
    assert.throws(
      () => withPreset(cork(), "cut", "Hot", { ...light, power: 200 }),
      /values of the preset are wrong: its power/,
    );
    let full = cork();
    for (let at = 0; at < MAX_PRESETS; at += 1) {
      full = withPreset(full, "cut", `P ${at}`, light).material;
    }
    assert.throws(
      () => withPreset(full, "cut", "One more", light),
      /at most 20 presets/,
    );
    assert.equal(
      germanRefusal(() => withPreset(full, "cut", "One more", light)),
      "Ein Prozess eines Materials behält höchstens 20 Presets: Lösche zuerst eines.",
    );
    // One of a name it has stays possible.
    withPreset(full, "cut", "P 3", light);
  });

  it("rename and delete the user's presets", () => {
    const light = { power: 12, speed: 300, passes: 1 };
    let material = withPreset(
      cork(),
      "engrave-vector",
      "Light",
      light,
    ).material;
    material = withPreset(material, "engrave-vector", "Dark", {
      ...light,
      power: 30,
    }).material;
    material = withPreset(material, "cut", "Through", light).material;
    const renamed = renamedPreset(
      material,
      "engrave-vector",
      "preset-1",
      " Pale ",
    );
    assert.equal(renamed.presets?.["engrave-vector"]?.[0]?.name, "Pale");
    assert.throws(
      () => renamedPreset(material, "engrave-vector", "preset-1", "dark"),
      /has a preset Dark for engrave-vector already/,
    );
    assert.throws(
      () => renamedPreset(material, "engrave-vector", "preset-9", "X"),
      /no preset preset-9 of the user's/,
    );
    assert.throws(
      () => renamedPreset(material, "score", "preset-1", "X"),
      /no preset preset-1/,
    );
    // Renaming a preset to its own name in another case is no clash.
    renamedPreset(material, "engrave-vector", "preset-2", "DARK");
    const fewer = withoutPreset(material, "engrave-vector", "preset-1");
    assert.deepEqual(
      fewer.presets?.["engrave-vector"]?.map((each) => each.id),
      ["preset-2"],
    );
    const noEngraving = withoutPreset(fewer, "engrave-vector", "preset-2");
    assert.deepEqual(Object.keys(noEngraving.presets ?? {}), ["cut"]);
    const none = withoutPreset(noEngraving, "cut", "preset-3");
    assert.equal("presets" in none, false);
    assert.deepEqual(none, cork());
  });
});

describe("the example photos of a material", () => {
  it("are kept up to a number and deleted one by one", () => {
    let material = cork();
    for (let at = 1; at <= MAX_SAMPLES; at += 1) {
      material = withSample(material, sample(`sample-${at}`));
    }
    assert.throws(
      () => withSample(material, sample("sample-99")),
      /at most 12 example photos/,
    );
    const fewer = withoutSample(material, "sample-1");
    assert.equal(fewer.samples?.length, MAX_SAMPLES - 1);
    const one = withSample(cork(), sample("sample-1"));
    assert.deepEqual(withoutSample(one, "sample-1"), cork());
    assert.deepEqual(withoutSample(cork(), "sample-1"), cork());
  });
});

describe("the layers that a step adds", () => {
  const layer = (more: Partial<Layer> = {}): Layer => ({
    id: "new",
    name: "New",
    visible: true,
    locked: false,
    process: "cut",
    objects: [],
    ...more,
  });
  const drawing = (more: Partial<Document> = {}): Document => ({
    ...welcomeDocument(),
    material: { id: "plywood-3", name: "Birch plywood 3 mm" },
    ...more,
  });
  const added = (
    more: Partial<Layer> = {},
    document = drawing(),
    modules = DEFAULT_MODULES,
  ) => {
    const operations: Operation[] = [
      { type: "set-plates", plates: 1 },
      { type: "add-layer", layer: layer(more), index: 0 },
    ];
    const made = withMaterialValues(document, operations, modules, MATERIALS);
    assert.equal(made[0], operations[0]);
    const own = made[1] as Extract<Operation, { type: "add-layer" }>;
    return [own.layer.laser, own.layer.kerf];
  };

  it("take what the drawing's material says for their process and module, and its kerf to cut", () => {
    assert.deepEqual(added(), [PLYWOOD.laser.cut, 0.15]);
    assert.deepEqual(added({ process: "score" }), [
      PLYWOOD.laser.score,
      undefined,
    ]);
    // The material that the same step chooses, before the one of the drawing.
    const chosen = (material: DocumentMaterial | null) =>
      (
        withMaterialValues(
          drawing(),
          [
            { type: "set-material", material },
            { type: "add-layer", layer: layer(), index: 0 },
          ],
          DEFAULT_MODULES,
          MATERIALS,
        )[1] as Extract<Operation, { type: "add-layer" }>
      ).layer.laser;
    assert.deepEqual(
      chosen({ id: "acrylic-3", name: "Acrylic" }),
      MATERIALS.find(({ id }) => id === "acrylic-3")?.laser.cut,
    );
    assert.equal(chosen(null), undefined);
    // On the module of the settings, or its own.
    const diode = PLYWOOD.modules?.["20@blue"]?.cut;
    assert.deepEqual(
      added({}, drawing(), { ...DEFAULT_MODULES, cut: "20@blue" }),
      [diode, 0.15],
    );
    assert.deepEqual(added({ module: "20@blue" }), [diode, 0.15]);
    // A kerf of its own stays, and a material without one gives none.
    assert.deepEqual(added({ kerf: 0.3 }), [PLYWOOD.laser.cut, 0.3]);
    const { kerf: _kerf, ...plain } = PLYWOOD;
    const [made] = withMaterialValues(
      drawing(),
      [{ type: "add-layer", layer: layer(), index: 0 }],
      DEFAULT_MODULES,
      [plain],
    ) as [Extract<Operation, { type: "add-layer" }>];
    assert.deepEqual(
      [made.layer.laser, "kerf" in made.layer],
      [PLYWOOD.laser.cut, false],
    );
  });

  it("stay as they come where they say it, where nothing is known, and where no laser works", () => {
    const own = { power: 5, speed: 100, passes: 1 };
    assert.deepEqual(added({ laser: own }), [own, undefined]);
    const nothing = [undefined, undefined];
    assert.deepEqual(added({ process: "none" }), nothing);
    assert.deepEqual(added({ module: "30@red" }), nothing);
    // What the C1 or its film says of the layer.
    assert.deepEqual(added({ cutMode: "kiss" }), nothing);
    assert.deepEqual(added({ ironOn: "vinyl" }), nothing);
    assert.deepEqual(added({ vinyl: true }), nothing);
    assert.deepEqual(added({ c1: {} as never }), nothing);
    const on = (machine: string) =>
      drawing({ artboard: { width: 330, height: 420, machine } });
    assert.deepEqual(added({}, on("c1")), nothing);
    // The O1 prints what others engrave; the X1 cuts the jig for its board.
    assert.deepEqual(added({ process: "engrave-raster" }, on("o1")), nothing);
    assert.deepEqual(added({}, on("o1")), [PLYWOOD.laser.cut, 0.15]);
    assert.deepEqual(added({ process: "score" }, on("o1")), [
      PLYWOOD.laser.score,
      undefined,
    ]);
    // No material, or one that this library lacks.
    const { material: _material, ...bare } = drawing();
    assert.deepEqual(added({}, bare), nothing);
    assert.deepEqual(
      added({}, drawing({ material: { id: "own-oak", name: "Oak" } })),
      nothing,
    );
  });

  it("keep what a kerf test and an inlay made them with", () => {
    const beside = (group: Group) => {
      const operations: Operation[] = [
        { type: "add-group", group },
        { type: "add-layer", layer: layer(), index: 0 },
      ];
      return (
        withMaterialValues(
          drawing(),
          operations,
          DEFAULT_MODULES,
          MATERIALS,
        ) === operations
      );
    };
    // A kerf test measures the kerf only where nothing makes up for it.
    assert.ok(
      beside({ id: "g", name: "G", test: { kind: "kerf", kerfs: [0.1] } }),
    );
    assert.ok(
      beside({
        id: "g",
        name: "G",
        inlay: { part: "insert", number: 1, kerf: 0.1 },
      }),
    );
    assert.ok(!beside({ id: "g", name: "G" }));
  });
});

describe("the material of a drawing", () => {
  it("is the one that it names, by its name where the library lacks it", () => {
    const document = welcomeDocument();
    assert.equal(chosenMaterial(document, MATERIALS), null);
    const named = {
      ...document,
      material: { id: "own-cork", name: "Kork vom Markt" },
    };
    assert.deepEqual(chosenMaterial(named, [cork()]), {
      id: "own-cork",
      name: "Kork vom Markt",
      material: cork(),
    });
    // On another computer, without the material: the name it keeps.
    assert.deepEqual(chosenMaterial(named, MATERIALS), {
      id: "own-cork",
      name: "Kork vom Markt",
      material: null,
    });
  });

  it("shows by its name in the language of the window, also where the agent chose it in English", () => {
    const document = welcomeDocument();
    const shown = (id: string, name: string) =>
      shownMaterial({ ...document, material: { id, name } }, MATERIALS, "de");
    assert.equal(
      shown(PLYWOOD.id, "Birch plywood 3 mm"),
      "Birkensperrholz 3 mm",
    );
    assert.equal(shown("own-cork", "Kork vom Markt"), "Kork vom Markt");
    assert.equal(shownMaterial(document, MATERIALS, "de"), null);
  });

  it("is the one its layers say for a drawing of an older Promptline", () => {
    const document = welcomeDocument();
    const older = {
      ...document,
      layers: document.layers.map((layer) =>
        layer.process === "cut"
          ? { ...layer, laser: PLYWOOD.laser.cut }
          : layer,
      ),
    };
    assert.deepEqual(chosenMaterial(older, MATERIALS, "de"), {
      id: "plywood-3",
      name: "Birkensperrholz 3 mm",
      material: PLYWOOD,
    });
    // Deleted from the library, it keeps its name.
    assert.deepEqual(chosenMaterial(older, []), {
      id: "plywood-3",
      name: "Birch plywood 3 mm",
      material: null,
    });
  });
});
