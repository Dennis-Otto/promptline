// A stand-in for Claude Code in the performance benchmark that streams a long answer:
// it reads the messages of the chat as lines of JSON on stdin, as Claude Code does,
// and answers each with BENCH_TOKENS pieces of words (2000 unless given), a piece every
// BENCH_TOKEN_MS milliseconds (2 unless given), in paragraphs, lists and bold words as
// an agent's answer has them, so that the chat draws them as they come.

import { createInterface } from "node:readline";

const write = (event) => process.stdout.write(`${JSON.stringify(event)}\n`);
const tokens = Number(process.env.BENCH_TOKENS) || 2000;
const pause = Number(process.env.BENCH_TOKEN_MS ?? 2);
const WORDS = [
  "the",
  "lid",
  "panel",
  "hinge",
  "slot",
  "fits",
  "into",
  "**joint**",
  "of",
  "plywood",
  "3 mm",
  "engraved",
  "outline",
  "cut",
  "after",
  "print",
];

/** The pieces of the answer: words with their spaces, a paragraph or a list now and then. */
function pieces(count) {
  const made = [];
  for (let at = 0; at < count; at += 1) {
    const word = WORDS[(at * 7 + Math.floor(at / 5)) % WORDS.length];
    made.push(
      at % 120 === 119
        ? `${word}.\n\n`
        : at % 40 === 39
          ? `${word}\n- `
          : `${word} `,
    );
  }
  return made;
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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
  write({ type: "system", subtype: "init", session_id: "bench-session" });
  write({ ...row, isReplay: true });
  write({
    type: "stream_event",
    event: {
      type: "content_block_start",
      index: 0,
      content_block: { type: "text", text: "" },
    },
  });
  const all = pieces(tokens);
  for (const piece of all) {
    write({
      type: "stream_event",
      event: {
        type: "content_block_delta",
        index: 0,
        delta: { type: "text_delta", text: piece },
      },
    });
    if (pause > 0) {
      await wait(pause);
    }
  }
  const answer = all.join("");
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
