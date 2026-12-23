import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  type AgentProcess,
  type ChatEvent,
  ClaudeChat,
  type ClaudeTurn,
  claudeTokens,
  costSoFar,
  parseClaudeLine,
  usageAnswer,
} from "../src/main/agents/claude.ts";
import { FIVE_HOURS, WEEK } from "../src/shared/agent-usage.ts";

const line = (event: object) => JSON.stringify(event);
const NOW = 1_797_000_000_000;
const TURN: ClaudeTurn = {
  command: "claude",
  configFile: "mcp.json",
  session: null,
  read: false,
  model: "",
  effort: "medium",
};

/** The answer of Claude Code to get_usage, with the week used so much, as Claude Code 2.1 writes it. */
function usageLine(id: string, week: number | null = 1.5): string {
  return line({
    type: "control_response",
    response: {
      subtype: "success",
      request_id: id,
      response: {
        session: { total_cost_usd: 0 },
        subscription_type: "max",
        rate_limits_available: true,
        rate_limits: {
          five_hour: null,
          seven_day:
            week === null
              ? null
              : {
                  utilization: Math.round(week),
                  utilization_precise: week,
                  resets_at: "2026-12-26T18:00:00+00:00",
                },
        },
      },
    },
  });
}

/** A result of a turn of Claude Code with what its session cost so far. */
function result(total: number | null, input = 10): string {
  return line({
    type: "result",
    subtype: "success",
    result: "ok",
    ...(total === null ? {} : { total_cost_usd: total }),
    usage: {
      input_tokens: input,
      cache_creation_input_tokens: 100,
      cache_read_input_tokens: 1000,
      output_tokens: 50,
    },
  });
}

/**
 * A fake of a process of Claude Code that stays: each line on its stdin gets the lines
 * that `answer` gives for it, until it ends, and `say` lets it write one by itself.
 */
function liveProcess(answer: (row: Record<string, unknown>) => string[]): {
  child: AgentProcess;
  written: Record<string, unknown>[];
  end: () => void;
  say: (row: string) => void;
} {
  const written: Record<string, unknown>[] = [];
  const queue: string[] = [];
  const closing: ((code: number | null) => void)[] = [];
  let wake: (() => void) | null = null;
  let over = false;
  const end = () => {
    over = true;
    wake?.();
    for (const listener of closing) {
      setImmediate(() => listener(0));
    }
  };
  async function* stdout(): AsyncGenerator<string> {
    for (;;) {
      while (queue.length > 0) {
        yield queue.shift() as string;
      }
      if (over) {
        return;
      }
      await new Promise<void>((resolve) => {
        wake = resolve;
      });
      wake = null;
    }
  }
  const child = {
    kill: end,
    stdin: {
      write: (text: string) => {
        const row = JSON.parse(text) as Record<string, unknown>;
        written.push(row);
        if (!over) {
          queue.push(...answer(row).map((each) => `${each}\n`));
        }
        wake?.();
        return true;
      },
      end,
    },
    stdout: stdout(),
    stderr: (async function* () {})(),
    on: (event: string, listener: (code: number | null) => void) => {
      if (event === "close") {
        closing.push(listener);
      }
      return child;
    },
  };
  const say = (row: string) => {
    queue.push(`${row}\n`);
    wake?.();
  };
  return { child: child as unknown as AgentProcess, written, end, say };
}

/** The id of a request for the usage that a row of the input is. */
function usageRequest(row: Record<string, unknown>): string | null {
  const request = row.request as { subtype?: string } | undefined;
  return row.type === "control_request" && request?.subtype === "get_usage"
    ? (row.request_id as string)
    : null;
}

async function collect(
  events: AsyncIterable<ChatEvent>,
  each: (event: ChatEvent) => Promise<void> | void = () => {},
): Promise<ChatEvent[]> {
  const all: ChatEvent[] = [];
  for await (const event of events) {
    all.push(event);
    await each(event);
  }
  return all;
}

