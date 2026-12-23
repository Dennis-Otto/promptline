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
import { cuts } from "../src/renderer/material-picker.ts";
import { stepLabel } from "../src/renderer/step-labels.ts";
import { History } from "../src/shared/document/history.ts";
import {
  KERF_RANGE,
  kerfSteps,
  kerfTestEdit,
  materialKerfTest,
} from "../src/shared/document/kerf-test.ts";
import { MATERIALS } from "../src/shared/document/materials.ts";
import type { Document, Path } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { startDocument } from "../src/shared/document/start.ts";
import { LABEL_LASER } from "../src/shared/document/test-grid.ts";

/** Words as wide as their letters at their size, and as high as their size. */
const words = (text: string, size: number) =>
  `M0 0 L${text.length * size} ${size}`;

const birch = MATERIALS.find((each) => each.id === "plywood-3");
const slate = MATERIALS.find((each) => each.id === "slate");
assert.ok(birch && slate);

/** The sheet's values as it starts, in German. */
const START = {
  material: "",
  from: "0,05",
  to: "0,35",
  step: "0,05",
  tab: "6",
  depth: "10",
};

describe("the kerf test", () => {
  it("steps from one kerf to another, and says why not", () => {
    assert.deepEqual(
      kerfSteps(KERF_RANGE.from, KERF_RANGE.to, KERF_RANGE.step),
      [0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35],
    );
    assert.deepEqual(kerfSteps(0, 0.1, 0.03), [0, 0.03, 0.06, 0.09]);
    assert.deepEqual(kerfSteps(0.2, 0.2, 0.05), [0.2]);
    const range = /from 0 to at most 2 mm, the step above 0/;
    assert.match(kerfSteps(0.1, 0.2, 0) as string, range);
    assert.match(kerfSteps(-0.1, 0.2, 0.05) as string, range);
    assert.match(kerfSteps(0.3, 0.2, 0.05) as string, range);
    assert.match(kerfSteps(0.1, 2.5, 0.5) as string, range);
    assert.equal(kerfSteps(0, 2, 0.01), "A kerf test has at most 20 slots.");
  });

  it("is of the material, cut with its values, under its name and the unit", () => {
    const test = materialKerfTest({
      material: birch,
      locale: "de",
      unit: "Fuge (mm)",
      decimal: ",",
      tab: 8,
      depth: 12,
      x: 30,
      y: 40,
    });
    assert.deepEqual(test, {
      kerfs: [0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35],
      title: "Birkensperrholz 3 mm · Fuge (mm)",
      tab: 8,
      depth: 12,
      x: 30,
      y: 40,
      decimal: ",",
      material: { id: "plywood-3", name: "Birkensperrholz 3 mm" },
      laser: birch.laser.cut,
      labelLaser: birch.laser["engrave-vector"],
    });
    // Without a material, the unit alone, and the laser of the layer as it is.
    assert.deepEqual(materialKerfTest({ from: 0.1, to: 0.2, step: 0.1 }), {
      kerfs: [0.1, 0.2],
      title: "Kerf (mm)",
    });
    assert.equal(
      materialKerfTest({ material: slate }),
      "Slate has no values to cut, so it has no kerf to test.",
    );
    assert.match(
      materialKerfTest({ from: 0.5, to: 0.1 }) as string,
      /The kerfs run/,
    );
  });

  it("cuts a comb whose slots are narrower than the tab by twice their kerf, numbered under each", () => {
    const document = startDocument();
    const made = kerfTestEdit(
      document,
      { kerfs: [0.1, 0.2], title: " Probe · Kerf (mm) " },
      words,
    );
    assert.equal(made.label, "Add a kerf test of 2 slots");
    assert.equal(
      stepLabel(made.label, "de"),
      "Fugentest mit 2 Schlitzen hinzufügen",
    );
    const test = applyAll(document, made.operations).document;
    assert.deepEqual(test.groups?.[made.group], {
      id: made.group,
      name: "Probe · Kerf (mm)",
      test: { kind: "kerf", kerfs: [0.1, 0.2] },
    });
    // The comb and the tab are cut without a kerf, and without values of their own.
    const cut = test.layers.find((layer) => layer.name === "Kerf test");
    assert.deepEqual(
      [cut?.process, cut?.laser, cut?.kerf, cut?.objects],
      ["cut", undefined, undefined, [made.comb, made.tab]],
    );
    assert.deepEqual(
      test.layers.find((layer) => layer.name === "Test labels")?.laser,
      LABEL_LASER,
    );
    // The numbers are wider than the tab and 4 mm, so they set the slots 11 mm apart.
    const comb = test.objects[made.comb] as Path;
    assert.deepEqual(comb.transform, [1, 0, 0, 1, 10, 10]);
    assert.match(
      comb.d,
      /^M0 0 L5\.6 0 L5\.6 10 L11\.4 10 L11\.4 0 L16\.7 0 L16\.7 10 L22\.3 10 L22\.3 0 L28 0 L28 21\.\d+ L0 21\.\d+ Z$/,
    );
    const at = (name: string) =>
      Object.values(test.objects).find((each) => each.name === name)?.transform;
    assert.deepEqual(at("0.1"), [1, 0, 0, 1, 14, 22]);
    assert.deepEqual(at("0.2"), [1, 0, 0, 1, 25, 22]);
    // The title is wider than the comb, so it is smaller, to fit.
    const scale = 22 / (17 * 3.5);
    const title = at("Probe · Kerf (mm)");
    assert.equal(title?.[0], scale);
    assert.equal(title?.[3], scale);
    assert.deepEqual(test.objects[made.tab], {
      id: made.tab,
      kind: "rect",
      name: "Tab",
      transform: [1, 0, 0, 1, 43, 10],
      style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
      process: null,
      group: made.group,
      width: 6,
      height: 18,
      cornerRadius: 0,
    });
  });

  it("is cut with the material's values, keeps it, and without a font has no words", () => {
    const document: Document = startDocument();
    const own = materialKerfTest({
      material: birch,
      from: 0,
      to: 0.1,
      step: 0.1,
      x: 0,
      y: 0,
      decimal: ",",
    });
    assert.ok(typeof own !== "string");
    const made = kerfTestEdit(document, own, () => null);
    const test = applyAll(document, made.operations).document;
    assert.deepEqual(test.groups?.[made.group]?.test, {
      kind: "kerf",
      material: { id: "plywood-3", name: "Birch plywood 3 mm" },
      kerfs: [0, 0.1],
    });
    assert.equal(
      test.groups?.[made.group]?.name,
      "Birch plywood 3 mm · Kerf (mm)",
    );
    const cut = test.layers.find((layer) => layer.name === "Kerf test");
    assert.deepEqual(cut?.laser, birch.laser.cut);
    assert.deepEqual(
      test.layers.find((layer) => layer.name === "Test labels")?.laser,
      birch.laser["engrave-vector"],
    );
    // No numbers and no title: the slots as far apart as the tab and 4 mm, the comb 18 mm high.
    assert.equal(
      Object.values(test.objects).filter((each) => each.kind === "path").length,
      1,
    );
    assert.equal(
      (test.objects[made.comb] as Path).d,
      "M0 0 L5 0 L5 10 L11 10 L11 0 L15.1 0 L15.1 10 L20.9 10 L20.9 0 L26 0 L26 18 L0 18 Z",
    );
    // A title without points measures nothing, so the group takes the name of a kerf test.
    const bare = applyAll(
      document,
      kerfTestEdit(document, { kerfs: [0.1], title: " " }, () => "").operations,
    ).document;
    assert.equal(Object.values(bare.groups ?? {})[0]?.name, "Kerf test");
    // A title that fits keeps its size.
    const wide = applyAll(
      document,
      kerfTestEdit(document, { kerfs: [0.1, 0.2, 0.3], title: "Ab" }, words)
        .operations,
    ).document;
    assert.equal(
      Object.values(wide.objects).find((each) => each.name === "Ab")
        ?.transform[0],
      1,
    );
  });

  it("refuses slots that a tab doesn't fit, and slots too many or too deep", () => {
    const document = startDocument();
    const refused = (test: Parameters<typeof kerfTestEdit>[1]) => () =>
      kerfTestEdit(document, test, words);
    assert.throws(refused({ kerfs: [] }), /1 to 20 slots/);
    assert.throws(
      refused({ kerfs: Array.from({ length: 21 }, () => 0.1) }),
      /1 to 20 slots/,
    );
    assert.throws(refused({ kerfs: [3] }), /Each kerf is 0 to 2 mm/);
    assert.throws(refused({ kerfs: [-0.1] }), /Each kerf is 0 to 2 mm/);
    assert.throws(refused({ kerfs: [2], tab: 4 }), /each slot is 1 mm/);
    assert.throws(refused({ kerfs: [0.1], tab: 60 }), /at most 50 mm/);
    assert.throws(refused({ kerfs: [0.1], depth: 2 }), /3 to 50 mm deep/);
    assert.throws(refused({ kerfs: [0.1], depth: 51 }), /3 to 50 mm deep/);
  });
});

