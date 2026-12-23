import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import { timeOf } from "../src/main/work/jobs.ts";
import { inspect, inspectorHtml } from "../src/renderer/inspector.ts";
import { orderSummaryHtml } from "../src/renderer/order-sheet.ts";
import { plateWhat } from "../src/renderer/plate-bar.ts";
import { priceHtml } from "../src/renderer/price-view.ts";
import {
  BOTTLES,
  bladeSeconds,
  bySteps,
  coveredArea,
  DEFAULT_INK_PRICES,
  HEAD_SPEED,
  INK_PER_MM2,
  type InkPrices,
  inkCost,
  MOVE_SPEED,
  PRINT_SETUP,
  printInk,
  printSeconds,
  RUN_UP,
  SWEEP_STEP,
  stepCost,
  stepCosts,
} from "../src/shared/document/device-cost.ts";
import {
  digitsPath,
  GROUP_OFFSETS,
  GROUPS,
  MAX_OFFSET,
  type Offsets,
  offsetCutDocument,
  offsetFor,
  offsetPrintDocument,
  offsetReading,
  offsetsOf,
  offsetsWith,
  pairName,
  pairOf,
  secondOf,
} from "../src/shared/document/device-offset.ts";
import { History } from "../src/shared/document/history.ts";
import { spokenTime } from "../src/shared/document/job.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  type Layer,
  type Process,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { orderPlan } from "../src/shared/document/order.ts";
import { plateSummaries } from "../src/shared/document/plates.ts";
import {
  DEFAULT_RATES,
  inkPrices,
  priceOf,
} from "../src/shared/document/price.ts";
import { type DeviceStep, projectSteps } from "../src/shared/document/steps.ts";
import { documentXs } from "../src/shared/document/xs.ts";

/** Objects that the C1 makes by a process of theirs, on a layer of it with its settings. */
const onC1 = (
  objects: readonly DrawObject[],
  process: Process = "cut",
  c1?: Layer["c1"],
) => {
  const layer = { ...createDocument().layers[0], process, c1 } as Layer;
  return objects.map((object) => ({ object, layer, process }));
};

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

/** An O1 board with a print of 100 × 80 mm and a cut round it, a layer each. */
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

