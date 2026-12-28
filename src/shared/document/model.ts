/**
 * The document of Promptline: layers of objects, every length in millimetres, as
 * docs/decisions/0007-the-document-measures-in-millimetres-and-knows-its-machine.md
 * decides. A document is a plain value that never changes: an operation of
 * operations.ts makes a new one.
 */

import type { Box3, SolidNode } from "../crystal/solid.ts";
import type { Refusal } from "../refusal.ts";
import type { Assembly } from "./assembly.ts";
import { type Bed, movedBed } from "./bed.ts";
import type { BoxSize } from "./box.ts";
import {
  type C1Settings,
  c1Problem,
  IRON_ON_MATERIALS,
  type IronOnMaterial,
} from "./c1-tools.ts";
import { type Code, codeProblem } from "./code-spec.ts";
import { constraintsProblem, type SideConstraint } from "./constraints.ts";
import { crystalProblem, lookProblem, modelProblem } from "./crystal.ts";
import { type CupEnd, type CupGrip, cupProblem } from "./cup.ts";
import { type Raster, rasterProblem } from "./dither.ts";
import type { DocumentBlank } from "./document-blank.ts";
import type { DocumentStock } from "./document-stock.ts";
import type { Folding } from "./folding.ts";
import { type Generator, generatorProblem } from "./generator.ts";
import { type Gradient, gradientProblem } from "./gradient.ts";
import type { InlayPart } from "./inlay-part.ts";
import type { Jig } from "./jig-shape.ts";
import { type Lettering, letteringProblem } from "./lettering.ts";
import type { Topper } from "./letters.ts";
import { MACHINES, machineIdProblem } from "./machines.ts";
import type { MaterialTest } from "./material-test.ts";
import {
  isModule,
  type Laser,
  type LaserModule,
  laserProblem,
} from "./materials.ts";
import type { Mechanism } from "./mechanism.ts";
import { goneIds } from "./named-ids.ts";
import { type PrintPasses, printPassesProblem } from "./print-passes.ts";
import type { PieceOf } from "./split-piece.ts";
import { type Tabs, tabsProblem } from "./tabs.ts";
import { layoutProblem, type TextAlign } from "./text.ts";
import { isVouched } from "./vouched.ts";
import type { Weeding } from "./weeding.ts";

/**
 * The version of the format of a document, which the project file names: 3 since the
 * file keeps each picture as an entry of its own (decision record 0548), 2 since the
 * plates lie in rows of PLATE_COLUMNS, 1 while they lay side by side in one row.
 */
export const FORMAT_VERSION = 3;

/** An id of a layer or an object, unique within its document. */
export type Id = string;

/**
 * An affine transform in mm, as [a, b, c, d, e, f] of the matrix
 * | a c e |
 * | b d f |
 * which SVG and CanvasKit take as well.
 */
export type Matrix = readonly [number, number, number, number, number, number];

export const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

/**
 * What a machine does with a layer or an object: the "operation" of the concept,
 * which the code calls a process, so as not to mix it up with the operations that
 * change a document.
 */
export const PROCESSES = [
  "cut",
  "score",
  "engrave-vector",
  "engrave-raster",
  "print-and-cut",
  "none",
] as const;
export type Process = (typeof PROCESSES)[number];

/** How an object is painted; colours as #rrggbb, the width of the stroke in mm. */
export interface Style {
  /** The colour of the fill; with a gradient, the colour of its first stop. */
  readonly fill: string | null;
  readonly stroke: string | null;
  readonly strokeWidth: number;
  /** A gradient that fills the shape instead of its colour. */
  readonly gradient?: Gradient | null;
}

interface Common {
  readonly id: Id;
  readonly name: string;
  readonly transform: Matrix;
  readonly style: Style;
  /** The process of the object where it differs from that of its layer. */
  readonly process: Process | null;
  /** The group that the object belongs to, which the canvas selects as one. */
  readonly group?: Id | null;
  /** Whether the canvas leaves the object alone: no click selects or moves it. */
  readonly locked?: boolean;
  /**
   * Whether the object only helps to draw, such as a line to measure from or a circle
   * that a text takes its radius from: it stays in the project, but no export to
   * another format, no length of the cuts and no check of the fabrication takes it.
   */
  readonly helper?: boolean;
  /**
   * Whether the object keeps an area of the material free, as isReserved says: a helper
   * that the check and the nesting treat as taken, such as a clamp or a placeholder.
   */
  readonly reserved?: boolean | undefined;
  /**
   * Whether trace_blank or the window's Trace blank made the object from the rim of a
   * blank on a scan of the O1's board or the C1's mat, so that it follows the blank
   * exactly; an outline drawn by hand on a scan has none.
   */
  readonly traced?: boolean | undefined;
  /** Gaps in the cut of its closed outlines, which keep it in the material. */
  readonly tabs?: Tabs | undefined;
  /** How the object becomes points inside a crystal, where the artboard is one; flat in its middle where none. */
  readonly crystal?: CrystalLook | undefined;
  /** The formulas of its fields, by the key of the field, without their =. */
  readonly formulas?: Readonly<Record<string, string>>;
  /** A side of a path whose point the object keeps its centre on, as the history moves it. */
  readonly follows?: Follow | undefined;
  /** Another object whose centre the object keeps its centre on, as the history moves it. */
  readonly centres?: Centre | undefined;
  /**
   * The variant of a design that the object is a draft of, A on the artboard and B and C
   * beside it, until the user picks one; none for an object of the design itself.
   */
  readonly variant?: "A" | "B" | "C" | undefined;
}

/** A point on a side of a path: the path, the point where the side starts, and a share of its length. */
export interface Follow {
  readonly id: Id;
  readonly side: number;
  /** From 0 at the start of the side to 1 at its end. */
  readonly at: number;
  /**
   * How far from the side, in mm across it: to the right of the way from the point
   * `side` to the next as the screen shows it where positive, which is inside a path
   * drawn clockwise, as a rectangle is; on the side where none.
   */
  readonly offset?: number;
  /**
   * The angle in degrees between the object and the way of the side, which it keeps
   * when the side turns, such as a slot that stays across the edge of a panel; one
   * without keeps its own angle.
   */
  readonly turn?: number;
}

/**
 * The relation of an object that keeps its centre on the centre of another, such as a
 * text in the middle of a plaque, at a distance from it on the artboard.
 */
export interface Centre {
  readonly id: Id;
  /** How far right of the other centre, in mm; on it where none. */
  readonly dx?: number;
  /** How far below the other centre, in mm; on it where none. */
  readonly dy?: number;
}

/**
 * The farthest an object keeps its centre from the centre of another, in mm each way:
 * farther than two plates of a drawing lie apart, so that either may go onto any plate.
 */
export const MAX_CENTRE_DISTANCE = 10_000;

/** The farthest an object keeps from the side that it follows, in mm either way, as far for the same reason. */
export const MAX_FOLLOW_OFFSET = MAX_CENTRE_DISTANCE;

/** Why a relation to the centre of another object is wrong, or null for one that is right. */
export function centreProblem(centres: unknown, self: Id): string | null {
  const raw = (centres ?? {}) as Record<string, unknown>;
  const near = (value: unknown) =>
    value === undefined ||
    (typeof value === "number" && Math.abs(value) <= MAX_CENTRE_DISTANCE);
  return typeof raw.id === "string" &&
    raw.id !== self &&
    near(raw.dx) &&
    near(raw.dy)
    ? null
    : `it names another object, and a distance from its centre of at most ${MAX_CENTRE_DISTANCE} mm each way`;
}

/** Why a relation to a side is wrong, or null for one that is right. */
export function followProblem(follows: unknown, self: Id): string | null {
  const raw = (follows ?? {}) as Record<string, unknown>;
  return typeof raw.id === "string" &&
    raw.id !== self &&
    Number.isInteger(raw.side) &&
    (raw.side as number) >= 0 &&
    typeof raw.at === "number" &&
    raw.at >= 0 &&
    raw.at <= 1 &&
    (raw.offset === undefined ||
      (typeof raw.offset === "number" &&
        Math.abs(raw.offset) <= MAX_FOLLOW_OFFSET)) &&
    (raw.turn === undefined ||
      (typeof raw.turn === "number" && Math.abs(raw.turn) <= 360))
    ? null
    : `it names another path, a point where a side starts, a share of its length from 0 to 1, a distance from the side of at most ${MAX_FOLLOW_OFFSET} mm, and an angle to it of at most 360°`;
}

/** A named parameter of the document, whose expression formulas refer to. */
export interface Parameter {
  readonly name: string;
  /** A number, or a formula of other parameters, without its =. */
  readonly expression: string;
  readonly description?: string;
}

/** A group of objects, with a name of its own, which its objects name by its id. */
export interface Group {
  readonly id: Id;
  readonly name: string;
  /** The numbers of a box with finger joints whose panels the group holds. */
  readonly box?: BoxSize;
  /** The numbers of a cake topper whose outline the group holds. */
  readonly topper?: Topper;
  /** The objects whose size the dimension lines of the group show. */
  readonly measures?: readonly Id[];
  /** The margin and the lines of the frame and the lines that weed a design of vinyl. */
  readonly weeding?: Weeding;
  /** The numbers of a folding box, card or envelope whose outline and folds the group holds. */
  readonly folding?: Folding;
  /** The material test that the group is: a grid of values or a kerf test, and its material. */
  readonly test?: MaterialTest;
  /** The pocket or the insert of an inlay that the group holds, whose outline makes up for its kerf. */
  readonly inlay?: InlayPart;
  /** The numbers of a hinge, a latch or a number lock whose parts the group holds. */
  readonly mechanism?: Mechanism;
  /** The jig for a series of blanks whose outline, pockets and corner stop the group holds. */
  readonly jig?: Jig;
  /** The part that was split into pieces that join, one of which the group holds. */
  readonly piece?: PieceOf;
  /**
   * The design that the group's alignment marks frame, where it holds the three marks
   * that the O1 prints for the X1 or the C1 to find, which then lays its cut onto the
   * print (align-marks.ts).
   */
  readonly marks?: AlignMarks;
}

