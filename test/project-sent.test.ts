/**
 * What a project tells of the files that went to xTool Studio, by which an order knows
 * later which file ran and whether the drawing still makes the same one.
 */
import assert from "node:assert/strict";
import path from "node:path";
import { describe, it } from "node:test";
import { Project } from "../src/main/project.ts";
import type { SentFile } from "../src/main/sent-file.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { presetPasses } from "../src/shared/document/print-passes.ts";
import { tempFolder } from "./temp.ts";

const PIXEL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

const rect = (id: string, x: number, filled = false): DrawObject =>
  ({
    id,
    kind: "rect",
    name: id,
    transform: [1, 0, 0, 1, x, 20],
    style: filled
      ? { fill: "#ff0000", stroke: null, strokeWidth: 0 }
      : { fill: null, stroke: "#000000", strokeWidth: 0.1 },
    process: null,
    width: 60,
    height: 40,
    cornerRadius: 0,
  }) as DrawObject;

const add = (object: DrawObject, layer = "layer-1"): Operation => ({
  type: "add-object",
  layer,
  index: 0,
  object,
});

/** A cut on the X1. */
const cut = (more: readonly Operation[] = []): Document =>
  applyAll(createDocument({ width: 300, height: 200, machine: "x1" }), [
    { type: "update-layer", id: "layer-1", patch: { process: "cut" } },
    add(rect("part", 20)),
    ...more,
  ]).document;

/** A print of the O1 that the X1 cuts out after it, or a picture that it prints in passes. */
const printed = (passes = false): Document =>
  applyAll(createDocument({ width: 330, height: 420, machine: "o1" }), [
    {
      type: "update-layer",
      id: "layer-1",
      patch: { process: passes ? "print-and-cut" : "cut" },
    },
    ...(passes
      ? [
          add({
            id: "night",
            kind: "image",
            name: "Night",
            transform: [1, 0, 0, 1, 50, 60],
            style: { fill: null, stroke: null, strokeWidth: 0 },
            process: null,
            width: 40,
            height: 20,
            src: PIXEL,
            passes: presetPasses("acrylic"),
          } as DrawObject),
        ]
      : [
          add(rect("outline", 20)),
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
          } as Operation,
          add(rect("art", 25, true), "print"),
        ]),
  ]).document;

