import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  type FlatHost,
  type FlatMade,
  FlatRefused,
  makeFlat,
} from "../src/main/flat.ts";
import { flatAskOf, flatIpc } from "../src/main/flat-ipc.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { inProcessThread, Nesting } from "../src/main/nesting.ts";
import { inlineWork } from "../src/main/work/jobs.ts";
import { type ModelFormat, writeModel } from "../src/shared/crystal/mesh.ts";
import { bytesUrl, MESH_URL } from "../src/shared/crystal/model3d.ts";
import type { Assembly } from "../src/shared/document/assembly.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  type Document,
  plateNameOf,
  platesOf,
} from "../src/shared/document/model.ts";
import { KIT_NAMES } from "../src/shared/flat/edit.ts";
import { noteText } from "../src/shared/flat/notes.ts";
import type { NestLook } from "../src/shared/nest-look.ts";
import type { Mesh as PaperMesh } from "../src/shared/papercraft/mesh.ts";
import { type ModelPart, solidModel } from "../src/shared/solid/model.ts";
import { partBox } from "../src/shared/solid/plates.ts";
import {
  block,
  hollowed,
  modelOf,
  type Named,
  put,
  SHELF,
  turned,
  VASE,
} from "./flat-models.ts";
import { tempFolder } from "./temp.ts";

/** The bytes of solids as a file of a format. */
const fileOf = (solids: readonly Named[], format: ModelFormat = "stl") =>
  writeModel(modelOf(solids), format);

const BOX = hollowed("Box", [120, 80, 50], 3, [[3, 3, 114, 74]]);

/** A solid as SolidCraft gives the mesh of a body. */
function paperMeshOf(solid: Named): PaperMesh {
  const { positions, triangles } = modelOf([solid]);
  const threes = (values: ArrayLike<number>) =>
    Array.from(
      { length: values.length / 3 },
      (_, at) =>
        [values[at * 3], values[at * 3 + 1], values[at * 3 + 2]] as [
          number,
          number,
          number,
        ],
    );
  return {
    positions: threes(positions),
    triangles: threes(triangles).map((corners) => ({ corners })),
  };
}

/** A cone without its tip, in four layers of 4 mm. */
const CONE = turned("Cone", [
  [0, 0],
  [40, 0],
  [16, 16],
  [0, 16],
]);

/** A host on a drawing of its own, whose files are those given, nesting in this process. */
function hostOf(
  files: Readonly<Record<string, Uint8Array>>,
  extra: Partial<FlatHost> = {},
  artboard = { width: 400, height: 300 },
) {
  const history = new History(createDocument(artboard));
  const looks: (NestLook | null)[] = [];
  const steps: string[] = [];
  const host: FlatHost = {
    history,
    commit: (label, operations) => {
      steps.push(label);
      history.commit({ label, author: { kind: "user" }, operations });
    },
    read: (file) => files[file] as Uint8Array,
    thickness: () => null,
    work: inlineWork,
    nesting: new Nesting(() => inProcessThread(25, 0)),
    show: (look) => looks.push(look),
    ...extra,
  };
  return { host, history, looks, steps };
}

/** A nesting that is stopped before it lays anything. */
const ROW = {
  run: async () => ({ kind: "cancelled" }),
} as unknown as Nesting;

const file = (name: string) => ({ kind: "file", file: name }) as const;

/** A step of the user on a drawing, as one that comes while a model comes apart. */
const otherStep = (history: History) =>
  history.commit({
    label: "Other",
    author: { kind: "user" },
    operations: [{ type: "set-artboard", artboard: { width: 90, height: 90 } }],
  });

/** What a make says, in English. */
const notesOf = (made: FlatMade | null) =>
  made?.notes.map((note) => noteText(note));