describe("the sheet of a kerf test", () => {
  it("offers the materials that the laser cuts, the one chosen selected", () => {
    assert.equal(cuts(birch), true);
    assert.equal(cuts(slate), false);
    const html = kerfTestSheetHtml("de", MATERIALS, "plywood-3");
    assert.match(
      html,
      /<option value="plywood-3" selected>Birkensperrholz 3 mm<\/option>/,
    );
    assert.doesNotMatch(html, /value="slate"/);
    assert.match(html, /name="from" value="0,05"/);
    assert.match(html, /name="to" value="0,35"/);
    assert.match(html, /name="step" value="0,05"/);
    assert.match(html, /name="tab" value="6"/);
    assert.match(html, /name="depth" value="10"/);
    assert.match(html, /title="Vom weitesten bis zum engsten Schlitz, in mm"/);
    assert.match(html, /data-kerf="cancel"/);
    // A material that isn't cut is no choice, so none is chosen; the picker is the same
    // as everywhere, of the materials that the laser cuts.
    assert.match(
      kerfTestSheetHtml("en", MATERIALS, "slate"),
      /<select name="material" data-picker data-chosen="" data-none="No material" data-none-always data-cuts-only><option value="" selected>No material<\/option>/,
    );
    assert.match(html, /Materialien bearbeiten …<\/option><\/select>/);
    assert.match(kerfTestSheetHtml(), /name="from" value="0.05"/);
  });

  it("makes the test of its values, and says how large it is", () => {
    const test = readKerfTestSheet(
      { ...START, material: "plywood-3" },
      "de",
      MATERIALS,
    );
    assert.ok(typeof test !== "string");
    assert.deepEqual(test.kerfs, [0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35]);
    assert.equal(test.title, "Birkensperrholz 3 mm · Fuge (mm)");
    assert.deepEqual([test.tab, test.depth, test.decimal], [6, 10, ","]);
    assert.equal(kerfTestSummary(test, "de"), "7 Schlitze, etwa 87 × 23 mm");
    const plain = readKerfTestSheet({ ...START, material: "own-lost" });
    assert.ok(typeof plain !== "string");
    assert.equal(plain.material, undefined);
    assert.equal(plain.title, "Kerf (mm)");
    assert.equal(
      kerfTestSummary({ kerfs: [0.1, 0.2], tab: 3, depth: 5 }),
      "2 slots, about 32 × 18 mm",
    );
    assert.equal(
      kerfTestSummary({ kerfs: [0.1, 0.2] }),
      "2 slots, about 37 × 23 mm",
    );
    assert.equal(kerfTestSummary("Not a test."), "");
  });

  it("says why values are no test", () => {
    const refused = (values: Record<string, string>) =>
      readKerfTestSheet({ ...START, ...values });
    const range =
      "The kerf goes from 0 to 2 mm, the step above 0, at most 20 slots.";
    assert.equal(refused({ from: "x" }), range);
    assert.equal(refused({ to: "" }), range);
    assert.equal(refused({ step: "0" }), range);
    assert.equal(refused({ step: "0,001" }), range);
    assert.match(refused({ tab: "" }) as string, /The tab is wider/);
    assert.match(refused({ depth: "x" }) as string, /The tab is wider/);
    assert.match(refused({ tab: "60" }) as string, /The tab is wider/);
    assert.match(refused({ tab: "1,5" }) as string, /The tab is wider/);
    assert.match(refused({ depth: "2" }) as string, /The tab is wider/);
    assert.match(refused({ depth: "51" }) as string, /The tab is wider/);
    assert.match(
      readKerfTestSheet(
        { ...START, material: "slate" },
        "en",
        MATERIALS,
      ) as string,
      /Slate has no values to cut/,
    );
    assert.equal(
      readKerfTestSheet({}, "de"),
      "Die Fuge reicht von 0 bis 2 mm, der Schritt über 0, höchstens 20 Schlitze.",
    );
  });
});

