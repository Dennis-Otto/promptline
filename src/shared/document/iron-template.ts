/**
 * A template that places the pieces of heat transfer vinyl or transfer paper on a
 * garment, easy enough for a child: each piece's own cut outline is a puzzle piece,
 * and the template has a window for it, its outline as it lies on the garment with a
 * little room around, which only that piece drops into. The template finds its place
 * on the garment by what needs no measuring: its edge follows the collar, the brim of a
 * cap or the top edge of a bag or a pillow, and its notches meet the crease of the
 * garment folded in half. One template for each layer of colour, in the order of
 * ironing; a number cut out beside each window, as baking paper takes no ink. A piece
 * that carries print and would fit its window another way round gets a small notch in
 * the margin of its cut, never in the print, which its window matches.
 * docs/decisions/0507-an-iron-on-template-holds-each-piece-by-its-own-outline.md
 */
import type { IronOnMaterial } from "./c1-tools.ts";
import { boxOf } from "./check.ts";
import {
  DEFAULT_MODULE,
  DEFAULT_MODULES,
  MATERIALS,
  type Material,
  materialLaser,
  materialOf,
  type ProcessModules,
} from "./materials.ts";
import {
  type Document,
  DocumentError,
  type DrawObject,
  type Id,
  type Layer,
  MAX_PLATES,
  plateAt,
  plateLeft,
  platesOf,
  plateTop,
  withoutHelpers,
} from "./model.ts";
import type { Operation } from "./operations.ts";
import type { Point } from "./path-data.ts";
import { type PlatesEdit, plateMachineEdit } from "./plates.ts";
import { running } from "./running.ts";
import { stencilOutlines, stencilWidth } from "./stencil-font.ts";
import { markPath, vinylColor } from "./vinyl.ts";
import { objectLines } from "./weeding.ts";

/** A length rounded to a thousandth of a mm. */
const tidy = (value: number) => Math.round(value * 1000) / 1000 + 0;

/** What a template places pieces on. */
export const IRON_GARMENTS = [
  "tshirt-kids",
  "tshirt-adult",
  "tote",
  "pillow",
  "cap",
] as const;

export type IronGarment = (typeof IRON_GARMENTS)[number];

/** Where a T-shirt takes the design: the middle of its chest, its left chest, its back. */
export const IRON_PLACEMENTS = ["chest", "left-chest", "back"] as const;

export type IronPlacement = (typeof IRON_PLACEMENTS)[number];

/**
 * What a template is made of: baking paper, which stays on as the pieces are ironed
 * under a second sheet, and card, cut on the C1; plywood or acrylic of 3 mm on the X1,
 * which lasts for a series and is lifted off before ironing.
 */
export const TEMPLATE_MATERIALS = [
  "baking-paper",
  "card",
  "plywood",
  "acrylic",
] as const;

export type TemplateMaterial = (typeof TEMPLATE_MATERIALS)[number];

/** Whether a template stays on the garment as it is ironed, as baking paper does. */
export function staysOn(material: TemplateMaterial): boolean {
  return material === "baking-paper";
}

/** The machine that cuts a template of a material. */
export function templateMachine(material: TemplateMaterial): "c1" | "x1" {
  return material === "plywood" || material === "acrylic" ? "x1" : "c1";
}

/** The material of the library that the X1 cuts a template of; the C1's have no values of a laser. */
const SHEET_MATERIALS = {
  plywood: "plywood-3",
  acrylic: "acrylic-3",
} as const;

/**
 * What the X1 does where it cuts a template: the values and the kerf of its own material,
 * as the user's library has them, never those of the drawing's, such as the film. Where
 * the material has none for the module that the settings choose to cut, as acrylic for the
 * diode, the CO2 cuts it. Nothing for a template that the C1 cuts.
 */
function templateLaser(
  material: TemplateMaterial,
  library: readonly Material[],
  modules: ProcessModules,
): Partial<Pick<Layer, "laser" | "kerf" | "module">> {
  if (material !== "plywood" && material !== "acrylic") {
    return {};
  }
  const id = SHEET_MATERIALS[material];
  // Promptline's own where the user deleted it, or took away how it is cut.
  const sheet = [materialOf(id, library), materialOf(id)].find(
    (each) => each?.laser.cut,
  ) as Material;
  const laser = materialLaser(sheet, "cut", modules.cut);
  return {
    laser: laser ?? sheet.laser.cut,
    ...(laser ? {} : { module: DEFAULT_MODULE }),
    ...(sheet.kerf ? { kerf: sheet.kerf } : {}),
  };
}

/** The room between a piece and its window, in mm, and its bounds. */
export const DEFAULT_CLEARANCE = 0.4;
export const MIN_CLEARANCE = 0.3;
export const MAX_CLEARANCE = 0.5;

/** The nearest that a design comes to the collar, the brim or the edge, in mm. */
export const MIN_DISTANCE = 10;

/** What the numbers of a template take, from the least to the most, in mm. */
export const TEMPLATE_RANGES = {
  distance: [MIN_DISTANCE, 400],
  width: [100, 1000],
  clearance: [MIN_CLEARANCE, MAX_CLEARANCE],
} as const;

/** The numbers of a size of a garment, in mm. */
interface GarmentSize {
  /** The width of the collar of a T-shirt, or of the brim of a cap. */
  readonly neck: number;
  /** How deep the collar dips at the front, or the brim at its middle. */
  readonly depth: number;
  /** How deep the collar dips at the back. */
  readonly back: number;
  /** The width of the garment flat: the chest of a T-shirt, a bag, a pillow, a cap. */
  readonly width: number;
  /** The height of a bag or a pillow, which the design is centred in. */
  readonly height: number;
  /** How far below the collar, the edge, or above the brim the design starts. */
  readonly distance: number;
}

const shirt = (
  neck: number,
  depth: number,
  back: number,
  width: number,
  distance: number,
): GarmentSize => ({ neck, depth, back, width, height: 0, distance });

/**
 * The sizes of each garment and their numbers, as common sizes measure, rounded: the
 * European sizes of children by their height in cm, those of adults by letter.
 */
export const GARMENT_SIZES: Readonly<
  Record<IronGarment, Readonly<Record<string, GarmentSize>>>
> = {
  "tshirt-kids": {
    "98-104": shirt(130, 55, 15, 330, 50),
    "110-116": shirt(135, 58, 15, 350, 55),
    "122-128": shirt(140, 62, 16, 380, 60),
    "134-140": shirt(145, 66, 17, 410, 65),
    "146-152": shirt(150, 70, 18, 440, 70),
    "158-164": shirt(155, 74, 19, 470, 75),
  },
  "tshirt-adult": {
    XS: shirt(165, 85, 20, 460, 75),
    S: shirt(170, 88, 20, 490, 80),
    M: shirt(175, 92, 21, 520, 85),
    L: shirt(180, 96, 22, 550, 90),
    XL: shirt(185, 100, 23, 580, 95),
    XXL: shirt(190, 104, 24, 610, 100),
  },
  tote: {
    "38x42": {
      neck: 0,
      depth: 0,
      back: 0,
      width: 380,
      height: 420,
      distance: 80,
    },
    "28x32": {
      neck: 0,
      depth: 0,
      back: 0,
      width: 280,
      height: 320,
      distance: 60,
    },
  },
  pillow: {
    "40x40": {
      neck: 0,
      depth: 0,
      back: 0,
      width: 400,
      height: 400,
      distance: 0,
    },
    "50x50": {
      neck: 0,
      depth: 0,
      back: 0,
      width: 500,
      height: 500,
      distance: 0,
    },
  },
  cap: {
    "56-60": {
      neck: 180,
      depth: 20,
      back: 0,
      width: 200,
      height: 0,
      distance: 15,
    },
  },
};

