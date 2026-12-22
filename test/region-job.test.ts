import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { JobHooks, JobRun, Made } from "../src/main/picture-jobs.ts";
import type { PictureOptions } from "../src/main/pictures.ts";
import {
  MAX_MASK_BYTES,
  MAX_REGION_PROMPT,
  REGION_PROBLEMS,
  type RegionHost,
  regionAskOf,
  regionEditOf,
  startRegionEdit,
} from "../src/main/region-job.ts";
import { encodePng, type Pixels } from "../src/shared/png.ts";

/** Pixels of a width and a height, each of the colour that `colour` gives, in RGBA. */
function pixels(
  width: number,
  height: number,
  colour: (x: number, y: number) => readonly number[],
): Pixels {
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      rgba.set(colour(x, y), (y * width + x) * 4);
    }
  }
  return { width, height, rgba };
}

/** A picture of 4 by 2 pixels, grey. */
const PICTURE = encodePng(pixels(4, 2, () => [100, 100, 100, 255]));

/** Opaque at the right half of the picture, where it changes. */
const RIGHT = pixels(4, 2, (x) =>
  x >= 2 ? [255, 255, 255, 255] : [0, 0, 0, 0],
);

/** The mask of the right half, as the page sends it. */
const MASK = encodePng(RIGHT);

describe("one region of a picture of the chat remade", () => {
  it("takes a region that the page asks, with its prompt trimmed, and none that is missing or wrong", () => {
    const mask = new Uint8Array([1, 2, 3]);
    assert.deepEqual(
      regionAskOf({ file: "a.png", mask, prompt: "  a hat \n" }),
      { file: "a.png", mask, prompt: "a hat" },
    );
    for (const wrong of [
      null,
      undefined,
      {},
      { file: 5, mask, prompt: "a hat" },
      { file: "", mask, prompt: "a hat" },
      { file: "a.png", mask: [1, 2, 3], prompt: "a hat" },
      { file: "a.png", mask: new Uint8Array(0), prompt: "a hat" },
      {
        file: "a.png",
        mask: new Uint8Array(MAX_MASK_BYTES + 1),
        prompt: "a hat",
      },
      { file: "a.png", mask, prompt: 7 },
      { file: "a.png", mask, prompt: "   " },
      { file: "a.png", mask, prompt: "x".repeat(MAX_REGION_PROMPT + 1) },
    ]) {
      assert.equal(regionAskOf(wrong), null);
    }
    // As long as it may be, it is taken.
    assert.equal(
      regionAskOf({
        file: "a.png",
        mask,
        prompt: "x".repeat(MAX_REGION_PROMPT),
      })?.prompt.length,
      MAX_REGION_PROMPT,
    );
  });

  it("reads the picture and the weight of each of its pixels, or says why it can't", () => {
    const made = regionEditOf(PICTURE, RIGHT);
    assert.ok("original" in made);
    assert.equal(made.original.width, 4);
    assert.equal(made.original.height, 2);
    // The mask marks its right half.
    assert.deepEqual([...made.region], [0, 0, 1, 1, 0, 0, 1, 1]);
    assert.deepEqual(regionEditOf(new Uint8Array([0xff, 0xd8]), null), {
      problem: "png",
    });
    assert.deepEqual(regionEditOf(PICTURE, null), { problem: "mask" });
    assert.deepEqual(
      regionEditOf(
        PICTURE,
        pixels(4, 2, () => [0, 0, 0, 0]),
      ),
      { problem: "empty" },
    );
  });

  it("starts a job that remakes the region in the format of the picture, or says why none starts", async () => {
    const generated: {
      prompt: string;
      count: number;
      from: readonly string[];
      framed: undefined;
      options: PictureOptions;
    }[] = [];
    const started: { count: number; hooks: JobHooks | undefined }[] = [];
    let make: ((run: JobRun) => Promise<Made>) | null = null;
    const host: RegionHost = {
      read: (file) => {
        if (file === "gone.png") {
          throw new Error("No file of the chat.");
        }
        return file === "photo.jpg" ? new Uint8Array([0xff, 0xd8]) : PICTURE;
      },
      generate: async (prompt, count, from, framed, options) => {
        generated.push({ prompt, count, from, framed, options });
        return { files: ["a-1-region.png"] };
      },
      start: (count, given, hooks) => {
        started.push({ count, hooks });
        make = given;
        return "pictures-3";
      },
    };
    const hooks: JobHooks = { first: () => {} };
    assert.deepEqual(
      await startRegionEdit(
        host,
        { file: "a.png", mask: MASK, prompt: "a hat" },
        2,
        hooks,
      ),
      { job: "pictures-3" },
    );
    assert.deepEqual(started, [{ count: 2, hooks }]);
    // The job makes the pictures of the region, as many as asked, in the job's run.
    const run: JobRun = {
      id: "pictures-3",
      signal: new AbortController().signal,
      landed: () => {},
    };
    assert.ok(make);
    assert.deepEqual(await (make as (run: JobRun) => Promise<Made>)(run), {
      files: ["a-1-region.png"],
    });
    const [asked] = generated;
    assert.ok(asked);
    assert.equal(asked.prompt, "a hat");
    assert.equal(asked.count, 2);
    assert.deepEqual(asked.from, []);
    assert.equal(asked.framed, undefined);
    // A picture twice as wide as high is made in landscape.
    assert.equal(asked.options.shape, "landscape");
    assert.equal(asked.options.run, run);
    assert.deepEqual(
      [...(asked.options.region?.region ?? [])],
      [0, 0, 1, 1, 0, 0, 1, 1],
    );
    // One draft and no hooks unless asked.
    await startRegionEdit(host, { file: "a.png", mask: MASK, prompt: "a hat" });
    assert.deepEqual(started.at(-1), { count: 1, hooks: {} });
    // Why none starts.
    assert.deepEqual(
      await startRegionEdit(host, {
        file: "gone.png",
        mask: MASK,
        prompt: "a hat",
      }),
      { problem: "gone" },
    );
    assert.deepEqual(
      await startRegionEdit(host, {
        file: "photo.jpg",
        mask: MASK,
        prompt: "a hat",
      }),
      { problem: "png" },
    );
    assert.deepEqual(
      await startRegionEdit(host, {
        file: "a.png",
        mask: new Uint8Array([1, 2]),
        prompt: "a hat",
      }),
      { problem: "mask" },
    );
    assert.deepEqual(
      await startRegionEdit(host, {
        file: "a.png",
        mask: encodePng(pixels(4, 2, () => [0, 0, 0, 0])),
        prompt: "a hat",
      }),
      { problem: "empty" },
    );
    assert.equal(started.length, 2);
    // Each problem has the agent's words.
    assert.deepEqual(Object.keys(REGION_PROBLEMS).sort(), [
      "empty",
      "gone",
      "mask",
      "png",
    ]);
    assert.match(REGION_PROBLEMS.png, /Only a PNG/);
  });
});
