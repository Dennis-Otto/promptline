import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type {
  Canvas,
  Kit,
  KitImage,
  Paint,
} from "../src/renderer/canvas/kit.ts";
import { drawSmooth, withMipmaps } from "../src/renderer/canvas/smooth.ts";

describe("pictures drawn smaller", () => {
  it("use mipmaps where the kit makes them, and draw plainly otherwise", () => {
    const calls: string[] = [];
    const copy = {
      delete: () => calls.push("copy.delete"),
    } as unknown as KitImage;
    const image = {
      makeCopyWithDefaultMipmaps: () => {
        calls.push("mipmaps");
        return copy;
      },
      delete: () => calls.push("delete"),
    } as unknown as KitImage;
    // The copy takes the place of the picture, which goes.
    assert.equal(withMipmaps(image), copy);
    assert.deepEqual(calls, ["mipmaps", "delete"]);
    const plain = { delete: () => {} } as unknown as KitImage;
    assert.equal(withMipmaps(plain), plain);
    const canvas = {
      drawImageRect: () => calls.push("plain"),
      drawImageRectOptions: (
        _image: KitImage,
        _from: unknown,
        _to: unknown,
        filter: string,
        mipmap: string,
      ) => calls.push(`options ${filter} ${mipmap}`),
    } as unknown as Canvas;
    const kit = {
      FilterMode: { Linear: "linear", Nearest: "nearest" },
      MipmapMode: { Linear: "linear-mip" },
    } as unknown as Kit;
    const paint = {} as Paint;
    drawSmooth(kit, canvas, copy, [0, 0, 1, 1], [0, 0, 2, 2], paint);
    assert.equal(calls.at(-1), "options linear linear-mip");
    // The dots of an engraving stay sharp squares where they are drawn larger.
    drawSmooth(kit, canvas, copy, [0, 0, 1, 1], [0, 0, 2, 2], paint, true);
    assert.equal(calls.at(-1), "options nearest linear-mip");
    drawSmooth({} as Kit, canvas, copy, [0, 0, 1, 1], [0, 0, 2, 2], paint);
    assert.equal(calls.at(-1), "plain");
    const old = {
      drawImageRect: () => calls.push("plain"),
    } as unknown as Canvas;
    drawSmooth(kit, old, copy, [0, 0, 1, 1], [0, 0, 2, 2], paint);
    assert.equal(calls.at(-1), "plain");
  });
});
