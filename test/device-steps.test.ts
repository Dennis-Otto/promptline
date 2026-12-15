import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { newProblems, reviewPrompt } from "../src/main/review.ts";
import { checkReport, type Finding } from "../src/shared/document/check.ts";
import {
  C1_MAT_THICKNESS,
  deviceFindings,
} from "../src/shared/document/device-check.ts";
import { cutterOf, madeBy } from "../src/shared/document/device-route.ts";
import { documentFrom } from "../src/shared/document/file.ts";
import {
  createDocument,
  type Document,
  DocumentError,
  type DrawObject,
  MAX_STEP_STATES,
  type Workflow,
  workflowProblem,
} from "../src/shared/document/model.ts";
import {
  apply,
  applyAll,
  type Operation,
} from "../src/shared/document/operations.ts";
import { stepDocument, stepOffset } from "../src/shared/document/step-job.ts";
import {
  cutterEdit,
  type DeviceStep,
  deviceName,
  INK_LAYER,
  matEdit,
  mayTakeSeveralDevices,
  nextStep,
  onSeveralDevices,
  printBefore,
  type printPassesOf,
  projectSteps,
  stepDevices,
  stepStateEdit,
  stepTitle,
  waitingFor,
} from "../src/shared/document/steps.ts";
import { textOf } from "../src/shared/i18n.ts";

/** A rectangle at a place: filled, it prints; an outline, it cuts. */
function rect(
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  filled = false,
): DrawObject {
  return {
    id,
    kind: "rect",
    name: id,
    transform: [1, 0, 0, 1, x, y],
    style: filled
      ? { fill: "#ff0000", stroke: null, strokeWidth: 0 }
      : { fill: null, stroke: "#000000", strokeWidth: 0.1 },
    process: null,
    width,
    height,
    cornerRadius: 0,
  } as DrawObject;
}

/** A drawing on a machine with a layer for each process asked, each holding its objects. */
function drawing(
  machine: string,
  layers: readonly (readonly [string, readonly DrawObject[]])[],
  more: Operation[] = [],
): Document {
  const empty = createDocument({
    width: machine === "x1" ? 615 : machine === "c1" ? 304.8 : 330,
    height: machine === "x1" ? 320 : machine === "c1" ? 304.8 : 420,
    machine,
  });
  return applyAll(empty, [
    ...layers.flatMap(([process, objects], index): Operation[] => [
      {
        type: "add-layer",
        layer: {
          id: `layer-${process}`,
          name: process,
          visible: true,
          locked: false,
          process: process as never,
          objects: [],
        },
        index,
      },
      ...objects.map(
        (object, at): Operation => ({
          type: "add-object",
          layer: `layer-${process}`,
          index: at,
          object,
        }),
      ),
    ]),
    ...(layers.length > 0
      ? [{ type: "remove-layer", id: "layer-1" } as Operation]
      : []),
    ...more,
  ]).document;
}

/** A print of the O1 and the cut round it, on one plate of the O1. */
function printThenCut(more: Operation[] = []): Document {
  return drawing(
    "o1",
    [
      ["engrave-raster", [rect("art", 20, 20, 100, 80, true)]],
      ["cut", [rect("outline", 15, 15, 110, 90)]],
    ],
    more,
  );
}

const text = textOf("de");

