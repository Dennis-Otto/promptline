import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MaterialStore } from "../src/main/material-store.ts";
import { INSTRUCTIONS } from "../src/main/mcp/server.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { kerfOffer, testView } from "../src/renderer/material-test-view.ts";
import { stepLabel } from "../src/renderer/step-labels.ts";
import {
  type BoxSize,
  boxEdit,
  boxPanels,
  boxRebuild,
} from "../src/shared/document/box.ts";
import { checkDocument } from "../src/shared/document/check.ts";
import { generatorPath } from "../src/shared/document/generator.ts";
import { History } from "../src/shared/document/history.ts";
import { cutOrderEdit } from "../src/shared/document/job.ts";
import {
  kerfFits,
  kerfPlan,
  kerfTestHint,
} from "../src/shared/document/kerf-apply.ts";
import { kerfTestEdit } from "../src/shared/document/kerf-test.ts";
import { MATERIALS, type Material } from "../src/shared/document/materials.ts";
import {
  MECHANISM_DEFAULTS,
  type Mechanism,
  mechanismEdit,
  mechanismParts,
  mechanismRebuild,
} from "../src/shared/document/mechanism.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  type Id,
  type Path,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import {
  formulaEdit,
  parameterEdit,
} from "../src/shared/document/parametric.ts";
import { assembleParts, withAssembled } from "../src/shared/solid/assemble.ts";
import { solidParts } from "../src/shared/solid/parts.ts";

const birch = MATERIALS.find((each) => each.id === "plywood-3") as Material;
const acrylic = MATERIALS.find((each) => each.id === "acrylic-3") as Material;
const slate = MATERIALS.find((each) => each.id === "slate") as Material;
/** Birch plywood whose kerf a kerf test told. */
const measured = (kerf?: number): Material => {
  const { kerf: _kerf, ...rest } = birch;
  return {
    ...rest,
    ...(kerf === undefined ? {} : { kerf }),
    kerfMeasured: true,
  };
};

const BOX: BoxSize = {
  width: 100,
  depth: 70,
  height: 60,
  thickness: 3,
  kerf: 0.1,
  lid: true,
  hinged: true,
};
const HINGE: Mechanism = {
  ...MECHANISM_DEFAULTS["pin-hinge"],
  thickness: 3,
  kerf: 0.1,
};

/** The paths of a group, in the order of its layer. */
function pathsOf(document: Document, group: Id): Path[] {
  return document.layers.flatMap((layer) =>
    layer.objects
      .map((id) => document.objects[id] as DrawObject)
      .filter(
        (object): object is Path =>
          object.group === group && object.kind === "path",
      ),
  );
}

/**
 * A design of birch plywood on a layer to cut with its kerf of 0.15 mm: a box and a
 * hinge that make up for 0.1 mm themselves, and a box and a latch that make up for none.
 */
function design(material: Material = birch) {
  let document: Document = createDocument({ width: 1200, height: 1200 });
  const add = (operations: readonly Operation[]) => {
    document = applyAll(document, operations).document;
  };
  add([
    {
      type: "update-layer",
      id: "layer-1",
      patch: { name: "Cut", process: "cut", kerf: 0.15 },
    },
    {
      type: "set-material",
      material: { id: material.id, name: material.name.en },
    },
  ]);
  const at = { layer: "layer-1" };
  const box = boxEdit(document, BOX, { x: 10, y: 10, ...at });
  add(box.operations);
  const hinge = mechanismEdit(document, HINGE, { x: 10, y: 500, ...at });
  add(hinge.operations);
  const plain = boxEdit(
    document,
    { ...BOX, kerf: undefined },
    { x: 10, y: 300, ...at },
  );
  add(plain.operations);
  const latch = mechanismEdit(
    document,
    { ...MECHANISM_DEFAULTS.latch, thickness: 3 },
    { x: 400, y: 500, ...at },
  );
  add(latch.operations);
  // A coaster of no group, which the export makes up for by the layer.
  add([
    {
      type: "add-object",
      layer: "layer-1",
      index: 0,
      object: {
        id: "coaster",
        kind: "ellipse",
        name: "Coaster",
        radiusX: 40,
        radiusY: 40,
        transform: [1, 0, 0, 1, 900, 900],
        style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
        process: null,
      },
    },
  ]);
  return {
    document,
    box: box.group,
    panels: box.panels,
    hinge: hinge.group,
    plain: plain.group,
    latch: latch.group,
  };
}