/** The sizes of a garment, the first its default. */
export function garmentSizes(garment: IronGarment): readonly string[] {
  return Object.keys(GARMENT_SIZES[garment]);
}

/** The size of a garment unless given: a child of 122-128, an adult of M, else the first. */
export function defaultGarmentSize(garment: IronGarment): string {
  return garment === "tshirt-kids"
    ? "122-128"
    : garment === "tshirt-adult"
      ? "M"
      : (garmentSizes(garment)[0] as string);
}

/** Whether a garment takes the placements of a T-shirt; another takes its middle. */
export function placesOnShirt(garment: IronGarment): boolean {
  return garment === "tshirt-kids" || garment === "tshirt-adult";
}

/** A template as the user or the chat asks for it. */
export interface IronTemplate {
  readonly garment: IronGarment;
  readonly size: string;
  readonly placement: IronPlacement;
  readonly material: TemplateMaterial;
  /** The room between a piece and its window, in mm. */
  readonly clearance: number;
  /** How far from the collar, the edge or the brim, in mm; the size's unless given. */
  readonly distance?: number | undefined;
  /** The width of the garment flat, in mm; the size's unless given. */
  readonly width?: number | undefined;
}

export const DEFAULT_IRON_TEMPLATE: IronTemplate = {
  garment: "tshirt-kids",
  size: "122-128",
  placement: "chest",
  material: "baking-paper",
  clearance: DEFAULT_CLEARANCE,
};

/** Why a template is wrong, or null for one that is right. */
export function ironTemplateProblem(template: IronTemplate): string | null {
  if (!IRON_GARMENTS.includes(template.garment)) {
    return `a template is for ${IRON_GARMENTS.join(", ")}`;
  }
  const sizes = garmentSizes(template.garment);
  if (!sizes.includes(template.size)) {
    return `${template.garment} comes in the sizes ${sizes.join(", ")}`;
  }
  if (!IRON_PLACEMENTS.includes(template.placement)) {
    return `a design is placed on ${IRON_PLACEMENTS.join(", ")}`;
  }
  if (!TEMPLATE_MATERIALS.includes(template.material)) {
    return `a template is made of ${TEMPLATE_MATERIALS.join(", ")}`;
  }
  if (
    !Number.isFinite(template.clearance) ||
    template.clearance < MIN_CLEARANCE ||
    template.clearance > MAX_CLEARANCE
  ) {
    return `the room around a piece is ${MIN_CLEARANCE} to ${MAX_CLEARANCE} mm`;
  }
  if (
    template.distance !== undefined &&
    (!Number.isFinite(template.distance) ||
      template.distance < TEMPLATE_RANGES.distance[0] ||
      template.distance > TEMPLATE_RANGES.distance[1])
  ) {
    return `the distance is ${MIN_DISTANCE} to 400 mm`;
  }
  if (
    template.width !== undefined &&
    (!Number.isFinite(template.width) ||
      template.width < TEMPLATE_RANGES.width[0] ||
      template.width > TEMPLATE_RANGES.width[1])
  ) {
    return "the width of the garment is 100 to 1000 mm";
  }
  return null;
}

/** The edges of garments, as the window names them within a sentence. */
const EDGE_NAMES = {
  neck: { key: "ironTemplate.edge.neck" },
  brim: { key: "ironTemplate.edge.brim" },
  straight: { key: "ironTemplate.edge.straight" },
} as const;

/** The same edges in the words of the tools of the chat. */
const EDGE_WORDS = {
  neck: "collar",
  brim: "brim",
  straight: "edge",
} as const;

/** The edge of the garment that the template lies against. */
type Edge =
  | { readonly kind: "neck"; readonly width: number; readonly depth: number }
  | { readonly kind: "straight" }
  | { readonly kind: "brim"; readonly width: number; readonly depth: number };

/** How much of the collar's or the brim's curve the template follows. */
const ARC_PART = 0.8;

/** The margin of a template around the design, and the notches of its crease, in mm. */
const MARGIN = 12;
const CREASE = { depth: 4, half: 3 } as const;

/** The height of the numbers and of the name of a template, cut out, in mm. */
export const LABEL_HEIGHT = 7;

/** How far a template lies from the corner of its plate, in mm. */
const PLATE_MARGIN = 6;

/** The notch that turns a printed piece only one way: its width, depth and slant, in mm. */
export const NOTCH = { width: 3, depth: 1.6, slant: 1.4 } as const;

/** The least that a piece turns to count as another way round, in degrees. */
const MIN_TURN = 8;

/** How far a notch keeps from the print, in mm. */
const MIN_MARGIN = 0.3;

/** The garment's numbers for a template: its edge, where the design starts and its width. */
function garmentOf(template: IronTemplate): {
  readonly edge: Edge;
  readonly width: number;
  readonly height: number;
  readonly distance: number | null;
  readonly side: number;
} {
  const size = GARMENT_SIZES[template.garment][template.size] as GarmentSize;
  const width = template.width ?? size.width;
  const shirtlike = placesOnShirt(template.garment);
  const edge: Edge = shirtlike
    ? {
        kind: "neck",
        width: size.neck,
        depth: template.placement === "back" ? size.back : size.depth,
      }
    : template.garment === "cap"
      ? { kind: "brim", width: size.neck, depth: size.depth }
      : { kind: "straight" };
  return {
    edge,
    width,
    height: size.height,
    // A pillow centres the design between its edges unless given.
    distance:
      template.distance ??
      (template.garment === "pillow" ? null : size.distance),
    // The left chest is to the right as the shirt lies face up.
    side:
      shirtlike && template.placement === "left-chest"
        ? Math.round(0.19 * width)
        : 0,
  };
}

/** The curve of a collar or a brim: how far below its ends it is at x, in mm. */
function dip(width: number, depth: number, x: number): number {
  const share = (2 * x) / width;
  return Math.abs(share) >= 1 ? 0 : depth * Math.sqrt(1 - share * share);
}

/** A box: its left and top edge, its width and height. */
interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

function boxOfPoints(points: readonly Point[]): Box {
  let [left, top] = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];
  let [right, bottom] = [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY];
  // By a loop, as a large design has more points than a function takes arguments.
  for (const [x, y] of points) {
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x);
    bottom = Math.max(bottom, y);
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** How far a point lies from a box, 0 in it. */
function boxDistance({ x, y, width, height }: Box, [px, py]: Point): number {
  return Math.hypot(
    Math.max(x - px, 0, px - x - width),
    Math.max(y - py, 0, py - y - height),
  );
}