describe("which device makes what of a plate", () => {
  it("sends what the O1 cuts or scores to its cutter, the X1 unless the C1 is named, and prints the rest", () => {
    const document = printThenCut();
    assert.equal(cutterOf(document, 0), "x1");
    assert.deepEqual(madeBy(document, 0, "engrave-raster"), [
      { device: "o1", process: "engrave-raster" },
    ]);
    assert.deepEqual(madeBy(document, 0, "cut"), [
      { device: "x1", process: "cut" },
    ]);
    assert.deepEqual(madeBy(document, 0, "score"), [
      { device: "x1", process: "score" },
    ]);
    // What it prints and cuts is its print.
    assert.deepEqual(madeBy(document, 0, "print-and-cut"), [
      { device: "o1", process: "print-and-cut" },
    ]);
    const c1 = { ...document, workflow: { cutters: ["c1"] } };
    assert.equal(cutterOf(c1, 0), "c1");
    assert.deepEqual(madeBy(c1, 0, "cut"), [{ device: "c1", process: "cut" }]);
    // The small board too.
    const small = drawing("o1-small", []);
    assert.deepEqual(madeBy(small, 0, "cut"), [
      { device: "x1", process: "cut" },
    ]);
  });

  it("prints on the O1 first what the X1 prints and cuts, and leaves the C1, a cup and both sides on their machine", () => {
    const x1 = drawing("x1", []);
    assert.deepEqual(madeBy(x1, 0, "print-and-cut"), [
      { device: "o1", process: "print-and-cut" },
      { device: "x1", process: "cut" },
    ]);
    assert.deepEqual(madeBy(x1, 0, "cut"), [{ device: "x1", process: "cut" }]);
    // The C1 prints with its own ink.
    assert.deepEqual(madeBy(drawing("c1", []), 0, "print-and-cut"), [
      { device: "c1", process: "print-and-cut" },
    ]);
    assert.deepEqual(madeBy(drawing("o1-rotary", []), 0, "cut"), [
      { device: "o1-rotary", process: "cut" },
    ]);
    // No machine, no route.
    const plain = createDocument();
    assert.deepEqual(madeBy(plain, 0, "cut"), [
      { device: undefined, process: "cut" },
    ]);
    // Both sides of a plate stay on its machine, the front and the back.
    const sided = applyAll(x1, [
      {
        type: "set-plates",
        plates: 2,
        backs: [{ plate: 1, flip: "sideways", align: "jig" }],
      },
    ]).document;
    assert.deepEqual(madeBy(sided, 0, "print-and-cut"), [
      { device: "x1", process: "print-and-cut" },
    ]);
    assert.deepEqual(madeBy(sided, 1, "print-and-cut"), [
      { device: "x1", process: "print-and-cut" },
    ]);
  });
});

describe("the workflow of a project", () => {
  it("keeps cutters, a mat and the states of steps, and refuses anything else", () => {
    const right: Workflow = {
      cutters: ["", "c1"],
      mat: "electrostatic",
      states: { "0:o1": "done", "1:x1:2": "opened" },
    };
    assert.equal(workflowProblem(right), null);
    assert.equal(workflowProblem({}), null);
    for (const wrong of [
      null,
      "x",
      { cutters: ["x1"] },
      { cutters: "c1" },
      { cutters: Array.from({ length: 51 }, () => "") },
      { mat: "foil" },
      { states: [] },
      { states: null },
      { states: { "0:o1": "printed" } },
      { states: { o1: "done" } },
      {
        states: Object.fromEntries(
          Array.from({ length: MAX_STEP_STATES + 1 }, (_, at) => [
            `${at % 50}:x${at}`,
            "done",
          ]),
        ),
      },
    ]) {
      assert.match(workflowProblem(wrong) ?? "", /cutters/, String(wrong));
    }
  });

  it("is set and taken away as one step that undoes itself, and comes back with the file", () => {
    const document = printThenCut();
    const set = apply(document, {
      type: "set-workflow",
      workflow: { mat: "electrostatic" },
    });
    assert.deepEqual(set.document.workflow, { mat: "electrostatic" });
    assert.deepEqual(set.inverse, { type: "set-workflow", workflow: null });
    const gone = apply(set.document, { type: "set-workflow", workflow: null });
    assert.equal("workflow" in gone.document, false);
    assert.deepEqual(gone.inverse, {
      type: "set-workflow",
      workflow: { mat: "electrostatic" },
    });
    assert.throws(
      () =>
        apply(document, {
          type: "set-workflow",
          workflow: { mat: "foil" } as never,
        }),
      DocumentError,
    );
    const saved = JSON.parse(JSON.stringify(set.document));
    assert.deepEqual(documentFrom(saved).workflow, { mat: "electrostatic" });
    // A wrong one goes, as it changes nothing that is made.
    assert.equal(
      documentFrom({ ...saved, workflow: { mat: "foil" } }).workflow,
      undefined,
    );
  });
});

