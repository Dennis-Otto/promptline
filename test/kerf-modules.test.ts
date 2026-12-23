/** The kerf of a material for each laser module of the X1, from the test that tells it to the design that takes it. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MaterialStore } from "../src/main/material-store.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import {
  kerfTestSheetHtml,
  kerfTestSummary,
  readKerfTestSheet,
} from "../src/renderer/kerf-test-sheet.ts";
import { kerfOffer, testView } from "../src/renderer/material-test-view.ts";
import {
  materialDetailHtml,
  sheetMaterial,
} from "../src/renderer/materials-sheet.ts";
import { boxEdit } from "../src/shared/document/box.ts";
import { History } from "../src/shared/document/history.ts";
import { inlaySide } from "../src/shared/document/inlay.ts";
import {
  kerfOfMaterial,
  kerfPlan,
  kerfTestHint,
} from "../src/shared/document/kerf-apply.ts";
import {
  kerfTestEdit,
  kerfTestModule,
  materialKerfTest,
} from "../src/shared/document/kerf-test.ts";
import {
  layerModuleEdit,
  materialFrom,
  modulesEdit,
  presetsOf,
  startOfMaterial,
  valuesOfProcess,
  withMaterialValues,
} from "../src/shared/document/material-library.ts";
import {
  chooseMaterialEdit,
  DEFAULT_MODULES,
  kerfMeasuredOn,
  kerfOnModule,
  kerfToStart,
  type LaserModule,
  MATERIALS,
  type Material,
  materialKerf,
  materialOf,
  type ProcessModules,
  withMaterialKerf,
} from "../src/shared/document/materials.ts";
import {
  createDocument,
  type Document,
  type Layer,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";

const PLYWOOD = materialOf("plywood-3") as Material;
const CO2: LaserModule = "55@co2";
const DIODE: LaserModule = "20@blue";
const ON_DIODE: ProcessModules = { ...DEFAULT_MODULES, cut: DIODE };
/** Plywood whose kerf was measured on both modules, 0.12 mm on the CO2 and 0.2 mm on the diode. */
const BOTH = withMaterialKerf(withMaterialKerf(PLYWOOD, 0.12, CO2), 0.2, DIODE);

function layer(id: string, more: Partial<Layer> = {}): Layer {
  return {
    id,
    name: id,
    visible: true,
    locked: false,
    process: "cut",
    objects: [],
    ...more,
  };
}

/** A drawing of plywood with these layers, and nothing on them. */
function drawing(...layers: Layer[]): Document {
  return {
    ...createDocument({ width: 600, height: 400 }),
    layers,
    material: { id: PLYWOOD.id, name: PLYWOOD.name.en },
  };
}

/** A kerf test of plywood for a module, laid out on a drawing. */
function tested(
  document: Document,
  module?: LaserModule,
  modules = DEFAULT_MODULES,
) {
  const test = materialKerfTest({ material: PLYWOOD, module, modules });
  assert.ok(typeof test !== "string");
  const made = kerfTestEdit(document, test, () => null);
  return { ...made, document: applyAll(document, made.operations).document };
}

/** A box that makes up for a kerf of 0.1 mm, on a layer to cut of its own. */
function boxed(document: Document, on: string) {
  const made = boxEdit(
    document,
    { width: 60, depth: 40, height: 30, thickness: 3, kerf: 0.1 },
    { x: 10, y: 10, layer: on, name: `Box on ${on}` },
  );
  return applyAll(document, made.operations).document;
}

