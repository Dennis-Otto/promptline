import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, it, mock } from "node:test";
import { type Dialogs, Project } from "../src/main/project.ts";
import {
  arcsInside,
  astrolabe,
  crossings,
  escapeWheel,
  hand,
  outsideOf,
  pendulum,
  polar,
  rosette,
  sampleDocument,
  sampleProject,
  ticks,
  train,
} from "../src/main/sample.ts";
import { checkDocument } from "../src/shared/document/check.ts";
import {
  archiveTime,
  packProject,
  unpackProjectFile,
} from "../src/shared/document/file.ts";
import { History } from "../src/shared/document/history.ts";
import type { Document } from "../src/shared/document/model.ts";
import { startDocument } from "../src/shared/document/start.ts";
import { tempFolder } from "./temp.ts";

/** The sample project as the build writes it, in a folder of its own. */
async function sampleFile(): Promise<string> {
  const file = path.join(
    tempFolder("promptline-sample-"),
    "Promptline.promptline",
  );
  writeFileSync(file, packProject(await sampleDocument("en"), "sample"));
  return file;
}

/** Dialogs that answer as given and note what was asked. */
function fakeDialogs(unsaved: "save" | "discard" | "cancel" = "cancel") {
  const asked: string[] = [];
  const dialogs = {
    unsaved: async () => {
      asked.push("unsaved");
      return unsaved;
    },
    failed: async (message: string) => {
      asked.push(`failed ${message}`);
    },
  } as unknown as Dialogs;
  return { dialogs, asked };
}

/** The time of the first entry of a zip, as its local header keeps it. */
function entryTime(zip: Uint8Array): string {
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const time = view.getUint16(10, true);
  const date = view.getUint16(12, true);
  const two = (value: number) => String(value).padStart(2, "0");
  return `${(date >> 9) + 1980}-${two((date >> 5) & 15)}-${two(date & 31)} ${two(time >> 11)}:${two((time >> 5) & 63)}:${two((time & 31) * 2)}`;
}

/** The sample project made at a moment of the clock and in a time zone. */
async function sampleAt(now: number, zone: string, epoch?: string) {
  const before = process.env.TZ;
  process.env.TZ = zone;
  mock.timers.enable({ apis: ["Date"], now });
  try {
    return await sampleProject("en", epoch);
  } finally {
    mock.timers.reset();
    // Unset again where it was: as a text, undefined is a time zone that no system has.
    if (before === undefined) {
      delete process.env.TZ;
    } else {
      process.env.TZ = before;
    }
  }
}

describe("the file of the sample project", () => {
  it("has the same bytes whenever and wherever it is built", async () => {
    // A commit of 14 December 2026, built a day apart in two time zones.
    const epoch = "1797284732";
    const first = await sampleAt(Date.UTC(2026, 11, 14, 9), "UTC", epoch);
    const again = await sampleAt(
      Date.UTC(2026, 11, 15, 21, 30, 7),
      "Asia/Tokyo",
      epoch,
    );
    assert.deepEqual(Buffer.from(again), Buffer.from(first));
    // Its entries carry the time of the commit in UTC, not of the build.
    assert.equal(entryTime(first), "2026-12-14 21:45:32");
    const plain = await sampleAt(Date.UTC(2027, 0, 1), "America/New_York");
    assert.equal(entryTime(plain), "1980-01-01 00:00:00");
    assert.deepEqual(
      unpackProjectFile(plain).document,
      JSON.parse(JSON.stringify(await sampleDocument("en"))),
    );
  });

  it("takes the time of an epoch only where it is whole seconds from 1980 on", () => {
    const fields = (time: Date) => [
      time.getFullYear(),
      time.getMonth(),
      time.getDate(),
      time.getHours(),
      time.getMinutes(),
      time.getSeconds(),
    ];
    assert.deepEqual(fields(archiveTime("315532802")), [1980, 0, 1, 0, 0, 2]);
    for (const epoch of [undefined, "", "soon", "1.5", "315532799", "-1"]) {
      assert.deepEqual(fields(archiveTime(epoch)), [1980, 0, 1, 0, 0, 0]);
    }
  });
});

