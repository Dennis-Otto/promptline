/**
 * A block of crystal, such as K9 glass, that the laser engraves inside: the artboard is
 * its front face, as wide and as high as the block, and the block reaches `depth` mm
 * behind it. Every object on it becomes points inside the block, each a tiny crack that
 * shows white in the clear glass: a picture flat, in relief or as a solid by its depth
 * map, a text, a shape or a line flat or as a solid of a depth, as its look in the
 * crystal says. The points keep `margin` from every face, where the glass would crack
 * open, and lie `pitch` apart side by side and `layer` apart in depth.
 */
import { CLOUD_URL, MESH_URL } from "../crystal/model3d.ts";
import { isBox, MOST_MESHES, solidProblem } from "../crystal/solid.ts";
import type { Artboard, Crystal, CrystalLook } from "./model.ts";

/**
 * The machine that engraves inside a crystal: the X1 with its UV galvo laser of 5 W,
 * in xTool Studio's mode *Inner engraving*, which takes the points as a PLY.
 */
export const CRYSTAL_MACHINE = "x1-crystal";

/** The shapes of a block: a cuboid, or a heart whose front is a heart, as the beveled hearts of K9. */
export const CRYSTAL_SHAPES = ["block", "heart"] as const;

export type CrystalShape = (typeof CRYSTAL_SHAPES)[number];

/** The ranges of a block and of its points, in mm. */
export const CRYSTAL_RANGES = {
  side: [5, 300],
  margin: [0.5, 20],
  pitch: [0.02, 1],
  layer: [0.02, 2],
} as const;

/**
 * The values of a block that none were given for: 2 mm from every face, as xTool keeps
 * a model inside the outline of the material, and points 0.07 mm apart side by side and
 * in depth, as Cockpit 3D starts; xTool advises at most 0.1 mm against cracks.
 */
export const CRYSTAL_DEFAULTS = {
  margin: 2,
  pitch: 0.07,
  layer: 0.07,
} as const;

/**
 * Blocks of K9 crystal as they are sold for engraving, as their width × height × depth
 * seen from the front, and their shape: xTool's rectangle of 5 × 5 × 8 cm stood up and
 * lying, its large one and its two beveled hearts, and the usual sizes of the others.
 */
export const CRYSTAL_BLOCKS = {
  "rectangle-50x80": [50, 80, 50, "block"],
  "rectangle-80x50": [80, 50, 50, "block"],
  "rectangle-70x100": [70, 100, 60, "block"],
  "rectangle-200x140": [200, 140, 50, "block"],
  "cube-60": [60, 60, 60, "block"],
  "cube-80": [80, 80, 80, "block"],
  "iceberg-103x130": [103, 130, 50, "block"],
  "heart-95x80": [95, 80, 40, "heart"],
  "heart-125x105": [125, 105, 60, "heart"],
} as const satisfies Record<
  string,
  readonly [number, number, number, CrystalShape]
>;

export type CrystalBlock = keyof typeof CRYSTAL_BLOCKS;

/** How an object turns into points in the crystal. */
export const CRYSTAL_FORMS = ["flat", "extrude", "relief", "solid"] as const;

export type CrystalForm = (typeof CRYSTAL_FORMS)[number];

/** Whether a solid shows only its surface or is filled throughout. */
export const CRYSTAL_FILLS = ["shell", "volume"] as const;

export type CrystalFill = (typeof CRYSTAL_FILLS)[number];

/** The ranges of the look of an object in the crystal. */
export const LOOK_RANGES = {
  depth: [0, 300],
  density: [0.05, 1],
  layers: [1, 5],
  gap: [0.05, 5],
  cut: [0, 0.9],
} as const;

/**
 * How far apart the layers of a flat object lie, in mm, where it takes more than one:
 * as the software of photo crystals repeats a picture in 3 to 5 layers 0.15 to 0.45 mm
 * apart, for a brighter picture without crowding one plane.
 */
export const LAYER_GAP = 0.3;

/** The look of an object without one: flat in the middle of the block. */
export const FLAT: CrystalLook = { form: "flat" };

/** How deep each form reaches where its look gives no depth, in mm. */
export const FORM_DEPTH: Readonly<Record<CrystalForm, number>> = {
  flat: 0,
  extrude: 4,
  relief: 8,
  solid: 16,
};

const round = (value: number) => Math.round(value * 1000) / 1000;

const within = (
  value: unknown,
  [low, high]: readonly [number, number],
): value is number =>
  typeof value === "number" &&
  Number.isFinite(value) &&
  value >= low &&
  value <= high;

