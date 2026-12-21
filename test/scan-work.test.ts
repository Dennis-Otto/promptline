/**
 * The print and the free sheet on a scan or a photo under the drawing, found in the
 * thread of the work exactly as in the main process.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Worker } from "node:worker_threads";
import { cutterHandlers } from "../src/main/c1/ipc.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import { photoCutHandlers } from "../src/main/photo-cut.ts";
import { freeZoneOf, loopsOf } from "../src/main/scan-work.ts";
import { inlineWork, type Work } from "../src/main/work/jobs.ts";
import { WorkThread } from "../src/main/work/thread.ts";
import type { LaserIpc } from "../src/main/x1/ipc.ts";
import { scanFreeZone } from "../src/shared/camera/free.ts";
import type { Rgba } from "../src/shared/camera/lens.ts";
import { scanLoops } from "../src/shared/camera/scan-cut.ts";
import type { BedPhoto } from "../src/shared/document/bed.ts";
import { History } from "../src/shared/document/history.ts";
import { createDocument } from "../src/shared/document/model.ts";

/** A sheet on the mat of the C1 with a print and a burn on it, 120 × 90 mm at 4 px/mm. */
function sheet(): Rgba {
  const [width, height] = [480, 360];
  const data = new Uint8ClampedArray(width * height * 4);
  const boxes: [number, number, number, number, number[]][] = [
    [0, 0, 120, 90, [140, 140, 170]],
    // The lines of the grid of the mat, each inch.
    ...[25.5, 50.75, 76.25, 101.5].map(
      (at): [number, number, number, number, number[]] => [
        at,
        0,
        0.5,
        90,
        [200, 200, 215],
      ],
    ),
    [15, 12, 90, 66, [235, 230, 215]],
    [25, 20, 20, 14, [200, 40, 40]],
    [60, 30, 18, 18, [60, 42, 28]],
  ];
  for (const [left, top, wide, high, colour] of boxes) {
    for (let y = top * 4; y < (top + high) * 4; y += 1) {
      for (let x = left * 4; x < (left + wide) * 4; x += 1) {
        data.set([...colour, 255], (y * width + x) * 4);
      }
    }
  }
  return { data, width, height };
}

const PHOTO: BedPhoto = {
  src: "data:image/png;base64,AAAA",
  x: 5,
  y: 7,
  width: 120,
  height: 90,
  taken: "2026-12-22T08:00:00.000Z",
  camera: "scan",
  thickness: 0,
};
const BED = { shown: true, kept: false, photo: PHOTO };

/** The work in the process itself, which records the jobs and may do something before each. */
function recorded(before: () => void = () => {}) {
  const jobs: { readonly job: string; readonly src: string }[] = [];
  const work: Work = {
    run: async (job, input, progress) => {
      const { photo } = input as unknown as { photo: BedPhoto };
      jobs.push({ job, src: photo.src });
      before();
      return inlineWork.run(job, input, progress);
    },
  };
  return { jobs, work };
}

/** The handlers of a device by their channels. */
function handlers() {
  const map = new Map<string, () => unknown>();
  const ipc: LaserIpc = {
    handle: (channel, run) => {
      map.set(channel, run as never);
    },
  };
  return {
    ipc,
    call: (channel: string) => Promise.resolve(map.get(channel)?.()),
  };
}

const scanned = () => new History({ ...createDocument(), bed: BED });

