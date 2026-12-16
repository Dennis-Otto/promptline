import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  base64Bytes,
  bytesBase64,
  dataUrlBytes,
  nativeFromBase64,
  nativeToBase64,
} from "../src/shared/base64.ts";

/** Bytes of every value, a few times over, as a picture has them. */
const bytes = Uint8Array.from({ length: 3 * 256 + 2 }, (_, at) => at % 256);
const text = Buffer.from(bytes).toString("base64");

describe("base64, fast", () => {
  it("decodes by the engine where it can, and by a loop where it can't", () => {
    // An engine that has it, as Chromium and Node from 25, called on its kind of array;
    // Node 24 has none.
    const engine = {
      fromBase64(this: object, given: string) {
        assert.equal(this, engine);
        return new Uint8Array(Buffer.from(given, "base64"));
      },
    };
    const native = nativeFromBase64(engine);
    assert.ok(native);
    assert.deepEqual(base64Bytes(text, native), bytes);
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
    const native = nativeToBase64({
      toBase64(this: Uint8Array) {
        return Buffer.from(this).toString("base64");
      },
    });
    assert.ok(native);
    assert.equal(bytesBase64(bytes, native), text);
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
