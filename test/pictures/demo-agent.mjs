// A stand-in for Claude Code in the pictures of scripts/screenshots.sh: the chat starts
// it as it starts `claude`, with the same arguments, and it answers each message as
// Claude Code does, in lines of stream-json on stdout, while it draws with the real
// tools of Promptline over the MCP server that --mcp-config names. Its steps are
// written down in scenes.mjs, a scene for each message that pictures.mjs types, so
// that every picture shows the same drawing. It never reaches a model.

import {
  copyFileSync,
  existsSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { SCENES } from "./scenes.mjs";

const SERVER = "promptline";
/** How long the agent seems to think before each step, in ms. */
const PACE = Number(process.env.PROMPTLINE_DEMO_PACE ?? 320);

const argument = (name) => {
  const at = process.argv.indexOf(name);
  return at === -1 ? undefined : process.argv[at + 1];
};

const config = JSON.parse(readFileSync(argument("--mcp-config"), "utf8"));
const server = config.mcpServers[SERVER];
const client = new Client({ name: "promptline-demo", version: "1.0.0" });
await client.connect(
  new StreamableHTTPClientTransport(new URL(server.url), {
    requestInit: { headers: server.headers },
  }),
);

const session = "demo-session";
let calls = 0;

function emit(event) {
  process.stdout.write(
    `${JSON.stringify({ ...event, session_id: session })}\n`,
  );
}

const pause = (ms = PACE) => new Promise((done) => setTimeout(done, ms));

/**
 * The folder in which test/pictures/pictures.mjs takes each step: the agent names the
 * step that the chat shows now in step.json and waits for its ack-<step>, so that
 * every recording has the same frames. While a file `fast` lies in it, no step waits,
 * as for a drawing that only its end shows. Without the folder, the agent keeps the
 * pace of a person.
 */
const SYNC = process.env.PROMPTLINE_DEMO_SYNC;
let steps = 0;

/** Waits until the step that the chat shows has been photographed. */
async function shown(kind, more) {
  if (!SYNC) {
    await pause(kind === "text" ? PACE * 2 : PACE);
    return;
  }
  if (existsSync(path.join(SYNC, "fast"))) {
    return;
  }
  steps += 1;
  const file = path.join(SYNC, "step.json");
  writeFileSync(`${file}.tmp`, JSON.stringify({ step: steps, kind, ...more }));
  renameSync(`${file}.tmp`, file);
  while (!existsSync(path.join(SYNC, `ack-${steps}`))) {
    await pause(10);
  }
}

/** Keeps a file that a tool made, such as a product picture, for pictures.mjs. */
const keep = (name, file) => copyFileSync(file, path.join(SYNC, name));

/** A message of the agent in the chat. */
async function say(text) {
  emit({ type: "assistant", message: { content: [{ type: "text", text }] } });
  await shown("text", { text });
}

/**
 * One tool of Promptline, called for real; its answer as JSON, if it gives one. With
 * `quiet`, the chat shows it with the next step, not in a frame of its own.
 */
async function call(name, input = {}, { quiet = false } = {}) {
  calls += 1;
  const id = `demo-${calls}`;
  emit({
    type: "assistant",
    message: {
      content: [
        { type: "tool_use", id, name: `mcp__${SERVER}__${name}`, input },
      ],
    },
  });
  const result = await client.callTool({ name, arguments: input });
  const text = (result.content ?? [])
    .filter((part) => part.type === "text")
    .map((part) => part.text)
    .join("");
  emit({
    type: "user",
    message: {
      content: [
        {
          type: "tool_result",
          tool_use_id: id,
          is_error: result.isError === true,
          content: [{ type: "text", text: text || "done" }],
        },
      ],
    },
  });
  if (result.isError) {
    throw new Error(`${name} failed: ${text}`);
  }
  if (!quiet) {
    await shown("tool", { id });
  }
  try {
    return JSON.parse(text);
  } catch {
    return {};
  }
}

/** What the turns cost so far, as Claude Code adds it up for its session. */
let spent = 0;

async function answer(prompt) {
  emit({ type: "system", subtype: "init" });
  try {
    const scene = Object.values(SCENES).find((each) =>
      prompt.startsWith(each.prompt),
    );
    if (!scene) {
      throw new Error(`No scene answers "${prompt}".`);
    }
    // The path of a file that came with the message, which lists them line by line.
    const sent = (name) =>
      prompt
        .split("\n")
        .find((each) => each.startsWith("- ") && each.endsWith(name))
        ?.slice(2);
    await scene.draw({ call, say, keep, sent });
    // The same tokens for each turn, so that the row of its cost comes out the same.
    spent += 0.27;
    emit({
      type: "result",
      subtype: "success",
      is_error: false,
      result: "",
      usage: {
        input_tokens: 2140,
        cache_creation_input_tokens: 6200,
        cache_read_input_tokens: 41_800,
        output_tokens: 3350,
      },
      total_cost_usd: spent,
    });
  } catch (error) {
    process.stderr.write(`${error.stack}\n`);
    emit({
      type: "result",
      subtype: "error_during_execution",
      is_error: true,
      result: String(error),
    });
  }
}

/** The words of a message of the chat, a line of stream-json on stdin. */
function promptOf(message) {
  const content = message?.message?.content;
  return Array.isArray(content)
    ? content.map((part) => part.text ?? "").join("")
    : String(content ?? "");
}

let queue = Promise.resolve();
for await (const line of createInterface({ input: process.stdin })) {
  let message;
  try {
    message = JSON.parse(line);
  } catch {
    continue;
  }
  if (message.type === "control_request") {
    emit({
      type: "control_response",
      response: { request_id: message.request_id, subtype: "success" },
    });
  } else if (message.type === "user") {
    queue = queue.then(() => answer(promptOf(message)));
  }
}
await queue;
await client.close();
