import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type * as Electron from "electron";
import {
  isFormat,
  PRODUCT_LONGEST,
  PRODUCT_TIMEOUT,
  pageProduct,
} from "../src/main/product.ts";
import type { Work } from "../src/main/work/jobs.ts";
import { solidModel } from "../src/shared/solid/model.ts";
import {
  type ProductFormat,
  type ProductRequest,
  productAsk,
  productLook,
  productPlan,
} from "../src/shared/solid/product.ts";
import { stillOrder } from "../src/shared/solid/stills.ts";
import { assembledBox } from "./solidcraft-fakes.ts";

/** A JPEG of a size, as far as its header goes. */
const JPEG = new Uint8Array([
  0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, 0, 10, 0, 10, 3, 0, 0, 0, 0,
]);

/** A PNG of 10 × 10 pixels, as far as its header goes. */
const PNG = new Uint8Array([
  137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 10, 0,
  0, 0, 10, 8, 6, 0, 0, 0, 0, 0, 0, 0,
]);

/** The start of each kind of file that the page makes or the thread makes. */
const GIF = new TextEncoder().encode(
  "GIF89a\u0000\u0000\u0000\u0000\u0000\u0000",
);
const WEBM = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, ...new Array(12).fill(0)]);
const MP4 = new Uint8Array([
  0,
  0,
  0,
  24,
  ...new TextEncoder().encode("ftypisom"),
  0,
  0,
  0,
  0,
]);

