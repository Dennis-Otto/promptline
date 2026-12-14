// A stand-in for SolidCraft in the end-to-end test: an MCP server over stdio with the
// tools of SolidCraft's own server that Promptline calls (call_command, batch,
// screenshot and agent_cursor), started in place of SolidCraft's command line where
// PROMPTLINE_SOLIDCRAFT_STAND_IN names it. It keeps its tabs, and in each the
// components that the steps of a part make with their bodies, measured from the size of
// the outline and the plane of its sketch, their pictures by name, and the joints, so
// that a build, a build again and the check of it find what they made. It writes each
// design file that file.save asks for as a design file of SolidCraft that keeps no
// pictures, answers a screenshot with a small picture of a window, and notes each call
// as a line of JSON in the file that PROMPTLINE_FAKE_SOLIDCRAFT_LOG names, so that the
// test counts the parts that a build sent. A batch is all or nothing, as SolidCraft's.

import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { crc32, deflateSync } from "node:zlib";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { strToU8, zipSync } from "fflate";

const log = process.env.PROMPTLINE_FAKE_SOLIDCRAFT_LOG;

/** Notes a call in the log, where the test gave one. */
function note(entry) {
  if (log) {
    appendFileSync(log, `${JSON.stringify(entry)}\n`);
  }
}

/** The tabs, each with its design: its components by name, and its joints by name. */
const tabs = [];
let opened = 0;
/** Whether the bodies show, as a picture of the window without the model hides them. */
let bodiesShown = true;

function front() {
  const tab = tabs.find((each) => each.active);
  if (!tab) {
    throw new Error("No design is open.");
  }
  return tab;
}

function cross([a, b, c], [d, e, f]) {
  return [b * f - c * e, c * d - a * f, a * e - b * d];
}

/** The size of an outline, as its viewBox gives it. */
function outlineSize(file) {
  const box = /viewBox="([^"]+)"/.exec(readFileSync(file, "utf8"));
  const [, , width, height] = (box?.[1] ?? "0 0 0 0").split(/\s+/).map(Number);
  return { width, height };
}

/**
 * The body that an outline pressed from its sketch makes: its box in the world and its
 * volume, as for a rectangle, whose outline fills its viewBox.
 */
function bodyOf(sketch, distance, direction) {
  const { origin, x_dir: right, y_dir: up } = sketch.plane;
  const normal = cross(right, up);
  const depth = direction === "negative" ? -distance : distance;
  const corners = [];
  for (const u of [0, sketch.size.width]) {
    for (const v of [0, sketch.size.height]) {
      for (const d of [0, depth]) {
        corners.push(
          [0, 1, 2].map(
            (axis) =>
              origin[axis] + right[axis] * u - up[axis] * v + normal[axis] * d,
          ),
        );
      }
    }
  }
  return {
    bbox: {
      min: [0, 1, 2].map((axis) =>
        Math.min(...corners.map((corner) => corner[axis])),
      ),
      max: [0, 1, 2].map((axis) =>
        Math.max(...corners.map((corner) => corner[axis])),
      ),
    },
    volume_mm3: sketch.size.width * sketch.size.height * distance,
  };
}

/** Deletes a component with its pictures and the joints on it; whether it was there. */
function deleteComponent(tab, name, deletedJoints) {
  if (!tab.components.has(name)) {
    return false;
  }
  tab.components.delete(name);
  for (const [joint, parts] of tab.joints) {
    if (parts.includes(`${name}:1`)) {
      tab.joints.delete(joint);
      deletedJoints.push(joint);
    }
  }
  return true;
}

