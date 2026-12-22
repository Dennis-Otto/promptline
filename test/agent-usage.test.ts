import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  readLimits,
  withLimits,
  writeLimits,
} from "../src/main/agent-limits.ts";
import { chatEventHtml } from "../src/renderer/page.ts";
import { phoneChatHtml } from "../src/renderer/phone/view.ts";
import {
  type AgentLimits,
  addTokens,
  FIVE_HOURS,
  knownLimitsFrom,
  limitsFrom,
  taskCost,
  taskCostFrom,
  tokensFrom,
  usedAt,
  WEEK,
  windowOf,
  windowUsed,
} from "../src/shared/agent-usage.ts";
import { entryFrom } from "../src/shared/chat-log.ts";
import { textOf } from "../src/shared/i18n.ts";
import {
  costRowHtml,
  costText,
  durationText,
  leftOf,
  limitsText,
  percentText,
  resetText,
  shareText,
  tokensText,
} from "../src/shared/usage-text.ts";
import { tempFolder } from "./temp.ts";

const en = textOf("en");
const de = textOf("de");
const HOUR = 3_600_000;
const NOW = new Date(2026, 11, 19, 10, 0).getTime();

/** The limits of an agent at a time, with the windows of five hours and of the week used so much. */
function limits(
  at: number,
  hours: number | null,
  week: number | null,
  resets: { hours?: number | null; week?: number | null } = {},
): AgentLimits {
  return {
    agent: "codex",
    at,
    windows: [
      ...(hours === null
        ? []
        : [
            {
              minutes: FIVE_HOURS,
              used: hours,
              resets: resets.hours === undefined ? NOW + HOUR : resets.hours,
            },
          ]),
      ...(week === null
        ? []
        : [
            {
              minutes: WEEK,
              used: week,
              resets:
                resets.week === undefined ? NOW + 100 * HOUR : resets.week,
            },
          ]),
    ],
  };
}

describe("what the agent of the chat costs", () => {
  it("takes tokens, limits and costs leniently, and leaves out what is wrong", () => {
    assert.deepEqual(tokensFrom({ input: 10.4, cached: 20, output: 2 }), {
      input: 10,
      cached: 10,
      output: 2,
    });
    assert.equal(tokensFrom({ input: 1, cached: -1, output: 2 }), null);
    assert.equal(tokensFrom(null), null);
    const told = limits(NOW, 20, 5);
    assert.deepEqual(limitsFrom(told), told);
    assert.deepEqual(
      limitsFrom({
        ...told,
        plan: "plus",
        windows: [
          ...told.windows,
          { minutes: 0, used: 1, resets: null },
          null,
          { minutes: 60, used: "1" },
          { minutes: 60, used: 1, resets: null },
        ],
      }),
      {
        ...told,
        plan: "plus",
        windows: [...told.windows, { minutes: 60, used: 1, resets: null }],
      },
    );
    // A plan whose name is no plain word stays out.
    assert.equal(limitsFrom({ ...told, plan: "<b>" })?.plan, undefined);
    assert.equal(limitsFrom({ ...told, agent: "gemini" }), null);
    assert.equal(limitsFrom({ ...told, at: "now" }), null);
    assert.equal(limitsFrom({ ...told, windows: "all" }), null);
    assert.equal(limitsFrom({ ...told, windows: [] }), null);
    assert.equal(limitsFrom(undefined), null);
    // Each agent's under its own name only.
    assert.deepEqual(
      knownLimitsFrom({
        codex: told,
        claude: told,
        gemini: told,
      }),
      { codex: told },
    );
    assert.deepEqual(knownLimitsFrom(null), {});
    assert.deepEqual(
      taskCostFrom({
        agent: "claude",
        ms: 1500,
        tokens: { input: 10, cached: 5, output: 2 },
        quota: 1.5,
        week: 0.2,
        usd: 0.5,
      }),
      {
        agent: "claude",
        ms: 1500,
        tokens: { input: 10, cached: 5, output: 2 },
        quota: 1.5,
        week: 0.2,
        usd: 0.5,
      },
    );
    assert.deepEqual(
      taskCostFrom({ agent: "codex", ms: 1, tokens: "many", quota: -1 }),
      { agent: "codex", ms: 1 },
    );
    assert.equal(taskCostFrom({ agent: "codex" }), null);
    assert.equal(taskCostFrom({ agent: "gemini", ms: 1 }), null);
    assert.equal(taskCostFrom(null), null);
  });

  it("adds the tokens of the turns of a task, those known where one is unknown", () => {
    const a = { input: 10, cached: 4, output: 1 };
    assert.deepEqual(addTokens(a, a), { input: 20, cached: 8, output: 2 });
    assert.equal(addTokens(a, null), a);
    assert.equal(addTokens(null, a), a);
    assert.equal(addTokens(null, null), null);
  });

  it("counts what a task used of a window, anew where the window started anew meanwhile", () => {
    const before = limits(NOW, 20, 5);
    // Within the same window: what it grew by.
    assert.equal(
      windowUsed(before, limits(NOW + 60_000, 23.5, 6), FIVE_HOURS),
      3.5,
    );
    assert.equal(windowUsed(before, limits(NOW + 60_000, 23.5, 6), WEEK), 1);
    // A gauge that went back counts nothing.
    assert.equal(windowUsed(before, limits(NOW, 19, 5), FIVE_HOURS), 0);
    // A window that started anew: all that is used of it now.
    assert.equal(
      windowUsed(
        before,
        limits(NOW + 2 * HOUR, 4, 6, { hours: NOW + 7 * HOUR }),
        FIVE_HOURS,
      ),
      4,
    );
    // Its reset passed, and the agent still says the old one: nothing was used before.
    assert.equal(
      windowUsed(before, limits(NOW + 2 * HOUR, 4, 6), FIVE_HOURS),
      4,
    );
    // Without a reset time, the same window.
    assert.equal(
      windowUsed(
        limits(NOW, 20, null, { hours: null }),
        limits(NOW, 21, null, { hours: null }),
        FIVE_HOURS,
      ),
      1,
    );
    // Unknown where either says nothing of the window.
    assert.equal(windowUsed(null, before, FIVE_HOURS), null);
    assert.equal(windowUsed(before, undefined, FIVE_HOURS), null);
    assert.equal(windowUsed(before, limits(NOW, null, 6), FIVE_HOURS), null);
    assert.equal(windowOf(null, FIVE_HOURS), null);
    assert.equal(usedAt({ minutes: 1, used: 5, resets: null }, NOW), 5);
  });

  it("sums up a task, the dollars only where the agent said them", () => {
    const tokens = { input: 100, cached: 90, output: 5 };
    assert.deepEqual(
      taskCost(
        "codex",
        1234.6,
        tokens,
        null,
        limits(NOW, 20, 5),
        limits(NOW, 22, 5.5),
      ),
      { agent: "codex", ms: 1235, tokens, quota: 2, week: 0.5 },
    );
    assert.deepEqual(taskCost("claude", -5, null, 0.25, null, null), {
      agent: "claude",
      ms: 0,
      usd: 0.25,
    });
  });
});

