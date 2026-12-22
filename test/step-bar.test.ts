import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  offsetKept,
  offsetSheetHtml,
  offsetSheetState,
  offsetWords,
} from "../src/renderer/offset-sheet.ts";
import {
  nextSheetDevice,
  stepBarHtml,
  stepPairs,
  stepsDeviceText,
} from "../src/renderer/step-bar.ts";
import { marksEdit } from "../src/shared/document/align-marks.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { type DeviceStep, projectSteps } from "../src/shared/document/steps.ts";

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

/** An O1 board with a print and a cut round it, a layer each. */
function printThenCut(more: Operation[] = []): Document {
  const empty = createDocument({ width: 330, height: 420, machine: "o1" });
  return applyAll(empty, [
    { type: "update-layer", id: "layer-1", patch: { process: "cut" } },
    {
      type: "add-object",
      layer: "layer-1",
      index: 0,
      object: rect("outline", 15, 15, 110, 90),
    },
    {
      type: "add-layer",
      layer: {
        id: "print",
        name: "Print",
        visible: true,
        locked: false,
        process: "print-and-cut",
        objects: [],
      },
      index: 0,
    },
    {
      type: "add-object",
      layer: "print",
      index: 0,
      object: rect("art", 20, 20, 100, 80, true),
    },
    ...more,
  ]).document;
}