/** A command of SolidCraft by its id, on the tab in front; what it answers. */
function command(id, params = {}) {
  switch (id) {
    case "document.list":
      return {
        documents: tabs.map((tab) => ({
          document_id: tab.id,
          name: tab.name,
          path: tab.path,
          dirty: tab.dirty,
          active: tab.active,
        })),
      };
    case "file.new": {
      for (const tab of tabs) {
        tab.active = false;
      }
      opened += 1;
      tabs.push({
        id: `fake-${opened}`,
        name: params.name ?? "Design",
        path: null,
        dirty: false,
        active: true,
        components: new Map(),
        joints: new Map(),
        component: null,
        sketch: null,
      });
      return { document_id: `fake-${opened}` };
    }
    case "document.activate": {
      if (!tabs.some((tab) => tab.id === params.document_id)) {
        throw new Error(`No tab ${params.document_id}.`);
      }
      for (const tab of tabs) {
        tab.active = tab.id === params.document_id;
      }
      return null;
    }
    case "document.close": {
      const at = tabs.findIndex((tab) => tab.id === params.document_id);
      if (at < 0) {
        throw new Error(`No tab ${params.document_id}.`);
      }
      const [closed] = tabs.splice(at, 1);
      if (closed.active && tabs.length > 0) {
        tabs[tabs.length - 1].active = true;
      }
      return null;
    }
    case "file.save": {
      const tab = front();
      writeFileSync(
        params.path,
        zipSync({
          "document.json": strToU8(
            JSON.stringify({
              name: tab.name,
              components: [...tab.components.keys()],
              canvases: [],
            }),
          ),
        }),
      );
      tab.path = params.path;
      tab.dirty = false;
      return { path: params.path };
    }
    case "inspect.measure":
      return {
        bodies: [...front().components].flatMap(([name, component]) =>
          component.body ? [{ name, ...component.body }] : [],
        ),
      };
    case "inspect.interference":
      return { interferences: [] };
    case "selection.delete": {
      const tab = front();
      const deleted = [];
      const deletedJoints = [];
      const skipped = [];
      for (const joint of params.joints ?? []) {
        if (tab.joints.delete(joint)) {
          deletedJoints.push(joint);
        } else {
          skipped.push(joint);
        }
      }
      for (const canvas of params.canvases ?? []) {
        const holder = [...tab.components.values()].find((component) =>
          component.canvases.has(canvas),
        );
        if (holder) {
          holder.canvases.delete(canvas);
          deleted.push(canvas);
        } else {
          skipped.push(canvas);
        }
      }
      for (const name of params.components ?? []) {
        if (deleteComponent(tab, name, deletedJoints)) {
          deleted.push(name);
        } else {
          skipped.push(name);
        }
      }
      tab.dirty = true;
      return {
        deleted,
        deleted_joints: deletedJoints,
        would_fail: [],
        skipped,
      };
    }
    case "component.create": {
      const tab = front();
      if (tab.components.has(params.name)) {
        throw new Error(`A component is named ${params.name} already.`);
      }
      tab.components.set(params.name, { body: null, canvases: new Set() });
      tab.component = params.activate ? params.name : tab.component;
      tab.dirty = true;
      return { component: params.name };
    }
    case "component.activate": {
      const tab = front();
      tab.component = params.component === "root" ? null : params.component;
      return null;
    }
    case "sketch.create": {
      front().sketch = { plane: params.plane, size: { width: 0, height: 0 } };
      return null;
    }
    case "sketch.insert_svg": {
      front().sketch.size = outlineSize(params.path);
      return null;
    }
    case "solid.extrude": {
      const tab = front();
      const component = tab.components.get(tab.component);
      if (!component || !tab.sketch) {
        throw new Error("Nothing to extrude.");
      }
      component.body = bodyOf(tab.sketch, params.distance, params.direction);
      tab.dirty = true;
      return { body: params.body_name };
    }
    case "canvas.decal": {
      const tab = front();
      const taken = [...tab.components.values()].some((component) =>
        component.canvases.has(params.name),
      );
      if (taken) {
        throw new Error(`A picture is named ${params.name} already.`);
      }
      tab.components.get(tab.component)?.canvases.add(params.name);
      tab.dirty = true;
      return { canvas: params.name };
    }
    case "joint.as_built": {
      const tab = front();
      const parts = [params.a, params.b];
      for (const occurrence of parts) {
        if (!tab.components.has(String(occurrence).replace(/:\d+$/, ""))) {
          throw new Error(`No occurrence ${occurrence}.`);
        }
      }
      tab.joints.set(params.name, parts);
      tab.dirty = true;
      return { joint: params.name };
    }
    case "joint.sweep":
      return { stopped_at: null, stopped_by: null };
    case "view.apply":
      front().dirty = true;
      return {
        camera: params.camera ?? {
          target: [0, 0, 0],
          yaw: 0.6,
          pitch: 0.4,
          distance: 300,
          fov: 0.8,
        },
      };
    case "browser.visibility":
      if (params.folder === "bodies") {
        bodiesShown = params.visible !== false;
      }
      front().dirty = true;
      return null;
    default:
      // What else a build or a view asks, such as grounding a part, colouring it or
      // hiding a picture, changes nothing that the test reads.
      return null;
  }
}

