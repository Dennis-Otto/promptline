import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { History } from "../src/shared/document/history.ts";
import {
  type Machine,
  newOwnMachine,
} from "../src/shared/document/machines.ts";
import type {
  Document,
  DrawObject,
  Id,
  Layer,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { movedBy, plateLeft, plateTop } from "../src/shared/document/plates.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import type {
  NoView,
  WindowAsk,
  WindowView,
} from "../src/shared/window-view.ts";

/** A square of a side at a place, cut, red unless given. */
function square(
  id: Id,
  x: number,
  y: number,
  side = 10,
  fill = "#ff0000",
): DrawObject {
  return {
    id,
    kind: "rect",
    name: id,
    transform: [1, 0, 0, 1, x, y],
    style: { fill, stroke: "#000000", strokeWidth: 0.1 },
    process: null,
    width: side,
    height: side,
    cornerRadius: 0,
  } as DrawObject;
}

/** A layer of a test, open and shown unless said. */
function layer(id: Id, more: Partial<Layer> = {}): Layer {
  return {
    id,
    name: id,
    visible: true,
    locked: false,
    process: "cut",
    objects: [],
    ...more,
  } as Layer;
}

/**
 * A drawing of 100 × 100 mm: the layer front with a, b and c, a hidden layer with h,
 * a locked layer with l, and an empty layer; a window that does what it is asked.
 */
function workspace(more: Partial<Workspace> = {}) {
  const welcome = welcomeDocument();
  const operations: Operation[] = [
    { type: "set-artboard", artboard: { width: 100, height: 100 } },
    { type: "add-layer", layer: layer("front"), index: 0 },
    {
      type: "add-layer",
      layer: layer("hidden", { visible: false }),
      index: 1,
    },
    { type: "add-layer", layer: layer("locked", { locked: true }), index: 2 },
    { type: "add-layer", layer: layer("empty"), index: 3 },
    ...Object.keys(welcome.objects).map(
      (id) => ({ type: "remove-object", id }) as Operation,
    ),
    ...welcome.layers.map(
      (each) => ({ type: "remove-layer", id: each.id }) as Operation,
    ),
    {
      type: "add-object",
      layer: "front",
      index: 0,
      object: square("a", 10, 10),
    },
    {
      type: "add-object",
      layer: "front",
      index: 1,
      object: square("b", 30, 10, 10, "#00ff00"),
    },
    {
      type: "add-object",
      layer: "front",
      index: 2,
      object: square("c", 50, 10),
    },
    {
      type: "add-object",
      layer: "hidden",
      index: 0,
      object: square("h", 70, 70),
    },
    {
      type: "add-object",
      layer: "locked",
      index: 0,
      object: square("l", 70, 10),
    },
  ];
  const drawing = applyAll(welcome, operations).document;
  const shown: WindowView = {
    selection: [],
    zoom: 100,
    visible: { x: 0, y: 0, width: 100, height: 100 },
    grid: true,
    spacing: "auto",
    snap: true,
    outline: false,
    look: false,
    live: false,
    tool: "select",
    panel: "chat",
  };
  const asks: WindowAsk[] = [];
  let state = shown;
  const view = async (ask: WindowAsk): Promise<WindowView | NoView> => {
    asks.push(ask);
    state = {
      ...state,
      ...(ask.select ? { selection: ask.select } : {}),
      ...(ask.grid === undefined ? {} : { grid: ask.grid }),
      ...(ask.spacing === undefined ? {} : { spacing: ask.spacing }),
      ...(ask.snap === undefined ? {} : { snap: ask.snap }),
      ...(ask.outline === undefined ? {} : { outline: ask.outline }),
      ...(ask.look === undefined ? {} : { look: ask.look }),
      ...(ask.zoom === "in" ? { zoom: state.zoom * 1.5 } : {}),
      ...(ask.percent ? { zoom: ask.percent } : {}),
      ...(ask.region ? { visible: ask.region } : {}),
    };
    return state;
  };
  const space: Workspace = {
    history: new History(drawing),
    client: "Test agent",
    changed: () => {},
    view,
    ...more,
  };
  const call = (name: string, args: Record<string, unknown> = {}) => {
    const tool = TOOLS.find((each) => each.name === name);
    assert.ok(tool, name);
    return tool.run(space, args as never) as Record<string, unknown>;
  };
  const document = (): Document => space.history.document;
  return { call, space, asks, document };
}

