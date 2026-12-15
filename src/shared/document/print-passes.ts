/**
 * The print passes of a picture on the O1: several prints of the one picture on the
 * same object at the same place, "Print 1, Print 2 …", each with its ink and its mask,
 * as docs/decisions names it. A mask is a recipe on the picture's own pixels, never a
 * picture of its own: it starts from what the picture prints, takes colours picked on
 * it and strokes of a brush, and is made at the export at the picture's resolution, so
 * that every pass lies exactly on the others. A picture without passes prints as it
 * did, with white under all of it.
 */
import type { Id, Picture } from "./model.ts";
import type { Point } from "./path-data.ts";

/**
 * The inks of a pass: colour alone, colour on white, white alone, varnish, white or
 * varnish raised in layers, and a relief from a depth map of the picture.
 */
export const PASS_INKS = [
  "color",
  "color-white",
  "white",
  "varnish",
  "raised-white",
  "raised-varnish",
  "relief",
] as const;
export type PassInk = (typeof PASS_INKS)[number];

/** How varnish dries: glossy, matte, or as a glue that gold foil is stamped onto. */
export const FINISHES = ["gloss", "matte", "gold"] as const;
export type Finish = (typeof FINISHES)[number];

/**
 * Where a mask starts: all of the picture that isn't clear, what it prints (neither
 * clear nor the white of the paper), or nothing, for picks to add to.
 */
export const MASK_STARTS = ["all", "printed", "none"] as const;
export type MaskStart = (typeof MASK_STARTS)[number];

/** A colour picked on the picture, which a mask takes or leaves out, as a magic wand does. */
export interface ColorPick {
  /** Where it was picked, as shares of the picture's width and height, 0 to 1. */
  readonly x: number;
  readonly y: number;
  /** The colour there, as #rrggbb. */
  readonly color: string;
  /** How far a colour may lie from it, in % of the whole range of RGB. */
  readonly tolerance: number;
  /** Whether only the area that the pick reaches without a gap counts, else every pixel of the colour. */
  readonly connected: boolean;
  /** Whether the mask takes the colour, or leaves it out. */
  readonly keep: boolean;
}

/** A stroke of the brush over the picture, which the mask takes or leaves out. */
export interface BrushStroke {
  /** Its points, as shares of the picture's width and height. */
  readonly points: readonly Point[];
  /** How wide it is, in mm of the picture. */
  readonly width: number;
  readonly keep: boolean;
}

/**
 * What of the picture a pass prints, made in this order: the start, the picks, inverted,
 * the holes below an area filled, the specks below an area taken away, grown (or
 * shrunk), its edge smoothed, and last the strokes of the brush.
 */
export interface PassMask {
  readonly start: MaskStart;
  /** For `printed`: how far from white, 0 to 255, a pixel may be and still be the paper. */
  readonly threshold?: number;
  readonly picks?: readonly ColorPick[];
  readonly strokes?: readonly BrushStroke[];
  readonly invert?: boolean;
  /** The holes smaller than this many mm² are filled, such as the light middles of stars. */
  readonly fillHoles?: number;
  /** The specks smaller than this many mm² go. */
  readonly specks?: number;
  /** How far the mask grows, in mm; less than 0 shrinks it. */
  readonly grow?: number;
  /** How round its edge is made, in mm, so that the steps of the pixels go. */
  readonly smooth?: number;
}

/**
 * How much of its picture a pass's mask was last measured to print on, for the ink of the
 * price: the share of the picture, 0 to 1, and the key of the picture and the mask that
 * it was measured for, which goes stale once either changes (step-prints.ts).
 */
export interface PassCover {
  readonly share: number;
  readonly key: string;
}

/** One print of a picture: its ink, its mask, and what the ink takes. */
export interface PrintPass {
  readonly ink: PassInk;
  readonly mask: PassMask;
  /** Its own name, else the ink names it. */
  readonly name?: string;
  /** Whether it is left out: of the preview on the material and of the prints opened. */
  readonly hidden?: true;
  /** How the varnish dries, for the varnish and the raised varnish. */
  readonly finish?: Finish;
  /** How much smaller the white prints than what it lies under, in mm, so that no rim shows. */
  readonly choke?: number;
  /** How high a raised print or a relief stands, in mm. */
  readonly thickness?: number;
  /** How much of the picture its mask prints on, as the app measured it last. */
  readonly covers?: PassCover;
}

/** The passes of a picture, printed one after the other, and whether all are mirrored. */
export interface PrintPasses {
  readonly passes: readonly PrintPass[];
  /** Mirrored, as for acrylic printed from behind and seen from the front. */
  readonly mirror?: true;
}

