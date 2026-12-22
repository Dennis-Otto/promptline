/**
 * The tools of the chat for engraving inside a crystal, such as a block of K9 glass on
 * the X1 with its UV laser: the size of the user's crystal, which the artboard becomes
 * the front of; where each object lies in it, how deep and in which form; models of 3D,
 * from a file that the user sent or from a description; pictures of the crystal as it
 * will look, its export as a cloud of points or as a mesh in every format that xTool
 * Studio takes, and its view in the window, which the user turns.
 */
import { z } from "zod";
import type { Block } from "../../shared/crystal/columns.ts";
import { firstModelMiddle, joinModels } from "../../shared/crystal/join.ts";
import {
  MODEL_FORMATS,
  type ModelFormat,
  modelFormatOf,
} from "../../shared/crystal/mesh.ts";
import {
  model3dOf,
  modelDepth,
  modelSize,
} from "../../shared/crystal/model3d.ts";
import { MOST_POINTS } from "../../shared/crystal/points.ts";
import {
  CRYSTAL_VIEWS,
  type CrystalView,
  type CrystalViewName,
} from "../../shared/crystal/render.ts";
import {
  type Box3,
  MOST_MESHES,
  MOST_SHAPES,
  SOLID_SHAPES,
  type SolidNode,
  solidProblem,
} from "../../shared/crystal/solid.ts";
import {
  CRYSTAL_BLOCKS,
  CRYSTAL_DEFAULTS,
  CRYSTAL_FILLS,
  CRYSTAL_FORMS,
  CRYSTAL_RANGES,
  CRYSTAL_SHAPES,
  type CrystalBlock,
  crystalArtboard,
  crystalOf,
  FORM_DEPTH,
  isCrystal,
  LOOK_RANGES,
} from "../../shared/document/crystal.ts";
import type { Author } from "../../shared/document/history.ts";
import { boxOfIds } from "../../shared/document/measure.ts";
import {
  type CrystalLook,
  type Document,
  DocumentError,
  type DrawObject,
  type Id,
  type ModelOf,
  newId,
  type Picture,
  plateLeft,
  plateTop,
} from "../../shared/document/model.ts";
import { applyAll, type Operation } from "../../shared/document/operations.ts";
import { plateOf } from "../../shared/document/plate-objects.ts";
import { asItCame } from "../../shared/document/ppi.ts";
import { memberIds, objectRef } from "../../shared/document/refs.ts";
import { placeEdit, reshapeEdit } from "../../shared/document/scale.ts";
import { type CrystalWanted, crystalRun } from "../crystal-window.ts";
import { IMAGE3D_METHODS, type Image3dMethod } from "../image3d.ts";
import { type CrystalMade, inlineWork, type ModelMade } from "../work/jobs.ts";
import { stillAsked, stillAsRead } from "./asked.ts";
import type { Tool, ToolImage, Workspace } from "./tools.ts";

/** The pixels on the longer side of the picture of a model's front, as the canvas shows it. */
const MODEL_PIXELS = 900;

/** The most bytes of a model that the chat sends. */
const MOST_MODEL_BYTES = 60 * 1024 * 1024;

/** The pictures that the chat sends whose subject add_3d_model makes a model of, by their extension. */
const PICTURE_TYPES: Readonly<Record<string, string>> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
};

/** The share of the room inside the margin that a new model takes, so that it never touches the margin. */
const MODEL_SHARE = 0.8;

/** Commits a step of the agent, as the other tools do, or of the user where it says. */
function commit(
  workspace: Workspace,
  label: string,
  operations: Operation[],
  author: Author = { kind: "agent", client: workspace.client },
): Document {
  stillAsked(workspace);
  const document = workspace.history.commit({
    label,
    author,
    operations,
  });
  workspace.changed(document);
  return document;
}

const round = (value: number) => Math.round(value * 100) / 100;

/** The document of the workspace, whose artboard must be a crystal. */
function crystalDocument(workspace: Workspace): Document {
  const document = workspace.history.document;
  if (!isCrystal(document.artboard)) {
    throw new DocumentError(
      "The artboard is no crystal yet: make it the front of the user's crystal with set_crystal first, with its width, height and depth.",
    );
  }
  return document;
}

/** The block of a document's crystal, its front the artboard. */
function blockOf(document: Document): Block {
  return {
    width: document.artboard.width,
    height: document.artboard.height,
    ...crystalOf(document.artboard),
  };
}

/** The room inside the margin of the block, in mm from its left, top and front. */
function roomOf(block: Block) {
  return {
    x: [block.margin, round(block.width - block.margin)],
    y: [block.margin, round(block.height - block.margin)],
    z: [block.margin, round(block.depth - block.margin)],
  };
}

/** The block as the answers say it. */
function blockEntry(block: Block) {
  return {
    width: block.width,
    height: block.height,
    depth: block.depth,
    shape: block.shape ?? "block",
    margin: block.margin,
    pitch: block.pitch,
    layer: block.layer,
    room: roomOf(block),
  };
}

/** The crystal of a plate made in the thread of the work, as it is asked for. */
function crystalWork(
  workspace: Workspace,
  plate: number,
  wanted: CrystalWanted,
): Promise<CrystalMade> {
  return crystalRun(
    workspace.history.document,
    plate,
    workspace.work,
    workspace.decodePicture,
    wanted,
  );
}

/** What the answers say of the points of a crystal. */
function pointsEntry(made: CrystalMade) {
  return {
    points: made.count,
    ...(made.outside > 0
      ? {
          leftOut: made.outside,
          leftOutWhy: `Up to ${made.outside} points (a corner or an overlap counts more than once) lay closer than ${made.block.margin} mm to a face of the block, where the glass would crack, and were left out: make those objects smaller, or move them in`,
        }
      : {}),
    ...(made.full
      ? {
          tooMany: `More points came than ${MOST_POINTS.toLocaleString("en")}, too many for one PLY of xTool Studio: raise the pitch or the layer with set_crystal, or lower the density of the largest objects`,
        }
      : {}),
    box: made.box,
    objects: made.pieces.map((piece) => ({
      id: piece.id,
      name: piece.name,
      points: piece.count,
      ...(piece.outside > 0 ? { leftOut: piece.outside } : {}),
    })),
  };
}

/** The plate of objects: that of the first. */
function plateOfIds(document: Document, ids: readonly Id[]): number {
  return plateOf(document, ids[0] as Id);
}

/** The plate that a call names, counted from 1, or the one the window shows, counted from 0. */
function plateOfCall(workspace: Workspace, plate: number | undefined): number {
  return plate === undefined ? (workspace.shownPlate?.() ?? 0) : plate - 1;
}