describe("what Claude Code tells of its cost and the limits", () => {
  it("reads the tokens and the cost of a result, which it says before the end", () => {
    assert.deepEqual(parseClaudeLine(result(0.5)), [
      {
        type: "usage",
        tokens: { input: 1110, cached: 1000, output: 50 },
        usd: null,
      },
      { type: "done", ok: true, text: "ok" },
    ]);
    // The cost alone.
    assert.deepEqual(
      parseClaudeLine(line({ type: "result", total_cost_usd: 1 }))[0],
      { type: "usage", tokens: null, usd: null },
    );
    assert.deepEqual(claudeTokens({ input_tokens: 5, output_tokens: 2 }), {
      input: 5,
      cached: 0,
      output: 2,
    });
    assert.equal(claudeTokens({ input_tokens: 5 }), null);
    assert.equal(claudeTokens(null), null);
    assert.equal(costSoFar(result(0.25)), 0.25);
    assert.equal(costSoFar(result(null)), null);
    assert.equal(costSoFar(line({ type: "assistant" })), null);
    assert.equal(costSoFar("not json"), null);
  });

  it("reads the limits of the plan in a limit of the stream, in percent", () => {
    assert.deepEqual(
      parseClaudeLine(
        line({
          type: "rate_limit_event",
          rate_limit_info: {
            status: "allowed",
            resetsAt: 1_798_308_000,
            rateLimitType: "seven_day",
            unifiedWindows: {
              five_hour: { utilization: 0.42, resetsAt: 1_797_000_000 },
              seven_day: { utilization: 0.013, resetsAt: 1_798_308_000 },
            },
          },
        }),
        NOW,
      ),
      [
        {
          type: "limits",
          limits: {
            agent: "claude",
            at: NOW,
            windows: [
              { minutes: FIVE_HOURS, used: 42, resets: 1_797_000_000_000 },
              { minutes: WEEK, used: 1.3, resets: 1_798_308_000_000 },
            ],
          },
        },
      ],
    );
    // Without the windows together, the one it names, maybe without its reset.
    assert.deepEqual(
      parseClaudeLine(
        line({
          type: "rate_limit_event",
          rate_limit_info: { rateLimitType: "five_hour", utilization: 0.9 },
        }),
        NOW,
      ),
      [
        {
          type: "limits",
          limits: {
            agent: "claude",
            at: NOW,
            windows: [{ minutes: FIVE_HOURS, used: 90, resets: null }],
          },
        },
      ],
    );
  });

  it("reads that a limit of the plan stopped it, with when it starts anew", () => {
    // Rejected, with no usage beyond the plan: the window used up, and the stop.
    assert.deepEqual(
      parseClaudeLine(
        line({
          type: "rate_limit_event",
          rate_limit_info: {
            status: "rejected",
            resetsAt: 1_797_010_000,
            rateLimitType: "five_hour",
            isUsingOverage: false,
            overageStatus: "rejected",
          },
        }),
        NOW,
      ),
      [
        {
          type: "limits",
          limits: {
            agent: "claude",
            at: NOW,
            windows: [
              { minutes: FIVE_HOURS, used: 100, resets: 1_797_010_000_000 },
            ],
          },
        },
        { type: "limit-hit", resets: 1_797_010_000_000 },
      ],
    );
    // Without a time, and of a window that the chat doesn't show.
    assert.deepEqual(
      parseClaudeLine(
        line({
          type: "rate_limit_event",
          rate_limit_info: {
            status: "rejected",
            rateLimitType: "seven_day_opus",
          },
        }),
        NOW,
      ),
      [{ type: "limit-hit", resets: null }],
    );
    // Usage beyond the plan goes on in its place: no stop.
    for (const info of [
      { status: "rejected", rateLimitType: "five_hour", isUsingOverage: true },
      { status: "rejected", overageStatus: "allowed" },
      { status: "allowed_warning", rateLimitType: "five_hour" },
    ]) {
      assert.equal(
        parseClaudeLine(
          line({ type: "rate_limit_event", rate_limit_info: info }),
          NOW,
        ).some((event) => event.type === "limit-hit"),
        false,
      );
    }
    assert.deepEqual(parseClaudeLine(line({ type: "rate_limit_event" })), []);
    // Its own message of the stop, and the result that ends the turn with it.
    assert.deepEqual(
      parseClaudeLine(
        line({
          type: "assistant",
          error: "rate_limit",
          message: {
            content: [
              {
                type: "text",
                text: "You've hit your session limit · resets 3pm",
              },
            ],
          },
        }),
        NOW,
      ),
      [
        { type: "text", text: "You've hit your session limit · resets 3pm" },
        { type: "limit-hit", resets: null },
      ],
    );
    // A request that the server turned down for a moment is no limit of the plan.
    assert.deepEqual(
      parseClaudeLine(
        line({
          type: "assistant",
          error: "rate_limit",
          message: { content: [{ type: "text", text: "API Error: 429" }] },
        }),
        NOW,
      ),
      [{ type: "text", text: "API Error: 429" }],
    );
    assert.deepEqual(
      parseClaudeLine(
        line({
          type: "result",
          subtype: "success",
          is_error: true,
          result: "Claude AI usage limit reached|1797020000",
        }),
        NOW,
      ),
      [
        { type: "limit-hit", resets: 1_797_020_000_000 },
        {
          type: "done",
          ok: false,
          text: "Claude AI usage limit reached|1797020000",
        },
      ],
    );
    assert.deepEqual(
      parseClaudeLine(
        line({
          type: "result",
          subtype: "success",
          is_error: true,
          result: "You've hit your weekly limit",
          usage: { input_tokens: 10, output_tokens: 0 },
        }),
        NOW,
      ).map((event) => event.type),
      ["usage", "limit-hit", "done"],
    );
    // A turn that ended well says nothing of a limit, whatever it wrote.
    assert.deepEqual(
      parseClaudeLine(
        line({
          type: "result",
          subtype: "success",
          result: "You've hit your session limit, the user said",
        }),
        NOW,
      ),
      [
        {
          type: "done",
          ok: true,
          text: "You've hit your session limit, the user said",
        },
      ],
    );
  });

  it("reads its answer to get_usage, the finer share first, and nothing of other lines", () => {
    assert.deepEqual(usageAnswer(usageLine("usage-1"), NOW), {
      id: "usage-1",
      limits: {
        agent: "claude",
        at: NOW,
        windows: [
          {
            minutes: WEEK,
            used: 1.5,
            resets: Date.parse("2026-12-26T18:00:00Z"),
          },
        ],
        plan: "max",
      },
    });
    assert.deepEqual(
      usageAnswer(
        line({
          type: "control_response",
          response: {
            request_id: "usage-2",
            response: {
              rate_limits: {
                five_hour: { utilization: 7, resets_at: "soon" },
              },
            },
          },
        }),
        NOW,
      ),
      {
        id: "usage-2",
        limits: {
          agent: "claude",
          at: NOW,
          windows: [{ minutes: FIVE_HOURS, used: 7, resets: null }],
        },
      },
    );
    // An answer without limits, as from a plan without them or an older Claude Code.
    assert.deepEqual(
      usageAnswer(
        line({
          type: "control_response",
          response: { subtype: "error", request_id: "usage-3" },
        }),
      ),
      { id: "usage-3", limits: null },
    );
    assert.equal(
      usageAnswer(
        line({
          type: "control_response",
          response: { subtype: "success", request_id: "model-1" },
        }),
      ),
      null,
    );
    assert.equal(usageAnswer(line({ type: "control_response" })), null);
    assert.equal(usageAnswer(line({ type: "result" })), null);
    assert.equal(usageAnswer("not json"), null);
    // What only speaks of such an id is no answer either.
    assert.equal(usageAnswer("not json of usage-1"), null);
    assert.equal(
      usageAnswer(line({ type: "assistant", text: "usage-1" })),
      null,
    );
    assert.equal(
      usageAnswer(
        line({
          type: "control_response",
          response: { request_id: "model-1", error: "no usage-1" },
        }),
      ),
      null,
    );
  });
});

