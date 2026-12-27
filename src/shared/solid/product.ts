/**
 * Product pictures of the 3D model, for a shop and for Instagram before the first cut:
 * the piece in the colour and the grain of its material, its engravings burnt in, its
 * prints in their colours, in soft studio light on white, on light grey or clear, as a
 * maker photographs what they sell; and animations of it, a turn round the piece and
 * its parts coming in one after another, as place_parts placed them. Beside the sober
 * pictures of a guide (stills.ts), without arrows and without the blue of new parts.
 *
 * Plain functions, so that the tool, the window and the tests plan alike; the window
 * draws each plan with three.js (src/renderer/product/index.ts).
 */
import type { Vector } from "../document/assembly.ts";
import { c1ToolOf } from "../document/c1-tools.ts";
import {
  lookedObject,
  type Look as MaterialLook,
  mixColour,
} from "../document/look.ts";
import { isO1 } from "../document/machines.ts";
import {
  type Document,
  type DrawObject,
  type Id,
  type Layer,
  type Process,
  plateArtboard,
  platesOf,
} from "../document/model.ts";
import { documentLook, seeThrough, UNCUT } from "../document/own-look.ts";
import { plateObjects } from "../document/plate-objects.ts";
import type { ProductScene } from "../product/scene.ts";
import { radiusOf, unionOf } from "./aim.ts";
import { layerOfObjects } from "./marks.ts";
import type { SolidModel } from "./model.ts";
import { partBox } from "./plates.ts";
import { stillPlan } from "./stills.ts";
import { LOOK_ANGLES, type Look, type Pose } from "./views.ts";

/**
 * What lies behind the piece: white, light grey with a soft gradient, clear, as a PNG, a
 * dark room, in which glass and light show best, or a plain wall that it hangs on.
 */
export const PRODUCT_BACKGROUNDS = [
  "white",
  "grey",
  "transparent",
  "dark",
  "wall",
] as const;
export type ProductBackground = (typeof PRODUCT_BACKGROUNDS)[number];

/** The files of a product picture or an animation. */
export const PRODUCT_FORMATS = ["jpeg", "png", "gif", "webm", "mp4"] as const;
export type ProductFormat = (typeof PRODUCT_FORMATS)[number];

/** What moves: nothing, the camera once round the piece, or the parts coming in. */
export const PRODUCT_MOTIONS = ["still", "turntable", "assembly"] as const;
export type ProductMotion = (typeof PRODUCT_MOTIONS)[number];

/**
 * The shapes of the picture, as a shop and Instagram take them: square (1:1), portrait
 * (4:5, the tallest post), landscape (3:2) and story (9:16, a story or a reel).
 */
export const PRODUCT_SHAPES = [
  "square",
  "portrait",
  "landscape",
  "story",
] as const;
export type ProductShape = (typeof PRODUCT_SHAPES)[number];

/** The width and the height of each shape, as a ratio. */
export const SHAPE_RATIOS: Readonly<
  Record<ProductShape, readonly [number, number]>
> = {
  square: [1, 1],
  portrait: [4, 5],
  landscape: [3, 2],
  story: [9, 16],
};

/** The MIME type of each format. */
export const PRODUCT_TYPES: Readonly<Record<ProductFormat, string>> = {
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webm: "video/webm",
  mp4: "video/mp4",
};

/** The ending of the file of each format. */
const ENDINGS: Readonly<Record<ProductFormat, string>> = {
  jpeg: "jpg",
  png: "png",
  gif: "gif",
  webm: "webm",
  mp4: "mp4",
};

/** The least pixels on the longer side of a picture. */
export const MIN_PRODUCT_PIXELS = 480;

/**
 * The most pixels on the longer side, and how many unless asked: a picture large for a
 * shop, a GIF as a page shows it, a video as Instagram takes it.
 */
export const MOST_PIXELS: Readonly<
  Record<"picture" | "gif" | "video", number>
> = { picture: 3000, gif: 1080, video: 1920 };
export const SHOWN_PIXELS: Readonly<
  Record<"picture" | "gif" | "video", number>
> = { picture: 2400, gif: 720, video: 1080 };

/** The frames of a video in a second. */
export const VIDEO_FPS = 30;

/** The least and the most frames of a GIF, and how many a turn takes unless asked. */
export const MIN_FRAMES = 6;
export const MAX_FRAMES = 120;
export const TURN_FRAMES = 60;