type Report = {
  selected: { id: string; name: string; kind: string; layer: string }[];
  plate: number;
  plates: number;
  zoom: number;
  grid: boolean;
  spacing: string;
  visible: { x: number; y: number; width: number; height: number };
};

describe("the view of the window for the agent", () => {
  it("reads the selection, the plate and the switches as the window shows them", async () => {
    const { call } = workspace();
    await call("select_objects", { ids: ["b", "a"] });
    const read = (await call("get_view")) as unknown as Report;
    assert.deepEqual(read.selected, [
      { id: "b", name: "b", kind: "rect", layer: "front" },
      { id: "a", name: "a", kind: "rect", layer: "front" },
    ]);
    assert.equal(read.plate, 1);
    assert.equal(read.plates, 1);
    assert.equal(read.grid, true);
    assert.equal(read.spacing, "auto");
  });

  it("leaves out of the selection what the drawing no longer has", async () => {
    const { call } = workspace({
      view: async () => ({
        selection: ["a", "gone"],
        zoom: 50,
        visible: { x: 0, y: 0, width: 10, height: 10 },
        grid: false,
        spacing: "1",
        snap: false,
        outline: false,
        look: false,
        live: false,
        tool: "pen",
        panel: "layers",
      }),
    });
    const read = (await call("get_view")) as unknown as Report;
    assert.deepEqual(
      read.selected.map((each) => each.id),
      ["a"],
    );
  });

  it("says why it sees no view", async () => {
    const { call } = workspace({ view: undefined });
    await assert.rejects(
      async () => call("get_view"),
      /This client sees no window of Promptline/,
    );
    const { call: blind } = workspace({
      view: async () => ({ unavailable: "the window shows no drawing yet" }),
    });
    await assert.rejects(
      async () => blind("get_view"),
      /The view of the window can't be read: the window shows no drawing yet\./,
    );
  });

  it("zooms one way at a time and switches the status bar as its buttons do", async () => {
    const { call, asks } = workspace();
    await assert.rejects(async () => call("set_view"), /Name what to change/);
    await assert.rejects(
      async () => call("set_view", { zoom: "fit", ids: ["a"] }),
      /Zoom one way at a time/,
    );
    await assert.rejects(
      async () => call("set_view", { zoom: "in", percent: 200 }),
      /Zoom one way at a time: zoom, percent, ids or region/,
    );
    const zoomed = (await call("set_view", {
      zoom: "in",
    })) as unknown as Report;
    assert.equal(zoomed.zoom, 150);
    const typed = (await call("set_view", {
      percent: 200,
    })) as unknown as Report;
    assert.equal(typed.zoom, 200);
    const fitted = (await call("set_view", {
      ids: ["a", "c"],
    })) as unknown as Report;
    assert.deepEqual(fitted.visible, { x: 10, y: 10, width: 50, height: 10 });
    await call("set_view", { region: { x: 1, y: 2, width: 3, height: 4 } });
    const switched = (await call("set_view", {
      grid: false,
      spacing: "5",
    })) as unknown as Report;
    assert.equal(switched.grid, false);
    assert.equal(switched.spacing, "5");
    assert.deepEqual(asks.slice(-5), [
      { zoom: "in" },
      { percent: 200 },
      { region: { x: 10, y: 10, width: 50, height: 10 } },
      { region: { x: 1, y: 2, width: 3, height: 4 } },
      { grid: false, spacing: "5" },
    ]);
  });

  it("refuses to show what the canvas can't", async () => {
    const { call } = workspace();
    await assert.rejects(
      async () => call("set_view", { ids: ["h"] }),
      /h lie\(s\) on a hidden layer/,
    );
    const { call: drawn, space } = workspace();
    space.history.commit({
      label: "A point",
      author: { kind: "user" },
      operations: [
        {
          type: "add-object",
          layer: "front",
          index: 3,
          object: {
            id: "dot",
            kind: "path",
            name: "dot",
            transform: [1, 0, 0, 1, 0, 0],
            style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
            process: null,
            d: "M 5 5",
          } as DrawObject,
        },
      ],
    });
    await assert.rejects(
      async () => drawn("set_view", { ids: ["dot"] }),
      /dot draw\(s\) nothing whose box the canvas could fit/,
    );
    await assert.rejects(
      async () => call("set_view", { zoom: "selection" }),
      /Nothing is selected in the window to zoom to/,
    );
    await call("select_objects", { ids: ["a"] });
    await call("set_view", { zoom: "selection" });
  });
});

