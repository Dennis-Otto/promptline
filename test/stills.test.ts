import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type * as Electron from "electron";
import {
  pageStills,
  STILL_TIMEOUT,
  STILLS_LONGEST,
  type StillsRequest,
} from "../src/main/stills.ts";
import { solidModel } from "../src/shared/solid/model.ts";
import { stillOrder, stillPlan } from "../src/shared/solid/stills.ts";
import { assembledBox } from "./solidcraft-fakes.ts";

/** A JPEG of a size, as far as its header goes. */
function jpeg(width: number, height: number): Uint8Array {
  return new Uint8Array([
    0xff,
    0xd8,
    0xff,
    0xc0,
    0x00,
    0x11,
    0x08,
    height >> 8,
    height & 0xff,
    width >> 8,
    width & 0xff,
    3,
    ...new Array(9).fill(0),
  ]);
}

/** A window whose page answers on the channels it listens to, as the tests say. */
function fakePage(open = true) {
  type Listener = (...args: unknown[]) => void;
  const sent: unknown[][] = [];
  const listeners = new Map<string, Set<Listener>>();
  const webContents = {
    isLoading: () => false,
    send: (...args: unknown[]) => sent.push(args),
  };
  const page = {
    isDestroyed: () => false,
    webContents,
  } as unknown as Electron.BrowserWindow;
  const ipc = {
    on: (channel: string, listener: Listener) => {
      const set = listeners.get(channel) ?? new Set();
      set.add(listener);
      listeners.set(channel, set);
    },
    removeListener: (channel: string, listener: Listener) =>
      listeners.get(channel)?.delete(listener),
  } as unknown as Pick<Electron.IpcMain, "on" | "removeListener">;
  const say = (channel: string, id: number, value?: unknown) => {
    for (const listener of [...(listeners.get(channel) ?? [])]) {
      listener({ sender: webContents }, id, value);
    }
  };
  return {
    window: () => (open ? page : null),
    ipc,
    sent,
    answer: (id: number, value: unknown) =>
      say("model-stills-answer", id, value),
    progress: (id: number) => say("model-stills-progress", id),
    listening: () =>
      [...listeners.values()].reduce((sum, set) => sum + set.size, 0),
  };
}

/** A request of two pictures of the box: its first two parts, then the lid lifted onto them. */
function request(): StillsRequest {
  const model = solidModel(assembledBox(), []);
  const order = stillOrder(model, ["bottom", "front", "lid"]);
  const ask = {
    parts: null,
    focus: [],
    look: null,
    pose: {},
    apart: false,
    lift: true,
  };
  return {
    model,
    plans: [
      stillPlan(model, order, { ...ask, parts: 2 }),
      stillPlan(model, order, { ...ask, focus: [3] }),
    ],
    width: 800,
    height: 600,
  };
}

describe("the 3D pictures that the window draws for render_3d", () => {
  it("waits longer than a request of the page usually does", () => {
    assert.ok(STILL_TIMEOUT >= 30_000);
    assert.ok(STILLS_LONGEST >= 5 * STILL_TIMEOUT);
  });

  it("sends the model and the plans, and takes the JPEGs and their sheet", async () => {
    const fake = fakePage();
    const asked = request();
    const drawn = pageStills(fake.ipc, fake.window)(asked);
    assert.deepEqual(fake.sent, [["model-stills", { id: 1, ...asked }]]);
    const pictures = [jpeg(800, 600), jpeg(800, 600)];
    const sheet = jpeg(400, 200);
    fake.answer(1, { pictures, sheet });
    assert.deepEqual(await drawn, { pictures, sheet });
    assert.equal(fake.listening(), 0);
  });

  it("says why it drew nothing: the page's words, no JPEGs, or too few", async () => {
    const fake = fakePage();
    const ask = pageStills(fake.ipc, fake.window);
    const refused = ask(request());
    fake.answer(1, "WebGL isn't available");
    assert.deepEqual(await refused, { unavailable: "WebGL isn't available" });
    const none = { unavailable: "the window drew no pictures of the model" };
    const odd = ask(request());
    fake.answer(2, { pictures: [new Uint8Array([1, 2])], sheet: jpeg(1, 1) });
    assert.deepEqual(await odd, none);
    const noSheet = ask(request());
    fake.answer(3, { pictures: [jpeg(1, 1), jpeg(1, 1)] });
    assert.deepEqual(await noSheet, none);
    const nothing = ask(request());
    fake.answer(4, null);
    assert.deepEqual(await nothing, none);
    const few = ask(request());
    fake.answer(5, { pictures: [jpeg(1, 1)], sheet: jpeg(1, 1) });
    assert.deepEqual(await few, none);
  });

  it("says so without the window", async () => {
    const fake = fakePage(false);
    assert.deepEqual(await pageStills(fake.ipc, fake.window)(request()), {
      unavailable: "the window of Promptline isn't open",
    });
  });

  it("ends a picture that takes too long, and all of them after the longest time, with what to do", async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const fake = fakePage();
    const ask = pageStills(fake.ipc, fake.window, 100, 1000);
    const slow = ask(request());
    t.mock.timers.tick(100);
    assert.deepEqual(await slow, {
      unavailable:
        "the window drew no picture within 0.1 s: ask for fewer pixels or fewer pictures at once",
    });
    // Each picture done gives the next its time anew, up to the longest.
    const many = ask(request());
    for (let n = 0; n < 13; n += 1) {
      t.mock.timers.tick(80);
      fake.progress(2);
    }
    assert.deepEqual(await many, {
      unavailable:
        "the window was still drawing after 1 s: ask for fewer pictures at once",
    });
    assert.equal(fake.listening(), 0);
  });
});