/** What alignment marks frame: the objects that the O1 prints and the lines cut after it. */
export interface AlignMarks {
  readonly frames: readonly Id[];
}

/** The most objects that alignment marks frame: more than a large drawing has on a plate. */
export const MAX_FRAMED = 100_000;

/** Why what alignment marks frame is wrong, or null for one that is right. */
export function alignMarksProblem(marks: unknown): string | null {
  const frames = ((marks ?? {}) as Record<string, unknown>).frames;
  return Array.isArray(frames) &&
    frames.length <= MAX_FRAMED &&
    frames.every((id) => typeof id === "string" && id.length > 0)
    ? null
    : `it is the list of at most ${MAX_FRAMED} objects that the marks frame`;
}

export interface Rect extends Common {
  readonly kind: "rect";
  readonly width: number;
  readonly height: number;
  readonly cornerRadius: number;
}

export interface Ellipse extends Common {
  readonly kind: "ellipse";
  readonly radiusX: number;
  readonly radiusY: number;
}

export interface Path extends Common {
  readonly kind: "path";
  /** The data of the path as in SVG, in mm. */
  readonly d: string;
  /** The parametric shape that the path is drawn from, such as a polygon. */
  readonly generator?: Generator;
  /** Sides kept horizontal, vertical or of a length as its points move. */
  readonly constraints?: readonly SideConstraint[] | undefined;
  /** The QR code or barcode that the path draws, which the sheet of codes opens again. */
  readonly code?: Code | undefined;
  /** The name within its outline that another can take the place of. */
  readonly lettering?: Lettering | undefined;
}

export interface Text extends Common {
  readonly kind: "text";
  readonly text: string;
  readonly fontFamily: string;
  /** The size of the font in mm. */
  readonly fontSize: number;
  /** The outline of the text as path data in mm, which the font gave it; none before. */
  readonly d?: string;
  /** The space added between letters in mm, the distance of the lines, and their side. */
  readonly letterSpacing?: number;
  readonly lineHeight?: number;
  readonly align?: TextAlign;
  /** The radius of the circle that the text runs along, as its layout says. */
  readonly arc?: number;
  /** The curve that the text runs along instead, as the history keeps it on it. */
  readonly along?: Along | undefined;
  /** The object whose radius the arc of the text takes, as the history keeps it. */
  readonly arcFrom?: ArcFrom | undefined;
}

/**
 * The relation of a text that bends by the radius of another object where it stands:
 * a circle or an ellipse by its radius, a path by the circle through its start, its
 * middle and its end.
 */
export interface ArcFrom {
  readonly id: Id;
  /** How much more the radius of the text is, in mm, as for a text outside a circle. */
  readonly offset?: number;
  /** Whether the text bends down, along the bottom of its circle. */
  readonly down?: boolean;
}

/** Why the object whose radius a text takes is wrong, or null for one that is right. */
export function arcFromProblem(arcFrom: unknown, self: Id): string | null {
  const raw = (arcFrom ?? {}) as Record<string, unknown>;
  return typeof raw.id === "string" &&
    raw.id !== self &&
    (raw.offset === undefined ||
      (typeof raw.offset === "number" && Math.abs(raw.offset) <= 1000)) &&
    (raw.down === undefined || typeof raw.down === "boolean")
    ? null
    : "it names another circle, ellipse or path, a distance of at most 1000 mm, and whether the text bends down";
}

/**
 * The relation of a text that runs along another path, rectangle or ellipse: its
 * letters stand on it, its middle at a share of its length, and it follows it.
 */
export interface Along {
  readonly id: Id;
  /** Where the middle of the text is, from 0 at the start of the curve to 1 at its end; 0.5 unless given. */
  readonly at?: number;
  /** How far above the curve the letters stand, in mm; on it where none. */
  readonly offset?: number;
  /** Whether the text runs the other way round, as along the bottom of a circle. */
  readonly flip?: boolean;
}

/** Why the curve of a text is wrong, or null for one that is right. */
export function alongProblem(along: unknown, self: Id): string | null {
  const raw = (along ?? {}) as Record<string, unknown>;
  return typeof raw.id === "string" &&
    raw.id !== self &&
    (raw.at === undefined ||
      (typeof raw.at === "number" && raw.at >= 0 && raw.at <= 1)) &&
    (raw.offset === undefined ||
      (typeof raw.offset === "number" && Math.abs(raw.offset) <= 1000)) &&
    (raw.flip === undefined || typeof raw.flip === "boolean")
    ? null
    : "it names another path, rectangle or ellipse, a share of its length from 0 to 1, a distance from it of at most 1000 mm, and whether it runs the other way round";
}

/** A picture, such as a photo to engrave, from its top left corner, in its size in mm. */
export interface Picture extends Common {
  readonly kind: "image";
  readonly width: number;
  readonly height: number;
  /** The picture as a data URL of PNG or JPEG, as the canvas draws and the export writes it. */
  readonly src: string;
  /** The picture as it came, where `src` is its engraving. */
  readonly original?: string;
  /**
   * The picture as it came, before it was brought to 500 pixels per inch of its size:
   * a picture with it keeps that density, made again from it whenever its size
   * changes, never from an earlier resample. Generated pictures have it, and photos
   * that the user brought to 500 pixels per inch.
   */
  readonly unscaled?: string;
  /** How the picture is engraved, where it is. */
  readonly raster?: Raster;
  /** What a picture made by a provider of pictures was asked for, and by which. */
  readonly generated?: Generated;
  /** Where the picture is a depth map: the picture that it was made from, and how. */
  readonly depth?: DepthOf;
  /**
   * The part or the shape whose outline the picture is cut to, by the id that
   * list_parts gives or the id of the object, as put_picture_on_part cut it: clear
   * outside it, so that nothing of it reaches the parts beside it.
   */
  readonly clip?: string;
  /**
   * The prints of the picture on the O1, each on the same object at the same place,
   * with its ink and its mask (print-passes.ts); one print of colour on white without.
   */
  readonly passes?: PrintPasses;
  /**
   * How far in mm its edge pixels reach beyond what it showed, carried outward so that
   * its print reaches beyond the line that cuts it (bleed.ts).
   */
  readonly bleed?: number;
  /**
   * Whether the picture goes all the way round a cup, its right end going on at its left
   * one: what makes its pixels anew for the print or the engraving then works round and
   * round, and the export leaves it as wide as it is, so that its ends stay joined
   * (shared/wrap).
   */
  readonly wraps?: true;
  /**
   * Where the picture is the front of a model of 3D for a crystal (crystal/model3d.ts):
   * the model, which the crystal takes in place of the picture's pixels.
   */
  readonly model?: ModelOf;
}

/**
 * A model of 3D: a mesh as a GLB, or a cloud of points as a PLY, in a data URL, or a
 * solid that the chat described, and how it is turned.
 */
export interface ModelOf {
  readonly src?: string;
  readonly solid?: SolidNode;
  /** The meshes that the solid joins, by their number, each a GLB in a data URL. */
  readonly meshes?: readonly string[];
  /** The name of the file that it came from. */
  readonly file?: string;
  /** How it is turned round its middle, in degrees round x, then y, then z. */
  readonly turn?: readonly [number, number, number];
  /**
   * The box of what the solid fills as it lies, in its mm, which the frame of its
   * picture shows; a solid of an older drawing has none, and lies in its frame by the
   * looser box of its shapes, as it was made and engraved.
   */
  readonly box?: Box3;
}

/** The longest name of what a picture is cut to. */
export const MAX_CLIP = 200;

/** Why what a picture is cut to is wrong, or null for one that is right. */
export function clipProblem(clip: unknown): string | null {
  return typeof clip === "string" && clip.length > 0 && clip.length <= MAX_CLIP
    ? null
    : `it names a part or a shape in at most ${MAX_CLIP} characters`;
}

/**
 * Where a picture that the picture model drew from a picture of a part lies over that
 * part, in mm from the top left corner of the part's box: the margin round the part
 * that it drew too, and the size of the part's box when it was drawn, which says
 * whether the part is still the same.
 */
export interface Frame {
  /** The part, by the id that list_parts gives, or the object or group it shows. */
  readonly part: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly box: { readonly width: number; readonly height: number };
}

/** Why the frame of a picture is wrong, or null for one that is right. */
export function frameProblem(frame: unknown): string | null {
  const raw = (frame ?? {}) as Record<string, unknown>;
  const box = (raw.box ?? {}) as Record<string, unknown>;
  const length = (value: unknown, positive: boolean) =>
    typeof value === "number" &&
    Number.isFinite(value) &&
    Math.abs(value) <= 100_000 &&
    (!positive || value > 0);
  return clipProblem(raw.part) === null &&
    length(raw.x, false) &&
    length(raw.y, false) &&
    length(raw.width, true) &&
    length(raw.height, true) &&
    length(box.width, true) &&
    length(box.height, true)
    ? null
    : "it names a part, where the picture lies from the corner of its box and how large, and the size of that box, in mm";
}

/** How a depth map is made: here on the computer by Depth Anything, or by the picture model. */
export const DEPTH_METHODS = ["local", "picture-model"] as const;
export type DepthMethod = (typeof DEPTH_METHODS)[number];

/**
 * What a depth map was made from: the picture, how, and whether near is black, so that
 * it can be made again the other way.
 */