/** The look of an object in the crystal as the answers say it, with what it takes where it says nothing. */
function lookEntry(object: DrawObject, block: Block) {
  const look: CrystalLook = object.crystal ?? { form: "flat" };
  const model = object.kind === "image" && object.model;
  const depth = model
    ? round(look.depth ?? modelDepth(model3dOf(model), object as Picture))
    : look.form === "flat"
      ? 0
      : (look.depth ?? FORM_DEPTH[look.form]);
  const z = look.z ?? block.depth / 2;
  return {
    id: object.id,
    name: object.name,
    ...(model
      ? { model: model.solid ? "solid" : (model.file ?? "mesh") }
      : { form: look.form }),
    middle: round(z),
    depth,
    reaches: [round(z - depth / 2), round(z + depth / 2)],
    ...(z - depth / 2 < block.margin ||
    z + depth / 2 > block.depth - block.margin
      ? {
          warning: `It reaches closer than ${block.margin} mm to the front or the back of the block, where its points are left out`,
        }
      : {}),
    ...Object.fromEntries(
      (["fill", "invert", "even", "density", "layers", "gap", "cut"] as const)
        .filter((key) => look[key] !== undefined)
        .map((key) => [key, look[key]]),
    ),
  };
}

const xyz = z.tuple([z.number(), z.number(), z.number()]);

/** A shape of a solid, as the chat describes it, checked as a whole by solidProblem. */
const solidInput: z.ZodType<SolidNode> = z.lazy(() =>
  z
    .object({
      shape: z.enum(SOLID_SHAPES),
      r: z.number().optional(),
      r2: z.number().optional(),
      h: z.number().optional(),
      size: z.union([z.number(), xyz]).optional(),
      tube: z.number().optional(),
      depth: z.number().optional(),
      round: z.number().optional(),
      from: xyz.optional(),
      to: xyz.optional(),
      points: z.array(z.tuple([z.number(), z.number()])).optional(),
      of: z.array(solidInput).optional(),
      smooth: z.number().optional(),
      model: z.string().optional(),
      mesh: z.number().int().optional(),
      at: xyz.optional(),
      turn: xyz.optional(),
      mirror: z.enum(["x", "y", "z"]).optional(),
      hollow: z.number().optional(),
    })
    .passthrough(),
) as unknown as z.ZodType<SolidNode>;

const SOLID_WORDS = `A solid is a tree of shapes in mm, x to the right, y up and z towards the eye, each centred on its own middle: sphere {r}; ellipsoid {size:[x,y,z]}; box {size:[x,y,z], round}; cylinder {r, h, round} standing along y; cone {r at the bottom, r2 at the top (0 for a point), h} along y; torus {r of the ring, tube} facing the eye; capsule {from:[x,y,z], to:[x,y,z], r}; heart {size across, depth, round, as soft as half the depth unless given}; extrude {points:[[x,y],…] of an outline, depth, round}; revolve {points:[[radius,y],…] of a profile turned round y, such as a vase, a cup or a chess piece}; model {model: the id or name of a model of 3D of the drawing, such as one that a picture became, one of a file or a solid of before; size: [x,y,z] or its largest side in mm, as large as it lies in the drawing unless given; mesh: the number, from 0, of one mesh alone of a solid that joins models}, which joins that model with the shapes into one body, without the surfaces where they overlap; and groups union, subtract (the first less the others) and intersect {of:[…], smooth: mm of a soft join}. Each takes at:[x,y,z], turn:[degrees round x, y, z], mirror: "x" (a mirrored copy, for both ears or arms), hollow: wall thickness. At most ${MOST_SHAPES} shapes and ${MOST_MESHES} meshes of models. Every solid is closed on all sides.`;

/** The views that a call names, by name or by degrees. */
const viewInput = z.union([
  z.enum(Object.keys(CRYSTAL_VIEWS) as [CrystalViewName, ...CrystalViewName[]]),
  z.object({
    yaw: z
      .number()
      .min(-360)
      .max(360)
      .describe("Degrees round the block from the front, to the right"),
    pitch: z.number().min(-89).max(89).describe("Degrees from above"),
  }),
]);

/** The view of a name or degrees. */
function viewOf(view: z.infer<typeof viewInput>): CrystalView {
  return typeof view === "string" ? CRYSTAL_VIEWS[view] : view;
}

/** The turns of a model by the side that it shows to the front. */
const SIDES = {
  front: [0, 0, 0],
  back: [0, 180, 0],
  left: [0, 90, 0],
  right: [0, -90, 0],
  top: [90, 0, 0],
  bottom: [-90, 0, 0],
} as const;

type Side = keyof typeof SIDES;

/**
 * The layer that a new model goes onto, and the place of the model on it, on top: the
 * first layer that engraves, as the laser only engraves inside a crystal and never
 * cuts, else a new one.
 */
function modelLayer(document: Document): {
  id: Id;
  index: number;
  operations: Operation[];
} {
  const made = document.layers.find(
    (layer) =>
      !layer.locked &&
      (layer.process === "engrave-raster" ||
        layer.process === "engrave-vector"),
  );
  if (made) {
    return { id: made.id, index: made.objects.length, operations: [] };
  }
  const id = newId(document, "layer");
  return {
    id,
    index: 0,
    operations: [
      {
        type: "add-layer",
        layer: {
          id,
          name: "Crystal",
          visible: true,
          locked: false,
          process: "engrave-raster",
          objects: [],
        },
        index: document.layers.length,
      },
    ],
  };
}

/** The data URL of a PNG. */
const pngUrl = (png: Uint8Array) =>
  `data:image/png;base64,${Buffer.from(png).toString("base64")}`;

/**
 * The operations that put a model onto the plate: as large as given, or as large as
 * MODEL_SHARE of the room inside the margin allows, in all three sides, its middle where
 * given or in the middle of the block.
 */
