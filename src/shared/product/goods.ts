/**
 * What a design is made into, for its product picture and for the sheet that a customer
 * approves: plates put together, a mug, a tumbler, a bottle or a glass, a crystal, a
 * canvas or a thin panel, one flat plate, or an acrylic that glows in its base. It is
 * chosen from the machine, the material and the drawing, and whatever the user says
 * goes before that.
 *
 * What the user says is plain: a kind, sizes in mm, colours. A saved blank fills it the
 * same way, so nothing here knows where it came from.
 */

import { boxSeen } from "../document/check.ts";
import { closedOutlines } from "../document/clip-part.ts";
import { crystalOf, isCrystal } from "../document/crystal.ts";
import { cupOf, isRotary, X1_ROTARY } from "../document/cup.ts";
import { blankOn, blankPlates } from "../document/document-blank.ts";
import { type Look, mixColour } from "../document/look.ts";
import { isO1 } from "../document/machines.ts";
import {
  backAt,
  type Document,
  plateArtboard,
  plateCornerOf,
  platesOf,
} from "../document/model.ts";
import { colourByName, seeThrough } from "../document/own-look.ts";
import type { Point } from "../document/path-data.ts";
import { plateObjects, plateOf } from "../document/plate-objects.ts";
import { type Bounds, boundsOf, pieceLoops } from "../document/region.ts";
import { plateMarks } from "../solid/marks.ts";
import { SHOWN_THICKNESS } from "../solid/model.ts";
import { materialThickness, solidParts } from "../solid/parts.ts";
import {
  type Body,
  bestTurn,
  type MarkSpan,
  VESSELS,
  type Vessel,
  type VesselKind,
} from "./vessel.ts";

/** What a design can be made into. */
export const GOODS = [
  "piece",
  ...VESSELS,
  "crystal",
  "canvas",
  "panel",
  "flat",
  "night-light",
] as const;
export type GoodsKind = (typeof GOODS)[number];

/** The bases that light a crystal or an acrylic: none, of wood, or black. */
export const STANDS = ["none", "wood", "black"] as const;
export type Stand = (typeof STANDS)[number];

/** What the user says of what the design is made into, each optional: the rest comes from the drawing. */
export interface GoodsInput {
  readonly kind?: GoodsKind | undefined;
  /** Which of several, counted from 1: of the parts that the laser cuts, or the plate of the others. */
  readonly piece?: number | undefined;
  /** What a vessel is made of. */
  readonly body?: Body | undefined;
  /** The colour of its glaze or its coat, or of the sheet, as #rrggbb. */
  readonly colour?: string | undefined;
  /** The size in mm: of a vessel its whole height, of the others the plate or the canvas. */
  readonly width?: number | undefined;
  readonly height?: number | undefined;
  readonly depth?: number | undefined;
  /** The colour of the light, as #rrggbb, and whether it is on. */
  readonly light?: string | undefined;
  readonly lit?: boolean | undefined;
  readonly stand?: Stand | undefined;
  /** The size of the base, in mm. */
  readonly base?: BaseSize | undefined;
}

/** The size of a base, in mm. */
export interface BaseSize {
  readonly width: number;
  readonly depth: number;
  readonly height: number;
}

/** A plate of the design: one that the laser cuts, a blank traced on a scan, or a sheet as large as what is drawn. */
export interface Plate {
  readonly id: string;
  readonly name: string;
  /** The plate of the design that it is on, counted from 0. */
  readonly plate: number;
  readonly box: Bounds;
  readonly outline: readonly Point[];
  readonly holes: readonly (readonly Point[])[];
  readonly thickness: number;
}

/** A base with its light. */
export interface GoodsBase extends BaseSize {
  readonly stand: "wood" | "black";
  readonly light: string;
  readonly lit: boolean;
}

/** What a design is made into, worked out: what its picture and its sheet say of it. */
export type Goods =
  | { readonly kind: "piece" }
  | {
      readonly kind: VesselKind;
      readonly plate: number;
      readonly vessel: Vessel;
      readonly colour: string;
      readonly bare: boolean;
      readonly engraved: boolean;
      readonly engrave: string;
    }
  | {
      readonly kind: "crystal";
      readonly plate: number;
      readonly width: number;
      readonly height: number;
      readonly depth: number;
      readonly shape: "block" | "heart";
      readonly base: GoodsBase | null;
    }
  | {
      readonly kind: "canvas" | "panel";
      readonly plate: number;
      readonly box: Bounds;
      readonly depth: number;
      readonly sheet: string;
      readonly side: string;
    }
  | {
      readonly kind: "flat";
      readonly sheet: Plate;
      readonly colour: string | null;
    }
  | {
      readonly kind: "night-light";
      readonly sheet: Plate;
      /** How deep the plate sits in its base, in mm. */
      readonly sunk: number;
      readonly base: GoodsBase;
    };