describe("the offset between two devices", () => {
  it("is kept for a pair of the O1 and the device after it, within 20 mm", () => {
    assert.deepEqual(offsetsOf({}), {});
    assert.deepEqual(
      offsetsOf({
        "o1>x1": { x: 0.5, y: -0.25, more: 1 },
        "o1>c1": { x: 0, y: 20 },
      }),
      { "o1>x1": { x: 0.5, y: -0.25 }, "o1>c1": { x: 0, y: 20 } },
    );
    for (const wrong of [
      null,
      [],
      "o1>x1",
      { "x1>o1": { x: 0, y: 0 } },
      { "o1>x1": { x: 0 } },
      { "o1>x1": { x: 0, y: MAX_OFFSET + 0.1 } },
      { "o1>x1": { x: Number.NaN, y: 0 } },
      { "o1>x1": null },
    ]) {
      assert.equal(offsetsOf(wrong), null, JSON.stringify(wrong));
    }
    assert.equal(pairOf("o1", "x1"), "o1>x1");
    assert.equal(pairOf("o1-small", "c1"), "o1>c1");
    assert.equal(pairOf("o1", "o1"), null);
    assert.equal(pairOf("o1-rotary", "x1"), null);
    assert.equal(pairOf("x1", "c1"), null);
    assert.equal(pairOf(undefined, "x1"), null);
    assert.equal(pairName("o1>x1"), "O1 → X1");
    assert.equal(pairName("o1>c1"), "O1 → C1");
    assert.equal(secondOf("o1>x1"), "x1");
    assert.equal(secondOf("o1>c1"), "c1");
    const kept = { "o1>x1": { x: 1, y: 2 } };
    assert.deepEqual(offsetFor(kept, "o1>x1"), { x: 1, y: 2 });
    assert.equal(offsetFor(kept, "o1>c1"), null);
    assert.equal(offsetFor(kept, null), null);
    assert.deepEqual(offsetsWith(kept, "o1>c1", { x: 0, y: 0 }), {
      "o1>x1": { x: 1, y: 2 },
      "o1>c1": { x: 0, y: 0 },
    });
    assert.deepEqual(offsetsWith(kept, "o1>x1", null), {});
  });

  it("is read from the groups that run on as one line, finer with an offset kept", () => {
    assert.equal(GROUPS, 29);
    assert.equal(GROUP_OFFSETS[14], 0);
    assert.deepEqual(offsetReading(15, 15, null), {
      offset: { x: 0, y: 0 },
      edge: false,
    });
    assert.deepEqual(offsetReading(17, 12, null), {
      offset: { x: 0.2, y: -0.3 },
      edge: false,
    });
    // A second test, made with what the first kept, reads what is left.
    assert.deepEqual(offsetReading(16, 14, { x: 0.2, y: -0.3 }), {
      offset: { x: 0.3, y: -0.4 },
      edge: false,
    });
    // A group at an end may mean more still, so a test again.
    assert.deepEqual(offsetReading(1, 29, null), {
      offset: { x: -2, y: 2 },
      edge: true,
    });
    assert.deepEqual(offsetReading(29, 15, { x: 19.5, y: 0 }), {
      offset: { x: MAX_OFFSET, y: 0 },
      edge: true,
    });
    for (const [x, y] of [
      [0, 15],
      [15, 30],
      [1.5, 15],
    ] as const) {
      assert.equal(offsetReading(x, y, null), null);
    }
  });

  it("prints a test on the O1 and makes its lines on the X1 or the C1, which open in xTool Studio", () => {
    const print = offsetPrintDocument("Offset print");
    assert.deepEqual(print.artboard, {
      width: 330,
      height: 420,
      machine: "o1",
    });
    assert.deepEqual(
      print.layers.map((layer) => [layer.name, layer.process, layer.objects]),
      [
        [
          "Offset print",
          "engrave-vector",
          ["offset-x", "offset-y", "offset-numbers", "offset-crosses"],
        ],
      ],
    );
    assert.equal(print.objects["offset-x"]?.style.fill, "#000000");
    const scored = offsetCutDocument("o1>x1", null, "Offset X1");
    assert.equal(scored.artboard.machine, "x1");
    assert.equal(scored.layers[0]?.process, "score");
    assert.equal(scored.objects["offset-x"]?.style.fill, null);
    const xLine = (document: Document) =>
      (document.objects["offset-x"] as { d: string }).d.split("M")[1];
    assert.equal(xLine(scored), "28 34L28 42");
    // Moved by what is kept, so that it measures what is left.
    assert.equal(
      xLine(offsetCutDocument("o1>x1", { x: 0.5, y: -1 }, "Offset X1")),
      "28.5 33L28.5 41",
    );
    const kiss = offsetCutDocument("o1>c1", null, "Offset C1");
    assert.deepEqual(kiss.artboard, {
      width: 304.8,
      height: 304.8,
      machine: "c1",
    });
    assert.equal(kiss.layers[0]?.process, "cut");
    assert.equal(kiss.layers[0]?.cutMode, "kiss");
    // Each becomes a file of xTool Studio with nothing left out.
    for (const document of [print, scored, kiss]) {
      let next = 0;
      const made = documentXs(document, "Offset", 0, () => `id-${next++}`);
      assert.deepEqual(made.skipped, []);
    }
    // The numbers of the groups, in seven segments: 8 takes all seven.
    assert.equal(digitsPath(8, 0, 0).split("M").length - 1, 7);
    assert.equal(digitsPath(1, 0, 0).split("M").length - 1, 2);
    assert.equal(digitsPath(29, 0, 0).split("M").length - 1, 11);
  });
});