/** A window whose page answers each request as the test says, after the request. */
function fakePage(open = true) {
  type Listener = (...args: unknown[]) => void;
  const listeners = new Map<string, Set<Listener>>();
  const asked: (ProductRequest & { id: number })[] = [];
  let answer: (request: ProductRequest & { id: number }) => void = () => {};
  /** Whether a hidden window would slow the page down, each time it changed. */
  const throttled: boolean[] = [];
  let destroyed = false;
  const webContents = {
    isLoading: () => false,
    setBackgroundThrottling: (allowed: boolean) => throttled.push(allowed),
    send: (_channel: string, request: ProductRequest & { id: number }) => {
      asked.push(request);
      setImmediate(() => answer(request));
    },
  };
  const page = {
    isDestroyed: () => destroyed,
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
  const say = (channel: string, sender: unknown, ...values: unknown[]) => {
    for (const listener of [...(listeners.get(channel) ?? [])]) {
      listener({ sender }, ...values);
    }
  };
  return {
    window: () => (open ? page : null),
    ipc,
    asked,
    throttled,
    destroy: () => {
      destroyed = true;
    },
    answering: (how: typeof answer) => {
      answer = how;
    },
    reply: (id: number, value: unknown) =>
      say("model-product-answer", webContents, id, value),
    frame: (
      ticket: unknown,
      at: unknown,
      pixels: unknown,
      sender: unknown = webContents,
    ) => say("model-product-frame", sender, ticket, at, pixels),
    progress: (id: number) => say("model-product-progress", webContents, id),
  };
}

/** The thread of the long work, which makes the GIF, and what it was asked. */
function fakeWork() {
  const asked: unknown[] = [];
  const work: Pick<Work, "run"> = {
    run: (async (job: string, input: unknown) => {
      asked.push({ job, input });
      return GIF;
    }) as Work["run"],
  };
  return { work, asked };
}

/** A request of the box, as a picture or as a GIF of a turn of 6 frames of 2 × 2 pixels. */
function request(format: ProductFormat): Omit<ProductRequest, "ticket"> {
  const model = solidModel(assembledBox(), []);
  const order = stillOrder(model, ["bottom", "front", "lid"]);
  const made = productAsk(
    format === "jpeg" || format === "png"
      ? { format }
      : format === "gif"
        ? { motion: "turntable", format, frames: 6, seconds: 1 }
        : { motion: "turntable", format, seconds: 1 },
    {},
  ).ask;
  assert.ok(made);
  return {
    scene: {
      kind: "plates",
      alone: false,
      model,
      look: productLook(assembledBox()),
    },
    plan: productPlan(model, order, made),
    background: "white",
    format,
    width: 2,
    height: 2,
  };
}

describe("the product pictures that the window draws", () => {
  it("gives a picture, a PNG and a video as the page made them, with their type and preview", async () => {
    const page = fakePage();
    const { work, asked: worked } = fakeWork();
    const ask = pageProduct(page.ipc, page.window, work);
    for (const [format, bytes, type] of [
      ["jpeg", JPEG, "image/jpeg"],
      ["png", PNG, "image/png"],
      ["webm", WEBM, "video/webm"],
      ["mp4", MP4, "video/mp4"],
    ] as const) {
      page.answering(({ id }) => page.reply(id, { bytes, preview: JPEG }));
      const made = await ask(request(format));
      assert.deepEqual(made, {
        bytes,
        type,
        preview: JPEG,
        frames: format === "jpeg" || format === "png" ? 1 : 30,
      });
    }
    assert.deepEqual(worked, []);
    // A video keeps the window at its pace while it plays, hidden or not, and only then.
    assert.deepEqual(page.throttled, [false, true, false, true]);
    // Each request has a ticket of its own, for the frames of its GIF.
    assert.deepEqual(
      page.asked.map((each) => each.ticket),
      [1, 2, 3, 4],
    );
  });

  it("makes a GIF of the frames that the page sends one by one, in the thread of the long work", async () => {
    const page = fakePage();
    const { work, asked: worked } = fakeWork();
    const ask = pageProduct(page.ipc, page.window, work);
    const pixels = () => new Uint8Array(16);
    page.answering(({ id, ticket }) => {
      for (let at = 0; at < 6; at += 1) {
        page.frame(ticket, at, pixels());
        page.progress(id);
      }
      // Frames of another window, of no request, or not frames at all go nowhere.
      page.frame(ticket, 0, new Uint8Array(4), { other: true });
      page.frame(99, 0, pixels());
      page.frame(ticket, "first", pixels());
      page.frame(ticket, 1, "pixels");
      page.reply(id, { bytes: null, preview: JPEG });
    });
    const gif = request("gif");
    const made = await ask(gif);
    assert.deepEqual(made, {
      bytes: GIF,
      type: "image/gif",
      preview: JPEG,
      frames: 6,
    });
    const [job] = worked as {
      job: string;
      input: { frames: { pixels: Uint8Array; time: number }[]; width: number };
    }[];
    assert.equal(job?.job, "gif");
    assert.equal(job?.input.frames.length, 6);
    assert.equal(job?.input.frames[0]?.time, gif.plan.delay);
    assert.equal(job?.input.width, 2);
    // A frame missing, or of another size, and the GIF waits for none.
    page.answering(({ id, ticket }) => {
      page.frame(ticket, 0, pixels());
      page.frame(ticket, 1, new Uint8Array(3));
      page.reply(id, { bytes: null, preview: JPEG });
    });
    assert.deepEqual(await ask(gif), {
      unavailable: "the window sent 1 of the 6 frames of the GIF",
    });
  });

  it("says why where the page drew nothing, answered otherwise or isn't there", async () => {
    const page = fakePage();
    const { work } = fakeWork();
    const ask = pageProduct(page.ipc, page.window, work);
    page.answering(({ id }) =>
      page.reply(id, "the window couldn't draw the product picture: no WebGL"),
    );
    assert.deepEqual(await ask(request("jpeg")), {
      unavailable: "the window couldn't draw the product picture: no WebGL",
    });
    page.answering(({ id }) => page.reply(id, { bytes: JPEG, preview: PNG }));
    assert.deepEqual(await ask(request("jpeg")), {
      unavailable: "the window drew no product picture",
    });
    page.answering(({ id }) => page.reply(id, null));
    assert.deepEqual(await ask(request("jpeg")), {
      unavailable: "the window drew no product picture",
    });
    page.answering(({ id }) => page.reply(id, { bytes: "?", preview: JPEG }));
    assert.deepEqual(await ask(request("jpeg")), {
      unavailable: "the window drew no product picture",
    });
    page.answering(({ id }) => page.reply(id, { bytes: PNG, preview: JPEG }));
    assert.deepEqual(await ask(request("webm")), {
      unavailable: "the window made no WEBM",
    });
    const gone = fakePage();
    gone.answering(({ id }) => {
      gone.destroy();
      gone.reply(id, { bytes: WEBM, preview: JPEG });
    });
    const video = await pageProduct(
      gone.ipc,
      gone.window,
      work,
    )(request("webm"));
    assert.ok("bytes" in video && video.bytes === WEBM);
    assert.deepEqual(gone.throttled, [false]);
    const closed = fakePage(false);
    assert.deepEqual(
      await pageProduct(closed.ipc, closed.window, work)(request("jpeg")),
      { unavailable: "the window of Promptline isn't open" },
    );
    assert.ok(PRODUCT_TIMEOUT < PRODUCT_LONGEST);
  });

  it("gives the page its time for each frame, and all of them the longest time", async (t) => {
    // The clock of the test, so that a busy computer is never late itself.
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const page = fakePage();
    const { work } = fakeWork();
    const ask = pageProduct(page.ipc, page.window, work, 250, 800);
    /** What came of a request by now, null while it still waits. */
    const waiting = async (asked: Promise<unknown>) => {
      const none = Symbol("waits");
      const by = await Promise.race([
        asked,
        new Promise((resolve) => setImmediate(() => resolve(none))),
      ]);
      return by === none ? null : by;
    };
    const slow = ask(request("jpeg"));
    t.mock.timers.tick(249);
    assert.equal(await waiting(slow), null);
    t.mock.timers.tick(1);
    assert.deepEqual(await waiting(slow), {
      unavailable:
        "the window drew no frame within 0.25 s: ask for fewer pixels",
    });
    // Each frame gives the next its time anew, up to the longest.
    const many = ask(request("jpeg"));
    for (let at = 0; at < 7; at += 1) {
      t.mock.timers.tick(100);
      page.progress(2);
    }
    t.mock.timers.tick(99);
    assert.equal(await waiting(many), null);
    t.mock.timers.tick(1);
    assert.deepEqual(await waiting(many), {
      unavailable:
        "the window was still drawing after 0.8 s: ask for fewer frames or fewer pixels",
    });
  });

  it("knows each kind of file by how it starts", () => {
    assert.equal(isFormat(JPEG, "jpeg"), true);
    assert.equal(isFormat(JPEG, "png"), false);
    assert.equal(isFormat(GIF, "gif"), true);
    assert.equal(isFormat(WEBM, "gif"), false);
    assert.equal(isFormat(WEBM, "webm"), true);
    assert.equal(isFormat(MP4, "webm"), false);
    assert.equal(isFormat(MP4, "mp4"), true);
    assert.equal(isFormat(WEBM, "mp4"), false);
    assert.equal(isFormat(new Uint8Array(4), "jpeg"), false);
    assert.equal(isFormat("GIF89a", "gif"), false);
    assert.equal(isFormat(null, "mp4"), false);
  });
});
