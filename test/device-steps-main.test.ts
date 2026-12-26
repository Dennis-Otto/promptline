import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { unzipSync } from "fflate";
import {
  nextOfPlate,
  openOffsetTest,
  openStep,
  type StepHost,
  waitQuestion,
} from "../src/main/device-steps.ts";
import { Project } from "../src/main/project.ts";
import { History } from "../src/shared/document/history.ts";
import { DEFAULT_MODULES } from "../src/shared/document/materials.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { stepTitle } from "../src/shared/document/steps.ts";
import { textOf } from "../src/shared/i18n.ts";
import { tempFolder } from "./temp.ts";

/** A rectangle at a place: filled, it prints; an outline, it cuts. */
function rect(
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  filled = false,
): DrawObject {
  return {
    id,
    kind: "rect",
    name: id,
    transform: [1, 0, 0, 1, x, y],
    style: filled
      ? { fill: "#ff0000", stroke: null, strokeWidth: 0 }
      : { fill: null, stroke: "#000000", strokeWidth: 0.1 },
    process: null,
    width,
    height,
    cornerRadius: 0,
  } as DrawObject;
}

/** An O1 board with a print and a cut round it, a layer each. */
function printThenCut(more: Operation[] = []): Document {
  const empty = createDocument({ width: 330, height: 420, machine: "o1" });
  return applyAll(empty, [
    { type: "update-layer", id: "layer-1", patch: { process: "cut" } },
    {
      type: "add-object",
      layer: "layer-1",
      index: 0,
      object: rect("outline", 15, 15, 110, 90),
    },
    {
      type: "add-layer",
      layer: {
        id: "print",
        name: "Print",
        visible: true,
        locked: false,
        process: "print-and-cut",
        objects: [],
      },
      index: 0,
    },
    {
      type: "add-object",
      layer: "print",
      index: 0,
      object: rect("art", 20, 20, 100, 80, true),
    },
    ...more,
  ]).document;
}

const text = textOf("de");

/** The device that a file of xTool Studio is for, by the id that Studio knows it by. */
function deviceOf(file: string): string {
  const files = filesOf(file);
  const project = files["project.json"] as { activeDeviceId: string };
  return (
    files[`devices/device-${project.activeDeviceId}.json`] as { extId: string }
  ).extId;
}

/** The files of a file of xTool Studio. */
function filesOf(file: string): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(unzipSync(readFileSync(file))).map(([name, bytes]) => [
      name,
      name.endsWith(".json")
        ? JSON.parse(Buffer.from(bytes).toString("utf8"))
        : bytes,
    ]),
  );
}

describe("opening the steps in the app", () => {
  /** Fake dialogs, where a save goes into a folder of its own. */
  const dialogs = () => {
    const asked: string[] = [];
    const folder = tempFolder("promptline-steps-");
    const fake = {
      save: async () => path.join(folder, "Box.promptline"),
      failed: async (message: string, detail?: string) => {
        asked.push(`failed ${message} ${detail ?? ""}`);
      },
      withoutValues: async () => true,
      warned: async (message: string) => {
        asked.push(`warned ${message}`);
      },
    };
    return { fake: fake as never, asked, folder };
  };
  const opening = (
    history: History,
    fake: never,
    opened: string[],
    kerf?: (document: Document) => Promise<Document | { unavailable: string }>,
  ) =>
    new Project(
      history,
      fake,
      "0.1.0",
      () => {},
      undefined,
      undefined,
      undefined,
      kerf,
      (file) => {
        opened.push(file);
        return null;
      },
    );

  it("opens a step alone on its device under its plate's and its own name, and marks it opened", async () => {
    const { fake, folder } = dialogs();
    const opened: string[] = [];
    const history = new History(printThenCut());
    const project = opening(history, fake, opened);
    const commits: string[] = [];
    const host: StepHost = {
      history,
      openStep: (key, offsets, title) =>
        project.openStepInXtool(key, offsets, title),
      offsets: () => ({ "o1>x1": { x: 0.5, y: 0 } }),
      text,
      commit: (edit) => {
        commits.push(edit.label);
        history.commit({
          label: edit.label,
          author: { kind: "user" },
          operations: edit.operations,
        });
      },
    };
    assert.deepEqual(await openStep(host, "0:x1"), {
      tab: "Box – 2 · X1 schneidet",
    });
    const file = path.join(folder, "Box – 2 · X1 schneidet.xs");
    assert.deepEqual(opened, [file]);
    assert.equal(deviceOf(file), "X1");
    assert.deepEqual(commits, ["Step 2 opened in xTool Studio"]);
    assert.deepEqual(history.document.workflow, {
      states: { "0:x1": "opened" },
    });
    // Opened again, it stays opened, and the print opens on the O1.
    assert.ok(await openStep(host, "0:x1"));
    assert.deepEqual(commits.length, 1);
    // The print of a plate whose cut the X1 makes after it gets its alignment marks
    // first (docs/decisions/0504-alignment-marks-lay-the-cut-of-the-x1-or-the-c1-onto-the-print-of-the-o1.md).
    assert.deepEqual(await openStep(host, "0:o1"), {
      tab: "Box – 1 · O1 druckt",
      marks: { result: "placed", again: false },
    });
    assert.equal(history.steps.at(-2)?.label, "Place the alignment marks");
    assert.equal(deviceOf(opened.at(-1) as string), "DT002");
    // A step that the drawing doesn't have opens nothing, and marks nothing.
    assert.equal(await openStep(host, "3:c1"), null);
    assert.equal(commits.length, 2);
  });

  it("opens nothing where the user doesn't save, or the kerf can't be made up for", async () => {
    const unsaved = dialogs();
    Object.assign(unsaved.fake as object, { save: async () => null });
    const opened: string[] = [];
    const project = opening(new History(printThenCut()), unsaved.fake, opened);
    const title = () => "x";
    assert.equal(await project.openStepInXtool("0:o1", {}, title), null);
    const kerfed = new History(
      printThenCut([
        { type: "update-layer", id: "layer-1", patch: { kerf: 0.2 } },
      ]),
    );
    const { fake, asked } = dialogs();
    const noWindow = opening(kerfed, fake, opened, async () => ({
      unavailable: "no window",
    }));
    assert.equal(await noWindow.openStepInXtool("0:x1", {}, title), null);
    assert.deepEqual(asked, [
      "failed The drawing couldn't be opened in xTool Studio. no window",
    ]);
    assert.deepEqual(opened, []);
    // Plates of their own name their plate.
    const plates = new History(
      applyAll(printThenCut(), [
        { type: "set-plates", plates: 2, names: ["Lid", ""] },
      ]).document,
    );
    const named = dialogs();
    const two = opening(plates, named.fake, opened);
    assert.deepEqual(
      await two.openStepInXtool("0:o1", {}, (step, document) =>
        stepTitle(text, step, document, false),
      ),
      {
        tab: "Box – plate 1 of 2 – Lid – 1 · O1 druckt",
        marks: { result: "placed", again: false },
      },
    );
  });
});

