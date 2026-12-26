import assert from "node:assert/strict";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { after, describe, it } from "node:test";
import {
  MAX_SAMPLE_FILE,
  MaterialStore,
  markedBox,
  readMaterialLibrary,
  writeMaterialLibrary,
} from "../src/main/material-store.ts";
import type { Rgba } from "../src/shared/camera/lens.ts";
import type { Bed } from "../src/shared/document/bed.ts";
import {
  EMPTY_LIBRARY,
  type LibraryView,
} from "../src/shared/document/material-library.ts";
import { MATERIALS } from "../src/shared/document/materials.ts";
import { tempFolder } from "./temp.ts";

const folder = tempFolder("promptline-materials-");
after(() => rmSync(folder, { recursive: true, force: true }));

/** A picture of green felt, its grey changing a little from pixel to pixel. */
function feltPicture(width = 120, height = 80): Rgba {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let at = 0; at < width * height; at += 1) {
    const change = ((at * 7919) % 13) - 6;
    data.set([60 + change, 140 + change, 80 + change, 255], at * 4);
  }
  return { data, width, height };
}

/** A codec that reads every picture as felt, and none of the bytes [0]. */
const CODEC = {
  decode: (bytes: Uint8Array) => (bytes[0] === 0 ? null : feltPicture()),
  jpeg: () => new Uint8Array([1, 2, 3]),
};

const NOW = () => new Date("2026-12-08T10:00:00.000Z");

function bed(overrides: Partial<Bed> = {}): Bed {
  return {
    shown: true,
    kept: true,
    photo: {
      src: "data:image/jpeg;base64,AQID",
      x: 0,
      y: 0,
      width: 60,
      height: 40,
      taken: "2026-12-08T09:00:00.000Z",
      camera: "near",
      thickness: 3,
    },
    ...overrides,
  };
}

describe("the box that the page marks", () => {
  it("is taken where its numbers are right", () => {
    assert.deepEqual(markedBox({ x: -1, y: 2, width: 3, height: 4, z: 1 }), {
      x: -1,
      y: 2,
      width: 3,
      height: 4,
    });
    for (const wrong of [
      null,
      { x: "1", y: 2, width: 3, height: 4 },
      { x: 1, y: Number.NaN, width: 3, height: 4 },
      { x: 1, y: 2, width: 0, height: 4 },
      { x: 1, y: 2, width: 3, height: 1e7 },
      { x: 1, y: 2, width: 1e7, height: 4 },
      { x: 1, y: 2, width: 3, height: "4" },
    ]) {
      assert.equal(markedBox(wrong), null, JSON.stringify(wrong));
    }
  });
});

describe("the file of the library", () => {
  it("is read leniently and written with its format", () => {
    const file = path.join(folder, "library.json");
    assert.deepEqual(readMaterialLibrary(file), EMPTY_LIBRARY);
    writeFileSync(file, "{ not json");
    assert.deepEqual(readMaterialLibrary(file), EMPTY_LIBRARY);
    writeMaterialLibrary(file, { materials: [], hidden: ["slate"] });
    assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), {
      format: "promptline-materials",
      version: 1,
      materials: [],
      hidden: ["slate"],
    });
    assert.deepEqual(readMaterialLibrary(file), {
      materials: [],
      hidden: ["slate"],
    });
  });
});

