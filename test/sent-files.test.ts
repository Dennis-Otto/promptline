import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  pictureFile,
  readFiles,
  wordsBack,
} from "../src/renderer/sent-files.ts";

describe("the files of a message", () => {
  const file = (name: string, bytes: number[] | null) => ({
    file: {
      name,
      arrayBuffer: async () => {
        if (!bytes) {
          // As the browser says it for a file that isn't as it was attached.
          throw new DOMException("not found", "NotFoundError");
        }
        return new Uint8Array(bytes).buffer;
      },
    },
  });

  it("go with it as they are, a sketch with its note, and those that are gone are named", async () => {
    const plan = { ...file("plan.svg", [1, 2]), thumb: "data:x" };
    const sketch = {
      ...file("sketch.png", [3]),
      sketch: { x: 0, y: 0, width: 10, height: 10 } as never,
    };
    const lost = file("lost.dxf", null);
    const { files, gone } = await readFiles([plan, lost, sketch]);
    assert.deepEqual(files, [
      { name: "plan.svg", data: new Uint8Array([1, 2]), thumb: "data:x" },
      {
        name: "sketch.png",
        data: new Uint8Array([3]),
        thumb: undefined,
        sketch: sketch.sketch,
      },
    ]);
    assert.deepEqual(gone, [lost]);
    assert.deepEqual(await readFiles([]), { files: [], gone: [] });
  });

  it("take a picture of the chat as a file, read from its data", async () => {
    const picture = pictureFile("data:image/jpeg;base64,/9j/AQ==", "Sign.jpg");
    assert.deepEqual([picture.name, picture.type], ["Sign.jpg", "image/jpeg"]);
    assert.deepEqual(
      [...new Uint8Array(await picture.arrayBuffer())],
      [0xff, 0xd8, 0xff, 1],
    );
  });

  it("give their words back before what was typed since", () => {
    assert.equal(wordsBack("Cut this", ""), "Cut this");
    assert.equal(wordsBack("Cut this", "  twice "), "Cut this\ntwice");
    assert.equal(wordsBack("", "twice"), "twice");
  });
});
