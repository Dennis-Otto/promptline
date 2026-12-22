import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { KitImage } from "../src/renderer/canvas/kit.ts";
import {
  imageBytes,
  LEAST_SIDE,
  levelOf,
  levelSize,
  PICTURE_BYTES,
  PictureCache,
} from "../src/renderer/canvas/picture-cache.ts";

/** A picture of CanvasKit of a size, which notes when it is freed. */
function image(name: string, width: number, height: number, freed: string[]) {
  return {
    name,
    width: () => width,
    height: () => height,
    delete: () => freed.push(name),
  } as unknown as KitImage;
}

/** The name of a picture of `image`, or what there is in its place. */
const nameOf = (found: KitImage | null | undefined) =>
  found ? (found as unknown as { name: string }).name : found;

describe("the size that the window decodes a picture at", () => {
  it("halves it as often as it still shows no larger than its pixels, down to LEAST_SIDE", () => {
    assert.equal(LEAST_SIDE, 256);
    // Shown at its own pixels or larger: whole.
    assert.equal(levelOf(6000, 6000), 0);
    assert.equal(levelOf(6000, 9000), 0);
    // Shown at 2999 pixels: 3000 still shows it, 1500 not.
    assert.equal(levelOf(6000, 2999), 1);
    assert.equal(levelOf(6000, 3000), 1);
    assert.equal(levelOf(6000, 3001), 0);
    assert.equal(levelOf(6000, 700), 3);
    // Never below LEAST_SIDE, however small it shows.
    assert.equal(levelOf(6000, 1), 4);
    assert.equal(levelOf(200, 1), 0);
  });

  it("gives the pixels of each level, at least one on each side", () => {
    assert.deepEqual(levelSize(6000, 4001, 0), { width: 6000, height: 4001 });
    assert.deepEqual(levelSize(6000, 4001, 1), { width: 3000, height: 2001 });
    assert.deepEqual(levelSize(6000, 3, 3), { width: 750, height: 1 });
  });

  it("counts the bytes of a picture with its mipmaps, a third more", () => {
    const freed: string[] = [];
    assert.equal(imageBytes(image("a", 10, 10, freed)), 534);
    assert.equal(PICTURE_BYTES, 192 * 1024 * 1024);
  });
});