describe("a model taken apart as one step", () => {
  it("lays the boards onto the plate and puts them together in 3D", async () => {
    const { host, history, looks, steps } = hostOf({
      "C:/models/Tea box.stl": fileOf([BOX]),
    });
    const made = await makeFlat(host, {
      source: file("C:/models/Tea box.stl"),
    });
    assert.deepEqual(steps, ["Take Tea box apart into flat parts"]);
    assert.equal(made?.name, "Tea box");
    assert.deepEqual(
      made?.parts.map(({ name }) => name),
      [1, 2, 3, 4, 5].map((at) => `Tea box ${at}`),
    );
    assert.deepEqual(made?.plates, [{ at: 0, sheet: 3 }]);
    assert.equal(made?.placed, 5);
    assert.equal(made?.letters, 0);
    // The box stands in the 3D view as large as the model, whichever way the nesting turned its boards.
    const view = solidModel(history.document, []);
    assert.equal(view.parts.length, 5);
    assert.equal(view.thickness, 3);
    assert.deepEqual(
      [...view.min, ...view.max].map((value) => Math.round(value * 10) / 10),
      [0, 0, 0, 120, 80, 50],
    );
    assert.ok(looks.some((look) => look?.kind === "nesting"));
    assert.equal(looks.at(-1), null);
    // A second model stands beside the first.
    await makeFlat(host, { source: file("C:/models/Tea box.stl") });
    const both = solidModel(history.document, []);
    assert.equal(both.parts.length, 10);
    assert.equal(Math.round(both.max[0]), 260);
  });

  it("fits the joints to the drawing's material, and keeps them or makes none where that is asked", async () => {
    const take = async (ask: { keep?: boolean; fingers?: boolean }) => {
      const { host, history } = hostOf(
        { "box.stl": fileOf([BOX]) },
        { thickness: () => 5 },
      );
      const made = await makeFlat(host, { source: file("box.stl"), ...ask });
      return { made, view: solidModel(history.document, []) };
    };
    const fitted = await take({});
    assert.deepEqual(
      fitted.made?.parts.map(({ thickness }) => thickness),
      [5, 5, 5, 5, 5],
    );
    assert.equal(fitted.made?.placed, 5);
    assert.deepEqual(
      [...fitted.view.min, ...fitted.view.max].map(
        (value) => Math.round(value * 10) / 10,
      ),
      [0, 0, 0, 120, 80, 50],
    );
    assert.match(
      notesOf(fitted.made)?.join(" ") ?? "",
      /5 mm thick now, with fingers and slots made anew/,
    );
    const plain = await take({ fingers: false });
    assert.match(
      notesOf(plain.made)?.join(" ") ?? "",
      /5 mm thick now, and the model stays as large/,
    );
    const kept = await take({ keep: true });
    assert.ok(
      kept.made?.parts.every(({ thickness }) => Math.abs(thickness - 3) < 0.01),
    );
    assert.match(
      notesOf(kept.made)?.join(" ") ?? "",
      /got fingers.*their joints don't fit/,
    );
  });

  it("stands a GLB up, which has its y up, and takes the names of its file", async () => {
    const upright = SHELF.map((solid) => put(solid, [-90, 0, 0]));
    const { host } = hostOf({ "shelf.glb": fileOf(upright, "glb") });
    // A GLB is in metres.
    const made = await makeFlat(host, {
      source: file("shelf.glb"),
      name: "Shelf",
    });
    assert.deepEqual(
      made?.size.map((value) => Math.round(value)),
      [100, 60, 43],
    );
  });

  it("lays parts of another sheet onto a plate of their own, named after it", async () => {
    const { host, history } = hostOf({
      "a.stl": fileOf([
        ...SHELF,
        block("Base", [50, 50, 5], [200, 0, 0]),
        block("Shim", [50, 50, 1.5], [200, 100, 0]),
      ]),
    });
    history.commit({
      label: "Name a plate",
      author: { kind: "user" },
      operations: [{ type: "set-plates", plates: 2, names: ["", "Shims"] }],
    });
    const made = await makeFlat(host, { source: file("a.stl") });
    assert.equal(plateNameOf(history.document, 1), "Shims");
    assert.deepEqual(made?.plates, [
      { at: 0, sheet: 3 },
      { at: 1, sheet: 1.5 },
      { at: 2, sheet: 5 },
    ]);
    assert.equal(plateNameOf(history.document, 2), "5 mm");
    // All of them stand in the 3D view, each as thick as its sheet.
    assert.equal(made?.placed, 6);
    const assembly = history.document.assembly as Assembly;
    assert.equal(assembly.thickness, 3);
    assert.equal(assembly.left, undefined);
    const model = solidModel(history.document, []);
    assert.deepEqual(
      model.parts.map(({ name, thickness }) => [name, thickness]),
      [
        ["a 1", undefined],
        ["a 2", undefined],
        ["a 3", undefined],
        ["a 4", undefined],
        ["a 6", 1.5],
        ["a 5", 5],
      ],
    );
    // The base stands on the floor beside the shelf, 5 mm high.
    const base = model.parts.find(({ name }) => name === "a 5") as ModelPart;
    const { min, max } = partBox(base, model.thickness);
    assert.deepEqual([min[2], max[2]], [0, 5]);
  });

  it("starts on a new plate where the drawing is of another sheet, and shows its parts as thick as they are", async () => {
    const { host, history } = hostOf({
      "box.stl": fileOf([BOX]),
      "cone.stl": fileOf([CONE]),
    });
    await makeFlat(host, { source: file("box.stl") });
    // Hidden parts count for nothing in the 3D view, and nothing lands on their layer.
    const cut = history.document.layers.find(
      ({ process }) => process === "cut",
    );
    history.commit({
      label: "Hide the box",
      author: { kind: "user" },
      operations: [
        {
          type: "update-layer",
          id: cut?.id as string,
          patch: { visible: false },
        },
      ],
    });
    const cone = await makeFlat(host, { source: file("cone.stl"), sheet: 4 });
    assert.deepEqual(cone?.plates, [{ at: 1, sheet: 4 }]);
    assert.equal(platesOf(history.document), 2);
    assert.deepEqual(notesOf(cone), []);
    const { parts, thickness } = history.document.assembly as Assembly;
    assert.equal(thickness, 3);
    assert.ok(cone?.parts.every(({ id }) => parts[id]?.thickness === 4));
    // Its layers have letters where the next one hides them.
    assert.equal(cone?.letters, 4);
    assert.equal(
      Object.values(history.document.objects).filter(
        ({ kind }) => kind === "text",
      ).length,
      4,
    );
  });

  it("leaves the thickness to the material of the drawing where that is another", async () => {
    const { host, history } = hostOf(
      { "cone.stl": fileOf([CONE]) },
      { thickness: () => 3 },
    );
    const cone = await makeFlat(host, { source: file("cone.stl"), sheet: 4 });
    const { parts, thickness } = history.document.assembly as Assembly;
    assert.equal(thickness, undefined);
    assert.ok(cone?.parts.every(({ id }) => parts[id]?.thickness === 4));
    // The letters of its layers hide all the same.
    assert.equal(cone?.letters, 4);
  });

  it("says how many parts have no room for a letter", async () => {
    const { host } = hostOf({ "vase.stl": fileOf([VASE]) }, { nesting: ROW });
    const made = await makeFlat(host, { source: file("vase.stl"), sheet: 4 });
    assert.match(
      notesOf(made)?.join(" ") ?? "",
      /\d+ parts have no room for a letter: sort them/,
    );
  });

  it("takes the sheet of the drawing's material, and scores and engraves on layers of their own", async () => {
    const { host, history } = hostOf(
      {
        "lid.stl": fileOf([
          hollowed("Lid", [80, 60, 3], 2, [[20, 15, 40, 30]]),
          turned("Knob", [
            [0, 0],
            [12, 0],
            [12, 9],
            [0, 9],
          ]),
        ]),
      },
      { thickness: () => 3 },
    );
    const made = await makeFlat(host, {
      source: file("lid.stl"),
      letters: false,
    });
    assert.equal(made?.letters, 0);
    assert.equal(made?.sheet, 3);
    const { document } = history;
    assert.deepEqual(
      document.layers.map(({ process }) => process),
      ["none", "cut", "engrave-vector"],
    );
    // The board and its engraving move as one.
    const group = Object.values(document.groups ?? {});
    assert.equal(group.length, 1);
    assert.equal(
      Object.values(document.objects).filter(
        (object) => object.group === group[0]?.id,
      ).length,
      2,
    );
  });

  it("takes the model that an object of the drawing holds, and SolidCraft's body", async () => {
    const { host, history } = hostOf(
      {},
      {
        solidcraft: async (body): Promise<PaperMesh> => {
          assert.ok(body === undefined || body === "Shelf");
          return paperMeshOf(SHELF[0] as Named);
        },
      },
    );
    history.commit({
      label: "Add",
      author: { kind: "user" },
      operations: [
        {
          type: "add-object",
          layer: "layer-1",
          index: 0,
          object: {
            id: "image-1",
            kind: "image",
            name: "Shelf of a photo",
            transform: [1, 0, 0, 1, 0, 0],
            style: { fill: null, stroke: null, strokeWidth: 0 },
            process: null,
            width: 20,
            height: 20,
            src: "data:image/png;base64,AAAA",
            model: {
              src: bytesUrl(MESH_URL, fileOf([put(BOX, [-90, 0, 0])], "glb")),
            },
          },
        },
      ],
    } as never);
    const picture = await makeFlat(host, {
      source: { kind: "picture", id: "image-1" },
    });
    assert.equal(picture?.name, "Shelf of a photo");
    assert.equal(picture?.parts.length, 5);
    const body = await makeFlat(host, { source: { kind: "solidcraft" } });
    assert.equal(body?.name, "SolidCraft");
    const named = await makeFlat(host, {
      source: { kind: "solidcraft", body: "Shelf" },
    });
    assert.deepEqual(
      named?.parts.map(({ name }) => name),
      ["Shelf"],
    );
    await assert.rejects(
      makeFlat(host, { source: { kind: "picture", id: "path-1" } }),
      /path-1 holds no model of 3D|holds no model of 3D/,
    );
    await assert.rejects(
      makeFlat(host, { source: { kind: "picture", id: "gone" } }),
      /gone holds no model/,
    );
  });

  it("takes a body that the chat describes as shapes, in layers, from its words or the drawing", async () => {
    const egg = {
      shape: "ellipsoid" as const,
      size: [60, 90, 60] as const,
      at: [5, 0, 0] as const,
    };
    const { host, history } = hostOf({});
    const made = await makeFlat(host, {
      source: { kind: "solid", solid: egg },
      name: "Egg",
      sheet: 6,
      across: "z",
    });
    // It stands on its tip, as high as described, in layers of the sheet.
    assert.deepEqual(
      made?.size.map((value) => Math.round(value)),
      [60, 60, 90],
    );
    assert.equal(made?.parts.length, 15);
    assert.deepEqual(
      made?.bodies.map(({ kind }) => kind),
      ["layers"],
    );
    // The widest layer is as wide as the egg.
    const widest = Math.max(...(made?.parts.map(({ width }) => width) ?? []));
    assert.ok(Math.abs(widest - 60) < 0.6, `${widest} mm`);
    history.commit({
      label: "Add",
      author: { kind: "user" },
      operations: [
        {
          type: "add-object",
          layer: "layer-1",
          index: 0,
          object: {
            id: "image-1",
            kind: "image",
            name: "An egg in glass",
            transform: [1, 0, 0, 1, 0, 0],
            style: { fill: null, stroke: null, strokeWidth: 0 },
            process: null,
            width: 20,
            height: 20,
            src: "data:image/png;base64,AAAA",
            model: { solid: egg },
          },
        },
      ],
    } as never);
    const held = await makeFlat(host, {
      source: { kind: "picture", id: "image-1" },
      sheet: 6,
      across: "z",
    });
    assert.equal(held?.name, "An egg in glass");
    assert.equal(held?.parts.length, 15);
    await assert.rejects(
      makeFlat(host, {
        source: { kind: "solid", solid: { shape: "sphere", r: 0 } },
      }),
      /The solid is wrong: a sphere has a radius r/,
    );
  });

  it("says why it makes nothing, with the size that fits", async () => {
    const files = {
      "box.stl": fileOf([BOX]),
      "vase.stl": fileOf([VASE]),
      "broken.stl": new Uint8Array([1, 2, 3]),
    };
    const { host, history } = hostOf(files, {}, { width: 100, height: 90 });
    await assert.rejects(
      makeFlat(host, { source: file("box.stl") }),
      (error) => {
        assert.ok(error instanceof FlatRefused);
        assert.equal(error.why.key, "flat.why.large");
        assert.equal(
          error.message,
          "The model stays in one piece: box 1 is 120 × 80 mm, larger than the plate of 100 × 90 mm; its longest side may be 94 mm, now it is 120 mm.",
        );
        return true;
      },
    );
    await assert.rejects(
      makeFlat(host, { source: file("vase.stl"), way: "boards" }),
      /none of its bodies is a board/,
    );
    await assert.rejects(
      makeFlat(host, { source: file("vase.stl"), scale: true }),
      /no boards that could be as thick as the sheet/,
    );
    await assert.rejects(
      makeFlat(
        {
          ...host,
          nesting: {
            run: async () => ({
              kind: "done",
              result: { left: 2, operations: [], placed: [] },
            }),
          } as unknown as Nesting,
        },
        { source: file("box.stl"), size: 80 },
      ),
      /2 of the 5 parts find no plate/,
    );
    await assert.rejects(makeFlat(host, { source: file("broken.stl") }), /STL/);
    await assert.rejects(
      makeFlat(host, { source: file("model.step") }),
      /a STEP is exported as one of them first/,
    );
    await assert.rejects(
      makeFlat({ ...host, read: undefined }, { source: file("box.stl") }),
      /reads no files/,
    );
    await assert.rejects(
      makeFlat(host, { source: { kind: "solidcraft" } }),
      /has no SolidCraft/,
    );
    assert.equal(history.steps.length, 0);
  });

  it("makes nothing where the drawing changes meanwhile, and leaves the parts in a row where the nesting stops", async () => {
    const files = { "box.stl": fileOf([BOX]), "cone.stl": fileOf([CONE]) };
    const late = hostOf(files, {
      nesting: {
        run: async () => {
          otherStep(late.history);
          return { kind: "cancelled" };
        },
      } as unknown as Nesting,
    });
    assert.equal(await makeFlat(late.host, { source: file("box.stl") }), null);
    const lettering = hostOf(files, {
      work: {
        run: async (job, input) => {
          const done = await inlineWork.run(job, input as never);
          if (job === "letters") {
            otherStep(lettering.history);
          }
          return done as never;
        },
      },
    });
    assert.equal(
      await makeFlat(lettering.host, { source: file("cone.stl"), sheet: 4 }),
      null,
    );
    assert.deepEqual(lettering.steps, []);
    const stopped = hostOf(files, {
      window: true,
      nesting: ROW,
    });
    const row = await makeFlat(stopped.host, { source: file("box.stl") });
    assert.equal(row?.stopped, true);
    assert.deepEqual(row?.plates, []);
    assert.equal(row?.placed, 5);
    assert.match(notesOf(row)?.join(" ") ?? "", /the parts lie in a row/);
  });
});

