import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type * as Electron from "electron";
import {
  CONFIRM_MAX_HEIGHT,
  CONFIRM_MIN_HEIGHT,
  CONFIRM_URL,
  CONFIRM_WIDTH,
  type ConfirmWindow,
  confirmBounds,
  SHOW_WAIT,
  windowConfirms,
  YES_WAIT,
} from "../src/main/confirm.ts";

type Listener = (...args: unknown[]) => unknown;

/** A fake window of a question, which records what the question does with it. */
function fakeWindow(id: number, load: Promise<void> = Promise.resolve()) {
  const listeners = new Map<string, Listener>();
  const state = {
    url: "",
    shown: 0,
    closed: 0,
    destroyed: false,
    sizes: [] as number[][],
  };
  const window = {
    webContents: { id },
    once: (event: string, listener: Listener) => {
      listeners.set(event, listener);
      return window;
    },
    loadURL: (url: string) => {
      state.url = url;
      return load;
    },
    show: () => {
      state.shown += 1;
    },
    // Closed, it is gone, and says so as Electron does.
    close: () => {
      state.closed += 1;
      state.destroyed = true;
      listeners.get("closed")?.();
    },
    isDestroyed: () => state.destroyed,
    setContentSize: (width: number, height: number) =>
      state.sizes.push([width, height]),
  };
  return {
    window: window as unknown as ConfirmWindow,
    state,
    listeners,
  };
}

/**
 * The questions in windows of their own, with a fake IPC, fake windows that open one
 * after the other, and a wait that runs only when the test says.
 */
function fakeConfirms(
  options: { accent?: string | null; fail?: boolean; wait?: boolean } = {},
) {
  const handlers = new Map<string, Listener>();
  const channels = new Map<string, Listener>();
  const ipc = {
    handle: (channel: string, handler: Listener) =>
      handlers.set(channel, handler),
    on: (channel: string, listener: Listener) =>
      channels.set(channel, listener),
  } as unknown as Pick<Electron.IpcMain, "handle" | "on">;
  const opened: ReturnType<typeof fakeWindow>[] = [];
  const owners: unknown[] = [];
  const waits: [() => void, number][] = [];
  const clock = { now: 1000 };
  let loads: Promise<void> = Promise.resolve();
  const confirm = windowConfirms({
    ipc,
    now: () => clock.now,
    accent: () => (options.accent === undefined ? "#ff2d55" : options.accent),
    locale: () => "de",
    open: (owner) => {
      owners.push(owner);
      if (options.fail) {
        throw new Error("No window");
      }
      const made = fakeWindow(opened.length + 10, loads);
      opened.push(made);
      return made.window;
    },
    ...(options.wait === false
      ? {}
      : { wait: (run: () => void, ms: number) => waits.push([run, ms]) }),
  });
  const event = (id: number) => ({ sender: { id } });
  const answer = (id: number, response: unknown) =>
    channels.get("confirm-answer")?.(event(id), response);
  const fit = (id: number, height: unknown) =>
    channels.get("confirm-fit")?.(event(id), height);
  return {
    confirm,
    clock,
    opened,
    owners,
    waits,
    channels,
    handlers,
    failLoads: () => {
      loads = Promise.reject(new Error("No page"));
      // Caught by the question; this keeps the rejection from counting as unhandled.
      loads.catch(() => {});
    },
    request: (id: number) => handlers.get("confirm-request")?.(event(id)),
    fit,
    answer,
    /** The user reads the question, then presses its default button. */
    yes: (id: number) => {
      fit(id, 200);
      clock.now += YES_WAIT;
      answer(id, 0);
    },
  };
}

/** A main window, without a window above it. */
const main = {
  getParentWindow: () => null,
} as unknown as Electron.BrowserWindow;

const question = {
  kind: "warning",
  message: "Measure with the red dot?",
  detail: "The head moves.",
  buttons: ["Measure", "Cancel"],
  defaultId: 0,
  cancelId: 1,
} as const;

