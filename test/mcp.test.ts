import assert from "node:assert/strict";
import { get, request } from "node:http";
import { after, before, describe, it, mock } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { summary } from "../src/main/mcp/document-tools.ts";
import { lateMcp } from "../src/main/mcp/later.ts";
import { type RunningMcp, startMcp } from "../src/main/mcp/server.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { History } from "../src/shared/document/history.ts";
import {
  type Bounds,
  boxOfIds,
  boxReport,
} from "../src/shared/document/measure.ts";
import {
  createDocument,
  type Document,
  DocumentError,
  newId,
  type Rect,
} from "../src/shared/document/model.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

function workspace(document: Document = welcomeDocument()) {
  const changes: Document[] = [];
  const space: Workspace = {
    history: new History(document),
    client: "Test agent",
    changed: (changed) => changes.push(changed),
  };
  const call = (name: string, args: Record<string, unknown> = {}) => {
    const tool = TOOLS.find((each) => each.name === name);
    assert.ok(tool, name);
    return tool.run(space, args as never) as Record<string, unknown>;
  };
  return { space, changes, call };
}

describe("the tools", () => {
  it("read the document, the top layer first, with every object on request", async () => {
    const { call } = workspace();
    const short = call("get_document") as ReturnType<typeof summary>;
    assert.deepEqual(
      short.layers.map((layer) => layer.id),
      ["engrave", "layer-1"],
    );
    assert.deepEqual(short.layers[1]?.objects, [
      { id: "frame", kind: "rect", name: "Frame" },
    ]);
    assert.ok("objects" in call("get_document", { detail: true }));
    const checked = (await call("check_document")) as {
      findings: { kind: string; ids: string[] }[];
    };
    assert.deepEqual(checked.findings, []);
    const exported = call("export_svg") as { svg: string; skipped: string[] };
    assert.match(exported.svg, /^<\?xml/);
    assert.deepEqual(exported.skipped, []);
  });

  it("add a rectangle, an ellipse and a path to the top open layer, as steps of the agent", () => {
    const { space, changes, call } = workspace();
    assert.deepEqual(
      call("add_shape", {
        kind: "rect",
        x: 10,
        y: 20,
        width: 30,
        height: 40,
        fill: "#ff0000",
      }),
      {
        id: "rect-1",
        layer: "engrave",
        box: { x: 10, y: 20, width: 30, height: 40 },
      },
    );
    const rect = space.history.document.objects["rect-1"] as Rect;
    assert.deepEqual(rect.transform, [1, 0, 0, 1, 10, 20]);
    assert.deepEqual(rect.style, {
      fill: "#ff0000",
      stroke: "#000000",
      strokeWidth: 0.1,
    });
    call("add_shape", {
      kind: "ellipse",
      x: 5,
      y: 5,
      radiusX: 2,
      radiusY: 3,
      stroke: null,
      layer: "layer-1",
      name: "Dot",
    });
    assert.equal(space.history.document.objects["ellipse-1"]?.name, "Dot");
    assert.deepEqual(space.history.document.layers[0]?.objects, [
      "frame",
      "ellipse-1",
    ]);
    call("add_shape", {
      kind: "path",
      x: 0,
      y: 0,
      d: "M 0 0 L 5 5",
      strokeWidth: 0.3,
    });
    assert.equal(changes.length, 3);
    assert.deepEqual(space.history.steps.at(-1)?.author, {
      kind: "agent",
      client: "Test agent",
    });
  });

  it("say what a shape lacks, and refuse to add to a locked document", () => {
    const { call } = workspace();
    assert.throws(
      () => call("add_shape", { kind: "rect", x: 0, y: 0, width: 3 }),
      /A rect needs width and height/,
    );
    assert.throws(
      () => call("add_shape", { kind: "ellipse", x: 0, y: 0, radiusX: 3 }),
      /needs radiusX and radiusY/,
    );
    assert.throws(
      () => call("add_shape", { kind: "path", x: 0, y: 0 }),
      /needs its path data d/,
    );
    const locked = workspace(createDocument());
    locked.call("update_layer", { id: "layer-1", locked: true });
    assert.throws(
      () =>
        locked.call("add_shape", {
          kind: "rect",
          x: 0,
          y: 0,
          width: 1,
          height: 1,
        }),
      /Every layer is locked/,
    );
    assert.throws(
      () =>
        locked.call("add_shape", {
          kind: "rect",
          x: 0,
          y: 0,
          width: 1,
          height: 1,
          layer: "nope",
        }),
      /no layer nope/,
    );
  });

  it("change an object's position, size, style and process, keeping what a call leaves out", () => {
    const { space, call } = workspace();
    assert.deepEqual(
      call("update_object", {
        id: "frame",
        x: 5,
        width: 100,
        stroke: "#00ff00",
        process: "score",
      }),
      {
        id: "frame",
        changed: ["width", "process", "transform", "style"],
        box: { x: 5, y: 20, width: 100, height: 160 },
      },
    );
    const frame = space.history.document.objects.frame as Rect;
    assert.deepEqual(frame.transform, [1, 0, 0, 1, 5, 20]);
    assert.deepEqual(frame.style, {
      fill: null,
      stroke: "#00ff00",
      strokeWidth: 0.1,
    });
    call("update_object", {
      id: "frame",
      y: 7,
      fill: "#123456",
      strokeWidth: 1,
    });
    assert.deepEqual(
      (space.history.document.objects.frame as Rect).transform,
      [1, 0, 0, 1, 5, 7],
    );
    call("update_object", { id: "frame", name: "Edge" });
    assert.equal(space.history.document.objects.frame?.name, "Edge");
    assert.throws(
      () => call("update_object", { id: "nope", x: 1 }),
      /no object, group or layer with the id or the name nope/,
    );
  });

  it("remove objects, add and change layers, set the artboard, and undo and redo", () => {
    const { space, changes, call } = workspace();
    call("remove_objects", { ids: ["star", "circle"] });
    assert.deepEqual(space.history.document.layers[1]?.objects, ["title"]);
    assert.deepEqual(call("add_layer", { name: "Score", process: "score" }), {
      id: "layer-2",
    });
    call("update_layer", { id: "layer-2", visible: false });
    assert.equal(space.history.document.layers[2]?.visible, false);
    call("set_artboard", { width: 400, height: 300 });
    assert.deepEqual(call("undo"), {
      undone: "Set the artboard",
      by: "Test agent",
    });
    assert.deepEqual(space.history.document.artboard, {
      width: 300,
      height: 200,
    });
    assert.deepEqual(call("redo"), {
      redone: "Set the artboard",
      by: "Test agent",
    });
    assert.equal(changes.length, 6);
    const fresh = workspace(createDocument());
    assert.deepEqual(fresh.call("undo"), { undone: null });
    assert.deepEqual(fresh.call("redo"), { redone: null });
  });

  it("lay the artboard round a cup on the O1's rotary attachment", () => {
    const { space, call } = workspace();
    assert.deepEqual(
      call("set_cup", { top: 86.89, bottom: 67.1, length: 135.656 }),
      {
        artboard: {
          width: 272.97,
          height: 135.66,
          machine: "o1-rotary",
          cup: { top: 86.89, bottom: 67.1, handle: 0 },
        },
        narrower: 23,
      },
    );
    assert.equal(call("list_machines").artboard, "o1-rotary");
    call("set_cup", { top: 80, length: 90, handle: 90 });
    assert.deepEqual(space.history.document.artboard.cup, {
      top: 80,
      bottom: 80,
      handle: 90,
    });
    assert.equal(space.history.document.artboard.width, 188.5);
    assert.throws(
      () => call("set_cup", { top: 400, length: 90 }),
      /The cup is wrong: its top diameter is 10 to 300 mm[.]/,
    );
  });

  it("set the artboard to the working area of a machine, and list the machines", async () => {
    const { space, call } = workspace();
    assert.deepEqual(call("list_machines").artboard, null);
    assert.deepEqual(call("set_artboard", { machine: "x1" }), {
      artboard: { width: 615, height: 320, machine: "x1" },
    });
    assert.deepEqual(
      call("set_artboard", { width: 320, height: 615, machine: "x1" }),
      {
        artboard: { width: 320, height: 615, machine: "x1" },
      },
    );
    assert.equal(call("list_machines").artboard, "x1");
    assert.throws(
      () => call("set_artboard", { machine: "own-1" }),
      /There is no machine own-1; list_machines names those there are: x1, c1, o1, o1-small, o1-rotary, x1-rotary, x1-crystal[.]/,
    );
    assert.throws(
      () => call("set_artboard", { width: 100 }),
      /Give the width and the height/,
    );
    assert.throws(
      () => call("set_artboard", { machine: "c1", width: 100 }),
      /Give the width and the height/,
    );
    const own = {
      id: "own-1",
      name: "Shop laser",
      width: 400,
      height: 300,
      finest: 0.2,
      linesPerMm: 12,
      processes: ["cut"] as const,
    };
    Object.assign(space, { machines: () => [own] });
    call("set_artboard", { machine: "own-1" });
    const listed = call("list_machines") as {
      machines: { id: string }[];
      artboard: string | null;
    };
    assert.deepEqual(
      listed.machines.map((each) => each.id),
      [
        "x1",
        "c1",
        "o1",
        "o1-small",
        "o1-rotary",
        "x1-rotary",
        "x1-crystal",
        "own-1",
      ],
    );
    assert.equal(listed.artboard, "own-1");
    // The welcome engraves, which the user's own machine here doesn't offer.
    assert.deepEqual(
      (
        (await call("check_document")) as {
          findings: { kind: string; machine: string; process: string }[];
        }
      ).findings.map(({ kind, machine, process }) => [kind, machine, process]),
      [["not-offered", "Shop laser", "engrave-vector"]],
    );
    assert.deepEqual(space.history.document.artboard, {
      width: 400,
      height: 300,
      machine: "own-1",
    });
  });

  it("move a layer in the order from the top, and objects between layers", () => {
    const { space, call } = workspace();
    const ids = () => space.history.document.layers.map((layer) => layer.id);
    assert.deepEqual(ids(), ["layer-1", "engrave"]);
    assert.deepEqual(call("move_layer", { id: "layer-1", position: 0 }), {
      id: "layer-1",
      position: 0,
    });
    assert.deepEqual(ids(), ["engrave", "layer-1"]);
    assert.deepEqual(call("move_layer", { id: "layer-1", position: 7 }), {
      id: "layer-1",
      position: 1,
    });
    assert.deepEqual(ids(), ["layer-1", "engrave"]);
    // Where it lies already no step, as an undo of it would change nothing.
    const { revision } = space.history;
    call("move_layer", { id: "layer-1", position: 1 });
    assert.equal(space.history.revision, revision);
    assert.throws(
      () => call("move_layer", { id: "nowhere", position: 0 }),
      DocumentError,
    );
    const before = space.history.document;
    const engraved = before.layers[1]?.objects ?? [];
    const [first, second] = engraved as [string, string];
    assert.deepEqual(
      call("move_objects", { ids: [second, first], layer: "layer-1" }),
      { moved: [second, first], layer: "layer-1" },
    );
    const after = space.history.document;
    assert.deepEqual(after.layers[0]?.objects.slice(-2), [second, first]);
    assert.ok(!after.layers[1]?.objects.includes(first));
    // Onto its own layer it goes to the top of it; undo brings back all at once.
    call("move_objects", { ids: [first, second], layer: "layer-1" });
    assert.deepEqual(space.history.document.layers[0]?.objects.slice(-2), [
      first,
      second,
    ]);
    call("undo");
    call("undo");
    assert.deepEqual(space.history.document, before);
    assert.throws(
      () => call("move_objects", { ids: [first], layer: "nowhere" }),
      DocumentError,
    );
    // A layer by its name too, as the panel of the layers shows it.
    const name = space.history.document.layers[0]?.name as string;
    assert.deepEqual(
      call("move_objects", { ids: [first], layer: name.toLowerCase() }),
      { moved: [first], layer: "layer-1" },
    );
  });

  it("fill shapes with gradients, which a fill colour or null takes away", () => {
    const { space, call } = workspace();
    const stops = [
      { offset: 0, color: "#ffff00" },
      { offset: 1, color: "#800080" },
    ];
    const { id } = call("add_shape", {
      kind: "rect",
      x: 0,
      y: 0,
      width: 10,
      height: 10,
      gradient: { kind: "linear", angle: 45, stops },
    }) as { id: string };
    const style = () => space.history.document.objects[id]?.style;
    assert.deepEqual(style()?.gradient, { kind: "linear", angle: 45, stops });
    assert.equal(style()?.fill, "#ffff00");
    call("update_object", { id, gradient: { kind: "radial", stops } });
    assert.deepEqual(style()?.gradient, { kind: "radial", angle: 0, stops });
    // The stroke alone keeps the gradient; a fill colour takes it away.
    call("update_object", { id, stroke: "#000000" });
    assert.equal(style()?.gradient?.kind, "radial");
    call("update_object", { id, fill: "#00ff00" });
    assert.equal(style()?.gradient, null);
    assert.equal(style()?.fill, "#00ff00");
    call("update_object", { id, gradient: { kind: "linear", stops } });
    // Without its gradient, the shape keeps the colour of its first stop.
    call("update_object", { id, gradient: null });
    assert.equal(style()?.gradient, null);
    assert.equal(style()?.fill, "#ffff00");
    const plain = call("add_shape", {
      kind: "ellipse",
      x: 5,
      y: 5,
      radiusX: 2,
      radiusY: 2,
    }) as { id: string };
    assert.equal(
      space.history.document.objects[plain.id]?.style.gradient,
      undefined,
    );
  });

  it("name objects by their ids or their names, which are aliases, and group them", () => {
    const { space, call } = workspace();
    const document = () => space.history.document;
    // By name: the circle moves; a name that another has is refused.
    call("update_object", { id: "Circle", x: 100 });
    assert.equal(document().objects.circle?.transform[4], 100);
    assert.throws(
      () => call("update_object", { id: "circle", name: "Star" }),
      /belongs to another object or group/,
    );
    call("update_object", { id: "circle", name: "Disc" });
    assert.deepEqual(
      call("group_objects", { ids: ["Star", "Disc"], name: "Shapes" }),
      {
        id: "group-1",
        members: ["star", "circle"],
        box: boxReport(boxOfIds(document(), ["star", "circle"]) as Bounds),
      },
    );
    assert.throws(
      () => call("group_objects", { ids: ["Frame", "Star"], name: "Disc" }),
      /belongs to another/,
    );
    const summary = call("get_document") as {
      layers: { objects: { id: string; group?: string }[] }[];
      groups: { id: string; name: string }[];
    };
    assert.deepEqual(summary.groups, [{ id: "group-1", name: "Shapes" }]);
    assert.equal(
      summary.layers[0]?.objects.find((object) => object.id === "star")?.group,
      "Shapes",
    );
    // Regrouped, the old group goes; ungrouped by its name, the new one too.
    call("group_objects", { ids: ["frame", "star", "circle"], name: "All" });
    assert.deepEqual(Object.keys(document().groups ?? {}), ["group-2"]);
    assert.deepEqual(call("ungroup", { group: "All" }), {
      ungrouped: ["frame", "star", "circle"],
    });
    assert.deepEqual(document().groups, {});
    // A sign of a cut frame and an engraved star and title: each keeps its layer,
    // and the star comes up to the title, past the circle between them.
    const sign = workspace();
    sign.call("group_objects", {
      ids: ["frame", "star", "title"],
      name: "Sign",
    });
    assert.deepEqual(
      sign.space.history.document.layers.map((layer) => layer.objects),
      [["frame"], ["circle", "star", "title"]],
    );
    assert.throws(() => call("ungroup", { group: "None" }), /no group None/);
    assert.throws(
      () => workspace().call("ungroup", { group: "None" }),
      /no group None/,
    );
    // Several objects of one name: the call names one by its id.
    call("update_object", { id: "frame", name: "Twin" });
    space.history.commit({
      label: "Twin",
      author: { kind: "user" },
      operations: [
        { type: "update-object", id: "star", patch: { name: "Twin" } },
      ],
    });
    assert.throws(
      () => call("remove_objects", { ids: ["Twin"] }),
      /2 objects have the name Twin: frame, star/,
    );
    assert.deepEqual(call("remove_objects", { ids: ["frame", "Disc"] }), {
      removed: ["frame", "circle"],
    });
    assert.deepEqual(
      call("move_objects", { ids: ["Twin"], layer: "engrave" }),
      {
        moved: ["star"],
        layer: "engrave",
      },
    );
  });

  it("make ids that neither an object nor a layer has", () => {
    let document = createDocument();
    assert.equal(newId(document, "layer"), "layer-2");
    document = { ...document, objects: { "rect-1": {} as never } };
    assert.equal(newId(document, "rect"), "rect-2");
  });
});