describe("selecting in the window for the agent", () => {
  it("selects by ids, adds, selects all, alike and nothing", async () => {
    const { call } = workspace();
    const ids = async (args: Record<string, unknown>) =>
      ((await call("select_objects", args)) as unknown as Report).selected.map(
        (each) => each.id,
      );
    assert.deepEqual(await ids({ ids: ["a"] }), ["a"]);
    assert.deepEqual(await ids({ ids: ["c", "a"], add: true }), ["a", "c"]);
    assert.deepEqual(await ids({ all: true }), ["a", "b", "c"]);
    assert.deepEqual(await ids({ none: true }), []);
    // Alike in colour: a and c are red, b green; by the selection without ids.
    assert.deepEqual(await ids({ ids: ["a"], same: "color" }), ["a", "c"]);
    await ids({ ids: ["b"] });
    assert.deepEqual(await ids({ same: "color" }), ["b"]);
    assert.deepEqual(await ids({ same: "process" }), ["a", "b", "c"]);
  });

  it("refuses what a click can't select, and a call of no or two ways", async () => {
    const { call, space } = workspace();
    await assert.rejects(async () => call("select_objects"), /Name one way/);
    await assert.rejects(
      async () => call("select_objects", { all: true, none: true }),
      /Name one way/,
    );
    space.history.commit({
      label: "Lock b",
      author: { kind: "user" },
      operations: [{ type: "update-object", id: "b", patch: { locked: true } }],
    });
    await assert.rejects(
      async () => call("select_objects", { ids: ["h", "l", "b"] }),
      /h lies on the hidden layer hidden; l lies on the locked layer locked; b is locked/,
    );
    await assert.rejects(
      async () => call("select_objects", { same: "color" }),
      /Nothing is selected to compare with/,
    );
  });

  it("adds to a selection whose objects went away", async () => {
    const { call, space } = workspace();
    await call("select_objects", { ids: ["a", "b"] });
    space.history.commit({
      label: "Remove a",
      author: { kind: "user" },
      operations: [{ type: "remove-object", id: "a" }],
    });
    const after = (await call("select_objects", {
      ids: ["c"],
      add: true,
    })) as unknown as Report;
    assert.deepEqual(
      after.selected.map((each) => each.id),
      ["b", "c"],
    );
  });
});