export interface DepthOf {
  readonly from: Id;
  readonly method: DepthMethod;
  /** Whether near is black and far white, the other way round from the usual. */
  readonly invert?: boolean;
}

/** Why what a depth map was made from is wrong, or null for one that is right. */
export function depthOfProblem(depth: unknown, self: Id): string | null {
  const raw = (depth ?? {}) as Record<string, unknown>;
  return typeof raw.from === "string" &&
    raw.from !== self &&
    DEPTH_METHODS.includes(raw.method as DepthMethod) &&
    (raw.invert === undefined || typeof raw.invert === "boolean")
    ? null
    : `it names another picture, how it was made (${DEPTH_METHODS.join(" or ")}) and whether it is inverted`;
}

/** The request of a generated picture: its prompt, and the provider and model that made it. */
export interface Generated {
  readonly prompt: string;
  /** The provider, such as chatgpt for Codex with the plan of the user, or openai. */
  readonly provider: string;
  readonly model?: string;
  /** Where it lies over the part that it was drawn from a picture of, if it was. */
  readonly frame?: Frame;
  /** The style of the list that it was made in, such as woodcut, where it was. */
  readonly style?: string;
  /** Whether it was made to go all the way round a cup, its ends joined. */
  readonly wraps?: true;
  /** What its request cost, in US dollars, where a key of the user's own paid for it. */
  readonly cost?: number;
}

/** Why the request of a generated picture is wrong, else null. */
export function generatedProblem(generated: unknown): string | null {
  const raw = (generated ?? {}) as Record<string, unknown>;
  return typeof raw.prompt === "string" &&
    raw.prompt.length <= 4000 &&
    typeof raw.provider === "string" &&
    /^[a-z0-9-]{1,40}$/.test(raw.provider) &&
    (raw.model === undefined ||
      (typeof raw.model === "string" && raw.model.length <= 80)) &&
    (raw.frame === undefined || frameProblem(raw.frame) === null) &&
    (raw.style === undefined ||
      (typeof raw.style === "string" && /^[a-z-]{1,20}$/.test(raw.style))) &&
    (raw.wraps === undefined || raw.wraps === true) &&
    (raw.cost === undefined ||
      (typeof raw.cost === "number" && raw.cost >= 0 && raw.cost <= 1000))
    ? null
    : "it has a prompt of at most 4000 characters, a provider such as chatgpt, a model of at most 80 characters, where it lies over its part, the name of its style, whether it goes all the way round a cup, and what it cost, from 0 to 1000 dollars";
}

/**
 * The style reference of a project: the first picture that the user chose of the
 * pictures of the chat, which later requests for pictures take as a reference of
 * their style, so that all sides of a box look alike, unless it is turned off.
 */
export interface StyleReference {
  /** The picture, small, as a data URL of PNG or JPEG. */
  readonly src: string;
  /** What it was asked for, where it was generated. */
  readonly prompt?: string;
  /** Whether new pictures leave it out, as the user or the agent turned it off. */
  readonly off?: true;
}

/** The longest data URL of a style reference, a picture of at most STYLE_PIXELS on its longer side. */
export const MAX_STYLE_URL = 600_000;

/** Why the style reference of a project is wrong, or null for one that is right. */
export function styleReferenceProblem(reference: unknown): string | null {
  const raw = (reference ?? {}) as Record<string, unknown>;
  return typeof raw.src === "string" &&
    raw.src.length <= MAX_STYLE_URL &&
    /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+=*$/.test(raw.src) &&
    (raw.prompt === undefined ||
      (typeof raw.prompt === "string" && raw.prompt.length <= 4000)) &&
    (raw.off === undefined || raw.off === true)
    ? null
    : `it is a picture as a data URL of PNG or JPEG of at most ${MAX_STYLE_URL} characters, the prompt that it was made from, and whether it is turned off`;
}

/**
 * A series on the O1's board as the drawing keeps it for its next round: the objects of
 * the design, its copies on the blanks, each with a key of what it shows (board-series.ts),
 * and the outline of the blank that the design itself lies on, where it lies on one, with
 * its holes, in mm on the canvas.
 */
export interface BoardSeries {
  readonly design: readonly Id[];
  readonly copies: Readonly<Record<Id, string>>;
  readonly blank?: readonly (readonly (readonly [number, number])[])[];
}

/** The most objects of a series, and the most points of the outline of its blank. */
export const MAX_SERIES = 100_000;

/** Why the series of a project is wrong, or null for one that is right. */
export function seriesProblem(series: unknown): string | null {
  const raw = (series ?? {}) as Record<string, unknown>;
  const copies = Object.values((raw.copies ?? { "": null }) as object);
  const loops = raw.blank === undefined ? [] : raw.blank;
  return Array.isArray(raw.design) &&
    raw.design.length <= MAX_SERIES &&
    raw.design.every((id) => typeof id === "string") &&
    copies.length <= MAX_SERIES &&
    copies.every((look) => typeof look === "string" && look.length <= 40) &&
    Array.isArray(loops) &&
    loops.every(Array.isArray) &&
    loops.flat().length <= MAX_SERIES &&
    loops
      .flat()
      .every(
        (point) =>
          Array.isArray(point) &&
          point.length === 2 &&
          point.every(Number.isFinite),
      )
    ? null
    : `it is the list of the objects of its design, its copies with what each shows, and the outline of a blank, of at most ${MAX_SERIES} each`;
}

export type DrawObject = Rect | Ellipse | Path | Text | Picture;
export type Kind = DrawObject["kind"];

export interface Layer {
  readonly id: Id;
  readonly name: string;
  readonly visible: boolean;
  readonly locked: boolean;
  readonly process: Process;
  /**
   * The width in mm that the laser burns away where it cuts this layer, which the
   * export of SVG and DXF makes up for; none unless given.
   */
  readonly kerf?: number | undefined;
  /** What the laser does on the layer: its power, its speed and how often it runs. */
  readonly laser?: Laser | undefined;
  /**
   * The module of the X1 that runs the layer, such as its diode of 20 W; as the
   * settings choose for its process unless given.
   */
  readonly module?: LaserModule | undefined;
  /**
   * How the knife of the C1 cuts on the layer: through a sticker only, its backing left
   * whole (kiss), or through both (through); as the material in xTool Studio says
   * unless given.
   */
  readonly cutMode?: CutMode | undefined;
  /**
   * The tool of the C1 that runs the layer and its values, such as the hot foil pen in
   * gold; the first tool of its process with xTool Studio's values unless given.
   */
  readonly c1?: C1Settings | undefined;
  /**
   * The material ironed onto fabric that the layer is cut or printed in: heat transfer
   * vinyl and transfer paper for light fabric leave for the C1 mirrored, as they are
   * laid face down; transfer paper for dark fabric as drawn. None unless given.
   */
  readonly ironOn?: IronOnMaterial | undefined;
  /**
   * Whether the layer is cut in vinyl, as make_vinyl makes it: it is PVC, which gives off
   * chlorine under a laser, so that the check never lets the X1 cut it unseen. Heat
   * transfer vinyl says so by ironOn.
   */
  readonly vinyl?: true | undefined;
  /** The objects of the layer, from the bottom to the top. */
  readonly objects: readonly Id[];
}

/** How the knife of the C1 cuts: through a sticker only, or through its backing too. */
export const CUT_MODES = ["kiss", "through"] as const;
export type CutMode = (typeof CUT_MODES)[number];

/** The widest kerf that a layer takes, in mm. */
export const MAX_KERF = 2;

/**
 * A cup that the O1 prints round or the X1 engraves round on its rotary attachment, as
 * the design stands on it: its diameter at the top of the artboard and at its bottom, in
 * mm, the same for a straight one, and the degrees round it that its handle takes, 0
 * without one; on the X1 also how the attachment holds it.
 */
export interface Cup {
  readonly top: number;
  readonly bottom: number;
  readonly handle: number;
  /** What holds it on the X1; none on the O1. */
  readonly grip?: CupGrip | undefined;
  /** Which end of it lies at the motor of the X1's attachment; none on the O1. */
  readonly motorEnd?: CupEnd | undefined;
}

/**
 * A block of crystal that the laser engraves inside, whose front face the artboard is,
 * as crystal.ts says: its shape, how deep it is, how far its points keep from its
 * faces and how far apart they lie, in mm.
 */
export interface Crystal {
  /** A cuboid where none; a heart whose front is a heart. */
  readonly shape?: "block" | "heart";
  readonly depth: number;
  readonly margin: number;
  /** The distance of the points side by side. */
  readonly pitch: number;
  /** The distance of the points in depth. */
  readonly layer: number;
}

/**
 * How an object becomes points inside a crystal, as crystal.ts says: flat at a depth,
 * extruded to a solid, a relief or a solid by the depth of a picture, each where and
 * how deep, in mm from the front face of the block.
 */
export interface CrystalLook {
  readonly form: "flat" | "extrude" | "relief" | "solid";
  /** The depth of its middle behind the front face; the middle of the block where none. */
  readonly z?: number;
  /** How deep it reaches: the thickness of an extrusion, the depth of a relief or a solid. */
  readonly depth?: number;
  /** Whether a solid shows only its surface, as where none, or is filled throughout. */
  readonly fill?: "shell" | "volume";
  /** Whether the dark of a picture becomes points rather than its light. */
  readonly invert?: boolean;
  /** Whether a picture takes points everywhere alike rather than by its light. */
  readonly even?: boolean;
  /** The share of its points that it keeps, from 0.05 to 1, to make it fainter. */
  readonly density?: number;
  /** How many layers a flat object takes, and how far apart they lie. */
  readonly layers?: number;
  readonly gap?: number;
  /** The nearness of a depth map under which a picture's pixels are background, left out. */
  readonly cut?: number;
}

