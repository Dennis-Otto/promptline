import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { type JobEvent, PictureJobs } from "../src/main/picture-jobs.ts";
import {
  keyPictures,
  type PictureHost,
  pictureRequest,
  type ShownPicture,
} from "../src/main/pictures.ts";
import { startRegionEdit } from "../src/main/region-job.ts";
import { inlineWork, type Work } from "../src/main/work/jobs.ts";
import { letteringLaid } from "../src/shared/document/lettering-picture.ts";
import { finishedDraft, regionFiles } from "../src/shared/drafts.ts";
import { decodePng, encodePng, type Pixels } from "../src/shared/png.ts";
import {
  apiMask,
  composited,
  feathered,
  markedRegion,
} from "../src/shared/region-edit.ts";
import { tempFolder } from "./temp.ts";

const SIDE = 40;

/** A picture of SIDE by SIDE pixels, a disc of a colour on a plain background, clear where asked. */
function disc(colour: readonly number[], clear = false): Pixels {
  const rgba = new Uint8Array(SIDE * SIDE * 4);
  for (let y = 0; y < SIDE; y += 1) {
    for (let x = 0; x < SIDE; x += 1) {
      const inside = Math.hypot(x - SIDE / 2, y - SIDE / 2) < SIDE / 4;
      rgba.set(
        inside ? [...colour, 255] : clear ? [0, 0, 0, 0] : [250, 250, 250, 255],
        (y * SIDE + x) * 4,
      );
    }
  }
  return { width: SIDE, height: SIDE, rgba };
}

const RED = [200, 30, 30];
const BLUE = [30, 30, 200];
/** The left half of the picture changes. */
const region = new Float32Array(SIDE * SIDE).map((_, at) =>
  at % SIDE < SIDE / 2 ? 1 : 0,
);
const original = disc(BLUE);

/** The work done here, its jobs noted by their names. */
function noted() {
  const jobs: string[] = [];
  const work: Work = {
    run: (job, input, progress) => {
      jobs.push(job);
      return inlineWork.run(job, input, progress);
    },
  };
  return { jobs, work };
}

/** An API that answers each request with a picture, and what it was sent. */
function api(picture: Uint8Array) {
  const sent: FormData[] = [];
  return {
    sent,
    fetcher: async (_url: string, init: RequestInit) => {
      if (init.body instanceof FormData) {
        sent.push(init.body);
      }
      return new Response(
        JSON.stringify({
          data: [{ b64_json: Buffer.from(picture).toString("base64") }],
          usage: { input_tokens: 10, output_tokens: 1000 },
        }),
      );
    },
  };
}

/** What the pictures need of the app, their files in a folder. */
function hostOf(folder: string, work?: Work): PictureHost {
  return {
    program: async () => null,
    home: folder,
    attached: {
      add: () => {},
      read: (file) => new Uint8Array(readFileSync(file)),
    },
    show: () => {},
    folder: () => folder,
    work,
  };
}