describe("the steps of the main process", () => {
  it("ask before a step whose material goes through a step that isn't done", () => {
    const document = printThenCut();
    assert.equal(
      waitQuestion(document, "0:x1", text),
      text("steps.waitConfirm", { before: 1, device: "O1", at: 2 }),
    );
    assert.equal(waitQuestion(document, "0:o1", text), null);
    assert.equal(waitQuestion(document, "9:x1", text), null);
    const done = printThenCut([
      { type: "set-workflow", workflow: { states: { "0:o1": "done" } } },
    ]);
    assert.equal(waitQuestion(done, "0:x1", text), null);
    // A step of no device says so.
    const none = applyAll(createDocument({ width: 330, height: 420 }), [
      { type: "set-plates", plates: 2, machines: ["", "o1"] },
    ]).document;
    assert.equal(waitQuestion(none, "0:none", text), null);
  });

  it("open the next step of a plate that several devices make, its last where all are done", () => {
    const document = printThenCut();
    assert.equal(nextOfPlate(document, 0)?.key, "0:o1");
    const printed = printThenCut([
      { type: "set-workflow", workflow: { states: { "0:o1": "done" } } },
    ]);
    assert.equal(nextOfPlate(printed, 0)?.key, "0:x1");
    const done = printThenCut([
      {
        type: "set-workflow",
        workflow: { states: { "0:o1": "done", "0:x1": "done" } },
      },
    ]);
    assert.equal(nextOfPlate(done, 0)?.key, "0:x1");
    // A plate of one device opens whole.
    assert.equal(
      nextOfPlate(
        applyAll(document, [{ type: "remove-object", id: "outline" }]).document,
        0,
      ),
      null,
    );
    assert.equal(nextOfPlate(document, 1), null);
  });

  it("write each part of the offset test as a file of xTool Studio and open it there", async () => {
    const folder = path.join(tempFolder("promptline-offset-"), "exports");
    const opened: string[] = [];
    const open = (file: string) => {
      opened.push(file);
      return null;
    };
    const print = await openOffsetTest(
      folder,
      "o1>x1",
      "print",
      {},
      text,
      DEFAULT_MODULES,
      open,
    );
    const printFile = path.join(folder, "Versatztest O1-X1 – Druck.xs");
    assert.deepEqual(print, { file: printFile });
    assert.ok(existsSync(printFile));
    const cut = await openOffsetTest(
      folder,
      "o1>c1",
      "cut",
      { "o1>c1": { x: 1, y: 0 } },
      textOf("en"),
      DEFAULT_MODULES,
      open,
    );
    assert.deepEqual(cut, {
      file: path.join(folder, "Offset test O1-C1 – lines (x 1, y 0).xs"),
    });
    assert.deepEqual(opened, [printFile, (cut as { file: string }).file]);
    // The next test, once another offset is kept, is a file of its own, as xTool Studio
    // would only show the lines of the test before in the tab that it has open.
    await openOffsetTest(
      folder,
      "o1>c1",
      "cut",
      { "o1>c1": { x: 1.1, y: -0.2 } },
      textOf("en"),
      DEFAULT_MODULES,
      open,
    );
    assert.equal(
      opened.at(-1),
      path.join(folder, "Offset test O1-C1 – lines (x 1.1, y -0.2).xs"),
    );
    // Where xTool Studio is missing, it says why.
    assert.deepEqual(
      await openOffsetTest(
        folder,
        "o1>x1",
        "cut",
        {},
        text,
        DEFAULT_MODULES,
        () => "xTool Studio isn't available here.",
      ),
      { refused: "xTool Studio isn't available here." },
    );
  });
});