export interface Artboard {
  readonly width: number;
  readonly height: number;
  /**
   * The machine whose working area the artboard is, by its id, such as x1; none for an
   * artboard of paper or of a size of the user's.
   */
  readonly machine?: string | undefined;
  /** The cup that the artboard is the surface of, unrolled, on a rotary attachment. */
  readonly cup?: Cup | undefined;
  /** The block of crystal that the artboard is the front face of, on the X1 that engraves inside it. */
  readonly crystal?: Crystal | undefined;
}

export interface Document {
  readonly version: typeof FORMAT_VERSION;
  readonly units: "mm";
  readonly artboard: Artboard;
  /** The layers, from the bottom to the top. */
  readonly layers: readonly Layer[];
  readonly objects: Readonly<Record<Id, DrawObject>>;
  /** The groups of objects; a document of an older Promptline has none. */
  readonly groups?: Readonly<Record<Id, Group>>;
  /** The parameters, by their names; a document of an older Promptline has none. */
  readonly parameters?: Readonly<Record<string, Parameter>>;
  /** The fonts that the user loaded, by their families, which the document keeps. */
  readonly fonts?: Readonly<Record<string, DocumentFont>>;
  /** The guides that the user dragged out of the rulers; a document of an older Promptline has none. */
  readonly guides?: readonly RulerGuide[];
  /** The bed of the laser as its camera saw it, and where material lies; none until a photo. */
  readonly bed?: Bed;
  /**
   * The material that the user chose for the drawing, by its id in the user's library
   * of materials and its name as it was then, so that a computer without it still says
   * which it was; none until one is chosen.
   */
  readonly material?: DocumentMaterial;
  /**
   * How many plates of the size of the artboard the drawing takes, side by side from the
   * artboard in rows of PLATE_COLUMNS (plateCorner): an object belongs to the plate that
   * it lies on, and the laser runs one plate after the other. One where it says none.
   */
  readonly plates?: number;
  /**
   * The names that the user or the agent gave the plates, to tell them apart, by the
   * plate counted from 0: "" for a plate without one, and none after the last that has
   * one. None where no plate has a name, as a document of an older Promptline.
   */
  readonly plateNames?: readonly string[];
  /**
   * The machine of each plate that is made on another machine than the artboard's, as
   * a project for the O1 and the X1 at once, by the plate counted from 0: the id of the
   * machine, one of PLATE_MACHINES, or "" for a plate made on the artboard's machine,
   * as the first always is; none after the last that has one. None where every plate
   * is made on the artboard's machine, as a document of an older Promptline.
   * docs/decisions/0476-each-plate-is-made-on-a-machine-of-its-own-and-turns-over-for-its-back-in-two-jobs.md
   */
  readonly plateMachines?: readonly string[];
  /**
   * The plates that hold the back of the plate before them, engraved after the
   * material is turned over; none where no plate has a back.
   * docs/decisions/0476-each-plate-is-made-on-a-machine-of-its-own-and-turns-over-for-its-back-in-two-jobs.md
   */
  readonly plateBacks?: readonly PlateBack[];
  /**
   * How a project made on several devices goes from one to the next: which device cuts
   * what the O1 printed on a plate, the mat of the C1, and how far the user got with
   * each step; none where nothing was chosen or done yet.
   * docs/decisions/0503-a-project-on-several-devices-goes-step-by-step.md
   */
  readonly workflow?: Workflow;
  /** What the check of the design keeps with it; a document of an older Promptline has none. */
  readonly check?: CheckMarks;
  /**
   * How the parts go together in 3D, as SolidCraft builds them; none until the chat or
   * the user places a part.
   */
  readonly assembly?: Assembly;
  /**
   * The picture whose style new pictures of the project take, the first one that the
   * user chose in the chat; none until then.
   */
  readonly styleReference?: StyleReference;
  /** The last series on the O1's board, for its next round; none until one was laid. */
  readonly series?: BoardSeries;
  /**
   * The blank that the drawing is for, as it was on the user's shelf when it was taken;
   * none for a drawing of no blank, as one of an older Promptline (document-blank.ts).
   */
  readonly blank?: DocumentBlank;
  /**
   * The sheet or the offcut of the user's stock that the parts are cut from; none for a
   * drawing that was laid onto none (document-stock.ts).
   */
  readonly stock?: DocumentStock;
}

/**
 * What the check of the design keeps with the drawing, by the keys of its findings, as
 * check.ts makes them: the findings that the user or the agent let stand, which the
 * check no longer lists, and those that came with a file or a template as it was put
 * in, which it lists as such and never gives the agent back by itself.
 */
export interface CheckMarks {
  readonly accepted?: readonly string[];
  readonly source?: readonly string[];
  /**
   * The places of the findings that the user or the agent let stand, each by its kind
   * and where it lay on the canvas in mm: a finding of that kind found again there,
   * within a tolerance, stands as well, though its objects are new, as a path drawn
   * again in the same place is.
   */
  readonly places?: readonly AcceptedPlace[];
}

/** Where a finding that stands lay: its kind and its place on the canvas, in mm. */
export interface AcceptedPlace {
  readonly kind: string;
  readonly x: number;
  readonly y: number;
}

/** The most keys that each list of the marks of the check keeps. */
export const MAX_CHECK_MARKS = 5000;

/** Why the marks of the check are wrong, or null for those that are right. */
export function checkMarksProblem(marks: unknown): string | null {
  const raw = (marks ?? {}) as Record<string, unknown>;
  const keys = (list: unknown) =>
    list === undefined ||
    (Array.isArray(list) &&
      list.length <= MAX_CHECK_MARKS &&
      list.every(
        (key) => typeof key === "string" && key.length > 0 && key.length <= 400,
      ));
  const places = (list: unknown) =>
    list === undefined ||
    (Array.isArray(list) &&
      list.length <= MAX_CHECK_MARKS &&
      list.every((place) => {
        const { kind, x, y } = (place ?? {}) as Record<string, unknown>;
        return (
          typeof kind === "string" &&
          kind.length > 0 &&
          kind.length <= 40 &&
          Number.isFinite(x) &&
          Number.isFinite(y)
        );
      }));
  return marks !== null &&
    typeof marks === "object" &&
    keys(raw.accepted) &&
    keys(raw.source) &&
    places(raw.places)
    ? null
    : `they are lists of at most ${MAX_CHECK_MARKS} keys of findings, accepted and source, and of places, each a kind with x and y`;
}

/**
 * Whether an object is a reserved area: an object with `reserved: true`, which is a
 * helper as well, so that no export, no length of the cuts and no job takes it. The
 * canvas shows it as a purple area, and on any layer, shown or hidden, it keeps the
 * place it covers free of what is made: the check finds any part that lies on it,
 * inside it, around it or nearer than the least gap, and the nesting lays no part
 * there. The place it covers is the inside of its closed outlines on the artboard
 * (reservedOutlines in check.ts gives them), the frame of a picture, or the line of an
 * open path.
 */
export function isReserved(object: DrawObject): boolean {
  return object.reserved === true && object.helper === true;
}

/** The material of a drawing: its id in the library, and its name when it was chosen. */
export interface DocumentMaterial {
  readonly id: string;
  readonly name: string;
}

/** Why the material of a document is wrong, or null for one that is right. */
export function documentMaterialProblem(material: unknown): string | null {
  const raw = (material ?? {}) as Record<string, unknown>;
  return typeof raw.id === "string" &&
    /^[a-z0-9][a-z0-9-]{0,63}$/.test(raw.id) &&
    typeof raw.name === "string" &&
    raw.name.trim() !== "" &&
    raw.name.length <= 80
    ? null
    : "it is the id of a material, of lower case letters, digits and dashes, and its name of 1 to 80 characters";
}

/** The most plates that a document lays out. */
export const MAX_PLATES = 50;

/**
 * The plates in a row on the canvas: the plates lie in rows of three, from the
 * artboard to the right and then on in the row under it, so that many plates still
 * show large enough beside each other, each with its whole name over it.
 */
export const PLATE_COLUMNS = 3;

/** The least space between two plates side by side, in mm. */
export const PLATE_SPACE = 20;

/** The size of a plate, which is that of the artboard, in mm. */
export interface PlateSize {
  readonly width: number;
  readonly height: number;
}

/** A length rounded to 5 mm, so that the plates lie on round places. */
function roundFive(length: number): number {
  return Math.round(length / 5) * 5;
}

/**
 * The space between plates, in mm: across, between two side by side, a tenth of the
 * width of a plate; down, between two rows, a fifth of its height, which holds the
 * names of the plates of the row below; each at least PLATE_SPACE, and twice that down.
 */
export function plateSpaces(size: PlateSize): {
  readonly across: number;
  readonly down: number;
} {
  return {
    across: Math.max(PLATE_SPACE, roundFive(size.width / 10)),
    down: Math.max(2 * PLATE_SPACE, roundFive(size.height / 5)),
  };
}

/** The left and top edge of a plate, counted from 0, on the canvas, in mm. */
export function plateCorner(
  size: PlateSize,
  at: number,
): readonly [number, number] {
  const { across, down } = plateSpaces(size);
  return [
    (at % PLATE_COLUMNS) * (size.width + across),
    Math.floor(at / PLATE_COLUMNS) * (size.height + down),
  ];
}

/** The size of the rows of plates together, from the left edge of the first to the right of the last, in mm. */
export function platesSize(size: PlateSize, plates: number): PlateSize {
  const { across, down } = plateSpaces(size);
  const columns = Math.min(plates, PLATE_COLUMNS);
  const rows = Math.ceil(plates / PLATE_COLUMNS);
  return {
    width: columns * (size.width + across) - across,
    height: rows * (size.height + down) - down,
  };
}

