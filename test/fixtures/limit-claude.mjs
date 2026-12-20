// A stand-in for Claude Code in the end-to-end test that a limit of the plan stops: it
// reads the messages of the chat as lines of JSON on stdin, as Claude Code does, and
// answers a new task as Claude Code does at the end of the 5-hour limit, with the event
// that says rejected and when the limit starts anew, an hour from now, its message
// "You've hit your session limit" and a result that failed. The message that goes on
// with the task after the limit, "Go on with the task.", it answers with "Heard:" and
// the whole text, with the note of Promptline of where it stopped, so that the test
// sees what the agent reads.

import { createInterface } from "node:readline";

const write = (event) => process.stdout.write(`${JSON.stringify(event)}\n`);
const stopped = "You've hit your session limit · resets 3pm";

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
  write({ type: "system", subtype: "init", session_id: "limit-session" });
  write({ ...row, isReplay: true });
  const heard = (row.message?.content ?? [])
    .map((part) => part.text ?? "")
    .join("\n");
  if (heard.includes("Go on with the task.")) {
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
    continue;
  }
  write({
    type: "rate_limit_event",
    rate_limit_info: {
      status: "rejected",
      rateLimitType: "five_hour",
      resetsAt: Math.round(Date.now() / 1000) + 3600,
    },
  });
  write({
    type: "assistant",
    error: "rate_limit",
    message: { content: [{ type: "text", text: stopped }] },
  });
  write({
    type: "result",
    subtype: "success",
    is_error: true,
    result: stopped,
  });
}
