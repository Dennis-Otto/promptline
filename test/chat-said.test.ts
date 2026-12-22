import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { chatSaid } from "../src/renderer/chat-said.ts";
import { textOf } from "../src/shared/i18n.ts";

const text = textOf("en");

describe("what a screen reader says of the chat", () => {
  it("says a whole message of the agent, without the marks of its Markdown", () => {
    assert.equal(
      chatSaid(
        {
          type: "text",
          text: "**Done:**\n\n- the `lid_2`\n\n| Part | Size |\n",
        },
        text,
      ),
      "Done: - the lid_2 Part Size",
    );
    assert.equal(chatSaid({ type: "text", text: "**" }, text), null);
    assert.equal(
      chatSaid({ type: "note", text: "Pictures cancelled." }, text),
      "Pictures cancelled.",
    );
  });

  it("says what failed, and what waits for the user", () => {
    assert.equal(chatSaid({ type: "error", message: "Gone" }, text), "Gone");
    assert.equal(
      chatSaid({ type: "done", ok: false, text: "" }, text),
      text("chat.stopped"),
    );
    assert.equal(
      chatSaid({ type: "done", ok: false, text: "No network" }, text),
      "No network",
    );
    assert.equal(
      chatSaid({ type: "stalled", seconds: 60 }, text),
      text("chat.stalled", { seconds: 60 }),
    );
    // That the service of the agent is tried again, once and not each time.
    const waits = {
      type: "status",
      status: "retry",
      agent: "claude",
      most: 10,
    } as const;
    assert.equal(
      chatSaid({ ...waits, attempt: 1 }, text),
      "The service of Claude Code doesn't answer. New try 1 of 10…",
    );
    assert.equal(chatSaid({ ...waits, attempt: 2 }, text), null);
    assert.match(
      chatSaid({ type: "status", status: "retry", agent: "codex" }, text) ?? "",
      /^Codex doesn't reach its service/,
    );
    assert.match(
      chatSaid(
        { type: "status", status: "compacting", agent: "claude" },
        text,
      ) ?? "",
      /^The chat got long: Claude Code sums it up/,
    );
    for (const [agent, name] of [
      ["codex", "Codex"],
      ["claude", "Claude Code"],
    ] as const) {
      assert.equal(
        chatSaid({ type: "limit", agent, resets: null, resume: false }, text),
        text("limit.stopped", { agent: name }),
      );
    }
  });

  it("leaves the words that stream, the tools and the end of a turn be", () => {
    for (const entry of [
      { type: "delta", kind: "text", text: "The l" },
      { type: "thinking", text: "Checking the sizes" },
      { type: "tool", id: "1", name: "undo", input: {} },
      { type: "tool-result", id: "1", ok: true, text: "" },
      { type: "done", ok: true, text: "Done" },
      { type: "user", prompt: "Hi", chips: [] },
    ] as const) {
      assert.equal(chatSaid(entry, text), null);
    }
  });
});