function modelOperations(
  document: Document,
  plate: number,
  model: ModelOf,
  made: ModelMade,
  place: {
    readonly name: string;
    readonly width?: number | undefined;
    readonly height?: number | undefined;
    readonly depth?: number | undefined;
    readonly x?: number | undefined;
    readonly y?: number | undefined;
    readonly z?: number | undefined;
    readonly fill?: "shell" | "volume" | undefined;
    readonly density?: number | undefined;
  },
): { id: Id; operations: Operation[]; size: [number, number, number] } {
  const block = blockOf(document);
  const [w, h, d] = made.size as [number, number, number];
  const room = [
    block.width - 2 * block.margin,
    block.height - 2 * block.margin,
    block.depth - 2 * block.margin,
  ];
  const scale =
    place.width !== undefined
      ? place.width / w
      : place.height !== undefined
        ? place.height / h
        : place.depth !== undefined
          ? place.depth / d
          : MODEL_SHARE *
            Math.min(
              (room[0] as number) / w,
              (room[1] as number) / h,
              (room[2] as number) / d,
            );
  const size: [number, number, number] = [
    round(w * scale),
    round(h * scale),
    round(d * scale),
  ];
  const left = plateLeft(document, plate);
  const top = plateTop(document, plate);
  const x = (place.x ?? block.width / 2) - size[0] / 2 + left;
  const y = (place.y ?? block.height / 2) - size[1] / 2 + top;
  const layer = modelLayer(document);
  const id = newId(document, "image");
  const look: CrystalLook = {
    form: "solid",
    ...(place.z !== undefined ? { z: place.z } : {}),
    ...(place.fill ? { fill: place.fill } : {}),
    ...(place.density !== undefined ? { density: place.density } : {}),
  };
  const object: Picture = {
    id,
    kind: "image",
    name: place.name,
    transform: [1, 0, 0, 1, round(x), round(y)],
    style: { fill: null, stroke: null, strokeWidth: 0 },
    process: null,
    width: size[0],
    height: size[1],
    src: pngUrl(made.png),
    model,
    crystal: look,
  };
  return {
    id,
    size,
    operations: [
      ...layer.operations,
      {
        type: "add-object",
        layer: layer.id,
        index: layer.index,
        object,
      },
    ],
  };
}

/**
 * Where the model of a picture of the drawing lies, unless the call says: its middle
 * that of the picture, as large as fits in the picture's box, as deep as its look
 * says.
 */
