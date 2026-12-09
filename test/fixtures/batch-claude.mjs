// A stand-in for Claude Code in the end-to-end test that changes a design in one call
// of run_tools, as the agent of the chat does: it reads the messages of the chat as
// lines of JSON on stdin, starts the call as Claude Code streams it, and calls
// run_tools on the MCP server of its configuration for real, so that the window draws
// each change; then it answers with the result. The calls give each of twenty texts
// "Name 1" to "Name 20" its sample word, move ten boxes "Box 1" to "Box 10" and line
// them up on the left. A later message, such as the check of the drawing after the
// turn, only gets an answer.

import { readFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const write = (event) => process.stdout.write(`${JSON.stringify(event)}\n`);
const { url, headers } = JSON.parse(
  readFileSync(process.argv[process.argv.indexOf("--mcp-config") + 1], "utf8"),
).mcpServers.promptline;

const boxes = Array.from({ length: 10 }, (_, at) => `Box ${at + 1}`);
const input = {
  label: "Namen eintragen",
  calls: [
    ...Array.from({ length: 20 }, (_, at) => ({
      tool: "update_object",
      args: { id: `Name ${at + 1}`, text: `Muster ${at + 1}` },
    })),
    ...boxes.map((id, at) => ({
      tool: "update_object",
      args: { id, left: 150 + 3 * at },
    })),
    { tool: "align_objects", args: { ids: boxes, how: "left" } },
  ],
};

let calls = 0;
for await (const line of createInterface({ input: process.stdin })) {
  let row;
  try {
    row = JSON.parse(line);
  } catch {
    continue;
  }
  if (row.type === "control_request") {
    write({
      type: "control_response",
      response: { subtype: "success", request_id: row.request_id },
    });
    continue;
  }
  if (row.type !== "user") {
    continue;
  }
  calls += 1;
  const id = `batch-tool-${calls}`;
  write({ type: "system", subtype: "init", session_id: "batch-session" });
  write({ ...row, isReplay: true });
  if (calls > 1) {
    const said = "Alles ist eingetragen.";
    write({
      type: "assistant",
      message: { content: [{ type: "text", text: said }] },
    });
    write({
      type: "result",
      subtype: "success",
      is_error: false,
      result: said,
    });
    continue;
  }
  // The call starts as Claude Code streams it, its input after it.
  write({
    type: "stream_event",
    event: {
      type: "content_block_start",
      content_block: {
        type: "tool_use",
        id,
        name: "mcp__promptline__run_tools",
      },
    },
  });
  write({
    type: "assistant",
    message: {
      content: [
        { type: "tool_use", id, name: "mcp__promptline__run_tools", input },
      ],
    },
  });
  const client = new Client({ name: "batch-claude", version: "1.0.0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(url), {
      requestInit: { headers },
    }),
  );
  const answer = await client.callTool({
    name: "run_tools",
    arguments: input,
  });
  await client.close();
  const text = answer.content.find((part) => part.type === "text")?.text ?? "";
  write({
    type: "user",
    message: {
      content: [
        {
          type: "tool_result",
          tool_use_id: id,
          content: text,
          is_error: answer.isError === true,
        },
      ],
    },
  });
  const said = answer.isError
    ? `Failed: ${text}`
    : "Die Namen sind eingetragen.";
  write({
    type: "assistant",
    message: { content: [{ type: "text", text: said }] },
  });
  write({ type: "result", subtype: "success", is_error: false, result: said });
}
