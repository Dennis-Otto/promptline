import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MaterialStore } from "../src/main/material-store.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import type { Inspection } from "../src/renderer/inspector.ts";
import {
  testMaterial,
  testView,
  withTestView,
} from "../src/renderer/material-test-view.ts";
import { contextMenu } from "../src/renderer/menu.ts";
import { objectAt } from "../src/renderer/tools/select.ts";
import { History } from "../src/shared/document/history.ts";
import { kerfTestEdit } from "../src/shared/document/kerf-test.ts";
import { MATERIALS, type Material } from "../src/shared/document/materials.ts";
import type { Document } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { startDocument } from "../src/shared/document/start.ts";
import {
  materialGrid,
  testCellOf,
  testGridEdit,
} from "../src/shared/document/test-grid.ts";

const birch = MATERIALS.find((each) => each.id === "plywood-3") as Material;
/** A material of the user's own, which no drawing names by its values. */
const probe: Material = {
  id: "own-probe",
  name: { en: "Probe", de: "Muster" },
  thickness: 3,
  laser: {
    cut: { power: 70, speed: 10.5, passes: 2 },
    "engrave-vector": { power: 12, speed: 250, passes: 1 },
  },
};
const LIBRARY = [birch, probe];
const { kerf: _kerf, ...withoutKerf } = birch;

/** A document with a grid of the material, which tries two powers at one speed. */
function gridOf(
  material: Material | null,
  document: Document = startDocument(),
) {
  const made = testGridEdit(
    document,
    materialGrid({
      process: "cut",
      material,
      power: { from: 60, to: 70, steps: 2 },
      speed: { from: 10.5, to: 10.5, steps: 1 },
    }),
    () => null,
  );
  return { ...made, document: applyAll(document, made.operations).document };
}

const PLAIN: Inspection = {
  title: "2 objects",
  detail: "",
  fields: [],
  actions: [{ act: "nest", label: "Nest" }],
  contour: "2",
};