/** The words of a name that say what a cup is. */
const CUP_WORDS: readonly (readonly [RegExp, VesselKind])[] = [
  [/\bwine|wein|sekt|champagn|prosecco/, "wine-glass"],
  [/bottle|flasche|flask/, "bottle"],
  [/tumbler|thermo|insulated|isolier/, "tumbler"],
  [/\bmug|tasse|becher|\bcup\b/, "mug"],
  [/glass|glas\b|gläs/, "glass"],
];

/** The words of a name that say what a cup is made of. */
const BODY_WORDS: readonly (readonly [RegExp, Body])[] = [
  [/glass|glas\b|gläs/, "glass"],
  [/steel|stahl|stainless|metal/, "steel"],
  [/ceramic|keramik|porcelain|porzellan|enamel|emaill/, "ceramic"],
];

/** Words for bare steel, that no coat covers. */
const STEEL_WORDS = /steel|stahl|stainless/;
const CANVAS_WORDS = /canvas|leinwand|keilrahmen/;
const PANEL_WORDS =
  /alumin|\balu|dibond|metal print|metallbild|acrylic print|acrylglasbild|foam ?board|forex|hartschaum/;

/** What each vessel is made of where nothing says it. */
const USUAL_BODY: Readonly<Record<VesselKind, Body>> = {
  mug: "ceramic",
  tumbler: "steel",
  bottle: "steel",
  glass: "glass",
  "wine-glass": "glass",
};

/** The glaze of a mug, and the coat of a tumbler: white to print on, black to engrave. */
const GLAZE = "#f4f3f0";
const WHITE_COAT = "#eeeeec";
const BLACK_COAT = "#1d1e20";
const STEEL = "#c3c7cb";

/** The light of a base unless asked: warm white. */
export const WARM_LIGHT = "#ffd9a0";
/** The light under a crystal unless asked: white. */
export const WHITE_LIGHT = "#eaf2ff";

/** The least height of a clear acrylic that shows as a night light, in mm: a key tag is none. */
const NIGHT_LIGHT = 70;

/** How deep the usual canvas and panel are, in mm. */
const DEPTHS = { canvas: 18, panel: 3 } as const;

/** The share of the artboard that a design fills, at least, where the artboard is the sheet that it goes onto. */
const FILLS = 0.6;

/** The room round a design on a sheet that nothing says the size of, as a share of its longer side. */
const ROOM = 0.1;

/** Why there is nothing to show of an empty drawing. */
export const NOTHING_DRAWN =
  "Nothing is drawn yet that the laser or the printer makes, so there is no product to show: draw the design first.";

/** The blank of a design and its material by their names, in small letters: a wine glass of the shelf says what it is. */
const nameOf = (document: Document) =>
  [blankOn(document)?.name, document.material?.name]
    .filter(Boolean)
    .join(" ")
    .toLowerCase()
    .normalize("NFC");

/** The box round what a plate marks and cuts, helpers and hidden layers left out; null for a plate without any. */
export function drawnBox(document: Document, plate: number): Bounds | null {
  const shown = new Map(
    document.layers.flatMap((layer) =>
      layer.objects.map((id) => [id, layer.visible ? layer.process : "none"]),
    ),
  );
  const corners = plateObjects(document, plate).flatMap((id): Point[] => {
    const object = document.objects[id];
    const made = object?.process ?? shown.get(id);
    const box =
      object && !object.helper && shown.get(id) !== "none" && made !== "none"
        ? boxSeen(object)
        : null;
    return box
      ? [
          [box.x, box.y],
          [box.x + box.width, box.y + box.height],
        ]
      : [];
  });
  return corners.length > 0 ? boundsOf([corners]) : null;
}

/** The plates, counted from 0, that anything is drawn on; the back of one counts with its front, as it is the same piece. */
function drawnPlates(document: Document): number[] {
  const plates = Array.from(
    { length: platesOf(document) },
    (_, plate) => plate,
  ).filter((plate) => drawnBox(document, plate) !== null);
  return [
    ...new Set(
      plates.map((plate) => (backAt(document, plate) ? plate - 1 : plate)),
    ),
  ];
}