/** The least and the most seconds of an animation, and how long a turn takes unless asked. */
export const MIN_SECONDS = 1;
export const MAX_SECONDS = 20;
export const TURN_SECONDS = 6;

/** How long each part of an assembly takes to come in, and the piece stays whole at its end, unless asked, in seconds. */
export const PART_SECONDS = 0.6;
export const HOLD_SECONDS = 1.2;

/**
 * The shortest time that a frame of a GIF shows, in ms: browsers show a frame of less
 * than 20 ms for 100 ms, so that a GIF faster than that crawls.
 */
export const LEAST_DELAY = 20;

/** The frames that each part takes to come in, at least, so that it moves rather than jumps. */
const LEAST_PART_FRAMES = 3;

/**
 * The view of a product picture unless asked: a three-quarter view from the front right,
 * lower than the isometric one, as a camera on a tripod sees a piece on a table.
 */
export const HERO_TURN = 35;
export const HERO_TILT = 22;

/** How a picture or an animation shows, as the tool asks for it. */
export interface ProductAsk {
  readonly motion: ProductMotion;
  readonly format: ProductFormat;
  readonly background: ProductBackground;
  readonly shape: ProductShape;
  /** The pixels of the longer side; as SHOWN_PIXELS where null. */
  readonly pixels: number | null;
  /** How many parts show, in the order of place_parts; all where null. */
  readonly parts: number | null;
  /** From where the camera looks: a look, or degrees round from the front and above; the hero view where both are null. */
  readonly look: Look | null;
  readonly turn: number | null;
  readonly tilt: number | null;
  readonly pose: Pose;
  /** Whether the parts show apart, as an exploded view. */
  readonly apart: boolean;
  /** The frames of a GIF and how long it takes; as the motion takes them where null. */
  readonly frames: number | null;
  readonly seconds: number | null;
}

/** What the tool takes of the chat, each optional, for productAsk. */
export interface ProductInput {
  readonly motion?: ProductMotion | undefined;
  readonly format?: ProductFormat | undefined;
  readonly background?: ProductBackground | undefined;
  readonly shape?: ProductShape | undefined;
  readonly pixels?: number | undefined;
  readonly parts?: number | undefined;
  readonly look?: Look | undefined;
  readonly turn?: number | undefined;
  readonly tilt?: number | undefined;
  readonly apart?: boolean | undefined;
  readonly frames?: number | undefined;
  readonly seconds?: number | undefined;
}

/** Which of the kinds of file a format is, for its sizes. */
export function formatKind(format: ProductFormat): "picture" | "gif" | "video" {
  return format === "gif"
    ? "gif"
    : format === "webm" || format === "mp4"
      ? "video"
      : "picture";
}

/**
 * The ask of a picture or an animation from what the tool took, with the format that
 * fits where none was given: a JPEG, a PNG on a clear background, a GIF that moves.
 * Each reason why it can't be made at once, such as a JPEG on a clear background.
 */
export function productAsk(
  input: ProductInput,
  pose: Pose,
): { readonly ask: ProductAsk | null; readonly reasons: string[] } {
  const reasons: string[] = [];
  const motion = input.motion ?? "still";
  const background = input.background ?? "white";
  const format =
    input.format ??
    (motion !== "still"
      ? "gif"
      : background === "transparent"
        ? "png"
        : "jpeg");
  const kind = formatKind(format);
  if (motion === "still" && kind !== "picture") {
    reasons.push(
      `A ${format.toUpperCase()} moves: give motion turntable or assembly, or take jpeg or png for a picture.`,
    );
  }
  if (motion !== "still" && kind === "picture") {
    reasons.push(
      `A ${motion} moves, which a ${format.toUpperCase()} doesn't: take gif, webm or mp4.`,
    );
  }
  if (background === "transparent" && format !== "png") {
    reasons.push(
      "Only a PNG has a clear background: take png, or the background white or grey for a JPEG, a GIF or a video.",
    );
  }
  const most = MOST_PIXELS[kind];
  if (input.pixels !== undefined && input.pixels > most) {
    reasons.push(
      `A ${kind} takes ${most} pixels on its longer side at most, not ${input.pixels}.`,
    );
  }
  if (input.look !== undefined && (input.turn ?? input.tilt) !== undefined) {
    reasons.push(
      "Give look, or turn and tilt for a view of your own, not both.",
    );
  }
  if (motion === "assembly" && input.apart) {
    reasons.push(
      "An assembly brings the parts together, so it can't show them apart: leave apart out.",
    );
  }
  if (motion === "assembly" && input.parts === 1) {
    reasons.push("An assembly takes 2 parts at least.");
  }
  if (motion === "still" && (input.frames ?? input.seconds) !== undefined) {
    reasons.push(
      "frames and seconds are for an animation: give motion turntable or assembly.",
    );
  }
  if (input.frames !== undefined && kind === "video") {
    reasons.push(
      `A video has ${VIDEO_FPS} frames a second: give seconds, not frames.`,
    );
  }
  const frames = input.frames ?? null;
  const seconds = input.seconds ?? null;
  if (
    frames !== null &&
    seconds !== null &&
    (seconds * 1000) / frames < LEAST_DELAY
  ) {
    reasons.push(
      `${frames} frames in ${seconds} s show for less than ${LEAST_DELAY} ms each, which a browser slows down: give fewer frames or more seconds.`,
    );
  }
  return {
    reasons,
    ask:
      reasons.length > 0
        ? null
        : {
            motion,
            format,
            background,
            shape: input.shape ?? "square",
            pixels: input.pixels ?? null,
            parts: input.parts ?? null,
            look: input.look ?? null,
            turn: input.turn ?? null,
            tilt: input.tilt ?? null,
            pose,
            apart: input.apart ?? false,
            frames,
            seconds,
          },
  };
}