describe("the store of the library", () => {
  it("lists Promptline's materials until the user changes them, and keeps changes in its file", () => {
    const file = path.join(folder, "materials.json");
    const store = new MaterialStore(file, CODEC, NOW);
    assert.deepEqual(store.list(), MATERIALS);
    assert.equal(store.view().restorable, false);
    const heard: LibraryView[] = [];
    store.onChange((view) => heard.push(view));
    const cork = store.add("  Kork ", { thickness: 3, laser: {}, kerf: 0.1 });
    assert.equal(cork.id, "own-kork");
    assert.equal(cork.kerf, 0.1);
    // The same name again gets a number.
    assert.equal(
      store.add("kork", { thickness: 3, laser: {} }).name.en,
      "kork 2",
    );
    store.save({ ...store.find("slate"), thickness: 6 });
    store.remove("plywood-6");
    assert.equal(heard.length, 4);
    assert.equal(heard.at(-1)?.restorable, true);
    // Another start reads the same.
    const again = new MaterialStore(file);
    assert.deepEqual(again.list(), store.list());
    assert.equal(again.find("slate").thickness, 6);
    assert.throws(
      () => again.find("plywood-6"),
      /no material plywood-6: list_materials/,
    );
    again.restore(["plywood-6"]);
    assert.equal(again.find("plywood-6").id, "plywood-6");
    assert.equal(again.find("slate").thickness, 6);
    again.restore();
    assert.equal(again.find("slate").thickness, 5);
    assert.equal(again.find("plywood-6").id, "plywood-6");
    assert.equal(again.find("own-kork").id, "own-kork");
  });

  it("changes nothing where its file can't be written, so that trying again makes one material", () => {
    const where = path.join(folder, "gone");
    const store = new MaterialStore(path.join(where, "materials.json"));
    const heard: LibraryView[] = [];
    store.onChange((view) => heard.push(view));
    // The folder isn't there, as a drive that is gone.
    assert.throws(
      () => store.add("Kork", { thickness: 3, laser: {} }),
      /ENOENT/,
    );
    assert.deepEqual(store.list(), MATERIALS);
    assert.equal(heard.length, 0);
    mkdirSync(where);
    assert.equal(
      store.add("Kork", { thickness: 3, laser: {} }).name.en,
      "Kork",
    );
    assert.equal(heard.length, 1);
  });

  it("keeps the ids of Promptline's deleted materials theirs", () => {
    const store = new MaterialStore(null);
    store.remove("slate");
    assert.equal(
      store.add("slate", { thickness: 5, laser: {} }).id,
      "own-slate",
    );
    const named = store.add("Schiefer", { thickness: 5, laser: {} });
    assert.equal(named.name.en, "Schiefer");
  });

  it("refuses a wrong material and the deletion of one it lacks", () => {
    const store = new MaterialStore(null);
    assert.throws(
      () => store.save({ id: "x", name: "", thickness: 3 }),
      /needs an id/,
    );
    assert.throws(() => store.remove("own-nothing"), /no material own-nothing/);
    assert.throws(
      () => store.add(" ", { thickness: 3, laser: {} }),
      /needs a name/,
    );
  });

  it("keeps example photos from the photo of the bed", () => {
    const store = new MaterialStore(null, CODEC, NOW);
    const id = store.add("Filz", { thickness: 3, laser: {} }).id;
    const marked = store.sampleFromBed(id, bed(), {
      x: 10,
      y: 10,
      width: 30,
      height: 20,
    });
    assert.deepEqual(marked.samples?.[0], {
      id: "sample-1",
      surface: marked.samples?.[0]?.surface,
      source: "bed",
      thumbnail: "data:image/jpeg;base64,AQID",
      taken: "2026-12-08T10:00:00.000Z",
    });
    const zone = store.sampleFromBed(
      id,
      bed({
        zone: [
          [
            [5, 5],
            [50, 5],
            [50, 35],
            [5, 35],
          ],
        ],
      }),
    );
    assert.deepEqual(
      zone.samples?.map((each) => each.id),
      ["sample-1", "sample-2"],
    );
    // An id that was deleted is taken again.
    const kept = store.find(id);
    store.save({ ...kept, samples: kept.samples?.slice(1) });
    assert.equal(
      store.sampleFromBed(id, bed()).samples?.at(-1)?.id,
      "sample-1",
    );
  });

  it("says why it keeps no example photo of the bed", () => {
    const store = new MaterialStore(null, CODEC, NOW);
    assert.throws(
      () => store.sampleFromBed("slate", undefined),
      /no photo of the bed/,
    );
    assert.throws(
      () => store.sampleFromBed("slate", { shown: true, kept: true }),
      /no photo of the bed/,
    );
    assert.throws(
      () =>
        store.sampleFromBed("slate", bed(), {
          x: 100,
          y: 100,
          width: 5,
          height: 5,
        }),
      /beyond the photo/,
    );
    assert.throws(
      () =>
        store.sampleFromBed("slate", bed(), {
          x: 1,
          y: 1,
          width: 0.2,
          height: 0.2,
        }),
      /Too little of the material/,
    );
    const broken = bed();
    assert.throws(
      () =>
        store.sampleFromBed("slate", {
          ...broken,
          photo: {
            ...(broken.photo as NonNullable<Bed["photo"]>),
            src: "data:image/jpeg;base64,AA==",
          },
        }),
      /no PNG, JPEG or WebP/,
    );
    assert.throws(
      () => new MaterialStore(null).sampleFromBed("slate", bed()),
      /takes the window of Promptline/,
    );
    assert.throws(
      () => store.sampleFromBed("own-nothing", bed()),
      /no material/,
    );
  });

  it("keeps example photos from picture files", () => {
    const store = new MaterialStore(null, CODEC, NOW);
    const slate = store.sampleFromFile("slate", new Uint8Array([7, 7, 7]));
    assert.equal(slate.samples?.[0]?.source, "file");
    // Without a clock of its own, the store takes the time of now.
    const taken = new MaterialStore(null, CODEC).sampleFromFile(
      "slate",
      new Uint8Array([7]),
    ).samples?.[0]?.taken as string;
    assert.ok(Math.abs(Date.parse(taken) - Date.now()) < 60_000, taken);
    assert.equal(
      store.view().materials.find((each) => each.id === "slate")?.origin,
      "edited",
    );
    assert.throws(
      () => store.sampleFromFile("slate", new Uint8Array([0])),
      /^DocumentError: The picture is no PNG, JPEG or WebP that Promptline reads\.$/,
    );
    // A WebP that the window couldn't make a PNG or a JPEG as it came.
    const sticker = new Uint8Array(Buffer.from("RIFF\0\0\0\0WEBPVP8L"));
    assert.throws(
      () =>
        new MaterialStore(null, {
          ...CODEC,
          decode: () => null,
        }).sampleFromFile("slate", sticker),
      /^DocumentError: The picture is a WebP that the window of Promptline couldn't make a PNG or a JPEG/,
    );
    assert.throws(
      () => store.sampleFromFile("slate", new Uint8Array(MAX_SAMPLE_FILE + 1)),
      /larger than 25 MB/,
    );
  });
});