/** Whether a point lies inside a closed outline, by the rule of even and odd crossings. */
export function inside(outline: readonly Point[], [x, y]: Point): boolean {
  let within = false;
  for (
    let at = 0, last = outline.length - 1;
    at < outline.length;
    last = at++
  ) {
    const [ax, ay] = outline[at] as Point;
    const [bx, by] = outline[last] as Point;
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) {
      within = !within;
    }
  }
  return within;
}

/** The signed area of a closed outline: positive where it runs counterclockwise as maths draws. */
function area(outline: readonly Point[]): number {
  let sum = 0;
  for (let at = 0; at < outline.length; at += 1) {
    const [ax, ay] = outline[at] as Point;
    const [bx, by] = outline[(at + 1) % outline.length] as Point;
    sum += ax * by - bx * ay;
  }
  return sum / 2;
}

/** The middle of the area of a closed outline. */
export function centroid(outline: readonly Point[]): Point {
  let cx = 0;
  let cy = 0;
  let sum = 0;
  for (let at = 0; at < outline.length; at += 1) {
    const [ax, ay] = outline[at] as Point;
    const [bx, by] = outline[(at + 1) % outline.length] as Point;
    const cross = ax * by - bx * ay;
    sum += cross;
    cx += (ax + bx) * cross;
    cy += (ay + by) * cross;
  }
  if (Math.abs(sum) < 1e-9) {
    const box = boxOfPoints(outline);
    return [box.x + box.width / 2, box.y + box.height / 2];
  }
  return [cx / (3 * sum), cy / (3 * sum)];
}

/** A closed outline without points that repeat the one before. */
function cleaned(outline: readonly Point[]): Point[] {
  const kept: Point[] = [];
  for (const point of outline) {
    const last = kept.at(-1);
    if (!last || Math.hypot(point[0] - last[0], point[1] - last[1]) > 1e-6) {
      kept.push(point);
    }
  }
  const first = kept[0];
  const last = kept.at(-1);
  if (
    first &&
    last &&
    kept.length > 1 &&
    Math.hypot(first[0] - last[0], first[1] - last[1]) <= 1e-6
  ) {
    kept.pop();
  }
  return kept;
}

/**
 * A closed outline grown outwards by a distance, as the window of a piece: each side
 * moved out, round around each corner that points out, and the sides that meet at a
 * corner that points in cut off where they cross.
 */
