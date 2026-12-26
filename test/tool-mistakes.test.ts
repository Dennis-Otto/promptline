/**
 * What becomes of a call where the agent is wrong, or knows less than the drawing does:
 * an argument that a tool doesn't have, a name that two things share, a plate of another
 * machine, a layer whose process changes, vinyl on its way to a laser.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type {
  CallToolResult,
  JSONRPCMessage,
} from "@modelcontextprotocol/sdk/types.js";
import { strFromU8, unzipSync } from "fflate";
import { z } from "zod";
import { argumentsOf } from "../src/main/mcp/arguments.ts";
import { mcpServer, RULES, toolList } from "../src/main/mcp/server.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { History } from "../src/shared/document/history.ts";
import { jobTime } from "../src/shared/document/job.ts";
import { MATERIALS, type Material } from "../src/shared/document/materials.ts";
import {
  type Document,
  type DrawObject,
  type Layer,
  plateLeft,
  plateTop,
} from "../src/shared/document/model.ts";
import type { Operation } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import { documentXs } from "../src/shared/document/xs.ts";

const PLYWOOD = MATERIALS.find((each) => each.id === "plywood-3") as Material;

function workspace(
  more: Partial<Workspace> = {},
  document = welcomeDocument(),
) {
  const space: Workspace = {
    history: new History(document),
    client: "Test agent",
    changed: () => {},
    ...more,
  };
  const call = (name: string, args: Record<string, unknown> = {}) => {
    const tool = TOOLS.find((each) => each.name === name);
    assert.ok(tool, name);
    return tool.run(space, args as never) as Record<string, unknown>;
  };
  const commit = (...operations: Operation[]) =>
    space.history.commit({
      label: "By hand",
      author: { kind: "user" },
      operations,
    });
  const layer = (id: string) =>
    space.history.document.layers.find((each) => each.id === id) as Layer;
  const object = (id: string) =>
    space.history.document.objects[id] as DrawObject;
  return { space, call, commit, layer, object };
}

/** A call as a client of MCP makes it: whether it was refused, and what it was told. */
async function overMcp(space: Workspace, name: string, args: unknown) {
  const server = mcpServer(space);
  const [ours, theirs] = InMemoryTransport.createLinkedPair();
  const { promise, resolve } = Promise.withResolvers<JSONRPCMessage>();
  ours.onmessage = resolve;
  await server.connect(theirs);
  await ours.start();
  await ours.send({
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: { name, arguments: args as Record<string, unknown> },
  });
  const { result } = (await promise) as unknown as { result: CallToolResult };
  await server.close();
  const [said] = result.content as { text: string }[];
  return { refused: result.isError === true, said: said?.text ?? "" };
}

const rect = (id: string, more: Partial<DrawObject> = {}): DrawObject =>
  ({
    id,
    kind: "rect",
    name: id,
    transform: [1, 0, 0, 1, 20, 20],
    width: 30,
    height: 20,
    cornerRadius: 0,
    style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
    process: null,
    ...more,
  }) as DrawObject;

const layerOf = (id: string, more: Partial<Layer> = {}): Layer => ({
  id,
  name: id,
  visible: true,
  locked: false,
  process: "cut",
  objects: [],
  ...more,
});

