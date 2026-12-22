import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { canvasFiles, pageFile } from "../src/renderer/canvas-file.ts";

/** A canvas of the page that writes itself, noting how; without bytes, it makes no file. */
function element(bytes: number[] | null, asked: unknown[] = []) {
  return {
    toBlob: (done: (blob: Blob | null) => void, ...how: unknown[]) => {
      asked.push(["toBlob", ...how]);
      done(bytes && new Blob([new Uint8Array(bytes)]));
    },
  } as unknown as HTMLCanvasElement;
}

/** The same for a canvas off the screen. */
function offscreen(bytes: number[], asked: unknown[]) {
  return {
    convertToBlob: async (how: unknown) => {
      asked.push(["convertToBlob", how]);
      return new Blob([new Uint8Array(bytes)]);
    },
  } as unknown as OffscreenCanvas;
}

describe("a canvas written on the thread of the page", () => {
  it("is written by the browser, of the type and the quality asked", async () => {
    const asked: unknown[] = [];
    assert.deepEqual(
      await pageFile(element([1, 2], asked), "image/jpeg", 0.8),
      new Uint8Array([1, 2]),
    );
    assert.deepEqual(
      await pageFile(offscreen([3], asked), "image/png"),
      new Uint8Array([3]),
    );
    assert.deepEqual(asked, [
      ["toBlob", "image/jpeg", 0.8],
      ["convertToBlob", { type: "image/png", quality: 0.92 }],
    ]);
  });

  it("gives null where the browser makes no file of it", async () => {
    assert.equal(await pageFile(element(null), "image/png"), null);
  });
});

describe("a canvas written in a worker", () => {
  const bitmap = { width: 2, height: 1 } as ImageBitmap;

  it("goes to the worker as it looks now, and never waits for the page", async () => {
    const asked: unknown[] = [];
    const canvas = element([9], asked);
    const file = canvasFiles(
      async (...given) => {
        asked.push(given);
        return new Uint8Array([4, 5]);
      },
      async (shown) => {
        asked.push(shown === canvas);
        return bitmap;
      },
    );
    assert.deepEqual(
      await file(canvas, "image/jpeg", 0.93),
      new Uint8Array([4, 5]),
    );
    assert.deepEqual(await file(canvas, "image/png"), new Uint8Array([4, 5]));
    assert.deepEqual(asked, [
      true,
      [bitmap, "image/jpeg", 0.93],
      true,
      [bitmap, "image/png", 0.92],
    ]);
  });

  it("is written on the page where the worker fails or the canvas can't move there", async () => {
    const asked: unknown[] = [];
    const canvas = element([9], asked);
    const failed = canvasFiles(
      async () => null,
      async () => bitmap,
    );
    assert.deepEqual(await failed(canvas, "image/png", 1), new Uint8Array([9]));
    const stuck = canvasFiles(
      async () => new Uint8Array([4]),
      async () => {
        throw new Error("The canvas is tainted.");
      },
    );
    assert.deepEqual(await stuck(canvas, "image/jpeg"), new Uint8Array([9]));
    assert.deepEqual(asked, [
      ["toBlob", "image/png", 1],
      ["toBlob", "image/jpeg", 0.92],
    ]);
  });
});