describe("the bar of the steps", () => {
  it("shows each step with its button, its box and its state, the next device and the offset to measure", () => {
    const document = printThenCut();
    const html = stepBarHtml(document, {}, "de");
    assert.match(
      html,
      /<span class="device-step-chip state-open" data-step="0:o1"><input type="checkbox" class="device-step-done" data-step-done="0:o1" title="Abhaken, sobald der O1 ihn gemacht hat" aria-label="Erledigt: 1 · O1 drucken"><button type="button" class="device-step-open" data-step-open="0:o1" title="In xTool Studio öffnen: nur der Job des O1">1 · O1 drucken<svg/,
    );
    assert.match(html, /data-step-open="0:x1"[^>]*>2 · X1 schneiden/);
    assert.match(html, /class="device-step-arrow"/);
    assert.match(html, /<span class="device-step-state">offen<\/span>/);
    // The device that cuts the print on the O1's plate, which the user may change.
    assert.match(
      html,
      /<select class="device-step-cutter" data-step-cutter="0"[^>]*><option value="x1" selected>X1<\/option><option value="c1">C1<\/option><\/select>/,
    );
    assert.doesNotMatch(html, /data-step-mat/);
    assert.match(
      html,
      /<span class="device-step-next">Als Nächstes: O1<\/span>/,
    );
    assert.match(
      html,
      /<button type="button" class="device-step-offset unmeasured" data-step-offset="o1>x1"><svg[\s\S]*?Versatz O1 → X1 messen<\/button>/,
    );
    assert.equal(stepsDeviceText(document), "O1 → X1");
    assert.equal(nextSheetDevice(document), "o1");
  });

  it("says the state of each step, the offset kept, the mat of the C1, and when all are done", () => {
    const document = printThenCut([
      {
        type: "set-workflow",
        workflow: {
          cutters: ["c1"],
          mat: "electrostatic",
          states: { "0:o1": "done", "0:c1": "opened" },
        },
      },
    ]);
    const html = stepBarHtml(document, { "o1>c1": { x: 0.25, y: -0.5 } }, "de");
    assert.match(
      html,
      /class="device-step-chip state-done" data-step="0:o1"><input[^>]* checked/,
    );
    assert.match(
      html,
      /<span class="device-step-state">in xTool geöffnet<\/span>/,
    );
    assert.match(html, /<option value="c1" selected>C1<\/option>/);
    assert.match(
      html,
      /<select class="device-step-mat" data-step-mat[^>]*><option value="adhesive-12">Klebematte 12″<\/option><option value="electrostatic" selected>elektrostatische Matte<\/option><\/select>/,
    );
    assert.match(html, /Als Nächstes: C1/);
    assert.match(
      html,
      /class="device-step-offset" data-step-offset="o1>c1">[\s\S]*Versatz O1 → C1: X 0,25, Y -0,5 mm<\/button>/,
    );
    assert.equal(nextSheetDevice(document), "c1");
    const done = printThenCut([
      {
        type: "set-workflow",
        workflow: { states: { "0:o1": "done", "0:x1": "done" } },
      },
    ]);
    assert.match(
      stepBarHtml(done, {}),
      /<span class="device-step-next all-done"><svg[\s\S]*All steps done<\/span>/,
    );
    assert.equal(nextSheetDevice(done), undefined);
    // The mat of the C1 where none is chosen is the adhesive one.
    assert.match(
      stepBarHtml(
        printThenCut([{ type: "set-workflow", workflow: { cutters: ["c1"] } }]),
        {},
      ),
      /<option value="adhesive-12" selected>/,
    );
  });

  it("is empty for a drawing of one device, which needs no steps", () => {
    const laser = applyAll(
      createDocument({ width: 615, height: 320, machine: "x1" }),
      [
        { type: "update-layer", id: "layer-1", patch: { process: "cut" } },
        {
          type: "add-object",
          layer: "layer-1",
          index: 0,
          object: rect("a", 10, 10, 20, 20),
        },
      ],
    ).document;
    assert.equal(stepBarHtml(laser, {}), "");
    assert.equal(stepsDeviceText(laser), null);
    assert.equal(nextSheetDevice(laser), undefined);
    // The O1 alone, too.
    const print = applyAll(printThenCut(), [
      { type: "remove-object", id: "outline" },
    ]).document;
    assert.equal(stepBarHtml(print, {}), "");
    assert.equal(nextSheetDevice(print), undefined);
  });

  it("names the X1 next after the print of a sticker of the X1, and no cutter to choose on the X1's plate", () => {
    const sticker = applyAll(
      createDocument({ width: 615, height: 320, machine: "x1" }),
      [
        {
          type: "update-layer",
          id: "layer-1",
          patch: { process: "print-and-cut" },
        },
        {
          type: "add-object",
          layer: "layer-1",
          index: 0,
          object: rect("a", 10, 10, 20, 20, true),
        },
        {
          type: "set-workflow",
          workflow: { states: { "0:o1": "done" } },
        },
      ],
    ).document;
    const html = stepBarHtml(sticker, {});
    assert.doesNotMatch(html, /data-step-cutter/);
    assert.equal(nextSheetDevice(sticker), "x1");
    // A step of no device of xTool's says so.
    const steps = projectSteps(sticker);
    assert.deepEqual(stepPairs(steps), ["o1>x1"]);
    const own: DeviceStep[] = [
      { ...(steps[0] as DeviceStep), state: "done" },
      { ...(steps[1] as DeviceStep), device: "own-1" },
    ];
    assert.deepEqual(stepPairs(own), []);
    // A plate of no machine before plates of the O1 is a step of no device.
    const mixed = applyAll(createDocument({ width: 330, height: 420 }), [
      { type: "set-plates", plates: 2, machines: ["", "o1"] },
      { type: "update-layer", id: "layer-1", patch: { process: "cut" } },
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: rect("a", 10, 10, 20, 20),
      },
      {
        type: "add-object",
        layer: "layer-1",
        index: 1,
        object: rect("b", 330 + 20 + 30, 30, 40, 40),
      },
      {
        type: "add-object",
        layer: "layer-1",
        index: 2,
        object: {
          ...rect("c", 330 + 20 + 35, 35, 30, 30, true),
          process: "engrave-raster",
        },
      },
    ]).document;
    const mixedHtml = stepBarHtml(mixed, {}, "de");
    assert.match(
      mixedHtml,
      /data-step-open="0:none" title="In xTool Studio öffnen: nur der Job des kein Gerät">1 · kein Gerät schneiden/,
    );
    assert.match(mixedHtml, /Als Nächstes: kein Gerät/);
  });

  it("lays the cut of a print with alignment marks onto it from the step of the X1 or the C1, and says what came of it", () => {
    const plain = printThenCut();
    // Without marks, the steps align nothing.
    assert.doesNotMatch(stepBarHtml(plain, {}, "en"), /data-step-align/);
    const placed = marksEdit(plain, 0) as { operations: Operation[] };
    const marked = applyAll(plain, placed.operations).document;
    const html = stepBarHtml(marked, {}, "en");
    // Only the cut of the X1 after the print, not the print.
    assert.match(
      html,
      /<button type="button" class="device-step-align" data-step-align="0:x1" title="Find the three marks that the O1 printed where the print lies in the X1, and lay the cut lines onto it"><svg[\s\S]*?Align to marks<\/button>/,
    );
    assert.doesNotMatch(html, /data-step-align="0:o1"/);
    assert.doesNotMatch(html, /device-step-said/);
    assert.match(
      stepBarHtml(marked, {}, "de", {
        message: "Die Schnittlinien liegen auf dem Druck.",
        failed: false,
      }),
      /<span class="device-step-said" role="status">Die Schnittlinien liegen auf dem Druck\.<\/span>$/,
    );
    assert.match(
      stepBarHtml(marked, {}, "en", {
        message: "Nothing moved.",
        failed: true,
      }),
      /<span class="device-step-said refusal" role="status">Nothing moved\.<\/span>$/,
    );
  });
});