describe("duplicating and stacking for the agent", () => {
  it("copies by 5 mm, in place, and onto a layer named", () => {
    const { call, document } = workspace();
    const moved = call("duplicate_objects", { ids: ["a"] }) as {
      copies: string[];
      layers: string[];
      box: { x: number; y: number };
    };
    assert.equal(moved.copies.length, 1);
    assert.deepEqual(moved.layers, ["front"]);
    assert.deepEqual([moved.box.x, moved.box.y], [15, 15]);
    const placed = call("duplicate_objects", {
      ids: ["a", "b"],
      dx: 0,
      dy: 0,
      layer: "empty",
    }) as { copies: string[]; layers: string[]; box: { x: number } };
    assert.deepEqual(placed.layers, ["empty"]);
    assert.equal(placed.box.x, 10);
    assert.equal(
      document().layers.find((each) => each.id === "empty")?.objects.length,
      2,
    );
    // The original on a locked layer: its copy goes onto the top open layer.
    const freed = call("duplicate_objects", { ids: ["l"] }) as {
      layers: string[];
    };
    assert.notEqual(freed.layers[0], "locked");
  });

  it("refuses a locked layer to put the copies on, and a drawing of locked layers alone", () => {
    const { call, space } = workspace();
    assert.throws(
      () => call("duplicate_objects", { ids: ["a"], layer: "locked" }),
      /The layer locked is locked/,
    );
    space.history.commit({
      label: "Lock all",
      author: { kind: "user" },
      operations: space.history.document.layers.map(
        (each) =>
          ({
            type: "update-layer",
            id: each.id,
            patch: { locked: true },
          }) as Operation,
      ),
    });
    assert.throws(
      () => call("duplicate_objects", { ids: ["a"] }),
      /Every layer is locked/,
    );
  });

  it("moves objects in the stack of their layer", () => {
    const { call } = workspace();
    assert.deepEqual(call("stack_objects", { ids: ["a"], to: "front" }), {
      layers: [{ id: "front", name: "front", objects: ["b", "c", "a"] }],
    });
    assert.deepEqual(call("stack_objects", { ids: ["a"], to: "backward" }), {
      layers: [{ id: "front", name: "front", objects: ["b", "a", "c"] }],
    });
    assert.throws(
      () => call("stack_objects", { ids: ["c"], to: "front" }),
      /Nothing moves: c already lie\(s\) on top/,
    );
    assert.throws(
      () => call("stack_objects", { ids: ["b"], to: "back" }),
      /Nothing moves: b already lie\(s\) at the bottom/,
    );
    assert.throws(
      () => call("stack_objects", { ids: ["l"], to: "back" }),
      /l is locked or lies on a locked layer/,
    );
  });

  it("refuses a locked object in the stack", () => {
    const { call, space } = workspace();
    space.history.commit({
      label: "Lock b",
      author: { kind: "user" },
      operations: [{ type: "update-object", id: "b", patch: { locked: true } }],
    });
    assert.throws(
      () => call("stack_objects", { ids: ["b"], to: "front" }),
      /b is locked/,
    );
  });
});

