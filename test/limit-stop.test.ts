import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  type AgentLimits,
  FIVE_HOURS,
  type LimitWindow,
  WEEK,
} from "../src/shared/agent-usage.ts";
import {
  type ChatEntry,
  type ChatLog,
  entryFrom,
  withoutResume,
} from "../src/shared/chat-log.ts";
import { createDocument } from "../src/shared/document/model.ts";
import {
  drawingState,
  goOnText,
  hasQuota,
  LOW_LEFT,
  limitAtEnd,
  limitHitIn,
  limitNote,
  limitStopFrom,
  lowWindow,
  MAX_PROGRESS_ITEM,
  MAX_PROGRESS_ITEMS,
  MAX_STEPS,
  progressFrom,
  RESUME_MARGIN,
  resumeTime,
  stepNames,
  stoppedTask,
  warnKey,
  warnsOf,
} from "../src/shared/limit-stop.ts";

const NOW = Date.UTC(2026, 11, 19, 12, 0);
const HOUR = 3_600_000;

const limits = (...windows: LimitWindow[]): AgentLimits => ({
  agent: "claude",
  at: NOW,
  windows,
});

const user = (prompt: string, steered = false): ChatEntry => ({
  type: "user",
  prompt,
  chips: [],
  ...(steered ? { steered: true as const } : {}),
});

describe("the limits that run short", () => {
  it("names the window with the least left below the threshold, none that started anew", () => {
    const hours = { minutes: FIVE_HOURS, used: 93, resets: NOW + HOUR };
    const week = { minutes: WEEK, used: 96.5, resets: NOW + 50 * HOUR };
    assert.equal(lowWindow(undefined, NOW), null);
    assert.equal(
      lowWindow(limits({ ...hours, used: 50 }), NOW),
      null,
      "half is left",
    );
    assert.equal(lowWindow(limits(hours), NOW), hours);
    assert.equal(lowWindow(limits(hours, week), NOW), week);
    assert.equal(lowWindow(limits(week, hours), NOW), week);
    // A window whose time came is all there again.
    assert.equal(lowWindow(limits({ ...hours, resets: NOW - 1 }), NOW), null);
    // Another threshold, as a test may give.
    assert.equal(lowWindow(limits(hours), NOW, 5), null);
    assert.equal(LOW_LEFT, 10);
  });

  it("warns of each window once, until it starts anew", () => {
    const window = { minutes: FIVE_HOURS, used: 95, resets: NOW + HOUR };
    const warned = new Map<string, number | null>();
    assert.equal(warnsOf(warned, "claude", window), true);
    warned.set(warnKey("claude", window), window.resets);
    assert.equal(warnKey("claude", window), "claude:300");
    // The same window, its reset a minute off, as the next report may say it.
    assert.equal(
      warnsOf(warned, "claude", { ...window, resets: NOW + HOUR + 60_000 }),
      false,
    );
    // The next window of five hours.
    assert.equal(
      warnsOf(warned, "claude", { ...window, resets: NOW + 6 * HOUR }),
      true,
    );
    assert.equal(warnsOf(warned, "codex", window), true);
    // Without a time of either, it stays the one warned of.
    assert.equal(warnsOf(warned, "claude", { ...window, resets: null }), false);
    warned.set("claude:300", null);
    assert.equal(warnsOf(warned, "claude", window), false);
  });

  it("tells the agent how much is left, until when, and to keep its state", () => {
    const note = limitNote(
      { minutes: FIVE_HOURS, used: 92.4, resets: NOW + 25 * 60_000 },
      NOW,
    );
    assert.match(note, /only 8 % of the 5-hour limit/);
    assert.match(note, /starts anew in about 25 min\./);
    assert.match(note, /keep a checkpoint now/);
    assert.match(note, /note_progress/);
    assert.match(
      limitNote({ minutes: WEEK, used: 97, resets: NOW + 26 * HOUR + 1 }, NOW),
      /3 % of the weekly limit of the user's plan is left, which starts anew in about 26 h 0 min\./,
    );
    // No time where the agent told none, or one that passed.
    assert.match(
      limitNote({ minutes: 60, used: 99, resets: null }, NOW),
      /1 % of the 60-minute limit of the user's plan is left\. /,
    );
    assert.match(
      limitNote({ minutes: 60, used: 99, resets: NOW - 1 }, NOW),
      /100 % of the 60-minute limit of the user's plan is left\. /,
    );
  });
});