/** Words as wide as their letters at their size, and as high as their size. */
const words = (text: string, size: number) =>
  `M0 0 L${text.length * size} ${size}`;

describe("the measured kerf for the whole design", () => {
  it("draws each box and kit with a kerf of its own again with it, each part where it lies, as one step that undo takes back", () => {
    const made = design();
    // Nesting turned the bottom of the box and moved it.
    const turned: [number, number, number, number, number, number] = [
      0, 1, -1, 0, 600, 40,
    ];
    const document = applyAll(made.document, [
      {
        type: "update-object",
        id: made.panels[0] as Id,
        patch: { transform: turned },
      },
    ]).document;
    const plan = kerfPlan(document, 0.2);
    assert.equal(plan.label, "Apply the kerf of 0.2 mm to the design");
    assert.equal(
      stepLabel(plan.label, "de"),
      "Fuge von 0,2 mm auf den Entwurf anwenden",
    );
    assert.deepEqual(plan.changes, [
      { kind: "box", id: made.box, name: "Box 1", from: 0.1, to: 0.2 },
      {
        kind: "mechanism",
        id: made.hinge,
        name: "Hinge 1",
        from: 0.1,
        to: 0.2,
      },
      { kind: "layer", id: "layer-1", name: "Cut", from: 0.15, to: 0.2 },
    ]);
    assert.deepEqual(plan.left, []);
    const history = new History(document);
    history.commit({
      label: plan.label,
      author: { kind: "user" },
      operations: plan.operations,
    });
    const after = history.document;
    // The numbers keep the kerf, the outlines are drawn from them, each where it lay.
    assert.deepEqual(after.groups?.[made.box]?.box, { ...BOX, kerf: 0.2 });
    assert.deepEqual(
      pathsOf(after, made.box).map((path) => path.d),
      boxPanels({ ...BOX, kerf: 0.2 }).map((panel) => panel.d),
    );
    assert.deepEqual(
      pathsOf(after, made.box).map((path) => path.transform),
      pathsOf(document, made.box).map((path) => path.transform),
    );
    assert.deepEqual(after.objects[made.panels[0] as Id]?.transform, turned);
    assert.equal(after.groups?.[made.hinge]?.mechanism?.kerf, 0.2);
    assert.deepEqual(
      pathsOf(after, made.hinge).map((path) => path.d),
      mechanismParts({ ...HINGE, kerf: 0.2 }).map((part) => part.d),
    );
    assert.equal(after.layers[0]?.kerf, 0.2);
    // Groups without a kerf of their own stay as they were.
    for (const group of [made.plain, made.latch]) {
      assert.deepEqual(after.groups?.[group], document.groups?.[group]);
      assert.deepEqual(pathsOf(after, group), pathsOf(document, group));
    }
    // Once there, nothing changes; undo takes the whole step back.
    assert.deepEqual(kerfPlan(after, 0.2).operations, []);
    assert.equal(history.undo(), plan.label);
    assert.deepEqual(history.document, document);
  });

  it("takes a kerf of 0 as none, which the groups and the layers then lack", () => {
    const { document, box, hinge } = design();
    const after = applyAll(document, kerfPlan(document, 0).operations).document;
    assert.equal("kerf" in (after.groups?.[box]?.box ?? {}), false);
    assert.equal("kerf" in (after.groups?.[hinge]?.mechanism ?? {}), false);
    assert.equal(after.layers[0]?.kerf, undefined);
    assert.deepEqual(
      pathsOf(after, box).map((path) => path.d),
      boxPanels({ ...BOX, kerf: 0 }).map((panel) => panel.d),
    );
  });

  it("leaves a box or a kit changed by hand, and a kit whose numbers don't take the kerf, and says why", () => {
    const made = design();
    const [lid] = pathsOf(made.document, made.box).slice(-1);
    const [knuckle] = pathsOf(made.document, made.hinge);
    const changed = applyAll(made.document, [
      {
        type: "update-object",
        id: (lid as Path).id,
        patch: { d: "M0 0 L10 0 L10 10 Z" },
      },
      { type: "remove-object", id: (knuckle as Path).id },
    ]).document;
    const plan = kerfPlan(changed, 0.2);
    assert.deepEqual(
      plan.left.map(({ id, reason }) => [id, reason]),
      [
        [made.box, "changed"],
        [made.hinge, "changed"],
      ],
    );
    assert.match(plan.left[0]?.why ?? "", /update_box draws them again/);
    assert.match(plan.left[1]?.why ?? "", /update_mechanism draws them again/);
    assert.deepEqual(
      plan.changes.map((change) => change.kind),
      ["layer"],
    );
    // A kerf wider than the kits take: the box takes it, the hinge stays.
    const wide = kerfPlan(made.document, 1.5);
    assert.deepEqual(
      wide.changes.map((change) => change.id),
      [made.box, "layer-1"],
    );
    assert.deepEqual(wide.left, [
      {
        kind: "mechanism",
        id: made.hinge,
        name: "Hinge 1",
        reason: "refused",
        why: "The kerf is 0 to 1 mm.",
      },
    ]);
  });

  it("leaves a box whose slots a kerf would close, and says why", () => {
    const document = createDocument();
    const box = boxEdit(
      document,
      { width: 40, depth: 40, height: 20, thickness: 0.5, kerf: 0.1 },
      { x: 10, y: 10, layer: "layer-1" },
    );
    const plan = kerfPlan(applyAll(document, box.operations).document, 1.6);
    assert.deepEqual(plan.changes, []);
    assert.deepEqual(
      plan.left.map(({ id, reason }) => [id, reason]),
      [[box.group, "refused"]],
    );
    assert.match(plan.left[0]?.why ?? "", /as wide as the slots/);
  });

  it("leaves the kerf tests and the inlays, and the layers they cut on, as they are", () => {
    const made = design();
    const test = kerfTestEdit(
      made.document,
      {
        kerfs: [0.1, 0.2],
        material: { id: "plywood-3", name: "Birch plywood 3 mm" },
      },
      words,
    );
    let document = applyAll(made.document, test.operations).document;
    const cuts = document.layers.find((layer) =>
      layer.objects.includes(test.comb),
    );
    assert.ok(cuts);
    document = applyAll(document, [
      // As a material chosen afterwards would set it.
      { type: "update-layer", id: cuts.id, patch: { kerf: 0.15 } },
      {
        type: "add-layer",
        layer: {
          id: "insert",
          name: "Insert",
          visible: true,
          locked: false,
          process: "cut",
          kerf: 0.3,
          objects: [],
        },
        index: document.layers.length,
      },
      {
        type: "add-group",
        group: {
          id: "inlay-1",
          name: "Insert 1",
          inlay: { part: "insert", number: 1, kerf: 0.3 },
        },
      },
      {
        type: "add-object",
        layer: "insert",
        index: 0,
        object: {
          id: "star",
          kind: "rect",
          name: "Star",
          width: 10,
          height: 10,
          cornerRadius: 0,
          transform: [1, 0, 0, 1, 900, 900],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: null,
          group: "inlay-1",
        },
      },
    ]).document;
    const plan = kerfPlan(document, 0.2);
    assert.deepEqual(
      plan.changes.map((change) => change.id),
      [made.box, made.hinge, "layer-1"],
    );
    const after = applyAll(document, plan.operations).document;
    assert.equal(after.layers.find((each) => each.id === cuts.id)?.kerf, 0.15);
    assert.equal(after.layers.find((each) => each.id === "insert")?.kerf, 0.3);
    assert.deepEqual(after.groups?.[test.group], document.groups?.[test.group]);
  });

  it("sets a parameter named kerf that is a number of its own, and each field that follows it", () => {
    let document: Document = createDocument({ width: 300, height: 200 });
    const run = (made: ReturnType<typeof parameterEdit>) => {
      document = applyAll(
        document,
        (made as { operations: Operation[] }).operations,
      ).document;
    };
    run(parameterEdit(document, "kerf", "0.1"));
    run(parameterEdit(document, "gap", "0.1"));
    run(parameterEdit(document, "Fuge", "kerf * 2"));
    document = applyAll(document, [
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: {
          id: "tab",
          kind: "rect",
          name: "Tab",
          width: 20,
          height: 10,
          cornerRadius: 0,
          transform: [1, 0, 0, 1, 0, 0],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: null,
        },
      },
    ]).document;
    run(formulaEdit(document, ["tab"], "width", "20 + kerf"));
    const plan = kerfPlan(document, 0.2);
    assert.deepEqual(plan.changes, [
      { kind: "parameter", id: "kerf", name: "kerf", from: 0.1, to: 0.2 },
    ]);
    const after = applyAll(document, plan.operations).document;
    assert.equal(after.parameters?.kerf?.expression, "0.2");
    assert.equal(after.parameters?.gap?.expression, "0.1");
    assert.equal(after.parameters?.Fuge?.expression, "kerf * 2");
    assert.equal((after.objects.tab as { width: number }).width, 20.2);
    // One at the kerf already stays; one that a field can't follow is left with why.
    assert.deepEqual(kerfPlan(after, 0.2).operations, []);
    run(formulaEdit(document, ["tab"], "height", "1 / kerf"));
    assert.deepEqual(kerfPlan(document, 0).left, [
      {
        kind: "parameter",
        id: "kerf",
        name: "kerf",
        reason: "refused",
        why: "The formula divides by 0.",
      },
    ]);
  });
});