export function grown(outline: readonly Point[], by: number): Point[] {
  const points = cleaned(outline);
  const ring = area(points) < 0 ? [...points].reverse() : points;
  const count = ring.length;
  const out: Point[] = [];
  const unit = (from: Point, to: Point): Point => {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    return [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
  };
  for (let at = 0; at < count; at += 1) {
    const before = ring[(at - 1 + count) % count] as Point;
    const corner = ring[at] as Point;
    const after = ring[(at + 1) % count] as Point;
    const d0 = unit(before, corner);
    const d1 = unit(corner, after);
    // Outwards of a side that runs counterclockwise is to its right as maths draws.
    const n0: Point = [d0[1], -d0[0]];
    const n1: Point = [d1[1], -d1[0]];
    const turn = d0[0] * d1[1] - d0[1] * d1[0];
    const angle = Math.atan2(turn, d0[0] * d1[0] + d0[1] * d1[1]);
    const p0: Point = [corner[0] + by * n0[0], corner[1] + by * n0[1]];
    const p1: Point = [corner[0] + by * n1[0], corner[1] + by * n1[1]];
    if (Math.abs(angle) < (20 * Math.PI) / 180) {
      // A slight bend: the point where the two moved sides meet.
      const half = angle / 2;
      const reach = by / Math.cos(half);
      const mid: Point = [n0[0] + n1[0], n0[1] + n1[1]];
      const length = Math.hypot(mid[0], mid[1]);
      out.push([
        corner[0] + (reach * mid[0]) / length,
        corner[1] + (reach * mid[1]) / length,
      ]);
    } else if (angle > 0) {
      // A corner that points out: round, about the corner.
      const start = Math.atan2(n0[1], n0[0]);
      const steps = Math.ceil(angle / ((15 * Math.PI) / 180));
      for (let step = 0; step <= steps; step += 1) {
        const at2 = start + (angle * step) / steps;
        out.push([
          corner[0] + by * Math.cos(at2),
          corner[1] + by * Math.sin(at2),
        ]);
      }
    } else {
      // A corner that points in: where the moved sides cross, when they do.
      const ax = before[0] + by * n0[0];
      const ay = before[1] + by * n0[1];
      const bx = after[0] + by * n1[0];
      const bY = after[1] + by * n1[1];
      const denominator = d0[0] * d1[1] - d0[1] * d1[0];
      const t = ((bx - ax) * d1[1] - (bY - ay) * d1[0]) / denominator;
      const u = ((bx - ax) * d0[1] - (bY - ay) * d0[0]) / denominator;
      const first = Math.hypot(corner[0] - before[0], corner[1] - before[1]);
      const second = Math.hypot(after[0] - corner[0], after[1] - corner[1]);
      if (t >= 0 && t <= first && u <= 0 && -u <= second) {
        out.push([ax + t * d0[0], ay + t * d0[1]]);
      } else {
        out.push(p0, p1);
      }
    }
  }
  return out;
}

/** Points along a closed outline, no further apart than a step, at most so many. */
export function sampled(
  outline: readonly Point[],
  step = 0.5,
  most = 480,
): Point[] {
  const points = cleaned(outline);
  let length = 0;
  for (let at = 0; at < points.length; at += 1) {
    const a = points[at] as Point;
    const b = points[(at + 1) % points.length] as Point;
    length += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  const spacing = Math.max(step, length / most);
  const out: Point[] = [];
  for (let at = 0; at < points.length; at += 1) {
    const a = points[at] as Point;
    const b = points[(at + 1) % points.length] as Point;
    const side = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const parts = Math.max(1, Math.ceil(side / spacing));
    for (let part = 0; part < parts; part += 1) {
      out.push([
        a[0] + ((b[0] - a[0]) * part) / parts,
        a[1] + ((b[1] - a[1]) * part) / parts,
      ]);
    }
  }
  return out;
}

/**
 * A window as a grid of cells, each inside or not, so that a piece laid a thousand
 * ways round is tried in a moment: a cell a tenth of a mm wide, or wider for a large
 * window.
 */
class Grid {
  readonly x: number;
  readonly y: number;
  readonly cell: number;
  readonly columns: number;
  readonly rows: number;
  readonly cells: Uint8Array;
  constructor(window: readonly Point[]) {
    const box = boxOfPoints(window);
    this.cell = Math.max(0.1, Math.max(box.width, box.height) / 1500);
    this.x = box.x;
    this.y = box.y;
    this.columns = Math.ceil(box.width / this.cell) + 1;
    this.rows = Math.ceil(box.height / this.cell) + 1;
    this.cells = new Uint8Array(this.columns * this.rows);
    for (let row = 0; row < this.rows; row += 1) {
      const y = this.y + (row + 0.5) * this.cell;
      const crossings: number[] = [];
      for (
        let at = 0, last = window.length - 1;
        at < window.length;
        last = at++
      ) {
        const [ax, ay] = window[at] as Point;
        const [bx, by] = window[last] as Point;
        if (ay > y !== by > y) {
          crossings.push(((bx - ax) * (y - ay)) / (by - ay) + ax);
        }
      }
      crossings.sort((a, b) => a - b);
      for (let pair = 0; pair + 1 < crossings.length; pair += 2) {
        const from = Math.max(
          0,
          Math.ceil(((crossings[pair] as number) - this.x) / this.cell - 0.5),
        );
        const to = Math.min(
          this.columns - 1,
          Math.floor(
            ((crossings[pair + 1] as number) - this.x) / this.cell - 0.5,
          ),
        );
        this.cells.fill(
          1,
          row * this.columns + from,
          row * this.columns + to + 1,
        );
      }
    }
  }

  has([x, y]: Point): boolean {
    const column = Math.floor((x - this.x) / this.cell);
    const row = Math.floor((y - this.y) / this.cell);
    return (
      column >= 0 &&
      row >= 0 &&
      column < this.columns &&
      row < this.rows &&
      this.cells[row * this.columns + column] === 1
    );
  }
}

/** A way to lay a piece into a window: turned about its middle, mirrored first where asked. */
export interface Placing {
  readonly turn: number;
  readonly mirrored: boolean;
}

/** Points moved as a piece is laid: about the middle given, then to the middle of the window. */
function placed(
  points: readonly Point[],
  middle: Point,
  to: Point,
  { turn, mirrored }: Placing,
): Point[] {
  const cos = Math.cos((turn * Math.PI) / 180);
  const sin = Math.sin((turn * Math.PI) / 180);
  return points.map(([x, y]) => {
    const dx = mirrored ? middle[0] - x : x - middle[0];
    const dy = y - middle[1];
    return [to[0] + cos * dx - sin * dy, to[1] + sin * dx + cos * dy];
  });
}

/**
 * Whether a piece drops into a window laid one way, its middle on the window's: every
 * point of its outline inside the window.
 */
export function fitsWindow(
  piece: readonly Point[],
  window: readonly Point[],
  placing: Placing = { turn: 0, mirrored: false },
  to: Point = centroid(piece),
): boolean {
  const grid = new Grid(window);
  const points = placed(sampled(piece), centroid(piece), to, placing);
  return points.every((point) => grid.has(point));
}

/**
 * The other ways round that a piece drops into its window: turned by a whole degree
 * further than a slight turn, or turned over and turned; empty where it fits only the
 * right way round.
 */
export function otherWays(
  piece: readonly Point[],
  window: readonly Point[],
): Placing[] {
  const grid = new Grid(window);
  const points = sampled(piece);
  const middle = centroid(piece);
  const to = centroid(piece);
  const fits = (placing: Placing) =>
    placed(points, middle, to, placing).every((point) => grid.has(point));
  const ways: Placing[] = [];
  for (const mirrored of [false, true]) {
    for (let turn = 0; turn < 360; turn += 1) {
      const slight = turn < MIN_TURN || turn > 360 - MIN_TURN;
      if (!(mirrored === false && slight) && fits({ turn, mirrored })) {
        ways.push({ turn, mirrored });
        return ways;
      }
    }
  }
  return ways;
}

/** The print of a piece as areas to keep a notch out of: shapes by their outline, a picture by its box. */
function printAreas(
  document: Document,
  ids: readonly Id[],
): (readonly Point[])[] {
  return ids.flatMap((id) => {
    const object = document.objects[id] as DrawObject;
    if (object.kind === "image") {
      const box = boxOf(object) as Box;
      // A picture that bleeds grew by its bleed around what it shows.
      const shrink = Math.min(object.bleed ?? 0, box.width / 2, box.height / 2);
      return [
        [
          [box.x + shrink, box.y + shrink],
          [box.x + box.width - shrink, box.y + shrink],
          [box.x + box.width - shrink, box.y + box.height - shrink],
          [box.x + shrink, box.y + box.height - shrink],
        ],
      ];
    }
    return objectLines(object).map((line) => line.points);
  });
}

/** An area of print with its box, which tells without its points how near it can lie. */
interface PrintArea {
  readonly outline: readonly Point[];
  readonly box: Box;
}

/** How far a point lies from the nearest side of the areas, 0 inside one. */
function clearOf(areas: readonly PrintArea[], point: Point): number {
  let nearest = Number.POSITIVE_INFINITY;
  for (const { outline, box } of areas) {
    const away = boxDistance(box, point);
    // Nothing of it lies nearer than its box: the print of the other pieces, of which
    // a design has many, is told by its box alone, but for a hair of rounding.
    if (away > nearest + 1e-9) {
      continue;
    }
    if (away === 0 && outline.length > 2 && inside(outline, point)) {
      return 0;
    }
    for (let at = 0; at < outline.length; at += 1) {
      const a = outline[at] as Point;
      const b = outline[(at + 1) % outline.length] as Point;
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const length = dx * dx + dy * dy;
      const t =
        length === 0
          ? 0
          : Math.max(
              0,
              Math.min(
                1,
                ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / length,
              ),
            );
      nearest = Math.min(
        nearest,
        Math.hypot(point[0] - (a[0] + t * dx), point[1] - (a[1] + t * dy)),
      );
    }
  }
  return nearest;
}

/**
 * A piece's outline with the notch that turns it only one way, cut into its margin at
 * the place along it farthest from the print where its window then takes it only the
 * right way round; null where no place has the room.
 */
export function notched(
  outline: readonly Point[],
  areas: readonly Point[][],
  clearance: number,
): Point[] | null {
  const points = cleaned(outline);
  const ring = area(points) < 0 ? [...points].reverse() : points;
  const count = ring.length;
  // The length along the outline to each of its corners, and in all.
  const lengths = [0];
  for (let at = 0; at < count; at += 1) {
    const a = ring[at] as Point;
    const b = ring[(at + 1) % count] as Point;
    lengths.push(
      (lengths[at] as number) + Math.hypot(b[0] - a[0], b[1] - a[1]),
    );
  }
  const total = lengths[count] as number;
  if (total < NOTCH.width * 4) {
    return null;
  }
  // The nearest print first, so that the boxes of the others soon lie further.
  const middle = centroid(ring);
  const prints = areas
    .map((outline) => ({ outline, box: boxOfPoints(outline) }))
    .sort((a, b) => boxDistance(a.box, middle) - boxDistance(b.box, middle));
  /** The point at a length along the outline, and the side it lies on. */
  const pointAt = (length: number): { point: Point; side: number } => {
    const s = ((length % total) + total) % total;
    let side = 0;
    while (side < count - 1 && (lengths[side + 1] as number) < s) {
      side += 1;
    }
    const a = ring[side] as Point;
    const b = ring[(side + 1) % count] as Point;
    const part =
      (s - (lengths[side] as number)) /
        ((lengths[side + 1] as number) - (lengths[side] as number)) || 0;
    return {
      point: [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part],
      side,
    };
  };
  const steps = Math.min(400, Math.ceil(total / 0.5));
  // Each place: the notch from one point to the one a notch's width along.
  const places = Array.from({ length: steps }, (_, k) => (total * k) / steps)
    .map((start) => {
      const from = pointAt(start);
      const to = pointAt(start + NOTCH.width);
      const a = from.point;
      const b = to.point;
      const width = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const dx = (b[0] - a[0]) / width;
      const dy = (b[1] - a[1]) / width;
      // Inwards of a side that runs counterclockwise is to its left as maths draws.
      const n: Point = [-dy, dx];
      const c: Point = [a[0] + NOTCH.depth * n[0], a[1] + NOTCH.depth * n[1]];
      const d: Point = [
        a[0] + (width - NOTCH.slant) * dx + NOTCH.depth * n[0],
        a[1] + (width - NOTCH.slant) * dy + NOTCH.depth * n[1],
      ];
      return { start, from, to, c, d };
    })
    .filter((place) => inside(ring, place.c) && inside(ring, place.d))
    .map((place) => {
      const { c, d } = place;
      const between: Point = [(c[0] + d[0]) / 2, (c[1] + d[1]) / 2];
      const margin = Math.min(
        ...[c, d, between].map((point) => clearOf(prints, point)),
      );
      return { ...place, margin };
    })
    .filter((place) => place.margin >= MIN_MARGIN)
    .sort((a, b) => b.margin - a.margin || a.start - b.start);
  for (const place of places.slice(0, 8)) {
    // The notch first, then the outline on from its far end round to its near end.
    const cut: Point[] = [place.from.point, place.c, place.d, place.to.point];
    const last = place.from.side;
    for (
      let side = (place.to.side + 1) % count, steps2 = 0;
      steps2 < count;
      side = (side + 1) % count, steps2 += 1
    ) {
      cut.push(ring[side] as Point);
      if (side === last) {
        break;
      }
    }
    const window = grown(cut, clearance);
    if (fitsWindow(cut, window) && otherWays(cut, window).length === 0) {
      return cut;
    }
  }
  return null;
}

/** A piece of a layer ironed on: the outline that cuts it and where it lies. */
export interface IronPiece {
  /** The object whose outline cuts it, and which of its outlines. */
  readonly object: Id;
  readonly line: number;
  /** Its outline on its plate, from the plate's corner, in mm. */
  readonly outline: readonly Point[];
  readonly plate: number;
}

/** A layer ironed on with its pieces and what it is of. */
export interface IronLayer {
  readonly layer: Layer;
  readonly material: IronOnMaterial;
  /** Its colour as #rrggbb: the fill, else the stroke, of its first piece. */
  readonly color: string;
  readonly pieces: readonly IronPiece[];
  /** The objects printed with its pieces, on layers of paper, where it is of paper. */
  readonly print: readonly Id[];
}

/**
 * The layers that cut a material ironed onto fabric and their pieces, in the order of
 * ironing, the lowest layer first: each closed outline that no other one of its layer
 * holds, besides the weeding lines, frames and marks. Throws a DocumentError for a piece
 * that lies in the hole of another, which no template holds in place.
 */
export function ironLayers(document: Document): IronLayer[] {
  const shown = withoutHelpers(document);
  const groups = shown.groups ?? {};
  const mark = markPath();
  const ironed = shown.layers.filter(
    (layer) => layer.visible && layer.ironOn !== undefined,
  );
  const printed = ironed
    .filter((layer) => layer.process !== "cut")
    .flatMap((layer) => layer.objects.filter((id) => shown.objects[id]));
  return ironed
    .filter((layer) => layer.process === "cut")
    .flatMap((layer): IronLayer[] => {
      const objects = layer.objects
        .map((id) => shown.objects[id])
        .filter(
          (object): object is DrawObject =>
            object !== undefined &&
            object.kind !== "image" &&
            !(object.group && groups[object.group]?.weeding) &&
            !(object.kind === "path" && object.d === mark),
        );
      const lines = objects.flatMap((object) =>
        objectLines(object).flatMap((line, at) =>
          line.closed && line.points.length > 2
            ? [{ object, at, points: cleaned(line.points) }]
            : [],
        ),
      );
      const pieces: IronPiece[] = [];
      for (const line of lines) {
        const depth = lines.filter(
          (other) =>
            other !== line && inside(other.points, line.points[0] as Point),
        ).length;
        if (depth >= 2) {
          throw new DocumentError(
            `A piece of ${line.object.name} on ${layer.name} lies in the hole of another piece, where no template holds it in place: move it onto a layer of its own.`,
          );
        }
        if (depth === 1) {
          continue;
        }
        const box = boxOfPoints(line.points);
        const plate = plateAt(
          document,
          box.x + box.width / 2,
          box.y + box.height / 2,
        );
        const [left, top] = [
          plateLeft(document, plate),
          plateTop(document, plate),
        ];
        pieces.push({
          object: line.object.id,
          line: line.at,
          outline: line.points.map(([x, y]): Point => [x - left, y - top]),
          plate,
        });
      }
      if (pieces.length === 0) {
        return [];
      }
      const material = layer.ironOn as IronOnMaterial;
      const first = shown.objects[pieces[0]?.object as Id] as DrawObject;
      return [
        {
          layer,
          material,
          color: vinylColor(first),
          pieces,
          print: material === "vinyl" ? [] : printed,
        },
      ];
    });
}

/** The names of colours that a template's name says, nearest first. */
export const COLOR_NAMES = {
  red: "#e03131",
  orange: "#f76707",
  yellow: "#fab005",
  green: "#2f9e44",
  turquoise: "#12b886",
  blue: "#1971c2",
  purple: "#7048e8",
  pink: "#e64980",
  brown: "#8b5a2b",
  black: "#000000",
  white: "#ffffff",
  grey: "#868e96",
  gold: "#d4af37",
  silver: "#c0c0c0",
} as const;

export type ColorName = keyof typeof COLOR_NAMES;

/**
 * The colours of every colour picker, at the ends of their numbers, which lie nearer to
 * another of the names than to their own: pure blue was called purple.
 */
const PURE_COLORS: readonly (readonly [ColorName, string])[] = [
  ["red", "#ff0000"],
  ["yellow", "#ffff00"],
  ["green", "#00ff00"],
  ["turquoise", "#00ffff"],
  ["blue", "#0000ff"],
  ["pink", "#ff00ff"],
];

/** The name of the colour nearest to one as #rrggbb. */
export function colorName(color: string): ColorName {
  const rgb = (hex: string) =>
    [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));
  const [r, g, b] = rgb(/^#[0-9a-f]{6}$/i.test(color) ? color : "#000000");
  let best: ColorName = "black";
  let distance = Number.POSITIVE_INFINITY;
  for (const [name, hex] of [...Object.entries(COLOR_NAMES), ...PURE_COLORS]) {
    const [r2, g2, b2] = rgb(hex);
    const own =
      2 * ((r as number) - (r2 as number)) ** 2 +
      4 * ((g as number) - (g2 as number)) ** 2 +
      3 * ((b as number) - (b2 as number)) ** 2;
    if (own < distance) {
      distance = own;
      best = name as ColorName;
    }
  }
  return best;
}

/** The names that a template gives what it adds, as the window or the chat gives them. */
export interface IronTemplateNames {
  readonly layer: string;
  /** A template, by its number in the order of ironing and its colour. */
  readonly template: string;
  readonly window: string;
  readonly number: string;
  /** The name of a template cut into it, by the template's name. */
  readonly title: string;
  readonly colors: Readonly<Record<ColorName | "print", string>>;
}

export const IRON_TEMPLATE_NAMES: IronTemplateNames = {
  layer: "Iron-on templates",
  template: "Template {number}: {color}",
  window: "Window {number}",
  number: "Number {number}",
  title: "Name of {template}",
  colors: {
    red: "Red",
    orange: "Orange",
    yellow: "Yellow",
    green: "Green",
    turquoise: "Turquoise",
    blue: "Blue",
    purple: "Purple",
    pink: "Pink",
    brown: "Brown",
    black: "Black",
    white: "White",
    grey: "Grey",
    gold: "Gold",
    silver: "Silver",
    print: "Print",
  },
};

const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key]));