describe("a stop at a limit", () => {
  it("is what Claude Code and Codex say of one, with when it starts anew", () => {
    assert.deepEqual(
      limitHitIn("You've hit your session limit · resets 3pm", NOW),
      { resets: null },
    );
    assert.deepEqual(limitHitIn("You’ve hit your weekly limit.", NOW), {
      resets: null,
    });
    // Claude Code of before, the time after a bar.
    assert.deepEqual(
      limitHitIn("Claude AI usage limit reached|1797000000", NOW),
      { resets: 1_797_000_000_000 },
    );
    assert.deepEqual(limitHitIn("You've reached your Fable limit.", NOW), {
      resets: null,
    });
    // Codex: in hours and minutes, or at a time of the day, maybe with its date.
    assert.deepEqual(
      limitHitIn(
        "You've hit your usage limit. Upgrade to Pro (https://chatgpt.com/explore/pro). Try again in 2 hours 5 minutes.",
        NOW,
      ),
      { resets: NOW + 2 * HOUR + 5 * 60_000 },
    );
    assert.deepEqual(
      limitHitIn("You've hit your usage limit. Try again in 30 seconds.", NOW),
      { resets: NOW + 30_000 },
    );
    const local = new Date(NOW);
    const later = new Date(local);
    later.setHours(local.getHours() + 2, 15, 0, 0);
    const hours = later.getHours();
    const clock = `${hours % 12 === 0 ? 12 : hours % 12}:15 ${hours >= 12 ? "PM" : "AM"}`;
    assert.deepEqual(
      limitHitIn(`You've hit your usage limit. Try again at ${clock}.`, NOW),
      { resets: later.getTime() },
    );
    // A time of the day that passed is tomorrow's.
    const earlier = new Date(local);
    earlier.setHours(local.getHours() - 1, 0, 0, 0);
    const before = earlier.getHours();
    assert.deepEqual(
      limitHitIn(
        `You've hit your usage limit. Try again at ${before % 12 === 0 ? 12 : before % 12}:00 ${before >= 12 ? "pm" : "am"}.`,
        NOW,
      ),
      { resets: earlier.getTime() + 24 * HOUR },
    );
    assert.deepEqual(
      limitHitIn(
        "You've hit your usage limit for gpt-6. Try again at Dec 24th, 2026 9:05 AM.",
        NOW,
      ),
      { resets: new Date(2026, 11, 24, 9, 5).getTime() },
    );
    assert.deepEqual(
      limitHitIn(
        "You've hit your usage limit. Try again at Xyz 24th, 2026 9:05 AM.",
        NOW,
      ),
      { resets: null },
    );
    assert.deepEqual(
      limitHitIn("You've hit your usage limit. Try again later.", NOW),
      { resets: null },
    );
    assert.equal(limitHitIn("Request rejected (429)", NOW), null);
    assert.equal(limitHitIn("Done.", NOW), null);
  });

  it("takes a time of the next day by the clock, also where the clocks change that night", () => {
    // Half past eleven at night before each day of a year: ten in the morning after is
    // ten by the clock wherever the test runs, 9.5, 10.5 or 11.5 hours later.
    for (let day = 0; day < 366; day += 1) {
      const now = new Date(2027, 0, 1 + day, 23, 30).getTime();
      assert.deepEqual(
        limitHitIn("You've hit your usage limit. Try again at 10:00 am.", now),
        { resets: new Date(2027, 0, 2 + day, 10, 0).getTime() },
      );
    }
  });

  it("goes on a little after the reset, or after the window that is used up", () => {
    assert.equal(
      resumeTime(NOW + HOUR, undefined, NOW),
      NOW + HOUR + RESUME_MARGIN,
    );
    // A time that passed: a little after now, never at once again and again.
    assert.equal(resumeTime(NOW - HOUR, undefined, NOW), NOW + RESUME_MARGIN);
    const full = limits(
      { minutes: FIVE_HOURS, used: 100, resets: NOW + HOUR },
      { minutes: WEEK, used: 100, resets: NOW + 30 * HOUR },
    );
    assert.equal(resumeTime(null, full, NOW), NOW + 30 * HOUR + RESUME_MARGIN);
    assert.equal(
      resumeTime(
        null,
        limits(
          { minutes: FIVE_HOURS, used: 100, resets: NOW - 1 },
          { minutes: WEEK, used: 100, resets: null },
          { minutes: 60, used: 40, resets: NOW + HOUR },
        ),
        NOW,
      ),
      null,
    );
    assert.equal(resumeTime(null, undefined, NOW), null);
  });

  it("knows whether an agent has quota left", () => {
    assert.equal(hasQuota(undefined, NOW), true);
    assert.equal(
      hasQuota(limits({ minutes: WEEK, used: 99, resets: null }), NOW),
      true,
    );
    assert.equal(
      hasQuota(limits({ minutes: WEEK, used: 100, resets: NOW + 1 }), NOW),
      false,
    );
    assert.equal(
      hasQuota(limits({ minutes: WEEK, used: 100, resets: NOW }), NOW),
      true,
    );
  });

  it("is read leniently, as the chat keeps it", () => {
    assert.equal(limitStopFrom(null), null);
    assert.equal(limitStopFrom({ agent: "gemini" }), null);
    assert.deepEqual(
      limitStopFrom({
        agent: "claude",
        resets: NOW,
        resume: true,
        steps: ["  Add a box  ", "", 4, "x".repeat(100)],
        other: "codex",
      }),
      {
        agent: "claude",
        resets: NOW,
        resume: true,
        steps: ["Add a box", "x".repeat(80)],
        other: "codex",
      },
    );
    // No time: it can't go on by itself; the other agent isn't itself.
    assert.deepEqual(
      limitStopFrom({
        agent: "codex",
        resets: -5,
        resume: true,
        steps: "Add",
        other: "codex",
      }),
      { agent: "codex", resets: null, resume: false },
    );
    assert.deepEqual(
      limitStopFrom({ agent: "codex", resets: 1.5, other: "gemini" }),
      { agent: "codex", resets: null, resume: false },
    );
    assert.equal(
      stepNames(Array.from({ length: 40 }, (_, at) => `Step ${at}`)).length,
      MAX_STEPS,
    );
    assert.deepEqual(
      entryFrom({ type: "limit", agent: "claude", resets: NOW, resume: true }),
      { type: "limit", agent: "claude", resets: NOW, resume: true },
    );
    assert.equal(entryFrom({ type: "limit", agent: "nobody" }), null);
  });

  it("is the one that the chat ends with, until the user writes", () => {
    const stop: ChatEntry = {
      type: "limit",
      agent: "claude",
      resets: NOW,
      resume: true,
    };
    assert.equal(limitAtEnd([]), -1);
    assert.equal(
      limitAtEnd([user("Draw"), stop, { type: "note", text: "" }]),
      1,
    );
    assert.equal(limitAtEnd([stop, user("Go on")]), -1);
    assert.equal(limitAtEnd([user("Draw")]), -1);
    // Cancelled, it no longer goes on by itself.
    const log: ChatLog = { session: null, entries: [user("Draw"), stop] };
    assert.deepEqual(withoutResume(log, 1).entries[1], {
      ...stop,
      resume: false,
    });
    const cancelled = withoutResume(log, 1);
    assert.equal(withoutResume(cancelled, 1), cancelled);
    assert.equal(withoutResume(log, -1), log);
    assert.equal(withoutResume(log, 0), log);
  });
});