/** The width and the height of a picture of a shape, its longer side as asked; even for a video, as its codecs take it. */
export function productSize(
  shape: ProductShape,
  format: ProductFormat,
  pixels: number | null,
): { readonly width: number; readonly height: number } {
  const kind = formatKind(format);
  const longer = Math.min(pixels ?? SHOWN_PIXELS[kind], MOST_PIXELS[kind]);
  const [across, up] = SHAPE_RATIOS[shape];
  const scale = longer / Math.max(across, up);
  const side = (value: number) =>
    kind === "video"
      ? Math.max(2, Math.round((value * scale) / 2) * 2)
      : Math.max(1, Math.round(value * scale));
  return { width: side(across), height: side(up) };
}

/** A frame of a product picture: the parts that show, how far each moves from its place, and the camera. */
export interface ProductFrame {
  readonly shown: readonly string[];
  readonly moves: Readonly<Record<string, Vector>>;
  /** The heading and the pitch of the camera, in radians, as aim.ts takes them. */
  readonly yaw: number;
  readonly pitch: number;
}

/** What the window draws: the frames, how long each shows, the joints, the floor and what the camera frames. */
export interface ProductPlan {
  readonly frames: readonly ProductFrame[];
  /** How long each frame shows, in ms; 0 for a picture. */
  readonly delay: number;
  readonly pose: Pose;
  /** The height of the floor under the piece, in mm. */
  readonly floor: number;
  /**
   * Whether the camera goes round, which keeps its distance and its middle for every
   * frame, so that the piece turns in place rather than coming nearer and going away.
   */
  readonly turning: boolean;
  /** The middle of the piece whole, and how far round it, in mm. */
  readonly target: Vector;
  readonly radius: number;
}

/** The camera of an ask, in radians: the look, the turn and the tilt of its own, or the hero view. */
export function productAngles(
  ask: Pick<ProductAsk, "look" | "turn" | "tilt">,
): readonly [yaw: number, pitch: number] {
  if (ask.look) {
    return LOOK_ANGLES[ask.look];
  }
  const turn = ask.turn ?? HERO_TURN;
  const tilt = ask.tilt ?? HERO_TILT;
  return [(-turn * Math.PI) / 180, (tilt * Math.PI) / 180];
}

/** How a value goes from 0 to 1 as a part comes in: fast at first, gently into its place. */
export function easeIn(share: number): number {
  const left = 1 - Math.min(1, Math.max(0, share));
  return 1 - left * left * left;
}

/** The moves of a frame between where a part comes from and where it goes, as a share of the way. */
function between(
  moves: Readonly<Record<string, Vector>>,
  share: number,
): Record<string, Vector> {
  const left = 1 - easeIn(share);
  return Object.fromEntries(
    Object.entries(moves).map(([id, move]) => [
      id,
      move.map((value) => value * left) as unknown as Vector,
    ]),
  );
}