/** The window of a piece on a template: its number and outlines, on the garment. */
export interface TemplateWindow {
  readonly number: number;
  readonly piece: IronPiece;
  /** The piece's outline on the garment, with its notch where it has one. */
  readonly outline: readonly Point[];
  readonly window: readonly Point[];
  readonly notched: boolean;
}

/** A template of one layer, on the garment: its outline, windows and labels. */
export interface TemplateSheet {
  readonly order: number;
  readonly layer: IronLayer;
  readonly name: ColorName | "print";
  readonly outline: readonly Point[];
  readonly windows: readonly TemplateWindow[];
  /** The number cut out beside each window that has room for one. */
  readonly labels: readonly {
    readonly number: number;
    readonly outlines: readonly Point[][];
  }[];
  readonly title: readonly Point[][];
  /** The windows that no number found room beside. */
  readonly unnumbered: number;
}

/** The templates of a design for a garment, before they go onto plates. */
export interface TemplatePlan {
  readonly sheets: readonly TemplateSheet[];
  /** The box of the templates on the garment, which each of them shares. */
  readonly box: Box;
  /** The garment's numbers and where the design sits on it, for the pictures of the guide. */
  readonly garment: {
    readonly edge: Edge;
    readonly width: number;
    readonly height: number;
    readonly design: Box;
  };
}