describe("the fits that take the kerf of their groups", () => {
  it("tells the panels and the parts by their outlines, also once the cuts were ordered", () => {
    let document = createDocument({ width: 1200, height: 1200 });
    const add = (operations: readonly Operation[]) => {
      document = applyAll(document, operations).document;
    };
    add([{ type: "update-layer", id: "layer-1", patch: { process: "cut" } }]);
    const box = boxEdit(document, BOX, { x: 10, y: 10, layer: "layer-1" });
    add(box.operations);
    const hinge = mechanismEdit(document, HINGE, {
      x: 10,
      y: 500,
      layer: "layer-1",
    });
    add(hinge.operations);
    const assembled = (drawn: Document) => {
      const parts = solidParts(drawn);
      const done = assembleParts(drawn, parts, 3, {});
      const name = new Map(parts.map((part) => [part.id, part.name]));
      return Object.entries(withAssembled(undefined, done, 3).parts).map(
        ([id, placement]) => [name.get(id), placement] as const,
      );
    };
    // The panels as a nesting may lay them, the last near the corner where the cuts begin.
    add(
      box.panels.map((id, at) => ({
        type: "update-object",
        id,
        patch: { transform: [1, 0, 0, 1, 700 - at * 110, 10 + (at % 2) * 100] },
      })),
    );
    const before = document;
    const order = cutOrderEdit(document);
    assert.ok(order);
    add(order.operations);
    assert.notDeepEqual(
      pathsOf(document, box.group).map((path) => path.id),
      pathsOf(before, box.group).map((path) => path.id),
    );
    const byName = (a: readonly unknown[], b: readonly unknown[]) =>
      String(a[0]).localeCompare(String(b[0]));
    assert.deepEqual(
      [...assembled(document)].sort(byName),
      [...assembled(before)].sort(byName),
    );
    const plan = kerfPlan(document, 0.2);
    assert.deepEqual(plan.left, []);
    assert.equal(plan.changes.length, 2);
    // Each panel and part keeps its name with its own outline.
    const outlines = (drawn: Document) =>
      Object.fromEntries(
        [...pathsOf(drawn, box.group), ...pathsOf(drawn, hinge.group)].map(
          (path) => [path.name, path.d],
        ),
      );
    const grown = outlines(applyAll(document, plan.operations).document);
    assert.deepEqual(
      grown,
      outlines(applyAll(before, kerfPlan(before, 0.2).operations).document),
    );
    for (const rebuilt of [
      boxRebuild(document, box.group, { ...BOX, kerf: 0.2 }),
      mechanismRebuild(document, hinge.group, { ...HINGE, kerf: 0.2 }),
    ]) {
      const now = outlines(applyAll(document, rebuilt.operations).document);
      const names = Object.keys(now).filter((name) =>
        name.startsWith(rebuilt.label.replace("Change ", "")),
      );
      assert.ok(names.length > 2);
      for (const name of names) {
        assert.equal(now[name], grown[name], name);
      }
    }
  });

  it("find no web too thin and no pin that doesn't fit once a box with its hinge, latch and lock takes another kerf", () => {
    let document = createDocument({ width: 1200, height: 1200 });
    const add = (operations: readonly Operation[]) => {
      document = applyAll(document, operations).document;
    };
    add(boxEdit(document, BOX, { x: 10, y: 10, layer: "layer-1" }).operations);
    for (const [kind, x, y] of [
      ["pin-hinge", 10, 500],
      ["latch", 400, 500],
      ["number-lock", 10, 800],
    ] as const) {
      add(
        mechanismEdit(
          document,
          { ...MECHANISM_DEFAULTS[kind], thickness: 3, kerf: 0.1 },
          { x, y, layer: "layer-1" },
        ).operations,
      );
    }
    const done = assembleParts(document, solidParts(document), 3, {});
    add([
      {
        type: "set-assembly",
        assembly: withAssembled(document.assembly, done, 3),
      },
    ]);
    const fits = (drawn: Document) =>
      checkDocument(drawn)
        .filter((finding) =>
          ["thin-web", "pin-tight", "pin-loose"].includes(finding.kind),
        )
        .map((finding) => finding.kind);
    assert.deepEqual(fits(document), []);
    for (const kerf of [0.2, 0.3]) {
      const plan = kerfPlan(document, kerf);
      assert.equal(plan.changes.length, 4, String(kerf));
      const after = applyAll(document, plan.operations).document;
      // The press fits read the new kerf of their groups, as their outlines overlap by it.
      assert.ok(
        Object.values(after.groups ?? {}).every(
          (group) => (group.box ?? group.mechanism)?.kerf === kerf,
        ),
      );
      assert.deepEqual(fits(after), [], String(kerf));
    }
  });
});