/** How many frames and how long, for a GIF or a video, by the motion: the frames of a video by its seconds. */
export function timing(
  ask: ProductAsk,
  parts: number,
): { readonly frames: number; readonly seconds: number } {
  const seconds =
    ask.seconds ??
    (ask.motion === "assembly"
      ? Math.min(
          MAX_SECONDS,
          Math.max(
            MIN_SECONDS,
            Math.round(((parts - 1) * PART_SECONDS + HOLD_SECONDS) * 10) / 10,
          ),
        )
      : TURN_SECONDS);
  if (formatKind(ask.format) === "video") {
    return { frames: Math.round(seconds * VIDEO_FPS), seconds };
  }
  const fastest = Math.floor((seconds * 1000) / LEAST_DELAY);
  const frames =
    ask.frames ??
    Math.min(
      MAX_FRAMES,
      fastest,
      ask.motion === "assembly"
        ? Math.round(seconds * 12)
        : Math.round((TURN_FRAMES * seconds) / TURN_SECONDS),
    );
  return { frames: Math.max(MIN_FRAMES, frames), seconds };
}

/**
 * The frames of the parts coming in: the first part where it lies, then the others in
 * their order, each from the way that it goes in, as a guide lifts it out of its place,
 * into its place, slowing as it meets it; several at once where there are more parts
 * than frames to give each its own; then the piece whole.
 */
function assemblyFrames(
  model: SolidModel,
  order: readonly string[],
  shown: number,
  frames: number,
  angles: readonly [number, number],
  pose: Pose,
): ProductFrame[] {
  const coming = shown - 1;
  const lead = Math.max(1, Math.round(frames * 0.05));
  const room = Math.max(
    LEAST_PART_FRAMES,
    frames - lead - Math.max(1, Math.round(frames * 0.2)),
  );
  const steps = Math.max(
    1,
    Math.min(coming, Math.floor(room / LEAST_PART_FRAMES)),
  );
  const each = Math.ceil(coming / steps);
  const per = Math.max(LEAST_PART_FRAMES, Math.floor(room / steps));
  const [yaw, pitch] = angles;
  const still = (count: number): ProductFrame => ({
    shown: order.slice(0, count),
    moves: {},
    yaw,
    pitch,
  });
  const made: ProductFrame[] = Array.from({ length: lead }, () => still(1));
  for (let step = 0; step < steps; step += 1) {
    const first = 1 + step * each;
    const last = Math.min(shown, first + each);
    const plan = stillPlan(model, order, {
      parts: last,
      focus: Array.from({ length: last - first }, (_, at) => first + at + 1),
      // The camera of the animation is its own: only the ways count (each).
      look: null,
      pose,
      apart: false,
      lift: true,
      each: true,
    });
    for (let frame = 1; frame <= per; frame += 1) {
      made.push({
        shown: plan.shown,
        moves: between(plan.moves, frame / per),
        yaw,
        pitch,
      });
    }
  }
  // The piece whole for the frames left, so that a video keeps its seconds.
  const hold = Math.max(1, frames - lead - steps * per);
  for (let frame = 0; frame < hold; frame += 1) {
    made.push(still(shown));
  }
  return made;
}

/**
 * The plan of a product picture or an animation of the model: its frames, each with
 * the parts that show and where, and the camera, how long each shows, the floor and
 * the middle of the piece. `order` is the order of the parts, as stillOrder gives it.
 */
export function productPlan(
  model: SolidModel,
  order: readonly string[],
  ask: ProductAsk,
): ProductPlan {
  const count = Math.min(ask.parts ?? order.length, order.length);
  const shownIds = order.slice(0, count);
  const angles = productAngles(ask);
  const byId = new Map(model.parts.map((part) => [part.id, part]));
  const boxes = shownIds.map((id) =>
    partBox(byId.get(id) as SolidModel["parts"][number], model.thickness),
  );
  const whole = unionOf(boxes);
  const target = whole.min.map(
    (value, axis) => (value + (whole.max[axis] as number)) / 2,
  ) as unknown as Vector;
  // Apart, each part the way that it comes off, as the exploded view of a guide.
  const moves = ask.apart
    ? stillPlan(model, order, {
        parts: count,
        focus: [],
        look: null,
        pose: ask.pose,
        apart: true,
        lift: false,
      }).moves
    : {};
  const base = {
    pose: ask.pose,
    // Under the parts where they lie and where they show, as one that comes off downward.
    floor: Math.min(
      whole.min[2],
      ...boxes.map(
        (box, at) =>
          (box.min[2] as number) +
          ((moves[shownIds[at] as string] ?? [0, 0, 0])[2] as number),
      ),
    ),
    target,
    radius: radiusOf(whole),
  };
  if (ask.motion === "still") {
    return {
      ...base,
      frames: [{ shown: shownIds, moves, yaw: angles[0], pitch: angles[1] }],
      delay: 0,
      turning: false,
    };
  }
  const { frames, seconds } = timing(ask, count);
  const delay = Math.round((seconds * 1000) / frames);
  if (ask.motion === "assembly") {
    const made = assemblyFrames(model, order, count, frames, angles, ask.pose);
    return {
      ...base,
      frames: made,
      delay: Math.round((seconds * 1000) / made.length),
      turning: false,
    };
  }
  return {
    ...base,
    frames: Array.from({ length: frames }, (_, at) => ({
      shown: shownIds,
      moves,
      // Once round, the last frame just before the first, so that the GIF loops smoothly.
      yaw: angles[0] + (2 * Math.PI * at) / frames,
      pitch: angles[1],
    })),
    delay,
    turning: true,
  };
}

