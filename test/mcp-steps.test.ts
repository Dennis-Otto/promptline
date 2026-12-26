import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import type { Offsets } from "../src/shared/document/device-offset.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";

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
    {
      type: "update-layer",
      id: "layer-1",
      patch: {
        process: "cut",
        laser: { power: 60, speed: 10, passes: 1 },
      },
    },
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

/** A workspace of a drawing, what it opened, and a call of a tool. */
function workspace(document: Document, more: Partial<Workspace> = {}) {
  const space: Workspace = {
    history: new History(document),
    client: "Test agent",
    changed: () => {},
    ...more,
  };
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const tool = TOOLS.find((each) => each.name === name);
    assert.ok(tool, name);
    return (await tool.run(space, args as never)) as Record<string, unknown>;
  };
  return { space, call };
}

/** The offsets of a workspace, kept as the settings keep them. */
function offsetsKept(start: Offsets = {}) {
  let kept = start;
  return {
    get: () => kept,
    set: (offsets: Offsets) => {
      kept = offsets;
    },
  };
}

describe("the steps in the chat", () => {
  it("lists each step with its device, what it does, its state, and the offsets kept", async () => {
    const { call } = workspace(printThenCut(), {
      deviceOffsets: offsetsKept({ "o1>x1": { x: 0.3, y: -0.2 } }),
    });
    assert.deepEqual(await call("list_steps"), {
      severalDevices: true,
      next: 1,
      steps: [
        {
          step: 1,
          plate: 1,
          device: "O1",
          machine: "o1",
          does: "print",
          objects: 1,
          state: "open",
          printHeight: 0.032,
          title: "1 · O1 prints",
        },
        {
          step: 2,
          plate: 1,
          device: "X1",
          machine: "x1",
          does: "cut",
          objects: 1,
          state: "open",
          after: 1,
          title: "2 · X1 cuts",
        },
      ],
      mat: "adhesive-12",
      offsets: [
        { pair: "o1>x1", devices: "O1 → X1", offset: { x: 0.3, y: -0.2 } },
        { pair: "o1>c1", devices: "O1 → C1", offset: null },
      ],
    });
    // A client without the settings knows no offset; a drawing of no machine, no device.
    const plain = workspace(
      applyAll(createDocument(), [
        { type: "update-layer", id: "layer-1", patch: { process: "cut" } },
        {
          type: "add-object",
          layer: "layer-1",
          index: 0,
          object: rect("a", 0, 0, 10, 10),
        },
      ]).document,
    );
    const listed = await plain.call("list_steps");
    assert.equal(listed.severalDevices, false);
    assert.deepEqual(
      (listed.steps as { device: unknown; machine: unknown }[]).map((each) => [
        each.device,
        each.machine,
      ]),
      [[null, null]],
    );
    assert.deepEqual(
      (listed.offsets as { offset: unknown }[]).map((each) => each.offset),
      [null, null],
    );
  });

  it("sets the state of a step only after the steps before it, unless the user said otherwise", async () => {
    const words: string[] = ["der Druck ist fertig"];
    const { space, call } = workspace(printThenCut(), {
      said: (said) => words.some((each) => each.includes(said)),
    });
    await assert.rejects(
      async () => call("set_step", { step: 1 }),
      /Give a state, a cutter or a mat/,
    );
    await assert.rejects(
      async () => call("set_step", { state: "done" }),
      /Give a step from 1 to 2, as list_steps numbers them/,
    );
    await assert.rejects(
      async () => call("set_step", { step: 3, state: "done" }),
      /Give a step from 1 to 2/,
    );
    await assert.rejects(
      async () => call("set_step", { step: 2, state: "done" }),
      /Step 2 takes the material after step 1, the O1 prints, which isn't done yet/,
    );
    await assert.rejects(
      async () => call("set_step", { step: 2, state: "done", anyway: "ok" }),
      /The user didn't write "ok" in the chat/,
    );
    assert.deepEqual(
      await call("set_step", {
        step: 2,
        state: "opened",
        anyway: "Druck ist fertig",
      }),
      {
        next: 1,
        steps: [
          { step: 1, device: "O1", does: "print", state: "open" },
          { step: 2, device: "X1", does: "cut", state: "opened" },
        ],
        mat: "adhesive-12",
      },
    );
    await call("set_step", { step: 1, state: "done" });
    const done = await call("set_step", { step: 2, state: "done" });
    assert.equal(done.next, null);
    // All done, none is next; the mat chosen is listed.
    await call("set_step", { mat: "electrostatic" });
    const listed = await call("list_steps");
    assert.equal(listed.next, null);
    assert.equal(listed.mat, "electrostatic");
    // Open again, and the same state twice, which changes nothing.
    await call("set_step", { step: 2, state: "open" });
    const before = space.history.document;
    await call("set_step", { step: 2, state: "open" });
    assert.equal(space.history.document, before);
  });

  it("makes all that a call sets one step, or none of it where any is refused", async () => {
    const { space, call } = workspace(printThenCut());
    const all = {
      step: 2,
      cutter: "c1",
      mat: "electrostatic",
      state: "done",
    };
    await assert.rejects(
      async () => call("set_step", all),
      /Step 2 takes the material after step 1/,
    );
    // The mat and the cutter stayed before, of which the refusal said nothing.
    assert.equal(space.history.steps.length, 0);
    const { workflow } = space.history.document;
    assert.equal(workflow, undefined);
    await call("set_step", { step: 1, state: "done" });
    await call("set_step", all);
    assert.deepEqual(
      space.history.steps.map((step) => step.label),
      ["Step 1 done", "Step 2 done"],
    );
    assert.deepEqual(space.history.document.workflow?.cutters, ["c1"]);
    assert.equal(space.history.document.workflow?.mat, "electrostatic");
  });

  it("chooses the cutter of an O1 plate and the mat of the C1, and refuses a cutter elsewhere", async () => {
    const { space, call } = workspace(printThenCut());
    const cut = await call("set_step", {
      step: 2,
      cutter: "c1",
      mat: "electrostatic",
    });
    assert.deepEqual(cut.steps, [
      { step: 1, device: "O1", does: "print", state: "open" },
      { step: 2, device: "C1", does: "cut", state: "open" },
    ]);
    assert.equal(cut.mat, "electrostatic");
    assert.deepEqual(space.history.document.workflow, {
      cutters: ["c1"],
      mat: "electrostatic",
    });
    // Again, nothing changes.
    const before = space.history.document;
    await call("set_step", { step: 2, cutter: "c1", mat: "electrostatic" });
    assert.equal(space.history.document, before);
    // The cutter and the state at once: the step, named anew, is the C1's.
    await call("set_step", { step: 1, state: "done" });
    const both = await call("set_step", {
      step: 2,
      cutter: "x1",
      state: "done",
    });
    assert.deepEqual((both.steps as { state: string }[])[1], {
      step: 2,
      device: "X1",
      does: "cut",
      state: "done",
    });
    const sticker = workspace(
      applyAll(createDocument({ width: 615, height: 320, machine: "x1" }), [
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
      ]).document,
    );
    await assert.rejects(
      async () => sticker.call("set_step", { step: 2, cutter: "c1" }),
      /Plate 1 is no plate of the O1 on its board/,
    );
    const empty = workspace(createDocument());
    await assert.rejects(
      async () => empty.call("set_step", { step: 1, state: "done" }),
      /The drawing has no step: nothing on it is made by a device/,
    );
  });

  it("opens a step in xTool Studio alone, after the steps before it, and says a new tab", async () => {
    const opened: string[] = [];
    const tabs: ({ tab: string; earlier?: string } | null)[] = [
      { tab: "Box – 1 · O1 prints" },
      { tab: "Box – 2 · X1 cuts (2)", earlier: "Box – 2 · X1 cuts" },
      null,
    ];
    const shown: number[] = [];
    const { call } = workspace(printThenCut(), {
      openStep: async (key) => {
        opened.push(key);
        return tabs.shift() ?? null;
      },
      showPlate: (plate: number) => {
        shown.push(plate);
      },
      said: (words) => words === "schneid trotzdem",
    } as Partial<Workspace>);
    assert.deepEqual(await call("open_step_in_xtool", { step: 1 }), {
      opened: true,
      step: 1,
      device: "O1",
      tab: "Box – 1 · O1 prints",
    });
    await assert.rejects(
      async () => call("open_step_in_xtool", { step: 2 }),
      /Step 2 takes the material after step 1, the O1 prints/,
    );
    const again = await call("open_step_in_xtool", {
      step: 2,
      anyway: "schneid trotzdem",
    });
    assert.equal(again.tab, "Box – 2 · X1 cuts (2)");
    assert.match(again.note as string, /close the tab "Box – 2 · X1 cuts"/);
    assert.deepEqual(
      await call("open_step_in_xtool", {
        step: 2,
        anyway: "schneid trotzdem",
      }),
      {
        opened: false,
        step: 2,
        device: "X1",
        why: "Nothing opened: the user cancelled a question of the window, such as where to save a drawing that has no file yet, or a message there told them why. Say so in one sentence, and call this again only once the user asks for it.",
      },
    );
    assert.deepEqual(opened, ["0:o1", "0:x1", "0:x1"]);
    // A step of the laser without power and speed goes to no device unasked, while one
    // of the O1, which prints, takes none.
    await call("update_layer", { id: "layer-1", laser: null });
    await assert.rejects(
      async () =>
        call("open_step_in_xtool", { step: 2, anyway: "schneid trotzdem" }),
      /have no power and speed, .*: Layer 1 \(cut, 1 object\(s\)\)\. The drawing names no material/,
    );
    await call("open_step_in_xtool", { step: 1 });
    // Without the window, nothing opens; a step of no machine goes to no device.
    await assert.rejects(
      async () =>
        workspace(printThenCut()).call("open_step_in_xtool", { step: 1 }),
      /only the window of Promptline does/,
    );
    const none = workspace(
      applyAll(createDocument({ width: 330, height: 420 }), [
        { type: "set-plates", plates: 2, machines: ["", "o1"] },
        { type: "update-layer", id: "layer-1", patch: { process: "cut" } },
        {
          type: "add-object",
          layer: "layer-1",
          index: 0,
          object: rect("a", 10, 10, 20, 20),
        },
      ]).document,
      { openStep: async () => null },
    );
    await assert.rejects(
      async () => none.call("open_step_in_xtool", { step: 1 }),
      /Plate 1 names no machine, so step 1 goes to no device/,
    );
    // set_step names a step of no device so.
    const set = await none.call("set_step", { step: 1, state: "done" });
    assert.deepEqual((set.steps as { device: unknown }[])[0]?.device, null);
    // A machine of the user's own opens by its id.
    const own = workspace(
      applyAll(createDocument({ width: 400, height: 300, machine: "own-1" }), [
        {
          type: "update-layer",
          id: "layer-1",
          patch: {
            process: "cut",
            laser: { power: 60, speed: 10, passes: 1 },
          },
        },
        {
          type: "add-object",
          layer: "layer-1",
          index: 0,
          object: rect("a", 10, 10, 20, 20),
        },
      ]).document,
      { openStep: async () => ({ tab: "Own" }) },
    );
    assert.deepEqual(await own.call("open_step_in_xtool", { step: 1 }), {
      opened: true,
      step: 1,
      device: "own-1",
      tab: "Own",
    });
  });

  it("refuses to open a plate of several devices whole", async () => {
    const opened: number[] = [];
    const { call } = workspace(printThenCut(), {
      openInXtool: async (plate) => {
        opened.push(plate);
        return { tab: "Box" };
      },
    });
    await assert.rejects(
      async () => call("open_in_xtool"),
      /Plate 1 is made on several devices: step 1, the O1 prints, then step 2, the X1 cuts\. Open each step on its own with open_step_in_xtool/,
    );
    // Objects of it, the agent's choice, open as before.
    assert.deepEqual(await call("open_in_xtool", { ids: ["art"] }), {
      opened: true,
      plate: 1,
      plates: 1,
      objects: 1,
      tab: "Box",
    });
    assert.deepEqual(opened, [0]);
  });
});

