import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { z } from "zod";
import { CRYSTAL_TOOLS, putModel } from "../src/main/mcp/crystal-tools.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { ToolImage, Workspace } from "../src/main/mcp/workspace.ts";
import {
  type CrystalAsk,
  inlineWork,
  type Work,
} from "../src/main/work/jobs.ts";
import { type Mesh, writeModel } from "../src/shared/crystal/mesh.ts";
import {
  bytesUrl,
  CLOUD_URL,
  MESH_URL,
} from "../src/shared/crystal/model3d.ts";
import { crystalArtboard } from "../src/shared/document/crystal.ts";
import { History } from "../src/shared/document/history.ts";
import {
  type Artboard,
  createDocument,
  type Document,
  DocumentError,
  type DrawObject,
  type ModelOf,
  type Picture,
  plateLeft,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { decodePng, encodePng } from "../src/shared/png.ts";

/** A small block, its points far apart, so that the engine is quick. */
const BLOCK = crystalArtboard(30, 30, {
  depth: 30,
  margin: 2,
  pitch: 0.5,
  layer: 0.5,
});

/** The block as the answers say it. */
const BLOCK_ENTRY = {
  width: 30,
  height: 30,
  depth: 30,
  shape: "block",
  margin: 2,
  pitch: 0.5,
  layer: 0.5,
  room: { x: [2, 28], y: [2, 28], z: [2, 28] },
};

/** A rectangle filled black, its corner at x and y. */
function rect(
  id: string,
  name: string,
  x: number,
  y: number,
  width: number,
  height: number,
): DrawObject {
  return {
    id,
    kind: "rect",
    name,
    transform: [1, 0, 0, 1, x, y],
    style: { fill: "#000000", stroke: null, strokeWidth: 0 },
    process: null,
    width,
    height,
    cornerRadius: 0,
  };
}

/** A text that no font laid out yet, so that it draws nothing and has no box. */
const UNLAID: DrawObject = {
  id: "text-1",
  kind: "text",
  name: "Word",
  transform: [1, 0, 0, 1, 5, 5],
  style: { fill: "#000000", stroke: null, strokeWidth: 0 },
  process: null,
  text: "Word",
  fontFamily: "Inter",
  fontSize: 5,
};

/** A PNG of 2 × 2 white pixels. */
const WHITE = encodePng({
  width: 2,
  height: 2,
  rgba: new Uint8Array(16).fill(255),
});

const pngUrl = (png: Uint8Array) =>
  `data:image/png;base64,${Buffer.from(png).toString("base64")}`;

/** A cuboid of these sides in mm round its middle, its 12 triangles facing out. */
function cuboid(x: number, y: number, z: number): Mesh {
  return {
    positions: Float32Array.from(
      [0, 1, 2, 3, 4, 5, 6, 7].flatMap((corner) => [
        ((corner & 1 ? 1 : -1) * x) / 2,
        ((corner & 2 ? 1 : -1) * y) / 2,
        ((corner & 4 ? 1 : -1) * z) / 2,
      ]),
    ),
    triangles: Uint32Array.from([
      0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6, 0, 1, 4, 1, 5, 4, 2, 6, 3, 3, 6, 7, 0,
      4, 2, 2, 4, 6, 1, 3, 5, 3, 7, 5,
    ]),
  };
}

/** A cloud of four points, as a PLY without faces is. */
const CLOUD: Mesh = {
  positions: Float32Array.from([0, 0, 0, 8, 0, 0, 0, 1, 0, 0, 0, 2]),
  triangles: new Uint32Array(0),
};

/**
 * A bar of a solid, flat so that the picture of its front, 900 pixels on its longer
 * side, is small and quick.
 */
const BAR = { shape: "box", size: [20, 2, 4] };

/** A picture that is the front of a model, as a project of before may hold it: no file, no look. */
function modelPicture(model: ModelOf): Picture {
  return {
    id: "image-9",
    kind: "image",
    name: "Kept",
    transform: [1, 0, 0, 1, 10, 10],
    style: { fill: null, stroke: null, strokeWidth: 0 },
    process: null,
    width: 10,
    height: 10,
    src: pngUrl(WHITE),
    model,
  };
}

/** A document of the artboard with objects on its first layer, which engraves unless said. */
function documentOf(
  objects: readonly DrawObject[] = [],
  artboard: Artboard = BLOCK,
  process: "engrave-raster" | "none" = "engrave-raster",
  plates = 1,
): Document {
  const operations: Operation[] = [
    { type: "update-layer", id: "layer-1", patch: { process } },
    ...objects.map(
      (object, index): Operation => ({
        type: "add-object",
        layer: "layer-1",
        index,
        object,
      }),
    ),
  ];
  const document = createDocument(artboard);
  return applyAll(plates > 1 ? { ...document, plates } : document, operations)
    .document;
}

/** A workspace of the chat on a document, with its files and what it offered and showed. */
function workspaceOf(document: Document, chat: Partial<Workspace> = {}) {
  const files = new Map<string, Uint8Array>();
  const offered: { bytes: Uint8Array; name: string }[] = [];
  const shown: string[] = [];
  const space: Workspace = {
    history: new History(document),
    client: "Claude Code",
    changed: () => {},
    attachment: (file) => {
      const bytes = files.get(file);
      if (!bytes) {
        throw new DocumentError(`${file} is no file of the chat.`);
      }
      return bytes;
    },
    offerFile: async (bytes, name) => {
      offered.push({ bytes, name });
      return `/chat/downloads/${name}`;
    },
    showCrystal: (view) => {
      shown.push(view);
    },
    ...chat,
  };
  return { space, files, offered, shown };
}

type Answer = Record<string, unknown>;

/** The answer of a tool of the crystal, a refusal as a rejection. */
async function call<Said = Answer>(
  space: Workspace,
  name: string,
  args: Record<string, unknown> = {},
): Promise<Said> {
  const found = CRYSTAL_TOOLS.find((each) => each.name === name);
  assert.ok(found, name);
  return (await found.run(space, args as never)) as Said;
}

/** What an object's look in the crystal says. */
interface LookAnswer {
  readonly objects: Answer[];
  readonly box?: { x: number; y: number; width: number; height: number };
  readonly block: Answer;
}

/** An object of the document of a workspace, by its id. */
const objectOf = (space: Workspace, id: string) =>
  space.history.document.objects[id] as DrawObject;

/** What the pictures of render_crystal say. */
const saidOf = (result: ToolImage) =>
  JSON.parse(result.text) as {
    block: Answer;
    points: number;
    leftOut?: number;
    leftOutWhy?: string;
    tooMany?: string;
    box: {
      x: [number, number];
      y: [number, number];
      z: [number, number];
    } | null;
    objects: Answer[];
  };

/** A work that runs the jobs here and notes each by its name. */
function notedWork(): { work: Work; asked: string[] } {
  const asked: string[] = [];
  return {
    asked,
    work: {
      run: (job, input, progress) => {
        asked.push(job);
        return inlineWork.run(job, input, progress);
      },
    },
  };
}

/** A work that makes the crystal with at most `most` points, as a crystal too full does. */
function fewest(most: number): Work {
  return {
    run: (job, input, progress) =>
      inlineWork.run(
        job,
        (job === "crystal"
          ? { ...(input as CrystalAsk), most }
          : input) as never,
        progress,
      ),
  };
}

describe("the tool set_crystal", () => {
  it("makes the artboard the front of a crystal of the size given, its points as xTool starts them", async () => {
    const { space } = workspaceOf(createDocument());
    const answer = await call(space, "set_crystal", {
      width: 40,
      height: 30,
      depth: 20,
    });
    assert.deepEqual(answer, {
      block: {
        width: 40,
        height: 30,
        depth: 20,
        shape: "block",
        margin: 2,
        pitch: 0.07,
        layer: 0.07,
        room: { x: [2, 38], y: [2, 28], z: [2, 18] },
      },
    });
    assert.deepEqual(space.history.document.artboard, {
      width: 40,
      height: 30,
      machine: "x1-crystal",
      crystal: { depth: 20, margin: 2, pitch: 0.07, layer: 0.07 },
    });
    const step = space.history.steps.at(-1);
    assert.equal(step?.label, "Make the artboard a crystal of 40 × 30 × 20 mm");
    assert.deepEqual(step?.author, { kind: "agent", client: "Claude Code" });
  });

  it("takes a block that is sold, a heart as a heart", async () => {
    const { space } = workspaceOf(createDocument());
    const answer = await call<{ block: Answer }>(space, "set_crystal", {
      block: "heart-95x80",
    });
    assert.equal(answer.block.shape, "heart");
    assert.deepEqual(space.history.document.artboard.crystal, {
      shape: "heart",
      depth: 40,
      margin: 2,
      pitch: 0.07,
      layer: 0.07,
    });
    assert.equal(space.history.document.artboard.width, 95);
    assert.equal(space.history.document.artboard.height, 80);
  });

  it("keeps what a call doesn't give of a crystal already set", async () => {
    const { space } = workspaceOf(createDocument());
    await call(space, "set_crystal", {
      width: 40,
      height: 30,
      depth: 20,
      shape: "heart",
      margin: 3,
      pitch: 0.1,
      layer: 0.2,
    });
    const answer = await call(space, "set_crystal", { pitch: 0.5 });
    assert.deepEqual(answer.block, {
      width: 40,
      height: 30,
      depth: 20,
      shape: "heart",
      margin: 3,
      pitch: 0.5,
      layer: 0.2,
      room: { x: [3, 37], y: [3, 27], z: [3, 17] },
    });
    // A block that is sold takes its own sizes, the rest stays.
    const sold = await call<{ block: Answer }>(space, "set_crystal", {
      block: "cube-60",
    });
    assert.deepEqual(sold.block, {
      width: 60,
      height: 60,
      depth: 60,
      shape: "block",
      margin: 3,
      pitch: 0.5,
      layer: 0.2,
      room: { x: [3, 57], y: [3, 57], z: [3, 57] },
    });
  });

  it("makes a block as deep as its front is narrow where no depth is given", async () => {
    const { space } = workspaceOf(createDocument());
    const answer = await call<{ block: Answer }>(space, "set_crystal", {
      width: 40,
      height: 25,
    });
    assert.equal(answer.block.depth, 25);
    // An artboard of the machine that keeps no block is a cube of its smaller side.
    const bare = workspaceOf(
      createDocument({ width: 50, height: 80, machine: "x1-crystal" }),
    );
    const kept = await call<{ block: Answer }>(bare.space, "set_crystal", {
      margin: 1,
    });
    assert.deepEqual(kept.block, {
      width: 50,
      height: 80,
      depth: 50,
      shape: "block",
      margin: 1,
      pitch: 0.07,
      layer: 0.07,
      room: { x: [1, 49], y: [1, 79], z: [1, 49] },
    });
  });

  it("refuses a crystal without its size, and a margin that leaves no room", async () => {
    const { space } = workspaceOf(createDocument());
    await assert.rejects(
      call(space, "set_crystal", {}),
      /^DocumentError: Give the size of the user's crystal/,
    );
    await assert.rejects(
      call(space, "set_crystal", { width: 40 }),
      /Give the size of the user's crystal/,
    );
    await assert.rejects(
      call(space, "set_crystal", { width: 10, height: 12, margin: 5 }),
      /^DocumentError: A margin of 5 mm on each side leaves no room in a block of 10 × 12 × 10 mm\.$/,
    );
    assert.equal(space.history.steps.length, 0);
  });
});

describe("the tool set_artboard on a crystal", () => {
  const setArtboard = (space: Workspace, args: Answer) => {
    const found = TOOLS.find((each) => each.name === "set_artboard");
    assert.ok(found);
    return found.run(space, args as never) as { artboard: Artboard };
  };

  it("keeps the depth, the margin and the points of the crystal as its front changes", async () => {
    const { space } = workspaceOf(createDocument());
    await call(space, "set_crystal", {
      width: 40,
      height: 30,
      depth: 20,
      margin: 3,
    });
    assert.deepEqual(
      setArtboard(space, { width: 60, height: 50, machine: "x1-crystal" })
        .artboard,
      {
        width: 60,
        height: 50,
        machine: "x1-crystal",
        crystal: { depth: 20, margin: 3, pitch: 0.07, layer: 0.07 },
      },
    );
    // Another machine leaves the crystal behind.
    assert.deepEqual(setArtboard(space, { machine: "x1" }).artboard, {
      width: 615,
      height: 320,
      machine: "x1",
    });
    // The machine of the crystal on an artboard that had none is a block of its own size.
    assert.deepEqual(setArtboard(space, { machine: "x1-crystal" }).artboard, {
      width: 50,
      height: 80,
      machine: "x1-crystal",
    });
  });
});

describe("the tool place_in_crystal", () => {
  const square = () => rect("rect-1", "Square", 10, 10, 10, 10);

  it("sets the form and the depth of an object, and says what it reaches", async () => {
    const { space } = workspaceOf(documentOf([square()]));
    const answer = await call<LookAnswer>(space, "place_in_crystal", {
      ids: ["Square"],
      form: "extrude",
      depth: 6,
      z: 10,
    });
    assert.deepEqual(answer, {
      objects: [
        {
          id: "rect-1",
          name: "Square",
          form: "extrude",
          middle: 10,
          depth: 6,
          reaches: [7, 13],
        },
      ],
      box: { x: 10, y: 10, width: 10, height: 10 },
      block: BLOCK_ENTRY,
    });
    assert.deepEqual(objectOf(space, "rect-1").crystal, {
      form: "extrude",
      z: 10,
      depth: 6,
    });
    assert.equal(
      space.history.steps.at(-1)?.label,
      "Place Square in the crystal",
    );
  });

  it("keeps the look that a call doesn't change, and takes it away with reset", async () => {
    const { space } = workspaceOf(documentOf([square()]));
    await call(space, "place_in_crystal", {
      ids: ["rect-1"],
      form: "extrude",
      z: 10,
    });
    const more = await call<LookAnswer>(space, "place_in_crystal", {
      ids: ["rect-1"],
      fill: "volume",
      invert: true,
      even: false,
      density: 0.5,
      layers: 3,
      gap: 0.4,
      cut: 0.2,
    });
    assert.deepEqual(more.objects[0], {
      id: "rect-1",
      name: "Square",
      form: "extrude",
      middle: 10,
      depth: 4,
      reaches: [8, 12],
      fill: "volume",
      invert: true,
      even: false,
      density: 0.5,
      layers: 3,
      gap: 0.4,
      cut: 0.2,
    });
    const flat = await call<LookAnswer>(space, "place_in_crystal", {
      ids: ["rect-1"],
      reset: true,
    });
    assert.deepEqual(objectOf(space, "rect-1").crystal, { form: "flat" });
    assert.deepEqual(flat.objects[0], {
      id: "rect-1",
      name: "Square",
      form: "flat",
      middle: 15,
      depth: 0,
      reaches: [15, 15],
    });
    // A reset with a form takes the depth that the form reaches where none is given.
    const relief = await call<LookAnswer>(space, "place_in_crystal", {
      ids: ["rect-1"],
      reset: true,
      form: "relief",
    });
    assert.deepEqual(objectOf(space, "rect-1").crystal, { form: "relief" });
    assert.deepEqual(relief.objects[0]?.reaches, [11, 19]);
  });

  it("warns of an object that reaches into the margin at the front or the back", async () => {
    const { space } = workspaceOf(documentOf([square()]));
    const front = await call<LookAnswer>(space, "place_in_crystal", {
      ids: ["Square"],
      form: "solid",
      z: 3,
    });
    assert.deepEqual(front.objects[0]?.reaches, [-5, 11]);
    assert.equal(
      front.objects[0]?.warning,
      "It reaches closer than 2 mm to the front or the back of the block, where its points are left out",
    );
    const back = await call<LookAnswer>(space, "place_in_crystal", {
      ids: ["Square"],
      z: 27,
    });
    assert.deepEqual(back.objects[0]?.reaches, [19, 35]);
    assert.ok(back.objects[0]?.warning);
    const inside = await call<LookAnswer>(space, "place_in_crystal", {
      ids: ["Square"],
      z: 15,
    });
    assert.equal(inside.objects[0]?.warning, undefined);
  });

  it("scales objects as one, keeping their proportions, about their middle", async () => {
    const { space } = workspaceOf(
      documentOf([square(), rect("rect-2", "Bar", 10, 22, 10, 2)]),
    );
    const wide = await call<LookAnswer>(space, "place_in_crystal", {
      ids: ["Square", "Bar"],
      width: 20,
    });
    assert.deepEqual(wide.box, { x: 5, y: 3, width: 20, height: 28 });
    assert.equal(
      space.history.steps.at(-1)?.label,
      "Place 2 objects in the crystal",
    );
    const half = await call<LookAnswer>(space, "place_in_crystal", {
      ids: ["Square", "Bar"],
      scale: 0.5,
    });
    assert.deepEqual(half.box, { x: 10, y: 10, width: 10, height: 14 });
    const low = await call<LookAnswer>(space, "place_in_crystal", {
      ids: ["Square", "Bar"],
      height: 7,
    });
    assert.deepEqual(low.box, { x: 12.5, y: 13.5, width: 5, height: 7 });
  });

  it("places the middle of their box in mm from the left and the top of the block", async () => {
    const { space } = workspaceOf(documentOf([square()]));
    const both = await call<LookAnswer>(space, "place_in_crystal", {
      ids: ["Square"],
      x: 8,
      y: 20,
    });
    assert.deepEqual(both.box, { x: 3, y: 15, width: 10, height: 10 });
    const across = await call<LookAnswer>(space, "place_in_crystal", {
      ids: ["Square"],
      x: 15,
    });
    assert.deepEqual(across.box, { x: 10, y: 15, width: 10, height: 10 });
    const down = await call<LookAnswer>(space, "place_in_crystal", {
      ids: ["Square"],
      y: 15,
    });
    assert.deepEqual(down.box, { x: 10, y: 10, width: 10, height: 10 });
  });

  it("fits objects as large as the room inside the margin allows, in its middle unless placed", async () => {
    const { space } = workspaceOf(
      documentOf([rect("rect-1", "Wide", 0, 0, 10, 5)]),
    );
    const fitted = await call<LookAnswer>(space, "place_in_crystal", {
      ids: ["Wide"],
      fit: true,
    });
    assert.deepEqual(fitted.box, { x: 2, y: 8.5, width: 26, height: 13 });
    const left = await call<LookAnswer>(space, "place_in_crystal", {
      ids: ["Wide"],
      fit: true,
      x: 14,
      y: 10,
    });
    assert.deepEqual(left.box, { x: 1, y: 3.5, width: 26, height: 13 });
  });

  it("fits a model of 3D in its depth too, round the depth of its middle", async () => {
    const mesh = bytesUrl(MESH_URL, writeModel(cuboid(10, 10, 10), "glb"));
    const slab = crystalArtboard(60, 40, {
      depth: 12,
      margin: 2,
      pitch: 0.5,
      layer: 0.5,
    });
    const model = modelPicture({ src: mesh });
    const { space } = workspaceOf(documentOf([model], slab));
    const fit = (args: Record<string, unknown> = {}) =>
      call<LookAnswer>(space, "place_in_crystal", {
        ids: ["Kept"],
        fit: true,
        ...args,
      });
    // 8 mm of the 12 mm lie between the margins, so the cube is no larger than that.
    const middle = await fit();
    assert.deepEqual(middle.box, { x: 26, y: 16, width: 8, height: 8 });
    assert.deepEqual(middle.objects[0]?.reaches, [2, 10]);
    assert.equal(middle.objects[0]?.warning, undefined);
    // Nearer to the front, less: 2 mm to each side of 4 mm.
    assert.deepEqual((await fit({ z: 4 })).objects[0]?.reaches, [2, 6]);
    // It keeps that depth, by which it fits again.
    assert.deepEqual((await fit()).objects[0]?.reaches, [2, 6]);
    // A depth of its own doesn't follow the size, so the front alone counts.
    const deep = await fit({ z: 6, depth: 5 });
    assert.deepEqual(deep.box, { x: 12, y: 2, width: 36, height: 36 });
    assert.deepEqual(deep.objects[0]?.reaches, [3.5, 8.5]);
    // A middle in the margin already, which no size takes out of it, and without its look.
    assert.equal((await fit({ z: 1 })).box?.width, 36);
    assert.deepEqual((await fit({ reset: true })).box, {
      x: 26,
      y: 16,
      width: 8,
      height: 8,
    });
  });

  it("counts the layers of a flat object to what it reaches", async () => {
    const { space } = workspaceOf(documentOf([square()]));
    const thick = await call<LookAnswer>(space, "place_in_crystal", {
      ids: ["Square"],
      layers: 5,
      gap: 1,
      z: 4,
    });
    assert.equal(thick.objects[0]?.depth, 4);
    assert.deepEqual(thick.objects[0]?.reaches, [2, 6]);
    assert.equal(thick.objects[0]?.warning, undefined);
    const near = await call<LookAnswer>(space, "place_in_crystal", {
      ids: ["Square"],
      z: 3,
    });
    assert.ok(near.objects[0]?.warning);
  });

  it("places the objects of another plate from the corner of their plate", async () => {
    const plain = documentOf([], BLOCK, "engrave-raster", 2);
    const left = plateLeft(plain, 1);
    const { space } = workspaceOf(
      documentOf(
        [rect("rect-1", "Square", left + 2, 2, 10, 10)],
        BLOCK,
        "engrave-raster",
        2,
      ),
    );
    const answer = await call<LookAnswer>(space, "place_in_crystal", {
      ids: ["Square"],
      x: 15,
      y: 15,
    });
    assert.deepEqual(answer.box, { x: 10, y: 10, width: 10, height: 10 });
    const [, , , , e, f] = objectOf(space, "rect-1").transform;
    assert.equal(e, left + 10);
    assert.equal(f, 10);
  });

  it("sets the look of an object that draws nothing yet, which has no box to fit", async () => {
    const { space } = workspaceOf(documentOf([UNLAID]));
    const answer = await call<LookAnswer>(space, "place_in_crystal", {
      ids: ["Word"],
      fit: true,
      form: "extrude",
    });
    assert.equal(answer.box, undefined);
    assert.deepEqual(answer.objects[0], {
      id: "text-1",
      name: "Word",
      form: "extrude",
      middle: 15,
      depth: 4,
      reaches: [13, 17],
    });
    // Without a look to change, nothing changes.
    await assert.rejects(
      call(space, "place_in_crystal", { ids: ["Word"], fit: true }),
      /^DocumentError: Give what changes: a form, a depth, a size, a place or another of the look\.$/,
    );
  });

  it("gives a model of 3D the depth that it has for its size, and keeps it a solid", async () => {
    const mesh = bytesUrl(MESH_URL, writeModel(cuboid(10, 10, 10), "glb"));
    const { space } = workspaceOf(documentOf([modelPicture({ src: mesh })]));
    const dense = await call<LookAnswer>(space, "place_in_crystal", {
      ids: ["Kept"],
      density: 0.5,
    });
    // A cube of 10 mm shown 10 mm wide is 10 mm deep.
    assert.deepEqual(dense.objects[0], {
      id: "image-9",
      name: "Kept",
      model: "mesh",
      middle: 15,
      depth: 10,
      reaches: [10, 20],
      density: 0.5,
    });
    assert.deepEqual(objectOf(space, "image-9").crystal, {
      form: "solid",
      density: 0.5,
    });
    const deep = await call<LookAnswer>(space, "place_in_crystal", {
      ids: ["Kept"],
      depth: 4,
    });
    assert.equal(deep.objects[0]?.depth, 4);
    await call(space, "place_in_crystal", { ids: ["Kept"], reset: true });
    assert.deepEqual(objectOf(space, "image-9").crystal, { form: "solid" });
    // A model of a solid says so, one of a file its file.
    const solid = workspaceOf(
      documentOf([
        modelPicture({ solid: { shape: "box", size: [10, 10, 10] } }),
      ]),
    );
    const said = await call<LookAnswer>(solid.space, "place_in_crystal", {
      ids: ["Kept"],
      z: 12,
    });
    assert.equal(said.objects[0]?.model, "solid");
    const filed = workspaceOf(
      documentOf([modelPicture({ src: mesh, file: "cube.stl" })]),
    );
    const named = await call<LookAnswer>(filed.space, "place_in_crystal", {
      ids: ["Kept"],
      z: 12,
    });
    assert.equal(named.objects[0]?.model, "cube.stl");
  });

  it("refuses an artboard that is no crystal, ids that name no objects, a depth beyond the block and a call that changes nothing", async () => {
    const paper = workspaceOf(
      documentOf([square()], { width: 210, height: 297 }),
    );
    await assert.rejects(
      call(paper.space, "place_in_crystal", { ids: ["Square"], z: 5 }),
      /^DocumentError: The artboard is no crystal yet: make it the front of the user's crystal with set_crystal first/,
    );
    const empty = workspaceOf(documentOf());
    await assert.rejects(
      call(empty.space, "place_in_crystal", { ids: ["layer-1"], z: 5 }),
      /^DocumentError: Those name no objects\.$/,
    );
    const { space } = workspaceOf(documentOf([square()]));
    await assert.rejects(
      call(space, "place_in_crystal", { ids: ["Square"], z: 31 }),
      /^DocumentError: The block is 30 mm deep, so nothing lies 31 mm behind its front\.$/,
    );
    await assert.rejects(
      call(space, "place_in_crystal", { ids: ["Square"] }),
      /Give what changes/,
    );
    assert.equal(space.history.steps.length, 0);
    // The back face itself lies in the block.
    const back = await call<LookAnswer>(space, "place_in_crystal", {
      ids: ["Square"],
      z: 30,
    });
    assert.equal(back.objects[0]?.middle, 30);
  });
});

describe("the tool add_3d_model", () => {
  it("puts a model onto the first layer that engraves, past one that cuts, which a crystal can't", async () => {
    const { space } = workspaceOf(
      applyAll(documentOf(), [
        { type: "update-layer", id: "layer-1", patch: { process: "cut" } },
        {
          type: "add-layer",
          layer: {
            id: "lines",
            name: "Lines",
            visible: true,
            locked: false,
            process: "engrave-vector",
            objects: [],
          },
          index: 1,
        },
      ]).document,
    );
    await call(space, "add_3d_model", { solid: BAR });
    assert.deepEqual(
      space.history.document.layers.map((layer) => layer.objects),
      [[], ["image-1"]],
    );
  });

  it("puts a solid into the crystal as large as most of the room allows, onto a new layer that engraves", async () => {
    const { space } = workspaceOf(documentOf([], BLOCK, "none"));
    const answer = await call(space, "add_3d_model", { solid: BAR });
    // 80 % of the 26 mm inside the margin, for the longest side of 20 mm.
    assert.deepEqual(answer, {
      id: "image-1",
      name: "Model",
      size: { width: 20.8, height: 2.08, depth: 4.16 },
      block: BLOCK_ENTRY,
    });
    const document = space.history.document;
    const layer = document.layers[1];
    assert.equal(layer?.name, "Crystal");
    assert.equal(layer?.process, "engrave-raster");
    assert.deepEqual(layer?.objects, ["image-1"]);
    const picture = document.objects["image-1"] as Picture;
    assert.deepEqual(picture.transform, [1, 0, 0, 1, 4.6, 13.96]);
    assert.equal(picture.width, 20.8);
    assert.equal(picture.height, 2.08);
    // With the box of what the solid fills, which its frame shows.
    assert.deepEqual(picture.model, {
      solid: BAR,
      box: { min: [-10, -1, -2], max: [10, 1, 2] },
    });
    assert.deepEqual(picture.crystal, { form: "solid" });
    // The picture of its front is as long as the canvas shows it, 900 pixels.
    const front = decodePng(
      new Uint8Array(
        Buffer.from(picture.src.slice(picture.src.indexOf(",") + 1), "base64"),
      ),
    );
    assert.equal(front?.width, 900);
    assert.equal(front?.height, 90);
    assert.equal(
      space.history.steps.at(-1)?.label,
      "Put Model into the crystal",
    );
  });

  it("makes a model as large and puts it where a call says, turned to the side given", async () => {
    const { space } = workspaceOf(
      documentOf([rect("rect-1", "A", 1, 1, 1, 1)]),
    );
    const answer = await call(space, "add_3d_model", {
      solid: BAR,
      name: "Bar",
      side: "top",
      width: 10,
      x: 8,
      y: 20,
      z: 12,
      fill: "volume",
      density: 0.5,
    });
    // Seen from the top, the bar is 4 mm high and 2 mm deep, here at half its size.
    assert.deepEqual(answer.size, { width: 10, height: 2, depth: 1 });
    const picture = objectOf(space, "image-1") as Picture;
    assert.deepEqual(picture.transform, [1, 0, 0, 1, 3, 19]);
    assert.deepEqual(picture.model, {
      solid: BAR,
      turn: [90, 0, 0],
      box: { min: [-10, -2, -1], max: [10, 2, 1] },
    });
    assert.deepEqual(picture.crystal, {
      form: "solid",
      z: 12,
      fill: "volume",
      density: 0.5,
    });
    // It goes onto the layer that engraves already, on top.
    assert.deepEqual(space.history.document.layers[0]?.objects, [
      "rect-1",
      "image-1",
    ]);
    assert.equal(space.history.document.layers.length, 1);
    const high = await call(space, "add_3d_model", {
      solid: BAR,
      height: 2,
      turn: [0, 0, 90],
    });
    assert.deepEqual(high.size, { width: 0.2, height: 2, depth: 0.4 });
    const deep = await call(space, "add_3d_model", { solid: BAR, depth: 2 });
    assert.deepEqual(deep.size, { width: 10, height: 1, depth: 2 });
  });

  it("reads a model that the user sent, and says how many triangles it has", async () => {
    const { space, files } = workspaceOf(documentOf());
    files.set("C:\\chat\\Brick.STL", writeModel(cuboid(10, 2, 4), "stl"));
    const answer = await call(space, "add_3d_model", {
      file: "C:\\chat\\Brick.STL",
      side: "back",
    });
    assert.deepEqual(answer, {
      id: "image-1",
      name: "Brick",
      size: { width: 20.8, height: 4.16, depth: 8.32 },
      triangles: 12,
      block: BLOCK_ENTRY,
    });
    const model = (objectOf(space, "image-1") as Picture).model;
    assert.equal(model?.file, "Brick.STL");
    assert.deepEqual(model?.turn, [0, 180, 0]);
    assert.ok(model?.src?.startsWith(MESH_URL));
    // A cloud of points comes as it is, and says how many points.
    files.set("/chat/stars.ply", writeModel(CLOUD, "ply"));
    const cloud = await call(space, "add_3d_model", {
      file: "/chat/stars.ply",
      name: "Stars",
      width: 8,
    });
    assert.deepEqual(cloud.size, { width: 8, height: 1, depth: 2 });
    assert.equal(cloud.points, 4);
    assert.equal(cloud.triangles, undefined);
    const stars = objectOf(space, "image-2") as Picture;
    assert.equal(stars.name, "Stars");
    assert.equal(stars.model?.file, "stars.ply");
    assert.equal(stars.model?.turn, undefined);
    assert.ok(stars.model?.src?.startsWith(CLOUD_URL));
  });

  it("puts a model on the plate that the window shows, and runs on the work given", async () => {
    const plain = documentOf([], BLOCK, "engrave-raster", 2);
    const left = plateLeft(plain, 1);
    const { work, asked } = notedWork();
    const { space } = workspaceOf(plain, { shownPlate: () => 1, work });
    await call(space, "add_3d_model", { solid: BAR, x: 15, y: 15 });
    const [, , , , e, f] = objectOf(space, "image-1").transform;
    assert.equal(e, Math.round((left + 4.6) * 100) / 100);
    assert.equal(f, 13.96);
    assert.deepEqual(asked, ["modelPicture"]);
  });

  it("refuses an artboard that is no crystal, and a call with both or neither of a file and a solid", async () => {
    const paper = workspaceOf(createDocument());
    await assert.rejects(
      call(paper.space, "add_3d_model", { solid: BAR }),
      /The artboard is no crystal yet/,
    );
    const { space } = workspaceOf(documentOf());
    const either =
      /^DocumentError: Give one of the file of a model or a picture that the user sent, a picture of the drawing, or a solid\.$/;
    await assert.rejects(call(space, "add_3d_model", {}), either);
    await assert.rejects(
      call(space, "add_3d_model", { file: "/chat/a.stl", solid: BAR }),
      either,
    );
  });

  it("refuses a file in another format, of a client without files, too large or unreadable", async () => {
    const bare = workspaceOf(documentOf(), { attachment: undefined });
    await assert.rejects(
      call(bare.space, "add_3d_model", { file: "/chat/a.stl" }),
      /^DocumentError: This client can place no models: only the chat of Promptline sends them\.$/,
    );
    const { space, files } = workspaceOf(documentOf());
    await assert.rejects(
      call(space, "add_3d_model", { file: "/chat/photo.gif" }),
      /^DocumentError: photo\.gif is no model that xTool Studio takes and no picture: send an STL, OBJ, PLY, 3MF, AMF, GLB, or a PNG, JPG, JPEG, WEBP of one subject\.$/,
    );
    files.set("/chat/huge.stl", new Uint8Array(61 * 1024 * 1024));
    await assert.rejects(
      call(space, "add_3d_model", { file: "/chat/huge.stl" }),
      /^DocumentError: huge\.stl has 61 MB, more than 60 MB\.$/,
    );
    files.set("/chat/broken.stl", new TextEncoder().encode("no model"));
    await assert.rejects(
      call(space, "add_3d_model", { file: "/chat/broken.stl" }),
      /^DocumentError: broken\.stl can't be read: The STL is neither binary nor text\.$/,
    );
    assert.equal(space.history.steps.length, 0);
  });

  it("takes a solid in its input as a tree of shapes of any depth, and no shape that is none", () => {
    const found = CRYSTAL_TOOLS.find((each) => each.name === "add_3d_model");
    assert.ok(found);
    const input = z.object(found.input);
    const solid = {
      shape: "subtract",
      of: [
        { shape: "box", size: [10, 10, 10], round: 1 },
        { shape: "union", of: [{ shape: "sphere", r: 4, at: [0, 0, 5] }] },
      ],
      mirror: "x",
    };
    assert.deepEqual(input.parse({ solid }).solid, solid);
    assert.equal(
      input.safeParse({ solid: { shape: "union", of: [{ shape: "pyramid" }] } })
        .success,
      false,
    );
  });

  it("refuses a solid that is wrong", async () => {
    const { space } = workspaceOf(documentOf());
    await assert.rejects(
      call(space, "add_3d_model", { solid: { shape: "sphere" } }),
      /^DocumentError: The solid is wrong: a sphere has a radius r\.$/,
    );
  });
});

describe("a model without a back", () => {
  it("shows its surface in the crystal, and says that it is open", async () => {
    // A roof of 10 by 10 mm, 4 mm high along its middle.
    const relief: Mesh = {
      positions: Float32Array.of(
        ...[0, 0, 0, 5, 0, 4, 10, 0, 0],
        ...[0, 10, 0, 5, 10, 4, 10, 10, 0],
      ),
      triangles: Uint32Array.of(0, 1, 4, 0, 4, 3, 1, 2, 5, 1, 5, 4),
    };
    const made = workspaceOf(documentOf());
    made.files.set("/chat/Relief.stl", writeModel(relief, "stl"));
    made.files.set("/chat/Dog.stl", writeModel(cuboid(6, 8, 4), "stl"));
    const closed = await call(made.space, "add_3d_model", {
      file: "/chat/Dog.stl",
    });
    assert.equal(closed.open, undefined);
    made.space.history.undo();
    const open = await call(made.space, "add_3d_model", {
      file: "/chat/Relief.stl",
      width: 10,
    });
    assert.match(
      open.open as string,
      /^The model has no back in 100 % of its front, as a relief or a scan/,
    );
    const said = saidOf(
      (await call<ToolImage>(made.space, "render_crystal", {
        views: ["front"],
      })) as ToolImage,
    );
    // A point for each half mm of its 10 by 10 mm.
    assert.equal(said.points, 400);
  });
});

describe("the frame of a solid", () => {
  /** How wide, high and deep the points of a crystal lie, as render_crystal says it. */
  async function filled(space: Workspace): Promise<number[]> {
    const said = saidOf(
      (await call<ToolImage>(space, "render_crystal", {
        views: ["front"],
      })) as ToolImage,
    );
    const box = said.box as NonNullable<typeof said.box>;
    return [box.x, box.y, box.z].map(([from, to]) => to - from);
  }

  it("is full of the solid, however its shapes lie in their boxes, turned as well", async () => {
    const plate = { shape: "extrude", depth: 10 };
    for (const [solid, shares] of [
      // An outline from its corner, which lay in a frame twice as wide.
      [
        {
          ...plate,
          points: [
            [0, 0],
            [40, 0],
            [40, 20],
            [0, 20],
          ],
        },
        [1, 0.5, 0.25],
      ],
      // Two balls in a soft join.
      [
        {
          shape: "union",
          smooth: 6,
          of: [
            { shape: "sphere", r: 5, at: [-5, 0, 0] },
            { shape: "sphere", r: 5, at: [5, 0, 0] },
          ],
        },
        [1, 0.5, 0.5],
      ],
      // A ball turned twice.
      [
        { shape: "union", of: [{ shape: "sphere", r: 5 }], turn: [45, 45, 0] },
        [1, 1, 1],
      ],
    ] as const) {
      const { space } = workspaceOf(documentOf([], BLOCK, "none"));
      await call(space, "add_3d_model", { solid, width: 20 });
      const said = `${JSON.stringify(solid)}: ${await filled(space)}`;
      for (const [axis, side] of (await filled(space)).entries()) {
        const wanted = 20 * (shares[axis] as number);
        assert.ok(side > 0.9 * wanted && side < wanted + 0.3, said);
      }
      // Turned about its front, it fills its new frame as well.
      await call(space, "turn_3d_model", { id: "Model", turn: [0, 0, 90] });
      const turned = objectOf(space, "image-1") as Picture;
      const [wide, high] = (await filled(space)) as [number, number];
      assert.ok(wide > 0.9 * turned.width && wide <= turned.width + 0.1, said);
      assert.ok(
        high > 0.9 * turned.height && high <= turned.height + 0.1,
        said,
      );
    }
  });

  it("stays as it was for a solid of an older drawing, whose frame is the box of its shapes", async () => {
    const pair = {
      shape: "union",
      smooth: 6,
      of: [
        { shape: "sphere", r: 5, at: [-5, 0, 0] },
        { shape: "sphere", r: 5, at: [5, 0, 0] },
      ],
    } as const;
    const { space } = workspaceOf(
      documentOf([modelPicture({ solid: pair })], BLOCK),
    );
    const { width } = objectOf(space, "image-9") as Picture;
    // 20 mm of the 32 mm of the frame, as it was engraved before.
    const [wide] = (await filled(space)) as [number];
    assert.ok(Math.abs(wide - (width * 20) / 32) < 0.05 * width, `${wide}`);
  });
});

describe("the tool add_3d_model joining models", () => {
  /** A workspace with the model of a file, a cuboid of 6 × 8 × 4 mm, its middle where asked. */
  async function withDog(
    place: Record<string, unknown> = {
      x: 10,
      y: 12,
      z: 14,
      fill: "volume",
      density: 0.5,
    },
    chat: Partial<Workspace> = {},
  ) {
    const made = workspaceOf(documentOf(), chat);
    made.files.set("/chat/Dog.stl", writeModel(cuboid(6, 8, 4), "stl"));
    await call(made.space, "add_3d_model", {
      file: "/chat/Dog.stl",
      height: 8,
      ...place,
    });
    return made;
  }

  /** The model on a bar of 10 × 2 × 4 mm under it. */
  const ON_A_BAR = {
    shape: "union",
    of: [
      { shape: "model", model: "Dog" },
      { shape: "box", size: [10, 2, 4], at: [0, -5, 0] },
    ],
  };

  it("joins a model of the drawing with shapes into one body where the model lay, and takes its place", async () => {
    const { space } = await withDog();
    const dog = objectOf(space, "image-1") as Picture;
    assert.deepEqual(dog.transform, [1, 0, 0, 1, 7, 8]);
    const answer = await call(space, "add_3d_model", { solid: ON_A_BAR });
    assert.deepEqual(answer, {
      id: "image-2",
      name: "Dog",
      size: { width: 10, height: 10, depth: 4 },
      joined: ["Dog"],
      removed: ["image-1"],
      block: BLOCK_ENTRY,
    });
    const document = space.history.document;
    assert.equal(document.objects["image-1"], undefined);
    const joined = document.objects["image-2"] as Picture;
    // The model where it was, its top at 8 mm, the bar under it; as deep, as filled.
    assert.deepEqual(joined.transform, [1, 0, 0, 1, 5, 8]);
    assert.deepEqual(joined.crystal, {
      form: "solid",
      z: 14,
      fill: "volume",
      density: 0.5,
    });
    assert.deepEqual(joined.model, {
      solid: {
        shape: "union",
        of: [
          { shape: "model", size: [6, 8, 4], mesh: 0 },
          { shape: "box", size: [10, 2, 4], at: [0, -5, 0] },
        ],
      },
      meshes: [dog.model?.src],
      box: { min: [-5, -6, -2], max: [5, 4, 2] },
    });
    assert.equal(space.history.steps.at(-1)?.label, "Put Dog into the crystal");
    // Its points lie in the model and in the bar alike.
    const rendered = saidOf(
      (await call<ToolImage>(space, "render_crystal", {
        views: ["front"],
      })) as ToolImage,
    );
    assert.ok(rendered.points > 0);
    assert.deepEqual(rendered.box?.y.map(Math.round), [8, 18]);
  });

  it("leaves the model where it lay in a soft join, whose box is wider than its body", async () => {
    const { space } = await withDog();
    await call(space, "add_3d_model", {
      solid: { ...ON_A_BAR, smooth: 3 },
    });
    const joined = objectOf(space, "image-2") as Picture;
    // The top of the model stays at 8 mm, the foot of the bar at 18, the middle at 10.
    assert.ok(Math.abs((joined.transform[5] as number) - 8) < 0.3);
    assert.ok(Math.abs(joined.height - 10) < 0.5, `${joined.height}`);
    assert.ok(
      Math.abs((joined.transform[4] as number) + joined.width / 2 - 10) < 0.2,
    );
    // Joined once more, it is as large as it was, and its first mesh too.
    const { id } = await call(space, "add_3d_model", {
      solid: { shape: "model", model: "Dog" },
      keep: true,
    });
    const again = objectOf(space, id as string) as Picture;
    assert.ok(Math.abs(again.width - joined.width) < 0.3);
    assert.ok(Math.abs(again.height - joined.height) < 0.3);
  });

  it("keeps the models where keep says, and lies as large and where the call says", async () => {
    const { space } = await withDog({});
    const answer = await call(space, "add_3d_model", {
      solid: ON_A_BAR,
      keep: true,
      width: 20,
      x: 9,
      name: "Dog on a bar",
    });
    assert.deepEqual(answer.joined, ["Dog"]);
    assert.equal(answer.removed, undefined);
    assert.ok(objectOf(space, "image-1"));
    const joined = objectOf(space, "image-2") as Picture;
    assert.equal(joined.name, "Dog on a bar");
    // Twice as large: the model's middle a mm higher twice over, in the crystal's middle depth.
    assert.deepEqual(joined.transform, [1, 0, 0, 1, -1, 7]);
    assert.deepEqual(joined.crystal, { form: "solid", z: 15 });
    for (const [given, size] of [
      [{ height: 5 }, { width: 5, height: 5, depth: 2 }],
      [{ depth: 8 }, { width: 20, height: 20, depth: 8 }],
    ] as const) {
      const sized = await call(space, "add_3d_model", {
        solid: ON_A_BAR,
        keep: true,
        y: 10,
        z: 9,
        name: "Sized",
        ...given,
      });
      assert.deepEqual(sized.size, size);
      const placed = objectOf(space, sized.id as string) as Picture;
      assert.equal(placed.transform[5], 10 - size.height / 2);
      assert.equal(placed.crystal?.z, 9);
    }
    // Seen from the top, the bar lies behind the model, which stays where it was.
    const top = await call(space, "add_3d_model", {
      solid: ON_A_BAR,
      keep: true,
      side: "top",
      name: "From the top",
    });
    assert.deepEqual(top.size, { width: 10, height: 4, depth: 10 });
    const seen = objectOf(space, top.id as string) as Picture;
    assert.deepEqual(seen.transform, [1, 0, 0, 1, 10, 13]);
    assert.equal(seen.crystal?.z, 16);
  });

  it("lies in the middle where the models went while it was made, and refuses a solid that is wrong once joined", async () => {
    const { space } = await withDog(
      {},
      {
        work: {
          run: (job, input, progress) => {
            if (job === "modelPicture") {
              space.history.commit({
                label: "Delete",
                author: { kind: "user" },
                operations: [{ type: "remove-object", id: "image-1" }],
              });
            }
            return inlineWork.run(job, input, progress);
          },
        },
      },
    );
    const answer = await call(space, "add_3d_model", { solid: ON_A_BAR });
    assert.deepEqual(answer.joined, ["Dog"]);
    assert.equal(answer.removed, undefined);
    assert.deepEqual(
      (objectOf(space, answer.id as string) as Picture).transform,
      // As a solid of shapes alone: in the middle, as large as most of the room allows.
      [1, 0, 0, 1, 4.6, 4.6],
    );
    const { space: other } = await withDog({});
    await assert.rejects(
      call(other, "add_3d_model", {
        solid: { shape: "model", model: "Dog", size: [0, 1, 1] },
      }),
      /^DocumentError: The solid is wrong: a model has a size of three positive mm\.$/,
    );
  });
});

describe("the tool turn_3d_model", () => {
  it("turns a model round its middle to a turn, keeping its mm for each mm of the model", async () => {
    const { space } = workspaceOf(documentOf());
    await call(space, "add_3d_model", { solid: BAR });
    const before = objectOf(space, "image-1") as Picture;
    const answer = await call(space, "turn_3d_model", {
      id: "image-1",
      turn: [0, 0, 90],
    });
    assert.deepEqual(answer, {
      id: "image-1",
      turn: [0, 0, 90],
      size: { width: 2.08, height: 20.8, depth: 4.16 },
    });
    const after = objectOf(space, "image-1") as Picture;
    assert.equal(after.width, 2.08);
    assert.equal(after.height, 20.8);
    // Its middle stays where it was.
    assert.deepEqual(after.transform, [1, 0, 0, 1, 13.96, 4.6]);
    assert.notEqual(after.src, before.src);
    assert.deepEqual(after.model, {
      solid: BAR,
      turn: [0, 0, 90],
      box: { min: [-1, -10, -2], max: [1, 10, 2] },
    });
    assert.deepEqual(after.crystal, { form: "solid" });
    assert.equal(space.history.steps.at(-1)?.label, "Turn Model");
  });

  it("leaves a model that the user moved while it was drawn anew", async () => {
    const { space } = workspaceOf(documentOf());
    await call(space, "add_3d_model", { solid: BAR });
    const work: Work = {
      run: (job, input, progress) => {
        space.history.commit({
          label: "By hand",
          author: { kind: "user" },
          operations: [
            {
              type: "update-object",
              id: "image-1",
              patch: { transform: [1, 0, 0, 1, 1, 1] },
            },
          ],
        });
        return inlineWork.run(job, input, progress);
      },
    };
    await assert.rejects(
      call({ ...space, work }, "turn_3d_model", {
        id: "image-1",
        side: "back",
      }),
      /Model changed while this call was at work/,
    );
    assert.equal(space.history.steps.at(-1)?.label, "By hand");
  });

  it("keeps how the user turned the model on the canvas, and its middle there", async () => {
    const { space } = workspaceOf(documentOf());
    await call(space, "add_3d_model", { solid: BAR });
    const quarter = [0, 1, -1, 0, 30, 10] as const;
    space.history.commit({
      label: "Turn on the canvas",
      author: { kind: "user" },
      operations: [
        {
          type: "update-object",
          id: "image-1",
          patch: { transform: quarter },
        },
      ],
    });
    const middle = (picture: Picture) => {
      const [a, b, c, d, e, f] = picture.transform;
      const [x, y] = [picture.width / 2, picture.height / 2];
      return [a * x + c * y + e, b * x + d * y + f].map(
        (value) => Math.round(value * 100) / 100,
      );
    };
    const before = middle(objectOf(space, "image-1") as Picture);
    await call(space, "turn_3d_model", { id: "image-1", turn: [0, 0, 90] });
    const after = objectOf(space, "image-1") as Picture;
    assert.deepEqual(after.transform.slice(0, 4), quarter.slice(0, 4));
    assert.deepEqual(middle(after), before);
    assert.notEqual(after.width, after.height);
  });

  it("turns a mesh by the box of its triangles, and an older solid to the size that its body has", async () => {
    const made = workspaceOf(documentOf());
    made.files.set("/chat/Dog.stl", writeModel(cuboid(6, 8, 4), "stl"));
    await call(made.space, "add_3d_model", {
      file: "/chat/Dog.stl",
      height: 8,
    });
    await call(made.space, "turn_3d_model", { id: "Dog", turn: [0, 0, 90] });
    const dog = objectOf(made.space, "image-1") as Picture;
    assert.deepEqual([dog.width, dog.height], [8, 6]);
    assert.equal(dog.model?.box, undefined);
    // Two balls 20 mm wide in a soft join, whose frame of 32 mm was 10 mm wide before.
    const pair = {
      shape: "union",
      smooth: 6,
      of: [
        { shape: "sphere", r: 5, at: [-5, 0, 0] },
        { shape: "sphere", r: 5, at: [5, 0, 0] },
      ],
    } as const;
    const { space } = workspaceOf(documentOf([modelPicture({ solid: pair })]));
    await call(space, "turn_3d_model", { id: "Kept", turn: [0, 0, 0] });
    const kept = objectOf(space, "image-9") as Picture;
    assert.ok(Math.abs(kept.width - (10 * 20) / 32) < 0.1, `${kept.width}`);
  });

  it("turns a model by degrees more, or to show a side, each within a turn", async () => {
    const { space } = workspaceOf(documentOf());
    await call(space, "add_3d_model", { solid: BAR, turn: [0, 0, 90] });
    const by = await call(space, "turn_3d_model", {
      id: "Model",
      by: [0, 0, -180],
    });
    assert.deepEqual(by.turn, [0, 0, 270]);
    const side = await call(space, "turn_3d_model", {
      id: "Model",
      side: "back",
    });
    assert.deepEqual(side.turn, [0, 180, 0]);
    // Without a turn of before, by turns from as it came.
    const plain = workspaceOf(
      documentOf([modelPicture({ solid: { shape: "box", size: [10, 8, 1] } })]),
    );
    const turned = await call(plain.space, "turn_3d_model", {
      id: "Kept",
      by: [0, 90, 0],
    });
    assert.deepEqual(turned.turn, [0, 90, 0]);
    // A picture without a look keeps none.
    assert.equal(objectOf(plain.space, "image-9").crystal, undefined);
    assert.deepEqual(turned.size, { width: 1, height: 8, depth: 10 });
  });

  it("keeps the depth that the look gives for each mm of the model", async () => {
    const { space } = workspaceOf(documentOf());
    await call(space, "add_3d_model", { solid: BAR });
    await call(space, "place_in_crystal", { ids: ["Model"], depth: 6.24 });
    // Round the axis of the view the depth stays as it is.
    const round = await call(space, "turn_3d_model", {
      id: "Model",
      turn: [0, 0, 90],
    });
    assert.equal((round.size as Answer).depth, 6.24);
    assert.equal(objectOf(space, "image-1").crystal?.depth, 6.24);
    // Seen from the top, the 2 mm of the bar's height lie in depth, each 1.56 mm deep as before.
    const top = await call(space, "turn_3d_model", {
      id: "Model",
      side: "top",
    });
    assert.deepEqual(top.size, { width: 20.8, height: 4.16, depth: 3.12 });
    assert.deepEqual(objectOf(space, "image-1").crystal, {
      form: "solid",
      depth: 3.12,
    });
  });

  it("runs on the work given", async () => {
    const { work, asked } = notedWork();
    const { space } = workspaceOf(
      documentOf([modelPicture({ solid: { shape: "box", size: [10, 1, 1] } })]),
      { work },
    );
    await call(space, "turn_3d_model", { id: "Kept", side: "top" });
    assert.deepEqual(asked, ["modelPicture"]);
  });

  it("refuses an artboard that is no crystal, a picture that is no model and a call without a turn", async () => {
    const paper = workspaceOf(createDocument());
    await assert.rejects(
      call(paper.space, "turn_3d_model", { id: "image-1", side: "back" }),
      /The artboard is no crystal yet/,
    );
    const { space } = workspaceOf(
      documentOf([
        rect("rect-1", "Square", 10, 10, 10, 10),
        modelPicture({ solid: { shape: "sphere", r: 5 } }),
      ]),
    );
    await assert.rejects(
      call(space, "turn_3d_model", { id: "Square", side: "back" }),
      /^DocumentError: Square is no model of 3D: only one that add_3d_model placed turns\.$/,
    );
    await assert.rejects(
      call(space, "turn_3d_model", { id: "Kept" }),
      /^DocumentError: Give a side, a turn or by how much\.$/,
    );
  });
});

describe("the tool render_crystal", () => {
  it("draws the crystal from the views given, and counts its points", async () => {
    const { space } = workspaceOf(
      documentOf([rect("rect-1", "Square", 10, 10, 10, 10)]),
    );
    const result = await call<ToolImage>(space, "render_crystal", {
      views: ["top", { yaw: 30, pitch: 20 }],
      size: 200,
    });
    const first = decodePng(result.image);
    assert.equal(first?.width, 200);
    assert.equal(first?.height, 200);
    const [second, ...rest] = result.more ?? [];
    assert.ok(second && decodePng(second.image));
    assert.equal(rest.length, 0);
    const said = saidOf(result);
    assert.deepEqual(said.block, BLOCK_ENTRY);
    // A flat square of 10 mm, its points 0.5 mm apart.
    assert.equal(said.points, 400);
    assert.deepEqual(said.objects, [
      { id: "rect-1", name: "Square", points: 400 },
    ]);
    assert.ok(said.box);
    assert.ok(said.box.x[0] >= 10 && said.box.x[1] <= 20);
    assert.ok(said.box.z[0] >= 14.5 && said.box.z[1] <= 15.5);
    assert.equal(said.leftOut, undefined);
    assert.equal(said.tooMany, undefined);
  });

  it("draws the angle, the front and the side unless asked otherwise, 800 pixels wide", async () => {
    const { space } = workspaceOf(documentOf());
    const result = await call<ToolImage>(space, "render_crystal", {
      size: 200,
    });
    assert.equal(result.more?.length, 2);
    const wide = await call<ToolImage>(space, "render_crystal", {
      views: ["front"],
    });
    assert.equal(decodePng(wide.image)?.width, 800);
    assert.equal(wide.more?.length, 0);
    const said = saidOf(result);
    assert.equal(said.points, 0);
    assert.equal(said.box, null);
    assert.deepEqual(said.objects, []);
  });

  it("says what was left out at the margin, and of a crystal with too many points", async () => {
    // A square over the whole front reaches into the margin on every side.
    const whole = documentOf([rect("rect-1", "Plate", 0, 0, 30, 30)]);
    const { space } = workspaceOf(whole);
    const said = saidOf(
      await call<ToolImage>(space, "render_crystal", {
        views: ["front"],
        size: 200,
      }),
    );
    assert.ok((said.leftOut as number) > 0);
    assert.equal(
      said.leftOutWhy,
      `Up to ${said.leftOut} points (a corner or an overlap counts more than once) lay closer than 2 mm to a face of the block, where the glass would crack, and were left out: make those objects smaller, or move them in`,
    );
    assert.equal(said.objects[0]?.leftOut, said.leftOut);
    const full = workspaceOf(whole, { work: fewest(100) });
    const crowded = saidOf(
      await call<ToolImage>(full.space, "render_crystal", {
        views: ["front"],
        size: 200,
      }),
    );
    assert.equal(crowded.points, 100);
    assert.equal(
      crowded.tooMany,
      "More points came than 6,000,000, too many for one PLY of xTool Studio: raise the pitch or the layer with set_crystal, or lower the density of the largest objects",
    );
  });

  it("draws the plate given, counted from 1, or the one that the window shows", async () => {
    const plain = documentOf([], BLOCK, "engrave-raster", 2);
    const left = plateLeft(plain, 1);
    const document = documentOf(
      [rect("rect-1", "Second", left + 10, 10, 5, 5)],
      BLOCK,
      "engrave-raster",
      2,
    );
    const counted = async (chat: Partial<Workspace>, plate?: number) =>
      saidOf(
        await call<ToolImage>(
          workspaceOf(document, chat).space,
          "render_crystal",
          {
            views: ["front"],
            size: 200,
            ...(plate ? { plate } : {}),
          },
        ),
      ).points;
    assert.equal(await counted({}), 0);
    assert.equal(await counted({}, 2), 100);
    assert.equal(await counted({ shownPlate: () => 1 }), 100);
    assert.equal(await counted({ shownPlate: () => 1 }, 1), 0);
    // One that the drawing hasn't is no empty crystal.
    await assert.rejects(
      counted({}, 3),
      /^DocumentError: There is no plate 3: the drawing takes 2\.$/,
    );
  });

  it("refuses an artboard that is no crystal", async () => {
    await assert.rejects(
      call(workspaceOf(createDocument()).space, "render_crystal"),
      /The artboard is no crystal yet/,
    );
  });
});

describe("the tool export_crystal", () => {
  const square = () => rect("rect-1", "Square", 10, 10, 10, 10);

  it("offers the points as a PLY in text, and says where it lies in xTool Studio", async () => {
    const { space, offered } = workspaceOf(documentOf([square()]));
    const answer = await call(space, "export_crystal");
    assert.equal(offered.length, 1);
    const { bytes, name } = offered[0] as { bytes: Uint8Array; name: string };
    assert.equal(name, "Crystal.ply");
    const text = new TextDecoder().decode(bytes);
    assert.match(text, /^ply\nformat ascii 1\.0\n/);
    assert.match(text, /element vertex 400\n/);
    assert.equal(answer.file, "/chat/downloads/Crystal.ply");
    assert.equal(answer.name, "Crystal.ply");
    assert.equal(answer.bytes, bytes.length);
    assert.equal(answer.points, 400);
    assert.deepEqual(answer.block, BLOCK_ENTRY);
    assert.match(
      answer.place as string,
      /^In xTool Studio, choose the X1 with its UV laser and Inner engraving, set the material to the crystal of 30 × 30 × 30 mm lying front face up, import the file with Keep size, and place it so that its box runs 1\d\.\d+ to 1\d\.\d+ mm from the left of the crystal, 1\d\.\d+ to 1\d\.\d+ mm from its bottom edge \(the top of the front lies at the back of the bed\), and 1\d\.\d+ to 1\d\.\d+ mm below its top face\.$/,
    );
    assert.match(answer.note as string, /Download/);
  });

  it("writes a PLY in binary where asked, of the plate given, under the name given", async () => {
    const plain = documentOf([], BLOCK, "engrave-raster", 2);
    const left = plateLeft(plain, 1);
    const { space, offered } = workspaceOf(
      documentOf(
        [square(), rect("rect-2", "Small", left + 10, 10, 5, 5)],
        BLOCK,
        "engrave-raster",
        2,
      ),
    );
    const answer = await call(space, "export_crystal", {
      binary: true,
      name: "Gift",
      plate: 2,
    });
    assert.equal(answer.name, "Gift.ply");
    assert.equal(answer.points, 100);
    const text = new TextDecoder().decode(offered[0]?.bytes.subarray(0, 40));
    assert.match(text, /^ply\nformat binary_little_endian 1\.0\n/);
  });

  it("offers a closed mesh of the bodies in another format, or as a PLY where asked", async () => {
    const { space, offered } = workspaceOf(documentOf([square()]));
    await call(space, "place_in_crystal", { ids: ["Square"], form: "extrude" });
    const stl = await call(space, "export_crystal", { format: "stl" });
    assert.equal(stl.name, "Crystal.stl");
    assert.equal(stl.points, undefined);
    const bytes = offered[0]?.bytes as Uint8Array;
    // A binary STL: 84 bytes of its head and 50 of each triangle.
    const triangles = new DataView(bytes.buffer, bytes.byteOffset).getUint32(
      80,
      true,
    );
    assert.ok(triangles > 0);
    assert.equal(bytes.length, 84 + triangles * 50);
    // Larger cubes make fewer triangles.
    await call(space, "export_crystal", { format: "stl", cube: 2 });
    const coarse = offered[1]?.bytes as Uint8Array;
    assert.ok(coarse.length < bytes.length);
    const mesh = await call(space, "export_crystal", { mesh: true });
    assert.equal(mesh.name, "Crystal.ply");
    assert.equal(mesh.points, undefined);
    assert.match(
      new TextDecoder().decode(offered[2]?.bytes.subarray(0, 200)),
      /element face \d+/,
    );
  });

  it("refuses an artboard that is no crystal, a client that offers no files and a crystal without points", async () => {
    await assert.rejects(
      call(workspaceOf(createDocument()).space, "export_crystal"),
      /The artboard is no crystal yet/,
    );
    const bare = workspaceOf(documentOf([square()]), { offerFile: undefined });
    await assert.rejects(
      call(bare.space, "export_crystal"),
      /^DocumentError: This client offers no files: only the chat of Promptline does\.$/,
    );
    const { space, offered } = workspaceOf(documentOf());
    const nothing =
      /^DocumentError: Nothing in the crystal makes points yet: place something on the artboard first\.$/;
    await assert.rejects(call(space, "export_crystal"), nothing);
    await assert.rejects(
      call(space, "export_crystal", { format: "obj" }),
      nothing,
    );
    assert.equal(offered.length, 0);
  });
});

describe("the tool show_crystal", () => {
  it("opens the window's view of the crystal from the angle, or the view given", async () => {
    const { space, shown } = workspaceOf(documentOf());
    assert.deepEqual(await call(space, "show_crystal"), { shown: true });
    assert.deepEqual(await call(space, "show_crystal", { view: "top" }), {
      shown: true,
    });
    assert.deepEqual(shown, ["angle", "top"]);
  });

  it("refuses an artboard that is no crystal and a client without the window", async () => {
    await assert.rejects(
      call(workspaceOf(createDocument()).space, "show_crystal"),
      /The artboard is no crystal yet/,
    );
    const bare = workspaceOf(documentOf(), { showCrystal: undefined });
    await assert.rejects(
      call(bare.space, "show_crystal"),
      /^DocumentError: Only the window of Promptline shows the crystal in 3D: look at it with render_crystal\.$/,
    );
  });
});

/** A picture of the drawing, 10 × 8 mm with its corner at 4 and 6, at a depth of 9 mm in the crystal. */
const PHOTO: Picture = {
  id: "photo",
  kind: "image",
  name: "Photo",
  transform: [1, 0, 0, 1, 4, 6],
  style: { fill: null, stroke: null, strokeWidth: 0 },
  process: null,
  width: 10,
  height: 8,
  src: pngUrl(WHITE),
  crystal: { form: "flat", z: 9 },
};

/** A maker of models of pictures that gives the GLB of a cuboid, and keeps what it was asked. */
function maker(
  asked: [string, string][],
  glb = writeModel(cuboid(10, 2, 4), "glb"),
) {
  return async (src: string, method: string) => {
    asked.push([src, method]);
    return glb;
  };
}

describe("the tool add_3d_model of a picture", () => {
  it("makes a model of a picture of the drawing here, in its place and as large, and replaces it", async () => {
    const asked: [string, string][] = [];
    const { space } = workspaceOf(documentOf([PHOTO]), {
      image3d: maker(asked),
    });
    const answer = await call(space, "add_3d_model", { picture: "Photo" });
    assert.deepEqual(asked, [[PHOTO.src, "local"]]);
    assert.deepEqual(answer, {
      id: "image-1",
      name: "Photo",
      size: { width: 10, height: 2, depth: 4 },
      made: "here by TripoSR",
      replaced: "photo",
      triangles: 12,
      block: BLOCK_ENTRY,
    });
    const model = objectOf(space, "image-1") as Picture;
    // Its middle where the picture's was, at the picture's depth.
    assert.deepEqual(model.transform, [1, 0, 0, 1, 4, 9]);
    assert.deepEqual(model.crystal, { form: "solid", z: 9 });
    assert.equal(model.model?.file, "Photo.glb");
    assert.equal(space.history.document.objects.photo, undefined);
    assert.equal(space.history.steps.length, 1);
    assert.deepEqual(space.history.steps.at(-1)?.author, {
      kind: "agent",
      client: "Claude Code",
    });
  });

  it("keeps the picture where a call says, and makes the model online where the user agreed, sized and turned", async () => {
    const asked: [string, string][] = [];
    const { space } = workspaceOf(documentOf([PHOTO]), {
      image3d: maker(asked),
    });
    const answer = await call(space, "add_3d_model", {
      picture: "photo",
      method: "online",
      keep: true,
      name: "Bust",
      height: 6,
      x: 15,
      z: 20,
      side: "top",
    });
    assert.deepEqual(asked, [[PHOTO.src, "online"]]);
    assert.equal(answer.made, "online by fal.ai");
    assert.equal(answer.uploaded, "the picture went to fal.ai");
    assert.equal(answer.replaced, undefined);
    assert.equal(answer.name, "Bust");
    assert.ok(space.history.document.objects.photo);
    const model = objectOf(space, "image-1") as Picture;
    assert.equal(model.height, 6);
    assert.deepEqual(model.crystal, { form: "solid", z: 20 });
    assert.deepEqual(model.model?.turn, [90, 0, 0]);
    assert.equal(model.model?.file, "Bust.glb");
    // x as the call says, y the picture's middle.
    assert.equal(model.transform[4] + model.width / 2, 15);
    assert.equal(model.transform[5] + model.height / 2, 10);
  });

  it("makes a model of a picture that the user sent into the chat, in the middle of the room", async () => {
    const asked: [string, string][] = [];
    const { space, files } = workspaceOf(documentOf(), {
      image3d: maker(asked),
    });
    files.set("C:\\chat\\Owl.JPG", Uint8Array.of(0xff, 0xd8, 0xff));
    const answer = await call(space, "add_3d_model", {
      file: "C:\\chat\\Owl.JPG",
    });
    assert.deepEqual(asked, [["data:image/jpeg;base64,/9j/", "local"]]);
    assert.equal(answer.name, "Owl");
    assert.equal(answer.made, "here by TripoSR");
    assert.equal(answer.replaced, undefined);
    assert.deepEqual(answer.size, { width: 20.8, height: 4.16, depth: 8.32 });
    assert.equal(
      (objectOf(space, "image-1") as Picture).model?.file,
      "Owl.glb",
    );
  });

  it("leaves the model in the middle where the picture went while it was made", async () => {
    const history = new History(documentOf([PHOTO]));
    const { space } = workspaceOf(history.document, {
      history,
      image3d: async () => {
        history.commit({
          label: "Delete",
          author: { kind: "user" },
          operations: [{ type: "remove-object", id: "photo" }],
        });
        return writeModel(cuboid(10, 2, 4), "glb");
      },
    });
    const answer = await call(space, "add_3d_model", { picture: "photo" });
    assert.equal(answer.replaced, undefined);
    assert.deepEqual(answer.size, { width: 20.8, height: 4.16, depth: 8.32 });
    assert.equal((objectOf(space, "image-1") as Picture).crystal?.z, undefined);
  });

  it("is a step of the user where the button makes it, at the depth of the crystal's middle for a picture of no depth", async () => {
    const { crystal: _look, ...plain } = PHOTO;
    const { space } = workspaceOf(documentOf([plain]), {
      image3d: maker([]),
    });
    const answer = await putModel(
      space,
      { picture: "photo" },
      { kind: "user" },
    );
    assert.equal(answer.replaced, "photo");
    assert.deepEqual(space.history.steps.at(-1)?.author, { kind: "user" });
    assert.deepEqual((objectOf(space, "image-1") as Picture).crystal, {
      form: "solid",
    });
  });

  it("refuses what is no picture, a client that makes no models and a model that can't be read", async () => {
    const shape = rect("rect-1", "Box", 1, 1, 4, 4);
    const kept = modelPicture({ solid: BAR as never });
    const { space, files } = workspaceOf(documentOf([PHOTO, shape, kept]), {
      image3d: maker([], Uint8Array.of(1, 2, 3)),
    });
    await assert.rejects(
      call(space, "add_3d_model", { picture: "Box" }),
      /^DocumentError: Box is no picture: only a picture's subject becomes a model of 3D\.$/,
    );
    await assert.rejects(
      call(space, "add_3d_model", { picture: "image-9" }),
      /^DocumentError: Kept is no picture/,
    );
    await assert.rejects(
      call(space, "add_3d_model", { picture: "photo", solid: BAR }),
      /^DocumentError: Give one of/,
    );
    await assert.rejects(
      call(space, "add_3d_model", { picture: "photo" }),
      /^DocumentError: The model of Photo can't be read: /,
    );
    const { image3d: _none, ...bare } = space;
    await assert.rejects(
      call(bare, "add_3d_model", { picture: "photo" }),
      /^DocumentError: This client makes no models of pictures: only the chat of Promptline does\.$/,
    );
    files.set("/chat/a.webp", Uint8Array.of(1));
    await assert.rejects(
      call(bare, "add_3d_model", { file: "/chat/a.webp" }),
      /This client makes no models of pictures/,
    );
    // Without files of the chat, a picture's name is a file of a model like any other.
    await assert.rejects(
      call({ ...bare, attachment: undefined }, "add_3d_model", {
        file: "/chat/a.png",
      }),
      /This client can place no models/,
    );
    assert.equal(space.history.steps.length, 0);
  });

  it("takes a picture, a way to make it and whether to keep the picture in its input", () => {
    const found = CRYSTAL_TOOLS.find((each) => each.name === "add_3d_model");
    assert.ok(found);
    const input = z.object(found.input);
    assert.deepEqual(
      input.parse({ picture: "a", method: "online", keep: true }),
      {
        picture: "a",
        method: "online",
        keep: true,
      },
    );
    assert.equal(
      input.safeParse({ picture: "a", method: "cloud" }).success,
      false,
    );
    assert.match(found.description, /TripoSR/);
    assert.match(found.description, /fal\.ai/);
  });
});