/**
 * The plate, counted from 0, that a place on the canvas lies on: each plate takes half
 * of the space around it, the plates at the edges everything beyond them, and the last
 * plate the empty places after it in its row.
 */
export function plateUnder(
  size: PlateSize,
  plates: number,
  x: number,
  y: number,
): number {
  const { across, down } = plateSpaces(size);
  const column = Math.floor((x + across / 2) / (size.width + across));
  const row = Math.floor((y + down / 2) / (size.height + down));
  const at =
    Math.min(Math.max(row, 0), Math.ceil(plates / PLATE_COLUMNS) - 1) *
      PLATE_COLUMNS +
    Math.min(Math.max(column, 0), Math.min(plates, PLATE_COLUMNS) - 1);
  return Math.min(at, plates - 1);
}

/** Why a number of plates is wrong, or null for one that is right. */
export function platesProblem(plates: unknown): string | null {
  return Number.isInteger(plates) &&
    (plates as number) >= 1 &&
    (plates as number) <= MAX_PLATES
    ? null
    : `they are a whole number from 1 to ${MAX_PLATES}`;
}

/** The most characters of the name of a plate. */
export const MAX_PLATE_NAME = 40;

/** Why the names of the plates are wrong, or null for names that are right. */
export function plateNamesProblem(names: unknown): string | null {
  return Array.isArray(names) &&
    names.length <= MAX_PLATES &&
    names.every(
      (name) =>
        typeof name === "string" &&
        name.length <= MAX_PLATE_NAME &&
        name === tidyPlateName(name),
    )
    ? null
    : `they are a list of at most ${MAX_PLATES} names of at most ${MAX_PLATE_NAME} characters on one line, "" for a plate without one`;
}

/**
 * A name for a plate as the plates keep it: on one line, spaces in a row as one and
 * none at its ends, at most MAX_PLATE_NAME characters, never half of an emoji; "" for
 * none.
 */
export function tidyPlateName(name: string): string {
  return name
    .replace(/[\p{Cc}\s]+/gu, " ")
    .trim()
    .slice(0, MAX_PLATE_NAME)
    .replace(/[\uD800-\uDBFF]$/, "")
    .trim();
}

/** The name of a plate, counted from 0; "" for a plate without one. */
export function plateNameOf(document: Document, at: number): string {
  return document.plateNames?.[at] ?? "";
}

/** How many plates the drawing takes: one where it says none. */
export function platesOf(document: Document): number {
  return document.plates ?? 1;
}

/**
 * The machines that a plate other than the first can be made on, each with its
 * working area: the X1, the C1 and the O1 on its large and its small board. The first
 * plate is the artboard, which any machine takes, the O1's rotary attachment too.
 */
export const PLATE_MACHINES = ["x1", "c1", "o1", "o1-small"] as const;

/** Why the machines of the plates are wrong, or null for those that are right. */
export function plateMachinesProblem(machines: unknown): string | null {
  return Array.isArray(machines) &&
    machines.length <= MAX_PLATES &&
    machines.every(
      (machine, at) =>
        machine === "" ||
        (at > 0 && (PLATE_MACHINES as readonly unknown[]).includes(machine)),
    )
    ? null
    : `they are a list of at most ${MAX_PLATES} machines, ${PLATE_MACHINES.join(", ")} or "" for the artboard's, the first always ""`;
}

/**
 * How the material turns over between the job of a plate's front and that of its back:
 * sideways, about the line from its top to its bottom through its middle, so that its
 * left and right swap; or upside-down, about the line across its middle, so that its
 * top and bottom swap.
 */
export const SIDE_FLIPS = ["sideways", "upside-down"] as const;
export type SideFlip = (typeof SIDE_FLIPS)[number];

/**
 * How the job of the back finds the material again: "jig", the job of the front cuts
 * the blank out of the sheet last, and the sheet, which stays where it lies, holds the
 * blank turned over in its hole; "frame", the job of the front scores a frame of four
 * corners round the blank onto what it lies on, such as cardboard, into which the
 * blank goes back turned over.
 */
export const SIDE_ALIGNS = ["jig", "frame"] as const;
export type SideAlign = (typeof SIDE_ALIGNS)[number];

/** The widest margin round what the front of a plate makes, in mm. */
export const MAX_BLANK_MARGIN = 50;

/**
 * A plate that holds the back of the plate before it: the front's job engraves and
 * scores the front and cuts the blank out or marks its frame, the material turns over
 * about the middle of the blank, and the back's job engraves the back as the plate of
 * the back shows it and cuts the front's parts, turned over too.
 */
export interface PlateBack {
  /** The plate of the back, counted from 0; its front is the plate before it. */
  readonly plate: number;
  readonly flip: SideFlip;
  readonly align: SideAlign;
  /**
   * The blank, in mm from the corner of the front's plate, where the user or the agent
   * gave it, as a piece of the material that lies there already; else the box of what
   * the front makes, with the margin round it.
   */
  readonly blank?: Blank | undefined;
  /** The margin round what the front makes, in mm, where no blank is given; 5 where none. */
  readonly margin?: number | undefined;
}

