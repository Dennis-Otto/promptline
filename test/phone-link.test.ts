import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ANSWER_WITHIN,
  AppLink,
  AWAY_AFTER,
  type LinkStream,
  QUIET,
  REFUSED_AFTER,
  RETRY_AFTER,
  RUN_WITHIN,
  TAP_WITHIN,
  TRIES,
  TRY_LATER,
  tapWithin,
  WORK_WITHIN,
} from "../src/renderer/phone/link.ts";

type Heard = "open" | "beat" | "message" | "error";

/** A stream that says what the test has it say. */
class FakeStream implements LinkStream {
  readonly url: string;
  readyState = 0;
  closed = false;
  readonly #heard = new Map<string, () => void>();

  constructor(address: string) {
    this.url = `http://192.168.1.20:47323${address}`;
  }
  addEventListener(name: Heard, heard: () => void) {
    this.#heard.set(name, heard);
  }
  close() {
    this.closed = true;
  }
  say(name: Heard) {
    this.#heard.get(name)?.();
  }
}

/** A page with a clock of its own, and all that the link showed on it. */
function page() {
  let time = 1_000;
  let timers: { at: number; run: () => void }[] = [];
  const streams: FakeStream[] = [];
  const shown = {
    state: "connecting",
    away: false,
    paired: null as boolean | null,
    front: true,
    address: "/api/events",
    hellos: 0,
  };
  let answer: (status: number | Error) => void = () => {};
  const link = new AppLink({
    address: () => shown.address,
    open: (address) => {
      const stream = new FakeStream(address);
      streams.push(stream);
      return stream;
    },
    hello: () => {
      shown.hellos += 1;
      return new Promise((resolve, reject) => {
        answer = (status) =>
          typeof status === "number" ? resolve(status) : reject(status);
      });
    },
    show: (state) => {
      shown.state = state;
    },
    away: (on) => {
      shown.away = on;
    },
    paired: (on) => {
      shown.paired = on;
    },
    front: () => shown.front,
    now: () => time,
    later: (run, ms) => {
      const timer = { at: time + ms, run };
      timers.push(timer);
      return () => {
        timers = timers.filter((each) => each !== timer);
      };
    },
  });
  return {
    link,
    shown,
    streams,
    last: () => streams.at(-1) as FakeStream,
    /** The time goes on, and what is due runs in its turn. */
    pass(ms: number) {
      const end = time + ms;
      for (;;) {
        const due = timers
          .filter((timer) => timer.at <= end)
          .sort((a, b) => a.at - b.at)[0];
        if (!due) {
          break;
        }
        timers = timers.filter((timer) => timer !== due);
        time = due.at;
        due.run();
      }
      time = end;
    },
    async answers(status: number | Error) {
      answer(status);
      await new Promise((done) => setImmediate(done));
    },
  };
}

