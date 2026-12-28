import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Worker } from "node:worker_threads";
import { crc32 } from "node:zlib";
import * as fc from "fast-check";
import { deflateSync, unzipSync, type Zippable, zipSync } from "fflate";
import { inlineWork, type Work } from "../src/main/work/jobs.ts";
import { WorkPool } from "../src/main/work/thread.ts";
import { ON_THREAD, packedFile, zipFiles } from "../src/main/zip-pack.ts";
import { dosTime, type PackedFile, zipPacked } from "../src/shared/zip.ts";

/** Bytes that deflate a little, as a picture does: noise with runs in it, the same for a seed. */
function noise(length: number, seed: number): Uint8Array {
  const bytes = new Uint8Array(length);
  let state = seed >>> 0;
  for (let at = 0; at < length; at += 1) {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    bytes[at] = at % 64 < 40 ? state >>> 24 : 7;
  }
  return bytes;
}

/** A file packed here, as zipSync packs it. */
function packed(name: string, bytes: Uint8Array, deflated = true): PackedFile {
  return {
    name,
    size: bytes.length,
    crc: crc32(bytes),
    data: deflated ? deflateSync(bytes) : bytes,
    deflated,
  };
}

// A time of a Saturday afternoon, and one of the last day of 2099 that zip takes.
const TIME = new Date(2026, 11, 12, 15, 7, 31).getTime();

describe("a zip of files packed beforehand", () => {
  it("is byte for byte what fflate's zipSync writes, of any files and names", async () => {
    await fc.assert(
      fc.property(
        fc.uniqueArray(
          fc.record({
            name: fc.oneof(
              fc.stringMatching(/^[a-z0-9/._-]{1,40}$/),
              fc.string({ minLength: 1, maxLength: 12, unit: "grapheme" }),
            ),
            length: fc.integer({ min: 0, max: 5000 }),
            seed: fc.integer(),
            stored: fc.boolean(),
          }),
          { maxLength: 8, selector: (file) => file.name },
        ),
        // From the second day of 1980 to the last but one of 2099, in any time zone.
        fc.integer({ min: 315_619_200_000, max: 4_102_358_400_000 }),
        (files, time) => {
          // In the order of the keys of the object, as zipSync takes them.
          const record = Object.fromEntries(
            files.map(({ name, length, seed, stored }) => [
              name,
              [noise(length, seed), stored ? { level: 0 } : {}] as const,
            ]),
          );
          const expected = zipSync(record as unknown as Zippable, {
            mtime: time,
          });
          const made = zipPacked(
            Object.entries(record).map(([name, [bytes, options]]) =>
              packed(name, bytes, options.level !== 0),
            ),
            time,
          );
          assert.deepEqual(made, expected);
        },
      ),
      { numRuns: 300 },
    );
  });

  it("dates each file to two seconds in local time, as zip does, from 1980 to 2099 only", () => {
    const stamp = dosTime(TIME);
    assert.equal(stamp >>> 25, 2026 - 1980);
    assert.equal((stamp >>> 21) & 15, 12);
    assert.equal((stamp >>> 16) & 31, 12);
    assert.equal((stamp >>> 11) & 31, 15);
    assert.equal((stamp >>> 5) & 63, 7);
    assert.equal((stamp & 31) * 2, 30);
    assert.throws(() => dosTime(new Date(1979, 11, 31).getTime()), /1980/);
    assert.throws(() => dosTime(new Date(2100, 0, 1).getTime()), /2099/);
  });

  it("refuses what would take zip64, rather than writing a broken archive", () => {
    const huge = { ...packed("a", new Uint8Array(1)), size: 2 ** 32 };
    assert.throws(() => zipPacked([huge], TIME), /zip64/);
    const many = Array.from({ length: 0x10000 }, (_, at) => ({
      name: `${at}`,
      size: 0,
      crc: 0,
      data: new Uint8Array(0),
      deflated: false,
    }));
    assert.throws(() => zipPacked(many, TIME), /zip64/);
  });
});

describe("zipping files side by side in threads", () => {
  it("deflates small files at once and large ones in a thread, to the same bytes as zipSync", async () => {
    const files = {
      "project.json": new TextEncoder().encode('{"name":"Box"}'),
      "resources/a.png": noise(ON_THREAD + 1, 1),
      "resources/b.jpg": noise(ON_THREAD * 2, 2),
      "empty.txt": new Uint8Array(0),
    };
    const zipped = await zipFiles(files, TIME);
    assert.deepEqual(zipped, zipSync(files, { mtime: TIME }));
    assert.deepEqual(
      unzipSync(zipped)["resources/b.jpg"],
      files["resources/b.jpg"],
    );
  });

  it("deflates on a thread exactly as deflateSync does", async () => {
    const bytes = noise(ON_THREAD, 3);
    assert.deepEqual(
      await inlineWork.run("deflate", bytes),
      deflateSync(bytes),
    );
  });

  it("gives the work the large files only", async () => {
    const asked: number[] = [];
    const work: Work = {
      run: async (job, input) => {
        assert.equal(job, "deflate");
        asked.push((input as Uint8Array).length);
        return inlineWork.run(job, input);
      },
    };
    const small = await packedFile("a", noise(10, 4), work);
    const large = await packedFile("b", noise(ON_THREAD, 5), work);
    assert.deepEqual(asked, [ON_THREAD]);
    assert.deepEqual(small.data, deflateSync(noise(10, 4)));
    assert.equal(large.crc, crc32(noise(ON_THREAD, 5)));
    assert.deepEqual(
      await zipFiles({ a: noise(10, 4), b: noise(ON_THREAD, 5) }, TIME, work),
      zipSync({ a: noise(10, 4), b: noise(ON_THREAD, 5) }, { mtime: TIME }),
    );
  });

  it("keeps this thread free while the pictures of a plate are deflated, the budget", async () => {
    const pool = new WorkPool(
      () => new Worker(new URL("../src/main/work/index.ts", import.meta.url)),
    );
    try {
      // Six pictures of a megabyte, which zipSync deflated here for about a second.
      const files = Object.fromEntries(
        Array.from({ length: 6 }, (_, at) => [
          `resources/${at}.png`,
          noise(1_000_000, at + 10),
        ]),
      );
      // The threads started first, as after the first export.
      await pool.run("deflate", noise(ON_THREAD, 9));
      let last = performance.now();
      let worst = 0;
      const timer = setInterval(() => {
        const now = performance.now();
        worst = Math.max(worst, now - last);
        last = now;
      }, 5);
      const zipped = await zipFiles(files, TIME, pool);
      clearInterval(timer);
      assert.deepEqual(
        unzipSync(zipped)["resources/5.png"],
        files["resources/5.png"],
      );
      // The longest this thread didn't answer, under a quarter of a second.
      assert.ok(worst < 250, `blocked ${Math.round(worst)} ms`);
    } finally {
      await pool.close();
    }
  });
});