describe("the MCP server", () => {
  let running: RunningMcp;
  const history = new History(welcomeDocument());
  const changes: Document[] = [];

  before(async () => {
    running = await startMcp({
      history,
      clients: new Map([["secret", "Claude Code"]]),
      changed: (document) => changes.push(document),
    });
  });
  after(() => running.close());

  async function connect(token: string) {
    const client = new Client({ name: "test", version: "1.0.0" });
    await client.connect(
      new StreamableHTTPClientTransport(new URL(running.url), {
        requestInit: { headers: { authorization: `Bearer ${token}` } },
      }),
    );
    return client;
  }

  it("lists the tools on this machine, and lets a client with its token change the document", async () => {
    assert.match(running.url, /^http:\/\/127\.0\.0\.1:\d+\/mcp$/);
    const client = await connect("secret");
    const { tools } = await client.listTools();
    assert.deepEqual(
      tools.map((tool) => tool.name),
      TOOLS.map((tool) => tool.name),
    );
    assert.equal(tools[0]?.annotations?.readOnlyHint, true);
    const added = await client.callTool({
      name: "add_shape",
      arguments: { kind: "rect", x: 1, y: 2, width: 3, height: 4 },
    });
    assert.deepEqual(
      JSON.parse((added.content as { text: string }[])[0]?.text ?? ""),
      {
        id: "rect-1",
        layer: "engrave",
        box: { x: 1, y: 2, width: 3, height: 4 },
      },
    );
    assert.deepEqual(history.steps.at(-1)?.author, {
      kind: "agent",
      client: "Claude Code",
    });
    assert.equal(changes.length, 1);
    // A formula of one field alone, as an agent sends it over the server, which checks
    // the arguments against the schema of the tool.
    const formula = await client.callTool({
      name: "update_object",
      arguments: { id: "rect-1", formulas: { width: "3 * 2" } },
    });
    assert.equal(formula.isError, undefined);
    assert.equal(
      (history.document.objects["rect-1"] as { width: number }).width,
      6,
    );
    const refused = await client.callTool({
      name: "update_object",
      arguments: { id: "nope", x: 1 },
    });
    assert.equal(refused.isError, true);
    assert.match(
      (refused.content as { text: string }[])[0]?.text ?? "",
      /no object, group or layer with the id or the name nope/,
    );
    await client.close();
  });

  it("refuses a client without its token, another path and a body that is no JSON", async () => {
    await assert.rejects(connect("wrong"), /401|token/);
    const base = running.url.replace(/\/mcp$/, "");
    assert.equal((await fetch(`${base}/other`)).status, 404);
    const unauthorized = await fetch(running.url, { method: "POST" });
    assert.equal(unauthorized.status, 401);
    const broken = await fetch(running.url, {
      method: "POST",
      headers: {
        authorization: "Bearer secret",
        "content-type": "application/json",
      },
      body: "{",
    });
    assert.equal(broken.status, 400);
    const empty = await fetch(running.url, {
      method: "POST",
      headers: {
        authorization: "Bearer secret",
        accept: "application/json, text/event-stream",
      },
    });
    // Without a body, and so without its type, the transport takes nothing.
    assert.equal(empty.status, 415);
    // A GET opens the stream of events of the transport, which this test closes again.
    const stop = new AbortController();
    const get = await fetch(running.url, {
      headers: { authorization: "Bearer secret", accept: "text/event-stream" },
      signal: stop.signal,
    });
    assert.equal(get.status, 200);
    assert.equal(get.headers.get("content-type"), "text/event-stream");
    stop.abort();
  });

  it("refuses a request that names another host, as a web page sends it whose name points here", async () => {
    const { port } = new URL(running.url);
    const status = (host: string) =>
      new Promise<number | undefined>((resolve, reject) => {
        const asked = request(
          {
            host: "127.0.0.1",
            port,
            path: "/mcp",
            method: "POST",
            headers: {
              host,
              authorization: "Bearer secret",
              "content-type": "application/json",
              accept: "application/json, text/event-stream",
            },
          },
          (response) => {
            response.resume();
            resolve(response.statusCode);
          },
        );
        asked.on("error", reject);
        asked.end('{"jsonrpc":"2.0","id":1,"method":"tools/list"}');
      });
    assert.equal(await status(`127.0.0.1:${port}`), 200);
    assert.equal(await status(`localhost:${port}`), 200);
    assert.equal(await status(`page.example:${port}`), 403);
    assert.equal(await status("127.0.0.1:1"), 403);
  });

  it("answers a path that is no URL, and ends the connection of a request that fails", async () => {
    const { port } = new URL(running.url);
    const status = await new Promise<number | undefined>((resolve, reject) => {
      get({ host: "127.0.0.1", port, path: "//" }, (response) => {
        response.resume();
        resolve(response.statusCode);
      }).on("error", reject);
    });
    assert.equal(status, 404);
    const warned = mock.method(console, "warn", () => {});
    const failing = await startMcp({
      history,
      clients: new Map(),
      allowed: {
        get: () => {
          throw new Error("the file of the clients is broken");
        },
      },
      changed: () => {},
    });
    try {
      await assert.rejects(
        fetch(failing.url, { headers: { authorization: "Bearer any" } }),
      );
      assert.equal(warned.mock.callCount(), 1);
    } finally {
      warned.mock.restore();
      await failing.close();
    }
  });

  it("answers an error of the app itself as one, so that the agent goes on", async () => {
    const failing = await startMcp({
      history: {
        get document(): Document {
          throw new Error("broken");
        },
      } as unknown as History,
      clients: new Map([["t", "x"]]),
      changed: () => {},
      port: 0,
    });
    const client = new Client({ name: "test", version: "1.0.0" });
    await client.connect(
      new StreamableHTTPClientTransport(new URL(failing.url), {
        requestInit: { headers: { authorization: "Bearer t" } },
      }),
    );
    assert.deepEqual(
      await client.callTool({ name: "get_document", arguments: {} }),
      { isError: true, content: [{ type: "text", text: "broken" }] },
    );
    await client.close();
    await failing.close();
  });
});