describe("the words of what the agent costs", () => {
  it("says how long a task took", () => {
    assert.equal(durationText(400, en), "0 s");
    assert.equal(durationText(42_400, en), "42 s");
    assert.equal(durationText(192_000, en), "3 min 12 s");
    assert.equal(durationText(192_000, de), "3 Min. 12 s");
    assert.equal(durationText(2 * HOUR + 5 * 60_000, en), "2 h 5 min");
    assert.equal(durationText(2 * HOUR + 5 * 60_000, de), "2 Std. 5 Min.");
    assert.equal(durationText(-1, en), "0 s");
  });

  it("says the tokens short, with the share from the cache", () => {
    assert.equal(
      tokensText({ input: 500, cached: 0, output: 20 }, en),
      "520 tokens",
    );
    assert.equal(
      tokensText({ input: 12_300, cached: 0, output: 0 }, en),
      "12.3k tokens",
    );
    assert.equal(
      tokensText({ input: 1_180_000, cached: 1_156_400, output: 20_000 }, en),
      "1.2M tokens, 98 % from the cache",
    );
    assert.equal(
      tokensText({ input: 1_180_000, cached: 1_156_400, output: 20_000 }, de),
      "1,2 Mio. Tokens, 98 % aus dem Cache",
    );
    // Just under a million, as a million.
    assert.equal(
      tokensText({ input: 999_960, cached: 50_000, output: 0 }, de),
      "1 Mio. Tokens, 5 % aus dem Cache",
    );
    assert.equal(
      tokensText({ input: 2000, cached: 0, output: 0 }, de),
      "2 Tsd. Tokens",
    );
  });

  it("says shares with a decimal below ten, and what shows as nothing as under one", () => {
    assert.equal(percentText(1.54, en), "1.5 %");
    assert.equal(percentText(1.54, de), "1,5 %");
    assert.equal(percentText(42.4, en), "42 %");
    assert.equal(percentText(3, en), "3 %");
    assert.equal(shareText(0, en), "< 1 %");
    assert.equal(shareText(0.3, en), "0.3 %");
  });

  it("says what a task cost in a line, the dollars only without a share of a limit", () => {
    const tokens = { input: 12_300, cached: 0, output: 0 };
    assert.equal(
      costText(
        { agent: "codex", ms: 192_000, tokens, quota: 4, week: 0, usd: 1 },
        en,
      ),
      "3 min 12 s · 12.3k tokens · 4 % of the 5-hour limit · < 1 % of the weekly limit",
    );
    assert.equal(
      costText({ agent: "claude", ms: 5000, week: 1.5 }, de),
      "5 s · 1,5 % des Wochenlimits",
    );
    assert.equal(
      costText({ agent: "claude", ms: 5000, usd: 0.0789 }, en),
      "5 s · ≈ 0.08 USD",
    );
    assert.equal(
      costText({ agent: "claude", ms: 5000, usd: 12.5 }, de),
      "5 s · ≈ 12,50 USD",
    );
    // Nothing to say of dollars that are none.
    assert.equal(costText({ agent: "claude", ms: 5000, usd: 0 }, en), "5 s");
    assert.equal(
      costRowHtml({ agent: "claude", ms: 5000 }, en),
      '<li class="cost-row" title="What the task cost: how long it took, its tokens, and how much of the limits of your plan was used meanwhile, by your other chats with the agent too">5 s</li>',
    );
    // Its words go into the HTML escaped.
    const marked = (key: string) => (key === "usage.seconds" ? '<"&>' : key);
    assert.equal(
      costRowHtml({ agent: "claude", ms: 0 }, marked as never),
      '<li class="cost-row" title="usage.costHint">&lt;&quot;&amp;&gt;</li>',
    );
  });

  it("says what is left of each window and until when, short ones marked, with when the agent said it", () => {
    const told = limits(NOW - 5 * 60_000, 92.5, 25, {
      hours: new Date(2026, 11, 19, 15, 43).getTime(),
      week: new Date(2026, 11, 25, 18, 59).getTime(),
    });
    assert.deepEqual(limitsText(told, NOW, en), {
      line: "5 h: 7.5 % left until 15:43 · Week: 75 % left until 25/12",
      short: true,
      hint: "What is left of the limits of your ChatGPT plan, as Codex wrote it at 09:55",
    });
    assert.deepEqual(limitsText({ ...told, agent: "claude" }, NOW, de), {
      line: "5 Std.: 7,5 % übrig bis 15:43 · Woche: 75 % übrig bis 25.12.",
      short: true,
      hint: "Was von den Limits deines Claude-Plans übrig ist, wie Claude Code es um 09:55 gesagt hat",
    });
    // A window whose time came is whole again; one without a reset says no time.
    assert.deepEqual(
      limitsText(limits(NOW, 100, 30, { hours: NOW - 1, week: null }), NOW, en)
        ?.line,
      "5 h: 100 % left · Week: 70 % left",
    );
    assert.equal(limitsText(limits(NOW, null, 30), NOW, en)?.short, false);
    // Only other windows: nothing to say.
    assert.equal(
      limitsText(
        {
          agent: "codex",
          at: NOW,
          windows: [{ minutes: 60, used: 1, resets: null }],
        },
        NOW,
        en,
      ),
      null,
    );
    assert.equal(leftOf({ minutes: 1, used: 120, resets: null }, NOW), 0);
    assert.equal(resetText(NOW + HOUR, NOW, en), "11:00");
    assert.equal(resetText(NOW + 30 * HOUR, NOW, de), "20.12.");
  });
});