/** The blank of a plate of two sides, in mm: its top left corner and its size. */
export interface Blank {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Why the backs of the plates are wrong, or null for those that are right. */
export function plateBacksProblem(backs: unknown): string | null {
  if (!Array.isArray(backs) || backs.length > MAX_PLATES) {
    return `they are a list of at most ${MAX_PLATES} backs`;
  }
  const plates = new Set<number>();
  for (const raw of backs) {
    const back = (raw ?? {}) as Record<string, unknown>;
    const blank = (back.blank ?? {}) as Record<string, unknown>;
    const length = (value: unknown, positive: boolean) =>
      typeof value === "number" &&
      Number.isFinite(value) &&
      (positive ? value > 0 : true);
    if (
      !Number.isInteger(back.plate) ||
      (back.plate as number) < 1 ||
      (back.plate as number) >= MAX_PLATES ||
      plates.has(back.plate as number) ||
      plates.has((back.plate as number) - 1) ||
      plates.has((back.plate as number) + 1)
    ) {
      return "each is the plate of a back, counted from 0 and after its front, which is no back itself";
    }
    plates.add(back.plate as number);
    if (
      !(SIDE_FLIPS as readonly unknown[]).includes(back.flip) ||
      !(SIDE_ALIGNS as readonly unknown[]).includes(back.align)
    ) {
      return `each turns ${SIDE_FLIPS.join(" or ")} and finds the blank by a ${SIDE_ALIGNS.join(" or a ")}`;
    }
    if (
      back.blank !== undefined &&
      !(
        length(blank.x, false) &&
        length(blank.y, false) &&
        length(blank.width, true) &&
        length(blank.height, true)
      )
    ) {
      return "a blank is x, y, width and height in mm";
    }
    if (
      back.margin !== undefined &&
      !(
        typeof back.margin === "number" &&
        back.margin >= 0 &&
        back.margin <= MAX_BLANK_MARGIN
      )
    ) {
      return `a margin is 0 to ${MAX_BLANK_MARGIN} mm`;
    }
  }
  return null;
}

/** The devices that cut what the O1 printed on a plate: the X1 by its laser, the C1 by its blade. */
export const STEP_CUTTERS = ["x1", "c1"] as const;
export type StepCutter = (typeof STEP_CUTTERS)[number];

/**
 * The mats of the C1 that a print of the O1 is cut on, as xTool Studio names them: the
 * adhesive one of 12 inches, which holds material up to 3 mm, and the electrostatic one,
 * up to 2 mm.
 */
export const C1_MATS = ["adhesive-12", "electrostatic"] as const;
export type C1Mat = (typeof C1_MATS)[number];

/** How far the user got with a step of a project on several devices: opened in xTool Studio, or done. */
export const STEP_STATES = ["opened", "done"] as const;
export type StepState = "open" | (typeof STEP_STATES)[number];

/** The most steps whose state a project keeps. */
export const MAX_STEP_STATES = 400;

/** What the key of a step looks like: its plate, its device and, for a print of several, its pass. */
export const STEP_KEY = /^\d{1,2}:[a-z0-9-]{1,64}(?::\d{1,2})?$/;

/**
 * How a project made on several devices goes from one to the next, as the user chose
 * and got along: none of it changes what is made, only who makes it and when.
 */
export interface Workflow {
  /**
   * The device that cuts what the O1 printed on a plate, by the plate counted from 0:
   * "c1", or "" for the X1, which cuts unless told; none after the last that has one.
   */
  readonly cutters?: readonly string[];
  /** The mat of the C1 that it cuts on: the adhesive one of 12 inches unless given. */
  readonly mat?: C1Mat;
  /** How far the user got with each step, by its key; a step without one is open. */
  readonly states?: Readonly<Record<string, Exclude<StepState, "open">>>;
}

/** Why the workflow of a project is wrong, or null for one that is right. */
export function workflowProblem(workflow: unknown): string | null {
  const raw = (workflow ?? {}) as Record<string, unknown>;
  const states = (raw.states ?? {}) as Record<string, unknown>;
  const right =
    workflow !== null &&
    typeof workflow === "object" &&
    (raw.cutters === undefined ||
      (Array.isArray(raw.cutters) &&
        raw.cutters.length <= MAX_PLATES &&
        raw.cutters.every((cutter) => cutter === "" || cutter === "c1"))) &&
    (raw.mat === undefined ||
      (C1_MATS as readonly unknown[]).includes(raw.mat)) &&
    (raw.states === undefined ||
      (typeof raw.states === "object" &&
        raw.states !== null &&
        !Array.isArray(raw.states) &&
        Object.keys(states).length <= MAX_STEP_STATES &&
        Object.entries(states).every(
          ([key, state]) =>
            STEP_KEY.test(key) &&
            (STEP_STATES as readonly unknown[]).includes(state),
        )));
  return right
    ? null
    : `it has cutters, c1 or "" for the X1 by plate, a mat, ${C1_MATS.join(" or ")}, and states, ${STEP_STATES.join(" or ")} by the key of a step, at most ${MAX_STEP_STATES}`;
}

/** The back that a plate holds, counted from 0; undefined for a plate that is no back. */
export function backAt(document: Document, at: number): PlateBack | undefined {
  return document.plateBacks?.find((back) => back.plate === at);
}

/**
 * The plate, counted from 0, whose machine a plate is made on: a back is made on its
 * front's, as the material stays in the same machine.
 */
function machinePlate(document: Document, at: number): number {
  return backAt(document, at) ? at - 1 : at;
}

/**
 * The machine of xTool that a plate is made on by a choice of its own, by its id; ""
 * for one made on the artboard's, as the first plate always is.
 */
export function ownPlateMachine(document: Document, at: number): string {
  const from = machinePlate(document, at);
  return from === 0 ? "" : (document.plateMachines?.[from] ?? "");
}

/**
 * The artboard of a plate, counted from 0: the working area of its own machine, as the
 * job of the plate takes it, or the artboard where it is made on the artboard's.
 */
export function plateArtboard(document: Document, at: number): Artboard {
  const own = ownPlateMachine(document, at);
  const machine = own ? MACHINES.find((each) => each.id === own) : undefined;
  return machine
    ? { width: machine.width, height: machine.height, machine: machine.id }
    : document.artboard;
}

/** The size of the place of each plate, by the documents that it was worked out for. */
const slots = new WeakMap<Document, PlateSize>();

/**
 * The size of the place that each plate takes on the canvas: the artboard's, or where
 * a plate is made on a machine of another working area, the widest and the highest of
 * them all, so that each plate lies in a place of the same size and the plates keep
 * their rows.
 */
export function plateSlot(document: Document): PlateSize {
  if (!document.plateMachines) {
    return document.artboard;
  }
  const known = slots.get(document);
  if (known) {
    return known;
  }
  const sizes = Array.from({ length: platesOf(document) }, (_, at) =>
    plateArtboard(document, at),
  );
  const slot = {
    width: Math.max(...sizes.map((size) => size.width)),
    height: Math.max(...sizes.map((size) => size.height)),
  };
  slots.set(document, slot);
  return slot;
}

/** The left and top edge of a plate on the canvas, counted from 0, in mm (plateCorner). */
export function plateCornerOf(
  document: Document,
  at: number,
): readonly [number, number] {
  return plateCorner(plateSlot(document), at);
}

/** The left edge of a plate on the canvas, counted from 0, in mm. */
export function plateLeft(document: Document, at: number): number {
  return plateCornerOf(document, at)[0];
}

/** The top edge of a plate on the canvas, counted from 0, in mm: 0 in the first row. */
export function plateTop(document: Document, at: number): number {
  return plateCornerOf(document, at)[1];
}

/**
 * The plate, counted from 0, that the photo of the bed lies under, which the material
 * that the camera found is that of: the last where the drawing has fewer plates now.
 */
export function bedPlate(document: Document): number {
  return Math.min(document.bed?.plate ?? 0, platesOf(document) - 1);
}

/** The beds as moved onto the canvas, each with the plate that it was moved to. */
const canvasBeds = new WeakMap<Bed, { by: number; down: number; bed: Bed }>();

/**
 * The bed where it lies on the canvas: under the plate that its photo belongs to, its
 * places moved there from those of that plate's artboard. Its places on the plate, as
 * the laser takes them, stay in the document's bed.
 */
export function canvasBed(document: Document): Bed | undefined {
  const { bed } = document;
  const [by, down] = bed ? plateCornerOf(document, bedPlate(document)) : [0, 0];
  if (!bed || (by === 0 && down === 0)) {
    return bed;
  }
  const known = canvasBeds.get(bed);
  if (known?.by === by && known.down === down) {
    return known.bed;
  }
  const moved = movedBed(bed, by, down);
  canvasBeds.set(bed, { by, down, bed: moved });
  return moved;
}

/** The zone of the material where it lies on the canvas; none where the camera found no material. */
export function canvasZone(document: Document): Bed["zone"] {
  return canvasBed(document)?.zone;
}

/** The plate, counted from 0, that a place on the canvas lies on (plateUnder). */
export function plateAt(document: Document, x: number, y: number): number {
  return plateUnder(plateSlot(document), platesOf(document), x, y);
}

/** A guide across the artboard: "x" for a vertical line at x = at, "y" for a horizontal one, in mm. */
export interface RulerGuide {
  readonly axis: "x" | "y";
  readonly at: number;
}

/** The most guides a document keeps. */
export const MAX_GUIDES = 200;

/** Why the guides of a document are wrong, or null for those that are right. */
export function guidesProblem(guides: unknown): string | null {
  if (!Array.isArray(guides) || guides.length > MAX_GUIDES) {
    return `they are a list of at most ${MAX_GUIDES}`;
  }
  const wrong = guides.some((guide: unknown) => {
    const raw = (guide ?? {}) as Record<string, unknown>;
    return (
      (raw.axis !== "x" && raw.axis !== "y") ||
      typeof raw.at !== "number" ||
      !Number.isFinite(raw.at)
    );
  });
  return wrong ? "each is an axis, x or y, and a place in mm" : null;
}

/** A font that the user loaded, as a data URL of TrueType, OpenType or WOFF. */
export interface DocumentFont {
  readonly family: string;
  readonly src: string;
}

/** Why a font of the document is wrong, or null for one that is right. */
export function fontProblem(family: string, font: unknown): string | null {
  const raw = (font ?? {}) as Record<string, unknown>;
  if (!family.trim() || raw.family !== family) {
    return "a font needs its family";
  }
  if (
    typeof raw.src !== "string" ||
    !/^data:font\/(ttf|otf|woff);base64,[A-Za-z0-9+/]+=*$/.test(raw.src)
  ) {
    return "a font is a data URL of TrueType, OpenType or WOFF";
  }
  return null;
}

/**
 * A change that the document refuses, with what an agent needs to correct it, and where
 * the window can come to it, what it says instead.
 */
export class DocumentError extends Error {
  override name = "DocumentError";
  readonly refusal: Refusal | undefined;

  constructor(message: string, refusal?: Refusal) {
    super(message);
    this.refusal = refusal;
  }
}

export const DEFAULT_STYLE: Style = {
  fill: null,
  stroke: "#000000",
  strokeWidth: 0.1,
};

/** A new document with one empty layer, on an artboard of A4 unless named. */
export function createDocument(
  artboard: Artboard = { width: 210, height: 297 },
): Document {
  checkArtboard(artboard);
  return {
    version: FORMAT_VERSION,
    units: "mm",
    artboard,
    layers: [
      {
        id: "layer-1",
        name: "Layer 1",
        visible: true,
        locked: false,
        process: "none",
        objects: [],
      },
    ],
    objects: {},
  };
}

/**
 * A new id for an object or a layer of a kind, which the document neither has nor names
 * for something that is gone (goneIds).
 */
export function newId(document: Document, prefix: string): Id {
  const gone = goneIds(document);
  let n = 1;
  while (
    gone.has(`${prefix}-${n}`) ||
    document.objects[`${prefix}-${n}`] ||
    document.groups?.[`${prefix}-${n}`] ||
    document.layers.some((layer) => layer.id === `${prefix}-${n}`)
  ) {
    n += 1;
  }
  return `${prefix}-${n}`;
}

/**
 * The top layer that is neither locked nor hidden, where a new object goes, as on a hidden
 * one nobody would see it; the top one that isn't locked where all of them are hidden, and
 * null when all are locked.
 */
export function topOpenLayer(document: Document): Layer | null {
  const open = document.layers.filter((layer) => !layer.locked).reverse();
  return open.find((layer) => layer.visible) ?? open[0] ?? null;
}

/**
 * The layer that a part to cut goes onto, such as the panels of a box: the top one that
 * cuts and is neither locked nor hidden, whose power and speed then hold for it, else
 * where any new object goes.
 */
export function openCutLayer(document: Document): Layer | null {
  return (
    [...document.layers]
      .reverse()
      .find(
        (layer) => layer.process === "cut" && layer.visible && !layer.locked,
      ) ?? topOpenLayer(document)
  );
}

/**
 * The top layer of a process that is neither locked nor hidden, or a new one of that
 * process under a name, which goes on top of the others; `added` says which. What goes
 * onto a hidden layer nobody sees, and no export or job takes it.
 */
export function processLayer(
  document: Document,
  process: Process,
  name: string,
): { layer: Layer; added: boolean } {
  const found = [...document.layers]
    .reverse()
    .find(
      (layer) => layer.process === process && layer.visible && !layer.locked,
    );
  return found
    ? { layer: found, added: false }
    : {
        layer: {
          id: newId(document, "layer"),
          name,
          visible: true,
          locked: false,
          process,
          objects: [],
        },
        added: true,
      };
}

/**
 * Why a layer that a call names isn't there, with the layers that are, so that the agent
 * takes the right one at its next call rather than guessing again.
 */
export function noSuchLayer(document: Document, ref: string): DocumentError {
  const layers = document.layers
    .map((layer) => `${layer.id} (${layer.name})`)
    .join(", ");
  return new DocumentError(
    `The document has no layer ${ref}. ${layers ? `Its layers: ${layers}.` : "It has no layers."}`,
  );
}

/** The layer with the id, or an error that names it. */
export function layerOf(document: Document, id: Id): Layer {
  const layer = document.layers.find((candidate) => candidate.id === id);
  if (!layer) {
    throw noSuchLayer(document, id);
  }
  return layer;
}

/** The object with the id, or an error that names it. */
export function objectOf(document: Document, id: Id): DrawObject {
  // An own key alone: an id such as "constructor" or "__proto__" names no object of
  // Object.prototype.
  const object = Object.hasOwn(document.objects, id)
    ? document.objects[id]
    : undefined;
  if (!object) {
    throw new DocumentError(`The document has no object ${id}.`);
  }
  return object;
}

/**
 * The layer of each object, by the list of the layers of a document, which never
 * changes once a document is handed out: a step that changes a layer makes a new list.
 */
const holders = new WeakMap<readonly Layer[], Map<Id, Layer>>();

/**
 * The layer that holds an object, from one pass over the layers of the document for
 * all its objects: a search through the lists of the layers for each object took a
 * pass over a drawing of 10,000 objects seconds.
 */
export function layerHolding(document: Document, id: Id): Layer {
  let holder = holders.get(document.layers);
  if (!holder) {
    holder = new Map();
    for (const layer of document.layers) {
      for (const each of layer.objects) {
        // The first layer that names it, as a search finds it.
        if (!holder.has(each)) {
          holder.set(each, layer);
        }
      }
    }
    holders.set(document.layers, holder);
  }
  const layer = holder.get(id);
  if (!layer) {
    throw new DocumentError(`No layer holds the object ${id}.`);
  }
  return layer;
}

/** The process that a machine applies to an object: its own, or that of its layer. */
export function processOf(document: Document, id: Id): Process {
  return objectOf(document, id).process ?? layerHolding(document, id).process;
}

const COLOR = /^#[0-9a-f]{6}$/;

function checkLength(
  value: unknown,
  what: string,
  { positive = false } = {},
): void {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < 0 ||
    (positive && value === 0)
  ) {
    throw new DocumentError(
      `${what} is ${String(value)}; it takes a ${positive ? "positive" : "non-negative"} number of mm.`,
    );
  }
}