describe("an argument that a tool doesn't have", () => {
  it("is refused before anything happens, with those that there are", async () => {
    const { space } = workspace();
    const before = space.history.document;
    const wrong = await overMcp(space, "add_text", {
      text: "Anna",
      x: 10,
      y: 10,
      size: 20,
    });
    assert.equal(wrong.refused, true);
    assert.match(
      wrong.said,
      /Invalid arguments for tool add_text: there is no argument size; there are text, x, y, .*fontSize, capHeight/,
    );
    assert.equal(space.history.document, before);
    const right = await overMcp(space, "add_text", {
      text: "Anna",
      x: 10,
      y: 10,
      fontSize: 20,
    });
    assert.equal(right.refused, false);
    const none = await overMcp(space, "list_checkpoints", { steps: 2 });
    assert.match(none.said, /there is no argument steps, as it takes none/);
    // What the schema refuses by itself names its argument too.
    const kinds = await overMcp(space, "place_parts", {
      parts: [{ id: "a", at: [0, 0, "low"], facing: "up" }],
    });
    assert.match(kinds.said, /parts\[0\]\.at\[2\]: .*expected number/);
  });

  it("is refused inside another too, and in a call of run_tools", async () => {
    const read = (name: string, args: unknown) =>
      argumentsOf(
        (TOOLS.find((each) => each.name === name) as (typeof TOOLS)[number])
          .input,
      ).safeParse(args);
    const wrong = (name: string, args: unknown) =>
      read(name, args).error?.issues.map((issue) => issue.path.join("."));
    const laser = { power: 20, speed: 300, passes: 1 };
    assert.deepEqual(
      wrong("update_layer", { id: "a", laser: { ...laser, density: 100 } }),
      ["laser.density"],
    );
    assert.equal(read("update_layer", { id: "a", laser: null }).success, true);
    // One of several kinds: the kind that takes it, and what the kinds don't have.
    const sheet = { per: "sheet", amount: 12, width: 600, height: 300 };
    assert.equal(
      read("update_material", { id: "a", price: sheet }).success,
      true,
    );
    assert.deepEqual(
      wrong("update_material", { id: "a", price: { ...sheet, depth: 3 } }),
      ["price.depth"],
    );
    // What the schema refuses by itself stays the word of the schema.
    assert.deepEqual(
      wrong("update_material", { id: "a", price: { per: "sheet" } }),
      ["price"],
    );
    assert.deepEqual(
      wrong("place_parts", {
        parts: [
          { id: "a", at: [0, 0, 0], facing: "up" },
          { id: "b", at: [0, 0, 0], facing: "up", rotate: 90 },
        ],
      }),
      ["parts.1.rotate"],
    );
    assert.deepEqual(wrong("place_parts", { parts: "all" }), ["parts"]);
    // Of two kinds that take a value, the one that knows more of it.
    const some = z.object({ a: z.number() });
    const either = argumentsOf({
      at: z.union([some, some.extend({ b: z.number().optional() })]),
    });
    assert.equal(either.safeParse({ at: { a: 1, b: 2 } }).success, true);
    assert.equal(either.safeParse({ at: { a: 1, c: 2 } }).success, false);
    assert.match(
      read("place_parts", "all").error?.issues[0]?.message as string,
      /^Invalid input: expected object/,
    );
    const { space, call } = workspace();
    const before = space.history.document;
    await assert.rejects(
      async () =>
        call("run_tools", {
          label: "Two",
          calls: [
            { tool: "add_shape", args: { kind: "rect", x: 1, y: 1, w: 9 } },
          ],
        }),
      /Call 1 of 1, add_shape, has wrong arguments: there is no argument w; there are kind, /,
    );
    assert.equal(space.history.document, before);
  });
});

describe("the words of the tools", () => {
  it("name only tools and arguments that there are", async () => {
    const { tools } = await toolList();
    const known = new Set(tools.map((tool) => tool.name));
    const collect = (schema: unknown): void => {
      if (typeof schema !== "object" || schema === null) {
        return;
      }
      const { properties } = schema as { properties?: object };
      for (const key of Object.keys(properties ?? {})) {
        known.add(key);
      }
      Object.values(schema).forEach(collect);
    };
    for (const tool of tools) {
      collect(tool.inputSchema);
    }
    // The name of a parameter that insert_template gives as an example.
    known.add("width_2");
    const words = (text: string) =>
      text.match(/\b[a-z][a-z0-9]*(?:_[a-z0-9]+)+\b/g) ?? [];
    const unknown = [
      ...tools.flatMap((tool) =>
        words(JSON.stringify(tool))
          .filter((word) => !known.has(word))
          .map((word) => `${tool.name}: ${word}`),
      ),
      ...words(RULES).filter((word) => !known.has(word)),
    ];
    assert.deepEqual(unknown, []);
  });
});