describe("the steps of a project on several devices", () => {
  it("print on the O1 first, then cut on the X1, each a job of one device", () => {
    const document = printThenCut();
    const steps = projectSteps(document);
    assert.equal(projectSteps(document), steps, "kept for the same drawing");
    assert.deepEqual(
      steps.map((step) => [
        step.key,
        step.device,
        step.role,
        step.ids,
        step.state,
        step.after,
      ]),
      [
        ["0:o1", "o1", "print", ["art"], "open", undefined],
        ["0:x1", "x1", "cut", ["outline"], "open", 0],
      ],
    );
    assert.equal(steps[0]?.height, 2 * INK_LAYER);
    assert.deepEqual(steps[0]?.inks, { colour: 1, white: 1, varnish: 0 });
    assert.equal(steps[1]?.height, undefined);
    assert.ok(onSeveralDevices(steps));
    assert.deepEqual(stepDevices(steps), ["O1", "X1"]);
    assert.equal(nextStep(steps), steps[0]);
    assert.deepEqual(
      steps.map((step) => stepTitle(text, step, document)),
      ["1 · O1 drucken", "2 · X1 schneiden"],
    );
    assert.equal(printBefore(steps, steps[1] as DeviceStep), steps[0]);
    assert.equal(printBefore(steps, steps[0] as DeviceStep), null);
    assert.deepEqual(waitingFor(steps, steps[1] as DeviceStep), [steps[0]]);
    assert.ok(mayTakeSeveralDevices(document));
    // All done, none is next.
    const done = printThenCut([
      {
        type: "set-workflow",
        workflow: { states: { "0:o1": "done", "0:x1": "done" } },
      },
    ]);
    assert.equal(nextStep(projectSteps(done)), null);
  });

  it("leave out helpers, hidden layers and what no process makes", () => {
    const document = drawing("o1", [
      ["engrave-vector", [rect("art", 20, 20, 50, 50, true)]],
      ["none", [rect("guide", 0, 0, 10, 10)]],
      ["cut", [rect("outline", 15, 15, 60, 60)]],
      ["score", [{ ...rect("line", 30, 30, 10, 10), helper: true }]],
    ]);
    const hidden = applyAll(document, [
      { type: "update-layer", id: "layer-cut", patch: { visible: false } },
    ]).document;
    assert.deepEqual(
      projectSteps(hidden).map((step) => step.ids),
      [["art"]],
    );
    assert.ok(!onSeveralDevices(projectSteps(hidden)));
    // An object of its own process goes by it.
    const own = applyAll(document, [
      {
        type: "update-object",
        id: "art",
        patch: { process: "score" },
      },
    ]).document;
    assert.deepEqual(
      projectSteps(own).map((step) => [step.device, step.role, step.ids]),
      [["x1", "cut", ["art", "outline"]]],
    );
  });

  it("name the scores, engravings and prints of each device, and the plates where the drawing takes several", () => {
    const x1 = drawing("x1", [
      ["engrave-vector", [rect("text", 20, 20, 50, 10, true)]],
      ["score", [rect("fold", 20, 40, 50, 1)]],
      ["print-and-cut", [rect("sticker", 100, 20, 40, 40, true)]],
    ]);
    const steps = projectSteps(x1);
    assert.deepEqual(
      steps.map((step) => [step.key, step.role, step.ids]),
      [
        ["0:o1", "print", ["sticker"]],
        ["0:x1", "cut", ["text", "fold", "sticker"]],
      ],
    );
    const engraves = drawing("x1", [
      ["engrave-vector", [rect("text", 20, 20, 50, 10, true)]],
      ["score", [rect("fold", 20, 40, 50, 1)]],
    ]);
    assert.equal(projectSteps(engraves)[0]?.role, "engrave");
    const scores = drawing("x1", [["score", [rect("fold", 20, 40, 50, 1)]]]);
    assert.equal(projectSteps(scores)[0]?.role, "score");
    assert.ok(!mayTakeSeveralDevices(scores));
    const c1 = drawing("c1", [
      ["engrave-vector", [rect("ink", 20, 20, 50, 10, true)]],
    ]);
    assert.equal(projectSteps(c1)[0]?.role, "print");
    // Plates of their own: each its steps, with its name or number.
    const plates = applyAll(printThenCut(), [
      {
        type: "set-plates",
        plates: 2,
        names: ["", "Deckel"],
        machines: ["", "c1"],
      },
      {
        type: "add-object",
        layer: "layer-cut",
        index: 1,
        object: rect("lid", 330 + 20 + 30, 30, 40, 40),
      },
    ]).document;
    const all = projectSteps(plates);
    assert.deepEqual(
      all.map((step) => stepTitle(text, step, plates)),
      [
        "1 · O1 drucken (Platte 1)",
        "2 · X1 schneiden (Platte 1)",
        "3 · C1 schneiden (Deckel)",
      ],
    );
    assert.equal(all[2]?.after, undefined);
    assert.deepEqual(stepDevices(all), ["O1", "X1", "C1"]);
    assert.ok(mayTakeSeveralDevices(plates));
    // An object of the drawing's own of print and cut makes it take several.
    assert.ok(
      mayTakeSeveralDevices(
        applyAll(scores, [
          {
            type: "update-object",
            id: "fold",
            patch: { process: "print-and-cut" },
          },
        ]).document,
      ),
    );
    // Plates of different machines take several too.
    assert.ok(
      mayTakeSeveralDevices(
        applyAll(scores, [
          { type: "set-plates", plates: 2, machines: ["", "c1"] },
        ]).document,
      ),
    );
  });

  it("make each print of several passes a step of its own, the hook of the passes", () => {
    const document = printThenCut();
    const passes: typeof printPassesOf = (_document, _plate, ids) => [
      { ids, inks: { colour: 0, white: 3, varnish: 0 }, height: 0.048 },
      {
        ids,
        inks: { colour: 1, white: 0, varnish: 1, flexible: true },
        height: 0.032,
      },
    ];
    const steps = projectSteps(document, passes);
    assert.notEqual(projectSteps(document, passes), steps, "not kept");
    assert.deepEqual(
      steps.map((step) => [step.key, step.pass, step.after]),
      [
        ["0:o1:0", 0, undefined],
        ["0:o1:1", 1, 0],
        ["0:x1", undefined, 1],
      ],
    );
    assert.equal(
      stepTitle(textOf("en"), steps[1] as DeviceStep, document),
      "2 · O1 prints pass 2",
    );
    // The cut follows the print, past the pass before it on the same device.
    assert.equal(printBefore(steps, steps[2] as DeviceStep), steps[1]);
    assert.equal(printBefore(steps, steps[1] as DeviceStep), null);
    assert.deepEqual(waitingFor(steps, steps[2] as DeviceStep), [
      steps[0],
      steps[1],
    ]);
    const done = {
      ...document,
      workflow: { states: { "0:o1:0": "done" as const } },
    };
    assert.deepEqual(
      waitingFor(
        projectSteps(done, passes),
        projectSteps(done, passes)[2] as DeviceStep,
      ).map((step) => step.key),
      ["0:o1:1"],
    );
  });

  it("names a device as it is written on it, and none of another maker", () => {
    assert.equal(deviceName("o1-small"), "O1");
    assert.equal(deviceName("o1-rotary"), "O1");
    assert.equal(deviceName("x1"), "X1");
    assert.equal(deviceName("c1"), "C1");
    assert.equal(deviceName("mine"), "");
    assert.equal(deviceName(undefined), "");
    // A step of no machine says so.
    const plain = applyAll(createDocument(), [
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: rect("a", 0, 0, 10, 10),
      },
      { type: "update-layer", id: "layer-1", patch: { process: "cut" } },
    ]).document;
    const step = projectSteps(plain)[0] as DeviceStep;
    assert.equal(step.key, "0:none");
    assert.equal(stepTitle(text, step, plain), "1 · kein Gerät schneiden");
    assert.equal(stepDevices([step]).length, 0);
  });
});