/** Why a block of crystal is wrong, or null where it is right. */
export function crystalProblem(raw: unknown): string | null {
  const crystal = (raw ?? {}) as Record<string, unknown>;
  if (!within(crystal.depth, CRYSTAL_RANGES.side)) {
    return `it is ${CRYSTAL_RANGES.side[0]} to ${CRYSTAL_RANGES.side[1]} mm deep`;
  }
  if (
    crystal.shape !== undefined &&
    !CRYSTAL_SHAPES.includes(crystal.shape as CrystalShape)
  ) {
    return `its shape is ${CRYSTAL_SHAPES.join(" or ")}`;
  }
  for (const key of ["margin", "pitch", "layer"] as const) {
    if (!within(crystal[key], CRYSTAL_RANGES[key])) {
      const [low, high] = CRYSTAL_RANGES[key];
      return `its ${key} is ${low} to ${high} mm`;
    }
  }
  return null;
}

/** The block of an artboard of crystal: the one that it keeps, or a cube of its smaller side. */
export function crystalOf(artboard: Artboard): Crystal {
  return (
    artboard.crystal ?? {
      depth: round(Math.min(artboard.width, artboard.height)),
      ...CRYSTAL_DEFAULTS,
    }
  );
}

/** The artboard that is the front of a block of crystal, of its width and height. */
export function crystalArtboard(
  width: number,
  height: number,
  crystal: Crystal,
): Artboard {
  return {
    width: round(width),
    height: round(height),
    machine: CRYSTAL_MACHINE,
    crystal: {
      ...(crystal.shape && crystal.shape !== "block"
        ? { shape: crystal.shape }
        : {}),
      depth: round(crystal.depth),
      margin: round(crystal.margin),
      pitch: round(crystal.pitch),
      layer: round(crystal.layer),
    },
  };
}

/** Whether an artboard is the front of a block of crystal. */
export function isCrystal(artboard: Artboard): boolean {
  return artboard.machine === CRYSTAL_MACHINE;
}

/** Why the look of an object in the crystal is wrong, or null where it is right. */
export function lookProblem(raw: unknown): string | null {
  const look = (raw ?? {}) as Record<string, unknown>;
  if (!CRYSTAL_FORMS.includes(look.form as CrystalForm)) {
    return `its form is ${CRYSTAL_FORMS.join(", ")}`;
  }
  if (look.z !== undefined && !within(look.z, LOOK_RANGES.depth)) {
    return "its depth from the front is a number of mm in the block";
  }
  for (const key of ["depth", "density", "layers", "gap", "cut"] as const) {
    if (look[key] !== undefined && !within(look[key], LOOK_RANGES[key])) {
      const [low, high] = LOOK_RANGES[key];
      return `its ${key} is ${low} to ${high}`;
    }
  }
  if (look.layers !== undefined && !Number.isInteger(look.layers)) {
    return "its layers are a whole number";
  }
  if (
    look.fill !== undefined &&
    !CRYSTAL_FILLS.includes(look.fill as CrystalFill)
  ) {
    return `its fill is ${CRYSTAL_FILLS.join(" or ")}`;
  }
  for (const key of ["invert", "even"] as const) {
    if (look[key] !== undefined && typeof look[key] !== "boolean") {
      return `whether it is ${key === "invert" ? "inverted" : "even"} is true or false`;
    }
  }
  return null;
}

/** The longest name of the file of a model. */
export const MAX_MODEL_FILE = 200;

/** Why a model of 3D of a picture is wrong, or null where it is right. */
export function modelProblem(raw: unknown): string | null {
  const model = (raw ?? {}) as Record<string, unknown>;
  const mesh =
    typeof model.src === "string" &&
    (model.src.startsWith(MESH_URL) || model.src.startsWith(CLOUD_URL));
  if (mesh === (model.solid !== undefined)) {
    return "it is either a mesh or a cloud of points in a data URL, or a solid";
  }
  const meshes = model.meshes;
  if (
    meshes !== undefined &&
    !(
      model.solid !== undefined &&
      Array.isArray(meshes) &&
      meshes.length > 0 &&
      meshes.length <= MOST_MESHES &&
      meshes.every((url) => typeof url === "string" && url.startsWith(MESH_URL))
    )
  ) {
    return `the meshes that its solid joins are 1 to ${MOST_MESHES} meshes in data URLs`;
  }
  if (model.solid !== undefined) {
    const problem = solidProblem(model.solid, meshes?.length ?? 0);
    if (problem) {
      return problem;
    }
  }
  if (
    model.box !== undefined &&
    !(model.solid !== undefined && isBox(model.box))
  ) {
    return "the box of its solid is its least and its most x, y and z, in mm";
  }
  if (
    model.file !== undefined &&
    !(typeof model.file === "string" && model.file.length <= MAX_MODEL_FILE)
  ) {
    return `the name of its file has at most ${MAX_MODEL_FILE} characters`;
  }
  return model.turn === undefined ||
    (Array.isArray(model.turn) &&
      model.turn.length === 3 &&
      model.turn.every(
        (degrees) => typeof degrees === "number" && Number.isFinite(degrees),
      ))
    ? null
    : "its turn is three numbers of degrees";
}
