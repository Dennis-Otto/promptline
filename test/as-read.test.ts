// A tool that waits for the window works on what it read before: where the user changes
// that meanwhile, the call changes nothing and says so, rather than put a contour where a
// part had been or give a cropped picture its old pixels back.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { stillAsRead } from "../src/main/mcp/asked.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { upscalePicture } from "../src/main/upscale-pictures.ts";
import { engravingRaster } from "../src/shared/document/dither.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  type Id,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import type { GeometryRequest } from "../src/shared/geometry-request.ts";
import { encodePng } from "../src/shared/png.ts";

const PIXELS = encodePng({
  width: 2,
  height: 2,
  rgba: new Uint8Array(16).fill(90),
});
const SRC = `data:image/png;base64,${Buffer.from(PIXELS).toString("base64")}`;

/** A square to cut and a picture beside it, engraved where asked. */
function drawing(more: object = {}): Document {
  const common = {
    style: { fill: "#e03131", stroke: null, strokeWidth: 0 },
    process: null,
  };
  const objects = [
    {
      ...common,
      id: "square",
      kind: "rect",
      name: "Square",
      transform: [1, 0, 0, 1, 10, 10],
      width: 30,
      height: 30,
      cornerRadius: 0,
    },
    {
      ...common,
      id: "other",
      kind: "rect",
      name: "Other",
      transform: [1, 0, 0, 1, 80, 10],
      width: 30,
      height: 30,
      cornerRadius: 0,
    },
    {
      ...common,
      id: "photo",
      kind: "image",
      name: "Photo",
      transform: [1, 0, 0, 1, 10, 80],
      style: { fill: null, stroke: null, strokeWidth: 0 },
      width: 20,
      height: 20,
      src: SRC,
      ...more,
    },
  ] as DrawObject[];
  return applyAll(createDocument(), [
    { type: "update-layer", id: "layer-1", patch: { process: "cut" } },
    ...objects.map(
      (object, index): Operation => ({
        type: "add-object",
        layer: "layer-1",
        index,
        object,
      }),
    ),
  ]).document;
}

const moved = (id: Id): Operation => ({
  type: "update-object",
  id,
  patch: { transform: [1, 0, 0, 1, 120, 120] },
});

/** The answers of the window, as far as these tools need them. */
function answered({ kind }: GeometryRequest) {
  const path = (id: string): Operation => ({
    type: "add-object",
    layer: "layer-1",
    index: 0,
    object: {
      id,
      kind: "path",
      name: id,
      transform: [1, 0, 0, 1, 0, 0],
      style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
      process: null,
      d: "M5 5 L45 5 L45 45 L5 45 Z",
    },
  });
  return {
    label: kind,
    operations:
      kind === "contour" || kind === "combine"
        ? [path(`${kind}-1`)]
        : ([
            { type: "update-object", id: "photo", patch: { src: SRC } },
          ] as Operation[]),
  };
}

/** A workspace whose user makes a change as the window works, each time it is asked. */
function busy(document: Document, change: readonly Operation[]) {
  const history = new History(document);
  const space: Workspace = {
    history,
    client: "Test agent",
    changed: () => {},
    attachment: () => PIXELS,
    geometry: async (request) => {
      if (history.steps.length === 0 && change.length > 0) {
        history.commit({
          label: "By hand",
          author: { kind: "user" },
          operations: change,
        });
      }
      return answered(request);
    },
  };
  return { space, history };
}

const run = async (space: Workspace, name: string, args: object) =>
  (TOOLS.find((each) => each.name === name) as (typeof TOOLS)[number]).run(
    space,
    args as never,
  );

const CASES: readonly (readonly [string, object, Id, object?])[] = [
  ["make_sticker", { ids: ["square"], bleed: 0 }, "square"],
  ["add_sticker_sheet", { ids: ["square"], peel: "border" }, "square"],
  ["add_peel_tabs", { ids: ["square"], kind: "border" }, "square"],
  ["combine_shapes", { ids: ["square", "other"], op: "union" }, "other"],
  ["add_contour", { ids: ["square"], distance: 2 }, "square"],
  [
    "replace_picture",
    { id: "photo", file: "new.png" },
    "photo",
    { raster: engravingRaster() },
  ],
  ["put_picture_on_part", { picture: "photo", part: "square" }, "photo"],
  ["put_picture_on_part", { picture: "new.png", part: "square" }, "square"],
  [
    "make_inlay",
    {
      ids: ["square"],
      base: "plywood-3",
      insert: "plywood-3",
      nest: false,
    },
    "square",
  ],
];