/**
 * How the surface of a material takes the light: wood and other matte sheets diffuse,
 * acrylic with a gloss, anodised aluminium as a metal.
 */
export type ProductFinish = "wood" | "matte" | "gloss" | "metal";

/** The colours and the finish of a piece made of its material, for the window to draw. */
export interface ProductLook {
  /** The sheet, and the grain of wood across it; null where it has none. */
  readonly wood: string;
  readonly grain: string | null;
  /** The colour of an engraved picture at its darkest, burnt into the material. */
  readonly burn: string;
  /** The walls of the parts, as the laser burns them where it cuts; the material itself where none cuts it, as slate. */
  readonly edge: string;
  readonly finish: ProductFinish;
  /** Whether one sees through the sheet, as through clear acrylic; what is engraved on it is frosted. */
  readonly clear: boolean;
  /** The pictures on the faces that the laser engraves, which show burnt in, by their ids; the others are printed in their colours. */
  readonly burnt: readonly Id[];
}

/** The processes that engrave: a laser burns them into the material, an ink prints them in their colours. */
const ENGRAVING: readonly Process[] = ["engrave-vector", "engrave-raster"];

/**
 * What a machine makes of the marks of a design: those that a laser burns into the
 * material, by their ids with their process, and the pictures to score, of which no
 * machine makes anything. The others are printed in their colours: those of a process
 * that prints, and what the O1 prints of an engraving, or the C1 where the tool of the
 * layer is its ink, each by the machine of its plate.
 */
interface MadeMarks {
  readonly burnt: ReadonlyMap<Id, Process>;
  readonly unmade: ReadonlySet<Id>;
}

/** What a machine makes of the marks of a design, by the design. */
const madeMarks = new WeakMap<Document, MadeMarks>();

function marksOf(document: Document): MadeMarks {
  const known = madeMarks.get(document);
  if (known) {
    return known;
  }
  const layers = layerOfObjects(document);
  const burnt = new Map<Id, Process>();
  const unmade = new Set<Id>();
  for (let plate = 0; plate < platesOf(document); plate += 1) {
    const { machine } = plateArtboard(document, plate);
    for (const id of plateObjects(document, plate)) {
      const object = document.objects[id] as DrawObject;
      const layer = layers.get(id) as Layer;
      const process = object.process ?? layer.process;
      if (process === "score") {
        if (object.kind === "image") {
          unmade.add(id);
        } else {
          burnt.set(id, process);
        }
      } else if (
        ENGRAVING.includes(process) &&
        !isO1(machine) &&
        !(machine === "c1" && c1ToolOf({ ...layer, process }) === "print")
      ) {
        burnt.set(id, process);
      }
    }
  }
  const made = { burnt, unmade };
  madeMarks.set(document, made);
  return made;
}

/** The materials that shine, and those that are metal, by their looks; those with a grain are wood, the others matte. */
const FINISH_OF: Readonly<Record<string, ProductFinish>> = {
  "acrylic-3": "gloss",
  glass: "gloss",
  "anodised-aluminium": "metal",
  brass: "metal",
  steel: "metal",
};

/** The finish of a material by its look. */
function finishOf(material: MaterialLook): ProductFinish {
  return material.grain !== null
    ? "wood"
    : (FINISH_OF[material.material] ?? "matte");
}