describe("the print and the free sheet on a scan", () => {
  it("are found in the thread as in the main process", async () => {
    const image = sheet();
    const pixels = () => image;
    const work = new WorkThread(
      () => new Worker(new URL("../src/main/work/index.ts", import.meta.url)),
    );
    try {
      const loops = scanLoops(PHOTO, pixels, 1.5);
      assert.equal(loops.length, 2);
      assert.deepEqual(await loopsOf(work, PHOTO, pixels, 1.5), loops);
      // Burns left uncut, and as a photo of the X1.
      const kinds = { burns: true };
      const print = scanLoops(PHOTO, pixels, 1.5, undefined, kinds);
      assert.equal(print.length, 1);
      assert.deepEqual(await loopsOf(work, PHOTO, pixels, 1.5, kinds), print);
      const zone = scanFreeZone(BED, pixels, 3);
      assert.ok(zone && zone.length > 0);
      assert.deepEqual(await freeZoneOf(work, BED, pixels, 3), zone);
    } finally {
      await work.close();
    }
  });

  it("take no job where there is no picture to look at", async () => {
    const { jobs, work } = recorded();
    assert.deepEqual(await loopsOf(work, PHOTO, () => null, 1.5), []);
    assert.equal(await freeZoneOf(work, BED, () => null, 3), null);
    assert.equal(await freeZoneOf(work, undefined, sheet, 3), null);
    assert.equal(
      await freeZoneOf(
        work,
        { ...BED, photo: { ...PHOTO, camera: "far" } },
        sheet,
        3,
      ),
      null,
    );
    assert.deepEqual(jobs, []);
  });

  it("are asked of the thread by the window and the chat, without the bytes of the picture", async () => {
    const { jobs, work } = recorded();
    const history = scanned();
    const cutter = {
      picture: sheet,
      lastScan: async () => ({ photo: PHOTO, zone: [], pieces: [] }),
      status: () => ({ paired: true }),
    } as never;
    const window = handlers();
    cutterHandlers(
      window.ipc,
      cutter,
      history,
      () => {},
      undefined,
      undefined,
      undefined,
      work,
    );
    await window.call("cutter-cut");
    await window.call("cutter-free");
    const far = new History({
      ...createDocument(),
      bed: { ...BED, photo: { ...PHOTO, camera: "far" } },
    });
    const x1 = handlers();
    photoCutHandlers(x1.ipc, sheet, far, () => {}, undefined, work);
    await x1.call("laser-cut-print");
    const space = {
      history,
      client: "Test agent",
      changed: () => {},
      cutter,
      work,
    };
    const run = (name: string, args: unknown) =>
      TOOLS.find((each) => each.name === name)?.run(space, args as never);
    await run("cut_scan", { fetch: false });
    await run("set_material_zone", { scan: true });
    assert.deepEqual(
      jobs,
      [
        "scanLoops",
        "scanFreeZone",
        "scanLoops",
        "scanLoops",
        "scanFreeZone",
      ].map((job) => ({ job, src: "" })),
    );
  });

  it("go onto the drawing as it is by then, the free sheet only while its scan lies there", async () => {
    // The user hides the photo while the thread looks: it stays hidden.
    const history = scanned();
    const hide = () => {
      history.commit({
        label: "Hide",
        author: { kind: "user" },
        operations: [
          {
            type: "set-bed",
            bed: { ...(history.document.bed ?? BED), shown: false },
          },
        ],
      });
    };
    const cutter = { picture: sheet } as never;
    const window = handlers();
    cutterHandlers(
      window.ipc,
      cutter,
      history,
      () => {},
      undefined,
      undefined,
      undefined,
      recorded(hide).work,
    );
    await window.call("cutter-free");
    assert.equal(history.document.bed?.shown, false);
    assert.ok((history.document.bed?.zone ?? []).length > 0);
    // Another scan, or none, came in its place: the zone found isn't of it.
    const other = scanned();
    const remove = () => {
      other.commit({
        label: "Remove",
        author: { kind: "user" },
        operations: [{ type: "set-bed", bed: null }],
      });
    };
    const late = handlers();
    cutterHandlers(
      late.ipc,
      cutter,
      other,
      () => {},
      undefined,
      undefined,
      undefined,
      recorded(remove).work,
    );
    assert.deepEqual(await late.call("cutter-free"), {
      ok: false,
      problem: "no-scan",
      message: "The drawing has no scan of the C1 under it.",
    });
    assert.equal(other.document.bed, undefined);
  });
});