describe("the kerf of a material for a module", () => {
  it("is its own where it was measured, else the one of the material", () => {
    assert.equal(materialKerf(PLYWOOD, DIODE), 0.15);
    assert.equal(kerfMeasuredOn(PLYWOOD, DIODE), false);
    // What a new box starts with: none measured is 0, not a kerf that nobody knows.
    assert.equal(kerfToStart(PLYWOOD, DIODE), PLYWOOD.kerf);
    assert.equal(kerfToStart({ ...PLYWOOD, kerfs: { [DIODE]: 0 } }, DIODE), 0);
    const { kerf: _, ...unknown } = PLYWOOD;
    assert.equal(kerfToStart(unknown, DIODE), undefined);
    assert.deepEqual(
      [materialKerf(BOTH, CO2), materialKerf(BOTH, DIODE)],
      [0.12, 0.2],
    );
    assert.equal(kerfMeasuredOn(BOTH, DIODE), true);
    assert.equal(kerfMeasuredOn(BOTH, "5@uv"), false);
    // One measured before each module had its own counts for every module.
    const older = { ...PLYWOOD, kerfMeasured: true as const };
    assert.equal(kerfMeasuredOn(older, DIODE), true);
    // The estimate of the others stays, and so does one measured for them all.
    assert.equal(BOTH.kerf, 0.15);
    // A cut too fine to make up for has none, and is measured.
    const fine = withMaterialKerf(PLYWOOD, 0, DIODE);
    assert.equal(materialKerf(fine, DIODE), undefined);
    assert.equal(kerfMeasuredOn(fine, DIODE), true);
  });

  it("is given and taken away for one module or for them all", () => {
    assert.deepEqual(withMaterialKerf(BOTH, null, DIODE).kerfs, {
      [CO2]: 0.12,
    });
    assert.equal(
      "kerfs" in
        withMaterialKerf(withMaterialKerf(BOTH, null, DIODE), null, CO2),
      false,
    );
    const all = withMaterialKerf(BOTH, 0.18);
    assert.deepEqual(
      [all.kerf, all.kerfMeasured, all.kerfs],
      [0.18, true, BOTH.kerfs],
    );
    const none = withMaterialKerf(all, 0);
    assert.deepEqual(["kerf" in none, none.kerfMeasured], [false, true]);
    const forgotten = withMaterialKerf(all, null);
    assert.deepEqual(
      ["kerf" in forgotten, "kerfMeasured" in forgotten],
      [false, false],
    );
  });

  it("is read from the file of the library, a wrong one left out", () => {
    assert.deepEqual(materialFrom({ ...BOTH })?.kerfs, BOTH.kerfs);
    assert.deepEqual(
      materialFrom({
        ...PLYWOOD,
        kerfs: { [CO2]: 0, [DIODE]: 3, "5@uv": "0.1", "9@x": 0.1 },
      })?.kerfs,
      { [CO2]: 0 },
    );
    assert.equal(
      "kerfs" in
        (materialFrom({ ...PLYWOOD, kerfs: { [DIODE]: -1 } }) as Material),
      false,
    );
  });

  it("is the one of the CO2 for a material that starts from another", () => {
    assert.deepEqual(startOfMaterial(BOTH), {
      thickness: 3,
      laser: PLYWOOD.laser,
      kerf: 0.12,
    });
    assert.deepEqual(startOfMaterial({ thickness: 3, laser: {} }), {
      thickness: 3,
      laser: {},
    });
  });
});

describe("a layer to cut", () => {
  it("takes the kerf of the module that runs it with the material", () => {
    const document = drawing(
      layer("a"),
      layer("b", { module: DIODE }),
      layer("c", { process: "score" }),
    );
    const { operations } = chooseMaterialEdit(document, BOTH);
    const { layers } = applyAll(document, operations).document;
    assert.deepEqual(
      layers.map((each) => each.kerf),
      [0.12, 0.2, undefined],
    );
    assert.equal(presetsOf(BOTH, "cut", DIODE)[0]?.kerf, 0.2);
    assert.equal(presetsOf(BOTH, "cut")[0]?.kerf, 0.12);
    assert.equal(
      valuesOfProcess(document, null, "cut", ON_DIODE, [BOTH]).kerf,
      0.2,
    );
    assert.deepEqual(
      valuesOfProcess(
        createDocument({ width: 9, height: 9 }),
        null,
        "cut",
        ON_DIODE,
        [BOTH],
      ),
      {},
    );
    const [added] = withMaterialValues(
      document,
      [{ type: "add-layer", layer: layer("d"), index: 0 }],
      ON_DIODE,
      [BOTH],
    );
    assert.equal(added?.type === "add-layer" && added.layer.kerf, 0.2);
  });

  it("changes its kerf with its module, but not one that the user gave it", () => {
    const on = (
      kerf: number | undefined,
      material = BOTH,
      module: LaserModule = DIODE,
    ) => kerfOnModule(material, { process: "cut", kerf }, module);
    // From the material's estimate, or its kerf on the module before, to that of the new one.
    assert.deepEqual(on(0.15), { kerf: 0.2 });
    assert.deepEqual(on(0.12), { kerf: 0.2 });
    assert.deepEqual(on(0.2), {});
    // One measured for the module comes before one typed in for another.
    assert.deepEqual(on(0.3), { kerf: 0.2 });
    // Where only another was measured, the estimate, but a typed one stays.
    assert.deepEqual(on(0.12, BOTH, "5@uv"), { kerf: 0.15 });
    assert.deepEqual(on(0.3, BOTH, "5@uv"), {});
    assert.deepEqual(on(undefined, withMaterialKerf(BOTH, 0, CO2), "5@uv"), {
      kerf: 0.15,
    });
    assert.deepEqual(kerfOnModule(BOTH, { process: "score" }, DIODE), {});
  });

  it("takes the kerf as the settings or its select choose another module", () => {
    const document = tested(drawing(layer("a", { kerf: 0.12 })), CO2).document;
    const settings = modulesEdit(document, ["cut"], ON_DIODE, [BOTH]);
    const after = applyAll(document, settings.operations).document;
    assert.equal(after.layers[0]?.kerf, 0.2);
    // The comb of a kerf test never makes up for one.
    assert.ok(after.layers.slice(1).every((each) => each.kerf === undefined));
    const chosen = layerModuleEdit(document, "a", DIODE, DEFAULT_MODULES, [
      BOTH,
    ]);
    assert.deepEqual(chosen?.operations[0], {
      type: "update-layer",
      id: "a",
      patch: { kerf: 0.2, module: DIODE, laser: PLYWOOD.modules?.[DIODE]?.cut },
    });
    const comb = document.layers.find(
      (each) => each.process === "cut" && each.id !== "a",
    ) as Layer;
    const other = layerModuleEdit(document, comb.id, DIODE, DEFAULT_MODULES, [
      BOTH,
    ]);
    assert.ok(
      other && !("kerf" in (other.operations[0] as { patch: object }).patch),
    );
  });
});