describe("the edits of the steps", () => {
  it("set the state of a step, keeping only those of steps that are there", () => {
    const document = printThenCut([
      {
        type: "set-workflow",
        workflow: { states: { "7:x1": "done" } },
      },
    ]);
    const [print, cut] = projectSteps(document) as [DeviceStep, DeviceStep];
    const opened = stepStateEdit(document, print, "opened");
    assert.equal(opened?.label, "Step 1 opened in xTool Studio");
    const after = applyAll(document, opened?.operations ?? []).document;
    assert.deepEqual(after.workflow, { states: { "0:o1": "opened" } });
    assert.equal(stepStateEdit(document, print, "open"), null);
    const done = stepStateEdit(
      after,
      projectSteps(after)[1] as DeviceStep,
      "done",
    );
    assert.equal(done?.label, "Step 2 done");
    const both = applyAll(after, done?.operations ?? []).document;
    assert.deepEqual(both.workflow?.states, {
      "0:o1": "opened",
      "0:x1": "done",
    });
    const again = stepStateEdit(
      both,
      projectSteps(both)[1] as DeviceStep,
      "open",
    );
    assert.equal(again?.label, "Open step 2 again");
    assert.deepEqual(
      applyAll(both, again?.operations ?? []).document.workflow,
      {
        states: { "0:o1": "opened" },
      },
    );
    // The last state gone, the workflow goes.
    const none = stepStateEdit(
      applyAll(document, [{ type: "set-workflow", workflow: null }]).document,
      { ...cut, state: "done" },
      "open",
    );
    assert.equal(none, null);
  });

  it("choose the device that cuts a plate's print, and the mat of the C1", () => {
    const document = printThenCut();
    const c1 = cutterEdit(document, 0, "c1");
    assert.equal(c1?.label, "Cut plate 1 on the C1");
    const cut = applyAll(document, c1?.operations ?? []).document;
    assert.deepEqual(cut.workflow, { cutters: ["c1"] });
    assert.equal(cutterEdit(cut, 0, "c1"), null);
    assert.equal(projectSteps(cut)[1]?.key, "0:c1");
    const back = applyAll(
      cut,
      cutterEdit(cut, 0, "x1")?.operations ?? [],
    ).document;
    assert.equal(back.workflow, undefined);
    // A plate after the drawing's last is named too, the plates between them the X1's.
    const later = applyAll(
      document,
      cutterEdit(document, 2, "c1")?.operations ?? [],
    ).document;
    assert.deepEqual(later.workflow, { cutters: ["", "", "c1"] });
    // The cutters of other plates stay, those at the end without one go.
    const two = applyAll(cut, [{ type: "set-plates", plates: 2 }]).document;
    const second = applyAll(
      two,
      cutterEdit(two, 1, "c1")?.operations ?? [],
    ).document;
    assert.deepEqual(second.workflow, { cutters: ["c1", "c1"] });
    assert.deepEqual(
      applyAll(second, cutterEdit(second, 1, "x1")?.operations ?? []).document
        .workflow,
      { cutters: ["c1"] },
    );
    const mat = matEdit(cut, "electrostatic");
    assert.equal(mat?.label, "Cut on the electrostatic mat of the C1");
    const on = applyAll(cut, mat?.operations ?? []).document;
    assert.deepEqual(on.workflow, { cutters: ["c1"], mat: "electrostatic" });
    assert.equal(matEdit(on, "electrostatic"), null);
    assert.deepEqual(
      applyAll(on, matEdit(on, "adhesive-12")?.operations ?? []).document
        .workflow,
      { cutters: ["c1"] },
    );
  });
});