/** A picture of PNG of a window, grey, with the model as a block of wood where it shows. */
function windowPicture() {
  const [width, height] = [64, 48];
  const model = bodiesShown && front().components.size > 0;
  const rows = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const inside = model && x >= 16 && x < 48 && y >= 12 && y < 36;
      rows.set(
        inside ? [216, 185, 139] : [200, 200, 200],
        y * (width * 3 + 1) + 1 + x * 3,
      );
    }
  }
  const chunk = (type, data) => {
    const size = Buffer.alloc(4);
    size.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE(crc32(body));
    return Buffer.concat([size, body, sum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** Runs the commands of a batch in turn, all of them or, where one fails, none. */
function batch(commands) {
  const tab = front();
  const before = {
    components: new Map(
      [...tab.components].map(([name, component]) => [
        name,
        { body: component.body, canvases: new Set(component.canvases) },
      ]),
    ),
    joints: new Map(tab.joints),
    component: tab.component,
    sketch: tab.sketch,
    dirty: tab.dirty,
  };
  for (const [at, step] of commands.entries()) {
    try {
      command(step.command, step.params);
    } catch (error) {
      Object.assign(tab, before);
      throw new Error(
        `Step ${at + 1} (${step.command}) failed: ${error.message}`,
      );
    }
  }
  return { steps: commands.length };
}

/** A reply of a tool: its data as SolidCraft's structured result, and as text. */
function reply(result) {
  return {
    content: [{ type: "text", text: JSON.stringify(result) }],
    structuredContent: { result },
  };
}

const server = new Server(
  { name: "fake-solidcraft", version: "1.0.0" },
  { capabilities: { tools: {} } },
);
server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: ["call_command", "batch", "screenshot", "agent_cursor"].map(
    (name) => ({ name, inputSchema: { type: "object" } }),
  ),
}));
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args = {} } = request.params;
  note(
    name === "batch"
      ? {
          tool: name,
          commands: (args.commands ?? []).map((step) => step.command),
          first: args.commands?.[0]?.params ?? null,
        }
      : name === "call_command"
        ? { tool: name, id: args.id, params: args.params ?? {} }
        : { tool: name },
  );
  try {
    switch (name) {
      case "call_command":
        return reply(command(args.id, args.params ?? {}));
      case "batch":
        return reply(batch(args.commands ?? []));
      case "screenshot":
        return {
          content: [
            {
              type: "image",
              data: windowPicture().toString("base64"),
              mimeType: "image/png",
            },
          ],
        };
      case "agent_cursor":
        return reply({ show: false });
      default:
        throw new Error(`No tool ${name}.`);
    }
  } catch (error) {
    return {
      content: [{ type: "text", text: error.message }],
      isError: true,
    };
  }
});
// Gone with Promptline: its end of the pipe closes.
process.stdin.on("end", () => process.exit(0));
await server.connect(new StdioServerTransport());