describe("the window's calls", () => {
  it("checks the ask of the sheet", () => {
    const ask = {
      source: { kind: "file" },
      way: "auto",
      up: "y",
      across: "z",
      size: 100,
      sheet: 3,
      pins: 3,
      scale: false,
      keep: true,
      fingers: true,
      letters: true,
      names: KIT_NAMES,
    };
    assert.deepEqual(flatAskOf(ask, "a.stl"), {
      ...ask,
      source: { kind: "file", file: "a.stl" },
    });
    assert.deepEqual(flatAskOf({ source: { kind: "solidcraft" } }, null), {
      source: { kind: "solidcraft", body: undefined },
    });
    assert.equal(flatAskOf(ask, null), "Choose a file of a model first.");
    for (const source of [
      null,
      { kind: "web" },
      { kind: "solidcraft", body: 3 },
    ]) {
      assert.equal(
        flatAskOf({ source }, "a.stl"),
        "That is no model to take apart.",
      );
    }
    assert.equal(flatAskOf(undefined, null), "That is no model to take apart.");
    for (const [key, value] of [
      ["way", "none"],
      ["up", 3],
      ["size", 1],
      ["sheet", 900],
      ["pins", "3"],
      ["fingers", "yes"],
      ["keep", 1],
      ["names", null],
      ["names", { ...KIT_NAMES, step: "" }],
    ] as const) {
      assert.equal(
        flatAskOf({ ...ask, [key]: value }, "a.stl"),
        `The ${key} is wrong.`,
      );
    }
  });

  it("chooses a file or takes one that was dropped, and makes the parts as one step of the user", async () => {
    const handlers = new Map<
      string,
      (event: { sender: unknown }, ...args: unknown[]) => unknown
    >();
    const history = new History(createDocument({ width: 300, height: 300 }));
    const changed: Document[] = [];
    const answers = [
      { canceled: true, filePaths: [] },
      { canceled: false, filePaths: [] },
      { canceled: false, filePaths: ["C:/models/box.stl"] },
    ];
    const windows: number[] = [];
    const deps = {
      ipcMain: {
        handle: (
          channel: string,
          listener: (event: { sender: unknown }, ...args: unknown[]) => unknown,
        ) => handlers.set(channel, listener),
      },
      dialog: {
        showOpenDialog: async (...args: unknown[]) => {
          windows.push(args.length);
          return answers.shift() ?? { canceled: true, filePaths: [] };
        },
      },
      BrowserWindow: { fromWebContents: (sender: never) => sender },
      history,
      changed: (document: Document) => changed.push(document),
      work: inlineWork,
      nesting: new Nesting(() => inProcessThread(25, 0)),
      show: () => {},
      materials: { list: () => [{ id: "ply", thickness: 3 }] },
    };
    const drop = flatIpc({
      ...deps,
      read: () =>
        fileOf([hollowed("Box", [120, 80, 50], 3, [[3, 3, 114, 74]])]),
    });
    const call = (channel: string, ...args: unknown[]) =>
      handlers.get(channel)?.({ sender: null }, ...args);
    assert.equal(await call("flat-thickness"), null);
    assert.deepEqual(await call("flat-parts", { source: { kind: "file" } }), {
      refused: "Choose a file of a model first.",
    });
    assert.equal(await call("flat-file"), null);
    const choose = handlers.get("flat-file");
    assert.equal(await choose?.({ sender: {} }), null);
    assert.deepEqual(await choose?.({ sender: {} }), { name: "box.stl" });
    assert.deepEqual(windows, [1, 2, 2]);
    const made = (await call("flat-parts", { source: { kind: "file" } })) as {
      made: FlatMade;
    };
    assert.equal(made.made.name, "box");
    assert.equal(changed.length, 1);
    assert.equal(history.document, changed[0]);
    const refused = (await call("flat-parts", {
      source: { kind: "file" },
      size: 1000,
    })) as { refused: string; why: { key: string } };
    assert.match(refused.refused, /larger than the plate/);
    assert.equal(refused.why.key, "flat.why.large");
    assert.deepEqual(
      await call("flat-parts", { source: { kind: "solidcraft" } }),
      { refused: "This client has no SolidCraft." },
    );
    assert.equal(drop("C:/pictures/cat.png"), null);
    assert.deepEqual(drop("C:/models/Vase.3mf"), { model: "Vase.3mf" });
    // The file on the disk, read as the app reads it.
    const folder = tempFolder("flat-");
    const local = path.join(folder, "Shelf.stl");
    writeFileSync(local, fileOf(SHELF));
    const fromDisk = flatIpc({
      ...deps,
      nesting: {
        run: async () => {
          otherStep(history);
          return { kind: "cancelled" };
        },
      } as unknown as Nesting,
    });
    assert.deepEqual(fromDisk(local), { model: "Shelf.stl" });
    assert.equal(await call("flat-parts", { source: { kind: "file" } }), null);
  });
});