/**
 * The look of the piece made of the material of the design, as Promptline knows the
 * colour of each material, one of the user's own by its name (birch plywood where it
 * knows none), as the view as lasered of render_preview shows it.
 */
export function productLook(document: Document): ProductLook {
  const material = documentLook(document);
  const layers = layerOfObjects(document);
  const finish = finishOf(material);
  return {
    wood: material.sheet,
    grain: material.grain,
    burn: material.engrave,
    // The edge of an acrylic comes off the laser clear, that of the others dark with soot.
    edge: UNCUT.has(material.material)
      ? material.sheet
      : finish === "gloss"
        ? material.cut
        : mixColour(material.cut, material.engrave, 0.45),
    finish,
    clear: seeThrough(document),
    burnt: [...marksOf(document).burnt.keys()].filter(
      (id) => document.objects[id]?.kind === "image" && layers.get(id)?.visible,
    ),
  };
}

/** How much of a clear sheet one sees, as its opacity from above, and its edge, which gathers the light. */
export const CLEAR_SHEET = 0.24;
export const CLEAR_EDGE = 0.6;

/** A colour as #rrggbb as CSS writes it with an opacity, as the ground of the marks on a clear sheet. */
export function withOpacity(color: string, opacity: number): string {
  const value = Number.parseInt(color.slice(1), 16);
  return `rgba(${value >> 16}, ${(value >> 8) & 255}, ${value & 255}, ${opacity})`;
}

/** The colour of the burn of a picture that a laser engraves into the material; undefined for one that is printed. */
export function burnOf(document: Document, id: Id): string | undefined {
  return marksOf(document).burnt.has(id)
    ? documentLook(document).engrave
    : undefined;
}

/** How bright each channel of a colour is to the eye, as shares of white. */
const LUMA = [0.2126, 0.7152, 0.0722] as const;

/**
 * Burns a picture into the material, its pixels as RGBA in place: each in the colour of
 * the burn, as opaque as it is dark, so that its light leaves the material, whether the
 * laser darkens it, as wood, or lightens it, as slate, and what is clear stays clear.
 */
export function burnIn(
  pixels: Uint8Array | Uint8ClampedArray,
  burn: string,
): void {
  const colour = Number.parseInt(burn.slice(1), 16);
  const [red, green, blue] = [colour >> 16, (colour >> 8) & 255, colour & 255];
  for (let at = 0; at < pixels.length; at += 4) {
    const light =
      (pixels[at] as number) * LUMA[0] +
      (pixels[at + 1] as number) * LUMA[1] +
      (pixels[at + 2] as number) * LUMA[2];
    pixels[at] = red;
    pixels[at + 1] = green;
    pixels[at + 2] = blue;
    pixels[at + 3] = Math.round((pixels[at + 3] as number) * (1 - light / 255));
  }
}

/**
 * The design burnt, by the design and the look that it was burnt with: the same design
 * gives the same one, so that the model of each picture of a turn keeps what it worked
 * out for the faces of the one before.
 */
const burntDocuments = new WeakMap<
  Document,
  { readonly look: MaterialLook; readonly made: Document }
>();

/** The designs burnt already: burnt again, a grey would come out lighter. */
const burntOnce = new WeakSet<Document>();

/**
 * The design with what the laser burns into the material in the colours of the burn,
 * as the view as lasered shows it, so that the faces of the model show its engravings
 * and scores burnt in; what is printed keeps its colours, and the pictures stay as
 * they are, which the window burns in by the look. A design burnt already stays as it is.
 * A picture to score, of which no
 * machine makes anything, is none of its marks. In the look of its material unless
 * another is given, such as that of the mug that the design goes round.
 */
export function productDocument(
  document: Document,
  material: MaterialLook = documentLook(document),
): Document {
  if (burntOnce.has(document)) {
    return document;
  }
  const known = burntDocuments.get(document);
  if (known?.look === material) {
    return known.made;
  }
  const { burnt, unmade } = marksOf(document);
  const changed: Record<Id, DrawObject> = {};
  for (const id of unmade) {
    const object = document.objects[id] as DrawObject;
    changed[id] = { ...object, process: "none" };
  }
  for (const [id, process] of burnt) {
    const object = document.objects[id] as DrawObject;
    const looked =
      object.kind === "image" ? null : lookedObject(object, process, material);
    if (looked) {
      changed[id] = looked;
    }
  }
  const made =
    Object.keys(changed).length > 0
      ? { ...document, objects: { ...document.objects, ...changed } }
      : document;
  burntDocuments.set(document, { look: material, made });
  if (made !== document) {
    burntOnce.add(made);
  }
  return made;
}