describe("the time and the cost of each device", () => {
  it("cover the area of a fill, a picture's frame and a stroke by its width", () => {
    assert.equal(coveredArea(rect("a", 0, 0, 10, 20, true)), 200);
    const scaled = {
      ...rect("b", 0, 0, 10, 10, true),
      transform: [2, 0, 0, 3, 0, 0],
    } as DrawObject;
    assert.ok(Math.abs(coveredArea(scaled) - 600) < 1e-9);
    assert.ok(Math.abs(coveredArea(rect("c", 0, 0, 10, 10)) - 4) < 1e-9);
    const picture = {
      ...rect("d", 0, 0, 30, 20),
      kind: "image",
      src: "data:image/png;base64,",
    } as unknown as DrawObject;
    assert.equal(coveredArea(picture), 600);
    // Two squares and a ring in one path, whichever way each of them turns.
    const shapes = (d: string) =>
      coveredArea({
        ...rect("p", 0, 0, 1, 1, true),
        kind: "path",
        d,
      } as unknown as DrawObject);
    const square = "M0 0 H10 V10 H0 Z";
    assert.equal(shapes(`${square} M20 0 H30 V10 H20 Z`), 200);
    assert.equal(shapes(`${square} M20 0 V10 H30 V0 Z`), 200);
    assert.equal(shapes(`${square} M2 2 H8 V8 H2 Z`), 64);
    assert.equal(shapes(`${square} M2 2 V8 H8 V2 Z M4 4 H6 V6 H4 Z`), 68);
    // A text whose letters aren't drawn yet covers nothing, filled or not.
    const bare = {
      ...rect("t", 0, 0, 1, 1, true),
      kind: "text",
      text: "A",
      fontSize: 4,
      fontFamily: "Inter",
    } as unknown as DrawObject;
    assert.equal(coveredArea(bare), 0);
    assert.equal(
      coveredArea({
        ...bare,
        style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
      }),
      0,
    );
  });

  it("print by the area of each ink and the bottle that it comes in", () => {
    const art = [rect("a", 0, 0, 100, 100, true)];
    const ink = printInk(art, { colour: 1, white: 2, varnish: 1 });
    assert.ok(Math.abs(ink.colour - 1e4 * INK_PER_MM2.colour) < 1e-12);
    assert.ok(Math.abs(ink.white - 2e4 * INK_PER_MM2.white) < 1e-12);
    assert.equal(ink.flexible, 0);
    assert.ok(Math.abs(ink.varnish - 1e4 * INK_PER_MM2.white) < 1e-12);
    const flexible = printInk(art, {
      colour: 0,
      white: 1,
      varnish: 0,
      flexible: true,
    });
    assert.equal(flexible.white, 0);
    assert.ok(flexible.flexible > 0);
    const cost = inkCost(
      { colour: 125, white: 290, flexible: 290, varnish: 125 },
      DEFAULT_INK_PRICES,
    );
    assert.ok(Math.abs(cost - (20.99 + 35.99 + 35.99 + 23.99)) < 1e-9);
    assert.equal(BOTTLES.white, 290);
  });

  it("take the O1 its sweeps over the print, and the C1 its lines at the speed of its blade", () => {
    const art = [rect("a", 10, 10, 100, 87, true)];
    const sweeps = Math.ceil(87 / SWEEP_STEP - 1e-9) * 2;
    assert.ok(
      Math.abs(
        printSeconds(art, { colour: 1, white: 1, varnish: 0 }) -
          (PRINT_SETUP + (sweeps * (100 + 2 * RUN_UP)) / HEAD_SPEED),
      ) < 1e-9,
    );
    assert.equal(printSeconds([], { colour: 1, white: 1, varnish: 0 }), 0);
    const text = {
      ...rect("t", 0, 0, 1, 1),
      kind: "text",
      text: "",
      fontSize: 4,
      fontFamily: "Inter",
    } as unknown as DrawObject;
    assert.equal(printSeconds([text], { colour: 1, white: 1, varnish: 0 }), 0);
    const square = rect("s", 0, 0, 40, 30);
    // Its line at 50 mm/s, as the job of the fine-point blade says it, and the move to it.
    const move = Math.hypot(20, 15) / MOVE_SPEED;
    const takes = (
      process: Process,
      c1: Layer["c1"] | undefined,
      seconds: number,
    ) => {
      const made = bladeSeconds(onC1([square, text], process, c1));
      assert.ok(
        Math.abs(made - move - seconds) < 1e-9,
        `${process} ${JSON.stringify(c1)}: ${made - move}`,
      );
    };
    takes("cut", undefined, 140 / 50);
    takes("cut", { tool: "deep-cut" }, 140 / 20);
    takes("cut", { tool: "knife", speed: 10, passes: 3 }, (140 / 10) * 3);
    takes("score", undefined, 140 / 10);
    // A tool that fills runs along its lines, as far apart as they lie.
    takes(
      "engrave-vector",
      { tool: "pen-fill", spacing: 0.5 },
      1200 / 0.5 / 50,
    );
    // The ink takes no time that is known, also where what it prints is cut out: the cut
    // is a line of its own, as the contour of a sticker.
    takes("engrave-vector", undefined, 0);
    takes("print-and-cut", undefined, 0);
    // A picture has no line to cut, only the move to it.
    const picture = {
      ...rect("p", 0, 0, 40, 30),
      kind: "image",
      src: "data:image/png;base64,",
    } as unknown as DrawObject;
    assert.ok(
      Math.abs(
        bladeSeconds(onC1([picture])) - Math.hypot(20, 15) / MOVE_SPEED,
      ) < 1e-9,
    );
  });

  it("keep the cost of a step while nothing that it depends on changes", () => {
    const document = printThenCut([
      {
        type: "add-object",
        layer: "layer-1",
        index: 1,
        object: rect("far", 200, 300, 10, 10),
      },
    ]);
    const fresh = (drawn: Document, offsets = {}) =>
      projectSteps(drawn).map((step) =>
        stepCost(drawn, step, 60, DEFAULT_INK_PRICES, offsets),
      );
    const first = stepCosts(document, 60, DEFAULT_INK_PRICES);
    assert.deepEqual(first, fresh(document));
    // The print is kept through a step of the cut alone: its very ink.
    const moved = applyAll(document, [
      {
        type: "update-object",
        id: "far",
        patch: { transform: [1, 0, 0, 1, 210, 300] },
      },
    ]).document;
    const after = stepCosts(moved, 60, DEFAULT_INK_PRICES);
    assert.equal(after[0]?.ink, first[0]?.ink);
    assert.equal(after[0]?.step, projectSteps(moved)[0]);
    assert.deepEqual(after, fresh(moved));
    // Anything that a step depends on reckons it anew: its objects, a layer, the rates,
    // the inks, the offsets, the devices of its plate, a helper.
    const changes: [Document, number, InkPrices, Offsets][] = [
      [
        applyAll(moved, [
          { type: "update-object", id: "art", patch: { width: 60 } },
        ]).document,
        60,
        DEFAULT_INK_PRICES,
        {},
      ],
      [
        applyAll(moved, [
          { type: "update-layer", id: "print", patch: { visible: false } },
        ]).document,
        60,
        DEFAULT_INK_PRICES,
        {},
      ],
      [moved, 90, DEFAULT_INK_PRICES, {}],
      [moved, 60, { ...DEFAULT_INK_PRICES, whiteInkPrice: 1 }, {}],
      [moved, 60, DEFAULT_INK_PRICES, { "o1>x1": { x: 2, y: 3 } }],
      [
        applyAll(moved, [
          { type: "set-workflow", workflow: { cutters: ["c1"] } },
        ]).document,
        60,
        DEFAULT_INK_PRICES,
        {},
      ],
      [
        applyAll(moved, [
          {
            type: "add-object",
            layer: "print",
            index: 1,
            object: {
              ...rect("help", 30, 30, 5, 5, true),
              helper: true,
            } as DrawObject,
          },
        ]).document,
        60,
        DEFAULT_INK_PRICES,
        {},
      ],
    ];
    for (const [drawn, rate, inks, offsets] of changes) {
      const costs = stepCosts(drawn, rate, inks, offsets);
      assert.deepEqual(
        costs,
        projectSteps(drawn).map((step) =>
          stepCost(drawn, step, rate, inks, offsets),
        ),
      );
    }
    // A step that is gone is forgotten; it comes back anew.
    const printless = applyAll(moved, [
      { type: "remove-object", id: "art" },
    ]).document;
    assert.deepEqual(
      stepCosts(printless, 60, DEFAULT_INK_PRICES).map(
        (each) => each.step.device,
      ),
      ["x1"],
    );
    assert.deepEqual(stepCosts(moved, 60, DEFAULT_INK_PRICES), fresh(moved));
  });

  it("reckon each step of a project on its device, the X1's by its laser's time", () => {
    const document = printThenCut();
    assert.ok(bySteps(document));
    const [print, cut] = stepCosts(document, 60, DEFAULT_INK_PRICES) as [
      ReturnType<typeof stepCost>,
      ReturnType<typeof stepCost>,
    ];
    assert.equal(print.step.device, "o1");
    assert.ok(print.seconds > PRINT_SETUP);
    assert.ok(print.ink && print.ink.white > 0);
    assert.ok(print.inkCost > 0);
    assert.equal(print.time, (print.seconds / 3600) * 60);
    assert.equal(cut.step.device, "x1");
    assert.equal(cut.ink, null);
    assert.equal(cut.inkCost, 0);
    assert.ok(cut.seconds > 0);
    // The C1 cuts it at the speed of its blade.
    const c1 = printThenCut([
      { type: "set-workflow", workflow: { cutters: ["c1"] } },
    ]);
    const blade = stepCost(
      c1,
      projectSteps(c1)[1] as DeviceStep,
      60,
      DEFAULT_INK_PRICES,
      { "o1>c1": { x: 1, y: 1 } },
    );
    assert.ok(
      Math.abs(
        blade.seconds - bladeSeconds(onC1([rect("o", 16, 16, 110, 90)])),
      ) < 1e-9,
    );
    // A layer that makes nothing makes no time.
    const none = applyAll(document, [
      { type: "update-object", id: "art", patch: { process: "none" } },
    ]).document;
    assert.deepEqual(
      stepCosts(none, 60, DEFAULT_INK_PRICES).map((each) => each.step.device),
      ["x1"],
    );
    // Steps with passes of their own ink.
    const step = {
      ...(projectSteps(document)[0] as DeviceStep),
      inks: { colour: 2, white: 0, varnish: 1 },
    };
    const passes = stepCost(document, step, 60, DEFAULT_INK_PRICES);
    assert.equal(passes.ink?.white, 0);
    // A drawing of the C1 alone, by its blade: what makes nothing, by its layer or its
    // own process, takes no time.
    const c1Alone = applyAll(
      createDocument({ width: 304.8, height: 304.8, machine: "c1" }),
      [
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
          object: { ...rect("b", 100, 100, 20, 20), process: "none" },
        },
        {
          type: "add-layer",
          layer: {
            id: "guides",
            name: "Guides",
            visible: true,
            locked: false,
            process: "none",
            objects: [],
          },
          index: 1,
        },
        {
          type: "add-object",
          layer: "guides",
          index: 0,
          object: rect("g", 200, 200, 20, 20),
        },
      ],
    ).document;
    assert.ok(bySteps(c1Alone));
    // Slower and twice, as its layer says, it takes as much longer.
    const slow = applyAll(c1Alone, [
      {
        type: "update-layer",
        id: "layer-1",
        patch: { c1: { tool: "fine-cut", speed: 5, passes: 2 } },
      },
    ]).document;
    const [longer] = stepCosts(slow, 60, DEFAULT_INK_PRICES);
    assert.ok(longer && Math.abs(longer.seconds - (80 / 5) * 2) < 0.2);
    const [alone] = stepCosts(c1Alone, 60, DEFAULT_INK_PRICES);
    assert.ok(
      Math.abs(
        (alone?.seconds ?? 0) - bladeSeconds(onC1([rect("a", 10, 10, 20, 20)])),
      ) < 1e-9,
    );
    // A drawing of the X1 alone goes by its laser's time.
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
    assert.equal(bySteps(laser), false);
  });
});