/** The blanks that were traced on a scan and carry something, as plates. */
function tracedPlates(document: Document, thickness: number): Plate[] {
  return Object.values(document.objects).flatMap((object): Plate[] => {
    if (!object.traced) {
      return [];
    }
    const loops = closedOutlines(object).map(({ points }) => points);
    return pieceLoops(loops).map(({ outline, holes }): Plate => {
      const points = loops[outline] as readonly Point[];
      return {
        id: object.id,
        name: object.name,
        plate: plateOf(document, object.id),
        box: boundsOf([points]) as Bounds,
        outline: points,
        holes: holes.map((at) => loops[at] as readonly Point[]),
        thickness,
      };
    });
  });
}

/** The blanks of the user's shelf that have an outline of their own and carry something, as plates. */
function shelfPlates(document: Document, thickness: number): Plate[] {
  const blank = blankOn(document);
  const outlines = blank?.outline;
  if (!outlines) {
    return [];
  }
  return blankPlates(document)
    .filter((plate) => drawnBox(document, plate) !== null)
    .flatMap((plate) => {
      const [left, top] = plateCornerOf(document, plate);
      const loops = outlines.map((loop) =>
        loop.map(([x, y]): Point => [x + left, y + top]),
      );
      return pieceLoops(loops).map(({ outline, holes }): Plate => {
        const points = loops[outline] as readonly Point[];
        return {
          id: `blank ${plate + 1}`,
          name: blank.name,
          plate,
          box: boundsOf([points]) as Bounds,
          outline: points,
          holes: holes.map((at) => loops[at] as readonly Point[]),
          thickness,
        };
      });
    });
}

/**
 * The sheet that a design without an outline goes onto: of the size that the user says,
 * its middle that of the design; else the artboard where it is a blank of the shelf or
 * the design fills it, as one sets it to the size of a canvas; else as large as the design, with room round it where
 * it doesn't go to the edge.
 */
function sheetBox(
  document: Document,
  plate: number,
  { width, height }: GoodsInput,
  room: number,
): Bounds {
  const [left, top] = plateCornerOf(document, plate);
  const board = plateArtboard(document, plate);
  const drawn = drawnBox(document, plate) ?? {
    x: left,
    y: top,
    width: board.width,
    height: board.height,
  };
  if (width !== undefined || height !== undefined) {
    const [wide, high] = [width ?? drawn.width, height ?? drawn.height];
    return {
      x: drawn.x + (drawn.width - wide) / 2,
      y: drawn.y + (drawn.height - high) / 2,
      width: wide,
      height: high,
    };
  }
  if (
    blankOn(document) ||
    (drawn.width >= board.width * FILLS && drawn.height >= board.height * FILLS)
  ) {
    return { x: left, y: top, width: board.width, height: board.height };
  }
  const more = Math.max(drawn.width, drawn.height) * room;
  return {
    x: drawn.x - more,
    y: drawn.y - more,
    width: drawn.width + more * 2,
    height: drawn.height + more * 2,
  };
}

/** A box as a plate with four corners. */
function boxPlate(
  document: Document,
  plate: number,
  box: Bounds,
  thickness: number,
): Plate {
  const { x, y, width, height } = box;
  return {
    id: `plate ${plate + 1}`,
    name: document.material?.name ?? "",
    plate,
    box,
    outline: [
      [x, y],
      [x + width, y],
      [x + width, y + height],
      [x, y + height],
    ],
    holes: [],
    thickness,
  };
}

/** The single plates that a design gives: those that the laser cuts, else the blanks that were traced, else those of the shelf with an outline. */
export function flatPlates(
  document: Document,
  library: readonly { readonly id: string; readonly thickness: number }[] = [],
): Plate[] {
  const thickness = materialThickness(document, library) ?? SHOWN_THICKNESS;
  const cut = solidParts(document).map(
    (part): Plate => ({
      id: part.id,
      name: part.name,
      plate: part.plate,
      box: part.box,
      outline: part.outline,
      holes: part.holeLines,
      thickness,
    }),
  );
  if (cut.length > 0) {
    return cut;
  }
  const traced = tracedPlates(document, thickness);
  return traced.length > 0 ? traced : shelfPlates(document, thickness);
}

/**
 * What a design is made into, by itself: a crystal and a cup by the artboard; plates put
 * together where the design is assembled or gives several; one plate alone as it is, or
 * as a night light where it is clear, marked and high enough to stand in a base; else by
 * the words of the material a canvas or a panel, which an O1 prints without a cut. A
 * blank of the shelf says it by its name and its kind.
 */