describe("the chat with Claude Code, with the limits of the plan", () => {
  it("asks for the limits before each message and after its result, and counts the dollars of each turn", async () => {
    const totals = [0.1, 0.25, 0.05];
    const { child, written } = liveProcess((row) => {
      const id = usageRequest(row);
      if (id) {
        return [usageLine(id, 1 + written.length / 10)];
      }
      return [
        line({ type: "system", subtype: "init", session_id: "s-1" }),
        result(totals.shift() ?? null),
      ];
    });
    const chat = new ClaudeChat(() => child, 20, true);
    const first = await collect(chat.turn("Draw", TURN));
    assert.deepEqual(
      first.map((event) =>
        event.type === "limits"
          ? `limits${event.start ? " start" : ""}`
          : event.type,
      ),
      ["limits start", "session", "usage", "done", "limits"],
    );
    assert.deepEqual(
      written.map((row) => usageRequest(row) ?? row.type),
      ["usage-1", "user", "usage-2"],
    );
    const usd = (events: ChatEvent[]) =>
      events.flatMap((event) => (event.type === "usage" ? [event.usd] : []));
    // A session that the process started costs from nothing.
    assert.deepEqual(usd(first), [0.1]);
    const second = await collect(
      chat.turn("More", { ...TURN, session: "s-1" }),
    );
    assert.equal(usd(second)[0]?.toFixed(2), "0.15");
    // After a reset of its total, as by /clear, all of it.
    const third = await collect(chat.turn("Less", { ...TURN, session: "s-1" }));
    assert.deepEqual(usd(third), [0.05]);
  });

  it("doesn't know the dollars of the first turn of a session that it goes on with, or of a result without them", async () => {
    const totals = [3, 3.5, null];
    const { child } = liveProcess((row) =>
      usageRequest(row)
        ? []
        : [
            line({ type: "system", subtype: "init", session_id: "old" }),
            result(totals.shift() as number | null),
          ],
    );
    const chat = new ClaudeChat(() => child, 5, true);
    const turn = { ...TURN, session: "old" };
    const usd = async () =>
      (await collect(chat.turn("x", turn))).flatMap((event) =>
        event.type === "usage" ? [event.usd] : [],
      );
    assert.deepEqual(await usd(), [null]);
    assert.deepEqual(await usd(), [0.5]);
    assert.deepEqual(await usd(), [null]);
  });

  it("doesn't count the dollars of a result before its session", async () => {
    const { child } = liveProcess((row) =>
      usageRequest(row) ? [] : [result(1)],
    );
    const chat = new ClaudeChat(() => child, 5);
    const events = await collect(chat.turn("x", TURN));
    assert.deepEqual(
      events.map((event) => (event.type === "usage" ? event.usd : event.type)),
      [null, "done"],
    );
  });

  it("waits a moment for the limits after the result, as Claude Code asks its server for them", async () => {
    const made = liveProcess((row) => {
      const id = usageRequest(row);
      if (id === "usage-2") {
        setTimeout(() => made.say(usageLine(id, 3)), 60);
      }
      return id
        ? []
        : [
            line({ type: "system", subtype: "init", session_id: "s-1" }),
            result(0.1),
          ];
    });
    const chat = new ClaudeChat(() => made.child, 10_000, true);
    const events = await collect(chat.turn("x", TURN));
    const last = events.at(-1);
    assert.ok(last?.type === "limits");
    assert.equal(last.limits.windows[0]?.used, 3);
  });

  it("gives the next turn the limits that came too late, and the limits of the start that came after the result", async () => {
    let asked = 0;
    let messages = 0;
    const { child } = liveProcess((row) => {
      const id = usageRequest(row);
      if (id) {
        asked += 1;
        // The first answers after the result, the second not in time, the third at once.
        return asked === 3 ? [usageLine("usage-2", 4)] : [];
      }
      messages += 1;
      const turn = [
        line({ type: "system", subtype: "init", session_id: "s-1" }),
        result(0.1),
      ];
      return messages > 1
        ? turn
        : [
            ...turn,
            line({ type: "system", subtype: "post_turn_summary" }),
            usageLine("usage-1", 2),
            // An answer without limits, of an older Claude Code.
            line({
              type: "control_response",
              response: { subtype: "error", request_id: "usage-9" },
            }),
          ];
    });
    const chat = new ClaudeChat(() => child, 20, true);
    const first = await collect(chat.turn("x", TURN));
    const limits = (events: ChatEvent[]) =>
      events.flatMap((event) =>
        event.type === "limits"
          ? [[event.start === true, event.limits.windows[0]?.used]]
          : [],
      );
    // The answer of the start came after the result; that of the end, not in time.
    assert.deepEqual(limits(first), [[true, 2]]);
    // The next turn reads the late answer first, and its own then.
    const second = await collect(chat.turn("y", { ...TURN, session: "s-1" }));
    assert.deepEqual(limits(second), [[false, 4]]);
    assert.equal(second.at(-1)?.type, "done");
  });

  it("asks nothing after a turn whose process ended with it", async () => {
    for (const wait of [true, false]) {
      const made = liveProcess((row) =>
        usageRequest(row)
          ? []
          : [
              line({ type: "system", subtype: "init", session_id: "s-1" }),
              result(0.1),
            ],
      );
      const chat = new ClaudeChat(() => made.child, 1000, true);
      const events = await collect(chat.turn("x", TURN), async (event) => {
        if (event.type === "done") {
          made.end();
          // Once the app heard that it closed, or before.
          if (wait) {
            await new Promise((resolve) => setImmediate(resolve));
          }
        }
      });
      assert.equal(events.at(-1)?.type, "done");
      assert.equal(
        made.written.filter((row) => usageRequest(row)).length,
        wait ? 1 : 2,
      );
    }
  });
});
