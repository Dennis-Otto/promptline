import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { KitImage } from "../src/renderer/canvas/kit.ts";
import {
  type Decoded,
  decodedBytes,
  PICTURE_BYTES,
  PictureCache,
} from "../src/renderer/canvas/picture-cache.ts";

/** A picture of CanvasKit of a size, which notes when it is freed. */
function image(name: string, width: number, height: number, freed: string[]) {
  return {
    width: () => width,
    height: () => height,
    delete: () => freed.push(name),
  } as unknown as KitImage;
}

describe("the pictures that the window keeps decoded", () => {
  it("counts the bytes of their pixels, a third more with mipmaps, and the small copy", () => {
    const freed: string[] = [];
    assert.equal(decodedBytes(null), 0);
    assert.equal(
      decodedBytes({ image: image("a", 10, 10, freed), mipmapped: false }),
      400,
    );
    assert.equal(
      decodedBytes({ image: image("a", 10, 10, freed), mipmapped: true }),
      534,
    );
    assert.equal(
      decodedBytes({
        image: image("a", 10, 10, freed),
        mipmapped: false,
        small: image("b", 3, 3, freed),
      }),
      400 + 48,
    );
    assert.equal(PICTURE_BYTES, 768 * 1024 * 1024);
  });

  it("keeps as many as fit into its bytes, letting the one drawn longest ago go first, never the last", () => {
    const freed: string[] = [];
    // Three pictures of 400 bytes each fit, a fourth doesn't.
    const cache = new PictureCache(1200);
    const of = (name: string): Decoded => ({
      image: image(name, 10, 10, freed),
      mipmapped: false,
    });
    cache.set("a", of("a"));
    cache.set("b", of("b"));
    cache.set("broken", null);
    cache.set("c", of("c"));
    assert.equal(cache.bytes, 1200);
    assert.equal(cache.size, 4);
    // Drawn again, a goes last; d pushes out b, the one drawn longest ago.
    assert.equal(cache.get("a")?.image.width(), 10);
    assert.equal(cache.get("nothing"), undefined);
    assert.equal(cache.get("broken"), null);
    cache.set("d", of("d"));
    assert.deepEqual(freed, ["b"]);
    assert.equal(cache.has("b"), false);
    assert.equal(cache.has("a"), true);
    // One larger than all the bytes stays alone, as the one drawn last.
    cache.set("huge", {
      image: image("huge", 100, 100, freed),
      mipmapped: true,
    });
    assert.deepEqual(freed, ["b", "c", "a", "d"]);
    assert.equal(cache.size, 1);
    assert.equal(cache.bytes, 53_334);
  });

  it("frees a picture that another of the same data takes the place of, not the same again", () => {
    const freed: string[] = [];
    const cache = new PictureCache();
    const first: Decoded = {
      image: image("first", 2, 2, freed),
      mipmapped: false,
    };
    cache.set("a", first);
    cache.set("a", first);
    assert.deepEqual(freed, []);
    assert.equal(cache.bytes, 16);
    cache.set("a", {
      image: image("second", 2, 2, freed),
      mipmapped: false,
      small: image("small", 1, 1, freed),
    });
    assert.deepEqual(freed, ["first"]);
    assert.equal(cache.bytes, 16 + 6);
    cache.set("a", null);
    assert.deepEqual(freed, ["first", "second", "small"]);
    assert.equal(cache.bytes, 0);
  });

  it("takes the mipmaps of a picture whole, which take more bytes and may push out others", () => {
    const freed: string[] = [];
    const cache = new PictureCache(900);
    cache.set("a", { image: image("a", 10, 10, freed), mipmapped: false });
    cache.set("b", { image: image("b", 10, 10, freed), mipmapped: false });
    const mipped = image("b with mipmaps", 10, 10, freed);
    cache.mipmapped("b", mipped);
    assert.equal(cache.get("b")?.image, mipped);
    assert.equal(cache.get("b")?.mipmapped, true);
    assert.deepEqual(freed, ["a"]);
    assert.equal(cache.bytes, 534);
    // Nothing for one that isn't kept, or didn't decode.
    cache.set("broken", null);
    cache.mipmapped("broken", mipped);
    cache.mipmapped("gone", mipped);
    assert.equal(cache.bytes, 534);
  });
});