describe("the values of the laser on a layer that gets another process", () => {
  it("become the material's for it, never those of the process before", () => {
    const { call, layer } = workspace();
    call("set_material", { material: "plywood-3" });
    const cut = call("add_layer", { name: "Outline", process: "cut" });
    assert.deepEqual(cut.laser, PLYWOOD.laser.cut);
    assert.equal(cut.kerf, PLYWOOD.kerf);
    const id = cut.id as string;
    const engraved = call("update_layer", { id, process: "engrave-vector" });
    assert.deepEqual(layer(id).laser, PLYWOOD.laser["engrave-vector"]);
    assert.deepEqual(engraved.laser, PLYWOOD.laser["engrave-vector"]);
    assert.equal(
      engraved.laserFrom,
      "the drawing's material, for engrave-vector",
    );
    // From areas to pictures the same work: the material's values follow, the user's own stay.
    call("update_layer", { id, process: "engrave-raster" });
    assert.deepEqual(layer(id).laser, PLYWOOD.laser["engrave-raster"]);
    const own = { power: 12, speed: 200, passes: 1 };
    call("update_layer", { id, laser: own });
    const kept = call("update_layer", { id, process: "engrave-vector" });
    assert.deepEqual(layer(id).laser, own);
    assert.equal("laser" in kept, false);
    // The same process again changes no value, and none runs what no laser does.
    call("update_layer", { id, process: "engrave-vector" });
    call("update_layer", { id, process: "none" });
    assert.deepEqual(layer(id).laser, own);
    // Values given with the process are those that the call gives.
    const given = call("update_layer", { id, process: "cut", laser: own });
    assert.deepEqual(layer(id).laser, own);
    assert.equal("laser" in given, false);
    assert.equal(layer(id).kerf, PLYWOOD.kerf);
    // A copy of another process.
    const copy = call("add_layer", { from: id, process: "score" });
    assert.deepEqual(layer(copy.id as string).laser, PLYWOOD.laser.score);
  });

  it("go where no material says any, and the answer says so", () => {
    const { call, commit, layer } = workspace();
    commit({
      type: "add-layer",
      layer: layerOf("c", { laser: { power: 100, speed: 8, passes: 2 } }),
      index: 2,
    });
    const done = call("update_layer", { id: "c", process: "engrave-vector" });
    assert.equal(layer("c").laser, undefined);
    assert.equal(done.laser, null);
    assert.match(
      done.laserFrom as string,
      /^none: the values before were for cut, and the drawing has no material with values for engrave-vector/,
    );
    // Without values before there is nothing to say.
    assert.equal(
      "laser" in call("update_layer", { id: "c", process: "cut" }),
      false,
    );
    assert.deepEqual(call("add_layer", { name: "New", process: "cut" }), {
      id: "layer-2",
    });
  });

  it("are those of the module that runs it", () => {
    const { call, layer } = workspace();
    call("set_material", { material: "plywood-3" });
    const { id } = call("add_layer", { name: "Outline", process: "cut" });
    call("update_layer", { id, module: "20@blue", process: "engrave-vector" });
    assert.deepEqual(
      layer(id as string).laser,
      PLYWOOD.modules?.["20@blue"]?.["engrave-vector"],
    );
    call("update_layer", { id, module: null, process: "score" });
    assert.deepEqual(layer(id as string).laser, PLYWOOD.laser.score);
  });

  it("come with the layers that a text of single lines and a picture bring", () => {
    const { call, layer } = workspace({
      attachment: () =>
        Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEUlEQVR42mN4+vQVVsQwtCQAl3WtASNxmg0AAAAASUVORK5CYII=",
          "base64",
        ),
    });
    call("set_material", { material: "plywood-3" });
    const text = call("add_text", {
      text: "Anna",
      x: 10,
      y: 10,
      fontFamily: "Hershey Sans",
    });
    assert.deepEqual(layer(text.layer as string).laser, PLYWOOD.laser.score);
    const picture = call("add_picture", { file: "a.png", x: 10, y: 40 });
    assert.deepEqual(
      layer(picture.layer as string).laser,
      PLYWOOD.laser["engrave-raster"],
    );
  });

  it("stay off an object of the layer that has another process of its own", () => {
    const { commit, space } = workspace();
    const values = { power: 100, speed: 8, passes: 2 };
    commit(
      { type: "add-layer", layer: layerOf("c", { laser: values }), index: 2 },
      { type: "add-object", object: rect("outline"), layer: "c", index: 0 },
      {
        type: "add-object",
        object: rect("words", {
          process: "engrave-vector",
          style: { fill: "#000000", stroke: null, strokeWidth: 0 },
        }),
        layer: "c",
        index: 1,
      },
    );
    const powers = Object.fromEntries(
      profilesOf(space.history.document).map((profile) => [
        profile.processingType,
        profile.values.power,
      ]),
    );
    assert.deepEqual(Object.keys(powers).sort(), [
      "FILL_VECTOR_ENGRAVING",
      "VECTOR_CUTTING",
    ]);
    assert.equal(powers.VECTOR_CUTTING, 100);
    assert.notEqual(powers.FILL_VECTOR_ENGRAVING, 100);
    // Nor does the time of the job reckon the engraving at the speed of the cut.
    const engraving = () =>
      jobTime(space.history.document).processes.find(
        (each) => each.process === "engrave-vector",
      )?.seconds;
    const seconds = engraving();
    commit({ type: "update-layer", id: "c", patch: { laser: undefined } });
    assert.ok(seconds);
    assert.equal(seconds, engraving());
  });
});