describe("layers, shapes, exports and saving for the agent", () => {
  it("copies a layer with its objects, under a name and a process given", () => {
    const { call, document } = workspace();
    const copied = call("add_layer", { from: "front" }) as {
      id: string;
      name: string;
      objects: string[];
    };
    assert.equal(copied.name, "front copy");
    assert.equal(copied.objects.length, 3);
    const named = call("add_layer", {
      from: "front",
      name: "Engraved",
      process: "engrave-vector",
    }) as { id: string; name: string };
    assert.equal(named.name, "Engraved");
    assert.equal(
      document().layers.find((each) => each.id === named.id)?.process,
      "engrave-vector",
    );
    const empty = call("add_layer", { from: "empty" }) as {
      objects: string[];
    };
    assert.deepEqual(empty.objects, []);
    assert.throws(
      () => call("add_layer", { name: "Only a name" }),
      /Give the name and the process of the new layer, or from/,
    );
  });

  it("changes the numbers of a polygon, a star and a hinge, and refuses the rest", () => {
    const { call } = workspace();
    const polygon = call("add_shape", { kind: "polygon", x: 50, y: 50 }) as {
      id: string;
    };
    assert.deepEqual(
      (
        call("update_shape", { id: polygon.id, sides: 8 }) as {
          numbers: unknown;
        }
      ).numbers,
      { sides: 8, radius: 20 },
    );
    const star = call("add_shape", { kind: "star", x: 50, y: 50 }) as {
      id: string;
    };
    assert.equal(
      (call("update_shape", { id: star.id, points: 7 }) as { type: string })
        .type,
      "star",
    );
    assert.throws(
      () => call("update_shape", { id: star.id, points: 2 }),
      /The star is wrong/,
    );
    const hinge = call("add_shape", { kind: "hinge", x: 0, y: 0 }) as {
      id: string;
    };
    assert.deepEqual(
      (
        call("update_shape", { id: hinge.id, slit: 12 }) as {
          numbers: unknown;
        }
      ).numbers,
      { slit: 12, bridge: 3, spacing: 2 },
    );
    assert.throws(
      () => call("update_shape", { id: polygon.id }),
      /Name the numbers to change: those of a polygon are sides, radius/,
    );
    assert.throws(
      () => call("update_shape", { id: polygon.id, points: 5 }),
      /A polygon has no points: those of a polygon are sides, radius/,
    );
    assert.throws(
      () => call("update_shape", { id: "a", sides: 5 }),
      /a is no polygon, star or hinge of numbers/,
    );
    const gear = call("add_part", { type: "gear", x: 0, y: 0 }) as {
      id: string;
    };
    assert.throws(
      () => call("update_shape", { id: gear.id, sides: 5 }),
      /is no polygon, star or hinge of numbers/,
    );
    call("update_object", { id: polygon.id, locked: true });
    assert.throws(
      () => call("update_shape", { id: polygon.id, sides: 5 }),
      /is locked or lies on a locked layer/,
    );
  });

  it("exports the objects named, and saves the file where the user chooses", async () => {
    const saved: (readonly string[] | undefined)[] = [];
    const { call } = workspace({
      saveSvg: async (ids) => {
        saved.push(ids);
        return true;
      },
    });
    const only = call("export_svg", { ids: ["a"] }) as { svg: string };
    assert.match(only.svg, /<rect id="a"/);
    assert.doesNotMatch(only.svg, /id="b"/);
    assert.match((call("export_svg") as { svg: string }).svg, /id="b"/);
    assert.throws(
      () => call("export_svg", { ids: ["h"] }),
      /h lie\(s\) on a hidden layer, which the export leaves out/,
    );
    assert.deepEqual(await call("export_svg", { save: true }), { saved: true });
    assert.deepEqual(await call("export_svg", { ids: ["b"], save: true }), {
      saved: true,
    });
    assert.deepEqual(saved, [undefined, ["b"]]);
    const { call: none } = workspace();
    assert.throws(
      () => none("export_svg", { save: true }),
      /This client saves no file/,
    );
    // Many on a hidden layer: the first few by name, and how many more.
    call("duplicate_objects", {
      ids: ["a", "b", "c", "h", "l"],
      layer: "hidden",
    });
    assert.throws(
      () => call("export_svg", { ids: ["hidden"] }),
      /and 1 more lie\(s\) on a hidden layer/,
    );
  });

  it("saves the project as the menu File does", async () => {
    const asked: boolean[] = [];
    const { call } = workspace({
      saveProject: async (as) => {
        asked.push(as);
        return { saved: true, file: "Sign.promptline" };
      },
    });
    assert.deepEqual(await call("save_project"), {
      saved: true,
      file: "Sign.promptline",
    });
    await call("save_project", { as: true });
    assert.deepEqual(asked, [false, true]);
    const { call: none } = workspace();
    await assert.rejects(
      async () => none("save_project"),
      /This client saves no project/,
    );
  });
});

describe("the user's own machines for the agent", () => {
  /** A workspace whose settings keep the machines, as the app's do. */
  function machines(start: readonly Machine[] = []) {
    let kept = start;
    const space = workspace({
      machines: () => kept,
      keepMachines: (next) => {
        kept = next;
        return kept;
      },
    });
    return { ...space, kept: () => kept };
  }

  it("keeps the artboard as a machine, changes it and deletes it", () => {
    const { call, kept, document } = machines();
    const made = call("save_machine", { name: "Big bed", finest: 0.2 }) as {
      machine: Machine;
    };
    assert.equal(made.machine.name, "Big bed");
    assert.equal(made.machine.finest, 0.2);
    assert.equal(document().artboard.machine, made.machine.id);
    assert.equal(kept().length, 1);
    const changed = call("save_machine", { linesPerMm: 12 }) as {
      machine: Machine;
    };
    assert.equal(changed.machine.linesPerMm, 12);
    assert.throws(
      () => call("save_machine"),
      /The artboard names Big bed, a machine of the user's own already/,
    );
    const removed = call("save_machine", { remove: true }) as {
      removed: string;
      artboard: { machine?: string };
    };
    assert.equal(removed.removed, made.machine.id);
    assert.equal(removed.artboard.machine, undefined);
    assert.deepEqual(kept(), []);
    assert.throws(
      () => call("save_machine", { remove: true }),
      /The artboard names no machine of the user's own/,
    );
    // Without a name, it is named by its size.
    const plain = call("save_machine") as { machine: Machine };
    assert.equal(plain.machine.name, "100 × 100 mm");
  });

  it("changes the machine that the artboard names, and keeps the others", () => {
    const other = newOwnMachine({ width: 300, height: 200 }, [], "Other");
    const { call, kept } = machines([other]);
    const made = call("save_machine", { name: "Mine" }) as {
      machine: Machine;
    };
    call("save_machine", { finest: 0.3 });
    assert.deepEqual(
      kept().map((each) => [each.name, each.finest]),
      [
        ["Other", other.finest],
        ["Mine", 0.3],
      ],
    );
    assert.equal(made.machine.name, "Mine");
  });

  it("keeps at most so many, and nothing where the client keeps none", () => {
    const full = Array.from({ length: 20 }, (_, at) =>
      newOwnMachine({ width: 200, height: 100 }, [], `Own ${at}`),
    );
    const { call } = machines(full);
    assert.throws(() => call("save_machine"), /at most 20 machines/);
    const { call: none } = workspace();
    assert.throws(
      () => call("save_machine", { remove: true }),
      /names no machine/,
    );
    assert.throws(
      () => none("save_machine"),
      /This client keeps no machines of the user's own/,
    );
    const { call: unknown } = workspace({ keepMachines: (next) => next });
    assert.equal(
      (unknown("save_machine") as { machine: Machine }).machine.name,
      "100 × 100 mm",
    );
    // Settings that refuse it keep nothing, and the call says so.
    const { call: refusing, document } = workspace({ keepMachines: () => [] });
    assert.throws(
      () => refusing("save_machine", { name: "Too much" }),
      /The settings didn't keep the machine/,
    );
    assert.equal(document().artboard.machine, undefined);
  });
});