describe("the job of a step", () => {
  it("is the plate's job where one device makes all of the plate", () => {
    const document = drawing("x1", [["cut", [rect("a", 10, 10, 20, 20)]]]);
    const step = projectSteps(document)[0] as DeviceStep;
    const job = stepDocument(document, step);
    assert.deepEqual(job.artboard, document.artboard);
    assert.deepEqual(Object.keys(job.objects), ["a"]);
    assert.equal(stepOffset(document, step, {}), null);
  });

  it("holds the step's objects alone on its device, moved by the offset kept after a print", () => {
    const document = printThenCut();
    const [print, cut] = projectSteps(document) as [DeviceStep, DeviceStep];
    const printed = stepDocument(document, print, {
      "o1>x1": { x: 1, y: 1 },
    });
    assert.deepEqual(printed.artboard, {
      width: 330,
      height: 420,
      machine: "o1",
    });
    assert.deepEqual(Object.keys(printed.objects), ["art"]);
    assert.deepEqual(printed.objects.art?.transform, [1, 0, 0, 1, 20, 20]);
    const job = stepDocument(document, cut, { "o1>x1": { x: 0.3, y: -0.2 } });
    assert.deepEqual(job.artboard, { width: 615, height: 320, machine: "x1" });
    assert.deepEqual(job.objects.outline?.transform, [1, 0, 0, 1, 15.3, 14.8]);
    assert.deepEqual(stepOffset(document, cut, { "o1>x1": { x: 0.3, y: 0 } }), {
      x: 0.3,
      y: 0,
    });
    // No offset, or one of nothing, leaves it where it is.
    assert.deepEqual(
      stepDocument(document, cut, { "o1>x1": { x: 0, y: 0 } }).objects.outline
        ?.transform,
      [1, 0, 0, 1, 15, 15],
    );
    assert.deepEqual(
      stepDocument(document, cut).objects.outline?.transform,
      [1, 0, 0, 1, 15, 15],
    );
  });

  it("cuts out what the O1 printed and cuts, its outline a cut of the device after", () => {
    const document = drawing("x1", [
      ["print-and-cut", [rect("sticker", 10, 10, 40, 40, true)]],
      ["cut", [{ ...rect("own", 60, 10, 20, 20), process: "print-and-cut" }]],
    ]);
    const [print, cut] = projectSteps(document) as [DeviceStep, DeviceStep];
    const printed = stepDocument(document, print);
    assert.equal(printed.artboard.machine, "o1");
    assert.equal(printed.layers[0]?.process, "print-and-cut");
    const job = stepDocument(document, cut);
    assert.equal(job.artboard.machine, "x1");
    assert.deepEqual(
      job.layers.map((layer) => layer.process),
      ["cut", "cut"],
    );
    assert.equal(job.objects.own?.process, "cut");
    assert.equal(job.objects.sticker?.process, null);
  });
});