describe("the phone's link to the app", () => {
  it("shows that it hears the app, and goes on while the heartbeat comes", () => {
    const { link, shown, streams, last, pass } = page();
    link.listen();
    assert.equal(shown.state, "connecting");
    last().say("open");
    assert.deepEqual([shown.state, shown.paired], ["on", true]);
    for (let at = 0; at < 10; at += 1) {
      pass(25_000);
      last().say(at % 2 ? "beat" : "message");
    }
    assert.equal(streams.length, 1);
    assert.equal(shown.away, false);
  });

  it("listens anew once it hears nothing, and says so where nobody answers then", () => {
    const { link, shown, streams, last, pass } = page();
    link.listen();
    last().say("open");
    // The computer falls asleep: the stream stays open and says nothing more.
    pass(QUIET - 1);
    assert.equal(streams.length, 1);
    pass(1);
    assert.equal(streams.length, 2);
    assert.equal(streams[0]?.closed, true);
    assert.equal(shown.state, "connecting");
    pass(ANSWER_WITHIN);
    assert.equal(shown.state, "off");
    assert.equal(shown.away, false);
    pass(AWAY_AFTER);
    assert.equal(shown.away, true);
    // A try that nobody answers is given up for the next, at last only now and then.
    assert.equal(streams.length, 3);
    assert.equal(streams[1]?.closed, true);
    pass((TRIES - 2) * (ANSWER_WITHIN + RETRY_AFTER));
    const tries = streams.length;
    pass(TRY_LATER);
    assert.equal(streams.length, tries);
    pass(ANSWER_WITHIN);
    assert.equal(streams.length, tries + 1);
    // The computer is awake again: the note goes.
    last().say("open");
    assert.deepEqual([shown.state, shown.away], ["on", false]);
  });

  it("leaves a quiet stream while the page is behind, and listens anew as it comes to the front", () => {
    const { link, shown, streams, last, pass } = page();
    link.listen();
    last().say("open");
    link.front();
    assert.equal(streams.length, 1, "It heard the app just now.");
    shown.front = false;
    pass(QUIET * 3);
    assert.equal(streams.length, 1);
    shown.front = true;
    link.front();
    assert.equal(streams.length, 2);
    // Away as it came to the front: at once too.
    last().say("error");
    assert.equal(shown.state, "off");
    link.front();
    assert.equal(streams.length, 3);
    assert.equal(shown.state, "off", "Red until the app answers.");
    link.again();
    assert.equal(shown.state, "connecting");
    assert.equal(streams.length, 4);
  });

  it("lets the browser try again, but by the address of now, and not for ever", () => {
    const { link, shown, streams, last, pass } = page();
    link.listen();
    last().say("open");
    last().say("error");
    // The browser tries again by itself, which nobody may answer either.
    assert.equal(last().closed, false);
    pass(RETRY_AFTER);
    last().say("open");
    pass(ANSWER_WITHIN);
    assert.equal(streams.length, 1);
    assert.equal(shown.away, false, "A short break says nothing.");
    last().say("error");
    pass(RETRY_AFTER + ANSWER_WITHIN);
    assert.equal(last().closed, true);
    pass(RETRY_AFTER);
    assert.equal(streams.length, 2);
    // With another canvas than that of its address, the page tries itself.
    last().say("open");
    shown.address = "/api/events?canvas=8";
    last().say("error");
    assert.equal(last().closed, true);
    pass(RETRY_AFTER);
    assert.equal(streams.length, 3);
    assert.match(last().url, /canvas=8$/);
    for (let at = 0; at < TRIES - 1; at += 1) {
      assert.equal(last().closed, false);
      last().say("error");
    }
    assert.equal(last().closed, true);
    assert.equal(streams.length, 3);
    pass(TRY_LATER);
    assert.equal(streams.length, 4);
  });

  it("asks whether the phone is still paired where the app says no", async () => {
    const { link, shown, streams, last, pass, answers } = page();
    const refused = () => {
      last().readyState = 2;
      last().say("error");
    };
    link.listen();
    refused();
    assert.equal(shown.hellos, 1);
    await answers(401);
    assert.deepEqual([shown.state, shown.paired], ["off", false]);
    pass(TRY_LATER * 4);
    assert.equal(shown.away, false, "The app answers: it isn't away.");
    assert.equal(streams.length, 1);
    // Another no, or no answer at all: again in a moment.
    for (const status of [204, new Error("gone")]) {
      link.listen();
      const tried: number = streams.length;
      refused();
      await answers(status);
      pass(REFUSED_AFTER);
      assert.equal(streams.length, tried + 1);
    }
    // An answer about a stream that the page left meanwhile changes nothing.
    refused();
    link.listen();
    last().say("open");
    const now = streams.length;
    await answers(204);
    pass(REFUSED_AFTER);
    assert.equal(streams.length, now);
    assert.deepEqual([shown.state, shown.paired], ["on", true]);
  });
});

describe("how long a tap of the phone may take", () => {
  it("is a moment, and longer where the X1 or the window works first", () => {
    assert.equal(tapWithin("keep"), TAP_WITHIN);
    assert.equal(tapWithin("undo-answer"), TAP_WITHIN);
    assert.equal(tapWithin("run"), RUN_WITHIN);
    assert.equal(tapWithin("bed-photo"), WORK_WITHIN);
    assert.equal(tapWithin("region-edit"), WORK_WITHIN);
  });
});