/** The outline of the sheet of a template on the garment, around the design. */
function sheetOutline(edge: Edge, design: Box, bottomRoom: number): Point[] {
  const centreArc = (width: number) => (ARC_PART * width) / 2;
  const left0 = design.x - MARGIN;
  const right0 = design.x + design.width + MARGIN;
  const bottom = design.y + design.height + MARGIN + bottomRoom;
  const top0 = design.y - MARGIN;
  const notchDown = (y: number): Point[] => [
    [-CREASE.half, y],
    [0, y + CREASE.depth],
    [CREASE.half, y],
  ];
  const notchUp = (y: number): Point[] => [
    [CREASE.half, y],
    [0, y - CREASE.depth],
    [-CREASE.half, y],
  ];
  const edgeLine = (
    from: number,
    to: number,
    y: (x: number) => number,
  ): Point[] => {
    const steps = Math.max(2, Math.ceil((to - from) / 2));
    return Array.from({ length: steps + 1 }, (_, at): Point => {
      const x = from + ((to - from) * at) / steps;
      return [x, y(x)];
    });
  };
  if (edge.kind === "brim") {
    // The brim at the bottom: the template above it, its curve rising to the sides.
    const reach = centreArc(edge.width);
    const left = Math.min(left0, -reach);
    const right = Math.max(right0, reach);
    const under = (x: number) => -(edge.depth - dip(edge.width, edge.depth, x));
    const top = top0 - bottomRoom;
    return [
      [left, top],
      [right, top],
      ...edgeLine(0, right, under)
        .reverse()
        .filter(([x]) => x > CREASE.half),
      ...notchUp(0),
      ...edgeLine(left, 0, under)
        .reverse()
        .filter(([x]) => x < -CREASE.half),
    ];
  }
  if (edge.kind === "straight") {
    const left = Math.min(left0, -CREASE.half - MARGIN);
    const right = Math.max(right0, CREASE.half + MARGIN);
    return [
      [left, 0],
      ...notchDown(0),
      [right, 0],
      [right, bottom],
      ...notchUp(bottom),
      [left, bottom],
    ];
  }
  // The collar at the top: the template below it, following its curve near the middle.
  const reach = centreArc(edge.width);
  const left = Math.min(left0, -reach);
  const right = Math.max(right0, reach);
  const cap = dip(edge.width, edge.depth, reach);
  const below = (x: number) => Math.max(dip(edge.width, edge.depth, x), cap);
  const middle = below(0);
  return [
    ...edgeLine(left, 0, below).filter(([x]) => x < -CREASE.half),
    ...notchDown(middle).map(([x, y]): Point => [x, x === 0 ? y : below(x)]),
    ...edgeLine(0, right, below).filter(([x]) => x > CREASE.half),
    [right, bottom],
    ...notchUp(bottom),
    [left, bottom],
  ];
}

/**
 * The templates of the design of the layers ironed on, for a garment, on the garment:
 * the design placed below the collar, the edge or above the brim, a template for each
 * layer with a window for each piece and its number beside it. Throws a DocumentError
 * where the template is wrong, there is nothing ironed on, the design is too wide for
 * the garment, or a printed piece fits its window another way round and has no room
 * for a notch.
 */