describe("forgetting the heights measured", () => {
  it("takes them out of the bed as one step, without the X1", async () => {
    const { call, space } = workspace();
    await assert.rejects(
      async () => call("measure_height", { forget: true }),
      /No height is measured for the document/,
    );
    space.history.commit({
      label: "Measured",
      author: { kind: "user" },
      operations: [
        {
          type: "set-bed",
          bed: {
            shown: true,
            kept: false,
            heights: [{ x: 1, y: 2, height: 49 }],
          },
        } as Operation,
      ],
    });
    await assert.rejects(
      async () => call("measure_height", { forget: true, points: [[1, 2]] }),
      /name no points with it/,
    );
    assert.deepEqual(await call("measure_height", { forget: true }), {
      forgotten: 1,
    });
    assert.equal(space.history.document.bed?.heights, undefined);
    await assert.rejects(
      async () => call("measure_height", {}),
      /Name the points to measure at, or forget/,
    );
  });
});

describe("a layer for all of its objects", () => {
  it("is taken by every tool that takes objects, by its id or its name", async () => {
    const { call } = workspace();
    const checked = (await call("normalize_paths", {
      ids: ["front"],
      check: true,
    })) as { left: number };
    assert.equal(checked.left, 0);
    const svg = call("export_svg", { ids: ["front"] }) as { svg: string };
    assert.match(svg.svg, /id="a"/);
    assert.match(svg.svg, /id="c"/);
  });
});

