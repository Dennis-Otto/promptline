import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { unzipSync } from "fflate";
import { type Dialogs, Project } from "../src/main/project.ts";
import { inlineWork, type Work } from "../src/main/work/jobs.ts";
import { History } from "../src/shared/document/history.ts";
import { pictureSize } from "../src/shared/document/image.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { presetPasses } from "../src/shared/document/print-passes.ts";
import { textOf } from "../src/shared/i18n.ts";
import { encodePng } from "../src/shared/png.ts";
import { tempFolder } from "./temp.ts";

/** What the dialogs say of a project of another tab. */
const OTHER_TAB = textOf("en")("file.otherTab");

/** Dialogs that save into a folder under a name, and record what they tell. */
function dialogs(folder: string, name = "Box") {
  const told: string[] = [];
  const fake = {
    save: async () => path.join(folder, `${name}.promptline`),
    exportTo: async () => path.join(folder, `${name}.svg`),
    folder: async () => folder,
    failed: async (message: string, detail: string) => {
      told.push(`${message} ${detail}`);
    },
    withoutValues: async () => true,
    warned: async () => {},
  } as unknown as Dialogs;
  return { fake, told };
}

/** A project with its dialogs, and the files that it opened in xTool Studio. */
function projectOf(
  document: Document,
  folder: string,
  work: Work = inlineWork,
) {
  const history = new History(document);
  const { fake, told } = dialogs(folder);
  const opened: string[] = [];
  const project = new Project(
    history,
    fake,
    "0.1.0",
    () => {},
    undefined,
    undefined,
    undefined,
    undefined,
    (file) => {
      opened.push(path.basename(file));
      return null;
    },
    undefined,
    work,
  );
  return { history, project, told, opened };
}

/** Another tab is chosen: its project is taken up in place of the one that waits. */
const otherTab = ({ project }: { project: Project }) =>
  project.resume({ file: null, named: { title: "Lid" }, saved: 0 });

const grey = (width: number, height: number) =>
  `data:image/png;base64,${Buffer.from(
    encodePng({
      width,
      height,
      rgba: new Uint8Array(width * height * 4).fill(200),
    }),
  ).toString("base64")}`;

/** A drawing with an object on a layer that cuts or engraves, on a machine. */
function drawing(object: Partial<DrawObject>, machine?: "x1" | "o1"): Document {
  const empty = createDocument({ width: 200, height: 200 });
  return applyAll(empty, [
    ...(machine
      ? [
          {
            type: "set-artboard" as const,
            artboard: { width: 200, height: 200, machine },
          },
        ]
      : []),
    {
      type: "update-layer",
      id: "layer-1",
      patch: { process: object.kind === "image" ? "engrave-raster" : "cut" },
    },
    {
      type: "add-object",
      layer: "layer-1",
      index: 0,
      object: {
        id: "part",
        name: "Part",
        transform: [1, 0, 0, 1, 10, 10],
        style: DEFAULT_STYLE,
        process: null,
        ...object,
      } as DrawObject,
    },
  ]).document;
}

const square = (name = "Part"): Partial<DrawObject> => ({
  kind: "rect",
  name,
  width: 20,
  height: 20,
  cornerRadius: 0,
});

/** The sizes in pixels of the pictures of a file for xTool Studio. */
function pictureSizes(file: string): string[] {
  return Object.values(unzipSync(readFileSync(file))).flatMap((bytes) => {
    const size = pictureSize(bytes);
    return size ? [`${size.width}x${size.height}`] : [];
  });
}