describe("the sample project", () => {
  it("is the same each time it is made, and its file opens", async () => {
    const made = await sampleDocument("en");
    assert.deepEqual(
      unpackProjectFile(new Uint8Array(readFileSync(await sampleFile())))
        .document,
      // As its file keeps it: without the fields that are undefined.
      JSON.parse(JSON.stringify(await sampleDocument("en"))),
    );
    // An astronomical clock on the working area of the X1: the name on the bob of
    // the pendulum, twice twelve hours, four processes and a hidden layer for the
    // helper circle that the year takes its radius from.
    assert.deepEqual(made.artboard, {
      width: 615,
      height: 320,
      machine: "x1",
    });
    const objects = Object.values(made.objects);
    const texts = objects.flatMap((each) =>
      each.kind === "text" ? [each.text] : [],
    );
    assert.ok(texts.includes("Promptline"));
    assert.equal(texts.filter((text) => text === "XII").length, 2);
    assert.deepEqual(
      made.layers.map((layer) => layer.process),
      ["engrave-raster", "cut", "engrave-vector", "score", "none"],
    );
    assert.ok(
      made.layers.every((layer) => layer.process === "none" || layer.laser),
    );
    assert.ok(objects.some((each) => each.helper));
    assert.ok(objects.some((each) => each.kind === "text" && each.arcFrom));
    // Five wheels of the train that the module drives, turned to mesh, the disc of the
    // moon, and the comb that the thickness drives.
    const parts = objects.flatMap((each) =>
      "generator" in each && each.generator ? [each] : [],
    );
    const gears = parts.filter((each) => each.generator?.type === "gear");
    assert.equal(gears.length, 6);
    assert.equal(
      gears.filter((each) => each.formulas?.module === "Module").length,
      5,
    );
    assert.ok(gears.some((each) => each.transform[1] !== 0));
    assert.ok(
      parts.some(
        (each) =>
          each.generator?.type === "comb" &&
          each.formulas?.material === "Thickness",
      ),
    );
    // Ready for the laser: the check finds nothing, also where the wheels mesh.
    assert.deepEqual(checkDocument(made), []);
  });

  it("is the same drawing in English and in German, each with its own names", async () => {
    const [english, german] = [
      await sampleDocument("en"),
      await sampleDocument("de"),
    ];
    const words = ({ parameters, layers, objects }: Document) => [
      ...Object.entries(parameters ?? {}).flatMap(([name, { description }]) => [
        name,
        description as string,
      ]),
      ...layers.map((layer) => layer.name),
      ...Object.values(objects).map((object) => object.name),
    ];
    const [ours, theirs] = [words(english), words(german)];
    assert.equal(ours.length, theirs.length);
    // Only the text on the bob is called the same in both.
    assert.deepEqual(
      ours.filter((name, at) => name === theirs[at]),
      ["Name"],
    );
    // No name of one is in the other, and no letter that only German has.
    assert.deepEqual(
      [...new Set(ours)].filter(
        (name) => name !== "Name" && theirs.includes(name),
      ),
      [],
    );
    assert.doesNotMatch(ours.join(" "), /[äöüßÄÖÜ]/);
    // With the names of the German one, the English one is the German one: the same
    // shapes, places, layers and formulas.
    const translated = ours.reduce(
      (text, name, at) =>
        text.replaceAll(JSON.stringify(name), JSON.stringify(theirs[at])),
      JSON.stringify(english),
    );
    assert.deepEqual(
      JSON.parse(translated),
      JSON.parse(JSON.stringify(german)),
    );
    assert.deepEqual(checkDocument(german), []);
  });

  it("projects the sky of an astrolabe", () => {
    const plate = astrolabe(50, 120);
    assert.ok(plate.cancer < plate.equator && plate.equator < plate.capricorn);
    // The circle of 90° of altitude is the zenith, the one of 0° the horizon.
    assert.ok(plate.almucantar(90).radius < 1e-9);
    assert.deepEqual(plate.almucantar(0), plate.horizon);
    // The prime vertical lies on the meridian, and azimuths mirror about it.
    assert.ok(Math.abs(plate.azimuth(90).dx) < 1e-9);
    assert.ok(Math.abs(plate.azimuth(30).dx + plate.azimuth(150).dx) < 1e-9);
    // A circle breaks off where it leaves a region, in dashes where asked.
    const circle = { dx: 0, dy: 0, radius: 10 };
    const right = ([x]: readonly [number, number]) => x > 0;
    assert.equal(arcsInside(0, 0, circle, right, 72).match(/M/g)?.length, 1);
    assert.equal(
      arcsInside(0, 0, circle, () => true, 72).match(/M/g)?.length,
      1,
    );
    assert.equal(
      arcsInside(0, 0, circle, () => false, 72),
      "",
    );
    assert.ok(
      (arcsInside(0, 0, circle, right, 72, 6).match(/M/g)?.length ?? 0) > 3,
    );
    // The part of the plate below the horizon lies on the plate and outside it.
    const below = (
      outsideOf(0, 0, 120, plate.horizon).match(
        /-?\d+(\.\d+)? -?\d+(\.\d+)?/g,
      ) ?? []
    ).map((pair) => pair.split(" ").map(Number));
    assert.ok(below.length > 100);
    for (const [x, y] of below) {
      assert.ok(Math.hypot(x as number, y as number) <= 120.01);
      assert.ok(
        Math.hypot(
          (x as number) - plate.horizon.dx,
          (y as number) + plate.horizon.dy,
        ) >=
          plate.horizon.radius - 0.01,
      );
    }
    assert.equal(ticks(0, 0, 8, 1, 2, 2).match(/M/g)?.length, 4);
    assert.equal(ticks(0, 0, 8, 1, 2).match(/M/g)?.length, 8);
    assert.equal(rosette(0, 0, 6, 4, 3, 12).match(/Z/g)?.length, 6);
    // Twelve o'clock is up, three o'clock to the right.
    assert.deepEqual(
      polar(10, 10, 5, Math.PI / 2).map((value) => Math.round(value)),
      [15, 10],
    );
  });

  it("draws the parts of the clock from their numbers", () => {
    const numbers = (d: string) =>
      (d.match(/-?\d+(\.\d+)? -?\d+(\.\d+)?/g) ?? []).map((pair) =>
        pair.split(" ").map(Number),
      ) as [number, number][];
    // A window between each two spokes.
    assert.equal(crossings(0, 0, 5, 20, 5, 2, 0.6).match(/Z/g)?.length, 5);
    // The teeth of the escape wheel between its root and its tips.
    for (const [x, y] of numbers(escapeWheel(0, 0, 30, 26, 21.5))) {
      const r = Math.hypot(x, y);
      assert.ok(r >= 21.49 && r <= 26.01);
    }
    // A hand to the right of its arbor, its tip at its length, its disc as wide as it.
    const plain = numbers(hand(0, 0, 50, 3, 4));
    assert.equal(Math.max(...plain.map(([x]) => x)), 50);
    assert.ok(Math.min(...plain.map(([x]) => x)) >= -4);
    const sun = numbers(hand(0, 0, 50, 3, 4, { at: 0.7, radius: 6 }));
    assert.ok(Math.max(...sun.map(([, y]) => y)) > 5.9);
    // The pendulum from its ring at the top to the bottom of its bob.
    const hanging = numbers(pendulum(0, 10, 100, 4, 5, 12)).map(([, y]) => y);
    assert.equal(Math.min(...hanging), 10);
    assert.equal(Math.max(...hanging), 127);
    // Each wheel meshes with the one before: its centre the pitch radii and the play
    // away, turned so that a gap of it stands where a tooth of the one before points.
    const [first, second, third] = train(
      [0, 0],
      [
        { name: "A", teeth: 20, angle: 0 },
        { name: "B", teeth: 10, angle: 90 },
        { name: "C", teeth: 20, angle: 100 },
      ],
      1.5,
      0.8,
    );
    assert.deepEqual(first?.centre, [0, 0]);
    assert.equal(first?.turn, 0);
    assert.ok(Math.abs((second?.centre[0] ?? 0) - 23.3) < 1e-9);
    assert.ok(Math.abs(second?.turn ?? 1) < 1e-9);
    // B points its tooth at 108° 8° past the line to C, which on the pitch circles is
    // 4° back on C: its gap stands at 280° − 4°, its teeth 9° either side.
    assert.ok(Math.abs((third?.turn ?? 0) - 15) < 1e-9);
  });

  it("opens from the menu as a copy without a file, once the changes are safe", async () => {
    const history = new History(startDocument());
    const { dialogs, asked } = fakeDialogs();
    const file = await sampleFile();
    const project = new Project(
      history,
      dialogs,
      "0.1.0",
      () => {},
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      () => file,
    );
    assert.equal(await project.run("sample"), true);
    assert.equal(project.file, null);
    assert.equal(project.dirty, false);
    assert.ok(
      Object.values(history.document.objects).some(
        (each) => each.name === "Name",
      ),
    );
    // With changes that the user keeps, it doesn't.
    history.commit({
      label: "Hide",
      author: { kind: "user" },
      operations: [
        { type: "update-layer", id: "engrave", patch: { visible: false } },
      ],
    });
    assert.equal(await project.openSample(), false);
    assert.deepEqual(asked, ["unsaved"]);
  });

  it("offers none where the app brings none, and says why one doesn't open", async () => {
    const { dialogs, asked } = fakeDialogs();
    const without = new Project(
      new History(startDocument()),
      dialogs,
      "0.1.0",
      () => {},
    );
    assert.equal(await without.openSample(), false);
    const broken = path.join(
      tempFolder("promptline-sample-"),
      "Promptline.promptline",
    );
    writeFileSync(broken, "no zip");
    const failing = new Project(
      new History(startDocument()),
      dialogs,
      "0.1.0",
      () => {},
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      () => broken,
    );
    assert.equal(await failing.openSample(), false);
    assert.match(asked.at(-1) as string, /^failed Promptline\.promptline/);
  });

  it("leaves the start empty, its layers named in the language of the window", () => {
    const start = startDocument("de");
    assert.deepEqual(Object.keys(start.objects), []);
    assert.deepEqual(
      start.layers.map((layer) => `${layer.name} ${layer.process}`),
      ["Schnitt cut", "Gravur engrave-vector"],
    );
    assert.deepEqual(
      startDocument().layers.map((layer) => layer.name),
      ["Cut", "Engrave"],
    );
  });
});