describe("a kerf test of a module", () => {
  it("is cut with its values on it, and says which module it was", () => {
    const document = drawing();
    const diode = tested(document, DIODE);
    const cut = diode.document.layers.find((each) => each.process === "cut");
    assert.equal(cut?.module, DIODE);
    assert.deepEqual(cut?.laser, PLYWOOD.modules?.[DIODE]?.cut);
    assert.equal(
      diode.document.groups?.[diode.group]?.name,
      "Birch plywood 3 mm · Diode 20 W · Kerf (mm)",
    );
    assert.equal(
      kerfTestModule(diode.document, diode.group, DEFAULT_MODULES),
      DIODE,
    );
    // Where the settings choose the module already, the layer follows them.
    const follows = tested(document, undefined, ON_DIODE);
    assert.equal(
      follows.document.layers.find((each) => each.process === "cut")?.module,
      undefined,
    );
    assert.equal(
      kerfTestModule(follows.document, follows.group, ON_DIODE),
      DIODE,
    );
    // A group without a layer to cut any more is of the settings' module.
    assert.equal(kerfTestModule(document, "gone", ON_DIODE), DIODE);
  });

  it("has no power and speed where Promptline knows none for the module", () => {
    const oak = materialOf("plywood-6") as Material;
    const test = materialKerfTest({ material: oak, module: DIODE });
    assert.ok(typeof test !== "string" && test.laser === undefined);
    const values = {
      from: "0.05",
      to: "0.35",
      step: "0.05",
      tab: "6",
      depth: "10",
    };
    const read = readKerfTestSheet(
      { ...values, material: oak.id, module: DIODE },
      "en",
      MATERIALS,
    );
    assert.match(
      kerfTestSummary(read),
      /^7 slots, about 87 × 23 mm\. Promptline knows no power and speed/,
    );
    // The sheet starts with the module of the settings, which a value it doesn't know leaves.
    assert.match(
      kerfTestSheetHtml("de", MATERIALS, oak.id, ON_DIODE),
      /<option value="20@blue" selected>Diode 20 W</,
    );
    const same = readKerfTestSheet(
      { ...values, material: oak.id, module: "?" },
      "en",
      MATERIALS,
      ON_DIODE,
    );
    assert.ok(
      typeof same !== "string" &&
        same.module === undefined &&
        same.laser === undefined,
    );
  });

  it("offers its slots as the kerf of its module in the inspector", () => {
    const { document, comb } = tested(drawing(), DIODE);
    const view = testView(
      document,
      [comb],
      null,
      [BOTH],
      "en",
      DEFAULT_MODULES,
    );
    assert.match(
      view?.hint ?? "",
      /cut by the Diode 20 W\. The kerf is 0\.2 mm now\.$/,
    );
    assert.deepEqual(
      view?.actions
        .filter((each) => each.pressed)
        .map((each) => [each.act, each.hint]),
      [
        [
          "test:kerf:0.2",
          "Keep 0.2 mm as the kerf of Birch plywood 3 mm on the Diode 20 W",
        ],
      ],
    );
  });
});

