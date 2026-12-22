/** Values as their JSON with the data URLs beside it, and back. */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  asJson,
  BESIDE_LEAST,
  fromJson,
  inBytes,
  inTexts,
} from "../src/shared/as-json.ts";
import { unpackProjectFile } from "../src/shared/document/file.ts";

const picture = (letter: string) =>
  `data:image/png;base64,${letter.repeat(BESIDE_LEAST)}`;

describe("a value as its JSON", () => {
  it("keeps its long data URLs beside it, each once, and is the same again", () => {
    const value = {
      objects: {
        a: { src: picture("a"), original: picture("b"), d: "M0 0", n: [1, null] },
        // An id such as this stays a key of its own.
        ["__proto__"]: { src: picture("a") },
        small: { src: "data:image/png;base64,AA==" },
      },
      list: [{ thumb: picture("b") }, "x".repeat(BESIDE_LEAST), picture("c")],
      none: null,
    };
    const packed = asJson(value);
    assert.deepEqual(packed.beside, [picture("a"), picture("b"), picture("c")]);
    assert.ok(packed.json.length < 2 * BESIDE_LEAST);
    const again = fromJson<typeof value>(packed);
    assert.deepEqual(again, value);
    assert.deepEqual(Object.keys(again.objects), Object.keys(value.objects));
    // The value itself stays as it was.
    assert.equal(value.objects.a.src, picture("a"));
    // As bytes, as a thread hands it over, and back.
    const bytes = inBytes(packed);
    assert.ok(bytes.beside.every((each) => each instanceof Uint8Array));
    assert.deepEqual(inTexts(bytes), packed);
  });

  it("is the very document of each project file, and its chat", () => {
    const folder = path.join(import.meta.dirname, "fixtures", "formats");
    const names = readdirSync(folder).filter((name) =>
      name.endsWith(".promptline"),
    );
    assert.ok(names.length > 3);
    for (const name of names) {
      const { document, chat } = unpackProjectFile(
        readFileSync(path.join(folder, name)),
      );
      assert.deepEqual(fromJson(asJson(document)), document);
      assert.deepEqual(fromJson(asJson(chat)), chat);
    }
  });
});
