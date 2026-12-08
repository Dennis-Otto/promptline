// A stand-in for Claude Code in the end-to-end test that says again what it was told:
// it reads the messages of the chat as lines of JSON on stdin, as Claude Code does,
// and answers each with "Heard:" and the whole text of the message, so that the test
// sees what the agent would read, such as the picture that the user chose.

import { createInterface } from "node:readline";

const write = (event) => process.stdout.write(`${JSON.stringify(event)}\n`);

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
  write({ type: "system", subtype: "init", session_id: "echo-session" });
  write({ ...row, isReplay: true });
  const heard = (row.message?.content ?? [])
    .map((part) => part.text ?? "")
    .join("\n");
  const answer = `Heard: ${heard}`;
  write({
    type: "assistant",
    message: { content: [{ type: "text", text: answer }] },
  });
  write({
    type: "result",
    subtype: "success",
    is_error: false,
    result: answer,
  });
}
