import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  base64Bytes,
  bytesBase64,
  dataUrlBytes,
  NATIVE_BASE64,
  NATIVE_TO_BASE64,
  nativeFromBase64,
  nativeToBase64,
} from "../src/shared/base64.ts";

/** Bytes of every value, a few times over, as a picture has them. */
const bytes = Uint8Array.from({ length: 3 * 256 + 2 }, (_, at) => at % 256);
const text = Buffer.from(bytes).toString("base64");

describe("base64, fast", () => {
  it("decodes by the engine where it can, and by a loop where it can't", () => {
    assert.equal(typeof NATIVE_BASE64, "function");
    assert.equal(nativeFromBase64({}), null);
    assert.deepEqual(base64Bytes(text), bytes);
    assert.deepEqual(base64Bytes(text, null), bytes);
    // Unpadded as well.
    assert.deepEqual(base64Bytes("AAE", null), new Uint8Array([0, 1]));
    assert.deepEqual(base64Bytes("AAE"), new Uint8Array([0, 1]));
    assert.throws(() => base64Bytes("§", null));
  });

  it("reads the bytes of a data URL, what follows its comma", () => {
    assert.deepEqual(dataUrlBytes(`data:image/png;base64,${text}`), bytes);
  });

  it("encodes by the engine where it can, and in pieces where it can't", () => {
    assert.equal(typeof NATIVE_TO_BASE64, "function");
    assert.equal(nativeToBase64({}), null);
    assert.equal(bytesBase64(bytes), text);
    assert.equal(bytesBase64(bytes, null), text);
    // More than one piece of 32 KiB.
    const large = new Uint8Array(0x8000 * 2 + 5).fill(7);
    assert.equal(
      bytesBase64(large, null),
      Buffer.from(large).toString("base64"),
    );
  });
});