export function checkArtboard(artboard: Artboard): void {
  checkLength(artboard.width, "The width of the artboard", { positive: true });
  checkLength(artboard.height, "The height of the artboard", {
    positive: true,
  });
  if (artboard.machine !== undefined) {
    const problem = machineIdProblem(artboard.machine);
    if (problem) {
      throw new DocumentError(
        `The machine of the artboard is ${String(artboard.machine)}; ${problem}.`,
      );
    }
  }
  if (artboard.cup !== undefined) {
    const problem = cupProblem(artboard.cup);
    if (problem) {
      throw new DocumentError(`The cup of the artboard is wrong: ${problem}.`);
    }
  }
  if (artboard.crystal !== undefined) {
    const problem = crystalProblem(artboard.crystal);
    if (problem) {
      throw new DocumentError(
        `The crystal of the artboard is wrong: ${problem}.`,
      );
    }
  }
}

function checkStyle(style: Style, what: string): void {
  if (style.gradient !== undefined && style.gradient !== null) {
    const problem = gradientProblem(style.gradient);
    if (problem) {
      throw new DocumentError(
        `The gradient of ${what} is no gradient: ${problem}.`,
      );
    }
  }
  for (const [key, value] of [
    ["fill", style.fill],
    ["stroke", style.stroke],
  ] as const) {
    if (value !== null && !(typeof value === "string" && COLOR.test(value))) {
      throw new DocumentError(
        `The ${key} of ${what} is ${String(value)}; it takes a colour as #rrggbb, or null.`,
      );
    }
  }
  checkLength(style.strokeWidth, `The width of the stroke of ${what}`);
}

function checkProcess(
  process: unknown,
  what: string,
  { optional }: { optional: boolean },
): void {
  if (
    !((optional && process === null) || PROCESSES.includes(process as Process))
  ) {
    throw new DocumentError(
      `The process of ${what} is ${String(process)}; it takes one of ${PROCESSES.join(", ")}${optional ? ", or null" : ""}.`,
    );
  }
}

/**
 * The objects that passed the check, which never change: undo brings back the very
 * objects of a step, as do a checkpoint restored and a tab shown again, and the check
 * read the data URLs of their pictures again, more than a second at L.
 */
const checked = new WeakSet<DrawObject>();

/** A picture as a data URL of PNG or JPEG in base64. */
const PICTURE_URL = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+=*$/;

/** The data URLs of a picture: its pixels, and those it is made from, each once. */
function pictureUrls(object: DrawObject): string[] {
  if (object.kind !== "image") {
    return [];
  }
  const urls = [object.src];
  for (const url of [
    object.original ?? object.src,
    object.unscaled ?? object.src,
  ]) {
    if (!urls.includes(url)) {
      urls.push(url);
    }
  }
  return urls;
}

/**
 * Checks an object, and throws an error that names what is wrong. A step that changes
 * an object gives it as it was, checked before: the data URLs of a picture that the
 * step left as they were, megabytes each, aren't read again, which took a drawing of
 * forty pictures of 500 PPI more than a second for each step.
 */
export function checkObject(object: DrawObject, before?: DrawObject): void {
  if (checked.has(object)) {
    return;
  }
  const what = `the object ${object.id}`;
  if (!object.id) {
    throw new DocumentError("An object needs an id.");
  }
  if (
    object.transform.length !== 6 ||
    !object.transform.every(Number.isFinite)
  ) {
    throw new DocumentError(
      `The transform of ${what} takes six finite numbers, [a, b, c, d, e, f].`,
    );
  }
  checkStyle(object.style, what);
  if (
    object.formulas !== undefined &&
    !Object.values(object.formulas).every((each) => typeof each === "string")
  ) {
    throw new DocumentError(`The formulas of ${what} are text.`);
  }
  if (object.follows !== undefined) {
    const problem = followProblem(object.follows, object.id);
    if (problem) {
      throw new DocumentError(
        `The side that ${what} follows is wrong: ${problem}.`,
      );
    }
  }
  if (object.centres !== undefined) {
    const problem = centreProblem(object.centres, object.id);
    if (problem) {
      throw new DocumentError(
        `The object that ${what} keeps its centre on is wrong: ${problem}.`,
      );
    }
    if (object.follows !== undefined) {
      throw new DocumentError(
        `${what[0]?.toUpperCase()}${what.slice(1)} keeps its centre on a side or on another object, not both.`,
      );
    }
  }
  checkProcess(object.process, what, { optional: true });
  if (object.locked !== undefined && typeof object.locked !== "boolean") {
    throw new DocumentError(`Whether ${what} is locked is true or false.`);
  }
  if (object.helper !== undefined && typeof object.helper !== "boolean") {
    throw new DocumentError(`Whether ${what} only helps is true or false.`);
  }
  if (object.reserved !== undefined && typeof object.reserved !== "boolean") {
    throw new DocumentError(
      `Whether ${what} keeps an area free is true or false.`,
    );
  }
  if (object.traced !== undefined && typeof object.traced !== "boolean") {
    throw new DocumentError(
      `Whether ${what} was traced from a scan is true or false.`,
    );
  }
  if (object.reserved === true && object.helper !== true) {
    throw new DocumentError(
      `An area that ${what} keeps free is never made: it is a helper as well.`,
    );
  }
  if (
    object.variant !== undefined &&
    !["A", "B", "C"].includes(object.variant)
  ) {
    throw new DocumentError(`The variant of ${what} is A, B or C.`);
  }
  if (object.tabs !== undefined) {
    const problem = tabsProblem(object.tabs);
    if (problem) {
      throw new DocumentError(`The tabs of ${what} are wrong: ${problem}.`);
    }
  }
  if (object.crystal !== undefined) {
    const problem = lookProblem(object.crystal);
    if (problem) {
      throw new DocumentError(
        `The look of ${what} in the crystal is wrong: ${problem}.`,
      );
    }
  }
  switch (object.kind) {
    case "rect":
      checkLength(object.width, `The width of ${what}`, { positive: true });
      checkLength(object.height, `The height of ${what}`, { positive: true });
      checkLength(object.cornerRadius, `The corner radius of ${what}`);
      break;
    case "ellipse":
      checkLength(object.radiusX, `The horizontal radius of ${what}`, {
        positive: true,
      });
      checkLength(object.radiusY, `The vertical radius of ${what}`, {
        positive: true,
      });
      break;
    case "path":
      if (object.constraints !== undefined) {
        const problem = constraintsProblem(object.constraints);
        if (problem) {
          throw new DocumentError(
            `The constraints of ${what} are wrong: ${problem}.`,
          );
        }
      }
      if (object.generator !== undefined) {
        const problem = generatorProblem(object.generator);
        if (problem) {
          throw new DocumentError(
            `The shape of ${what} makes none: ${problem}.`,
          );
        }
      }
      if (object.code !== undefined) {
        const problem = codeProblem(object.code);
        if (problem) {
          throw new DocumentError(`The code of ${what} is wrong: ${problem}.`);
        }
      }
      if (object.lettering !== undefined) {
        const problem = letteringProblem(object.lettering);
        if (problem) {
          throw new DocumentError(
            `The name within ${what} is wrong: ${problem}.`,
          );
        }
      }
      if (!/^[Mm]/.test(object.d.trim())) {
        throw new DocumentError(
          `The path data of ${what} starts with a move, M or m, as in SVG.`,
        );
      }
      break;
    case "image":
      checkLength(object.width, `The width of ${what}`, { positive: true });
      checkLength(object.height, `The height of ${what}`, { positive: true });
      for (const url of pictureUrls(object)) {
        if (
          !isVouched(url) &&
          !(before && pictureUrls(before).includes(url)) &&
          !PICTURE_URL.test(url)
        ) {
          throw new DocumentError(
            `The picture of ${what} is a data URL of PNG or JPEG.`,
          );
        }
      }
      if (object.raster !== undefined) {
        const problem = rasterProblem(object.raster);
        if (problem) {
          throw new DocumentError(
            `The engraving of ${what} is wrong: ${problem}.`,
          );
        }
      }
      if (object.generated !== undefined) {
        const problem = generatedProblem(object.generated);
        if (problem) {
          throw new DocumentError(
            `The request of ${what} is wrong: ${problem}.`,
          );
        }
      }
      if (object.depth !== undefined) {
        const problem = depthOfProblem(object.depth, object.id);
        if (problem) {
          throw new DocumentError(
            `What the depth map ${what} was made from is wrong: ${problem}.`,
          );
        }
      }
      if (object.clip !== undefined) {
        const problem = clipProblem(object.clip);
        if (problem) {
          throw new DocumentError(
            `What ${what} is cut to is wrong: ${problem}.`,
          );
        }
      }
      if (object.model !== undefined) {
        const problem = modelProblem(object.model);
        if (problem) {
          throw new DocumentError(`The model of ${what} is wrong: ${problem}.`);
        }
      }
      if (object.passes !== undefined) {
        const problem = printPassesProblem(object.passes);
        if (problem) {
          throw new DocumentError(
            `The print passes of ${what} are wrong: ${problem}.`,
          );
        }
      }
      if (
        object.bleed !== undefined &&
        !(
          typeof object.bleed === "number" &&
          object.bleed > 0 &&
          object.bleed <= 100
        )
      ) {
        throw new DocumentError(
          `The bleed of ${what} is above 0 and at most 100 mm.`,
        );
      }
      if (object.wraps !== undefined && object.wraps !== true) {
        throw new DocumentError(
          `Whether ${what} goes all the way round a cup is true, or left out.`,
        );
      }
      break;
    case "text":
      checkLength(object.fontSize, `The size of the font of ${what}`, {
        positive: true,
      });
      if (object.d !== undefined && !/^[Mm]/.test(object.d.trim())) {
        throw new DocumentError(
          `The outline of ${what} starts with a move, M or m, as in SVG.`,
        );
      }
      if (!object.fontFamily) {
        throw new DocumentError(`The text ${object.id} needs a font family.`);
      }
      {
        const problem = layoutProblem(object);
        if (problem) {
          throw new DocumentError(
            `The layout of ${what} is wrong: ${problem}.`,
          );
        }
      }
      if (object.along !== undefined) {
        const problem = alongProblem(object.along, object.id);
        if (problem) {
          throw new DocumentError(
            `The curve that ${what} runs along is wrong: ${problem}.`,
          );
        }
      }
      if (object.arcFrom !== undefined) {
        const problem = arcFromProblem(object.arcFrom, object.id);
        if (problem) {
          throw new DocumentError(
            `The object whose radius ${what} takes is wrong: ${problem}.`,
          );
        }
        if (object.along !== undefined) {
          throw new DocumentError(
            `${what[0]?.toUpperCase()}${what.slice(1)} runs along a curve or takes a radius, not both.`,
          );
        }
      }
      break;
  }
  checked.add(object);
}