export function goodsKind(document: Document): GoodsKind {
  const { artboard } = document;
  const name = nameOf(document);
  if (isCrystal(artboard)) {
    return "crystal";
  }
  if (isRotary(artboard.machine)) {
    const said = CUP_WORDS.find(([words]) => words.test(name))?.[1];
    return said ?? (cupOf(artboard).handle > 0 ? "mug" : "tumbler");
  }
  const parts = solidParts(document);
  if (
    parts.length > 1 ||
    Object.keys(document.assembly?.parts ?? {}).length > 0
  ) {
    return "piece";
  }
  if (CANVAS_WORDS.test(name)) {
    return "canvas";
  }
  const blank = blankOn(document)?.kind;
  if (blank === "picture" || blank === "light") {
    return blank === "picture" ? "panel" : "night-light";
  }
  const [plate] = flatPlates(document);
  if (plate) {
    return seeThrough(document) &&
      plate.box.height >= NIGHT_LIGHT &&
      plateMarks(document, plate.plate).length > 0
      ? "night-light"
      : "flat";
  }
  const { machine } = plateArtboard(document, drawnPlates(document)[0] ?? 0);
  return PANEL_WORDS.test(name) || (isO1(machine) && name === "")
    ? "panel"
    : "flat";
}

/** The vessel that a design round a cup goes onto. */
function vesselGoods(
  document: Document,
  kind: VesselKind,
  plate: number,
  input: GoodsInput,
): Goods {
  const { artboard } = document;
  const name = nameOf(document);
  const rotary = isRotary(artboard.machine);
  // A design on a flat artboard goes round a cup as wide as it is, its handle opposite.
  const cup = rotary
    ? cupOf(artboard)
    : {
        top: artboard.width / Math.PI,
        bottom: artboard.width / Math.PI,
        handle: 0,
      };
  const body =
    input.body ??
    BODY_WORDS.find(([words]) => words.test(name))?.[1] ??
    USUAL_BODY[kind];
  const engraved = rotary
    ? artboard.machine === X1_ROTARY
    : !isO1(artboard.machine);
  const said = input.colour ?? (body === "glass" ? null : colourByName(name));
  const bare = body === "steel" && said === null && STEEL_WORDS.test(name);
  const colour =
    said ??
    (body === "ceramic"
      ? GLAZE
      : body === "glass" || bare
        ? STEEL
        : engraved
          ? BLACK_COAT
          : WHITE_COAT);
  return {
    kind,
    plate,
    vessel: {
      kind,
      body,
      top: cup.top,
      bottom: cup.bottom,
      length: artboard.height,
      handle: cup.handle,
      height: input.height ?? null,
    },
    colour,
    bare,
    engraved,
    engrave: engraveOf(body, colour, bare),
  };
}

/** How light a colour is, from 0 to 1. */
function lightness(colour: string): number {
  const value = Number.parseInt(colour.slice(1), 16);
  return (
    (0.2126 * (value >> 16) +
      0.7152 * ((value >> 8) & 255) +
      0.0722 * (value & 255)) /
    255
  );
}

/** What a laser leaves on a vessel: frosted glass, the bare steel under a coat, dark on bare steel, and dark or light on a glaze. */
function engraveOf(body: Body, colour: string, bare: boolean): string {
  if (body === "glass") {
    return "#f3f6f8";
  }
  if (body === "steel") {
    return bare ? "#36393d" : "#d3d6da";
  }
  return lightness(colour) > 0.45 ? "#3b3b3d" : "#d9d6cf";
}

/** The look that the marks of a vessel are burnt in with, the same object for the same colours. */
const looks = new Map<string, Look>();

/** The look of a vessel, for the marks that a laser makes on it. */
export function vesselLook(colour: string, engrave: string): Look {
  const key = `${colour} ${engrave}`;
  const known = looks.get(key);
  if (known) {
    return known;
  }
  const look: Look = {
    material: "vessel",
    sheet: colour,
    grain: null,
    engrave,
    cut: engrave,
    score: mixColour(colour, engrave, 0.8),
  };
  looks.set(key, look);
  return look;
}

/** What a design is made into, with how many the drawing gives of it to choose from, and why it can't be, where it can't. */
export interface GoodsFound {
  readonly goods: Goods;
  readonly count: number;
  readonly reasons: readonly string[];
}