/** What the file for xTool Studio says of each kind of processing in it. */
function profilesOf(document: Document) {
  let count = 0;
  const { bytes } = documentXs(document, "Test", 0, () => {
    count += 1;
    return `id-${count}`;
  });
  const file = unzipSync(bytes)["profiles.json"] as Uint8Array;
  const { profiles } = JSON.parse(strFromU8(file)) as {
    profiles: Record<
      string,
      { processingType: string; values: { power?: number } }
    >;
  };
  return Object.values(profiles);
}

describe("vinyl", () => {
  const drawing = (more: Partial<Workspace>) => {
    const made = workspace(more);
    made.commit(
      {
        type: "add-layer",
        layer: layerOf("v", { ironOn: "vinyl", name: "Red" }),
        index: 2,
      },
      { type: "add-object", object: rect("heart"), layer: "v", index: 0 },
    );
    return made;
  };

  it("never goes to xTool Studio as a job of a laser", async () => {
    const opened: number[] = [];
    const { call } = drawing({
      openInXtool: async (plate) => {
        opened.push(plate);
        return { tab: "Box" };
      },
      openStep: async () => ({ tab: "Box" }),
      said: () => true,
    });
    call("set_artboard", { machine: "x1" });
    const refusal =
      /A laser would cut the vinyl heart, so nothing was opened: it is PVC, which gives off chlorine\./;
    await assert.rejects(async () => call("open_in_xtool"), refusal);
    await assert.rejects(
      async () => call("open_in_xtool", { ids: ["heart"] }),
      refusal,
    );
    await assert.rejects(
      async () => call("open_step_in_xtool", { step: 1 }),
      refusal,
    );
    assert.deepEqual(opened, []);
    // What nothing cuts, and the plate on the C1, open.
    await call("open_in_xtool", {
      ids: ["frame"],
      without_values: "Die Leistung stelle ich in xTool Studio ein",
    });
    call("set_artboard", { machine: "c1" });
    await call("open_in_xtool", { ids: ["heart"] });
    assert.deepEqual(opened, [0, 0]);
  });
});

describe("a plate of another machine", () => {
  /** The X1's bed with a second plate on the C1, which the window shows. */
  const second = (more: Partial<Workspace> = {}) => {
    const made = workspace({ shownPlate: () => 1, ...more });
    made.call("set_artboard", { machine: "x1" });
    made.call("add_plate");
    made.call("set_plate_machine", { plate: 2, machine: "c1" });
    return made;
  };

  it("shows whole and alone in a preview, in its own size", async () => {
    const regions: unknown[] = [];
    const { call, space } = second({
      picture: async (_document, _dpi, _lasered, options) => {
        regions.push(options?.region);
        return new Uint8Array([1]);
      },
    });
    const { document } = space.history;
    const seen = (await call("render_preview")) as { text: string };
    assert.deepEqual(regions, [
      {
        x: plateLeft(document, 1),
        y: plateTop(document, 1),
        width: 304.8,
        height: 304.8,
      },
    ]);
    assert.match(seen.text, /^Plate 2 of 304\.8 × 304\.8 mm at /);
  });

  it("takes an icon into its own middle", async () => {
    const places: { x: number; y: number }[] = [];
    const { call, space } = second({
      icons: async () => [{ name: "heart", tags: [], nodes: [] }],
      geometry: async (request) => {
        places.push((request as { place: { x: number; y: number } }).place);
        return null;
      },
    });
    await assert.rejects(async () => call("add_icon", { icon: "heart" }));
    const { document } = space.history;
    assert.equal(places[0]?.x, plateLeft(document, 1) + (304.8 - 30) / 2);
    assert.equal(places[0]?.y, plateTop(document, 1) + (304.8 - 30) / 2);
  });

  it("takes what a call gives no place, as the plate that the window shows", () => {
    const { call, space, object } = second();
    const { document } = space.history;
    const box = call("add_finger_box", {
      width: 40,
      depth: 40,
      height: 30,
      thickness: 3,
    });
    const [panel] = box.panels as string[];
    assert.equal(
      object(panel as string).transform[4],
      plateLeft(document, 1) + 10,
    );
    const gear = call("add_part", { type: "slot", x: 7 });
    const { transform } = object(gear.id as string);
    assert.deepEqual(transform.slice(4), [7, plateTop(document, 1) + 50]);
  });

  it("is named by its name wherever a call takes a plate", () => {
    const { call } = second();
    assert.deepEqual(call("name_plate", { plate: 2, name: "Vinyl" }), {
      names: ["", "Vinyl"],
    });
    const listed = call("list_plates", { plate: "vinyl" }) as {
      plates: { plate: number }[];
    };
    assert.deepEqual(
      listed.plates.map((each) => each.plate),
      [2],
    );
    assert.throws(
      () => call("list_parts", { plate: 3 }),
      /There is no plate 3: the drawing takes 2/,
    );
    assert.deepEqual(call("list_parts", { plate: "Vinyl" }).parts, []);
    assert.throws(
      () => call("remove_plate", { plate: "Oak" }),
      /There is no plate named Oak/,
    );
    assert.deepEqual(call("remove_plate", { plate: "Vinyl" }), { plates: 1 });
  });
});

