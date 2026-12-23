import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { strFromU8, unzipSync } from "fflate";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import {
  layerPatchEdit,
  layerRows,
  typedLaser,
} from "../src/renderer/layers.ts";
import { stepLabel } from "../src/renderer/step-labels.ts";
import { History } from "../src/shared/document/history.ts";
import {
  layerModuleEdit,
  libraryMaterials,
  matchingPreset,
  materialFrom,
  modulesEdit,
  presetEdit,
  presetNamed,
  presetsOf,
} from "../src/shared/document/material-library.ts";
import {
  chooseMaterialEdit,
  DEFAULT_MODULES,
  isModule,
  laserFields,
  laserKey,
  laserOnly,
  laserProblem,
  MATERIALS,
  type Material,
  materialEdit,
  materialLaser,
  moduleKind,
  moduleOf,
  type ProcessModules,
  unsuitedModule,
} from "../src/shared/document/materials.ts";
import type { Document } from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import { documentXs } from "../src/shared/document/xs.ts";
import { readXs } from "../src/shared/document/xs-import.ts";
import { textOf } from "../src/shared/i18n.ts";
import {
  checkSettings,
  DEFAULT_SETTINGS,
  modulesOf,
} from "../src/shared/settings.ts";

/** Engraving with the diode, cutting and scoring with the CO2, as the user wished. */
const DIODE: ProcessModules = {
  cut: "55@co2",
  score: "55@co2",
  engrave: "20@blue",
};

const material = (id: string) =>
  MATERIALS.find((each) => each.id === id) as Material;
const PLYWOOD = material("plywood-3");
const ACRYLIC = material("acrylic-3");
const DIODE_CUT = { power: 100, speed: 20, passes: 3 };
const DIODE_AREA = { power: 55, speed: 550, passes: 1, lines: 140 };

/** The welcome drawing on the artboard of the X1, with what else is given. */
function onX1(...operations: unknown[]): Document {
  return applyAll(welcomeDocument(), [
    {
      type: "set-artboard",
      artboard: { width: 615, height: 320, machine: "x1" },
    },
    ...operations,
  ] as Operation[]).document;
}

const withMaterial = (of: Material) => ({
  type: "set-material",
  material: { id: of.id, name: of.name.en },
});

/** The files of a project of xTool Studio, each read as JSON but the format. */
function unpack(bytes: Uint8Array): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(unzipSync(bytes)).map(([name, data]) => [
      name,
      name.endsWith(".json") ? JSON.parse(strFromU8(data)) : data,
    ]),
  );
}

let counter = 0;
const ids = () => {
  counter += 1;
  return `id-${counter}`;
};