export function templatePlan(
  document: Document,
  template: IronTemplate,
): TemplatePlan {
  const problem = ironTemplateProblem(template);
  if (problem) {
    throw new DocumentError(`The template is wrong: ${problem}.`);
  }
  const layers = ironLayers(document);
  if (layers.length === 0) {
    throw new DocumentError(
      "No layer cuts a material ironed onto fabric: cut the design in heat transfer vinyl first (make_vinyl with iron), or make a layer that cuts heat transfer vinyl or transfer paper (update_layer ironOn).",
      { key: "refused.ironNone" },
    );
  }
  const garment = garmentOf(template);
  const all = layers.flatMap((layer) => layer.pieces.map((p) => p.outline));
  const design = boxOfPoints(all.flat());
  const tooWide =
    template.placement === "left-chest" && placesOnShirt(template.garment)
      ? 0.35
      : 0.8;
  if (design.width > tooWide * garment.width) {
    throw new DocumentError(
      `The design is ${tidy(design.width)} mm wide, more than ${Math.round(tooWide * 100)} % of the ${garment.width} mm of the garment that it is placed on: make it smaller, or place it on the chest or the back.`,
      {
        key: "refused.ironWide",
        values: {
          width: tidy(design.width),
          share: Math.round(tooWide * 100),
          garment: garment.width,
        },
      },
    );
  }
  // Where the design starts: below the collar's lowest point, the edge, or above the brim.
  const reference = garment.edge.kind === "neck" ? garment.edge.depth : 0;
  const distance =
    garment.distance ??
    Math.max(MIN_DISTANCE, (garment.height - design.height) / 2);
  const shift: Point =
    garment.edge.kind === "brim"
      ? [
          garment.side - (design.x + design.width / 2),
          -distance - (design.y + design.height),
        ]
      : [
          garment.side - (design.x + design.width / 2),
          reference + distance - design.y,
        ];
  const onGarment = (points: readonly Point[]): Point[] =>
    points.map(([x, y]): Point => [x + shift[0], y + shift[1]]);
  const placedDesign: Box = {
    x: design.x + shift[0],
    y: design.y + shift[1],
    width: design.width,
    height: design.height,
  };
  // The room for the name of the template below the design, beside the windows.
  const bottomRoom = LABEL_HEIGHT + 6;
  const outline = sheetOutline(garment.edge, placedDesign, bottomRoom);
  let number = 0;
  const sheets = layers.map((layer, order): TemplateSheet => {
    const prints = printAreas(document, layer.print);
    const windows = layer.pieces.map((piece): TemplateWindow => {
      number += 1;
      let own = onGarment(piece.outline);
      let window = grown(own, template.clearance);
      let isNotched = false;
      if (layer.material !== "vinyl" && otherWays(own, window).length > 0) {
        const areas = prints.map((area) =>
          onGarment(
            area.map(
              ([x, y]): Point => [
                x - plateLeft(document, piece.plate),
                y - plateTop(document, piece.plate),
              ],
            ),
          ),
        );
        const cut = notched(own, areas, template.clearance);
        if (!cut) {
          throw new DocumentError(
            `Piece ${number} of ${layer.layer.name} carries print and fits its window more than one way round, and its cut has no margin of ${tidy(NOTCH.depth + MIN_MARGIN)} mm around the print for a notch that turns it only the right way: cut it at least 2 mm outside the print (make_sticker distance 2).`,
            {
              key: "refused.ironNotch",
              values: {
                number,
                name: layer.layer.name,
                margin: tidy(NOTCH.depth + MIN_MARGIN),
              },
            },
          );
        }
        own = cut;
        window = grown(own, template.clearance);
        isNotched = true;
      }
      if (!window.every((point) => inside(outline, point))) {
        throw new DocumentError(
          `Piece ${number} of ${layer.layer.name} doesn't fit on its template: it comes over the ${EDGE_WORDS[garment.edge.kind]} or the notch of the crease. Place the design further from it (distance).`,
          {
            key: "refused.ironOver",
            values: {
              number,
              name: layer.layer.name,
              edge: EDGE_NAMES[garment.edge.kind],
            },
          },
        );
      }
      return { number, piece, outline: own, window, notched: isNotched };
    });
    const name =
      layer.material === "vinyl" ? colorName(layer.color) : ("print" as const);
    return {
      order: order + 1,
      layer,
      name,
      outline,
      windows,
      labels: [],
      title: [],
      unnumbered: 0,
    };
  });
  return {
    sheets,
    box: boxOfPoints(outline),
    garment: {
      edge: garment.edge,
      width: garment.width,
      height: garment.height,
      design: placedDesign,
    },
  };
}

/** Whether two boxes overlap, with room between them. */
function overlaps(a: Box, b: Box, room: number): boolean {
  return (
    a.x < b.x + b.width + room &&
    b.x < a.x + a.width + room &&
    a.y < b.y + b.height + room &&
    b.y < a.y + a.height + room
  );
}

/**
 * The numbers beside the windows of a template and its name, cut out as a stencil:
 * each number right of its window, else left, below or above, where it stays clear of
 * the windows, the other numbers and the template's edge; the name in the room below
 * the design. The sheet with them.
 */
export function labelled(sheet: TemplateSheet, title: string): TemplateSheet {
  const height = LABEL_HEIGHT;
  const taken: Box[] = sheet.windows.map((each) => boxOfPoints(each.window));
  const outline = sheet.outline;
  const sheetBox = boxOfPoints(outline);
  const fitsSheet = (box: Box) =>
    [
      [box.x - 1.5, box.y - 1.5],
      [box.x + box.width + 1.5, box.y - 1.5],
      [box.x + box.width + 1.5, box.y + box.height + 1.5],
      [box.x - 1.5, box.y + box.height + 1.5],
    ].every((corner) => inside(outline, corner as unknown as Point));
  const labels: { number: number; outlines: Point[][] }[] = [];
  let unnumbered = 0;
  // The name first, at the bottom left, where the room below the design is, else at the
  // top left, as on a cap.
  const titleWidth = stencilWidth(title, height);
  const titleBox = [
    sheetBox.y + sheetBox.height - 4 - height - CREASE.depth,
    sheetBox.y + 4,
  ]
    .map((y): Box => ({ x: sheetBox.x + 4, y, width: titleWidth, height }))
    .find(
      (place) =>
        fitsSheet(place) &&
        taken.every((other) => !overlaps(place, other, 1.5)),
    );
  const titled = titleBox
    ? stencilOutlines(title, titleBox.x, titleBox.y, height)
    : [];
  if (titleBox) {
    taken.push(titleBox);
  }
  for (const window of sheet.windows) {
    const text = String(window.number);
    const box = boxOfPoints(window.window);
    const width = stencilWidth(text, height);
    const gap = 2;
    const places: Point[] = [
      [box.x + box.width + gap, box.y + box.height / 2 - height / 2],
      [box.x - gap - width, box.y + box.height / 2 - height / 2],
      [box.x + box.width / 2 - width / 2, box.y + box.height + gap],
      [box.x + box.width / 2 - width / 2, box.y - gap - height],
    ];
    const free = places
      .map(([x, y]): Box => ({ x, y, width, height }))
      .find(
        (place) =>
          fitsSheet(place) &&
          taken.every((other) => !overlaps(place, other, 1.5)),
      );
    if (!free) {
      unnumbered += 1;
      continue;
    }
    taken.push(free);
    labels.push({
      number: window.number,
      outlines: stencilOutlines(text, free.x, free.y, height),
    });
  }
  return { ...sheet, labels, title: titled, unnumbered };
}

/** Path data of closed outlines. */
export function outlinePath(outlines: readonly (readonly Point[])[]): string {
  return outlines
    .map(
      (outline) =>
        `M${outline.map(([x, y]) => `${tidy(x)} ${tidy(y)}`).join(" L")} Z`,
    )
    .join(" ");
}

/** A template made: its plate, counted from 0, its colour and its objects. */
export interface MadeTemplate {
  readonly plate: number;
  readonly order: number;
  readonly layer: Id;
  readonly name: ColorName | "print";
  readonly group: Id;
  readonly windows: number;
  readonly notched: readonly number[];
  readonly unnumbered: number;
  readonly turned: boolean;
}

/** The working area of a machine for a template, in mm, less a margin. */
const AREAS = {
  c1: { width: 304.8, height: 304.8 },
  x1: { width: 615, height: 320 },
} as const;

/**
 * The step that makes the templates of the design ironed on for a garment: each on a
 * plate of its own after the last, on a layer that cuts it, made on the C1 or the X1
 * by its material, on the X1 with the values of the library for it; the pieces of print
 * that needed a notch cut with it. Throws a
 * DocumentError as templatePlan does, where a template is larger than the working
 * area of its machine either way round, and where the plates would be too many.
 */