describe("the view of a material test", () => {
  it("names the material of the test, else the drawing's, where the library has it", () => {
    const own = gridOf(probe);
    assert.deepEqual(
      testMaterial(
        own.document,
        { kind: "grid", material: { id: "own-probe", name: "Probe" } },
        LIBRARY,
      ),
      { material: probe, name: "Probe" },
    );
    assert.deepEqual(
      testMaterial(
        own.document,
        { kind: "grid", material: { id: "own-probe", name: "Probe" } },
        [birch],
      ),
      { material: null, name: "Probe" },
    );
    const drawing: Document = {
      ...startDocument(),
      material: { id: "plywood-3", name: "Birke" },
    };
    assert.deepEqual(testMaterial(drawing, { kind: "grid" }, LIBRARY, "de"), {
      material: birch,
      name: "Birke",
    });
    assert.deepEqual(testMaterial(startDocument(), { kind: "grid" }, LIBRARY), {
      material: null,
      name: null,
    });
  });

  it("shows the values of the cell clicked, and keeps them as a preset of the material", () => {
    const { document, cells, group } = gridOf(probe);
    const all = Object.keys(document.objects);
    assert.equal(testView(document, [], null, LIBRARY), null);
    // Before a cell is clicked, how to pick one.
    const unpicked = testView(document, all, null, LIBRARY, "de");
    assert.deepEqual(unpicked, {
      title: "Materialtest",
      detail: "Muster",
      hint: "Nach dem Lasern auf das schönste Feld klicken, dann „Als Preset speichern …“.",
      actions: [],
    });
    const picked = testView(document, all, cells[1] as string, LIBRARY, "de");
    assert.deepEqual(picked?.actions, [
      {
        act: "test:preset",
        label: "Als Preset speichern …",
        hint: "70 %, 10,5 mm/s, 2×",
      },
    ]);
    assert.equal(
      picked?.hint,
      "Feld 70 %, 10,5 mm/s, 2×. „Als Preset speichern …“ behält seine Werte für Muster.",
    );
    // A cell of another grid is no cell of this one.
    const other = gridOf(probe, document);
    assert.deepEqual(
      testView(other.document, all, other.cells[0] as string, LIBRARY)?.actions,
      [],
    );
    assert.equal(document.groups?.[group]?.name, "Probe");
  });

  it("says what is missing where the material isn't in the library or the drawing has none", () => {
    const own = gridOf(probe);
    const ids = Object.keys(own.document.objects);
    const missing = testView(own.document, ids, own.cells[0] as string, [
      birch,
    ]);
    assert.deepEqual(missing, {
      title: "Material test",
      detail: "Probe",
      hint: "Probe isn't in the library on this computer.",
      actions: [],
    });
    const none = gridOf(null);
    assert.deepEqual(testView(none.document, none.cells, null, LIBRARY), {
      title: "Material test",
      detail: "Test grid",
      hint: "Choose the material of the drawing first, to keep what the test shows.",
      actions: [],
    });
  });

  it("offers each slot of a kerf test as the kerf of the material, the one it has pressed", () => {
    const document = startDocument();
    const made = kerfTestEdit(
      document,
      {
        kerfs: [0, 0.15, 0.2],
        title: "Birch plywood 3 mm · Kerf (mm)",
        material: { id: "plywood-3", name: "Birch plywood 3 mm" },
      },
      () => null,
    );
    const test = applyAll(document, made.operations).document;
    const view = testView(test, [made.comb, made.tab], null, LIBRARY, "de");
    assert.deepEqual(
      [view?.title, view?.detail],
      ["Fugentest", "Birkensperrholz 3 mm"],
    );
    assert.equal(
      view?.hint,
      "Stecke die Lasche in die Schlitze: Der engste, in den sie noch fest passt, nennt die Fuge. Klicke seine Zahl, um sie für Birkensperrholz 3 mm, geschnitten mit CO₂ 55 W, zu speichern. Die Fuge ist jetzt 0,15 mm.",
    );
    assert.deepEqual(view?.actions, [
      {
        act: "test:kerf:0",
        label: "0 mm",
        pressed: false,
        hint: "0 mm als Fuge von Birkensperrholz 3 mm mit CO₂ 55 W speichern",
      },
      {
        act: "test:kerf:0.15",
        label: "0,15 mm",
        pressed: true,
        hint: "0,15 mm als Fuge von Birkensperrholz 3 mm mit CO₂ 55 W speichern",
      },
      {
        act: "test:kerf:0.2",
        label: "0,2 mm",
        pressed: false,
        hint: "0,2 mm als Fuge von Birkensperrholz 3 mm mit CO₂ 55 W speichern",
      },
    ]);
    // A material without a kerf of its own has the slot of no kerf pressed.
    const loose = testView(test, [made.comb], null, [withoutKerf]);
    assert.equal(
      loose?.hint,
      "Push the tab into the slots: the narrowest it still goes into, tight, tells the kerf. Click its number to keep it for Birch plywood 3 mm cut by the CO₂ 55 W.",
    );
    assert.deepEqual(
      loose?.actions.map((each) => each.pressed),
      [true, false, false],
    );
    // A kerf test that names no kerfs offers none.
    const bare: Document = {
      ...test,
      groups: {
        [made.group]: {
          id: made.group,
          name: "Probe",
          test: { kind: "kerf", material: { id: "plywood-3", name: "Birch" } },
        },
      },
    };
    assert.deepEqual(testView(bare, [made.comb], null, LIBRARY)?.actions, []);
  });

  it("takes the words and the buttons of the inspection where the selection is a test", () => {
    assert.equal(withTestView(PLAIN, null), PLAIN);
    assert.deepEqual(
      withTestView(PLAIN, {
        title: "Probe",
        detail: "Material test",
        hint: "Click a cell.",
        actions: [],
      }),
      {
        title: "Probe",
        detail: "Material test",
        fields: [],
        hint: "Click a cell.",
        actions: [],
      },
    );
  });

  it("picks a cell that is only an outline by a click inside it", () => {
    const none = () => null;
    // The circles of a cut, 10 mm wide from the corner at 10 mm.
    const { document, cells } = gridOf(probe);
    assert.equal(objectAt(document, [15, 15], 0.5, none), cells[0]);
    assert.equal(objectAt(document, [15, 29], 0.5, none), cells[1]);
    assert.equal(objectAt(document, [15, 22], 0.5, none), null);
    // The tab of a kerf test, a square of no group or of a plain one, are hit at their outline only.
    const kerf = kerfTestEdit(document, { kerfs: [0.1] }, none);
    const cut = applyAll(document, [
      ...kerf.operations,
      { type: "add-group", group: { id: "group-plain", name: "Plain" } },
      ...["group-plain", undefined].map((group, at) => ({
        type: "add-object" as const,
        layer: document.layers[0]?.id as string,
        index: 0,
        object: {
          id: `square-${at}`,
          kind: "rect" as const,
          name: "Square",
          transform: [1, 0, 0, 1, 100 + at * 20, 100] as const,
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: null,
          ...(group ? { group } : {}),
          width: 10,
          height: 10,
          cornerRadius: 0,
        },
      })),
    ]).document;
    const tab = cut.objects[kerf.tab];
    assert.ok(tab?.kind === "rect");
    const [x, y] = [tab.transform[4], tab.transform[5]];
    assert.equal(objectAt(cut, [x + 3, y + 9], 0.5, none), null);
    assert.equal(objectAt(cut, [x, y + 9], 0.5, none), kerf.tab);
    assert.equal(objectAt(cut, [15, 15], 0.5, none), cells[0]);
    assert.equal(objectAt(cut, [105, 105], 0.5, none), null);
    // A square of no group is no test.
    assert.equal(testView(cut, ["square-1"], null, LIBRARY), null);
    assert.equal(objectAt(cut, [125, 105], 0.5, none), null);
    assert.equal(objectAt(cut, [11, 21.5], 0.5, none), null);
  });

  it("offers Save as Preset… first in the menu of a cell", () => {
    const state = {
      selected: 1,
      canPaste: false,
      gridShown: true,
      snapping: true,
    };
    const items = contextMenu({ ...state, testCell: true }, "de");
    assert.deepEqual(items.slice(0, 2), [
      { id: "save-cell-preset", label: "Als Preset speichern …" },
      { separator: true },
    ]);
    assert.ok(
      !contextMenu(state).some(
        (item) => "id" in item && item.id === "save-cell-preset",
      ),
    );
  });
});