describe("the offer of a kerf test before the first large cut", () => {
  it("names the parts whose fit the kerf decides, each once by its group", () => {
    const { document, box, hinge, plain, latch } = design();
    assert.deepEqual(kerfFits(document), [box, hinge, plain, latch]);
    const parts = {
      objects: {
        tail: {
          id: "tail",
          kind: "path",
          generator: {
            type: "dovetail",
            boardLength: 80,
            boardBreadth: 40,
            tails: 3,
            tailDepth: 6,
            tailAngle: 10,
          },
        },
        nut: {
          id: "nut",
          kind: "path",
          group: "joint",
          generator: { type: "tslot" },
        },
        star: { id: "star", kind: "path", generator: { type: "star" } },
        plate: { id: "plate", kind: "rect" },
        panel: { id: "panel", kind: "rect", group: "joint" },
        pocket: { id: "pocket", kind: "path", group: "inlay" },
      },
      groups: {
        joint: { id: "joint", name: "Joint" },
        inlay: { id: "inlay", name: "Pocket 1", inlay: { part: "pocket" } },
      },
      assembly: { parts: { panel: {}, plate: {} } },
    } as unknown as Document;
    assert.deepEqual(kerfFits(parts), ["tail", "joint", "inlay", "plate"]);
    assert.deepEqual(kerfFits(createDocument()), []);
    assert.ok(
      generatorPath({
        type: "dovetail",
        boardLength: 80,
        boardBreadth: 40,
        tails: 3,
        tailDepth: 6,
        tailAngle: 10,
      }),
    );
  });

  it("offers it where the drawing's material is cut and nobody measured its kerf, and says what to say", () => {
    const made = design();
    const hint = kerfTestHint(made.document, MATERIALS);
    assert.ok(hint);
    assert.deepEqual(
      {
        material: hint.material,
        name: hint.name,
        kerf: hint.kerf,
        parts: hint.parts,
        test: hint.test,
      },
      {
        material: "plywood-3",
        name: "Birch plywood 3 mm",
        kerf: 0.15,
        parts: [made.box, made.hinge, made.plain, made.latch],
        test: undefined,
      },
    );
    assert.equal(
      hint.hint,
      "The kerf of Birch plywood 3 mm, 0.15 mm, is an estimate that nobody measured yet, and 4 parts of this design fit by it (Box 1, Hinge 1, Box 2, …). Before the first large cut, offer the user a kerf test of it to cut first, with make_kerf_test: the narrowest slot that holds the tab tells the kerf; update_material keeps the kerf of the slot that fits, and apply_kerf brings the design to it. Only an offer: where the user doesn't want one, go on.",
    );
    // Measured, it offers none; nor without parts, of a material not cut, or of none.
    assert.equal(kerfTestHint(made.document, [measured(0.2)]), null);
    assert.equal(
      kerfTestHint(
        applyAll(createDocument(), [
          {
            type: "set-material",
            material: { id: "plywood-3", name: "Birch plywood 3 mm" },
          },
        ]).document,
        MATERIALS,
      ),
      null,
    );
    assert.equal(kerfTestHint(design(slate).document, MATERIALS), null);
    assert.equal(kerfTestHint(made.document, []), null);
    // A part of no group, by its own name.
    const dovetail = {
      type: "dovetail",
      boardLength: 80,
      boardBreadth: 40,
      tails: 3,
      tailDepth: 6,
      tailAngle: 10,
    } as const;
    const joint = applyAll(createDocument(), [
      {
        type: "set-material",
        material: { id: "plywood-3", name: "Birch plywood 3 mm" },
      },
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: {
          id: "tails",
          kind: "path",
          name: "Dovetails",
          transform: [1, 0, 0, 1, 10, 10],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: null,
          generator: dovetail,
          d: generatorPath(dovetail),
        },
      },
    ]).document;
    assert.equal(joint.groups, undefined);
    assert.match(
      kerfTestHint(joint, MATERIALS)?.hint ?? "",
      /, and 1 part of this design fits by it \(Dovetails\)\. /,
    );
  });

  it("asks for the kerf test that the drawing holds, of its material, and counts one part as one", () => {
    let { document, box } = design();
    // One part, of a material of the user's own without a kerf yet.
    const own: Material = {
      id: "own-felt",
      name: { en: "Felt", de: "Filz" },
      thickness: 3,
      laser: { cut: { power: 30, speed: 20, passes: 1 } },
    };
    document = applyAll(document, [
      ...Object.keys(document.groups ?? {})
        .filter((group) => group !== box)
        .flatMap((group) =>
          pathsOf(document, group).map(
            (path): Operation => ({ type: "remove-object", id: path.id }),
          ),
        ),
      { type: "set-material", material: { id: own.id, name: "Felt" } },
    ]).document;
    const other = kerfTestEdit(
      document,
      { kerfs: [0.1], material: { id: "acrylic-3", name: "Acrylic" } },
      words,
    );
    document = applyAll(document, other.operations).document;
    const alone = kerfTestHint(document, [own, acrylic]);
    assert.equal(alone?.kerf, undefined);
    assert.equal(alone?.test, undefined);
    assert.match(
      alone?.hint ?? "",
      /^The kerf of Felt is an estimate that nobody measured yet, and 1 part of this design fits by it \(Box 1\)\./,
    );
    const test = kerfTestEdit(document, { kerfs: [0.1, 0.2] }, words);
    document = applyAll(document, test.operations).document;
    const asked = kerfTestHint(document, [own]);
    assert.equal(asked?.test, test.group);
    assert.match(
      asked?.hint ?? "",
      / The drawing holds a kerf test of it, Kerf test: before the large cut, offer the user to cut it first and name the narrowest slot that holds the tab; update_material keeps/,
    );
  });
});

