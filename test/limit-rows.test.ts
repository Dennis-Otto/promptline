import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ChatRows } from "../src/renderer/chat-rows.ts";
import {
  chatContext,
  chatEntryHtml,
  chatEventHtml,
  limitRowHtml,
  limitTimeText,
  progressHtml,
} from "../src/renderer/page.ts";
import { phoneChatHtml } from "../src/renderer/phone/view.ts";
import type { ChatEntry } from "../src/shared/chat-log.ts";
import { textOf } from "../src/shared/i18n.ts";
import type { LimitStop } from "../src/shared/limit-stop.ts";
import type { PhoneEntry } from "../src/shared/phone.ts";

const en = textOf("en");
const de = textOf("de");
const NOW = new Date(2026, 11, 19, 13, 0).getTime();

const stop: LimitStop = {
  agent: "claude",
  resets: new Date(2026, 11, 19, 15, 1).getTime(),
  resume: true,
  steps: ["Add a box"],
  other: "codex",
};

describe("the row of a task that a limit stopped", () => {
  it("counts down to when it goes on, with the buttons that cancel it or switch", () => {
    const row = limitRowHtml(stop, true, en, NOW);
    assert.match(row, /^<li class="limit-row open" role="status">/);
    assert.match(
      row,
      /Claude Code stopped at a limit of your plan\.<\/span> <span class="limit-when">It goes on by itself at 15:01<\/span><span class="limit-time"> · in 2 h 1 min<\/span>/,
    );
    assert.match(
      row,
      /<button type="button" class="limit-cancel">Don&#39;t go on by itself<\/button><button type="button" class="limit-switch" data-agent="codex">Continue with Codex<\/button>/,
    );
    assert.match(
      limitRowHtml(stop, true, de, NOW),
      /Claude Code hat an einem Limit deines Plans angehalten\..*Es geht um 15:01 von selbst weiter.*Mit Codex weitermachen/,
    );
  });

  it("says when the limit starts anew once it no longer goes on by itself, or no longer offers anything", () => {
    const cancelled = limitRowHtml({ ...stop, resume: false }, true, en, NOW);
    assert.match(cancelled, /The limit starts anew at 15:01\./);
    assert.doesNotMatch(cancelled, /limit-cancel|limit-time/);
    assert.match(cancelled, /limit-switch/);
    const closed = limitRowHtml(stop, false, en, NOW);
    assert.match(closed, /^<li class="limit-row" role="status">/);
    assert.match(closed, /The limit starts anew at 15:01\./);
    assert.doesNotMatch(closed, /<button/);
    // Codex, with no time and no other agent.
    assert.equal(
      limitRowHtml(
        { agent: "codex", resets: null, resume: false },
        true,
        en,
        NOW,
      ),
      '<li class="limit-row open" role="status"><span class="limit-text">Codex stopped at a limit of your plan.</span></li>',
    );
    assert.equal(limitTimeText(90_000, en), " · in 1 min 30 s");
    assert.equal(limitTimeText(0, de), " · jetzt");
    assert.equal(limitTimeText(-5), " · now");
  });

  it("offers to go on only where the chat ends with it, in a chat of a file too", () => {
    const entries: ChatEntry[] = [
      { type: "user", prompt: "Draw", chips: [] },
      { type: "limit", ...stop },
      { type: "user", prompt: "Go on with the task.", chips: [] },
      { type: "progress", done: ["Box"], left: ["Lid & hinge"] },
      { type: "limit", agent: "claude", resets: stop.resets, resume: false },
    ];
    const context = chatContext(entries);
    assert.equal(context.limit, 4);
    assert.doesNotMatch(chatEntryHtml(entries, 1, context, en), /<button/);
    assert.match(chatEntryHtml(entries, 4, context, en), /limit-row open/);
    assert.equal(new ChatRows(entries).limit, 4);
    assert.equal(new ChatRows(entries.slice(0, 3)).limit, -1);
    // As it streams, the row of the stop is the last.
    assert.match(chatEventHtml({ type: "limit", ...stop }, en) ?? "", /open/);
    // The phone says it, and leaves the countdown and the buttons to the window.
    const phone = phoneChatHtml(entries as PhoneEntry[], en);
    assert.match(phone, /Claude Code stopped at a limit of your plan\./);
    assert.doesNotMatch(phone, /limit-cancel/);
    assert.match(phone, /<li class="progress-row">/);
  });
});

describe("the row of where a task stands", () => {
  it("lists what is still to do, and what is done", () => {
    assert.equal(
      progressHtml({ done: ["Box", "Lid"], left: ["Hinge <3>"] }, en),
      '<li class="progress-row"><p class="progress-title">Still to do</p><ul class="progress-list"><li>Hinge &lt;3&gt;</li></ul><p class="progress-done">Done: Box; Lid</p></li>',
    );
    assert.equal(
      chatEventHtml({ type: "progress", done: [], left: ["Lid"] }, de),
      '<li class="progress-row"><p class="progress-title">Noch zu tun</p><ul class="progress-list"><li>Lid</li></ul></li>',
    );
    assert.equal(
      progressHtml({ done: ["All"], left: [] }),
      '<li class="progress-row"><p class="progress-done">Done: All</p></li>',
    );
  });
});