/** The longest key of a measured cover. */
export const MAX_COVER_KEY = 64;
/** The most passes of one picture. */
export const MAX_PASSES = 8;
/** The most picks and strokes of one mask, and the most points of a stroke. */
export const MAX_PICKS = 64;
export const MAX_STROKES = 200;
export const MAX_STROKE_POINTS = 2000;
/** The longest name of a pass. */
export const MAX_PASS_NAME = 40;
/** The widest choke of the white, as xTool Studio takes it, in mm. */
export const MAX_CHOKE = 2;
/** How high a raised print or a relief may stand on the O1's board, in mm, as xTool Studio takes it. */
export const THICKNESS_LIMITS = [0.1, 7] as const;
/** How high a raised print stands unless set, and a relief, in mm, as xTool Studio starts them. */
export const RAISED_THICKNESS = 0.5;
export const RELIEF_THICKNESS = 2;
/** The tolerance of a pick unless given, in %. */
export const PICK_TOLERANCE = 12;
/** How far from white a pixel of the paper may be unless given, 0 to 255. */
export const PAPER_THRESHOLD = 24;
/** The limits of the numbers of a mask: areas in mm², distances in mm. */
export const MASK_LIMITS = {
  area: [0, 10_000],
  grow: [-20, 20],
  smooth: [0, 5],
  brush: [0.1, 50],
} as const;

/** The inks that print white, which its choke makes smaller. */
export const WHITE_INKS: readonly PassInk[] = [
  "color-white",
  "white",
  "raised-white",
  "relief",
];
/** The inks of varnish, which take a finish. */
export const VARNISH_INKS: readonly PassInk[] = ["varnish", "raised-varnish"];
/** The inks that stand high, which take a thickness. */
export const HIGH_INKS: readonly PassInk[] = [
  "raised-white",
  "raised-varnish",
  "relief",
];
/**
 * The inks that print evenly over the whole mask, whatever the picture shows there: the
 * mask alone says where; the others print the picture's colours where the mask is.
 */
export const EVEN_INKS: readonly PassInk[] = [
  "white",
  "varnish",
  "raised-white",
  "raised-varnish",
];

const COLOR = /^#[0-9a-f]{6}$/;

const share = (value: unknown) =>
  typeof value === "number" && value >= 0 && value <= 1;

const within = (value: unknown, [least, most]: readonly [number, number]) =>
  typeof value === "number" &&
  Number.isFinite(value) &&
  value >= least &&
  value <= most;

const flag = (value: unknown) =>
  value === undefined || typeof value === "boolean";

function pickProblem(pick: unknown): string | null {
  const raw = (pick ?? {}) as Record<string, unknown>;
  return share(raw.x) &&
    share(raw.y) &&
    typeof raw.color === "string" &&
    COLOR.test(raw.color) &&
    within(raw.tolerance, [0, 100]) &&
    typeof raw.connected === "boolean" &&
    typeof raw.keep === "boolean"
    ? null
    : "a pick has where it was picked as shares of the picture from 0 to 1, its colour as #rrggbb, a tolerance from 0 to 100 %, and whether it is connected and kept";
}

function strokeProblem(stroke: unknown): string | null {
  const raw = (stroke ?? {}) as Record<string, unknown>;
  const points = raw.points;
  return Array.isArray(points) &&
    points.length > 0 &&
    points.length <= MAX_STROKE_POINTS &&
    points.every(
      (point) =>
        Array.isArray(point) &&
        point.length === 2 &&
        within(point[0], [-1, 2]) &&
        within(point[1], [-1, 2]),
    ) &&
    within(raw.width, MASK_LIMITS.brush) &&
    typeof raw.keep === "boolean"
    ? null
    : `a stroke has 1 to ${MAX_STROKE_POINTS} points as shares of the picture, a width of ${MASK_LIMITS.brush[0]} to ${MASK_LIMITS.brush[1]} mm and whether it is kept`;
}