describe("the window's offer of the measured kerf", () => {
  it("names each change and what stays, once the kerf of the drawing's material is measured", () => {
    const made = design();
    assert.equal(kerfOffer(made.document, birch), null);
    assert.equal(
      kerfOffer(made.document, { ...acrylic, kerfMeasured: true }),
      null,
    );
    const offer = kerfOffer(made.document, measured(0.2), "de");
    assert.ok(offer);
    assert.equal(offer.plan.operations.length > 0, true);
    assert.deepEqual(
      [offer.kerf, offer.label],
      ["0,2 mm", "Auf den Entwurf anwenden: 2 Teile"],
    );
    assert.equal(
      offer.detail,
      "Jedes nimmt sie dort, wo es liegt: Box 1 0,1 mm → 0,2 mm; Hinge 1 0,1 mm → 0,2 mm; die Ebene Cut 0,15 mm → 0,2 mm. Rückgängig nimmt es zurück.",
    );
    // A kit that can't take it, a parameter, and one change alone.
    const wide = kerfOffer(made.document, measured(1.5));
    assert.equal(
      wide?.detail,
      "Each takes it where it lies: Box 1 0.1 mm → 1.5 mm; the layer Cut 0.15 mm → 1.5 mm. Hinge 1 stays as it is: its numbers don't take this kerf. Undo takes it back.",
    );
    const lid = pathsOf(made.document, made.box)[0] as Path;
    const single = applyAll(made.document, [
      { type: "update-object", id: lid.id, patch: { d: "M0 0 L1 0 L1 1 Z" } },
      { type: "update-layer", id: "layer-1", patch: { kerf: 0.2 } },
      ...(
        parameterEdit(made.document, "kerf", "0.1") as {
          operations: Operation[];
        }
      ).operations,
    ]).document;
    const one = kerfOffer(single, measured(0.2));
    // The parts are the boxes and the kits, which the layers and the parameters follow.
    assert.equal(one?.label, "Apply to the design: 1 part");
    assert.equal(
      one?.detail,
      "Each takes it where it lies: Hinge 1 0.1 mm → 0.2 mm; the parameter kerf 0.1 mm → 0.2 mm. Box 1 stays as it is: its parts were changed by hand. Undo takes it back.",
    );
    const alone = applyAll(single, [
      ...pathsOf(single, made.hinge).map(
        (path): Operation => ({ type: "remove-object", id: path.id }),
      ),
    ]).document;
    // The hinge, of which nothing is left, is neither changed nor left.
    assert.equal(kerfOffer(alone, measured(0.2))?.label, "Apply to the design");
    assert.deepEqual(kerfPlan(alone, 0.2).left, [
      {
        kind: "box",
        id: made.box,
        name: "Box 1",
        reason: "changed",
        why: "its paths were changed since its numbers drew them; update_box draws them again from its numbers, which takes those changes back",
      },
    ]);
    // A measured kerf of none takes them all to none; at the kerf, nothing is offered.
    assert.deepEqual(kerfOffer(made.document, measured())?.plan.kerfs, [0]);
    const there = applyAll(
      made.document,
      kerfPlan(made.document, 0.2).operations,
    ).document;
    assert.equal(kerfOffer(there, measured(0.2)), null);
  });

  it("is the last button of a kerf test in the inspector", () => {
    const made = design();
    const test = kerfTestEdit(
      made.document,
      {
        kerfs: [0.1, 0.2],
        material: { id: "plywood-3", name: "Birch plywood 3 mm" },
      },
      words,
    );
    const document = applyAll(made.document, test.operations).document;
    const acts = (library: readonly Material[]) =>
      testView(document, [test.comb], null, library)?.actions.map(
        (action) => action.act,
      );
    assert.deepEqual(acts([birch]), ["test:kerf:0.1", "test:kerf:0.2"]);
    const view = testView(document, [test.comb], null, [measured(0.2)]);
    assert.deepEqual(view?.actions.at(-1), {
      act: "test:apply-kerf",
      label: "Apply to the design: 2 parts",
      hint: kerfOffer(document, measured(0.2))?.detail,
    });
  });
});

