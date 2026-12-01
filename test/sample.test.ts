import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { type Dialogs, Project } from "../src/main/project.ts";
import { cartouche, sampleDocument } from "../src/main/sample.ts";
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
    // The name large in the middle, ornaments from edge to edge, four processes and
    // a hidden layer for the helper curve.
    const objects = Object.values(made.objects);
    assert.ok(
      objects.some(
        (each) => each.kind === "text" && each.text === "Promptline",
      ),
    );
    assert.deepEqual(
      made.layers.map((layer) => layer.process),
      ["engrave-raster", "cut", "engrave-vector", "score", "none"],
    );
    assert.ok(objects.some((each) => each.helper));
    assert.ok(objects.some((each) => each.kind === "text" && each.along));
    assert.ok(objects.some((each) => each.kind === "text" && each.arcFrom));
  });

  it("has a cartouche with its corners cut in and its sides bulging", () => {
    const outline = cartouche(0, 0, 50, 20, 5, 4);
    const xs = outline.map(([x]) => x);
    const ys = outline.map(([, y]) => y);
    // The bulges reach beyond the box, the notches into it.
    assert.ok(Math.max(...xs) > 50 && Math.min(...xs) < -50);
    assert.ok(Math.max(...ys) > 20 && Math.min(...ys) < -20);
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