describe("the checks across devices", () => {
  it("add up the prints before a step, each pass on the last, and nothing of a step that prints nothing", () => {
    const document = printThenCut();
    const [print, cut] = projectSteps(document) as [DeviceStep, DeviceStep];
    const steps: DeviceStep[] = [
      { ...print, height: 1.5 },
      { ...cut, at: 1, after: 0, device: "x1" },
      { ...cut, key: "0:c1", at: 2, after: 1, device: "c1" },
      { ...print, key: "0:o1:1", at: 3, after: 2, height: 1.6 },
      { ...cut, key: "0:c1:1", at: 4, after: 3, device: "c1" },
    ];
    assert.deepEqual(
      deviceFindings(document, steps, null).map((found) => [
        found.kind,
        found.step,
      ]),
      [["print-limit", "0:c1:1"]],
    );
  });

  it("warn of a print too high for the laser, and refuse one too high for the blade of the C1", () => {
    const document = printThenCut();
    const high =
      (height: number): typeof printPassesOf =>
      (_document, _plate, ids) => [
        { ids, inks: { colour: 1, white: 1, varnish: 0 }, height },
      ];
    assert.deepEqual(
      deviceFindings(document, projectSteps(document, high(2.6)), null),
      [
        {
          kind: "print-height",
          step: "0:x1",
          ids: ["outline"],
          device: "x1",
          size: 2.5,
        },
      ],
    );
    assert.deepEqual(
      deviceFindings(document, projectSteps(document, high(2.5)), null),
      [],
    );
    const c1 = { ...document, workflow: { cutters: ["c1"] } };
    assert.deepEqual(deviceFindings(c1, projectSteps(c1, high(3.2)), null), [
      {
        kind: "print-limit",
        step: "0:c1",
        ids: ["outline"],
        device: "c1",
        size: 3,
      },
    ]);
  });

  it("refuse material thicker than the mat of the C1 holds or the O1 measures", () => {
    const c1 = printThenCut([
      { type: "set-workflow", workflow: { cutters: ["c1"] } },
    ]);
    assert.deepEqual(deviceFindings(c1, projectSteps(c1), 3), []);
    const electrostatic = {
      ...c1,
      workflow: { cutters: ["c1"], mat: "electrostatic" as const },
    };
    assert.deepEqual(
      deviceFindings(electrostatic, projectSteps(electrostatic), 3),
      [
        {
          kind: "too-thick",
          step: "0:c1",
          ids: ["outline"],
          device: "c1",
          size: C1_MAT_THICKNESS.electrostatic,
        },
      ],
    );
    assert.deepEqual(
      deviceFindings(c1, projectSteps(c1), 300).map((found) => [
        found.kind,
        found.device,
        found.size,
      ]),
      [
        ["too-thick", "o1", 216],
        ["too-thick", "c1", 3],
      ],
    );
    // The X1 takes any.
    const x1 = printThenCut();
    assert.deepEqual(
      deviceFindings(x1, projectSteps(x1), 250).map((found) => found.device),
      ["o1"],
    );
  });

  it("find a step made before the step that its material goes through first", () => {
    const document = printThenCut([
      { type: "set-workflow", workflow: { states: { "0:x1": "opened" } } },
    ]);
    assert.deepEqual(deviceFindings(document, projectSteps(document), null), [
      { kind: "step-order", step: "0:x1", ids: ["outline"], device: "x1" },
    ]);
    const report = checkReport(document);
    const found = report.findings.find((each) => each.kind === "step-order");
    assert.equal(found?.severity, "warning");
    assert.equal(found?.machine, "X1");
    assert.deepEqual(
      found?.places.map((place) => place.key),
      ["step-order:0:x1"],
    );
    // Done in order, nothing.
    const done = printThenCut([
      {
        type: "set-workflow",
        workflow: { states: { "0:o1": "done", "0:x1": "done" } },
      },
    ]);
    assert.equal(
      checkReport(done).findings.some((each) => each.kind === "step-order"),
      false,
    );
  });

  it("hold what another device makes of a plate to that device: what it offers and its working area", () => {
    // The O1 cuts nothing itself, the X1 does; deeper than the X1's bed, it can't.
    const document = drawing("o1", [
      ["engrave-raster", [rect("art", 20, 20, 100, 80, true)]],
      ["cut", [rect("outline", 15, 15, 110, 90), rect("low", 20, 330, 30, 30)]],
    ]);
    const kinds = checkReport(document).findings.map((found) => [
      found.kind,
      found.machine,
      found.ids,
    ]);
    assert.deepEqual(kinds, [["beyond-machine", "xTool X1", ["low"]]]);
    // What the X1 prints and cuts, it cuts after the O1 printed it.
    const sticker = drawing("x1", [
      ["print-and-cut", [rect("sticker", 10, 10, 40, 40, true)]],
    ]);
    assert.deepEqual(checkReport(sticker).findings, []);
    // Material too thick for the electrostatic mat, by the material of the drawing.
    const thick = printThenCut([
      {
        type: "set-workflow",
        workflow: { cutters: ["c1"], mat: "electrostatic" },
      },
      {
        type: "set-material",
        material: { id: "own-card", name: "Karton 2,5 mm" },
      },
    ]);
    const tooThick = checkReport(thick).findings.find(
      (found) => found.kind === "too-thick",
    );
    assert.equal(tooThick?.severity, "error");
    assert.equal(tooThick?.size, 2);
    assert.equal(tooThick?.machine, "C1");
  });
});

