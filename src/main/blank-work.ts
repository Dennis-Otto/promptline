/**
 * The blanks on a scan of the O1's board found in the threads of the work: first roughly
 * in one, then the rim of each followed and its shape fitted, which takes the most of the
 * time where many lie on the board and needs none of the others, in shares side by side:
 * the first where they were found, so that a blank alone starts no thread more. They come
 * out as findBlanks finds them in one go.
 */
import {
  type Blank,
  type BlankStage,
  type BlanksFound,
  fittedStage,
  largestFirst,
  type RoughTrace,
} from "../shared/camera/blank.ts";
import type { Rgba } from "../shared/camera/lens.ts";
import type { Point } from "../shared/document/bed.ts";
import type { BlankSearch, Work } from "./work/jobs.ts";
import { SIDE_THREADS } from "./work/thread.ts";

/** The least length of rims in mm that a thread is given, about a second's work, so that few blanks start none in vain. */
export const LEAST_SHARE = 800;

/** The length of the loops of a blank found roughly, in mm. */
function rimLength({ loops }: RoughTrace): number {
  return loops.reduce(
    (sum, loop) =>
      loop.reduce((length, [x, y], at) => {
        const [nx, ny] = loop[(at + 1) % loop.length] as Point;
        return length + Math.hypot(nx - x, ny - y);
      }, sum),
    0,
  );
}

/**
 * The places of blanks shared out, at most among `most`, each with `least` mm of rim or
 * more where there is as much: the longest first, each to the share with the least yet.
 */
export function sharesOf(
  blanks: readonly RoughTrace[],
  most: number = SIDE_THREADS,
  least: number = LEAST_SHARE,
): number[][] {
  const lengths = blanks.map(rimLength);
  const whole = lengths.reduce((sum, length) => sum + length, 0);
  const many = Math.min(
    most,
    blanks.length,
    Math.max(1, Math.floor(whole / least)),
  );
  const shares = Array.from({ length: many }, () => ({
    places: [] as number[],
    length: 0,
  }));
  for (const at of [...lengths.keys()].sort(
    (one, two) => (lengths[two] as number) - (lengths[one] as number),
  )) {
    const share = shares.reduce((short, each) =>
      each.length < short.length ? each : short,
    );
    share.places.push(at);
    share.length += lengths[at] as number;
  }
  return shares.map(({ places }) => places);
}

/** The pixels of a photo in memory that the threads share, which is copied to none of them. */
function shared({ data, width, height }: Rgba): Rgba {
  const pixels = new Uint8ClampedArray(new SharedArrayBuffer(data.length));
  pixels.set(data);
  return { data: pixels, width, height };
}

/**
 * The blanks on a scan, each stage as it is done, as findBlanks finds them, in shares as
 * sharesOf makes them.
 */
export async function tracedApart(
  work: Work,
  search: BlankSearch,
  progress?: (stage: BlankStage) => void,
  most?: number,
  least?: number,
): Promise<BlanksFound> {
  const started = performance.now();
  const { scale } = search;
  const photo = shared(search.photo);
  const { blanks: rough, stripes } = await work.run("roughBlanks", {
    ...search,
    photo,
  });
  const roughDone = performance.now();
  const loops: Point[][][] = rough.map((each) => each.loops);
  const of = rough.length;
  progress?.({ stage: "rough", loops: [...loops], done: 0, of });
  let done = 0;
  let rimDone = roughDone;
  const traced = new Array<Blank | null>(of).fill(null);
  await Promise.all(
    sharesOf(rough, most, least).map(async (places, share) => {
      const found = await work.run(
        share === 0 ? "tracedBlanks" : "tracedShare",
        {
          photo,
          scale,
          stripes,
          blanks: places.map((at) => rough[at] as RoughTrace),
        },
        (followed) => {
          loops[places[followed.at] as number] = followed.loops;
          done += 1;
          rimDone = performance.now();
          progress?.({ stage: "rim", loops: [...loops], done, of });
        },
      );
      for (const [index, at] of places.entries()) {
        traced[at] = found[index] as Blank | null;
      }
    }),
  );
  const blanks = largestFirst(traced);
  progress?.(fittedStage(blanks));
  const fitDone = performance.now();
  return {
    blanks,
    times: {
      rough: roughDone - started,
      rim: rimDone - roughDone,
      fit: fitDone - rimDone,
      total: fitDone - started,
    },
  };
}
