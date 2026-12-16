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
import { startMcp, toolList } from "../src/main/mcp/server.ts";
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
        return { ...tool, inputSchema: schema };
      }),
    });
    const saved = JSON.stringify(sdk).length - JSON.stringify(cached).length;
    assert.ok(saved > 8_000, `${saved} characters fewer`);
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
    const answer = await client.callTool({ name: "get_document" });
    assert.equal(answer.isError, undefined);
    await client.close();
    await running.close();
  });
});