/** A project of a drawing in a folder of its own, and what it tells. */
function made(
  document: Document,
  kerf?: (document: Document) => Promise<Document | { unavailable: string }>,
) {
  const folder = tempFolder("promptline-sent-");
  const history = new History(document);
  const opened: string[] = [];
  const project = new Project(
    history,
    {
      save: async () => path.join(folder, "Box.promptline"),
      folder: async () => folder,
      failed: async (message: string, detail?: string) =>
        assert.fail(`${message} ${detail}`),
      withoutValues: async () => true,
      warned: async () => {},
    } as never,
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
  const sent: SentFile[] = [];
  project.sent = (files) => sent.push(...files);
  return { folder, history, project, opened, sent };
}

describe("what a project tells of the files for xTool Studio", () => {
  it("is each file that it opened, and whether it was written now", async () => {
    const { folder, history, project, opened, sent } = made(cut());
    assert.ok(await project.openInXtool());
    assert.ok(await project.openInXtool());
    assert.deepEqual(
      sent.map((each) => [each.plate, each.name, each.made, each.file]),
      [
        [0, "Box", true, path.join(folder, "Box.xs")],
        [0, "Box", false, path.join(folder, "Box.xs")],
      ],
    );
    const [first] = sent;
    assert.equal(first?.project, path.join(folder, "Box.promptline"));
    assert.deepEqual(first?.modules, project.modules());
    // The drawing would still make it, until it changes.
    const now = () => project.designsNow({ plate: 0 }, {});
    assert.ok((await now())?.includes(first?.design as string));
    history.commit({
      label: "Move",
      author: { kind: "user" },
      operations: [
        { type: "update-layer", id: "layer-1", patch: { process: "score" } },
      ],
    });
    assert.ok(!(await now())?.includes(first?.design as string));
    // Some objects alone, or a plate that isn't there, can't be told.
    assert.ok(await project.openInXtool(undefined, ["part"]));
    assert.equal(sent.at(-1)?.some, true);
    assert.equal(await project.designsNow({ plate: 0, some: true }, {}), null);
    assert.equal(await project.designsNow({ plate: 3 }, {}), null);
    // A file goes to xTool Studio as it is, without a word to anyone.
    assert.equal(await project.openXtoolFile("C:\\Any.xs"), null);
    assert.deepEqual([opened.at(-1), sent.length], ["C:\\Any.xs", 3]);
  });

  it("is each plate that it saved", async () => {
    const { project, sent } = made(
      cut([
        { type: "set-plates", plates: 2, names: ["Lid", "Base"] },
        add(rect("second", 420)),
      ]),
    );
    const files = await project.saveXtool(true);
    assert.deepEqual(
      sent.map(({ file, plate, made }) => [file, plate, made]),
      files?.map((file, at) => [file, at, true]),
    );
    assert.equal(sent.length, 2);
    for (const { plate, design } of sent) {
      assert.deepEqual(await project.designsNow({ plate }, {}), [design]);
    }
  });

  it("is each print of the O1, and each step of a device", async () => {
    const passes = made(printed(true));
    assert.ok(await passes.project.openInXtool());
    assert.deepEqual(
      passes.sent.map(({ print }) => print),
      [0, 1],
    );
    for (const { plate, print, design } of passes.sent) {
      const now = await passes.project.designsNow(
        { plate, print: print as number },
        {},
      );
      assert.ok(now?.includes(design), String(print));
    }
    const saved = await passes.project.saveXtool(true);
    assert.equal(saved?.length, 2);
    assert.equal(passes.sent.at(-1)?.print, 1);
    passes.project.decodePicture = () => null;
    assert.equal(await passes.project.designsNow({ plate: 0 }, {}), null);

    // The X1 cuts the picture out after its prints: a step each, by its number.
    const both = made(
      applyAll(printed(true), [
        {
          type: "add-layer",
          layer: {
            id: "cut",
            name: "Cut",
            visible: true,
            locked: false,
            process: "cut",
            objects: [],
          },
          index: 0,
        },
        add(rect("outline", 45), "cut"),
      ]).document,
    );
    assert.ok(await both.project.openStepInXtool("0:o1:1", {}, () => "White"));
    assert.deepEqual(
      await both.project.designsNow({ plate: 0, step: "0:o1:1" }, {}),
      [both.sent[0]?.design],
    );

    const steps = made(printed());
    for (const key of ["0:o1", "0:x1"]) {
      assert.ok(
        await steps.project.openStepInXtool(key, {}, () => key[2] ?? ""),
      );
      const went = steps.sent.at(-1);
      assert.deepEqual([went?.plate, went?.step], [0, key]);
      assert.deepEqual(
        await steps.project.designsNow({ plate: 0, step: key }, {}),
        [went?.design],
      );
    }
    assert.equal(
      await steps.project.designsNow({ plate: 0, step: "0:c1" }, {}),
      null,
    );
  });

  it("counts the kerf in, and can't tell where the window doesn't", async () => {
    const kerfed = cut([
      { type: "update-layer", id: "layer-1", patch: { kerf: 0.2 } },
    ]);
    const { project, sent } = made(kerfed, async (document) => document);
    assert.ok(await project.openInXtool());
    assert.ok(
      (await project.designsNow({ plate: 0 }, {}))?.includes(
        sent[0]?.design as string,
      ),
    );
    const without = made(kerfed, async () => ({ unavailable: "no window" }));
    assert.equal(await without.project.designsNow({ plate: 0 }, {}), null);
  });
});
