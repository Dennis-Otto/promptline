import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  type ClipboardLike,
  copyText,
  MAX_COPIED_TEXT,
} from "../src/main/clipboard.ts";

describe("a text of the chat on the clipboard", () => {
  it("goes as plain text, and nothing that is no text or too long", async () => {
    const written: string[] = [];
    const clipboard = {
      writeText: async (text: string) => {
        written.push(text);
      },
    } as unknown as ClipboardLike;
    assert.equal(await copyText(clipboard, "A box **of 3 mm**"), true);
    assert.equal(await copyText(clipboard, 42), false);
    assert.equal(
      await copyText(clipboard, "x".repeat(MAX_COPIED_TEXT + 1)),
      false,
    );
    assert.deepEqual(written, ["A box **of 3 mm**"]);
  });
});