describe("a tool that waits for the window", () => {
  it("changes nothing where the user changed meanwhile what it works on", async () => {
    for (const [name, args, id, more] of CASES) {
      const { space, history } = busy(drawing(more), [moved(id)]);
      await assert.rejects(
        run(space, name, args),
        /(Square|Other|Photo) changed while this call was at work.*Call it again/,
        name,
      );
      assert.deepEqual(
        history.steps.map((step) => step.label),
        ["By hand"],
        name,
      );
    }
  });

  it("goes on where the user changed something else, or nothing", async () => {
    const { space, history } = busy(drawing(), [moved("other")]);
    await run(space, "make_sticker", { ids: ["square"], bleed: 0 });
    assert.equal(history.steps.length, 2);
    const still = busy(drawing(), []);
    await run(still.space, "add_contour", { ids: ["square"], distance: 2 });
    assert.equal(still.history.steps.length, 1);
  });

  it("minds no pixels that a picture kept at 500 pixels per inch gets by itself", () => {
    const document = drawing({ unscaled: SRC });
    const pixels = (patch: Record<string, unknown>): Document =>
      applyAll(document, [{ type: "update-object", id: "photo", patch }])
        .document;
    const NEW = `${SRC.slice(0, 40)}AAAA`;
    // As the keeper brings them: what the picture is made from stays.
    stillAsRead(
      { history: { document: pixels({ src: NEW, unscaled: SRC }) } },
      document,
      ["photo"],
    );
    // A crop or a background made clear changes that too; so does a move.
    for (const patch of [
      { src: NEW },
      { transform: [1, 0, 0, 1, 1, 1] },
      { locked: true },
    ]) {
      assert.throws(
        () =>
          stillAsRead({ history: { document: pixels(patch) } }, document, [
            "photo",
          ]),
        /^DocumentError: Photo changed/,
      );
    }
    // The pixels of a picture that keeps its own are the user's change alone.
    const plain = drawing();
    const cleared = applyAll(plain, [
      { type: "update-object", id: "photo", patch: { src: NEW } },
    ]).document;
    assert.throws(
      () => stillAsRead({ history: { document: cleared } }, plain, ["photo"]),
      /Photo changed/,
    );
  });

  it("names the first five of many, those that went too, and an id that was taken", () => {
    const ids = Array.from({ length: 7 }, (_, at) => `dot-${at}`);
    const dots = applyAll(
      drawing(),
      ids.map((id, index) => ({
        type: "add-object",
        layer: "layer-1",
        index,
        object: {
          ...(drawing().objects.square as DrawObject),
          id,
          name: id,
        },
      })),
    ).document;
    const gone = applyAll(
      dots,
      ids.map((id) => ({ type: "remove-object", id })),
    ).document;
    assert.throws(
      () => stillAsRead({ history: { document: gone } }, dots, ids),
      /^DocumentError: dot-0, dot-1, dot-2, dot-3, dot-4 and 2 more changed/,
    );
    assert.throws(
      () => stillAsRead({ history: { document: dots } }, gone, ["dot-3"]),
      /^DocumentError: dot-3 changed/,
    );
  });

  it("keeps a picture that was cropped as it was made larger, and its bar goes", async () => {
    const { space, history } = busy(drawing(), [
      { type: "update-object", id: "photo", patch: { width: 10 } },
    ]);
    const looks: unknown[] = [];
    await assert.rejects(
      upscalePicture(
        { ...space, showDepth: (look) => looks.push(look) },
        { id: "photo" },
        () => assert.fail("made it a step"),
      ),
      /Photo changed while this call was at work/,
    );
    assert.deepEqual(looks, [null]);
    assert.equal(history.steps.length, 1);
  });

  it("takes the bar of a depth map away that was stopped", async () => {
    const stop = new AbortController();
    const { space } = busy(drawing(), []);
    const looks: unknown[] = [];
    await assert.rejects(
      run(
        {
          ...space,
          signal: stop.signal,
          depthModel: { bytes: async () => new Uint8Array() } as never,
          showDepth: (look) => looks.push(look),
          geometry: async () => {
            stop.abort();
            return { label: "Depth map", operations: [moved("photo")] };
          },
        },
        "make_depth_map",
        { id: "photo" },
      ),
      /The call was stopped/,
    );
    assert.equal(looks.at(-1), null);
  });
});