export function ironTemplateEdit(
  document: Document,
  template: IronTemplate,
  names: IronTemplateNames = IRON_TEMPLATE_NAMES,
  library: readonly Material[] = MATERIALS,
  modules: ProcessModules = DEFAULT_MODULES,
): {
  label: string;
  operations: Operation[];
  plan: TemplatePlan;
  templates: MadeTemplate[];
} {
  const plan = templatePlan(document, template);
  const machine = templateMachine(template.material);
  const area = AREAS[machine];
  const box = plan.box;
  const upright =
    box.width + 2 * PLATE_MARGIN <= area.width &&
    box.height + 2 * PLATE_MARGIN <= area.height;
  const turned =
    !upright &&
    box.height + 2 * PLATE_MARGIN <= area.width &&
    box.width + 2 * PLATE_MARGIN <= area.height;
  if (!(upright || turned)) {
    throw new DocumentError(
      `The template is ${tidy(box.width)} × ${tidy(box.height)} mm, larger than the ${area.width} × ${area.height} mm that the ${machine.toUpperCase()} cuts: make the design smaller, bring it nearer the ${EDGE_WORDS[plan.garment.edge.kind]}${machine === "c1" ? ", or make the template of plywood on the X1" : ""}.`,
      {
        key: machine === "c1" ? "refused.ironLargeC1" : "refused.ironLarge",
        values: {
          width: tidy(box.width),
          height: tidy(box.height),
          areaWidth: area.width,
          areaHeight: area.height,
          edge: EDGE_NAMES[plan.garment.edge.kind],
        },
      },
    );
  }
  const plates = platesOf(document);
  if (plates + plan.sheets.length > MAX_PLATES) {
    throw new DocumentError(
      `Each template goes on a plate of its own, and ${plan.sheets.length} take more plates than the ${MAX_PLATES} that a drawing has.`,
      {
        key: "refused.plates",
        values: { count: plan.sheets.length, most: MAX_PLATES },
      },
    );
  }
  const steps = running(document);
  const titles = plan.sheets.map((sheet) =>
    fill(names.template, {
      number: sheet.order,
      color: names.colors[sheet.name],
    }),
  );
  steps.run({
    type: "set-plates",
    plates: plates + plan.sheets.length,
    names: Array.from({ length: plates + plan.sheets.length }, (_, at) =>
      at < plates
        ? (document.plateNames?.[at] ?? "")
        : (titles[at - plates] as string).slice(0, 40),
    ),
  });
  // Each new plate is made on the template's machine where the artboard's is another.
  if ((document.artboard.machine ?? "") !== machine) {
    for (let at = plates; at < plates + plan.sheets.length; at += 1) {
      // A new plate has no machine of its own yet, so the step always changes it.
      const made = plateMachineEdit(
        steps.document(),
        at,
        machine,
      ) as PlatesEdit;
      for (const operation of made.operations) {
        steps.run(operation);
      }
    }
  }
  const laid = steps.document();
  const layer = steps.newId("layer");
  steps.run({
    type: "add-layer",
    layer: {
      id: layer,
      name: names.layer,
      visible: true,
      locked: false,
      process: "cut",
      ...(machine === "c1" ? { cutMode: "through" as const } : {}),
      ...templateLaser(template.material, library, modules),
      objects: [],
    },
    index: steps.layers().length,
  });
  const style = { fill: null, stroke: "#1971c2", strokeWidth: 0.1 };
  const made: MadeTemplate[] = [];
  // The printed pieces that took a notch, cut anew with it, on their plates.
  const notchedLines = new Map<Id, Map<number, Point[]>>();
  plan.sheets.forEach((sheet, at) => {
    const plate = plates + at;
    const corner: Point = [plateLeft(laid, plate), plateTop(laid, plate)];
    const onPlate = (points: readonly Point[]): Point[] =>
      points.map(
        ([x, y]): Point =>
          turned
            ? [
                corner[0] + PLATE_MARGIN + (box.y + box.height - y),
                corner[1] + PLATE_MARGIN + (x - box.x),
              ]
            : [
                corner[0] + PLATE_MARGIN + (x - box.x),
                corner[1] + PLATE_MARGIN + (y - box.y),
              ],
      );
    const title = titles[at] as string;
    const done = labelled(
      sheet,
      `${sheet.order} ${names.colors[sheet.name]}`.toUpperCase(),
    );
    const group = steps.newId("group");
    steps.run({ type: "add-group", group: { id: group, name: title } });
    const add = (name: string, outlines: readonly (readonly Point[])[]) => {
      const id = steps.newId("path");
      steps.run({
        type: "add-object",
        layer,
        index: steps.end(layer),
        object: {
          id,
          kind: "path",
          name,
          transform: [1, 0, 0, 1, 0, 0],
          style,
          process: null,
          group,
          d: outlinePath(outlines.map(onPlate)),
        },
      });
    };
    add(title, [done.outline]);
    for (const window of done.windows) {
      add(fill(names.window, { number: window.number }), [window.window]);
    }
    for (const label of done.labels) {
      add(fill(names.number, { number: label.number }), label.outlines);
    }
    if (done.title.length > 0) {
      add(fill(names.title, { template: title }), done.title);
    }
    for (const window of done.windows.filter((each) => each.notched)) {
      const lines = notchedLines.get(window.piece.object) ?? new Map();
      lines.set(window.piece.line, [...window.outline]);
      notchedLines.set(window.piece.object, lines);
    }
    made.push({
      plate,
      order: sheet.order,
      layer: sheet.layer.layer.id,
      name: sheet.name,
      group,
      windows: done.windows.length,
      notched: done.windows
        .filter((each) => each.notched)
        .map((each) => each.number),
      unnumbered: done.unnumbered,
      turned,
    });
  });
  // The pieces with a notch: their outlines on the garment back onto their plates.
  const design = boxOfPoints(
    plan.sheets.flatMap((sheet) =>
      sheet.layer.pieces.flatMap((p) => p.outline),
    ),
  );
  const toPlate =
    (plate: number) =>
    (points: readonly Point[]): Point[] =>
      points.map(
        ([x, y]): Point => [
          x - plan.garment.design.x + design.x + plateLeft(laid, plate),
          y - plan.garment.design.y + design.y + plateTop(laid, plate),
        ],
      );
  for (const [id, lines] of notchedLines) {
    const object = document.objects[id] as DrawObject;
    const piece = plan.sheets
      .flatMap((sheet) => sheet.windows)
      .find((each) => each.piece.object === id) as TemplateWindow;
    const own = objectLines(object).map((line, at) =>
      lines.has(at)
        ? toPlate(piece.piece.plate)(lines.get(at) as Point[])
        : line.points,
    );
    const layerOf = steps
      .layers()
      .find((each) => each.objects.includes(id)) as Layer;
    const index = layerOf.objects.indexOf(id);
    steps.run({ type: "remove-object", id });
    steps.run({
      type: "add-object",
      layer: layerOf.id,
      index,
      object: {
        id,
        kind: "path",
        name: object.name,
        transform: [1, 0, 0, 1, 0, 0],
        style: object.style,
        process: object.process,
        ...(object.group ? { group: object.group } : {}),
        d: outlinePath(own),
      },
    });
  }
  return {
    label: `Add ${plan.sheets.length} iron-on template(s)`,
    operations: steps.operations,
    plan,
    templates: made,
  };
}