describe("the laser modules of the X1", () => {
  it("are known by xTool Studio's names, each for a kind of work", () => {
    assert.equal(moduleKind("cut"), "cut");
    assert.equal(moduleKind("score"), "score");
    assert.equal(moduleKind("engrave-vector"), "engrave");
    assert.equal(moduleKind("engrave-raster"), "engrave");
    assert.equal(moduleKind("none"), null);
    assert.equal(moduleKind("print-and-cut"), null);
    assert.equal(moduleOf({ process: "engrave-raster" }, DIODE), "20@blue");
    assert.equal(
      moduleOf({ process: "engrave-raster", module: "30@red" }, DIODE),
      "30@red",
    );
    assert.equal(moduleOf({ process: "none" }, DIODE), "55@co2");
    assert.ok(isModule("20@blue"));
    assert.ok(!isModule("9@x"));
    assert.deepEqual(materialLaser(PLYWOOD, "cut", "20@blue"), DIODE_CUT);
    assert.deepEqual(
      materialLaser(PLYWOOD, "cut", "55@co2"),
      PLYWOOD.laser.cut,
    );
    assert.equal(materialLaser(ACRYLIC, "cut", "20@blue"), undefined);
  });

  it("give each layer its material's values for the module that runs it", () => {
    const made = chooseMaterialEdit(onX1(), PLYWOOD, "en", DIODE);
    const document = applyAll(onX1(), made.operations).document;
    assert.deepEqual(
      document.layers.map((layer) => layer.laser),
      [PLYWOOD.laser.cut, DIODE_AREA],
    );
    // Acrylic has no values for the diode, which can't cut it.
    assert.throws(
      () =>
        materialEdit(onX1(), ACRYLIC, "en", {
          cut: "20@blue",
          score: "20@blue",
          engrave: "20@blue",
        }),
      /has no values/,
    );
  });

  it("are a layer's own where it names one, which the drawing checks", () => {
    const document = onX1({
      type: "update-layer",
      id: "engrave",
      patch: { module: "20@blue" },
    });
    assert.equal(document.layers[1]?.module, "20@blue");
    assert.throws(
      () =>
        onX1({ type: "update-layer", id: "engrave", patch: { module: "9@x" } }),
      /The module of the layer engrave/,
    );
  });

  it("run the drawing's layers as the settings choose, in one step", () => {
    const document = onX1(withMaterial(PLYWOOD), {
      type: "update-layer",
      id: "engrave",
      patch: { module: "30@red", laser: PLYWOOD.laser["engrave-vector"] },
    });
    const made = modulesEdit(document, ["engrave"], DIODE, MATERIALS);
    assert.equal(made.label, "Set the laser modules");
    assert.deepEqual(made.layers, ["engrave"]);
    assert.deepEqual(made.kept, []);
    const after = applyAll(document, made.operations).document;
    assert.equal(after.layers[1]?.module, undefined);
    assert.deepEqual(after.layers[1]?.laser, DIODE_AREA);
    // The cut, of another kind of work, stays as it was.
    assert.deepEqual(after.layers[0], document.layers[0]);
    assert.deepEqual(modulesEdit(after, ["engrave"], DIODE).operations, []);
    // Values that the material has none for on the module stay, and say so.
    const acrylic = applyAll(
      onX1(),
      chooseMaterialEdit(onX1(), ACRYLIC).operations,
    ).document;
    const kept = modulesEdit(acrylic, ["engrave"], DIODE);
    assert.deepEqual(kept.operations, []);
    assert.deepEqual(kept.kept, ["engrave"]);
    // Without a material, a layer gives up a module of its own all the same.
    const bare = onX1({
      type: "update-layer",
      id: "engrave",
      patch: { module: "5@uv" },
    });
    assert.deepEqual(modulesEdit(bare, ["engrave"], DIODE).operations, [
      { type: "update-layer", id: "engrave", patch: { module: undefined } },
    ]);
  });

  it("run a layer on a module that its select chooses, with its values", () => {
    const document = onX1(withMaterial(PLYWOOD));
    const made = layerModuleEdit(
      document,
      "engrave",
      "20@blue",
      DEFAULT_MODULES,
      MATERIALS,
    );
    assert.equal(made?.label, "Run Engrave on the module 20@blue");
    assert.deepEqual(made?.operations, [
      {
        type: "update-layer",
        id: "engrave",
        patch: { module: "20@blue", laser: DIODE_AREA },
      },
    ]);
    const after = applyAll(document, made?.operations ?? []).document;
    // The module of the settings: the layer follows them again.
    assert.deepEqual(
      layerModuleEdit(after, "engrave", "20@blue", DIODE)?.operations,
      [{ type: "update-layer", id: "engrave", patch: { module: undefined } }],
    );
    assert.equal(
      layerModuleEdit(after, "engrave", "20@blue", DEFAULT_MODULES),
      null,
    );
    assert.equal(layerModuleEdit(after, "gone", "20@blue", DIODE), null);
    const none = onX1({
      type: "update-layer",
      id: "engrave",
      patch: { process: "none" },
    });
    assert.equal(layerModuleEdit(none, "engrave", "20@blue", DIODE), null);
    // Without a material, the module alone.
    assert.deepEqual(
      layerModuleEdit(onX1(), "layer-1", "20@blue", DIODE)?.operations,
      [
        {
          type: "update-layer",
          id: "layer-1",
          patch: { module: "20@blue" },
        },
      ],
    );
  });

  it("have the standard presets of their module", () => {
    assert.deepEqual(presetsOf(PLYWOOD, "cut", "20@blue")[0]?.laser, DIODE_CUT);
    assert.equal(
      matchingPreset(
        PLYWOOD,
        { process: "cut", laser: DIODE_CUT, kerf: 0.15 },
        "20@blue",
      )?.id,
      "standard",
    );
    assert.deepEqual(
      presetNamed(PLYWOOD, "cut", "standard", "20@blue")?.laser,
      DIODE_CUT,
    );
    assert.deepEqual(
      presetEdit(onX1(), "layer-1", PLYWOOD, "standard", {
        ...DIODE,
        cut: "20@blue",
      }).operations,
      [
        {
          type: "update-layer",
          id: "layer-1",
          patch: { laser: DIODE_CUT, kerf: 0.15 },
        },
      ],
    );
  });

  it("are kept in the library of the materials, leniently", () => {
    const read = materialFrom({
      id: "own-oak",
      name: { en: "Oak", de: "Eiche" },
      thickness: 4,
      laser: { cut: { power: 80, speed: 8, passes: 1 } },
      modules: {
        "20@blue": { cut: DIODE_CUT, score: { power: 500 } },
        "55@co2": { cut: DIODE_CUT },
        "5@uv": { score: { power: 0 } },
        "9@x": { cut: DIODE_CUT },
      },
    });
    assert.deepEqual(read?.modules, { "20@blue": { cut: DIODE_CUT } });
    // A material of Promptline edited before it had the values of the diode takes them.
    const edited = { ...PLYWOOD, modules: undefined, thickness: 3.2 };
    const { modules: _, ...older } = edited;
    const walnut = { ...material("walnut-3"), thickness: 3.1 };
    const own = { ...(read as Material), id: "own-oak" };
    const library = libraryMaterials({
      materials: [older, walnut, own],
      hidden: [],
    });
    const find = (id: string) => library.find((each) => each.id === id);
    assert.deepEqual(find("plywood-3")?.modules, PLYWOOD.modules);
    assert.equal(find("plywood-3")?.thickness, 3.2);
    assert.equal(find("walnut-3")?.modules, undefined);
    assert.deepEqual(find("own-oak")?.modules, read?.modules);
  });

  it("go into the project for xTool Studio, with the objects that no laser runs left out of the job", () => {
    const document = onX1(
      { type: "update-object", id: "star", patch: { process: "none" } },
      { type: "update-layer", id: "layer-1", patch: { module: "30@red" } },
    );
    const files = unpack(documentXs(document, "Plate", 1, ids, DIODE).bytes);
    const project = files["project.json"] as { activeCanvasId: string };
    const profiles = Object.values(
      (
        files["profiles.json"] as {
          profiles: Record<
            string,
            { processingType: string; values: { laser?: string } }
          >;
        }
      ).profiles,
    );
    assert.deepEqual(
      Object.fromEntries(
        profiles.map((profile) => [
          profile.processingType,
          profile.values.laser,
        ]),
      ),
      {
        VECTOR_CUTTING: "30@red",
        FILL_VECTOR_ENGRAVING: "20@blue",
      },
    );
    const device = files["devices/device-JS001-1.json"] as {
      power: number[];
      processing: Record<
        string,
        { modes: { LASER_PLANE: { ignoredDisplayIds: string[] } } }
      >;
    };
    assert.deepEqual(device.power, [55, 20, 30, 5, 60]);
    const { displays } = files[
      `canvases/${project.activeCanvasId}/displays-0.json`
    ] as { displays: { id: string; name: string }[] };
    const star = displays.find((each) => each.name === "Star");
    assert.deepEqual(
      device.processing[project.activeCanvasId]?.modes.LASER_PLANE
        .ignoredDisplayIds,
      [star?.id],
    );
    // The C1 has no modules, and its knife no laser.
    const c1 = unpack(
      documentXs(
        applyAll(welcomeDocument(), [
          {
            type: "set-artboard",
            artboard: { width: 304.8, height: 304.8, machine: "c1" },
          },
        ]).document,
        "Sticker",
        1,
        ids,
        DIODE,
      ).bytes,
    );
    assert.deepEqual(
      (c1["devices/device-DQ003-1.json"] as { power: number[] }).power,
      [],
    );
    assert.ok(
      !JSON.stringify(c1["profiles.json"]).includes('"laser"'),
      "no module on the C1",
    );
  });

  it("come back from a project of xTool Studio where it names another than the CO2", () => {
    const document = onX1(
      { type: "update-object", id: "star", patch: { process: "none" } },
      {
        type: "update-layer",
        id: "engrave",
        patch: { laser: DIODE_AREA },
      },
    );
    const read = readXs(documentXs(document, "Plate", 1, ids, DIODE).bytes);
    assert.deepEqual(
      read.document.layers.map((layer) => [layer.process, layer.module]),
      [
        ["cut", undefined],
        ["none", undefined],
        ["engrave-vector", "20@blue"],
      ],
    );
  });

  it("are settings that hold for every project", () => {
    assert.deepEqual(modulesOf(DEFAULT_SETTINGS), DEFAULT_MODULES);
    const { settings, refused } = checkSettings(DEFAULT_SETTINGS, {
      engraveModule: "20@blue",
      scoreModule: "60@red",
      cutModule: "9@x",
    });
    assert.deepEqual(modulesOf(settings), {
      cut: "55@co2",
      score: "60@red",
      engrave: "20@blue",
    });
    assert.deepEqual(refused, ["cutModule"]);
    assert.deepEqual(
      checkSettings(DEFAULT_SETTINGS, {
        cutModule: "20@blue",
        scoreModule: "x",
        engraveModule: "x",
      }).refused,
      ["scoreModule", "engraveModule"],
    );
  });

  it("show in the layers panel on the X1, each layer's chosen", () => {
    const rows = layerRows(
      onX1(),
      textOf("de"),
      undefined,
      MATERIALS,
      false,
      DIODE,
    );
    assert.match(
      rows,
      /data-layer="engrave"[\s\S]*data-act="module" aria-label="Das Lasermodul, das Engrave bearbeitet"[^>]*>[\s\S]*<option value="20@blue" selected>Diode 20 W<\/option>/,
    );
    assert.match(rows, /<option value="55@co2" selected>CO₂ 55 W<\/option>/);
    assert.doesNotMatch(layerRows(welcomeDocument()), /data-act="module"/);
    const own = onX1({
      type: "update-layer",
      id: "engrave",
      patch: { module: "20@blue" },
    });
    assert.equal(
      layerPatchEdit(own, "engrave", { module: undefined })?.label,
      "Run Engrave as the settings say",
    );
    assert.equal(
      layerPatchEdit(onX1(), "engrave", { module: "5@uv" })?.label,
      "Run Engrave on the module 5@uv",
    );
    assert.equal(
      stepLabel("Set the laser modules", "de"),
      "Lasermodule festlegen",
    );
    assert.equal(
      stepLabel("Run Engrave on the module 20@blue", "de"),
      "Engrave mit Modul 20@blue bearbeiten",
    );
    assert.equal(
      stepLabel("Run Engrave as the settings say", "de"),
      "Engrave wie in den Einstellungen bearbeiten",
    );
  });
});

