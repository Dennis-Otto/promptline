import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type {
  JSONRPCMessage,
  ListToolsResult,
} from "@modelcontextprotocol/sdk/types.js";
import { Ajv2020 } from "ajv/dist/2020.js";
import { CLAUDE_ENVIRONMENT } from "../src/main/agents/claude.ts";
import { CORE_TOOLS } from "../src/main/mcp/core.ts";
import {
  chatToolList,
  FIRST_RULES,
  RULES,
  schema2020,
  startMcp,
  toolList,
} from "../src/main/mcp/server.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import { History } from "../src/shared/document/history.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

/** The list of the tools as the SDK itself makes it for each request, without the cache. */
async function sdkList(): Promise<ListToolsResult> {
  const server = new McpServer({ name: "promptline", version: "0.1.0" });
  for (const tool of TOOLS) {
    server.registerTool(
      tool.name,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: tool.input,
        annotations: { readOnlyHint: tool.readOnly, destructiveHint: false },
      },
      async () => ({ content: [] }),
    );
  }
  const [ours, theirs] = InMemoryTransport.createLinkedPair();
  const { promise, resolve } = Promise.withResolvers<JSONRPCMessage>();
  ours.onmessage = resolve;
  await server.connect(theirs);
  await ours.start();
  await ours.send({ jsonrpc: "2.0", id: 7, method: "tools/list" });
  const answer = (await promise) as unknown as { result: ListToolsResult };
  await server.close();
  return answer.result;
}

/**
 * The tools whose descriptions are longer than a client of the user's own reads, such as
 * Claude Code in a terminal; no other may become so long, and one shortened leaves the list.
 */
const LONG: ReadonlySet<string> = new Set([
  "add_3d_model",
  "build_in_solidcraft",
  "check_document",
  "generate_pictures",
  "get_document",
  "make_assembly_guide",
  "nest_objects",
  "place_parts",
  "render_3d",
  "run_tools",
  "show_3d",
]);

describe("the rules and the descriptions that an agent reads", () => {
  it("come whole to the chat, where Claude Code cuts them at 2,048 characters unless told", async () => {
    const limit = Number(
      CLAUDE_ENVIRONMENT.CLAUDE_CODE_MAX_MCP_DESCRIPTION_LENGTH,
    );
    assert.ok(RULES.length <= limit, `the rules have ${RULES.length}`);
    for (const { name, description } of (await toolList()).tools) {
      const { length } = description as string;
      assert.ok(length <= limit, `${name} has ${length} characters`);
      assert.ok(
        length <= FIRST_RULES || LONG.has(name),
        `${name} has ${length} characters, and a client of the user's own reads the first ${FIRST_RULES}`,
      );
    }
  });

  it("say what matters most first, where a client reads no more", () => {
    const first = RULES.slice(0, FIRST_RULES);
    for (const rule of [
      /^Promptline is a vector editor/,
      /Write every message in the language that the user writes in/,
      /Never bring back or draw again what they took back or removed/,
      /Parts to cut out go on a layer that cuts, never on one that engraves/,
      /before you say that they are done, look at them once with render_preview[^.]*check_document/,
      /put the changes that don't need each other's answers into one run_tools call/,
      /the user chooses: don't take one yourself/,
      /What runs here on the computer comes before the picture model/,
      /read the drawing with get_document once/,
    ]) {
      assert.match(first, rule);
    }
  });
});

describe("the tools that a chat has at once", () => {
  it("are few of all, and those that the first rules name", async () => {
    const { tools } = await chatToolList();
    const size = (some: typeof tools) =>
      some.reduce((sum, tool) => sum + JSON.stringify(tool).length, 0);
    const core = tools.filter((tool) => CORE_TOOLS.has(tool.name));
    assert.equal(core.length, CORE_TOOLS.size);
    assert.ok(
      size(core) < size(tools) * 0.32,
      `${size(core)} of ${size(tools)} characters come at once`,
    );
    const names = tools.map((tool) => tool.name);
    const first = RULES.slice(0, FIRST_RULES).match(/\b[a-z]+(_[a-z0-9]+)+\b/g);
    assert.deepEqual(
      [...new Set(first)].filter(
        (word) => names.includes(word) && !CORE_TOOLS.has(word),
      ),
      [],
    );
  });

  it("are marked for a chat of the window alone, not for another agent of the user", async () => {
    const running = await startMcp({
      history: new History(welcomeDocument()),
      clients: new Map(),
      allowed: new Map([["token-b", "Claude Desktop"]]),
      changed: () => {},
    });
    const client = new Client({ name: "test", version: "1.0.0" });
    await client.connect(
      new StreamableHTTPClientTransport(new URL(running.url), {
        requestInit: { headers: { authorization: "Bearer token-b" } },
      }),
    );
    const { tools } = await client.listTools();
    assert.equal(tools.length, TOOLS.length);
    assert.ok(tools.every((tool) => tool._meta === undefined));
    await client.close();
    await running.close();
  });
});