/** Why a mask is wrong, or null for one that is right. */
export function maskProblem(mask: unknown): string | null {
  const raw = (mask ?? {}) as Record<string, unknown>;
  if (!MASK_STARTS.includes(raw.start as MaskStart)) {
    return `its mask starts from ${MASK_STARTS.join(", ")}`;
  }
  if (raw.threshold !== undefined && !within(raw.threshold, [0, 255])) {
    return "the threshold of its mask is 0 to 255";
  }
  for (const [key, most, problem] of [
    ["picks", MAX_PICKS, pickProblem],
    ["strokes", MAX_STROKES, strokeProblem],
  ] as const) {
    const list = raw[key];
    if (list === undefined) {
      continue;
    }
    if (!Array.isArray(list) || list.length > most) {
      return `its mask has at most ${most} ${key}`;
    }
    for (const each of list) {
      const wrong = problem(each);
      if (wrong) {
        return wrong;
      }
    }
  }
  if (!flag(raw.invert)) {
    return "whether its mask is inverted is true or false";
  }
  for (const [key, limits] of [
    ["fillHoles", MASK_LIMITS.area],
    ["specks", MASK_LIMITS.area],
    ["grow", MASK_LIMITS.grow],
    ["smooth", MASK_LIMITS.smooth],
  ] as const) {
    if (raw[key] !== undefined && !within(raw[key], limits)) {
      return `the ${key} of its mask is ${limits[0]} to ${limits[1]}`;
    }
  }
  return null;
}

/** Why a pass is wrong, or null for one that is right. */
export function passProblem(pass: unknown): string | null {
  const raw = (pass ?? {}) as Record<string, unknown>;
  const ink = raw.ink as PassInk;
  if (!PASS_INKS.includes(ink)) {
    return `its ink is ${PASS_INKS.join(", ")}`;
  }
  const mask = maskProblem(raw.mask);
  if (mask) {
    return mask;
  }
  if (
    raw.name !== undefined &&
    (typeof raw.name !== "string" ||
      raw.name.trim().length === 0 ||
      raw.name.length > MAX_PASS_NAME)
  ) {
    return `its name has 1 to ${MAX_PASS_NAME} characters`;
  }
  if (raw.hidden !== undefined && raw.hidden !== true) {
    return "whether it is hidden is true, or left out";
  }
  if (raw.finish !== undefined) {
    if (
      !VARNISH_INKS.includes(ink) ||
      !FINISHES.includes(raw.finish as Finish)
    ) {
      return `only varnish has a finish, ${FINISHES.join(", ")}`;
    }
    if (ink === "raised-varnish" && raw.finish === "gold") {
      return "gold stamping takes flat varnish, not raised";
    }
  }
  if (raw.choke !== undefined) {
    if (!WHITE_INKS.includes(ink) || !within(raw.choke, [0, MAX_CHOKE])) {
      return `only white has a choke, 0 to ${MAX_CHOKE} mm`;
    }
  }
  if (raw.thickness !== undefined) {
    if (!HIGH_INKS.includes(ink) || !within(raw.thickness, THICKNESS_LIMITS)) {
      return `only what is raised or a relief has a thickness, ${THICKNESS_LIMITS[0]} to ${THICKNESS_LIMITS[1]} mm`;
    }
  }
  return raw.covers === undefined ? null : coverProblem(raw.covers);
}

/** Why a measured cover is wrong, or null for one that is right. */
function coverProblem(cover: unknown): string | null {
  const raw = (cover ?? {}) as Record<string, unknown>;
  return share(raw.share) &&
    typeof raw.key === "string" &&
    raw.key.length > 0 &&
    raw.key.length <= MAX_COVER_KEY
    ? null
    : `what its mask covers is a share from 0 to 1 and a key of 1 to ${MAX_COVER_KEY} characters`;
}

/** Why the passes of a picture are wrong, or null for ones that are right. */
export function printPassesProblem(passes: unknown): string | null {
  const raw = (passes ?? {}) as Record<string, unknown>;
  if (
    !Array.isArray(raw.passes) ||
    raw.passes.length === 0 ||
    raw.passes.length > MAX_PASSES
  ) {
    return `a picture has 1 to ${MAX_PASSES} passes`;
  }
  if (raw.mirror !== undefined && raw.mirror !== true) {
    return "whether its passes are mirrored is true, or left out";
  }
  for (const [at, pass] of raw.passes.entries()) {
    const problem = passProblem(pass);
    if (problem) {
      return `pass ${at + 1}: ${problem}`;
    }
  }
  return null;
}

/** A new pass of an ink: colour all of the picture, white and varnish what it prints. */
export function newPass(ink: PassInk): PrintPass {
  return {
    ink,
    mask: {
      start:
        ink === "color" || ink === "color-white" || ink === "relief"
          ? "all"
          : "printed",
    },
    ...(VARNISH_INKS.includes(ink) ? { finish: "matte" as const } : {}),
    ...(ink === "relief"
      ? { thickness: RELIEF_THICKNESS }
      : HIGH_INKS.includes(ink)
        ? { thickness: RAISED_THICKNESS }
        : {}),
  };
}