describe("the chat's tools of the laser modules", () => {
  function workspace(chosen: ProcessModules | null, document = onX1()) {
    let modules = chosen ?? DEFAULT_MODULES;
    const space: Workspace = {
      history: new History(document),
      client: "Test agent",
      changed: () => {},
      ...(chosen
        ? {
            modules: {
              get: () => modules,
              set: (changes) => {
                modules = { ...modules, ...changes };
                return modules;
              },
            },
          }
        : {}),
    };
    const call = (name: string, args: Record<string, unknown> = {}) => {
      const tool = TOOLS.find((each) => each.name === name);
      assert.ok(tool, name);
      return tool.run(space, args as never) as Record<string, unknown>;
    };
    return { space, call };
  }

  it("choose the modules of the settings, which the drawing takes with its values", () => {
    const { space, call } = workspace(DEFAULT_MODULES);
    assert.deepEqual(call("set_laser_modules"), {
      modules: DEFAULT_MODULES,
      layers: [],
      kept: [],
      unsuited: [],
    });
    call("set_material", { material: "plywood-3" });
    const set = call("set_laser_modules", { engrave: "20@blue" });
    assert.deepEqual(set, {
      modules: DIODE,
      layers: [{ id: "engrave", name: "Engrave", process: "engrave-vector" }],
      kept: [],
      unsuited: [],
    });
    assert.deepEqual(space.history.document.layers[1]?.laser, DIODE_AREA);
    // A material without values for the diode keeps the layer's, and says so.
    call("set_material", { material: "acrylic-3" });
    assert.deepEqual(space.history.document.layers[1]?.laser, DIODE_AREA);
    const revision = space.history.revision;
    const acrylic = call("set_laser_modules", { engrave: "20@blue" });
    assert.deepEqual(acrylic.kept, [
      { id: "engrave", name: "Engrave", process: "engrave-vector" },
    ]);
    // xTool Studio recommends no values of acrylic for the diode, and says so.
    assert.deepEqual(acrylic.unsuited, [
      { id: "engrave", name: "Engrave", process: "engrave-vector" },
    ]);
    assert.equal(space.history.revision, revision);
    // The standard preset of the layer's module.
    call("set_material", { material: "plywood-3" });
    call("update_layer", {
      id: "engrave",
      laser: { power: 9, speed: 9, passes: 1 },
    });
    call("apply_preset", { layers: ["engrave"], preset: "standard" });
    assert.deepEqual(space.history.document.layers[1]?.laser, DIODE_AREA);
  });

  it("say which modules xTool Studio recommends nothing for on a material", () => {
    const material = (id: string) =>
      MATERIALS.find((each) => each.id === id) as Material;
    assert.equal(unsuitedModule(material("plywood-3"), "30@red"), true);
    assert.equal(unsuitedModule(material("plywood-3"), "60@red"), true);
    assert.equal(unsuitedModule(material("plywood-3"), "20@blue"), false);
    assert.equal(unsuitedModule(material("acrylic-3"), "20@blue"), true);
    assert.equal(unsuitedModule(material("acrylic-3"), "55@co2"), false);
    // A material that xTool Studio says nothing of: none.
    assert.equal(
      unsuitedModule({ ...material("plywood-3"), id: "own-oak" }, "30@red"),
      false,
    );
  });

  it("give a layer on another module the values of the material for it, as the window does", () => {
    const { space, call } = workspace(DEFAULT_MODULES);
    const cut = () => space.history.document.layers[0];
    call("update_layer", { id: "layer-1", process: "cut" });
    call("set_material", { material: "plywood-3" });
    assert.deepEqual(cut()?.laser, PLYWOOD.laser.cut);
    // The diode's 100 % would set on fire what the CO2 cuts, and the CO2's leave a scratch.
    const diode = PLYWOOD.modules?.["20@blue"]?.cut;
    const made = call("update_layer", { id: "layer-1", module: "20@blue" });
    assert.deepEqual(cut()?.laser, diode);
    assert.deepEqual(made.laser, diode);
    assert.match(String(made.laserFrom), /material, for cut on 20@blue/);
    assert.deepEqual(
      call("update_layer", { id: "layer-1", module: null, process: "cut" })
        .laser,
      PLYWOOD.laser.cut,
    );
    assert.deepEqual(cut()?.laser, PLYWOOD.laser.cut);
    // Values given with the module hold, and the same module changes none.
    const own = { power: 42, speed: 9, passes: 2 };
    const given = call("update_layer", {
      id: "layer-1",
      module: "20@blue",
      laser: own,
    });
    assert.equal("laserFrom" in given, false);
    call("update_layer", { id: "layer-1", module: "20@blue" });
    assert.deepEqual(cut()?.laser, own);
    // Where the material has none for a module, those of before stay, and the agent hears it.
    const kept = call("update_layer", { id: "layer-1", module: "5@uv" });
    assert.deepEqual(cut()?.laser, own);
    assert.match(
      String(kept.laserKept),
      /were for 20@blue: .* no material with values for cut on 5@uv/,
    );
    // Nor is there anything to say of a layer that has no values, or that no laser runs.
    call("update_layer", { id: "layer-1", laser: null });
    assert.deepEqual(
      Object.keys(call("update_layer", { id: "layer-1", module: "30@red" })),
      ["id", "changed"],
    );
    call("update_layer", { id: "layer-1", process: "none" });
    assert.deepEqual(
      call("update_layer", { id: "layer-1", module: "20@blue" }).changed,
      ["module"],
    );
  });

  it("refuse a change where the settings aren't there", () => {
    const { call } = workspace(null);
    assert.deepEqual(call("set_laser_modules").modules, DEFAULT_MODULES);
    assert.throws(
      () => call("set_laser_modules", { engrave: "20@blue" }),
      /aren't available/,
    );
  });

  it("give a layer a module of its own, and take it back", () => {
    const { space, call } = workspace(DIODE);
    assert.deepEqual(
      call("update_layer", { id: "layer-1", module: "30@red" }).changed,
      ["module"],
    );
    assert.equal(space.history.document.layers[0]?.module, "30@red");
    call("update_layer", { id: "layer-1", module: null });
    assert.equal(space.history.document.layers[0]?.module, undefined);
    const listed = call("list_materials") as {
      materials: { id: string; modules?: unknown }[];
    };
    assert.deepEqual(
      listed.materials.find((each) => each.id === "plywood-3")?.modules,
      PLYWOOD.modules,
    );
  });
});

