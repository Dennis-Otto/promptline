import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { type Dialogs, Project } from "../src/main/project.ts";
import {
  hand,
  minuteTicks,
  polar,
  rosette,
  sampleDocument,
  train,
  wavedRings,
  wheelWindow,
} from "../src/main/sample.ts";
import { checkDocument } from "../src/shared/document/check.ts";
import { packProject, unpackProjectFile } from "../src/shared/document/file.ts";
import { History } from "../src/shared/document/history.ts";
import { startDocument } from "../src/shared/document/start.ts";

/** The sample project as the build writes it, in a folder of its own. */
async function sampleFile(): Promise<string> {
  const file = path.join(
    mkdtempSync(path.join(tmpdir(), "promptline-sample-")),
    "Promptline.promptline",
  );
  writeFileSync(file, packProject(await sampleDocument(), "sample"));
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

describe("the sample project", () => {
  it("is the same each time it is made, and its file opens", async () => {
    const made = await sampleDocument();
    assert.deepEqual(
      unpackProjectFile(new Uint8Array(readFileSync(await sampleFile())))
        .document,
      // As its file keeps it: without the fields that are undefined.
      JSON.parse(JSON.stringify(await sampleDocument())),
    );
    // A clock kit on the working area of the X1: the name on the dial, the twelve
    // numerals, four processes and a hidden layer for the helper circle.
    assert.deepEqual(made.artboard, { width: 615, height: 320 });
    const objects = Object.values(made.objects);
    const texts = objects.flatMap((each) =>
      each.kind === "text" ? [each.text] : [],
    );
    assert.ok(texts.includes("Promptline"));
    assert.ok(texts.includes("XII") && texts.includes("IIII"));
    assert.deepEqual(
      made.layers.map((layer) => layer.process),
      ["engrave-raster", "cut", "engrave-vector", "score", "none"],
    );
    assert.ok(
      made.layers.every((layer) => layer.process === "none" || layer.laser),
    );
    assert.ok(objects.some((each) => each.helper));
    assert.ok(objects.some((each) => each.kind === "text" && each.along));
    assert.ok(objects.some((each) => each.kind === "text" && each.arcFrom));
    // Five wheels that the module drives, the comb that the thickness drives.
    const parts = objects.flatMap((each) =>
      "generator" in each && each.generator ? [each] : [],
    );
    assert.equal(
      parts.filter((each) => each.generator?.type === "gear").length,
      5,
    );
    assert.ok(
      parts.every(
        (each) =>
          each.generator?.type !== "gear" || each.formulas?.module === "Modul",
      ),
    );
    assert.ok(
      parts.some(
        (each) =>
          each.generator?.type === "comb" &&
          each.formulas?.material === "Dicke",
      ),
    );
    // Ready for the laser: the check finds nothing.
    assert.deepEqual(checkDocument(made), []);
  });

  it("draws the dial and the parts from their numbers", () => {
    // Twelve o'clock is up, three o'clock to the right.
    assert.deepEqual(
      polar(10, 10, 5, Math.PI / 2).map((value) => Math.round(value)),
      [15, 10],
    );
    // A closed ring for each circle and each wave, a line for each minute but the hours.
    assert.equal(rosette(0, 0, 6, 4, 3, 12).match(/M/g)?.length, 6);
    assert.equal(rosette(0, 0, 6, 4, 3, 12).match(/Z/g)?.length, 6);
    assert.equal(
      wavedRings(0, 0, 10, 3, 2, 8, 1, 0.3, 24).match(/Z/g)?.length,
      3,
    );
    assert.equal(minuteTicks(0, 0, 10, 12).match(/M/g)?.length, 48);
    // A window above its centre, its middle between its radii.
    const window = wheelWindow(0, 0, 10, 20, 0.6);
    assert.ok(window.middle > 10 && window.middle < 20);
    assert.match(window.d, /Z$/);
    // A hand lies to the right of its arbor, its tip at its length.
    const xs = (hand(0, 0, 50, 3, 4).match(/-?\d+(\.\d+)?(?= )/g) ?? []).map(
      Number,
    );
    assert.equal(Math.max(...xs), 50);
    assert.ok(Math.min(...xs) >= -4);
    // Each wheel after the first lies its tip radii and the material between them away.
    const [first, second] = train(
      [0, 0],
      [
        { name: "A", teeth: 20, angle: 0 },
        { name: "B", teeth: 10, angle: Math.PI / 2 },
      ],
    );
    assert.deepEqual(first?.centre, [0, 0]);
    assert.equal(second?.centre[0], 29.5);
  });

  it("opens from the menu as a copy without a file, once the changes are safe", async () => {
    const history = new History(startDocument());
    const { dialogs, asked } = fakeDialogs();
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
      null,
      await sampleFile(),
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
      mkdtempSync(path.join(tmpdir(), "promptline-sample-")),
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
      null,
      broken,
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