describe("the review of the agent's turn across devices", () => {
  it("gives the agent back the findings of its turn across devices, in words", () => {
    const before = printThenCut([
      {
        type: "set-workflow",
        workflow: { cutters: ["c1"], mat: "electrostatic" },
      },
    ]);
    const after = applyAll(before, [
      {
        type: "set-material",
        material: { id: "own-card", name: "Karton 2,5 mm" },
      },
    ]).document;
    const problems = newProblems(before, after);
    assert.deepEqual(
      problems.map((problem) => problem.kind),
      ["too-thick"],
    );
    const said = (kind: Finding["kind"], size: number): Finding => ({
      kind,
      severity: "warning",
      ids: ["outline"],
      machine: "X1",
      size,
      places: [{ key: `${kind}:0:x1`, ids: ["outline"] }],
    });
    const prompt = reviewPrompt(
      [said("print-height", 2.5), said("print-limit", 3), said("too-thick", 2)],
      after,
    );
    assert.match(
      prompt,
      /- outline \(outline\) are cut by the X1 after a print of the O1 higher than 2\.5 mm, which xTool Studio warns of, as the laser head may touch it \[print-height:0:x1\]/,
    );
    assert.match(prompt, /higher than 3 mm, which xTool Studio refuses/);
    assert.match(
      prompt,
      /are made by the X1 of material thicker than the 2 mm that it takes/,
    );
  });
});
