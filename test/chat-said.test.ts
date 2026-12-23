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
    // A link by its words, not letter by letter by its address.
    assert.equal(
      chatSaid(
        { type: "text", text: "See [the plan](https://x.test/a?b=1) [1]." },
        text,
      ),
      "See the plan [1].",
    );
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

  it("says that pictures and files came, and that the agent is done", () => {
    const picture = { path: "/p/a.png" };
    for (const [entry, said] of [
      [{ type: "picture", src: "data:," }, "1 picture in the chat."],
      [
        { type: "pictures", pictures: [picture, picture] },
        "2 pictures in the chat.",
      ],
      [
        { type: "views", title: "The box from the front", pictures: [picture] },
        "The box from the front",
      ],
      [{ type: "views", title: "", pictures: [picture] }, null],
      [
        { type: "download", file: "/f/Box.pdf", name: "Box.pdf", size: 3 },
        "The file Box.pdf is in the chat.",
      ],
      [{ type: "done", ok: true, text: "Done" }, "The agent is done."],
    ] as const) {
      assert.equal(chatSaid(entry as never, text), said);
    }
  });

  it("leaves the words that stream and the tools be", () => {
    for (const entry of [
      { type: "delta", kind: "text", text: "The l" },
      { type: "thinking", text: "Checking the sizes" },
      { type: "tool", id: "1", name: "undo", input: {} },
      { type: "tool-result", id: "1", ok: true, text: "" },
      { type: "user", prompt: "Hi", chips: [] },
    ] as const) {
      assert.equal(chatSaid(entry, text), null);
    }
  });
});