describe("the pictures that the window keeps decoded", () => {
  it("keeps each picture at the levels that drawings showed, and tells which it has", () => {
    const freed: string[] = [];
    const cache = new PictureCache();
    assert.equal(cache.level("a", 0), undefined);
    assert.equal(cache.nearest("a", 0), undefined);
    assert.equal(cache.finer("a", 3), undefined);
    assert.equal(cache.has("a", 0), false);
    cache.set("a", 2, image("a2", 10, 10, freed));
    cache.set("a", 0, image("a0", 40, 40, freed));
    cache.set("broken", 0, null);
    assert.equal(cache.size, 3);
    assert.equal(cache.bytes, 534 + 8534);
    assert.equal(cache.has("a", 2), true);
    assert.equal(cache.has("a", 1), false);
    assert.equal(cache.has("broken", 3), true);
    assert.equal(cache.failed("broken"), true);
    assert.equal(cache.failed("a"), false);
    assert.equal(cache.failed("never seen"), false);
    assert.equal(nameOf(cache.level("a", 2)), "a2");
    assert.equal(cache.level("a", 1), undefined);
    assert.equal(cache.level("broken", 0), null);
    // The nearest level, the finer one where two are as near.
    assert.equal(cache.nearest("a", 1)?.level, 0);
    assert.equal(nameOf(cache.nearest("a", 3)?.image), "a2");
    assert.equal(cache.nearest("broken", 0), undefined);
    // The coarsest that draws it as sharp, none where all are coarser.
    assert.equal(nameOf(cache.finer("a", 3)), "a2");
    assert.equal(nameOf(cache.finer("a", 1)), "a0");
    cache.set("b", 4, image("b4", 10, 10, freed));
    assert.equal(cache.finer("b", 3), undefined);
    assert.equal(cache.finer("broken", 3), undefined);
    assert.deepEqual(freed, []);
  });

  it("frees a level kept anew, or a picture that no longer decodes, but not the same picture again", () => {
    const freed: string[] = [];
    const cache = new PictureCache();
    const same = image("a0", 10, 10, freed);
    cache.set("a", 0, same);
    cache.set("a", 0, same);
    assert.deepEqual(freed, []);
    cache.set("a", 0, image("a0 again", 10, 10, freed));
    assert.deepEqual(freed, ["a0"]);
    assert.equal(cache.bytes, 534);
    cache.set("a", 1, image("a1", 10, 10, freed));
    cache.set("a", 0, null);
    assert.deepEqual(freed, ["a0", "a0 again", "a1"]);
    assert.equal(cache.bytes, 0);
    assert.equal(cache.level("a", 0), null);
    // Broken before, decoded now, as after a change of its data.
    cache.set("a", 0, image("a0 now", 10, 10, freed));
    assert.equal(nameOf(cache.level("a", 0)), "a0 now");
    // Nothing kept yet, broken now.
    cache.set("new", 0, null);
    assert.equal(cache.size, 2);
  });

  it("lets go of the levels that the drawing now doesn't show beyond its bytes, the one shown longest ago first", () => {
    const freed: string[] = [];
    // Two pictures of 534 bytes fit, a third doesn't.
    const cache = new PictureCache(1100);
    cache.set("broken", 0, null);
    cache.set("a", 0, image("a", 10, 10, freed));
    cache.set("b", 0, image("b", 10, 10, freed));
    // All three shown by the drawing now: none goes, even beyond the bytes.
    cache.set("c", 0, image("c", 10, 10, freed));
    assert.deepEqual(freed, []);
    assert.equal(cache.bytes, 3 * 534);
    // The next drawing shows a again, then d: b goes, which it didn't show, then c.
    cache.drawing();
    assert.equal(nameOf(cache.level("a", 0)), "a");
    cache.set("d", 0, image("d", 10, 10, freed));
    assert.deepEqual(freed, ["b", "c"]);
    assert.equal(cache.bytes, 2 * 534);
    assert.equal(cache.has("broken", 0), true);
  });

  it("lets go of no more levels of a picture than it must, and never the one just kept", () => {
    const freed: string[] = [];
    const cache = new PictureCache(1100);
    cache.set("a", 0, image("a0", 10, 10, freed));
    cache.set("a", 1, image("a1", 10, 10, freed));
    cache.drawing();
    // a0 goes for a2; a1 stays, as the bytes fit then.
    cache.set("a", 2, image("a2", 10, 10, freed));
    assert.deepEqual(freed, ["a0"]);
    // A level larger than all the bytes stays alone.
    cache.drawing();
    cache.set("a", 0, image("whole", 40, 40, freed));
    assert.deepEqual(freed, ["a0", "a1", "a2"]);
    assert.equal(cache.size, 1);
  });

  it("holds on to nothing for a drawing that says so, as one for an export", () => {
    const freed: string[] = [];
    const cache = new PictureCache(1100);
    cache.set("a", 0, image("a", 10, 10, freed));
    cache.set("b", 0, image("b", 10, 10, freed));
    cache.drawing();
    // An export takes b and a without keeping them for the drawing: c pushes out b.
    assert.equal(nameOf(cache.level("b", 0, false)), "b");
    assert.equal(nameOf(cache.finer("a", 0, false)), "a");
    cache.set("c", 0, image("c", 10, 10, freed));
    assert.deepEqual(freed, ["b"]);
  });

  it("keeps only the pictures of some data where asked, and frees every level of the others", () => {
    const freed: string[] = [];
    const cache = new PictureCache();
    cache.set("a", 0, image("a0", 10, 10, freed));
    cache.set("a", 1, image("a1", 10, 10, freed));
    cache.set("b", 0, image("b0", 10, 10, freed));
    cache.set("broken", 0, null);
    cache.keepOnly(new Set(["b", "never seen"]));
    assert.deepEqual(freed, ["a0", "a1"]);
    assert.equal(cache.bytes, 534);
    assert.equal(cache.size, 1);
    assert.equal(cache.failed("broken"), false);
  });

  it("forgets every picture without freeing it, as after CanvasKit was made anew", () => {
    const freed: string[] = [];
    const cache = new PictureCache();
    cache.set("a", 0, image("a", 10, 10, freed));
    cache.forget();
    assert.equal(cache.size, 0);
    assert.equal(cache.bytes, 0);
    assert.deepEqual(freed, []);
  });
});
