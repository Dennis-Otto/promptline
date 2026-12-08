// A stand-in for Claude Code in the end-to-end test, which the chat starts by the
// command of its settings: it reads the messages of the chat as lines of JSON on
// stdin, says each again as it reads it, as Claude Code does with
// --replay-user-messages, and answers in a stream of JSON. Its first message starts a
// tool and waits for a message written meanwhile, which it reads after the tool and
// answers with what it said, and two answers for the user to send next; one that
// says "hold" it keeps unread, as a long tool would, until the chat stops it. The check
// of its work it answers at once with the keys of the findings that it heard of.

import { createInterface } from "node:readline";

const write = (event) => process.stdout.write(`${JSON.stringify(event)}\n`);
const textOf = (row) => row.message?.content?.[0]?.text ?? "";
const replay = (row) => write({ ...row, isReplay: true });
const result = (text) =>
  write({ type: "result", subtype: "success", is_error: false, result: text });

// Each call of a tool has an id of its own, as the chat shows each in a row of its own.
let calls = 0;
let working = false;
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
  if (textOf(row).includes("Promptline checked the drawing")) {
    replay(row);
    const keys = [...textOf(row).matchAll(/\[([^\]]+)\]/g)].map(
      (match) => match[1],
    );
    const answer = `Reviewed: ${keys.join(" ")}`;
    write({
      type: "assistant",
      message: { content: [{ type: "text", text: answer }] },
    });
    result(answer);
    continue;
  }
  if (textOf(row).includes("hold")) {
    continue;
  }
  if (!working) {
    working = true;
    calls += 1;
    write({ type: "system", subtype: "init", session_id: "fake-session" });
    replay(row);
    write({
      type: "assistant",
      message: {
        content: [
          {
            type: "tool_use",
            id: `fake-tool-${calls}`,
            name: "mcp__promptline__get_document",
            input: {},
          },
        ],
      },
    });
    continue;
  }
  // A message written meanwhile: read after the tool, in the same turn.
  working = false;
  write({
    type: "user",
    message: {
      content: [
        {
          type: "tool_result",
          tool_use_id: `fake-tool-${calls}`,
          content: "{}",
        },
      ],
    },
  });
  replay(row);
  // What the user wrote, between what the chat says of it and the note of the language.
  const said = textOf(row).split("\n\n")[1] ?? "";
  const answer = `Steered: ${said}\n\n<replies>\nMake it red\nKeep it\n</replies>`;
  write({
    type: "assistant",
    message: { content: [{ type: "text", text: answer }] },
  });
  result(answer);
}