describe("a name that two groups have", () => {
  it("is refused with their ids, never taken for none", () => {
    const { call, commit } = workspace();
    const size = { width: 40, depth: 40, height: 30, thickness: 3 };
    const { group: first } = call("add_finger_box", { ...size, name: "Box" });
    const { group: second } = call("add_finger_box", size);
    const twins = (id: unknown): Operation => ({
      type: "update-group",
      id: id as string,
      patch: { name: "Box" },
    });
    commit(twins(second));
    const refusal = new RegExp(
      `2 groups are named Box: ${first}, ${second}; name one by its id`,
    );
    assert.throws(
      () => call("update_box", { group: "Box", height: 20 }),
      refusal,
    );
    assert.throws(() => call("ungroup", { group: "Box" }), refusal);
    assert.throws(
      () => call("ungroup", { group: "Lid" }),
      /The document has no group Lid; get_document lists its groups/,
    );
    // A plain group of the name is no box, and doesn't stand in the way of one.
    call("ungroup", { group: second });
    const { id } = call("group_objects", {
      ids: ["frame", "star"],
      name: "Pair",
    });
    commit(twins(id));
    assert.equal(call("update_box", { group: "Box", height: 20 }).group, first);
    assert.throws(
      () => call("update_mechanism", { group: "Box" }),
      /The document has no hinge, latch or lock Box; add_mechanism makes one/,
    );
  });
});

describe("the paint of a text", () => {
  it("takes the gradient that the call gives", () => {
    const { call, object } = workspace();
    const stops = [
      { offset: 0, color: "#ff0000" },
      { offset: 1, color: "#0000ff" },
    ];
    const { id } = call("add_text", {
      text: "Anna",
      x: 10,
      y: 10,
      gradient: { kind: "linear", stops },
    });
    const { style } = object(id as string);
    assert.deepEqual(style.gradient, { kind: "linear", angle: 0, stops });
    assert.equal(style.fill, "#ff0000");
    const plain = call("add_text", { text: "Ben", x: 10, y: 40, fill: null });
    assert.deepEqual(object(plain.id as string).style, {
      fill: null,
      stroke: null,
      strokeWidth: 0,
    });
  });

  it("stays without a fill where a single-line font comes with a colour", () => {
    const { call, object } = workspace();
    const { id } = call("add_text", { text: "Anna", x: 10, y: 10 });
    call("update_object", {
      id,
      fontFamily: "Hershey Sans",
      stroke: "#e03131",
    });
    const { style } = object(id as string);
    assert.equal(style.fill, null);
    assert.equal(style.stroke, "#e03131");
  });
});

describe("an object that the user locked", () => {
  it("keeps its layer and what the laser does on it", () => {
    const { call, object } = workspace();
    call("update_object", { id: "frame", locked: true });
    assert.throws(
      () => call("move_objects", { ids: ["frame"], layer: "engrave" }),
      /Frame is locked, so nothing changed/,
    );
    assert.throws(
      () => call("reserve_area", { ids: ["frame"] }),
      /Frame is locked, so nothing changed/,
    );
    assert.equal(object("frame").helper, undefined);
  });
});