describe("make_flat_parts, the tool of the chat", () => {
  const spaceOf = (more: Partial<Workspace> = {}) => {
    const looks: string[] = [];
    const space: Workspace = {
      history: new History(createDocument({ width: 300, height: 300 })),
      client: "Test agent",
      changed: () => {},
      nesting: new Nesting(() => inProcessThread(25, 0)),
      attachment: (name) =>
        name === "cone.stl" ? fileOf([CONE]) : fileOf([BOX]),
      progress: (look) => looks.push(look ? look.kind : "none"),
      ...more,
    };
    const tool = TOOLS.find((each) => each.name === "make_flat_parts");
    assert.ok(tool);
    const call = (args: Record<string, unknown>) =>
      tool.run(space, args as never) as Promise<{
        name: string;
        size: number[];
        parts: { id: string; width: number }[];
        bodies: { kind: string }[];
        plates: { plate: number; sheet: number }[];
        notes: string[];
      }>;
    return { space, call, looks };
  };

  it("takes a file of the chat apart, as a step of the agent", async () => {
    const { call, looks, space } = spaceOf();
    const made = await call({ file: "box.stl", name: "Tea box" });
    assert.equal(made.name, "Tea box");
    assert.deepEqual(made.size, [120, 80, 50]);
    assert.equal(made.parts[0]?.width, 120);
    assert.deepEqual(made.plates, [{ plate: 1, sheet: 3 }]);
    assert.deepEqual(
      made.bodies.map(({ kind }) => kind),
      ["boards"],
    );
    assert.deepEqual(made.notes, [
      "8 edges where two boards take the same place got fingers.",
    ]);
    assert.equal(looks.at(-1), "none");
    assert.deepEqual(space.history.steps.at(-1)?.author, {
      kind: "agent",
      client: "Test agent",
    });
  });

  it("shows the plate where the parts lie after those the drawing fills", async () => {
    const shown: number[] = [];
    const { call } = spaceOf({ showPlate: (at) => shown.push(at) });
    await call({ file: "box.stl" });
    assert.deepEqual(shown, []);
    await call({ file: "cone.stl", sheet: 4 });
    assert.deepEqual(shown, [1]);
  });

  it("takes the body that SolidCraft has open", async () => {
    const { call } = spaceOf({
      papercraft: { solidcraft: async () => paperMeshOf(SHELF[0] as Named) },
    } as unknown as Partial<Workspace>);
    const made = await call({ solidcraft: true, body: "Bottom" });
    assert.equal(made.name, "Bottom");
    assert.equal(made.parts.length, 1);
  });

  it("refuses no model or two, SolidCraft without one, and a drawing changed meanwhile", async () => {
    const { call, space } = spaceOf();
    await assert.rejects(call({}), /Give one model to take apart/);
    await assert.rejects(
      call({ file: "a.stl", solid: { shape: "sphere", r: 9 } }),
      /Give one model to take apart/,
    );
    await assert.rejects(
      call({ file: "a.stl", solidcraft: true }),
      /Give one model to take apart/,
    );
    await assert.rejects(call({ solidcraft: true }), /has no SolidCraft/);
    await assert.rejects(call({ picture: "path-9" }), /path-9/);
    assert.equal(space.history.steps.length, 0);
    const changing = spaceOf({
      nesting: {
        run: async () => {
          otherStep(changing.space.history);
          return { kind: "cancelled" };
        },
      } as unknown as Nesting,
    });
    await assert.rejects(
      changing.call({ file: "box.stl" }),
      /changed while the model came apart/,
    );
  });
});
