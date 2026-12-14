import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { pageView } from "../src/main/agent-view.ts";
import {
  readView,
  visibleRegion,
  type WindowView,
} from "../src/shared/window-view.ts";

const VIEW: WindowView = {
  selection: ["a", "b"],
  zoom: 125,
  visible: { x: 0, y: 0, width: 200, height: 100 },
  grid: true,
  spacing: "auto",
  snap: true,
  outline: false,
  look: false,
  live: false,
  tool: "select",
  panel: "chat",
};

/** A fake window with its page, and the channel of IPC that the page answers on. */
function fakePage() {
  type Listener = (...args: unknown[]) => void;
  const sent: unknown[][] = [];
  const answers = new Set<Listener>();
  const webContents = {
    isLoading: () => false,
    send: (...args: unknown[]) => sent.push(args),
  };
  const page = {
    isDestroyed: () => false,
    webContents,
  } as unknown as Electron.BrowserWindow;
  const ipc = {
    on: (_channel: string, listener: Listener) => answers.add(listener),
    removeListener: (_channel: string, listener: Listener) =>
      answers.delete(listener),
  } as unknown as Pick<Electron.IpcMain, "on" | "removeListener">;
  const answer = (...args: unknown[]) => {
    for (const listener of [...answers]) {
      listener({ sender: webContents }, ...args);
    }
  };
  return { page, ipc, sent, answer };
}

describe("the view of the window as the page answers it", () => {
  it("takes a view of the right shape, and says why for any other", () => {
    assert.deepEqual(readView(VIEW), VIEW);
    assert.deepEqual(readView("the window shows no drawing yet"), {
      unavailable: "the window shows no drawing yet",
    });
    const none = { unavailable: "the window answered with no view" };
    assert.deepEqual(readView(null), none);
    for (const wrong of [
      { ...VIEW, selection: "a" },
      { ...VIEW, selection: [1] },
      { ...VIEW, zoom: Number.NaN },
      { ...VIEW, visible: { x: 0, y: 0, width: 1 } },
      { ...VIEW, visible: null },
      { ...VIEW, spacing: "3" },
      { ...VIEW, grid: "yes" },
      { ...VIEW, tool: 1 },
      { ...VIEW, panel: null },
    ]) {
      assert.deepEqual(readView(wrong), none);
    }
  });

  it("gives the part of the canvas in sight in mm, between the controls", () => {
    assert.deepEqual(
      visibleRegion({ scale: 2, offsetX: 100, offsetY: 50 }, 1000, 600, {
        top: 40,
        right: 300,
        bottom: 20,
        left: 60,
      }),
      { x: -20, y: -5, width: 320, height: 270 },
    );
    // Controls wider than the canvas leave nothing in sight.
    assert.deepEqual(
      visibleRegion({ scale: 3, offsetX: 0, offsetY: 0 }, 100, 100, {
        top: 0,
        right: 80,
        bottom: 120,
        left: 30,
      }),
      { x: 10, y: 0, width: 0, height: 0 },
    );
  });

  it("asks the page on its channel and takes its answer", async () => {
    const fake = fakePage();
    const asked = pageView(fake.ipc, () => fake.page)({ grid: false });
    assert.deepEqual(fake.sent, [["agent-view", { id: 1, grid: false }]]);
    fake.answer(1, VIEW);
    assert.deepEqual(await asked, VIEW);
    const late = pageView(fake.ipc, () => fake.page, 5)({});
    assert.match(
      ((await late) as { unavailable: string }).unavailable,
      /didn't answer/,
    );
  });
});
