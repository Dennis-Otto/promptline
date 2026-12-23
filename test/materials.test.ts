import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { strFromU8, unzipSync } from "fflate";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { layerPatchEdit, layerRows } from "../src/renderer/layers.ts";
import { History } from "../src/shared/document/history.ts";
import { kerfTestEdit } from "../src/shared/document/kerf-test.ts";
import { modulesEdit } from "../src/shared/document/material-library.ts";
import {
  chooseMaterialEdit,
  DEFAULT_MODULES,
  laserProblem,
  MATERIALS,
  type Material,
  materialEdit,
  materialOf,
} from "../src/shared/document/materials.ts";
import {
  checkLayer,
  createDocument,
  type Document,
  MAX_KERF,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { testGridEdit } from "../src/shared/document/test-grid.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import { documentXs } from "../src/shared/document/xs.ts";

describe("the materials of the laser", () => {
  it("check the power, the speed and the passes", () => {
    assert.equal(laserProblem({ power: 60, speed: 12, passes: 1 }), null);
    assert.match(
      String(laserProblem({ power: 0, speed: 12, passes: 1 })),
      /power/,
    );
    assert.match(
      String(laserProblem({ power: 50, speed: 2000, passes: 1 })),
      /speed/,
    );
    assert.match(
      String(laserProblem({ power: 50, speed: 10, passes: 1.5 })),
      /1 to 50 times/,
    );
    assert.match(String(laserProblem(null)), /power/);
    assert.throws(
      () =>
        checkLayer({
          id: "cut",
          name: "Cut",
          visible: true,
          locked: false,
          process: "cut",
          laser: { power: 200, speed: 1, passes: 1 },
          objects: [],
        }),
      /The laser of the layer cut: its power/,
    );
    for (const material of MATERIALS) {
      for (const laser of Object.values(material.laser)) {
        assert.equal(laserProblem(laser), null, material.id);
      }
      // Each material to cut names a kerf that a layer takes.
      assert.equal(
        material.laser.cut === undefined ||
          (material.kerf !== undefined &&
            material.kerf > 0 &&
            material.kerf <= MAX_KERF),
        true,
        material.id,
      );
    }
    // Poplar plywood, as xTool sells it, in three thicknesses.
    assert.deepEqual(
      MATERIALS.filter((each) => each.id.startsWith("poplar")).map(
        (each) => each.thickness,
      ),
      [3, 4, 6],
    );
  });

  it("set each layer by its process, and say where none fits", () => {
    const document = welcomeDocument();
    const plywood = materialOf("plywood-3");
    assert.ok(plywood);
    const made = materialEdit(document, plywood);
    assert.equal(made.label, "Set the material Birch plywood 3 mm");
    const set = applyAll(document, made.operations).document;
    assert.deepEqual(
      set.layers.map((layer) => [layer.process, layer.laser]),
      [
        ["cut", { power: 60, speed: 12, passes: 1 }],
        ["engrave-vector", { power: 20, speed: 300, passes: 1 }],
      ],
    );
    // The layer to cut takes the kerf of the material, the engraving none.
    assert.deepEqual(
      set.layers.map((layer) => layer.kerf),
      [0.15, undefined],
    );
    // A material whose kerf nobody gave takes the kerf of the one before away, and
    // leaves a layer without one alone.
    const { kerf: _kerf, ...felt } = {
      ...(materialOf("plywood-3") as Material),
      id: "own-felt",
      name: { en: "Felt", de: "Filz" },
    };
    const without = applyAll(set, chooseMaterialEdit(set, felt).operations);
    assert.equal(without.document.layers[0]?.kerf, undefined);
    const never = chooseMaterialEdit(document, felt).operations[0];
    assert.deepEqual(never, {
      type: "update-layer",
      id: document.layers[0]?.id,
      patch: { laser: felt.laser.cut },
    });
    // Slate has nothing to cut; it sets the engraving alone.
    const slate = applyAll(
      document,
      materialEdit(document, materialOf("slate") as never).operations,
    ).document;
    assert.equal(slate.layers[0]?.laser, undefined);
    const cutOnly = applyAll(document, [
      { type: "update-layer", id: "engrave", patch: { process: "cut" } },
    ]).document;
    assert.throws(
      () => materialEdit(cutOnly, materialOf("slate") as never, "de"),
      /Schiefer has no values/,
    );
    assert.equal(materialOf("gold"), null);
  });

  it("leave the cells of a material test, the comb of a kerf test and an inlay as they are", () => {
    const words = (text: string, size: number) =>
      `M0 0 h${text.length * size * 0.6} v${size} h-${text.length * size * 0.6} Z`;
    let document = createDocument({ width: 615, height: 320, machine: "x1" });
    const add = (operations: readonly Operation[]) => {
      document = applyAll(document, operations).document;
    };
    const values = [10, 20].flatMap((power) =>
      [100, 200].map((speed) => ({ power, speed, passes: 1 })),
    );
    add(
      testGridEdit(
        document,
        { process: "score", powers: [10, 20], speeds: [100, 200] },
        words,
      ).operations,
    );
    add(kerfTestEdit(document, { kerfs: [0.1, 0.2] }, words).operations);
    const steel = { power: 90, speed: 3, passes: 2 };
    const own = {
      visible: true,
      locked: false,
      process: "cut",
      objects: [],
    } as const;
    add([
      {
        type: "add-group",
        group: {
          id: "star",
          name: "Insert 1",
          inlay: { part: "insert", number: 1, kerf: 0.3 },
        },
      },
      {
        type: "add-layer",
        layer: { ...own, id: "insert", name: "Insert", laser: steel },
        index: 0,
      },
      {
        type: "add-layer",
        layer: { ...own, id: "plain", name: "Plain" },
        index: 0,
      },
      {
        type: "add-object",
        layer: "insert",
        index: 0,
        object: {
          id: "insert-1",
          kind: "rect",
          name: "Insert 1",
          width: 5,
          height: 5,
          cornerRadius: 0,
          transform: [1, 0, 0, 1, 500, 200],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: null,
          group: "star",
        },
      },
    ]);
    const of = (drawn: Document, name: RegExp) =>
      drawn.layers.filter((layer) => name.test(layer.name));
    const cells = (drawn: Document) =>
      of(drawn, /^Test \d/).map((layer) => layer.laser);
    assert.deepEqual(cells(document), values);
    const plywood = materialOf("plywood-3") as Material;
    const set = applyAll(
      document,
      chooseMaterialEdit(document, plywood).operations,
    ).document;
    assert.deepEqual(cells(set), values);
    assert.deepEqual(
      [...of(set, /^(Insert|Plain|Kerf test)$/)]
        .map(({ name, laser, kerf }) => [name, laser, kerf] as const)
        .sort(([one], [two]) => one.localeCompare(two)),
      [
        ["Insert", steel, undefined],
        // The cut of the comb takes the power of the material, but no kerf, which it tells.
        ["Kerf test", plywood.laser.cut, undefined],
        ["Plain", plywood.laser.cut, 0.15],
      ],
    );
    // Nor does another module change them, which the answer says.
    const made = modulesEdit(set, ["cut", "score"], {
      ...DEFAULT_MODULES,
      cut: "20@blue",
      score: "20@blue",
    });
    const diode = applyAll(set, made.operations).document;
    assert.deepEqual(cells(diode), values);
    assert.deepEqual(of(diode, /^Insert$/)[0]?.laser, steel);
    assert.deepEqual(
      of(diode, /^Kerf test$/)[0]?.laser,
      plywood.modules?.["20@blue"]?.cut,
    );
    assert.equal(made.kept.length, values.length + 1);
  });

  it("go to xTool Studio with the objects of their layers", () => {
    const document = applyAll(
      { ...welcomeDocument(), artboard: { width: 615, height: 320 } },
      materialEdit(welcomeDocument(), materialOf("plywood-3") as never)
        .operations,
    ).document;
    let counter = 0;
    const next = () => {
      counter += 1;
      return `id-${counter}`;
    };
    const files = unzipSync(documentXs(document, "Plate", 1, next).bytes);
    const profiles = JSON.parse(strFromU8(files["profiles.json"] as Uint8Array))
      .profiles as Record<
      string,
      { processingType: string; values: Record<string, unknown> }
    >;
    const cut = Object.values(profiles).find(
      (profile) => profile.processingType === "VECTOR_CUTTING",
    );
    assert.deepEqual(
      [cut?.values.power, cut?.values.speed, cut?.values.repeat],
      [60, 12, 1],
    );
  });

  it("go to xTool Studio on an artboard of no machine too, with the X1", () => {
    // A material test on the artboard of 300 × 200 mm, which is no machine's.
    const document = applyAll(
      welcomeDocument(),
      materialEdit(welcomeDocument(), materialOf("plywood-3") as never)
        .operations,
    ).document;
    assert.notEqual(document.artboard.width, 615);
    let counter = 0;
    const files = unzipSync(
      documentXs(document, "Test", 1, () => {
        counter += 1;
        return `id-${counter}`;
      }).bytes,
    );
    const project = JSON.parse(
      strFromU8(files["project.json"] as Uint8Array),
    ) as { activeDeviceId: string };
    assert.equal(project.activeDeviceId, "JS001-1");
    const device = JSON.parse(
      strFromU8(files["devices/device-JS001-1.json"] as Uint8Array),
    ) as {
      processing: Record<
        string,
        { modes: { LASER_PLANE: { bindings: { displayIds: string[] }[] } } }
      >;
    };
    const bindings = Object.values(device.processing)[0]?.modes.LASER_PLANE
      .bindings;
    assert.ok(bindings && bindings.length > 0);
    assert.ok(bindings.every((binding) => binding.displayIds.length > 0));
  });

  it("are set by the agent, and on a layer by its fields", () => {
    const space: Workspace = {
      history: new History(welcomeDocument()),
      client: "Claude Code",
      changed: () => {},
    };
    const run = (name: string, args: Record<string, unknown>) =>
      (TOOLS.find((each) => each.name === name) as (typeof TOOLS)[number]).run(
        space,
        args as never,
      );
    assert.deepEqual(run("set_material", { material: "acrylic-3" }), {
      layers: ["layer-1", "engrave"],
    });
    run("update_layer", {
      id: "layer-1",
      laser: { power: 50, speed: 10, passes: 2 },
    });
    assert.deepEqual(space.history.document.layers[0]?.laser, {
      power: 50,
      speed: 10,
      passes: 2,
    });
    run("update_layer", { id: "layer-1", laser: null });
    assert.equal(space.history.document.layers[0]?.laser, undefined);
    // The fields of a layer, and the steps that set and take them.
    const html = layerRows(space.history.document);
    assert.match(html, /name="laser-power" value="18"/);
    assert.equal(
      layerPatchEdit(space.history.document, "engrave", {
        laser: { power: 30, speed: 300, passes: 1 },
      })?.label,
      "Set the laser of Engrave to 30 % at 300 mm/s",
    );
    assert.equal(
      layerPatchEdit(space.history.document, "engrave", { laser: undefined })
        ?.label,
      "Take the laser of Engrave away",
    );
  });
});