describe("the preset of a cell of the agent", () => {
  function workspace(document: Document) {
    const store = new MaterialStore(null, {
      decode: () => ({ data: new Uint8ClampedArray(4), width: 1, height: 1 }),
      jpeg: () => new Uint8Array(),
    });
    const space: Workspace = {
      history: new History(document),
      client: "Claude Code",
      changed: () => {},
      materials: store,
    };
    const call = (name: string, args: Record<string, unknown>) => {
      const tool = TOOLS.find((each) => each.name === name);
      assert.ok(tool, name);
      return tool.run(space, args as never) as Record<string, unknown>;
    };
    return { space, store, call };
  }

  it("keeps the values of a cell as a preset of the material that its grid tests", async () => {
    const { space, store, call } = workspace(startDocument());
    const made = (await call("make_material_test", {
      process: "engrave-vector",
      material: "plywood-3",
      power: { from: 10, to: 30, steps: 3 },
      speed: { from: 200, to: 200, steps: 1 },
    })) as { cells: { id: string; power: number }[] };
    const dark = made.cells.find((each) => each.power === 30);
    assert.ok(dark);
    assert.deepEqual(call("save_preset", { cell: dark.id, name: "Dunkel" }), {
      material: "plywood-3",
      process: "engrave-vector",
      module: "55@co2",
      preset: { id: "preset-1", name: "Dunkel" },
    });
    const kept = store.list().find((each) => each.id === "plywood-3");
    assert.deepEqual(kept?.presets?.["engrave-vector"]?.[0], {
      id: "preset-1",
      name: "Dunkel",
      laser: { power: 30, speed: 200, passes: 1 },
      module: "55@co2",
    });
    // Another material may be named in place of the test's.
    assert.equal(
      call("save_preset", {
        cell: dark.id,
        name: "Dunkel",
        material: "plywood-6",
      }).material,
      "plywood-6",
    );
    // A label, or nothing to keep, says what to name.
    const label = Object.values(space.history.document.objects).find(
      (each) => each.kind === "path",
    );
    assert.throws(
      () => call("save_preset", { cell: label?.id, name: "Dunkel" }),
      /is no cell of a material test/,
    );
    assert.throws(
      () => call("save_preset", { name: "Dunkel" }),
      /Name the layer whose values to keep, or the cell of a material test/,
    );
    assert.equal(testCellOf(space.history.document, dark.id)?.laser.power, 30);
  });

  it("tests the drawing's material unless named, and keeps a cell of a grid of no material for it", async () => {
    const drawing: Document = {
      ...startDocument(),
      material: { id: "plywood-6", name: "Birch plywood 6 mm" },
    };
    const { space, call } = workspace(drawing);
    const made = (await call("make_material_test", { process: "score" })) as {
      cells: { id: string }[];
      group: string;
    };
    assert.equal(made.cells.length, 25);
    assert.equal(
      space.history.document.groups?.[made.group]?.test?.material?.id,
      "plywood-6",
    );
    // A grid that names no material keeps its cell for the drawing's.
    const plain = testGridEdit(
      drawing,
      { process: "score", powers: [10], speeds: [100] },
      () => null,
    );
    const none = workspace(applyAll(drawing, plain.operations).document);
    assert.equal(
      none.call("save_preset", { cell: plain.cells[0], name: "Fein" }).material,
      "plywood-6",
    );
    // A drawing of a material that the library lacks makes a test of no material.
    const lost = workspace({
      ...startDocument(),
      material: { id: "own-oak", name: "Eiche" },
    });
    const oak = (await lost.call("make_material_test", {
      process: "engrave-vector",
    })) as { group: string };
    assert.deepEqual(lost.space.history.document.groups?.[oak.group]?.test, {
      kind: "grid",
    });
  });
});