describe("what a project does once it waited", () => {
  it("saves the files for xTool Studio with the pictures at 500 PPI that it waited for, with print passes and without", async () => {
    for (const passes of [undefined, presetPasses("color-white-color")]) {
      const folder = tempFolder("promptline-waits-ppi-");
      const { history, project } = projectOf(
        drawing(
          {
            kind: "image",
            name: "Fox",
            width: 25.4,
            height: 12.7,
            src: grey(40, 20),
            ...(passes ? { passes } : {}),
          },
          passes ? "o1" : "x1",
        ),
        folder,
      );
      // The picture is brought to its density while the save waits for it.
      project.settled = async () => {
        history.commit({
          label: "Bring to 500 PPI",
          author: { kind: "user" },
          operations: [
            {
              type: "update-object",
              id: "part",
              patch: { src: grey(500, 250) },
            },
          ],
        });
      };
      const files = await project.saveXtool();
      assert.equal(files?.length, passes ? 3 : 1);
      for (const file of files ?? []) {
        assert.deepEqual(pictureSizes(file), ["500x250"]);
      }
    }
  });

  it("stops where another tab shows by then, and says so, rather than taking its drawing", async () => {
    const folder = tempFolder("promptline-waits-tab-");
    const made = projectOf(drawing(square(), "x1"), folder);
    const { project, told, opened } = made;
    assert.equal(await project.save(), true);
    const start = project.park();
    project.settled = async () => otherTab(made);
    assert.equal(await project.openInXtool(), null);
    project.resume(start);
    assert.equal(await project.openStepInXtool("0:x1", {}, () => "Cut"), null);
    project.resume(start);
    assert.equal(await project.export(), false);
    project.resume(start);
    assert.equal(await project.saveXtool(), null);
    assert.deepEqual(project.savedMarks, []);
    assert.deepEqual(told, [
      `The drawing couldn't be opened in xTool Studio. ${OTHER_TAB}`,
      `The drawing couldn't be opened in xTool Studio. ${OTHER_TAB}`,
      `Box.svg couldn't be exported. ${OTHER_TAB}`,
      `The files for xTool Studio couldn't be saved. ${OTHER_TAB}`,
    ]);
    assert.deepEqual(opened, []);
    assert.deepEqual(readdirSync(folder), ["Box.promptline"]);
    assert.equal(existsSync(path.join(folder, "Box.svg")), false);
  });

  it("keeps the names that it began with while the window makes up for the kerf", async () => {
    const folder = tempFolder("promptline-waits-kerf-");
    const kerfed = applyAll(drawing(square(), "x1"), [
      { type: "update-layer", id: "layer-1", patch: { kerf: 0.1 } },
    ]).document;
    const history = new History(kerfed);
    const opened: string[] = [];
    const project: Project = new Project(
      history,
      dialogs(folder).fake,
      "0.1.0",
      () => {},
      undefined,
      undefined,
      undefined,
      async (document) => {
        otherTab({ project });
        return document;
      },
      (file) => {
        opened.push(path.basename(file));
        return null;
      },
    );
    await project.save();
    const start = project.park();
    assert.deepEqual(await project.openInXtool(), { tab: "Box" });
    project.resume(start);
    await project.openStepInXtool("0:x1", {}, () => "Cut");
    assert.deepEqual(opened, ["Box.xs", "Box – Cut.xs"]);
  });
});

describe("the files for xTool Studio", () => {
  it("open for an object with a line break or a long name in its name", async () => {
    const folder = tempFolder("promptline-waits-names-");
    for (const [name, tab] of [
      ["Hello\nWorld\tagain ", "Box – Hello World again"],
      ["a/b: 1", "Box – a_b_ 1"],
      ["ä".repeat(250), `Box – ${"ä".repeat(59)}…`],
    ] as const) {
      const { project, told } = projectOf(drawing(square(name), "x1"), folder);
      assert.deepEqual(await project.openInXtool(undefined, ["part"]), { tab });
      assert.deepEqual(told, []);
    }
  });

  it("say why where the work thread can't make them", async () => {
    const folder = tempFolder("promptline-waits-thread-");
    const { project, told, opened } = projectOf(
      drawing(square(), "x1"),
      folder,
      {
        run: async (job, input, progress) => {
          if (job === "xs") {
            throw new Error("No thread");
          }
          return inlineWork.run(job, input, progress);
        },
      },
    );
    assert.equal(await project.openInXtool(), null);
    assert.deepEqual(told, [
      "The drawing couldn't be opened in xTool Studio. No thread",
    ]);
    assert.deepEqual(opened, []);
  });
});