/** Checks a layer, and throws an error that names what is wrong. */
export function checkLayer(layer: Layer): void {
  if (!layer.id) {
    throw new DocumentError("A layer needs an id.");
  }
  checkProcess(layer.process, `the layer ${layer.id}`, { optional: false });
  if (
    layer.kerf !== undefined &&
    !(
      typeof layer.kerf === "number" &&
      layer.kerf > 0 &&
      layer.kerf <= MAX_KERF
    )
  ) {
    throw new DocumentError(
      `The kerf of the layer ${layer.id} is a width above 0 and at most ${MAX_KERF} mm.`,
    );
  }
  const laser = layer.laser === undefined ? null : laserProblem(layer.laser);
  if (laser) {
    throw new DocumentError(`The laser of the layer ${layer.id}: ${laser}.`);
  }
  if (layer.module !== undefined && !isModule(layer.module)) {
    throw new DocumentError(
      `The module of the layer ${layer.id} is one of the X1's: 55@co2, 20@blue, 30@red, 5@uv or 60@red.`,
    );
  }
  if (
    layer.cutMode !== undefined &&
    !CUT_MODES.includes(layer.cutMode as CutMode)
  ) {
    throw new DocumentError(
      `The cut mode of the layer ${layer.id} is kiss or through.`,
    );
  }
  const c1 = layer.c1 === undefined ? null : c1Problem(layer.c1);
  if (c1) {
    throw new DocumentError(`The C1 tool of the layer ${layer.id}: ${c1}.`);
  }
  if (
    layer.ironOn !== undefined &&
    !(IRON_ON_MATERIALS as readonly unknown[]).includes(layer.ironOn)
  ) {
    throw new DocumentError(
      `The material of the layer ${layer.id} ironed onto fabric is ${IRON_ON_MATERIALS.join(", ")}.`,
    );
  }
  if (layer.vinyl !== undefined && layer.vinyl !== true) {
    throw new DocumentError(
      `Whether the layer ${layer.id} is cut in vinyl is true, or not said.`,
    );
  }
}

/** The selected objects from the bottom up, as the canvas stacks them. */
export function stacked(document: Document, ids: readonly Id[]): Id[] {
  // A set, as a selection of thousands of objects is asked for each object.
  const wanted = new Set(ids);
  return document.layers.flatMap((layer) =>
    layer.objects.filter((id) => wanted.has(id)),
  );
}

/**
 * The document without the objects that only help to draw, and without the variants
 * beside the artboard that wait for the user to pick one, as an export to another
 * format, the lengths of the cuts and the check of the fabrication take it.
 */
export function withoutHelpers(document: Document): Document {
  // Kept for each document: the inspector asks for the lengths after every step.
  const kept = unhelped.get(document);
  if (kept) {
    return kept;
  }
  const unhelpedNow = helpersGone(document);
  unhelped.set(document, unhelpedNow);
  return unhelpedNow;
}
const unhelped = new WeakMap<Document, Document>();
function helpersGone(document: Document): Document {
  const keys = Object.keys(document.objects);
  const gone = new Set<Id>();
  for (const key of keys) {
    const object = document.objects[key] as DrawObject;
    if (
      object.helper === true ||
      object.variant === "B" ||
      object.variant === "C"
    ) {
      gone.add(object.id);
    }
  }
  if (gone.size === 0) {
    return document;
  }
  const kept: [Id, DrawObject][] = [];
  for (const key of keys) {
    if (!gone.has(key)) {
      kept.push([key, document.objects[key] as DrawObject]);
    }
  }
  return {
    ...document,
    layers: document.layers.map((layer) => ({
      ...layer,
      objects: layer.objects.filter((id) => !gone.has(id)),
    })),
    objects: Object.fromEntries(kept),
  };
}

/** The document with the objects named alone, in their layers, for an export of the selection. */
export function withOnly(document: Document, ids: readonly Id[]): Document {
  const kept = new Set(ids);
  return {
    ...document,
    layers: document.layers.map((layer) => ({
      ...layer,
      objects: layer.objects.filter((id) => kept.has(id)),
    })),
    objects: onlyObjects(document.objects, kept),
  };
}

/**
 * The place of each key of the objects of a document, by the record of its objects: a
 * plate or a step of a large drawing keeps a few of its objects, which are found in
 * their order without a look at every other one, once for each plate and step.
 */
const keyPlaces = new WeakMap<
  Readonly<Record<Id, DrawObject>>,
  ReadonlyMap<Id, number>
>();

/** The place of each key of a record of objects, in the order of its keys. */
function keyPlacesOf(
  objects: Readonly<Record<Id, DrawObject>>,
): ReadonlyMap<Id, number> {
  let places = keyPlaces.get(objects);
  if (!places) {
    const made = new Map<Id, number>();
    let place = 0;
    for (const id of Object.keys(objects)) {
      made.set(id, place);
      place += 1;
    }
    places = made;
    keyPlaces.set(objects, places);
  }
  return places;
}

/**
 * The objects of a record whose ids are kept, in the order of the record's keys, as
 * filtering its entries keeps them, an id such as "__proto__" as an object of its own.
 */
export function onlyObjects(
  objects: Readonly<Record<Id, DrawObject>>,
  kept: ReadonlySet<Id>,
): Record<Id, DrawObject> {
  const places = keyPlacesOf(objects);
  const ids = [...kept].filter((id) => places.has(id));
  ids.sort(
    (one, other) => (places.get(one) as number) - (places.get(other) as number),
  );
  return Object.fromEntries(ids.map((id) => [id, objects[id] as DrawObject]));
}

/** Where each layer begins in the list of layoutInputs. */
const LAYER_BEGINS = Symbol("layer");

/**
 * What of a document a job of a part of it depends on beside its objects and which
 * layer holds them, in a list to compare thing by thing with that of another: every
 * field of the document but its layers and objects, then of each layer, where it
 * begins marked, every field but its objects; each field by its key and its value.
 */
export function layoutInputs(document: Document): unknown[] {
  const inputs: unknown[] = [];
  for (const key of Object.keys(document)) {
    if (key !== "layers" && key !== "objects") {
      inputs.push(key, document[key as keyof Document]);
    }
  }
  for (const layer of document.layers) {
    inputs.push(LAYER_BEGINS);
    for (const key of Object.keys(layer)) {
      if (key !== "objects") {
        inputs.push(key, layer[key as keyof Layer]);
      }
    }
  }
  inputs.push(LAYER_BEGINS);
  return inputs;
}
