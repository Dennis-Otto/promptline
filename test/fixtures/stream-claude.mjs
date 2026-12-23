// A stand-in for Claude Code in the end-to-end test that streams its answer as Claude
// Code does: it reads the messages of the chat as lines of JSON on stdin and answers
// each with 400 pieces of words, paragraphs and lists, ten at once every 16 ms, holding
// a while after the first 200 so that the test sees the answer half drawn. The answer
// ends with the time that the process started, which tells the test whether it was
// started ahead of the message; a file in the temp folder of the run says at once that
// it did.

import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createInterface } from "node:readline";

const started = Date.now();
writeFileSync(path.join(tmpdir(), "promptline-stream-started"), `${started}`);
const write = (event) => process.stdout.write(`${JSON.stringify(event)}\n`);
const PIECES = 400;
const HALF = 200;
/** The pieces that come at once, as lines of stdout come together in a chunk. */
const BURST = 10;
const WORDS = ["lid", "panel", "hinge", "**slot**", "fits", "the", "joint"];

/**
 * The pieces of the answer, words with their spaces: in each 50 a paragraph that ends
 * in a list of three items, and a short paragraph after it.
 */
const pieces = Array.from({ length: PIECES }, (_, at) => {
  const word = WORDS[at % WORDS.length];
  switch (at % 50) {
    case 24:
      return `${word}:\n\n- `;
    case 30:
    case 36:
      return `${word}\n- `;
    case 42:
    case 49:
      return `${word}.\n\n`;
    default:
      return `${word} `;
  }
});

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const delta = (text) =>
  write({
    type: "stream_event",
    event: {
      type: "content_block_delta",
      index: 0,
      delta: { type: "text_delta", text },
    },
  });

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
  write({ type: "system", subtype: "init", session_id: "stream-session" });
  write({ ...row, isReplay: true });
  write({
    type: "stream_event",
    event: {
      type: "content_block_start",
      index: 0,
      content_block: { type: "text", text: "" },
    },
  });
  for (const [at, piece] of pieces.entries()) {
    delta(piece);
    if (at % BURST === BURST - 1) {
      await wait(at === HALF - 1 ? 1500 : 16);
    }
  }
  const answer = `${pieces.join("")}\n\nStarted ${started}.`;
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