describe("a new picture as its request wants it", () => {
  it("gets a clear background where the model left one, and stays as it came where it is clear", () => {
    const made = finishedDraft(encodePng(disc(RED)), true) as Uint8Array;
    const pixels = decodePng(made) as Pixels;
    assert.equal(pixels.rgba[3], 0);
    const middle = (SIDE * (SIDE / 2) + SIDE / 2) * 4;
    assert.deepEqual(
      [...pixels.rgba.subarray(middle, middle + 4)],
      [...RED, 255],
    );
    assert.equal(finishedDraft(encodePng(disc(RED, true)), true), "kept");
    // One whose background isn't plain keeps it.
    const noise = disc(RED);
    noise.rgba.forEach((_, at) => {
      noise.rgba[at] = at % 4 === 3 ? 255 : (at * 7919) % 256;
    });
    assert.equal(finishedDraft(encodePng(noise), true), "kept");
    assert.equal(finishedDraft(encodePng(disc(RED)), false), "kept");
    assert.equal(finishedDraft(new Uint8Array([1, 2, 3]), true), "unreadable");
  });

  it("is laid into its region alone, and the model gets the region marked or as a mask", () => {
    const edit = { original, region };
    const made = finishedDraft(encodePng(disc(RED)), false, edit);
    assert.deepEqual(
      decodePng(made as Uint8Array)?.rgba,
      composited(original, disc(RED), feathered(region, SIDE, SIDE)).rgba,
    );
    assert.deepEqual(regionFiles(edit, true), {
      files: {
        original: encodePng(original),
        marked: encodePng(markedRegion(original, region)),
      },
    });
    assert.deepEqual(regionFiles(edit, false), {
      files: {
        original: encodePng(original),
        mask: encodePng(apiMask(region, SIDE, SIDE), true),
      },
    });
  });

  it("of a design whose name changes is laid into the room of the name, and shown with what it is for", async () => {
    const edit = { original: disc([0, 0, 0]), region, lettering: true };
    const made = finishedDraft(encodePng(disc([12, 12, 12])), false, edit);
    assert.deepEqual(
      decodePng(made as Uint8Array)?.rgba,
      letteringLaid(edit.original, region, disc([12, 12, 12])).rgba,
    );
    const { fetcher } = api(encodePng(disc([12, 12, 12])));
    const box = { x: 0, y: 0, width: 10, height: 10 };
    const lettering = { id: "sign", text: "Sommer", area: box, frame: box };
    const pictures: ShownPicture[] = [];
    await keyPictures(
      {
        ...hostOf(tempFolder("promptline-drafts-")),
        show: (all) => pictures.push(...all),
      },
      "key",
      fetcher,
      pictureRequest("a name", 1, [], undefined, { region: edit, lettering }),
    );
    assert.deepEqual(
      pictures.map((each) => each.lettering),
      [lettering],
    );
  });

  it("has its pixels worked on by the threads, never by the main process", async () => {
    const { jobs, work } = noted();
    const { sent, fetcher } = api(encodePng(disc(RED)));
    const host = hostOf(tempFolder("promptline-drafts-"), work);
    const made = await keyPictures(host, "key", fetcher, {
      prompt: "a hat",
      count: 1,
      from: [],
      clear: true,
      region: { original, region },
    });
    assert.ok("files" in made);
    assert.equal(
      path.basename(String(made.files[0])),
      "picture-1-1-1-region.png",
    );
    assert.deepEqual(jobs, ["regionFiles", "finishedDraft"]);
    assert.deepEqual(
      [...new Set(sent[0]?.keys())].filter((key) => /image|mask/.test(key)),
      ["image[]", "mask"],
    );
    // The picture and the mask of the window are read there too.
    const started = await startRegionEdit(
      {
        read: () => encodePng(original),
        generate: async () => ({ files: [] }),
        start: () => "pictures-1",
        work,
      },
      { file: "a.png", mask: encodePng(disc(RED, true)), prompt: "a hat" },
    );
    assert.deepEqual(started, { job: "pictures-1" });
    assert.equal(jobs.at(-1), "regionEdit");
  });
});

describe("a job of pictures that were made and paid", () => {
  const make = (host: PictureHost, count: number) => {
    const { fetcher } = api(encodePng(disc(RED)));
    return (run: Parameters<Parameters<PictureJobs["start"]>[1]>[0]) =>
      keyPictures(
        host,
        "key",
        fetcher,
        { prompt: "a fox", count, from: [] },
        run,
      );
  };

  it("is done with its cost where its first picture can't be placed, nor what comes at its end", async () => {
    const events: JobEvent[] = [];
    const failed: unknown[] = [];
    const jobs = new PictureJobs(
      (event) => events.push(event),
      1000,
      undefined,
      undefined,
      undefined,
      (error) => failed.push((error as Error).message),
    );
    const job = jobs.start(3, make(hostOf(tempFolder("promptline-job-")), 3), {
      first: () => {
        throw new Error("No place for it.");
      },
      ready: () => {
        throw new Error("Nor later.");
      },
    });
    const made = await jobs.wait(job);
    assert.ok(made && "files" in made);
    assert.equal(made.files.length, 3);
    assert.ok((made.cost ?? 0) > 0);
    assert.deepEqual(events.at(-1), {
      type: "picture-job",
      id: job,
      state: "done",
      count: 3,
      cost: made.cost,
    });
    assert.deepEqual(failed, ["No place for it.", "Nor later."]);
    // Without anyone who hears of it, the job is done all the same.
    const quiet = new PictureJobs(() => {}, 1000);
    const other = quiet.start(
      1,
      async () => ({ files: ["a.png"] }),
      () => {
        throw new Error("Nor here.");
      },
    );
    assert.deepEqual(await quiet.wait(other), { files: ["a.png"] });
  });

  it("keeps the others where one draft fails, and counts what all of them cost", async () => {
    const host = hostOf(tempFolder("promptline-job-one-"));
    let read = 0;
    const failing: PictureHost = {
      ...host,
      attached: {
        add: host.attached.add,
        read: (file) => {
          read += 1;
          if (read === 1) {
            throw new Error("The disk is full.");
          }
          return host.attached.read(file);
        },
      },
      // Read for the WebP that a picture may be, before anything else.
      convert: async () => ({ unavailable: "closed" }),
    };
    const jobs = new PictureJobs(() => {}, 1000);
    const all = await jobs.wait(jobs.start(3, make(host, 3)));
    const two = await jobs.wait(jobs.start(3, make(failing, 3)));
    assert.ok(two && "files" in two && all && "files" in all);
    assert.equal(two.files.length, 2);
    assert.equal(two.cost, all.cost);
  });
});