describe("the port of the MCP server", () => {
  it("takes a free one when another Promptline has its port, and fails on a port that can't be", async () => {
    const workspace = () => ({
      history: new History(createDocument()),
      clients: new Map([["t".repeat(16), "Test"]]),
      changed: () => {},
    });
    const first = await startMcp({ ...workspace(), port: 0 });
    const port = Number(new URL(first.url).port);
    const second = await startMcp({ ...workspace(), port });
    try {
      assert.notEqual(new URL(second.url).port, String(port));
      assert.ok(Number(new URL(second.url).port) > 0);
    } finally {
      await second.close();
      await first.close();
    }
    await assert.rejects(
      startMcp({ ...workspace(), port: 70_000 }),
      RangeError,
    );
  });
});

describe("the MCP server of the app", () => {
  it("loads its module only once asked, then serves as startMcp does", async () => {
    const running = await lateMcp({
      history: new History(createDocument()),
      clients: new Map([["t".repeat(16), "Test"]]),
      changed: () => {},
      port: 0,
    });
    try {
      assert.match(running.url, /^http:\/\/127\.0\.0\.1:\d+\/mcp$/);
      const answer = await fetch(running.url, { method: "POST" });
      assert.equal(answer.status, 401);
    } finally {
      await running.close();
    }
  });
});
