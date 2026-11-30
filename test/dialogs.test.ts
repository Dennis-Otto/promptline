import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type * as Electron from "electron";
import { electronDialogs } from "../src/main/dialogs.ts";

/** A fake of Electron's dialog, which answers as the test says and records the calls. */
function fakeDialog(answers: {
  save?: { canceled: boolean; filePath?: string };
  open?: { canceled: boolean; filePaths: string[] };
  response?: number;
}) {
  const calls: unknown[][] = [];
  const record =
    <R>(answer: R) =>
    async (...args: unknown[]) => {
      calls.push(args);
      return answer;
    };
  const dialog = {
    showSaveDialog: record(answers.save ?? { canceled: true }),
    showOpenDialog: record(answers.open ?? { canceled: true, filePaths: [] }),
    showMessageBox: record({ response: answers.response ?? 0 }),
  } as unknown as Pick<
    typeof Electron.dialog,
    "showSaveDialog" | "showOpenDialog" | "showMessageBox"
  >;
  return { dialog, calls };
}

const window = { id: 1 } as unknown as Electron.BrowserWindow;

describe("the dialogs of the project", () => {
  it("attach to the window, and give the path that the user chose", async () => {
    const { dialog, calls } = fakeDialog({
      save: { canceled: false, filePath: "/a/B.promptline" },
      open: { canceled: false, filePaths: ["/a/C.promptline"] },
    });
    const dialogs = electronDialogs(dialog, () => window);
    assert.equal(await dialogs.save("B.promptline"), "/a/B.promptline");
    assert.equal(await dialogs.open(), "/a/C.promptline");
    assert.equal(calls[0]?.[0], window);
    assert.deepEqual(calls[0]?.[1], {
      defaultPath: "B.promptline",
      filters: [{ name: "Promptline project", extensions: ["promptline"] }],
    });
  });

  it("give nothing when the user cancels, and work without a window", async () => {
    const { dialog, calls } = fakeDialog({
      save: { canceled: false },
      open: { canceled: false, filePaths: [] },
    });
    const dialogs = electronDialogs(dialog, () => null);
    assert.equal(await dialogs.save("x"), null);
    assert.equal(await dialogs.open(), null);
    assert.equal(calls[0]?.length, 1);
    const cancelled = electronDialogs(fakeDialog({}).dialog, () => null);
    assert.equal(await cancelled.save("x"), null);
    assert.equal(await cancelled.open(), null);
  });

  it("ask what to do with changes, and say why a file failed", async () => {
    for (const [response, answer] of [
      [0, "save"],
      [1, "discard"],
      [2, "cancel"],
      [7, "cancel"],
    ] as const) {
      const { dialog, calls } = fakeDialog({ response });
      const dialogs = electronDialogs(dialog, () => window);
      assert.equal(await dialogs.unsaved("Box"), answer);
      const [, options] = calls[0] ?? [];
      assert.match(
        (options as { message: string }).message,
        /save the changes to Box\?/,
      );
    }
    const { dialog, calls } = fakeDialog({});
    await electronDialogs(dialog, () => null).failed("No", "Why");
    assert.deepEqual(calls[0], [
      { type: "error", message: "No", detail: "Why" },
    ]);
  });
});