describe("the list of the tools", () => {
  it("is the SDK's list made once, without the $schema that each schema repeated", async () => {
    const sdk = await sdkList();
    const first = toolList();
    assert.equal(toolList(), first);
    const cached = await first;
    assert.equal(cached.tools.length, TOOLS.length);
    assert.ok(sdk.tools.every((tool) => "$schema" in tool.inputSchema));
    assert.ok(cached.tools.every((tool) => !("$schema" in tool.inputSchema)));
    assert.deepEqual(cached, {
      ...sdk,
      tools: sdk.tools.map((tool) => {
        const { $schema: _said, ...schema } = tool.inputSchema;
        return { ...tool, inputSchema: schema2020(schema) };
      }),
    });
    const saved = JSON.stringify(sdk).length - JSON.stringify(cached).length;
    assert.ok(saved > 8_000, `${saved} characters fewer`);
  });

  it("is JSON Schema 2020-12, by which Claude Code checks each tool and leaves out one that fails", async () => {
    // Claude Code checks the schemas as Ajv does; a schema without $schema is of 2020-12.
    const ajv = new Ajv2020({ strict: false });
    const failing = (tools: ListToolsResult["tools"]) =>
      tools
        .filter((tool) => {
          const { $schema: _said, ...schema } = tool.inputSchema;
          return !ajv.validateSchema(schema);
        })
        .map((tool) => tool.name);
    // As the SDK writes them, the tuples of eight tools fail, add_3d_model's among them.
    const sdk = failing((await sdkList()).tools);
    assert.ok(sdk.includes("add_3d_model") && sdk.includes("measure_height"));
    assert.deepEqual(failing((await toolList()).tools), []);
    const model = (await toolList()).tools.find(
      (tool) => tool.name === "add_3d_model",
    );
    assert.deepEqual(model?.inputSchema.properties?.turn, {
      description: "Degrees round x, then y, then z, in place of side",
      type: "array",
      minItems: 3,
      maxItems: 3,
      items: { type: "number" },
    });
  });

  it("writes a tuple of two kinds by its prefixItems, and leaves a property named items alone", () => {
    assert.deepEqual(
      schema2020({
        type: "object",
        properties: {
          items: { type: "array", items: { type: "string" } },
          pair: {
            type: "array",
            items: [{ type: "number" }, { type: "string" }],
            additionalItems: false,
            minItems: 2,
            maxItems: 2,
          },
          either: {
            anyOf: [
              { type: "null" },
              {
                type: "array",
                items: [{ type: "number" }, { type: "number" }],
                additionalItems: false,
              },
            ],
          },
        },
        required: ["pair"],
      }),
      {
        type: "object",
        properties: {
          items: { type: "array", items: { type: "string" } },
          pair: {
            type: "array",
            prefixItems: [{ type: "number" }, { type: "string" }],
            minItems: 2,
            maxItems: 2,
          },
          either: {
            anyOf: [
              { type: "null" },
              { type: "array", items: { type: "number" } },
            ],
          },
        },
        required: ["pair"],
      },
    );
  });

  it("goes to every client of the server, and its calls still run", async () => {
    const history = new History(welcomeDocument());
    const running = await startMcp({
      history,
      clients: new Map([["token-a", "Claude Code"]]),
      changed: () => {},
    });
    const client = new Client({ name: "test", version: "1.0.0" });
    await client.connect(
      new StreamableHTTPClientTransport(new URL(running.url), {
        requestInit: { headers: { authorization: "Bearer token-a" } },
      }),
    );
    const { tools } = await client.listTools();
    assert.deepEqual(
      tools.map((tool) => tool.name),
      (await toolList()).tools.map((tool) => tool.name),
    );
    // A chat of the window has at once what nearly every chat needs, and looks up the rest.
    const atOnce = tools.filter((tool) => tool._meta?.["anthropic/alwaysLoad"]);
    assert.deepEqual(
      atOnce.map((tool) => tool.name).sort(),
      [...CORE_TOOLS].sort(),
    );
    const answer = await client.callTool({ name: "get_document" });
    assert.equal(answer.isError, undefined);
    await client.close();
    await running.close();
  });
});