/** How many mm the tile of the grain spans, and its pixels on each side. */
export const GRAIN_MM = 128;
export const GRAIN_PIXELS = 1024;

/** A small generator of numbers from a seed of 1 or more, the same each time. */
function generator(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 16_807) % 2_147_483_647;
    return state / 2_147_483_647;
  };
}

/**
 * The grain of wood as a tile that repeats on every side, its pixels as RGBA: white
 * where the wood is its own colour, toward the colour of the grain over it in the fine
 * lines along x, the way of the plate, and in the wider bands between them, so that it
 * multiplies the colour of the wood. The same for the same colours and size.
 */
export function grainTile(
  wood: string,
  grain: string,
  size: number = GRAIN_PIXELS,
): Uint8ClampedArray {
  const channel = (color: string, at: number) =>
    Number.parseInt(color.slice(1 + at * 2, 3 + at * 2), 16);
  // How dark the grain is against the wood in each channel, as a share of white.
  const depth = [0, 1, 2].map(
    (at) =>
      1 - Math.min(1, channel(grain, at) / Math.max(1, channel(wood, at))),
  ) as [number, number, number];
  const random = generator(9_973);
  // Waves whose numbers of periods across the tile are whole, so that it repeats.
  const bands = Array.from({ length: 5 }, (_, at) => ({
    periods: [5, 9, 14, 23, 37][at] as number,
    phase: random() * Math.PI * 2,
    weight: [0.35, 0.25, 0.18, 0.12, 0.1][at] as number,
  }));
  const bends = Array.from({ length: 3 }, (_, at) => ({
    across: [1, 2, 3][at] as number,
    phase: random() * Math.PI * 2,
    swing: [0.018, 0.008, 0.004][at] as number,
  }));
  // A fibre of its own in each row, changing slowly along it.
  const fibres = Array.from({ length: size }, () => ({
    dark: random(),
    phase: random() * Math.PI * 2,
  }));
  const pixels = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      let v = y / size;
      for (const bend of bends) {
        v += bend.swing * Math.sin(2 * Math.PI * bend.across * u + bend.phase);
      }
      let band = 0;
      for (const wave of bands) {
        band +=
          wave.weight *
          (0.5 + 0.5 * Math.sin(2 * Math.PI * wave.periods * v + wave.phase));
      }
      // Sharp lines where the bands peak, as the late wood of each year.
      const line = band ** 6;
      const row = ((Math.floor(v * size) % size) + size) % size;
      const fibre = fibres[row] as { dark: number; phase: number };
      const strand =
        fibre.dark *
        (0.75 + 0.25 * Math.sin(2 * Math.PI * 2 * u + fibre.phase));
      const amount =
        Math.min(1, 0.5 * band + 1.6 * line + 0.22 * strand) * 0.85;
      const at = (y * size + x) * 4;
      pixels[at] = 255 * (1 - amount * depth[0]);
      pixels[at + 1] = 255 * (1 - amount * depth[1]);
      pixels[at + 2] = 255 * (1 - amount * depth[2]);
      pixels[at + 3] = 255;
    }
  }
  return pixels;
}

/** Where the grain of a part starts in its tile, as a share of it on each side, so that parts don't look cut from one spot. */
export function grainOffset(id: string): readonly [number, number] {
  let hash = 2_166_136_261;
  for (const char of id) {
    hash = Math.imul(hash ^ (char.codePointAt(0) as number), 16_777_619) >>> 0;
  }
  return [(hash % 1000) / 1000, ((hash >>> 10) % 1000) / 1000];
}

/** The name of the file of a product picture or an animation, from its title. */
export function productFileName(title: string, format: ProductFormat): string {
  const name =
    title.replace(/[\\/:*?"<>|\p{Cc}]+/gu, "_").trim() || "Promptline";
  return `${name.slice(0, 80)}.${ENDINGS[format]}`;
}

/** What the page draws: what stands before the camera, the plan, the background, the format and the size. */
export interface ProductRequest {
  readonly scene: ProductScene;
  readonly plan: ProductPlan;
  readonly background: ProductBackground;
  readonly format: ProductFormat;
  readonly width: number;
  readonly height: number;
  /** Which request the frames of a GIF belong to, as the page sends them one by one. */
  readonly ticket: number;
}