/** What a design is made into, as the user says and else as the drawing says; with why not, where it can't be. */
export function goodsOf(
  document: Document,
  input: GoodsInput = {},
  library: readonly { readonly id: string; readonly thickness: number }[] = [],
): GoodsFound {
  const kind = input.kind ?? goodsKind(document);
  const reasons: string[] = [];
  const { artboard } = document;
  let count = 1;
  /** The one of several that the user means. */
  const chosen = <T>(all: readonly T[], what: string): T => {
    count = all.length;
    const at = input.piece ?? 1;
    if (at > all.length) {
      reasons.push(
        `The design has ${all.length} ${what}, so there is no ${at}: give piece from 1 to ${all.length}.`,
      );
    }
    return all[Math.min(at, all.length) - 1] as T;
  };
  if (kind === "piece") {
    return { goods: { kind }, count, reasons };
  }
  const drawn = drawnPlates(document);
  if (drawn.length === 0) {
    reasons.push(NOTHING_DRAWN);
  }
  const plates = drawn.length > 0 ? drawn : [0];
  if (kind === "crystal") {
    if (!isCrystal(artboard)) {
      reasons.push(
        "The artboard is no block of crystal, so nothing is engraved inside one: set_artboard with the machine x1-crystal makes it one.",
      );
    }
    const { depth, shape } = crystalOf(artboard);
    const stand = input.stand ?? "none";
    const { width, height } = artboard;
    return {
      goods: {
        kind,
        plate: chosen(plates, "plates with a crystal"),
        width,
        height,
        depth,
        shape: shape ?? "block",
        base:
          stand === "none"
            ? null
            : {
                stand,
                light: input.light ?? WHITE_LIGHT,
                lit: input.lit ?? true,
                ...(input.base ?? {
                  width: Math.max(width * 1.12, width + 10),
                  depth: Math.max(depth * 1.2, depth + 10),
                  height: 22,
                }),
              },
      },
      count,
      reasons,
    };
  }
  if ((VESSELS as readonly string[]).includes(kind)) {
    return {
      goods: vesselGoods(
        document,
        kind as VesselKind,
        chosen(plates, "plates with a design"),
        input,
      ),
      count,
      reasons,
    };
  }
  if (kind === "canvas" || kind === "panel") {
    const plate = chosen(plates, "plates with a design");
    return {
      goods: {
        kind,
        plate,
        box: sheetBox(document, plate, input, 0),
        depth: input.depth ?? DEPTHS[kind],
        sheet: input.colour ?? (kind === "canvas" ? "#f7f5f0" : "#f5f5f5"),
        side: kind === "canvas" ? "#f2efe8" : "#c9ccd0",
      },
      count,
      reasons,
    };
  }
  const cut = flatPlates(document, library);
  const thickness =
    input.depth ?? materialThickness(document, library) ?? SHOWN_THICKNESS;
  let sheet: Plate;
  if (cut.length > 0) {
    sheet = { ...chosen(cut, "parts"), thickness };
  } else {
    const plate = chosen(plates, "plates with a design");
    sheet = boxPlate(
      document,
      plate,
      sheetBox(document, plate, input, ROOM),
      thickness,
    );
  }
  if (kind === "flat") {
    return {
      goods: { kind, sheet, colour: input.colour ?? null },
      count,
      reasons,
    };
  }
  const stand = input.stand ?? "wood";
  const size = input.base ?? {
    width: Math.max(sheet.box.width * 1.06, sheet.box.width + 14),
    depth: Math.max(46, thickness * 6),
    height: 28,
  };
  return {
    goods: {
      kind: "night-light",
      sheet,
      sunk: Math.min(8, size.height * 0.4, sheet.box.height * 0.1),
      base: {
        ...size,
        // An acrylic without a base doesn't glow: it is a flat piece then.
        stand: stand === "none" ? "wood" : stand,
        light: input.light ?? WARM_LIGHT,
        lit: input.lit ?? true,
      },
    },
    count,
    reasons,
  };
}

/** How the marks of a vessel lie round it, for the side that it shows best. */
export function markSpans(document: Document, plate: number): MarkSpan[] {
  const [left] = plateCornerOf(document, plate);
  const { width } = document.artboard;
  return plateMarks(document, plate).flatMap(({ object }) => {
    const box = boxSeen(object);
    return box
      ? [
          {
            from: (box.x - left) / width,
            to: (box.x + box.width - left) / width,
            weight: Math.max(1, box.width * box.height),
          },
        ]
      : [];
  });
}

/** From where a vessel shows best, in degrees round it. */
export function vesselTurn(
  document: Document,
  plate: number,
  handle: number,
): number {
  return bestTurn(markSpans(document, plate), handle);
}
