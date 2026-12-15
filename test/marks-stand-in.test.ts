import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  cutOut,
  marksCutter,
  marksLaser,
  readMarksStandIn,
  type StandInHost,
} from "../src/main/marks-stand-in.ts";
import { MARK_SCALE, MARK_WINDOW } from "../src/main/x1/laser.ts";
import type { Rgba } from "../src/shared/camera/lens.ts";

/** A picture of 4×2 px, each pixel's red its index. */
const PICTURE: Rgba = {
  width: 4,
  height: 2,
  data: new Uint8ClampedArray(
    Array.from({ length: 8 }, (_, at) => [at, 0, 0, 255]).flat(),
  ),
};
const FAR = {
  src: "data:image/png;base64,ZmFy",
  x: 10,
  y: 20,
  width: 40,
  height: 20,
};
const NEAR = { ...FAR, src: "data:image/png;base64,bmVhcg==" };

/** A host that names a file, counts its reads, and decodes the near picture alone. */
function host(files: Record<string, unknown>): StandInHost & {
  file: string | undefined;
  reads: number;
} {
  const made = {
    file: Object.keys(files)[0] as string | undefined,
    reads: 0,
    named: () => made.file,
    read: (file: string) => {
      made.reads += 1;
      return JSON.stringify(files[file]);
    },
    decode: (src: string) => (src === NEAR.src ? PICTURE : null),
  };
  return made;
}

/** A device whose own calls say they are its own. */
class Real {
  readonly name = "real";
  status() {
    return { paired: false, name: this.name };
  }
  capture() {
    return "real capture";
  }
  lastScan() {
    return "real scan";
  }
  other() {
    return this.name;
  }
}

describe("the stand-in of the cameras for aligning to marks", () => {
  it("reads the pictures that have all they need", () => {
    const read = readMarksStandIn(
      JSON.stringify({ far: FAR, near: { src: "x" }, scan: 3 }),
    );
    assert.deepEqual(read, { far: FAR, near: undefined, scan: undefined });
    assert.deepEqual(readMarksStandIn("{}"), {
      far: undefined,
      near: undefined,
      scan: undefined,
    });
  });

  it("cuts a close photo from the fine picture, clear beyond it", () => {
    const { image, corner } = cutOut(PICTURE, FAR, [15, 25]);
    assert.deepEqual(corner, [15 - MARK_WINDOW / 2, 25 - MARK_WINDOW / 2]);
    const side = MARK_WINDOW * MARK_SCALE;
    assert.equal(image.width, side);
    // The pixel at the point: 5 mm right of the picture's corner, 5 mm down, so the
    // picture's pixel (0, 0) at 0.1 px/mm.
    const middle = ((side / 2) * side + side / 2) * 4;
    assert.deepEqual(
      [...image.data.subarray(middle, middle + 4)],
      [0, 0, 0, 255],
    );
    // Above the picture: clear.
    assert.deepEqual([...image.data.subarray(0, 4)], [0, 0, 0, 0]);
    const right = cutOut(PICTURE, FAR, [45, 35]);
    const at = ((side / 2) * side + side / 2) * 4;
    assert.deepEqual(
      [...right.image.data.subarray(at, at + 4)],
      [7, 0, 0, 255],
    );
  });

  it("stands in for the X1 where a file names an overview photo, else leaves it be", async () => {
    const files = host({ "one.json": { far: FAR, near: NEAR } });
    const laser = marksLaser(new Real(), files) as unknown as Real & {
      capture: (camera: string, thickness: number) => Promise<unknown>;
      captureMarks: (
        points: [number, number][],
        thickness: number,
        ask: () => Promise<boolean>,
        progress?: (done: number, of: number) => void,
      ) => Promise<{
        result: string;
        shots?: ({ at: unknown; corner: unknown } | null)[];
      }>;
    };
    assert.equal(laser.status().name, "xTool X1");
    assert.equal(laser.status().paired, true);
    assert.equal(laser.other(), "real");
    assert.equal(laser.name, "real");
    const capture = (await laser.capture("far", 3)) as {
      photo: { camera: string; thickness: number; x: number };
    };
    assert.equal(capture.photo.camera, "far");
    assert.equal(capture.photo.thickness, 3);
    assert.equal(capture.photo.x, 10);
    assert.equal(files.reads, 1);
    // The head asks before it moves.
    const declined = await laser.captureMarks([[15, 25]], 3, async () => false);
    assert.deepEqual(declined, { result: "declined" });
    const progress: string[] = [];
    const taken = await laser.captureMarks(
      [
        [15, 25],
        [20, 30],
      ],
      3,
      async () => true,
      (done, of) => progress.push(`${done}/${of}`),
    );
    assert.equal(taken.result, "taken");
    assert.equal(taken.shots?.length, 2);
    assert.deepEqual(taken.shots?.[0]?.at, [15, 25]);
    assert.deepEqual(progress, ["1/2", "2/2"]);
    const quiet = await laser.captureMarks([[15, 25]], 3, async () => true);
    assert.equal(quiet.result, "taken");
    // Without a fine picture, or one that doesn't decode, no close photos.
    const bare = marksLaser(
      new Real(),
      host({ "two.json": { far: FAR } }),
    ) as unknown as typeof laser;
    assert.deepEqual(
      (await bare.captureMarks([[15, 25]], 3, async () => true)).shots,
      [null],
    );
    const unreadable = marksLaser(
      new Real(),
      host({ "three.json": { far: FAR, near: FAR } }),
    ) as unknown as typeof laser;
    assert.deepEqual(
      (await unreadable.captureMarks([[15, 25]], 3, async () => true)).shots,
      [null],
    );
    // A file without an overview photo, or none named: the real X1.
    const real = marksLaser(new Real(), host({ "four.json": { scan: FAR } }));
    assert.equal(real.status().paired, false);
    const none = host({});
    assert.equal(marksLaser(new Real(), none).capture(), "real capture");
    assert.equal(none.reads, 0);
    // Another file named: read once again.
    files.file = "one.json";
    laser.status();
    assert.equal(files.reads, 1);
  });

  it("stands in for the C1 where a file names a scan", async () => {
    const cutter = marksCutter(
      new Real(),
      host({ "scan.json": { scan: FAR } }),
    ) as unknown as Omit<Real, "lastScan"> & {
      lastScan: () => Promise<{ photo: { camera: string } }>;
    };
    assert.equal(cutter.status().name, "xTool C1");
    assert.equal((await cutter.lastScan()).photo.camera, "scan");
    const real = marksCutter(new Real(), host({ "far.json": { far: FAR } }));
    assert.equal(real.lastScan(), "real scan");
  });
});