describe("the kerf test of the agent", () => {
  function workspace(document: Document = startDocument()) {
    const space: Workspace = {
      history: new History(document),
      client: "Claude Code",
      changed: () => {},
      materials: new MaterialStore(null, {
        decode: () => ({ data: new Uint8ClampedArray(4), width: 1, height: 1 }),
        jpeg: () => new Uint8Array(),
      }),
    };
    const tool = TOOLS.find((each) => each.name === "make_kerf_test");
    assert.ok(tool);
    const call = (args: Record<string, unknown>) =>
      tool.run(space, args as never) as Promise<Record<string, unknown>>;
    return { space, call };
  }

  it("lays out the comb and the tab as one step, of the material named or the drawing's", async () => {
    const { space, call } = workspace();
    const steps = space.history.steps.length;
    const made = await call({
      material: "plywood-3",
      from: 0.1,
      to: 0.3,
      step: 0.1,
      language: "de",
    });
    assert.equal(space.history.steps.length, steps + 1);
    assert.deepEqual(made.kerfs, [0.1, 0.2, 0.3]);
    assert.equal(made.material, "plywood-3");
    const document = space.history.document;
    assert.equal(
      document.groups?.[made.group as string]?.name,
      "Birkensperrholz 3 mm · Fuge (mm)",
    );
    assert.ok(
      Object.values(document.objects).some((each) => each.name === "0,2"),
    );
    assert.equal(document.objects[made.tab as string]?.name, "Tab");
    assert.equal(document.objects[made.comb as string]?.name, "Kerf comb");
    // Without a material, the drawing's; without one there, none.
    const plain = await workspace().call({ tab: 5, depth: 8, x: 100, y: 100 });
    assert.equal(plain.material, undefined);
    const { call: of } = workspace({
      ...startDocument(),
      material: { id: "plywood-6", name: "Birch plywood 6 mm" },
    });
    assert.equal((await of({})).material, "plywood-6");
    // A material without values to cut has no kerf to test.
    await assert.rejects(
      async () => call({ material: "slate" }),
      /Slate has no values to cut/,
    );
    await assert.rejects(
      async () => call({ from: 0.3, to: 0.1 }),
      /The kerfs run/,
    );
    await assert.rejects(
      async () => call({ material: "own-none" }),
      /no material own-none/,
    );
  });
});