/** The sets of passes that the window offers at a click. */
export const PASS_PRESETS = [
  "acrylic",
  "color-white-color",
  "transfer",
  "transfer-gold",
] as const;
export type PassPreset = (typeof PASS_PRESETS)[number];

/** How much smaller the white of acrylic prints, in mm, so that no rim shows. */
export const ACRYLIC_CHOKE = 0.2;
/** The holes of the white of acrylic that are filled, in mm², such as the light middles of stars. */
export const ACRYLIC_HOLES = 3;

/**
 * The passes of a preset:
 * - acrylic from behind, a night light: the colour mirrored without white, then white
 *   behind what it prints, a little smaller, its small holes filled; the sky and the
 *   water are left clear by picking them;
 * - colour, white, colour, mirrored, for acrylic seen from both sides;
 * - a UV-DTF transfer sticker: colour on white, then varnish over what it prints; with
 *   gold, the varnish is the glue of gold foil, only where picked.
 */
export function presetPasses(preset: PassPreset): PrintPasses {
  const white: PrintPass = {
    ink: "white",
    mask: { start: "printed", fillHoles: ACRYLIC_HOLES },
    choke: ACRYLIC_CHOKE,
  };
  switch (preset) {
    case "acrylic":
      return { mirror: true, passes: [newPass("color"), white] };
    case "color-white-color":
      return {
        mirror: true,
        passes: [newPass("color"), white, newPass("color")],
      };
    case "transfer":
      return {
        passes: [
          newPass("color-white"),
          { ...newPass("varnish"), finish: "gloss" },
        ],
      };
    case "transfer-gold":
      return {
        passes: [
          newPass("color-white"),
          { ink: "varnish", mask: { start: "none" }, finish: "gold" },
        ],
      };
  }
}

/** The step that gives a picture its passes, or takes them away with none. */
export function passesStep(
  picture: Picture,
  passes: PrintPasses | undefined,
): {
  readonly type: "update-object";
  readonly id: Id;
  readonly patch: { readonly passes: PrintPasses | undefined };
} {
  return { type: "update-object", id: picture.id, patch: { passes } };
}

/** The passes with one of them changed, by its index. */
export function withPass(
  passes: PrintPasses,
  at: number,
  change: (pass: PrintPass) => PrintPass,
): PrintPasses {
  return {
    ...passes,
    passes: passes.passes.map((pass, index) =>
      index === at ? change(pass) : pass,
    ),
  };
}

/** A pass with fields taken away where they are undefined, as JSON keeps none of them. */
export function tidyPass(
  pass: {
    readonly [key in keyof PrintPass]: PrintPass[key] | undefined;
  },
): PrintPass {
  return Object.fromEntries(
    Object.entries(pass).filter(([, value]) => value !== undefined),
  ) as unknown as PrintPass;
}

/** A pass of another ink: its mask and name stay, the fields the new ink doesn't take go. */
export function inkedPass(pass: PrintPass, ink: PassInk): PrintPass {
  const fresh = newPass(ink);
  return tidyPass({
    ink,
    mask: pass.mask,
    name: pass.name,
    hidden: pass.hidden,
    finish: VARNISH_INKS.includes(ink)
      ? ink === "raised-varnish" && pass.finish === "gold"
        ? "matte"
        : (pass.finish ?? fresh.finish)
      : undefined,
    choke: WHITE_INKS.includes(ink) ? pass.choke : undefined,
    thickness: HIGH_INKS.includes(ink)
      ? (pass.thickness ?? fresh.thickness)
      : undefined,
    // The mask stays, and so does what it covers.
    covers: pass.covers,
  });
}

/** The passes with one moved to another place, both counted from 0. */
export function movedPass(
  passes: PrintPasses,
  from: number,
  to: number,
): PrintPasses {
  const list = [...passes.passes];
  const [moved] = list.splice(from, 1);
  list.splice(to, 0, moved as PrintPass);
  return { ...passes, passes: list };
}

/** The passes without one; none where it was the last. */
export function withoutPass(
  passes: PrintPasses,
  at: number,
): PrintPasses | undefined {
  const list = passes.passes.filter((_, index) => index !== at);
  return list.length > 0 ? { ...passes, passes: list } : undefined;
}

/** The passes mirrored or not. */
export function mirrored(passes: PrintPasses, mirror: boolean): PrintPasses {
  const { mirror: _was, ...rest } = passes;
  return mirror ? { ...rest, mirror: true } : rest;
}