describe("the kerf for the design in the chat", () => {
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
    const call = (name: string, args: Record<string, unknown> = {}) => {
      const tool = TOOLS.find((each) => each.name === name);
      assert.ok(tool, name);
      return tool.run(space, args as never) as Record<string, unknown>;
    };
    return { space, store, call };
  }

  it("offers a kerf test in the check until the kerf is measured, and says so in the instructions", async () => {
    const { call, store } = workspace(design().document);
    const before = (await call("check_document")) as {
      kerfTest?: { material: string; parts: string[] };
      findings: unknown[];
    };
    assert.equal(before.kerfTest?.material, "plywood-3");
    assert.equal(before.kerfTest?.parts.length, 4);
    assert.ok(Array.isArray(before.findings));
    const listed = () =>
      (
        call("list_materials") as {
          materials: { id: string; kerfMeasured?: boolean }[];
        }
      ).materials.find((each) => each.id === "plywood-3")?.kerfMeasured;
    assert.equal(listed(), undefined);
    call("update_material", { id: "plywood-3", kerf: 0.2 });
    assert.equal(store.find("plywood-3").kerfMeasured, true);
    assert.equal(listed(), true);
    const after = (await call("check_document")) as { kerfTest?: unknown };
    assert.equal(after.kerfTest, undefined);
    // A change of another of its values keeps it measured.
    call("update_material", { id: "plywood-3", thickness: 3.1 });
    assert.equal(store.find("plywood-3").kerfMeasured, true);
    assert.match(
      INSTRUCTIONS,
      /offer the user a kerf test of make_kerf_test to cut first.*apply_kerf/,
    );
  });

  it("says what of the drawing update_material's kerf would change, which apply_kerf then does as one step", () => {
    const { space, call } = workspace(design().document);
    const kept = call("update_material", { id: "plywood-3", kerf: 0.2 }) as {
      id: string;
      design?: { changes: unknown[]; hint: string };
    };
    assert.equal(kept.id, "plywood-3");
    assert.equal(kept.design?.changes.length, 3);
    assert.match(
      kept.design?.hint ?? "",
      /^The drawing is of this material: apply_kerf brings what changes lists to 0.2 mm in one step/,
    );
    // Another material, or no kerf given, says nothing of the drawing.
    assert.deepEqual(call("update_material", { id: "acrylic-3", kerf: 0.1 }), {
      id: "acrylic-3",
    });
    assert.deepEqual(call("update_material", { id: "plywood-3" }), {
      id: "plywood-3",
    });
    const steps = space.history.steps.length;
    const applied = call("apply_kerf") as {
      kerf: number;
      material: string;
      changed: { id: string }[];
      left: unknown[];
    };
    assert.deepEqual(
      [applied.kerf, applied.material, applied.changed.length, applied.left],
      [0.2, "plywood-3", 3, []],
    );
    assert.equal(space.history.steps.length, steps + 1);
    // Nothing more to change makes no step.
    assert.deepEqual(call("apply_kerf").changed, []);
    assert.equal(space.history.steps.length, steps + 1);
    // A kerf given goes for the whole design.
    assert.equal(
      (call("apply_kerf", { kerf: 0.25 }).changed as unknown[]).length,
      3,
    );
  });

  it("tells of a part alone, takes a measured kerf of none, and refuses a material without a kerf", () => {
    const made = design();
    const lone = applyAll(made.document, [
      { type: "update-layer", id: "layer-1", patch: { kerf: undefined } },
      ...pathsOf(made.document, made.hinge).map(
        (path): Operation => ({ type: "remove-object", id: path.id }),
      ),
    ]).document;
    const { call, store } = workspace(lone);
    assert.match(
      (
        call("update_material", { id: "plywood-3", kerf: 0.2 }) as {
          design: { hint: string };
        }
      ).design.hint,
      /apply_kerf brings what changes lists to 0.2 mm/,
    );
    call("update_material", { id: "plywood-3", kerf: 0 });
    assert.equal("kerf" in store.find("plywood-3"), false);
    assert.equal(store.find("plywood-3").kerfMeasured, true);
    assert.equal(call("apply_kerf").kerf, 0);
    // A drawing of no material, or of one without a kerf, needs the kerf.
    const bare = workspace(createDocument());
    assert.throws(
      () => bare.call("apply_kerf"),
      /no material of the library with a kerf: give the kerf/,
    );
    assert.deepEqual(bare.call("apply_kerf", { kerf: 0.1 }), {
      kerf: 0.1,
      changed: [],
      left: [],
    });
  });
});