describe("the design brought to the kerf", () => {
  it("takes for each part and layer the one of its module", () => {
    let document = drawing(
      layer("a", { kerf: 0.15 }),
      layer("b", { kerf: 0.15, module: DIODE }),
    );
    document = boxed(boxed(document, "a"), "b");
    document = {
      ...document,
      parameters: { kerf: { name: "kerf", expression: "0.1" } },
    };
    const plan = kerfPlan(document, kerfOfMaterial(BOTH, DEFAULT_MODULES));
    assert.deepEqual(
      plan.changes.map(({ name, from, to }) => [name, from, to]),
      [
        ["Box on a", 0.1, 0.12],
        ["Box on b", 0.1, 0.2],
        ["a", 0.15, 0.12],
        ["b", 0.15, 0.2],
        ["kerf", 0.1, 0.12],
      ],
    );
    assert.deepEqual(plan.kerfs, [0.12, 0.2]);
    assert.equal(plan.label, "Apply the kerf of 0.12 and 0.2 mm to the design");
    assert.equal(kerfOffer(document, BOTH)?.kerf, "0.12 mm / 0.2 mm");
    // Only what was measured is offered: what the diode cuts waits for its own test.
    const co2 = withMaterialKerf(PLYWOOD, 0.12, CO2);
    assert.deepEqual(
      kerfOffer(document, co2)?.plan.changes.map((each) => each.name),
      ["Box on a", "a", "kerf"],
    );
    const diode = withMaterialKerf(PLYWOOD, 0.2, DIODE);
    assert.deepEqual(
      kerfOffer(document, diode)?.plan.changes.map((each) => each.name),
      ["Box on b", "b"],
    );
  });

  it("offers a kerf test for the module that cuts it and has none measured", () => {
    const document = boxed(
      drawing(layer("a"), layer("b", { module: DIODE })),
      "b",
    );
    const hint = kerfTestHint(document, [withMaterialKerf(PLYWOOD, 0.12, CO2)]);
    assert.equal(hint?.module, DIODE);
    assert.match(
      hint?.hint ?? "",
      /^The kerf of Birch plywood 3 mm on the Diode 20 W, 0\.15 mm, is an estimate/,
    );
    assert.equal(kerfTestHint(document, [BOTH]), null);
    // A test in the drawing counts only where it is of that module.
    assert.equal(
      kerfTestHint(tested(document, CO2).document, [PLYWOOD])?.test,
      undefined,
    );
    const here = tested(document, DIODE);
    assert.equal(kerfTestHint(here.document, [PLYWOOD])?.test, here.group);
  });

  it("makes an inlay with the kerf and the values of the module", () => {
    const side = inlaySide(BOTH, "en", undefined, ON_DIODE);
    assert.deepEqual(
      [side.kerf, side.cut],
      [0.2, PLYWOOD.modules?.[DIODE]?.cut],
    );
    assert.equal(
      inlaySide(materialOf("plywood-6") as Material, "en", 0.1, ON_DIODE).cut,
      undefined,
    );
  });
});

describe("the sheet of the materials", () => {
  const values = (more: Record<string, string>) => ({
    name: PLYWOOD.name.en,
    thickness: "3",
    kerf: "0.15",
    ...Object.fromEntries(
      Object.entries(PLYWOOD.laser).flatMap(([process, laser]) =>
        Object.entries(laser).map(([key, value]) => [
          `${process}:standard:${key}`,
          String(value),
        ]),
      ),
    ),
    ...more,
  });

  it("shows a field for the kerf of each module, open where one was measured", () => {
    const listed = { ...BOTH, origin: "edited" as const };
    const html = materialDetailHtml(listed, "de", false);
    assert.match(
      html,
      /<details class="material-kerfs" open><summary class="material-kerfs-title">Fuge je Lasermodul</,
    );
    assert.match(
      html,
      /name="kerf:20@blue" value="0,2" placeholder="wie oben"[^>]*aria-label="Die Fuge mit Diode 20 W in mm"/,
    );
    assert.match(html, /name="kerf:5@uv" value=""/);
    assert.match(
      materialDetailHtml({ ...PLYWOOD, origin: "built-in" }, "en", false),
      /<details class="material-kerfs"><summary /,
    );
  });

  it("reads each field, an empty one as none of its own", () => {
    const read = (more: Record<string, string>, material = BOTH) =>
      sheetMaterial(material, values(more), "en");
    const kerfs = (made: ReturnType<typeof read>) =>
      "material" in made && made.material.kerfs;
    assert.deepEqual(kerfs(read({})), BOTH.kerfs);
    assert.deepEqual(
      kerfs(read({ "kerf:20@blue": "0,25", "kerf:55@co2": "" })),
      { [DIODE]: 0.25 },
    );
    assert.deepEqual(kerfs(read({ "kerf:5@uv": "0" }, PLYWOOD)), { "5@uv": 0 });
    assert.equal(
      kerfs(read({ "kerf:20@blue": "", "kerf:55@co2": "" })),
      undefined,
    );
    for (const wrong of ["wide", "-1", "3"]) {
      assert.deepEqual(read({ "kerf:20@blue": wrong }), {
        refused: "materials.refused.kerf",
        field: "kerf:20@blue",
      });
    }
  });
});

