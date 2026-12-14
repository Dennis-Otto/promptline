// A stand-in for Claude Code in the end-to-end test whose answer changes the drawing in
// steps of its own, as the agent of the chat does: it reads the messages of the chat as
// lines of JSON on stdin and, for each, draws three rectangles "Teil 1" to "Teil 3" by
// three calls of add_shape on the MCP server of its configuration, for real, so that
// the window draws each as it comes and the history has three steps of the answer;
// then it answers "Drei Teile gezeichnet.".

import { readFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const write = (event) => process.stdout.write(`${JSON.stringify(event)}\n`);
const { url, headers } = JSON.parse(
  readFileSync(process.argv[process.argv.indexOf("--mcp-config") + 1], "utf8"),
).mcpServers.promptline;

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
  write({ type: "system", subtype: "init", session_id: "steps-session" });
  write({ ...row, isReplay: true });
  const client = new Client({ name: "steps-claude", version: "1.0.0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(url), {
      requestInit: { headers },
    }),
  );
  for (let part = 1; part <= 3; part += 1) {
    calls += 1;
    const id = `steps-tool-${process.pid}-${calls}`;
    const input = {
      kind: "rect",
      name: `Teil ${part}`,
      x: 20 + 45 * (part - 1),
      y: 20,
      width: 40,
      height: 30,
    };
    write({
      type: "assistant",
      message: {
        content: [
          { type: "tool_use", id, name: "mcp__promptline__add_shape", input },
        ],
      },
    });
    const answer = await client.callTool({
      name: "add_shape",
      arguments: input,
    });
    write({
      type: "user",
      message: {
        content: [
          {
            type: "tool_result",
            tool_use_id: id,
            content:
              answer.content.find((each) => each.type === "text")?.text ?? "",
            is_error: answer.isError === true,
          },
        ],
      },
    });
  }
  await client.close();
  const said = "Drei Teile gezeichnet.";
  write({
    type: "assistant",
    message: { content: [{ type: "text", text: said }] },
  });
  write({ type: "result", subtype: "success", is_error: false, result: said });
}