describe("the inlays of a design that takes another kerf", () => {
  it("are named as those that keep theirs, their pockets alone and only where it is another", () => {
    const start = createDocument();
    const part = (id: string, inlay: object | null) => [
      {
        type: "add-group",
        group: { id: `${id}-group`, name: id, ...(inlay ? { inlay } : {}) },
      },
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: {
          id,
          kind: "path",
          name: id,
          transform: [1, 0, 0, 1, 0, 0],
          style: { fill: null, stroke: "#e03131", strokeWidth: 0.1 },
          process: null,
          group: `${id}-group`,
          d: "M0 0H10V10H0Z",
        },
      },
    ];
    const document = applyAll(start, [
      ...part("pocket", { part: "pocket", number: 1, kerf: 0.1 }),
      ...part("insert", { part: "insert", number: 1, kerf: 0.1 }),
      ...part("plain", null),
      {
        type: "add-group",
        group: {
          id: "empty",
          name: "Empty",
          inlay: { part: "pocket", number: 2, kerf: 0.1 },
        },
      },
    ] as never).document;
    const { left, changes } = kerfPlan(document, 0.2);
    assert.deepEqual(changes, []);
    assert.deepEqual(
      left.map(({ kind, name, reason }) => [kind, name, reason]),
      [["inlay", "pocket", "inlay"]],
    );
    assert.match(left[0]?.why ?? "", /makes up for 0\.1 mm/);
    assert.deepEqual(kerfPlan(document, 0.1).left, []);
  });
});
