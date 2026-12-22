import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ChatEvent } from "../src/main/agents/claude.ts";
import {
  CALL_PATIENCE,
  type Clock,
  retryMessage,
  STALL_AFTER,
  watchdog,
} from "../src/main/agents/watchdog.ts";
import { chatEventHtml } from "../src/renderer/page.ts";
import { textOf } from "../src/shared/i18n.ts";

/** A turn whose events the test hands out one by one, and ends. */
function turn() {
  const waiting: ((result: IteratorResult<ChatEvent>) => void)[] = [];
  const events: AsyncIterable<ChatEvent> = {
    [Symbol.asyncIterator]: () => ({
      next: () =>
        new Promise<IteratorResult<ChatEvent>>((resolve) => {
          waiting.push(resolve);
        }),
    }),
  };
  const say = (event: ChatEvent) =>
    (waiting.shift() as (result: IteratorResult<ChatEvent>) => void)({
      value: event,
      done: false,
    });
  const end = () =>
    (waiting.shift() as (result: IteratorResult<ChatEvent>) => void)({
      value: undefined,
      done: true,
    });
  return { events, say, end };
}

/** A clock whose timers run when the test says, and what it set and cleared. */
function clock() {
  const timers = new Map<number, () => void>();
  const waits: number[] = [];
  let count = 0;
  const cleared: unknown[] = [];
  const fake: Clock = {
    set: (run, ms) => {
      waits.push(ms);
      count += 1;
      timers.set(count, run);
      return count;
    },
    clear: (timer) => {
      cleared.push(timer);
      timers.delete(timer as number);
    },
  };
  const ring = () => {
    const [id, run] = [...timers][0] as [number, () => void];
    timers.delete(id);
    run();
  };
  return { fake, ring, timers, cleared, waits };
}

const tick = () => new Promise((resolve) => setImmediate(resolve));

describe("the watch over a turn that hangs", () => {
  it("says that a turn stalled after each while of silence, and passes on its events", async () => {
    const { events, say, end } = turn();
    const time = clock();
    const watched = watchdog(events, 1000, time.fake);
    const seen: unknown[] = [];
    const reading = (async () => {
      for await (const event of watched) {
        seen.push(event);
      }
    })();
    await tick();
    time.ring();
    await tick();
    time.ring();
    await tick();
    say({ type: "text", text: "Hallo" });
    await tick();
    time.ring();
    await tick();
    end();
    await reading;
    assert.deepEqual(seen, [
      { type: "stalled", seconds: 1 },
      { type: "stalled", seconds: 2 },
      { type: "text", text: "Hallo" },
      { type: "stalled", seconds: 1 },
    ]);
    assert.equal(time.timers.size, 0);
    assert.deepEqual(new Set(time.waits), new Set([1000]));
  });

  it("waits five times as long while the agent writes the call of a tool, and notices a hang there too", async () => {
    const { events, say, end } = turn();
    const time = clock();
    const seen: unknown[] = [];
    const reading = (async () => {
      for await (const event of watchdog(events, 60_000, time.fake)) {
        seen.push(event);
      }
    })();
    await tick();
    const calling = { type: "calling", id: "t1", name: "batch" } as const;
    say(calling);
    await tick();
    // The first while is long, those after it as ever.
    time.ring();
    await tick();
    time.ring();
    await tick();
    say({ type: "text", text: "Done" });
    await tick();
    assert.deepEqual(time.waits, [60_000, 300_000, 60_000, 60_000, 60_000]);
    end();
    await reading;
    assert.deepEqual(seen, [
      calling,
      { type: "stalled", seconds: 300 },
      { type: "stalled", seconds: 360 },
      { type: "text", text: "Done" },
    ]);
    // The longest that a hang goes unnoticed.
    assert.equal(STALL_AFTER * CALL_PATIENCE, 5 * 60_000);
  });

  it("waits without a word while a tool of Promptline runs", async () => {
    const { events, say, end } = turn();
    const time = clock();
    const seen: unknown[] = [];
    const reading = (async () => {
      for await (const event of watchdog(events, 1000, time.fake)) {
        seen.push(event);
      }
    })();
    await tick();
    say({ type: "tool", id: "t1", name: "nest_objects", input: {} });
    await tick();
    // No timer runs while the nesting does.
    assert.equal(time.timers.size, 0);
    say({ type: "tool-result", id: "t1", ok: true, text: "{}" });
    await tick();
    assert.equal(time.timers.size, 1);
    say({ type: "done", ok: true, text: "" });
    await tick();
    end();
    await reading;
    assert.deepEqual(
      seen.map((event) => (event as { type: string }).type),
      ["tool", "tool-result", "done"],
    );
    assert.equal(STALL_AFTER, 60_000);
  });

  it("watches with the timers of the system unless given others", async () => {
    const { events, say, end } = turn();
    const seen: unknown[] = [];
    const reading = (async () => {
      for await (const event of watchdog(events, 5)) {
        seen.push(event);
      }
    })();
    await new Promise((resolve) => setTimeout(resolve, 30));
    say({ type: "text", text: "Da" });
    await tick();
    end();
    await reading;
    assert.deepEqual(seen[0], { type: "stalled", seconds: 0 });
    assert.deepEqual(seen.at(-1), { type: "text", text: "Da" });
  });

  it("sends the message again as it was, or has the agent go on from what it did", () => {
    assert.equal(retryMessage("Zeichne", false), "Zeichne");
    assert.match(
      retryMessage("Zeichne", true),
      /^Your answer to the message below stopped while you worked, after you had changed the drawing\. Read it again with get_document[^\n]+\nZeichne$/,
    );
  });

  it("shows in the chat how long it said nothing, with a try again and a stop", () => {
    assert.equal(
      chatEventHtml({ type: "stalled", seconds: 60 }, textOf("de")),
      '<li class="stall-row" role="status"><span>Keine Antwort seit 60 s.</span><button type="button" class="stall-retry">Erneut versuchen</button><button type="button" class="stall-stop">Abbrechen</button></li>',
    );
  });
});