describe("the tools of the chat", () => {
  function workspace(document: Document) {
    const store = new MaterialStore(null);
    const space: Workspace = {
      history: new History(document),
      client: "Test agent",
      changed: () => {},
      materials: store,
    };
    const call = async (name: string, args: Record<string, unknown> = {}) => {
      const tool = TOOLS.find((each) => each.name === name);
      assert.ok(tool, name);
      return (await tool.run(space, args as never)) as Record<string, unknown>;
    };
    return { store, space, call };
  }

  it("keep the kerf of a test for the module that cut it, and bring the design to it", async () => {
    const document = boxed(
      drawing(
        layer("a", { kerf: 0.15 }),
        layer("b", { kerf: 0.15, module: DIODE }),
      ),
      "b",
    );
    const { store, call } = workspace(document);
    const made = await call("make_kerf_test", { module: DIODE });
    assert.deepEqual([made.module, "needs" in made], [DIODE, false]);
    const checked = await call("check_document", {});
    assert.equal((checked.kerfTest as { module: string }).module, DIODE);
    const kept = await call("update_material", {
      id: PLYWOOD.id,
      kerf: 0.2,
      module: DIODE,
    });
    assert.deepEqual(store.find(PLYWOOD.id).kerfs, { [DIODE]: 0.2 });
    assert.match(
      (kept.design as { hint: string }).hint,
      /to 0\.2 mm in one step/,
    );
    const applied = await call("apply_kerf");
    assert.deepEqual([applied.kerf, "kerfs" in applied], [0.2, false]);
    // Nothing left to change: the kerf of the module that the settings cut with.
    assert.equal((await call("apply_kerf")).kerf, 0.15);
    await call("update_material", { id: PLYWOOD.id, kerf: 0.12, module: CO2 });
    await call("update_material", {
      id: PLYWOOD.id,
      kerf: 0.25,
      module: DIODE,
    });
    assert.deepEqual((await call("apply_kerf")).kerfs, [0.12, 0.25]);
    const listed = (await call("list_materials")).materials as {
      id: string;
      kerfs?: object;
    }[];
    assert.deepEqual(listed[0]?.kerfs, { [CO2]: 0.12, [DIODE]: 0.25 });
    await call("update_material", {
      id: PLYWOOD.id,
      kerf: null,
      module: DIODE,
    });
    assert.deepEqual(store.find(PLYWOOD.id).kerfs, { [CO2]: 0.12 });
    await assert.rejects(
      call("update_material", { id: PLYWOOD.id, module: DIODE }),
      /give the kerf with it/,
    );
  });

  it("ask for a kerf where the material has none, and take none that was measured", async () => {
    const slate = { id: "slate", name: "Slate" };
    await assert.rejects(
      workspace({
        ...drawing(layer("a", { kerf: 0.15 })),
        material: slate,
      }).call("apply_kerf"),
      /has no material of the library with a kerf/,
    );
    const { material: _material, ...bare } = drawing(layer("a"));
    await assert.rejects(workspace(bare).call("apply_kerf"), /give the kerf/);
    // Measured as too fine to make up for: the layers give theirs up, once.
    const { call, store } = workspace(drawing(layer("a", { kerf: 0.15 })));
    const { kerf: _kerf, ...plywood } = store.find(PLYWOOD.id);
    store.save({ ...plywood, kerfMeasured: true });
    assert.deepEqual([(await call("apply_kerf")).kerf], [0]);
    const again = await call("apply_kerf");
    assert.deepEqual([again.kerf, again.changed], [0, []]);
  });

  it("say where the user has to find the power and the speed first", async () => {
    const { call } = workspace(drawing());
    const made = await call("make_kerf_test", {
      material: "plywood-6",
      module: DIODE,
    });
    assert.match(
      String(made.needs),
      /^Birch plywood 6 mm has no power and speed to cut on this module/,
    );
    assert.equal(
      (await call("make_kerf_test", { material: "plywood-6" })).module,
      CO2,
    );
  });
});