describe("the price of a project on several devices", () => {
  it("has the only time that is told: neither the check nor the panels say that of a laser", () => {
    const document = printThenCut();
    const price = priceOf(document, DEFAULT_RATES, 1);
    assert.ok(price);
    const time = timeOf(document, []);
    assert.ok("devices" in time);
    assert.equal(time.seconds, Math.round(price.seconds));
    assert.deepEqual(
      time.devices.map((each) => each.device),
      ["O1", "X1"],
    );
    assert.doesNotMatch(
      JSON.stringify(inspect(document, [], () => null).lengths),
      /Time of the job/,
    );
    // The time of the job comes with the price: that of all devices together.
    const told = inspectorHtml({
      ...inspect(document, [], () => null),
      price,
    });
    assert.ok(
      told.includes(
        `<dt>Time of the job</dt><dd>≈ ${spokenTime(price.seconds)}</dd>`,
      ),
    );
    const { lengths: _none, ...bare } = inspect(document, [], () => null);
    assert.match(inspectorHtml({ ...bare, price }), /Time of the job/);
    // Its plate is the O1's: how much lies on it, and no time.
    const [plate] = plateSummaries(document);
    assert.ok(plate);
    assert.equal(plate.seconds, null);
    assert.equal(plateWhat(plate, "en"), "2 parts");
    assert.equal(
      plateWhat({ ...plate, seconds: 90 }, "en"),
      "2 parts · 1 min 30 s",
    );
    const list = TOOLS.find((each) => each.name === "list_plates");
    assert.ok(list);
    const { plates } = list.run(
      {
        history: new History(document),
        client: "Test agent",
        changed: () => {},
      },
      {} as never,
    ) as { plates: object[] };
    assert.equal("seconds" in (plates[0] as object), false);
  });

  it("adds the time of each device and the ink of the O1 to a piece", () => {
    const document = printThenCut();
    const price = priceOf(document, DEFAULT_RATES, 10);
    assert.ok(price);
    assert.deepEqual(
      price.devices?.map((device) => device.device),
      ["o1", "x1"],
    );
    const [o1, x1] = price.devices ?? [];
    assert.ok(o1 && x1);
    assert.ok(o1.ink > 0 && x1.ink === 0);
    assert.ok(Math.abs(price.ink - o1.ink) < 1e-12);
    assert.ok(Math.abs(price.seconds - (o1.seconds + x1.seconds)) < 1e-9);
    assert.ok(
      Math.abs(
        price.total -
          (price.setup + 10 * (price.material + price.laser + price.ink)) *
            (1 + DEFAULT_RATES.margin / 100),
      ) < 1e-9,
    );
    // A dearer white costs more.
    const dearer = priceOf(
      document,
      { ...DEFAULT_RATES, whiteInkPrice: 100 },
      10,
    );
    assert.ok((dearer?.ink ?? 0) > price.ink);
    const html = priceHtml(price, "de");
    assert.match(html, /Zeit O1 \(/);
    assert.match(html, /Zeit X1 \(/);
    assert.match(html, /Tinte des O1/);
    assert.doesNotMatch(html, /Laserzeit/);
    // A device not of xTool's is a laser; no ink, no row.
    const own = {
      ...price,
      ink: 0,
      devices: [{ device: "", seconds: 60, cost: 1, ink: 0 }],
    };
    const ownHtml = priceHtml(own);
    assert.match(ownHtml, /Laser time \(1 min 0 s\)/);
    assert.doesNotMatch(ownHtml, /Ink of the O1/);
    assert.deepEqual(inkPrices({}), DEFAULT_INK_PRICES);
    assert.equal(inkPrices({ varnishInkPrice: 1 }).varnishInkPrice, 1);
  });

  it("says the time of each device in the order, over all its plates", () => {
    const document = printThenCut();
    const order = orderPlan(
      document,
      ["art", "outline"],
      [{}, {}],
      () => null,
      {
        hourlyRate: 60,
        setupCost: 5,
        materialPrice: 25,
        margin: 20,
      },
    );
    assert.equal(order.copies, 2);
    assert.deepEqual(
      order.devices?.map((device) => device.device),
      ["o1", "x1"],
    );
    const plate = order.plates[0];
    assert.deepEqual(
      plate?.devices?.map((device) => device.device),
      ["o1", "x1"],
    );
    assert.ok(
      Math.abs(
        order.seconds -
          (order.devices ?? []).reduce((sum, each) => sum + each.seconds, 0),
      ) < 1e-6,
    );
    const html = orderSummaryHtml(order, document, "de");
    assert.match(
      html,
      /<dt>Zeit<\/dt><dd>O1 \d+ min \d+ s · X1 \d+ min \d+ s<\/dd>/,
    );
    const unnamed = orderSummaryHtml(
      { ...order, devices: [{ device: "", seconds: 30 }] },
      document,
    );
    assert.match(unnamed, /Laser time 30 s/);
  });
});