describe("the row of what a task cost, and the limits kept", () => {
  it("goes into the log of the chat, and shows under the answer in the window and on the phone", () => {
    const cost = {
      type: "cost",
      agent: "codex",
      ms: 42_000,
      tokens: { input: 2000, cached: 1000, output: 100 },
      quota: 3,
    } as const;
    assert.deepEqual(entryFrom({ ...cost, said: "x" }), cost);
    assert.equal(entryFrom({ type: "cost", agent: "codex" }), null);
    const row =
      '<li class="cost-row" title="Was die Aufgabe gekostet hat: wie lange sie gedauert hat, ihre Tokens und wie viel der Limits deines Plans in der Zeit verbraucht wurde, auch durch deine anderen Chats mit dem Agenten">42 s · 2,1 Tsd. Tokens, 50 % aus dem Cache · 3 % des 5-Stunden-Limits</li>';
    assert.equal(chatEventHtml(cost, de), row);
    assert.equal(phoneChatHtml([cost], de), row);
    // Made once: drawn again, the same row; in another language, made anew.
    assert.equal(chatEventHtml(cost, de), row);
    assert.match(chatEventHtml(cost, en) ?? "", /42 s · 2\.1k tokens/);
  });

  it("keeps the limits in a file, the newer of an agent's", () => {
    const folder = tempFolder("promptline-limits-");
    const file = path.join(folder, "agent-limits.json");
    assert.deepEqual(readLimits(file), {});
    const older = limits(NOW, 20, 5);
    const known = withLimits({}, older);
    writeLimits(file, known);
    assert.deepEqual(readLimits(file), { codex: older });
    // Where the file can't be written, the turn that told them ends all the same.
    writeLimits(path.join(folder, "missing", "limits.json"), known);
    // Limits of before don't take the place of those known.
    assert.equal(withLimits(known, limits(NOW - 1, 1, 1)), known);
    assert.deepEqual(withLimits(known, limits(NOW + 1, 21, 5)), {
      codex: limits(NOW + 1, 21, 5),
    });
    writeFileSync(file, "not json");
    assert.deepEqual(readLimits(file), {});
  });
});