describe("a file for the user to download", () => {
  /** A workspace that keeps what it offers, and draws a picture as the window does. */
  function offering(picture?: Workspace["picture"]) {
    const offered: { name: string; bytes: Uint8Array }[] = [];
    const drawn: unknown[] = [];
    const space = workspace({
      offerFile: async (bytes, name) => {
        offered.push({ name, bytes });
        return `/chat/${name}`;
      },
      picture:
        picture ??
        (async (_document, dpi, look, view) => {
          drawn.push({ dpi, look, view });
          return new Uint8Array([137, 80, 78, 71]);
        }),
    });
    return { ...space, offered, drawn };
  }

  it("exports an SVG, a DXF or a PNG onto a card of the chat", async () => {
    const { call, offered, drawn } = offering();
    const svg = (await call("export_file", {
      format: "svg",
      ids: ["a"],
      name: "Sign: front",
    })) as { file: string; name: string; size: number };
    assert.equal(svg.name, "Sign_ front.svg");
    assert.equal(svg.file, "/chat/Sign_ front.svg");
    const text = new TextDecoder().decode(offered[0]?.bytes);
    assert.match(text, /<rect id="a"/);
    assert.doesNotMatch(text, /id="b"/);
    assert.equal(svg.size, offered[0]?.bytes.length);
    const dxf = (await call("export_file", { format: "dxf" })) as {
      name: string;
    };
    assert.equal(dxf.name, "Promptline.dxf");
    assert.match(new TextDecoder().decode(offered[1]?.bytes), /SECTION/);
    // A PNG of objects is cut to their box, at the density of the export.
    const png = (await call("export_file", {
      format: "png",
      ids: ["a"],
    })) as { name: string; size: number };
    assert.deepEqual(png, {
      file: "/chat/Promptline.png",
      name: "Promptline.png",
      size: 4,
    });
    assert.deepEqual(drawn, [
      {
        dpi: 300,
        look: false,
        view: { region: { x: 10, y: 10, width: 10, height: 10 } },
      },
    ]);
    await call("export_file", { format: "png" });
    assert.deepEqual(drawn.at(-1), { dpi: 300, look: false, view: undefined });
  });

  it("exports the plate that the window shows, alone, of a drawing of several plates", async () => {
    const drawn: Document[] = [];
    const offered: string[] = [];
    const { call, space } = workspace({
      shownPlate: () => 1,
      offerFile: async (bytes, name) => {
        offered.push(new TextDecoder().decode(bytes));
        return `/chat/${name}`;
      },
      picture: async (document) => {
        drawn.push(document);
        return new Uint8Array([137, 80, 78, 71]);
      },
    });
    const two = applyAll(space.history.document, [
      { type: "set-plates", plates: 2 },
    ]).document;
    // c goes onto the second plate, at the same place on it.
    space.history.commit({
      label: "Plates",
      author: { kind: "user" },
      operations: [
        { type: "set-plates", plates: 2 },
        ...movedBy(two, ["c"], plateLeft(two, 1), plateTop(two, 1)),
      ],
    });
    await call("export_file", { format: "svg" });
    assert.match(offered[0] as string, /<rect id="c"/);
    assert.doesNotMatch(offered[0] as string, /id="a"/);
    await call("export_file", { format: "png" });
    // The picture of the second plate alone, c on its artboard where it lies on it.
    const [plate] = drawn as [Document];
    assert.deepEqual(Object.keys(plate.objects), ["c"]);
    assert.deepEqual(plate.objects.c?.transform, [1, 0, 0, 1, 50, 10]);
    // Objects named go as they are, wherever they lie.
    await call("export_file", { format: "svg", ids: ["a"] });
    assert.match(offered[2] as string, /<rect id="a"/);
  });

  it("makes up for the kerf of the cuts in an SVG and a DXF, as File > Export does", async () => {
    const asked: { request: unknown; objects: string[] }[] = [];
    const answers: unknown[] = [];
    const offered: string[] = [];
    const { call, space } = workspace({
      offerFile: async (bytes, name) => {
        offered.push(new TextDecoder().decode(bytes));
        return `/chat/${name}`;
      },
      picture: async () => new Uint8Array([137, 80, 78, 71]),
      geometry: (async (request, document) => {
        asked.push({ request, objects: Object.keys(document.objects) });
        return answers.shift() ?? null;
      }) as Workspace["geometry"],
    });
    const cuts = (kerf: number) =>
      space.history.commit({
        label: "Kerf",
        author: { kind: "user" },
        operations: [
          { type: "update-layer", id: "front", patch: { kerf } } as Operation,
        ],
      });
    // Without a kerf the window isn't asked.
    await call("export_file", { format: "svg" });
    assert.equal(asked.length, 0);
    cuts(0.2);
    const wider = {
      label: "Kerf",
      operations: [{ type: "update-object", id: "a", patch: { width: 10.2 } }],
    };
    answers.push(wider, wider);
    await call("export_file", { format: "svg" });
    assert.match(offered[1] as string, /<rect id="a"[^>]* width="10\.2"/);
    await call("export_file", { format: "dxf", ids: ["a"] });
    assert.match(offered[2] as string, /SECTION/);
    // Of the objects named alone, the window sees what lies round them, which tells holes.
    assert.deepEqual(asked, [
      {
        request: { kind: "kerf", ids: [] },
        objects: ["a", "b", "c", "h", "l"],
      },
      {
        request: { kind: "kerf", ids: ["a"] },
        objects: ["a", "b", "c", "h", "l"],
      },
    ]);
    // Nothing to make up for leaves the lines as they are; the drawing always keeps its own.
    await call("export_file", { format: "svg", ids: ["b"] });
    assert.match(offered[3] as string, /<rect id="b"[^>]* width="10"/);
    assert.doesNotMatch(offered[3] as string, /id="a"/);
    assert.equal(
      (space.history.document.objects.a as { width: number }).width,
      10,
    );
    // No file with parts that would come out too small.
    answers.push({ unavailable: "the window didn't answer in time" });
    await assert.rejects(
      async () => call("export_file", { format: "svg" }),
      /kerf of the cuts wasn't made up for.*no file was made: the window didn't answer in time/,
    );
    assert.equal(offered.length, 4);
    // A picture draws the design as it is.
    await call("export_file", { format: "png" });
    const { call: alone, space: other } = offering();
    other.history.commit({
      label: "Kerf",
      author: { kind: "user" },
      operations: [
        {
          type: "update-layer",
          id: "front",
          patch: { kerf: 0.2 },
        } as Operation,
      ],
    });
    await assert.rejects(
      async () => alone("export_file", { format: "dxf" }),
      /the window of Promptline, which does it, isn't there/,
    );
  });

  it("says what it leaves out, and refuses what it can't export", async () => {
    const { call, space } = offering();
    space.history.commit({
      label: "Write",
      author: { kind: "user" },
      operations: [
        {
          type: "add-object",
          layer: "front",
          index: 0,
          object: {
            id: "words",
            kind: "text",
            name: "words",
            transform: [1, 0, 0, 1, 50, 50],
            style: { fill: "#000000", stroke: null, strokeWidth: 0 },
            process: null,
            text: "Hi",
            fontFamily: "Inter",
            fontSize: 10,
          } as DrawObject,
        },
      ],
    });
    const left = (await call("export_file", { format: "svg" })) as {
      skipped?: string[];
    };
    assert.deepEqual(left.skipped, ["words"]);
    await assert.rejects(
      async () => call("export_file", { format: "svg", ids: ["h"] }),
      /h lie\(s\) on a hidden layer, which the export leaves out/,
    );
    await assert.rejects(
      async () => call("export_file", { format: "png", ids: ["words"] }),
      /words draw\(s\) nothing to export as a picture/,
    );
    const { call: late } = offering(async () => ({
      unavailable: "the window of Promptline isn't open",
    }));
    await assert.rejects(
      async () => late("export_file", { format: "png" }),
      /The window didn't draw the picture: the window of Promptline isn't open/,
    );
    const { call: none } = workspace();
    await assert.rejects(
      async () => none("export_file", { format: "svg" }),
      /This client offers no files/,
    );
    const { call: blind } = workspace({ offerFile: async () => "/x" });
    await assert.rejects(
      async () => blind("export_file", { format: "png" }),
      /A PNG takes the window of Promptline/,
    );
  });
});

describe("a layer by a name that two layers have", () => {
  it("is refused with the ids to choose from, as a new Gravur beside the first", async () => {
    const { call, space } = workspace();
    space.history.commit({
      label: "Twins",
      author: { kind: "user" },
      operations: [
        { type: "add-layer", layer: layer("t1", { name: "Twin" }), index: 4 },
        {
          type: "add-layer",
          layer: layer("t2", { name: "twin ", process: "none" }),
          index: 5,
        },
      ],
    });
    await assert.rejects(
      async () =>
        call("add_shape", {
          kind: "rect",
          x: 1,
          y: 1,
          width: 2,
          height: 2,
          layer: "Twin",
        }),
      /2 layers have the name Twin: t1 \(cut\), t2 \(none\); name one by its id/,
    );
    const made = (await call("add_shape", {
      kind: "rect",
      x: 1,
      y: 1,
      width: 2,
      height: 2,
      layer: "t2",
    })) as { layer: string };
    assert.equal(made.layer, "t2");
  });
});