describe("where a stopped task stands", () => {
  it("is read leniently from a note of the agent", () => {
    assert.equal(progressFrom(null), null);
    assert.equal(progressFrom({ done: "all", left: [] }), null);
    assert.deepEqual(
      progressFrom({
        done: [" The box ", 3, ""],
        left: ["x".repeat(300), ...Array.from({ length: 30 }, () => "Lid")],
      }),
      {
        done: ["The box"],
        left: [
          "x".repeat(MAX_PROGRESS_ITEM),
          ...Array.from({ length: MAX_PROGRESS_ITEMS - 1 }, () => "Lid"),
        ],
      },
    );
    assert.deepEqual(entryFrom({ type: "progress", done: [], left: ["Lid"] }), {
      type: "progress",
      done: [],
      left: ["Lid"],
    });
    assert.equal(entryFrom({ type: "progress" }), null);
  });

  it("takes its last note and its steps, back over each time it went on, never from a task before", () => {
    const entries: ChatEntry[] = [
      user("An older task"),
      { type: "progress", done: [], left: ["Old"] },
      user("Build a box with a lid"),
      { type: "progress", done: ["Box"], left: ["Lid", "Hinge"] },
      user("Make it red", true),
      {
        type: "limit",
        agent: "claude",
        resets: NOW,
        resume: true,
        steps: ["Add a box"],
      },
      { type: "note", text: "Pictures came" },
      user("Go on with the task."),
      { type: "text", text: "Going on" },
      {
        type: "limit",
        agent: "claude",
        resets: NOW,
        resume: true,
        steps: ["Add a lid"],
      },
    ];
    assert.deepEqual(stoppedTask(entries, 9), {
      progress: { done: ["Box"], left: ["Lid", "Hinge"] },
      steps: ["Add a box", "Add a lid"],
    });
    // A stop without a note or steps of a task of its own.
    assert.deepEqual(
      stoppedTask(
        [
          ...entries.slice(0, 2),
          user("New"),
          { type: "limit", agent: "codex", resets: null, resume: false },
        ],
        3,
      ),
      { progress: null, steps: [] },
    );
    // A chat that starts with the stopped task.
    assert.deepEqual(
      stoppedTask(
        [
          user("Draw"),
          { type: "limit", agent: "codex", resets: null, resume: false },
        ],
        1,
      ),
      { progress: null, steps: [] },
    );
  });

  it("says the drawing as it is in a line", () => {
    const document = createDocument();
    assert.equal(
      drawingState(document, []),
      `The drawing now: 0 object(s) on ${document.layers.length} layer(s) (${document.layers.map((layer) => layer.name).join(", ")}), 1 plate(s).`,
    );
    const many = {
      ...document,
      plates: 2,
      layers: Array.from({ length: 10 }, (_, at) => ({
        ...(document.layers[0] as (typeof document.layers)[number]),
        id: `layer-${at}`,
        name: `L${at}`,
      })),
    };
    assert.equal(
      drawingState(many, [{ name: "before limit" }, { name: "lid" }]),
      "The drawing now: 0 object(s) on 10 layer(s) (L0, L1, L2, L3, L4, L5, L6, L7, …), 2 plate(s); checkpoints: before limit, lid.",
    );
  });

  it("tells the same agent to go on, and the other one what it takes over", () => {
    const entries: ChatEntry[] = [
      user("Build a box with a lid"),
      { type: "progress", done: ["Box"], left: ["Lid", "Hinge"] },
      {
        type: "limit",
        agent: "claude",
        resets: NOW,
        resume: true,
        steps: ["Add a box", "Add a lid"],
      },
    ];
    const same = goOnText(entries, 2, "claude", "The drawing now: …");
    assert.match(same, /^Your work on the task stopped at a limit/);
    assert.match(same, /Still left, as noted:\n- Lid\n- Hinge/);
    assert.doesNotMatch(same, /The drawing now/);
    assert.match(same, /\n\nThe user's message:\n$/);
    const other = goOnText(
      entries,
      2,
      "codex",
      "The drawing now: 2 object(s).",
    );
    assert.match(other, /^Claude Code worked on the task of the chat above/);
    assert.match(
      other,
      /The steps it made in the drawing: Add a box; Add a lid\.\nDone, as noted: Box\.\nStill left, as noted:\n- Lid\n- Hinge\nThe drawing now: 2 object\(s\)\.\nLook at the drawing with get_document first/,
    );
    // Codex stopped, with nothing noted.
    const bare: ChatEntry[] = [
      user("Draw"),
      { type: "progress", done: [], left: [] },
      { type: "limit", agent: "codex", resets: null, resume: false },
    ];
    const taken = goOnText(bare, 2, "claude", "The drawing now: 0 object(s).");
    assert.match(taken, /^Codex worked on the task/);
    assert.doesNotMatch(taken, /steps it made|as noted/);
    assert.doesNotMatch(goOnText(bare, 2, "codex", ""), /Still left/);
  });
});