describe("the window of a question", () => {
  it("opens across the middle of its owner, a third down", () => {
    assert.deepEqual(
      confirmBounds({ x: 100, y: 50, width: 1200, height: 800 }),
      { x: 480, y: 217, width: CONFIRM_WIDTH, height: 200 },
    );
    // As large as the words of the window under it.
    assert.deepEqual(
      confirmBounds({ x: 100, y: 50, width: 1200, height: 800 }, 1.5),
      { x: 370, y: 167, width: 660, height: 300 },
    );
    // Over a low window, at its top.
    assert.deepEqual(confirmBounds({ x: 0, y: 30, width: 400, height: 240 }), {
      x: -20,
      y: 30,
      width: CONFIRM_WIDTH,
      height: 200,
    });
  });

  it("loads the app's own page of the question, which hears only its own window", async () => {
    const fake = fakeConfirms();
    assert.deepEqual([...fake.handlers.keys()], ["confirm-request"]);
    assert.deepEqual(
      [...fake.channels.keys()],
      ["confirm-fit", "confirm-answer"],
    );
    const asked = fake.confirm(main, question);
    const [made] = fake.opened;
    assert.ok(made);
    assert.equal(made.state.url, CONFIRM_URL);
    assert.equal(CONFIRM_URL, "app://bundle/confirm.html");
    assert.deepEqual(fake.owners, [main]);
    // The page asks for the question, with the accent of the system.
    assert.deepEqual(fake.request(10), {
      ...question,
      accent: "#ff2d55",
      locale: "de",
    });
    // Another page asks nothing, and its height and answer change nothing.
    assert.equal(fake.request(99), null);
    fake.fit(99, 300);
    fake.answer(99, 0);
    assert.equal(made.state.shown, 0);
    assert.deepEqual(made.state.sizes, []);
    fake.yes(10);
    assert.equal(await asked, 0);
    assert.equal(made.state.closed, 1);
    // Answered, the window asks nothing more.
    assert.equal(fake.request(10), null);
  });

  it("gives the app's own accent where the system has none", async () => {
    const fake = fakeConfirms({ accent: null });
    const asked = fake.confirm(main, question);
    assert.deepEqual(fake.request(10), {
      ...question,
      accent: null,
      locale: "de",
    });
    fake.answer(10, 1);
    assert.equal(await asked, 1);
  });

  it("belongs to the main window when a question's window asks", async () => {
    const fake = fakeConfirms();
    const above = {
      getParentWindow: () => main,
    } as unknown as Electron.BrowserWindow;
    const asked = fake.confirm(above, question);
    assert.deepEqual(fake.owners, [main]);
    fake.yes(10);
    assert.equal(await asked, 0);
  });

  it("grows to the height of its page, within its bounds, and shows once", async () => {
    const fake = fakeConfirms();
    const asked = fake.confirm(main, question);
    const made = fake.opened[0] as ReturnType<typeof fakeWindow>;
    fake.fit(10, 233.4);
    assert.deepEqual(made.state.sizes, [[CONFIRM_WIDTH, 233]]);
    assert.equal(made.state.shown, 1);
    fake.fit(10, 50);
    fake.fit(10, 2000);
    // A height that isn't one leaves the size as it is.
    fake.fit(10, "300");
    fake.fit(10, Number.NaN);
    fake.fit(10, Number.POSITIVE_INFINITY);
    assert.deepEqual(made.state.sizes, [
      [CONFIRM_WIDTH, 233],
      [CONFIRM_WIDTH, CONFIRM_MIN_HEIGHT],
      [CONFIRM_WIDTH, CONFIRM_MAX_HEIGHT],
    ]);
    // Shown already, the wait shows it no second time.
    const wait = fake.waits[0];
    assert.equal(wait?.[1], SHOW_WAIT);
    wait?.[0]();
    assert.equal(made.state.shown, 1);
    fake.answer(10, 1);
    assert.equal(await asked, 1);
  });

  it("shows after a while where its page says no height", async () => {
    const fake = fakeConfirms();
    const asked = fake.confirm(main, question);
    const made = fake.opened[0] as ReturnType<typeof fakeWindow>;
    assert.equal(made.state.shown, 0);
    fake.waits[0]?.[0]();
    assert.equal(made.state.shown, 1);
    fake.yes(10);
    assert.equal(await asked, 0);
    // Answered before the wait ends, it never shows.
    const early = fake.confirm(main, question);
    const next = fake.opened[1] as ReturnType<typeof fakeWindow>;
    fake.answer(11, 1);
    assert.equal(await early, 1);
    fake.waits[1]?.[0]();
    assert.equal(next.state.shown, 0);
    // Gone before the wait ends, without a word yet, it doesn't show either.
    const gone = fake.confirm(main, question);
    const third = fake.opened[2] as ReturnType<typeof fakeWindow>;
    third.state.destroyed = true;
    fake.waits[2]?.[0]();
    assert.equal(third.state.shown, 0);
    third.listeners.get("closed")?.();
    assert.equal(await gone, 1);
    assert.equal(third.state.closed, 0);
  });

  it("takes a yes only once it has shown for a moment, as the user may still type to the chat", async () => {
    const fake = fakeConfirms();
    let answered: number | null | undefined;
    const asked = fake.confirm(main, question).then((response) => {
      answered = response;
    });
    const made = fake.opened[0] as ReturnType<typeof fakeWindow>;
    /** Whether a yes, given now, still leaves the question open. */
    const stays = async () => {
      fake.answer(10, question.defaultId);
      await new Promise((resolve) => setImmediate(resolve));
      return answered === undefined && made.state.closed === 0;
    };
    // Hidden yet, however long, and in the moment that it shows.
    fake.clock.now += 10_000;
    assert.equal(await stays(), true);
    fake.fit(10, 200);
    assert.equal(await stays(), true);
    fake.clock.now += YES_WAIT - 1;
    assert.equal(await stays(), true);
    // Growing later doesn't begin the moment anew.
    fake.fit(10, 240);
    fake.clock.now += 1;
    assert.equal(await stays(), false);
    await asked;
    assert.equal(answered, question.defaultId);
    // Cancel counts at once.
    const declined = fake.confirm(main, question);
    fake.fit(11, 200);
    fake.answer(11, question.cancelId);
    assert.equal(await declined, question.cancelId);
  });

  it("measures the moment by the clock of the system without one of its own", async (t) => {
    let now = 50;
    t.mock.method(performance, "now", () => now);
    const channels = new Map<string, Listener>();
    const made = fakeWindow(10);
    const asked = windowConfirms({
      ipc: {
        handle: () => undefined,
        on: (channel: string, listener: Listener) =>
          channels.set(channel, listener),
      } as unknown as Pick<Electron.IpcMain, "handle" | "on">,
      accent: () => null,
      locale: () => "en",
      open: () => made.window,
      wait: () => undefined,
    })(main, question);
    const event = { sender: { id: 10 } };
    channels.get("confirm-fit")?.(event, 200);
    channels.get("confirm-answer")?.(event, 0);
    assert.equal(made.state.closed, 0);
    now += YES_WAIT;
    channels.get("confirm-answer")?.(event, 0);
    assert.equal(await asked, 0);
  });

  it("waits by the clock of the system without a wait of its own", async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const fake = fakeConfirms({ wait: false });
    const asked = fake.confirm(main, question);
    const made = fake.opened[0] as ReturnType<typeof fakeWindow>;
    t.mock.timers.tick(SHOW_WAIT - 1);
    assert.equal(made.state.shown, 0);
    t.mock.timers.tick(1);
    assert.equal(made.state.shown, 1);
    fake.yes(10);
    assert.equal(await asked, 0);
  });

  it("counts a button that isn't there, and the window closed, as Cancel", async () => {
    const fake = fakeConfirms();
    for (const [index, wrong] of [7, 2, -1, 0.5, "0", null].entries()) {
      const asked = fake.confirm(main, question);
      fake.answer(10 + index, wrong);
      assert.equal(await asked, question.cancelId);
    }
    const closed = fake.confirm(main, question);
    const made = fake.opened.at(-1) as ReturnType<typeof fakeWindow>;
    made.state.destroyed = true;
    made.listeners.get("closed")?.();
    assert.equal(await closed, question.cancelId);
    // Gone already, it isn't closed a second time.
    assert.equal(made.state.closed, 0);
  });

  it("gives null where the window can't open or its page can't load, so that the system asks", async () => {
    const failing = fakeConfirms({ fail: true });
    assert.equal(await failing.confirm(main, question), null);
    assert.deepEqual(failing.owners, [main]);
    const fake = fakeConfirms();
    fake.failLoads();
    const asked = fake.confirm(main, question);
    assert.equal(await asked, null);
    const made = fake.opened[0] as ReturnType<typeof fakeWindow>;
    assert.equal(made.state.closed, 1);
    assert.equal(fake.request(10), null);
  });
});