describe("the sheet of the offset", () => {
  it("shows the pair, what is kept, the three steps of the test and its buttons", () => {
    const state = offsetSheetState();
    assert.deepEqual(state, {
      pair: "o1>x1",
      x: "",
      y: "",
      message: "",
      failed: false,
    });
    const html = offsetSheetHtml(state, {}, "de");
    assert.match(
      html,
      /<select name="pair"><option value="o1>x1" selected>O1 → X1<\/option><option value="o1>c1">O1 → C1<\/option><\/select>/,
    );
    assert.match(html, /data-offset-open="print"/);
    assert.match(
      html,
      /data-offset-open="cut">Linien des X1 in xTool Studio öffnen/,
    );
    assert.match(
      html,
      /<input name="x" value="" inputmode="numeric"[^>]*placeholder="1–29" title="Gib eine ganze Zahl zwischen 1 und 29 ein.">/,
    );
    // Enter in a field keeps the numbers, as the one button that submits the form.
    assert.deepEqual(html.match(/<button type="submit"[^>]*>/g), [
      '<button type="submit" class="primary" data-offset-keep>',
    ]);
    assert.doesNotMatch(html, /data-offset-forget/);
    assert.doesNotMatch(html, /offset-message/);
    const c1 = offsetSheetHtml(
      {
        ...offsetSheetState("o1>c1"),
        x: "<17>",
        message: "Nope",
        failed: true,
      },
      { "o1>c1": { x: 0.3, y: -0.2 } },
      "en",
    );
    assert.match(c1, /value="&lt;17&gt;"/);
    assert.match(c1, /data-offset-open="cut">Open the Lines of the C1/);
    assert.match(c1, /X 0.3 mm, Y -0.2 mm/);
    assert.match(c1, /<p class="offset-message failed" role="alert">Nope<\/p>/);
    assert.match(c1, /data-offset-forget/);
    assert.match(
      offsetSheetHtml({ ...state, message: "Fine" }, {}, "en"),
      /<p class="offset-message" role="status">Fine<\/p>/,
    );
    assert.equal(offsetWords({ x: 0.25, y: -1 }, "de"), "X 0,25 mm, Y -1 mm");
  });

  it("reads the groups typed, from the offset kept, and says to type a group's number", () => {
    const state = { ...offsetSheetState(), x: " 17 ", y: "12" };
    const kept = offsetKept(state, {}, "en");
    assert.deepEqual(kept.offset, { x: 0.2, y: -0.3 });
    assert.match(kept.message, /^Kept: X 0.2 mm, Y -0.3 mm\. A second test/);
    const finer = offsetKept(
      { ...state, x: "16", y: "15" },
      { "o1>x1": { x: 0.2, y: -0.3 } },
    );
    assert.deepEqual(finer.offset, { x: 0.3, y: -0.3 });
    const edge = offsetKept({ ...state, x: "1", y: "15" }, {}, "de");
    assert.deepEqual(edge.offset, { x: -2, y: 0 });
    assert.doesNotMatch(edge.message, /zweiter Test/);
    for (const [x, y] of [
      ["", "15"],
      ["0", "15"],
      ["15", "30"],
      ["1.5", "15"],
      ["a", "15"],
    ]) {
      assert.deepEqual(
        offsetKept({ ...state, x: x as string, y: y as string }, {}, "en"),
        { offset: null, message: "Enter an integer between 1 and 29." },
      );
    }
  });
});
