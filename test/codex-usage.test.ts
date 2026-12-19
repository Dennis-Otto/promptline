import assert from "node:assert/strict";
import { mkdirSync, utimesSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import type { AgentProcess, ChatEvent } from "../src/main/agents/claude.ts";
import { askCodex } from "../src/main/agents/codex-chat.ts";
import {
  CodexRollouts,
  lastUsage,
  modifiedAt,
  tokenCountOf,
  tokensBetween,
} from "../src/main/agents/codex-usage.ts";
import type { AgentLimits, TokenCount } from "../src/shared/agent-usage.ts";
import { textOf } from "../src/shared/i18n.ts";
import { tokenCountLine } from "./codex-rollouts.ts";
import { tempFolder } from "./temp.ts";

/** The limits that tokenCountLine writes, as the chat reads them. */
function limitsOf(hours: number, week: number, at: number) {
  return {
    agent: "codex",
    at,
    windows: [
      { minutes: 300, used: hours, resets: 1_797_681_600_000 },
      { minutes: 10_080, used: week, resets: 1_798_156_800_000 },
    ],
    plan: "plus",
  };
}

const AT = Date.parse("2026-12-19T09:00:00.000Z");

describe("what Codex writes of its tokens and the limits", () => {
  it("reads a token count of a rollout, and nothing of other lines", () => {
    assert.deepEqual(tokenCountOf(tokenCountLine(100, 80, 5, 20, 5)), {
      totals: { input: 100, cached: 80, output: 5 },
      limits: limitsOf(20, 5, AT),
    });
    // The limits reached: none told, the tokens still.
    assert.deepEqual(tokenCountOf(tokenCountLine(100, 200, 5, null)), {
      totals: { input: 100, cached: 100, output: 5 },
      limits: null,
    });
    // At the start of a thread, the limits alone, as of now where the line has no time.
    const start = JSON.stringify({
      type: "event_msg",
      payload: {
        type: "token_count",
        info: null,
        rate_limits: {
          primary: { used_percent: 1, window_minutes: 300 },
          secondary: { used_percent: "1", window_minutes: 10_080 },
        },
      },
    });
    assert.deepEqual(tokenCountOf(start, 7), {
      totals: null,
      limits: {
        agent: "codex",
        at: 7,
        windows: [{ minutes: 300, used: 1, resets: null }],
      },
    });
    // Limits of another limit, such as of a model of its own, aren't Codex's.
    const other = JSON.parse(tokenCountLine(1, 0, 1)) as {
      payload: { rate_limits: { limit_id: string } };
    };
    other.payload.rate_limits.limit_id = "codex_other";
    assert.equal(tokenCountOf(JSON.stringify(other))?.limits, null);
    // A window without a length, and limits without a window, are none.
    const empty = JSON.parse(tokenCountLine(1, 0, 1)) as {
      payload: { rate_limits: Record<string, unknown> };
    };
    empty.payload.rate_limits.primary = { used_percent: 1, window_minutes: 0 };
    empty.payload.rate_limits.secondary = null;
    assert.equal(tokenCountOf(JSON.stringify(empty))?.limits, null);
    assert.equal(tokenCountOf('{"type":"token_count"'), null);
    assert.equal(tokenCountOf(JSON.stringify({ type: "token_count" })), null);
    // Tokens without those cached, or without those that came out, and a window without its length.
    const bare = (usage: unknown, primary: unknown) =>
      tokenCountOf(
        JSON.stringify({
          type: "event_msg",
          payload: {
            type: "token_count",
            info: { total_token_usage: usage },
            rate_limits: { primary },
          },
        }),
      );
    assert.deepEqual(bare({ input_tokens: 4, output_tokens: 1 }, null), {
      totals: { input: 4, cached: 0, output: 1 },
      limits: null,
    });
    assert.deepEqual(
      bare({ input_tokens: 4 }, { used_percent: 1, resets_at: 1 }),
      { totals: null, limits: null },
    );
    assert.equal(tokenCountOf('{"type":"event_msg"}'), null);
  });

  it("reads the end of a rollout, further back where it holds no token count", async () => {
    const folder = tempFolder("promptline-rollouts-");
    const file = path.join(folder, "rollout.jsonl");
    // An older count with the limits, then a long stretch, then one at the limit.
    const filler = `${JSON.stringify({ type: "response_item", text: "x".repeat(1000) })}\n`;
    writeFileSync(
      file,
      `${tokenCountLine(10, 5, 1, 30, 6)}\n${filler.repeat(400)}${tokenCountLine(50, 40, 3, null)}\n${filler}`,
    );
    assert.deepEqual(await lastUsage(file), {
      totals: { input: 50, cached: 40, output: 3 },
      limits: limitsOf(30, 6, AT),
    });
    // A file without any.
    const bare = path.join(folder, "bare.jsonl");
    writeFileSync(bare, filler);
    assert.deepEqual(await lastUsage(bare), { totals: null, limits: null });
    assert.equal(await lastUsage(path.join(folder, "missing.jsonl")), null);
  });

  it("finds the rollout of a thread, and the one written last for the limits", async () => {
    const home = tempFolder("promptline-codex-home-");
    const day = (date: string) => {
      const folder = path.join(home, "sessions", ...date.split("-"));
      mkdirSync(folder, { recursive: true });
      return folder;
    };
    const rollouts = new CodexRollouts(home);
    assert.equal(await rollouts.thread("t-1"), null);
    assert.equal(await rollouts.latest(), null);
    // A file written last that holds no limits, as where the limit was reached.
    const reached = new CodexRollouts(home);
    const first = path.join(
      day("2026-12-16"),
      "rollout-2026-12-16T09-00-00-t-0.jsonl",
    );
    writeFileSync(first, `${tokenCountLine(1, 0, 1, null)}\n`);
    assert.equal(await reached.latest(), null);
    utimesSync(first, new Date(AT - 120_000), new Date(AT - 120_000));
    const older = path.join(
      day("2026-12-17"),
      "rollout-2026-12-17T13-09-54-t-1.jsonl",
    );
    writeFileSync(older, `${tokenCountLine(100, 90, 5, 40, 7)}\n`);
    const newer = path.join(
      day("2026-12-19"),
      "rollout-2026-12-19T08-00-00-t-2.jsonl",
    );
    writeFileSync(newer, `${tokenCountLine(10, 9, 1, 30, 6)}\n`);
    writeFileSync(path.join(day("2026-12-19"), "notes.txt"), "");
    // Older days, of which only the newest are looked at for the limits.
    for (let at = 1; at <= 8; at += 1) {
      day(`2026-11-0${at}`);
    }
    assert.deepEqual(await rollouts.thread("t-1"), {
      totals: { input: 100, cached: 90, output: 5 },
      limits: limitsOf(40, 7, AT),
    });
    // The thread of the older day went on last: its file has the newest limits.
    utimesSync(newer, new Date(AT - 60_000), new Date(AT - 60_000));
    utimesSync(older, new Date(AT), new Date(AT));
    assert.deepEqual(await rollouts.latest(), limitsOf(40, 7, AT));
    // A thread found once is read from its file again, as it grows.
    writeFileSync(older, `${tokenCountLine(200, 190, 9, 41, 7)}\n`, {
      flag: "a",
    });
    assert.deepEqual((await rollouts.thread("t-1"))?.totals, {
      input: 200,
      cached: 190,
      output: 9,
    });
    assert.equal(await rollouts.thread("t-3"), null);
    assert.equal(await modifiedAt(path.join(home, "gone.jsonl")), null);
    assert.ok(((await modifiedAt(older)) ?? 0) > AT);
  });

  it("counts the tokens of a run between those of its thread before and after it", () => {
    assert.deepEqual(
      tokensBetween(
        { input: 100, cached: 90, output: 5 },
        { input: 300, cached: 250, output: 9 },
      ),
      { input: 200, cached: 160, output: 4 },
    );
    assert.equal(
      tokensBetween(
        { input: 100, cached: 90, output: 5 },
        { input: 50, cached: 40, output: 9 },
      ),
      null,
    );
    assert.equal(tokensBetween(null, { input: 1, cached: 0, output: 1 }), null);
    assert.equal(tokensBetween({ input: 1, cached: 0, output: 1 }, null), null);
  });
});

/** A run of Codex that starts or goes on with thread-9 and ends its turn. */
function codexRun(): AgentProcess {
  return {
    stdin: { end: () => {} },
    stdout: (async function* () {
      yield `${JSON.stringify({ type: "thread.started", thread_id: "thread-9" })}\n`;
      yield `${JSON.stringify({ type: "turn.completed" })}\n`;
    })(),
    stderr: (async function* () {})(),
    on: (event: string, listener: (code: number) => void) => {
      if (event === "close") {
        setImmediate(() => listener(0));
      }
    },
    kill: () => {},
  } as unknown as AgentProcess;
}

describe("what Codex costs in the chat", () => {
  const limits = (used: number): AgentLimits => ({
    agent: "codex",
    at: used,
    windows: [{ minutes: 300, used, resets: null }],
  });
  /** Rollouts that tell what each read gives, one after the other. */
  function told(
    latest: AgentLimits | null,
    reads: ({ totals: TokenCount | null; limits: AgentLimits | null } | null)[],
  ) {
    const asked: string[] = [];
    return {
      asked,
      rollouts: {
        latest: async () => latest,
        thread: async (thread: string) => {
          asked.push(thread);
          return reads.shift() ?? null;
        },
      },
    };
  }
  const ask = async (
    session: string | null,
    rollouts: ReturnType<typeof told>["rollouts"],
  ) => {
    const events: ChatEvent[] = [];
    for await (const event of askCodex(
      () => codexRun(),
      "Draw",
      { url: "http://x/mcp", session, model: "", images: [] },
      textOf("en"),
      undefined,
      undefined,
      rollouts,
    )) {
      events.push(event);
    }
    return events.filter(
      (event) => event.type === "usage" || event.type === "limits",
    );
  };

  it("says the limits before a new thread, and after it its tokens from nothing and the limits then", async () => {
    const { asked, rollouts } = told(limits(10), [
      { totals: { input: 100, cached: 60, output: 5 }, limits: limits(12) },
    ]);
    assert.deepEqual(await ask(null, rollouts), [
      { type: "limits", limits: limits(10), start: true },
      {
        type: "usage",
        tokens: { input: 100, cached: 60, output: 5 },
        usd: null,
      },
      { type: "limits", limits: limits(12) },
    ]);
    assert.deepEqual(asked, ["thread-9"]);
  });

  it("counts the tokens of a thread that it goes on with from those it had", async () => {
    const { asked, rollouts } = told(null, [
      { totals: { input: 100, cached: 60, output: 5 }, limits: null },
      { totals: { input: 250, cached: 200, output: 9 }, limits: null },
    ]);
    assert.deepEqual(await ask("thread-9", rollouts), [
      {
        type: "usage",
        tokens: { input: 150, cached: 140, output: 4 },
        usd: null,
      },
    ]);
    assert.deepEqual(asked, ["thread-9", "thread-9"]);
  });

  it("doesn't know the tokens where the file of the thread was missing before, and says nothing where it is missing after", async () => {
    const missing = told(null, [
      null,
      { totals: { input: 1, cached: 0, output: 1 }, limits: null },
    ]);
    assert.deepEqual(await ask("thread-9", missing.rollouts), [
      { type: "usage", tokens: null, usd: null },
    ]);
    assert.deepEqual(await ask(null, told(null, []).rollouts), []);
  });
});