describe("the offset between devices in the chat", () => {
  it("opens the parts of the test, reads the groups, says the offset kept and forgets it", async () => {
    const offsets = offsetsKept();
    const parts: string[] = [];
    const { call } = workspace(printThenCut(), {
      deviceOffsets: offsets,
      openOffsetTest: async (pair, part) => {
        parts.push(`${pair} ${part}`);
        return part === "print"
          ? { file: "/exports/print.xs" }
          : { refused: "xTool Studio isn't available here." };
      },
    });
    assert.deepEqual(
      await call("measure_device_offset", { pair: "o1>x1", open: "print" }),
      {
        pair: "o1>x1",
        offset: null,
        opened: "print",
        file: "/exports/print.xs",
      },
    );
    await assert.rejects(
      async () => call("measure_device_offset", { pair: "o1>x1", open: "cut" }),
      /xTool Studio didn't open the test: xTool Studio isn't available here\./,
    );
    assert.deepEqual(parts, ["o1>x1 print", "o1>x1 cut"]);
    await assert.rejects(
      async () =>
        call("measure_device_offset", {
          pair: "o1>x1",
          open: "cut",
          groupX: 15,
        }),
      /one at a time/,
    );
    await assert.rejects(
      async () => call("measure_device_offset", { pair: "o1>x1", groupX: 15 }),
      /in X and in Y both/,
    );
    await assert.rejects(
      async () => call("measure_device_offset", { pair: "o1>x1", groupY: 15 }),
      /in X and in Y both/,
    );
    assert.deepEqual(
      await call("measure_device_offset", {
        pair: "o1>x1",
        groupX: 17,
        groupY: 12,
      }),
      { pair: "o1>x1", offset: { x: 0.2, y: -0.3 } },
    );
    assert.deepEqual(offsets.get(), { "o1>x1": { x: 0.2, y: -0.3 } });
    const edge = await call("measure_device_offset", {
      pair: "o1>c1",
      groupX: 29,
      groupY: 15,
    });
    assert.deepEqual(edge.offset, { x: 2, y: 0 });
    assert.match(edge.note as string, /may be larger still/);
    assert.deepEqual(await call("measure_device_offset", { pair: "o1>x1" }), {
      pair: "o1>x1",
      offset: { x: 0.2, y: -0.3 },
    });
    assert.deepEqual(
      await call("measure_device_offset", { pair: "o1>x1", forget: true }),
      { pair: "o1>x1", offset: null, forgotten: true },
    );
    assert.deepEqual(offsets.get(), { "o1>c1": { x: 2, y: 0 } });
    // Without the window: no offset kept, nothing opened.
    await assert.rejects(
      async () =>
        workspace(printThenCut()).call("measure_device_offset", {
          pair: "o1>x1",
        }),
      /keeps no offset between devices/,
    );
    await assert.rejects(
      async () =>
        workspace(printThenCut(), { deviceOffsets: offsetsKept() }).call(
          "measure_device_offset",
          { pair: "o1>x1", open: "print" },
        ),
      /opens nothing in xTool Studio/,
    );
  });

  it("prices each device of a project and the ink of the O1", async () => {
    const { call } = workspace(printThenCut());
    const price = await call("estimate_price", {
      quantity: 2,
      whiteInkPrice: 50,
    });
    assert.equal((price.rates as { whiteInkPrice: number }).whiteInkPrice, 50);
    assert.equal(
      (price.rates as { colorInkPrice: number }).colorInkPrice,
      20.99,
    );
    assert.ok((price.inkEach as number) >= 0);
    assert.deepEqual(
      (price.devices as { device: string }[]).map((each) => each.device),
      ["O1", "X1"],
    );
    // A drawing of the X1 alone has no devices of its own.
    const laser = workspace(
      applyAll(createDocument({ width: 615, height: 320, machine: "x1" }), [
        { type: "update-layer", id: "layer-1", patch: { process: "cut" } },
        {
          type: "add-object",
          layer: "layer-1",
          index: 0,
          object: rect("a", 10, 10, 20, 20),
        },
      ]).document,
    );
    const alone = await laser.call("estimate_price");
    assert.equal(alone.devices, undefined);
    assert.equal(alone.inkEach, 0);
    // A plate of no machine before a plate of the O1 prices a device of no name.
    const mixed = workspace(
      applyAll(createDocument({ width: 330, height: 420 }), [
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
          object: {
            ...rect("b", 330 + 20 + 30, 30, 40, 40, true),
            process: "engrave-raster",
          },
        },
      ]).document,
    );
    const both = await mixed.call("estimate_price");
    assert.deepEqual(
      (both.devices as { device: string }[]).map((each) => each.device),
      ["", "O1"],
    );
  });
});