function pictureLay(
  document: Document,
  id: Id,
  made: ModelMade,
  plate: number,
  args: {
    readonly width?: number | undefined;
    readonly height?: number | undefined;
    readonly depth?: number | undefined;
    readonly x?: number | undefined;
    readonly y?: number | undefined;
    readonly z?: number | undefined;
  },
): { width?: number; x: number; y: number; z?: number } {
  const picture = document.objects[id] as Picture;
  const box = boxOfIds(document, [id]) as {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  const [w, h] = made.size as [number, number, number];
  const sized =
    args.width !== undefined ||
    args.height !== undefined ||
    args.depth !== undefined;
  const z = args.z ?? picture.crystal?.z;
  return {
    ...(sized
      ? {}
      : { width: round(w * Math.min(box.width / w, box.height / h)) }),
    x: args.x ?? round(box.x + box.width / 2 - plateLeft(document, plate)),
    y: args.y ?? round(box.y + box.height / 2 - plateTop(document, plate)),
    ...(z !== undefined ? { z } : {}),
  };
}

/**
 * Where a solid that joins models lies, unless the call says: in mm of the drawing,
 * the first model that it takes where that model lay, as deep, and with its fill and
 * density.
 */
function joinedLay(
  document: Document,
  id: Id,
  model: ModelOf,
  made: ModelMade,
  plate: number,
  args: {
    readonly width?: number | undefined;
    readonly height?: number | undefined;
    readonly depth?: number | undefined;
    readonly x?: number | undefined;
    readonly y?: number | undefined;
    readonly z?: number | undefined;
    readonly fill?: "shell" | "volume" | undefined;
    readonly density?: number | undefined;
  },
): {
  width?: number;
  x: number;
  y: number;
  z: number;
  fill?: "shell" | "volume";
  density?: number;
} {
  const first = document.objects[id] as Picture;
  const box = boxOfIds(document, [id]) as {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  const solid = model.solid as SolidNode;
  const root: SolidNode = model.turn
    ? { shape: "union", of: [solid], turn: model.turn }
    : solid;
  const middle = firstModelMiddle(root) as readonly [number, number, number];
  // By the middle of what its frame shows.
  const { min, max } = model.box as Box3;
  const offset = [0, 1, 2].map(
    (axis) =>
      (middle[axis] as number) -
      ((min[axis] as number) + (max[axis] as number)) / 2,
  ) as [number, number, number];
  const [w, h, d] = made.size as [number, number, number];
  const k =
    args.width !== undefined
      ? args.width / w
      : args.height !== undefined
        ? args.height / h
        : args.depth !== undefined
          ? args.depth / d
          : 1;
  const look = first.crystal;
  const fill = args.fill ?? look?.fill;
  const density = args.density ?? look?.density;
  const sized =
    args.width !== undefined ||
    args.height !== undefined ||
    args.depth !== undefined;
  return {
    ...(sized ? {} : { width: round(w) }),
    x:
      args.x ??
      round(box.x + box.width / 2 - plateLeft(document, plate) - offset[0] * k),
    y:
      args.y ??
      round(box.y + box.height / 2 - plateTop(document, plate) + offset[1] * k),
    z:
      args.z ?? round((look?.z ?? blockOf(document).depth / 2) + offset[2] * k),
    ...(fill ? { fill } : {}),
    ...(density !== undefined ? { density } : {}),
  };
}

/** The model of a picture that a call names: a DocumentError where it is none. */
function modelPicture(
  document: Document,
  ref: string,
): Picture & { model: ModelOf } {
  const object = document.objects[objectRef(document, ref)] as DrawObject;
  if (object.kind !== "image" || !object.model) {
    throw new DocumentError(
      `${object.name} is no model of 3D: only one that add_3d_model placed turns.`,
    );
  }
  return object as Picture & { model: ModelOf };
}

/** What add_3d_model takes. */
export interface ModelArgs {
  readonly file?: string | undefined;
  readonly solid?: SolidNode | undefined;
  readonly name?: string | undefined;
  readonly side?: Side | undefined;
  readonly turn?: [number, number, number] | undefined;
  readonly width?: number | undefined;
  readonly height?: number | undefined;
  readonly depth?: number | undefined;
  readonly x?: number | undefined;
  readonly y?: number | undefined;
  readonly z?: number | undefined;
  readonly fill?: "shell" | "volume" | undefined;
  readonly density?: number | undefined;
  readonly picture?: string | undefined;
  readonly method?: Image3dMethod | undefined;
  readonly keep?: boolean | undefined;
}

/** From which share of its front on a model without a back is said to be open: a hole of a scan is no more. */
const OPEN_SHARE = 0.05;

/**
 * Puts a model into the crystal, as add_3d_model does, and as the button of the
 * inspector does with a picture, a step of the user then: its entry for the agent.
 */
export async function putModel(
  workspace: Workspace,
  args: ModelArgs,
  author: Author = { kind: "agent", client: workspace.client },
) {
  const before = crystalDocument(workspace);
  if (
    [args.file, args.solid, args.picture].filter((given) => given !== undefined)
      .length !== 1
  ) {
    throw new DocumentError(
      "Give one of the file of a model or a picture that the user sent, a picture of the drawing, or a solid.",
    );
  }
  const turn =
    args.turn ??
    ((args.side ? [...SIDES[args.side]] : undefined) as
      | [number, number, number]
      | undefined);
  const work = workspace.work ?? inlineWork;
  let model: ModelOf;
  let made: ModelMade;
  let name: string;
  // A picture of the drawing or of the chat, which becomes the model, and where it lay.
  let from: { id?: Id; src: string; name: string } | null = null;
  // The models of the drawing that a solid joins, which it takes the place of.
  let used: readonly Id[] = [];
  if (args.picture !== undefined) {
    const object = before.objects[
      objectRef(before, args.picture)
    ] as DrawObject;
    if (object.kind !== "image" || object.model) {
      throw new DocumentError(
        `${object.name} is no picture: only a picture's subject becomes a model of 3D.`,
      );
    }
    from = { id: object.id, src: asItCame(object), name: object.name };
  } else if (args.file !== undefined) {
    const own = args.file.split(/[\\/]/).pop() as string;
    const type = PICTURE_TYPES[own.split(".").pop()?.toLowerCase() as string];
    if (type && workspace.attachment) {
      from = {
        src: `data:${type};base64,${Buffer.from(workspace.attachment(args.file)).toString("base64")}`,
        name: own.replace(/\.[^.]+$/, ""),
      };
    }
  }
  const method = args.method ?? "local";
  if (from) {
    if (!workspace.image3d) {
      throw new DocumentError(
        "This client makes no models of pictures: only the chat of Promptline does.",
      );
    }
    const glb = await workspace.image3d(from.src, method);
    try {
      made = await work.run("readModel", {
        bytes: glb,
        format: "glb",
        ...(turn ? { turn } : {}),
        longest: MODEL_PIXELS,
      });
    } catch (error) {
      throw new DocumentError(
        `The model of ${from.name} can't be read: ${(error as Error).message}`,
      );
    }
    name = args.name ?? from.name;
    model = {
      src: made.src as string,
      file: `${name}.glb`,
      ...(turn ? { turn } : {}),
    };
  } else if (args.file !== undefined) {
    if (!workspace.attachment) {
      throw new DocumentError(
        "This client can place no models: only the chat of Promptline sends them.",
      );
    }
    const own = args.file.split(/[\\/]/).pop() as string;
    const format = modelFormatOf(own);
    if (!format) {
      throw new DocumentError(
        `${own} is no model that xTool Studio takes and no picture: send an ${MODEL_FORMATS.join(", ").toUpperCase()}, or a ${Object.keys(PICTURE_TYPES).join(", ").toUpperCase()} of one subject.`,
      );
    }
    const bytes = workspace.attachment(args.file);
    if (bytes.length > MOST_MODEL_BYTES) {
      throw new DocumentError(
        `${own} has ${Math.round(bytes.length / 1024 / 1024)} MB, more than ${MOST_MODEL_BYTES / 1024 / 1024} MB.`,
      );
    }
    try {
      made = await work.run("readModel", {
        bytes,
        format,
        ...(turn ? { turn } : {}),
        longest: MODEL_PIXELS,
      });
    } catch (error) {
      throw new DocumentError(
        `${own} can't be read: ${(error as Error).message}`,
      );
    }
    model = {
      src: made.src as string,
      file: own,
      ...(turn ? { turn } : {}),
    };
    name = args.name ?? own.replace(/\.[^.]+$/, "");
  } else {
    const joined = joinModels(before, args.solid as SolidNode);
    const problem = solidProblem(joined.solid, joined.meshes.length);
    if (problem) {
      throw new DocumentError(`The solid is wrong: ${problem}.`);
    }
    model = {
      solid: joined.solid,
      ...(joined.meshes.length > 0 ? { meshes: joined.meshes } : {}),
      ...(turn ? { turn } : {}),
    };
    made = await work.run("modelPicture", { model, longest: MODEL_PIXELS });
    model = { ...model, box: made.box as Box3 };
    used = joined.used;
    name =
      args.name ??
      (used[0] === undefined
        ? "Model"
        : (before.objects[used[0]] as DrawObject).name);
  }
  const document = workspace.history.document;
  const plate = workspace.shownPlate?.() ?? 0;
  // A picture that went while its model was made leaves the model in the middle.
  const there =
    from?.id !== undefined && document.objects[from.id] !== undefined;
  // Models that went while the solid was made leave it where the first still there lay.
  const left = used.filter((each) => document.objects[each] !== undefined);
  const lay = there
    ? pictureLay(document, from?.id as Id, made, plate, args)
    : left[0] !== undefined
      ? joinedLay(document, left[0], model, made, plate, args)
      : {};
  const { id, operations, size } = modelOperations(
    document,
    plate,
    model,
    made,
    { ...args, ...lay, name },
  );
  const replaced = there && args.keep !== true;
  if (replaced) {
    operations.push({ type: "remove-object", id: from?.id as Id });
  }
  const removed = args.keep === true ? [] : left;
  for (const each of removed) {
    operations.push({ type: "remove-object", id: each });
  }
  commit(workspace, `Put ${name} into the crystal`, operations, author);
  return {
    id,
    name,
    size: { width: size[0], height: size[1], depth: size[2] },
    ...(from
      ? {
          made: method === "local" ? "here by TripoSR" : "online by fal.ai",
          ...(method === "online"
            ? { uploaded: "the picture went to fal.ai" }
            : {}),
          ...(replaced ? { replaced: from.id } : {}),
        }
      : {}),
    ...(used.length > 0
      ? {
          joined: used.map((each) => (before.objects[each] as DrawObject).name),
          ...(removed.length > 0 ? { removed } : {}),
        }
      : {}),
    ...(made.triangles !== undefined
      ? made.triangles > 0
        ? { triangles: made.triangles }
        : { points: made.vertices }
      : {}),
    ...((made.open ?? 0) > OPEN_SHARE
      ? {
          open: `The model has no back in ${Math.round((made.open as number) * 100)} % of its front, as a relief or a scan: the crystal shows its surface there as one layer of points, not a body. Tell the user.`,
        }
      : {}),
    block: blockEntry(blockOf(document)),
  };
}

/** The tools of the crystal. */
export const CRYSTAL_TOOLS: readonly Tool[] = [
  {
    name: "set_crystal",
    title: "Make the artboard the front of a crystal",
    description: `Makes the artboard the front face of the user's block of crystal, such as K9 glass, which the X1 engraves inside with its UV laser of 5 W in xTool Studio's mode Inner engraving: give the size that the user tells (width and height of the front, depth from front to back, in mm), or a block that is sold: ${Object.entries(
      CRYSTAL_BLOCKS,
    )
      .map(
        ([name, [w, h, d, shape]]) =>
          `${name} (${w} × ${h} × ${d} mm${shape === "heart" ? ", a heart" : ""})`,
      )
      .join(
        ", ",
      )}. Then every object on it becomes points inside the glass, each a tiny white crack: pictures, texts, SVGs, shapes and models of 3D alike, as place_in_crystal sets their depth and form. The points keep margin from every face (${CRYSTAL_DEFAULTS.margin} mm unless given; xTool keeps 1 to 2 mm) and lie pitch apart side by side and layer apart in depth (${CRYSTAL_DEFAULTS.pitch} mm unless given; xTool advises at most 0.1 mm against cracks, larger is quicker and fainter). Everything sized for the crystal goes by it: new pictures and models fit the room inside the margin, render_crystal and the window's view show it to measure. A picture in a crystal shows its light as points: give a photo a clear or black background (sticker_from_picture), invert a drawing of black on white. The X1 engraves glass up to 50 mm thick on all its bed, thicker only within 60 mm of its right edge: a block deeper than 50 mm lies on its side there. Change only what is given of a crystal already set. One step. Returns the block and the room inside its margin, in mm from its left, top and front.`,
    input: {
      block: z
        .enum(Object.keys(CRYSTAL_BLOCKS) as [CrystalBlock, ...CrystalBlock[]])
        .optional()
        .describe("A block that is sold, in place of the sizes"),
      width: z
        .number()
        .min(CRYSTAL_RANGES.side[0])
        .max(CRYSTAL_RANGES.side[1])
        .optional()
        .describe("The width of the front, in mm"),
      height: z
        .number()
        .min(CRYSTAL_RANGES.side[0])
        .max(CRYSTAL_RANGES.side[1])
        .optional()
        .describe("The height of the front, in mm"),
      depth: z
        .number()
        .min(CRYSTAL_RANGES.side[0])
        .max(CRYSTAL_RANGES.side[1])
        .optional()
        .describe("How deep the block is from its front to its back, in mm"),
      shape: z
        .enum(CRYSTAL_SHAPES)
        .optional()
        .describe("block (a cuboid) or heart (a heart seen from the front)"),
      margin: z
        .number()
        .min(CRYSTAL_RANGES.margin[0])
        .max(CRYSTAL_RANGES.margin[1])
        .optional()
        .describe("How far the points keep from every face, in mm"),
      pitch: z
        .number()
        .min(CRYSTAL_RANGES.pitch[0])
        .max(CRYSTAL_RANGES.pitch[1])
        .optional()
        .describe("How far apart the points lie side by side, in mm"),
      layer: z
        .number()
        .min(CRYSTAL_RANGES.layer[0])
        .max(CRYSTAL_RANGES.layer[1])
        .optional()
        .describe("How far apart the layers of points lie in depth, in mm"),
    },
    readOnly: false,
    run: (
      workspace: Workspace,
      args: {
        block?: CrystalBlock;
        width?: number;
        height?: number;
        depth?: number;
        shape?: "block" | "heart";
        margin?: number;
        pitch?: number;
        layer?: number;
      },
    ) => {
      const document = workspace.history.document;
      const was = isCrystal(document.artboard) ? blockOf(document) : null;
      const sold = args.block ? CRYSTAL_BLOCKS[args.block] : null;
      const width = args.width ?? sold?.[0] ?? was?.width;
      const height = args.height ?? sold?.[1] ?? was?.height;
      if (width === undefined || height === undefined) {
        throw new DocumentError(
          "Give the size of the user's crystal, width, height and depth in mm, or a block that is sold; ask the user where they didn't say it.",
        );
      }
      const depth =
        args.depth ?? sold?.[2] ?? was?.depth ?? Math.min(width, height);
      const shape = args.shape ?? sold?.[3] ?? was?.shape ?? "block";
      const margin = args.margin ?? was?.margin ?? CRYSTAL_DEFAULTS.margin;
      if (2 * margin >= Math.min(width, height, depth)) {
        throw new DocumentError(
          `A margin of ${margin} mm on each side leaves no room in a block of ${width} × ${height} × ${depth} mm.`,
        );
      }
      const artboard = crystalArtboard(width, height, {
        shape,
        depth,
        margin,
        pitch: args.pitch ?? was?.pitch ?? CRYSTAL_DEFAULTS.pitch,
        layer: args.layer ?? was?.layer ?? CRYSTAL_DEFAULTS.layer,
      });
      const after = commit(
        workspace,
        `Make the artboard a crystal of ${round(width)} × ${round(height)} × ${round(depth)} mm`,
        [{ type: "set-artboard", artboard }],
      );
      return { block: blockEntry(blockOf(after)) };
    },
  },
  {
    name: "place_in_crystal",
    title: "Set where objects lie in the crystal",
    description: `Sets how objects become points inside the crystal, and where: their form (flat: one plane of points, for a photo, a text or a logo; extrude: a solid as deep as depth with straight sides, for letters and shapes of 3D; relief: a surface whose depth follows the picture, its depth map where it is one (make_depth_map), else its brightness, near and light at the front, for a 2.5D photo, whose background remove_background takes away first, here on the computer, so that its subject alone floats in the glass; solid: a closed body round its middle, as thick as depth, a picture by its depth map, rounded at its rim, a shape swollen as a cushion), the depth of its middle behind the front (middle of the block unless given) and how deep it reaches (${Object.entries(
      FORM_DEPTH,
    )
      .filter(([, mm]) => mm > 0)
      .map(([form, mm]) => `${form} ${mm} mm`)
      .join(
        ", ",
      )} unless given; a model of 3D as deep as it is for its width). fill shell shows only the surface of a solid, volume fills it, fainter but cloudy. A picture shows its light as points, or its dark with invert; even gives each of its points alike. density thins the points, 0.05 to 1. A flat picture takes layers 1 to 5, gap mm apart, for more brightness. cut leaves out the far background of a depth map, 0 to 0.9. Size and place are here too, for objects as one: width or height alone, or scale, keep the proportions, width and height together stretch them to both, x and y set the middle on the front in mm from the left and top of the block, fit makes them as large as the room inside the margin allows, centred. Objects that lie in front of each other share no points: the one above keeps them. Several objects may lie at different depths, such as a text in front of a photo. One step. Returns each object's middle, depth and what it reaches, in mm behind the front.`,
    input: {
      ids: z
        .array(z.string().min(1))
        .min(1)
        .max(500)
        .describe(
          "Ids or names of objects, or of groups or layers, which stand for all their objects",
        ),
      form: z.enum(CRYSTAL_FORMS).optional(),
      z: z
        .number()
        .min(0)
        .max(CRYSTAL_RANGES.side[1])
        .optional()
        .describe("The depth of their middle behind the front face, in mm"),
      depth: z
        .number()
        .min(LOOK_RANGES.depth[0])
        .max(LOOK_RANGES.depth[1])
        .optional()
        .describe("How deep they reach, in mm"),
      fill: z.enum(CRYSTAL_FILLS).optional(),
      invert: z.boolean().optional(),
      even: z.boolean().optional(),
      density: z
        .number()
        .min(LOOK_RANGES.density[0])
        .max(LOOK_RANGES.density[1])
        .optional(),
      layers: z
        .number()
        .int()
        .min(LOOK_RANGES.layers[0])
        .max(LOOK_RANGES.layers[1])
        .optional(),
      gap: z
        .number()
        .min(LOOK_RANGES.gap[0])
        .max(LOOK_RANGES.gap[1])
        .optional()
        .describe("How far apart the layers of a flat object lie, in mm"),
      cut: z
        .number()
        .min(LOOK_RANGES.cut[0])
        .max(LOOK_RANGES.cut[1])
        .optional(),
      width: z
        .number()
        .positive()
        .optional()
        .describe("The width of their box, in mm"),
      height: z
        .number()
        .positive()
        .optional()
        .describe("The height of their box, in mm"),
      scale: z
        .number()
        .positive()
        .optional()
        .describe("The factor of their size"),
      x: z
        .number()
        .optional()
        .describe("The middle of their box from the left of the block, in mm"),
      y: z
        .number()
        .optional()
        .describe("The middle of their box from the top of the block, in mm"),
      fit: z.boolean().optional(),
      reset: z
        .boolean()
        .optional()
        .describe(
          "Take their looks away first, so that they lie flat in the middle",
        ),
    },
    readOnly: false,
    run: (
      workspace: Workspace,
      args: {
        ids: string[];
        form?: CrystalLook["form"];
        z?: number;
        depth?: number;
        fill?: "shell" | "volume";
        invert?: boolean;
        even?: boolean;
        density?: number;
        layers?: number;
        gap?: number;
        cut?: number;
        width?: number;
        height?: number;
        scale?: number;
        x?: number;
        y?: number;
        fit?: boolean;
        reset?: boolean;
      },
    ) => {
      const document = crystalDocument(workspace);
      const ids = memberIds(document, args.ids, { layers: true });
      if (ids.length === 0) {
        throw new DocumentError("Those name no objects.");
      }
      const block = blockOf(document);
      if (args.z !== undefined && args.z > block.depth) {
        throw new DocumentError(
          `The block is ${block.depth} mm deep, so nothing lies ${args.z} mm behind its front.`,
        );
      }
      const plate = plateOfIds(document, ids);
      const left = plateLeft(document, plate);
      const top = plateTop(document, plate);
      const operations: Operation[] = [];
      let now = document;
      const run = (more: readonly Operation[]) => {
        operations.push(...more);
        now = applyAll(now, more).document;
      };
      const box = () => boxOfIds(now, ids);
      if (args.fit) {
        const room = roomOf(block);
        const was = box();
        if (was) {
          const scale = Math.min(
            ((room.x[1] as number) - (room.x[0] as number)) / was.width,
            ((room.y[1] as number) - (room.y[0] as number)) / was.height,
          );
          run(reshapeEdit(now, ids, { scale }).operations);
        }
      } else if (
        args.width !== undefined ||
        args.height !== undefined ||
        args.scale !== undefined
      ) {
        run(
          reshapeEdit(now, ids, {
            ...(args.scale !== undefined ? { scale: args.scale } : {}),
            ...(args.width !== undefined ? { width: args.width } : {}),
            ...(args.height !== undefined ? { height: args.height } : {}),
          }).operations,
        );
      }
      const placed = box();
      if (
        placed &&
        (args.fit || args.x !== undefined || args.y !== undefined)
      ) {
        const middleX = args.x ?? (args.fit ? block.width / 2 : undefined);
        const middleY = args.y ?? (args.fit ? block.height / 2 : undefined);
        run(
          placeEdit(
            now,
            ids,
            middleX === undefined
              ? undefined
              : middleX + left - placed.width / 2,
            middleY === undefined
              ? undefined
              : middleY + top - placed.height / 2,
          ),
        );
      }
      const keys = [
        "form",
        "z",
        "depth",
        "fill",
        "invert",
        "even",
        "density",
        "layers",
        "gap",
        "cut",
      ] as const;
      const changes = Object.fromEntries(
        keys
          .filter((key) => args[key] !== undefined)
          .map((key) => [key, args[key]]),
      );
      if (Object.keys(changes).length > 0 || args.reset) {
        run(
          ids.map((id): Operation => {
            const object = now.objects[id] as DrawObject;
            const model = object.kind === "image" && object.model !== undefined;
            const base: CrystalLook = args.reset
              ? { form: model ? "solid" : "flat" }
              : (object.crystal ?? { form: model ? "solid" : "flat" });
            return {
              type: "update-object",
              id,
              patch: { crystal: { ...base, ...changes } as CrystalLook },
            };
          }),
        );
      }
      if (operations.length === 0) {
        throw new DocumentError(
          "Give what changes: a form, a depth, a size, a place or another of the look.",
        );
      }
      const after = commit(
        workspace,
        `Place ${ids.length === 1 ? (document.objects[ids[0] as Id] as DrawObject).name : `${ids.length} objects`} in the crystal`,
        operations,
      );
      const after3 = box();
      return {
        objects: ids.map((id) =>
          lookEntry(after.objects[id] as DrawObject, block),
        ),
        ...(after3
          ? {
              box: {
                x: round(after3.x - left),
                y: round(after3.y - top),
                width: round(after3.width),
                height: round(after3.height),
              },
            }
          : {}),
        block: blockEntry(block),
      };
    },
  },
  {
    name: "add_3d_model",
    title: "Put a model of 3D into the crystal",
    description: `Puts a real model of 3D into the crystal, closed on every side, so that its points show it from all sides: a file that the user sent with the chat, in any format that xTool Studio takes for a crystal (${MODEL_FORMATS.join(", ")}; a PLY without faces is a cloud of points, which comes as it is), or a solid that you build from the user's description, or a picture whose subject becomes a model closed on every side: one of the drawing (picture) or one that the user sent (file, a PNG, a JPEG or a WebP). ${SOLID_WORDS} For a subject that shapes can't build, such as an animal, a figure or a thing, make a picture of it whole, seen from a little above (generate_pictures), or take the user's photo of it, and make that picture a model; a depth map (make_depth_map) in the form solid suits a face or a relief seen from the front better. A picture becomes a model here on the computer by TripoSR with method local, the default: free and private, seconds on the graphics card, minutes on the processor, its 485 MB downloaded once. Where the background of the picture isn't clear, as in a photo, ISNet cuts its subject out first, here on the computer too, its 179 MB downloaded once: so a photo of one object, whole, needs no picture of it alone first. Method online makes it by TRELLIS on fal.ai with the user's own key of fal.ai: finer in detail, about 2 cents a model, which fal.ai bills to the user, and the picture is uploaded to fal.ai, so choose it only where the user asked for it or agreed. The model of a picture of the drawing takes its place and its size unless keep, and the picture goes; undo brings it back. A solid that joins models with shape model, such as a figure that TripoSR made on a base, around a heart or with a name cut out of it, is one closed body, without the surfaces inside where its parts overlap, which two models side by side would show as points: it lies where the first model that it takes lay, as large as in the drawing unless width, height or depth say, and takes the models' place unless keep. To change one later, send the solid again with model naming the joined solid and mesh the number of the model in it. The model shows its front, as turn or side give it; it is as large as width, height or depth says, keeping its proportions, else as large as ${Math.round(MODEL_SHARE * 100)} % of the room inside the margin allows; its middle at x, y and z in mm from the left, the top and the front of the block, else in the middle. On the canvas it is a picture of its front, which moves and scales as any other; place_in_crystal sets its depth, fill and density, turn_3d_model turns it. One step. Returns its id, its size in mm, how many triangles or points it has, and how a picture became the model.`,
    input: {
      file: z
        .string()
        .min(1)
        .optional()
        .describe(
          "The path of a model or of a picture that the user sent, as the message of the chat names it",
        ),
      solid: solidInput
        .optional()
        .describe("A solid of shapes, in place of a file"),
      picture: z
        .string()
        .min(1)
        .optional()
        .describe(
          "A picture of the drawing, by its id or name, whose subject becomes the model",
        ),
      method: z
        .enum(IMAGE3D_METHODS)
        .optional()
        .describe(
          "How a picture becomes the model: local, here on the computer, unless given; online, by fal.ai with the user's key, only where the user agreed",
        ),
      keep: z
        .boolean()
        .optional()
        .describe(
          "Whether a picture of the drawing stays beside its model, or the models that a solid joins beside it",
        ),
      name: z.string().trim().min(1).max(120).optional(),
      side: z
        .enum(Object.keys(SIDES) as [Side, ...Side[]])
        .optional()
        .describe("The side of the model that faces the front of the crystal"),
      turn: xyz
        .optional()
        .describe("Degrees round x, then y, then z, in place of side"),
      width: z.number().positive().optional().describe("Its width in mm"),
      height: z.number().positive().optional().describe("Its height in mm"),
      depth: z
        .number()
        .positive()
        .optional()
        .describe("Its depth in mm, front to back"),
      x: z.number().optional(),
      y: z.number().optional(),
      z: z.number().min(0).optional(),
      fill: z.enum(CRYSTAL_FILLS).optional(),
      density: z
        .number()
        .min(LOOK_RANGES.density[0])
        .max(LOOK_RANGES.density[1])
        .optional(),
    },
    readOnly: false,
    run: (workspace: Workspace, args: ModelArgs) => putModel(workspace, args),
  },
  {
    name: "turn_3d_model",
    title: "Turn a model of 3D in the crystal",
    description:
      "Turns a model of 3D that add_3d_model put into the crystal, round its middle: to show a side to the front (front, back, left, right, top, bottom), to degrees round x, then y, then z (turn, from as it came), or by degrees more (by). Its middle stays, and so do its mm for each mm of the model. One step. Returns its new size in mm.",
    input: {
      id: z.string().min(1),
      side: z.enum(Object.keys(SIDES) as [Side, ...Side[]]).optional(),
      turn: xyz.optional(),
      by: xyz.optional(),
    },
    readOnly: false,
    run: async (
      workspace: Workspace,
      args: {
        id: string;
        side?: Side;
        turn?: [number, number, number];
        by?: [number, number, number];
      },
    ) => {
      const document = crystalDocument(workspace);
      const picture = modelPicture(document, args.id);
      const was = picture.model.turn ?? [0, 0, 0];
      const turn = (args.turn ??
        (args.side
          ? SIDES[args.side]
          : args.by
            ? was.map(
                (degrees, axis) =>
                  degrees + ((args.by as number[])[axis] as number),
              )
            : null)) as [number, number, number] | null;
      if (!turn) {
        throw new DocumentError("Give a side, a turn or by how much.");
      }
      const before = modelSize(model3dOf(picture.model));
      // Its box as it lay no longer holds: the new one comes with its picture.
      const { box: _box, ...lay } = picture.model;
      const turned: ModelOf = {
        ...lay,
        turn: turn.map((degrees) => ((degrees % 360) + 360) % 360) as [
          number,
          number,
          number,
        ],
      };
      const made: ModelMade = await (workspace.work ?? inlineWork).run(
        "modelPicture",
        { model: turned, longest: MODEL_PIXELS },
      );
      stillAsRead(workspace, document, [picture.id]);
      const model: ModelOf = {
        ...turned,
        ...(made.box ? { box: made.box } : {}),
      };
      const k = picture.width / before[0];
      const width = round((made.size[0] as number) * k);
      const height = round((made.size[1] as number) * k);
      const [a, b, c, d, e, f] = picture.transform;
      // Its middle stays, and so does how the user turned its front on the canvas.
      const [across, down] = [
        (picture.width - width) / 2,
        (picture.height - height) / 2,
      ];
      const transform: Picture["transform"] = [
        a,
        b,
        c,
        d,
        round(e + a * across + c * down),
        round(f + b * across + d * down),
      ];
      // A depth that the look gives keeps its mm for each mm of the model's depth, as
      // the width and the height keep theirs; without one, the model is as deep as it
      // is for its width.
      const look =
        picture.crystal?.depth !== undefined
          ? {
              ...picture.crystal,
              depth: round(
                ((made.size[2] as number) * picture.crystal.depth) / before[2],
              ),
            }
          : picture.crystal;
      const depth = look?.depth ?? round((made.size[2] as number) * k);
      commit(workspace, `Turn ${picture.name}`, [
        {
          type: "update-object",
          id: picture.id,
          patch: {
            model,
            width,
            height,
            transform,
            src: pngUrl(made.png),
            ...(look ? { crystal: look } : {}),
          },
        },
      ]);
      return {
        id: picture.id,
        turn: model.turn,
        size: { width, height, depth },
      };
    },
  },
  {
    name: "render_crystal",
    title: "Look at the crystal",
    description:
      "Pictures of the crystal as it will look engraved, its points as white specks inside the edges of the glass on a dark ground, from views: front, angle, side, top, back, or degrees (yaw round it, pitch from above). Look at them after every change, and show them to the user. Of a drawing of several plates, the plate given, counted from 1, or the one the window shows. Returns the pictures, how many points there are, and of each object, what was left out at the margin, and the box of the points in mm from the left, top and front of the block.",
    input: {
      views: z
        .array(viewInput)
        .min(1)
        .max(6)
        .optional()
        .describe("angle, front and side unless given"),
      size: z
        .number()
        .int()
        .min(200)
        .max(1600)
        .optional()
        .describe("The pixels of each picture on its side, 800 unless given"),
      plate: z.number().int().min(1).optional(),
    },
    readOnly: true,
    run: async (
      workspace: Workspace,
      args: {
        views?: z.infer<typeof viewInput>[];
        size?: number;
        plate?: number;
      },
    ): Promise<ToolImage> => {
      crystalDocument(workspace);
      const side = args.size ?? 800;
      const views = (args.views ?? ["angle", "front", "side"]).map((view) => ({
        view: viewOf(view),
        width: side,
        height: side,
      }));
      const made = await crystalWork(
        workspace,
        plateOfCall(workspace, args.plate),
        { views },
      );
      const [first, ...rest] = made.pictures as [Uint8Array, ...Uint8Array[]];
      return {
        image: first,
        more: rest.map((image) => ({ image })),
        text: JSON.stringify({
          block: blockEntry(made.block),
          ...pointsEntry(made),
        }),
      };
    },
  },
  {
    name: "export_crystal",
    title: "Export the crystal for xTool Studio",
    description: `Makes the file of the crystal for xTool Studio's mode Inner engraving, which the chat offers to download: ply (the default and the best) is its points as a cloud of points, exactly as render_crystal shows them, in mm, front face up, which Studio imports as a 3D point cloud model: choose Keep size there, so that it keeps its mm and the distance of its points, and place it in the crystal as the answer says. ${MODEL_FORMATS.filter((format) => format !== "ply").join(", ")} and ply with mesh are a closed mesh of the bodies instead, for Studio to make its own points of; flat pictures become plates one cube thick. binary writes a ply in binary rather than text. Of a drawing of several plates, the plate given, counted from 1, or the one the window shows. Returns the file, its size, how many points or triangles, the box of the points in the block, and how to place it in Studio.`,
    input: {
      format: z.enum(MODEL_FORMATS).optional().describe("ply unless given"),
      mesh: z
        .boolean()
        .optional()
        .describe("A ply of a mesh rather than of points"),
      binary: z.boolean().optional(),
      cube: z
        .number()
        .min(0.02)
        .max(5)
        .optional()
        .describe(
          "The size of the cubes of a mesh in mm; as fine as the points, within 300 on a side, unless given",
        ),
      name: z
        .string()
        .trim()
        .min(1)
        .max(120)
        .optional()
        .describe(
          "The name of the file without its extension, Crystal unless given",
        ),
      plate: z.number().int().min(1).optional(),
    },
    readOnly: true,
    run: async (
      workspace: Workspace,
      args: {
        format?: ModelFormat;
        mesh?: boolean;
        binary?: boolean;
        cube?: number;
        name?: string;
        plate?: number;
      },
    ) => {
      crystalDocument(workspace);
      const offer = workspace.offerFile;
      if (!offer) {
        throw new DocumentError(
          "This client offers no files: only the chat of Promptline does.",
        );
      }
      const format = args.format ?? "ply";
      const meshed = format !== "ply" || args.mesh === true;
      const made = await crystalWork(
        workspace,
        plateOfCall(workspace, args.plate),
        meshed
          ? { mesh: format, ...(args.cube ? { cube: args.cube } : {}) }
          : { ply: args.binary ? "binary" : "ascii" },
      );
      const bytes = meshed ? made.mesh : made.ply;
      if (!bytes || made.count === 0) {
        throw new DocumentError(
          "Nothing in the crystal makes points yet: place something on the artboard first.",
        );
      }
      const name = `${args.name ?? "Crystal"}.${format}`;
      const file = await offer(bytes, name);
      // Points lie in a box, which a crystal without any has not.
      const box = made.box as NonNullable<CrystalMade["box"]>;
      return {
        file,
        name,
        bytes: bytes.length,
        ...(meshed ? {} : { points: made.count }),
        block: blockEntry(made.block),
        place: `In xTool Studio, choose the X1 with its UV laser and Inner engraving, set the material to the crystal of ${made.block.width} × ${made.block.height} × ${made.block.depth} mm lying front face up, import the file with Keep size, and place it so that its box runs ${box.x[0]} to ${box.x[1]} mm from the left of the crystal, ${round(made.block.height - box.y[1])} to ${round(made.block.height - box.y[0])} mm from its bottom edge (the top of the front lies at the back of the bed), and ${box.z[0]} to ${box.z[1]} mm below its top face.`,
        note: "The chat shows the file on a card with Download, which saves it where the user chooses: tell the user that it is there.",
      };
    },
  },
  {
    name: "show_crystal",
    title: "Show the crystal in 3D in the window",
    description:
      "Opens the view of the crystal in 3D in the window of Promptline, in which the user turns the crystal with the mouse and sees its size to measure, from a view: front, angle, side, top or back. It follows every change. Returns whether the window showed it.",
    input: {
      view: z
        .enum(
          Object.keys(CRYSTAL_VIEWS) as [CrystalViewName, ...CrystalViewName[]],
        )
        .optional(),
    },
    readOnly: true,
    run: (workspace: Workspace, args: { view?: CrystalViewName }) => {
      crystalDocument(workspace);
      if (!workspace.showCrystal) {
        throw new DocumentError(
          "Only the window of Promptline shows the crystal in 3D: look at it with render_crystal.",
        );
      }
      workspace.showCrystal(args.view ?? "angle");
      return { shown: true };
    },
  },
];
