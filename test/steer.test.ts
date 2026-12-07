import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Steering, steerPrompt } from "../src/main/agents/steer.ts";
import {
  chatEventHtml,
  steerHtml,
  userMessageHtml,
} from "../src/renderer/page.ts";
import { chatLogFrom, EMPTY_CHAT, logged } from "../src/shared/chat-log.ts";
import { textOf } from "../src/shared/i18n.ts";

describe("what the user writes while the agent works", () => {
  it("waits until a turn takes it, which hears of each new one", () => {
    const steering = new Steering();
    steering.add({ id: "a", prompt: "Make it blue" });
    assert.equal(steering.waiting, 1);
    const heard: number[] = [];
    steering.listen(() => heard.push(steering.waiting));
    steering.add({ id: "b", prompt: "And round" });
    assert.deepEqual(heard, [2]);
    assert.deepEqual(steering.take(), [
      { id: "a", prompt: "Make it blue" },
      { id: "b", prompt: "And round" },
    ]);
    assert.equal(steering.waiting, 0);
    // No longer heard.
    steering.listen(null);
    steering.add({ id: "c", prompt: "x" });
    assert.deepEqual(heard, [2]);
  });

  it("tells the agent to take it into account, and to go on where it was stopped", () => {
    assert.equal(
      steerPrompt(["Make it blue"]),
      "The user wrote this while you were working; take it into account from now on:\n\nMake it blue",
    );
    assert.match(
      steerPrompt(["Make it blue", "And round"], true),
      /^The user stopped you to write this while you were working\. What you did so far stays; go on with the task from where you were, as it says now:\n\nMake it blue\n\nAnd round$/,
    );
  });

  it("keeps in the chat of the file that a message was written meanwhile", () => {
    const log = logged(EMPTY_CHAT, {
      type: "user",
      prompt: "Make it blue",
      chips: [],
      agent: "claude",
      steered: true,
    });
    assert.deepEqual(log.entries[0], {
      type: "user",
      prompt: "Make it blue",
      chips: [],
      agent: "claude",
      steered: true,
    });
    // Anything else is no mark.
    const read = chatLogFrom({
      session: null,
      entries: [{ type: "user", prompt: "x", chips: [], steered: "yes" }],
    });
    assert.deepEqual(read.entries[0], { type: "user", prompt: "x", chips: [] });
  });

  it("shows it over the field until the agent read it, and then in the chat with a note", () => {
    const de = textOf("de");
    assert.equal(
      steerHtml("steer-1", "Mach <es> blau", de),
      '<li class="steer" data-steer="steer-1"><span class="steer-text">Mach &lt;es&gt; blau</span><span class="steer-state">Wird beim nächsten Schritt gelesen</span></li>',
    );
    assert.match(steerHtml("s", "x"), /Read at the next step/);
    const read = userMessageHtml("Blue", [], textOf("en"), true);
    assert.match(
      read,
      /^<li class="message user steered" data-prompt="Blue"><span class="steer-note">Written while the agent worked<\/span>Blue/,
    );
    // Without the texts of the window, as before.
    assert.equal(
      userMessageHtml("Blue", [], undefined, true),
      '<li class="message user">Blue</li>',
    );
    assert.equal(
      chatEventHtml(
        {
          type: "steered",
          id: "steer-1",
          prompt: "Blue",
          chips: [{ name: "Frame", kind: "rect" }],
        },
        de,
      )?.includes("Während der Arbeit geschrieben"),
      true,
    );
  });
});