describe("what the X1 engraves by on each module", () => {
  it("are the values that xTool Studio's own panel shows", () => {
    assert.deepEqual(laserFields("engrave-raster", "55@co2"), [
      "power",
      "speed",
      "lines",
      "passes",
    ]);
    // A picture on the diode: by its dots where the galvo swings, as it does unless
    // told, and by speed and lines where it shines straight down.
    assert.deepEqual(laserFields("engrave-raster", "20@blue"), [
      "beam",
      "power",
      "dot",
      "dpi",
      "passes",
    ]);
    assert.deepEqual(laserFields("engrave-raster", "20@blue", "vertical"), [
      "beam",
      "power",
      "speed",
      "lines",
      "passes",
    ]);
    assert.deepEqual(laserFields("engrave-raster", "30@red", "vertical"), [
      "power",
      "dot",
      "dpi",
      "passes",
    ]);
    // Text and areas: by speed and lines per cm on every module.
    assert.deepEqual(laserFields("engrave-vector", "55@co2"), [
      "power",
      "speed",
      "lines",
      "passes",
    ]);
    assert.deepEqual(laserFields("engrave-vector", "20@blue"), [
      "beam",
      "power",
      "speed",
      "lines",
      "passes",
    ]);
    assert.deepEqual(laserFields("cut", "20@blue"), [
      "power",
      "speed",
      "passes",
    ]);
  });

  it("are checked, kept alone and compared", () => {
    const base = { power: 50, speed: 100, passes: 1 };
    assert.equal(
      laserProblem({ ...base, lines: 140, dpi: 500, dot: 120 }),
      null,
    );
    assert.match(laserProblem({ ...base, lines: 900 }) ?? "", /lines/);
    assert.match(laserProblem({ ...base, dpi: 2000 }) ?? "", /per inch/);
    assert.match(laserProblem({ ...base, dot: 20 }) ?? "", /µs/);
    assert.match(laserProblem({ ...base, beam: "sideways" }) ?? "", /beam/);
    assert.deepEqual(
      laserOnly({
        ...base,
        lines: undefined,
        beam: "vertical",
        other: 1,
      } as never),
      { ...base, beam: "vertical" },
    );
    assert.equal(laserKey(undefined), "");
    assert.notEqual(laserKey(base), laserKey({ ...base, lines: 140 }));
    assert.equal(
      materialFrom({
        id: "own-cork",
        name: { en: "Cork", de: "Kork" },
        thickness: 2,
        laser: { "engrave-vector": { ...base, lines: 120, beam: "swing" } },
      })?.laser["engrave-vector"]?.beam,
      "swing",
    );
  });

  it("go to xTool Studio, and come back from it", () => {
    const picture = { power: 84, speed: 100, passes: 1, dot: 120, dpi: 300 };
    const document = onX1(
      {
        type: "update-layer",
        id: "layer-1",
        patch: {
          process: "engrave-raster",
          module: "20@blue",
          laser: { ...picture, beam: "swing" },
        },
      },
      {
        type: "update-layer",
        id: "engrave",
        patch: {
          laser: { ...DIODE_AREA, beam: "vertical" },
        },
      },
    );
    const files = unpack(documentXs(document, "Plate", 1, ids, DIODE).bytes);
    const values = Object.values(
      (
        files["profiles.json"] as {
          profiles: Record<
            string,
            { processingType: string; values: Record<string, unknown> }
          >;
        }
      ).profiles,
    ).map((profile) => profile.values);
    assert.ok(
      values.some(
        (each) =>
          each.dotDuration === 120 &&
          each.dpi === 300 &&
          each.galvoLightMode === "fourAxis" &&
          each.power === 84,
      ),
      JSON.stringify(values),
    );
    assert.ok(
      values.some(
        (each) => each.density === 140 && each.galvoLightMode === "vertical",
      ),
      JSON.stringify(values),
    );
    // The CO2 has no beam to choose.
    const co2 = unpack(
      documentXs(
        onX1({
          type: "update-layer",
          id: "engrave",
          patch: { laser: { ...DIODE_AREA, beam: "vertical" } },
        }),
        "Plate",
        1,
        ids,
      ).bytes,
    );
    assert.doesNotMatch(JSON.stringify(co2["profiles.json"]), /galvoLightMode/);
    assert.match(JSON.stringify(co2["profiles.json"]), /"density":140/);
    const read = readXs(documentXs(document, "Plate", 1, ids, DIODE).bytes);
    assert.deepEqual(
      read.document.layers.map((layer) => [layer.process, layer.laser]),
      [
        ["engrave-raster", { ...picture, beam: "swing" }],
        ["engrave-vector", { ...DIODE_AREA, beam: "vertical" }],
      ],
    );
  });

  it("are typed in the layers panel as the module shows them", () => {
    const picture = onX1(withMaterial(PLYWOOD), {
      type: "update-layer",
      id: "engrave",
      patch: {
        process: "engrave-raster",
        laser: { power: 84, speed: 100, passes: 1, dot: 120, dpi: 300 },
      },
    });
    const rows = layerRows(
      picture,
      textOf("de"),
      undefined,
      MATERIALS,
      false,
      DIODE,
    );
    assert.match(
      rows,
      /data-act="laser-beam"[^>]*aria-label="Strahlausgabe von Engrave"[\s\S]*<option value="swing" selected>Schwingend<\/option>/,
    );
    assert.match(
      rows,
      /name="laser-dot" value="120"[^>]*aria-label="Punktdauer von Engrave"/,
    );
    assert.match(rows, /name="laser-dpi" value="300"/);
    assert.doesNotMatch(
      rows.slice(
        rows.indexOf('data-layer="engrave"'),
        rows.indexOf('data-layer="layer-1"'),
      ),
      /name="laser-speed"/,
    );
    // Promptline's other machines: power, speed and passes.
    assert.doesNotMatch(layerRows(welcomeDocument()), /laser-lines|laser-beam/);
    const before = { power: 84, speed: 100, passes: 1, dot: 120, dpi: 300 };
    assert.deepEqual(
      typedLaser(
        { beam: "swing", power: "80", dot: "150", dpi: "", passes: "2" },
        before,
      ),
      { power: 80, speed: 100, passes: 2, dot: 150, beam: "swing" },
    );
    assert.deepEqual(
      typedLaser(
        { power: "50", speed: "", passes: "", lines: "120" },
        undefined,
      ),
      { power: 50, speed: 100, passes: 1, lines: 120 },
    );
    assert.equal(typedLaser({ power: "", dot: "" }, before), undefined);
    assert.equal(typedLaser({ power: "50", dot: "10" }, before), null);
    assert.equal(typedLaser({ power: "x" }, undefined), null);
    // A power left empty beside other values is wrong.
    assert.equal(typedLaser({ power: "", speed: "100" }, undefined), null);
  });

  it("are set by the chat", () => {
    const space = {
      history: new History(onX1()),
      client: "Test agent",
      changed: () => {},
    };
    const tool = TOOLS.find((each) => each.name === "update_layer");
    tool?.run(
      space as Workspace,
      {
        id: "engrave",
        process: "engrave-raster",
        module: "20@blue",
        laser: {
          power: 84,
          speed: 100,
          passes: 1,
          dot: 120,
          dpi: 300,
          beam: "swing",
        },
      } as never,
    );
    assert.deepEqual(space.history.document.layers[1]?.laser, {
      power: 84,
      speed: 100,
      passes: 1,
      dot: 120,
      dpi: 300,
      beam: "swing",
    });
  });
});
