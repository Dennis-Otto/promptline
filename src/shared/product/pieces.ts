/**
 * How many pieces a drawing holds, for the page that a customer approves: a drawing with
 * three mugs on three plates is three pieces, so that the page lists the texts of all of
 * them, and its price is that of as many drawings as give the quantity. And the back of
 * a sheet that has two sides, which belongs to the same piece as its front. Plain
 * functions, for the page and for its tests.
 */
import {
  type Document,
  type DrawObject,
  plateCornerOf,
} from "../document/model.ts";
import type { Point } from "../document/path-data.ts";
import { type Bounds, boundsOf } from "../document/region.ts";
import { backOf, blankOf, turnMatrix } from "../document/sides.ts";
import type { Text } from "../i18n.ts";
import { type SolidPart, solidParts } from "../solid/parts.ts";
import {
  drawnBox,
  type Goods,
  type GoodsFound,
  type GoodsInput,
  goodsOf,
  type Plate,
} from "./goods.ts";

/** Each of what the drawing gives: the one that the user chose, else all of them. */
export function eachGoods(
  document: Document,
  input: GoodsInput,
  library: Parameters<typeof goodsOf>[2],
  { goods, count }: Pick<GoodsFound, "goods" | "count">,
): readonly Goods[] {
  return input.piece !== undefined || count === 1
    ? [goods]
    : Array.from(
        { length: count },
        (_, at) =>
          goodsOf(document, { ...input, piece: at + 1 }, library).goods,
      );
}

/** Whether place_parts put the parts of a drawing together, as one product. */
export const isAssembled = ({ assembly }: Document): boolean =>
  Object.keys(assembly?.parts ?? {}).length > 0;

/** How much the sides of two parts may differ, in mm, and their areas, as a share, where they are alike. */
const ALIKE_SIDE = 0.5;
const ALIKE_AREA = 0.01;

/** Whether all of the parts have the size of the first, either way round, as copies have it. */
function alike(parts: readonly SolidPart[]): boolean {
  const sides = ({ box }: SolidPart) =>
    [box.width, box.height].sort((a, b) => a - b) as [number, number];
  const first = parts[0] as SolidPart;
  const [short, long] = sides(first);
  return parts.every((part) => {
    const [low, high] = sides(part);
    return (
      Math.abs(low - short) < ALIKE_SIDE &&
      Math.abs(high - long) < ALIKE_SIDE &&
      Math.abs(part.area - first.area) <= first.area * ALIKE_AREA
    );
  });
}

/** What a quantity takes of the drawing. */
export interface Drawings {
  /** How many times the drawing is made for it; null where that isn't clear. */
  readonly times: number | null;
  /** How many pieces the drawing gives each time; null where that isn't clear. */
  readonly pieces: number | null;
}

/** How many outlines the parts come from, where each is one of a name of its own; null where not. */
function namedParts(
  { objects }: Document,
  parts: readonly SolidPart[],
): number | null {
  // The letters of a name may be parts of their own, of the one outline.
  const outlines = new Set(
    parts.map(({ sources }) => (sources[0] as { object: string }).object),
  );
  const names = new Set<string>();
  for (const id of outlines) {
    const object = objects[id] as DrawObject;
    if (object.kind === "path" && object.lettering) {
      names.add(object.lettering.text);
    }
  }
  return names.size === outlines.size ? names.size : null;
}

/**
 * How many pieces the drawing gives; null where that isn't clear: parts that lie beside
 * each other without being put together may be those of one product or a piece each, even
 * two that are alike, as the feet of a stand are. Each is one where it has a name of its
 * own, or where the user says that it is a flat sheet and all are alike.
 */
export function piecesOf(
  document: Document,
  { goods, count }: Pick<GoodsFound, "goods" | "count">,
): number | null {
  if (isAssembled(document)) {
    return 1;
  }
  const parts = solidParts(document);
  if (parts.length > 1) {
    return (
      namedParts(document, parts) ??
      (goods.kind !== "piece" && alike(parts) ? parts.length : null)
    );
  }
  // The copies of a series on the board have no outline that says how many they are.
  return count === 1 && document.series ? null : count;
}

/**
 * How many times a drawing is made for a quantity: as often as it takes, rounded up,
 * where the drawing holds several pieces already. Not clear where the page is for one of
 * several, where the parts of the drawing may be one product or several, and where fewer
 * are asked for than it holds, as two may be two of them or two sets.
 */
export function drawingsFor(
  document: Document,
  found: Pick<GoodsFound, "goods" | "count">,
  chosen: boolean,
  quantity: number,
): Drawings {
  if (chosen && found.count > 1) {
    return { times: null, pieces: found.count };
  }
  const pieces = piecesOf(document, found);
  if (quantity === 1) {
    return { times: 1, pieces };
  }
  return {
    times:
      pieces === null || quantity < pieces
        ? null
        : Math.ceil(quantity / pieces),
    pieces,
  };
}

/** What the price of the quote is for, for the user alone: the page says it to no customer. */
export function quotedText({ times, pieces }: Drawings, text: Text): string {
  return times === null
    ? text("approval.priceUnclear")
    : pieces === null
      ? text("approval.priceOnce")
      : text("approval.priceFor", { times, pieces: times * pieces });
}

/**
 * The back of a sheet, on the plate that holds it, the sheet turned over as it lies
 * there; null for a sheet of one side, and for one whose back is empty.
 */
export function sheetBack(document: Document, sheet: Plate): Plate | null {
  const back = backOf(document, sheet.plate);
  const blank = back && blankOf(document, back);
  if (!blank || !drawnBox(document, back.plate)) {
    return null;
  }
  const [left, top] = plateCornerOf(document, sheet.plate);
  const [x, y] = plateCornerOf(document, back.plate);
  const [a, , , d, e, f] = turnMatrix(blank, back.flip);
  // Mirrored, so in the other order to run the same way round.
  const over = (points: readonly Point[]) =>
    points
      .map(([u, v]): Point => [a * (u - left) + e + x, d * (v - top) + f + y])
      .reverse();
  const outline = over(sheet.outline);
  return {
    ...sheet,
    id: `${sheet.id} back`,
    plate: back.plate,
    box: boundsOf([outline]) as Bounds,
    outline,
    holes: sheet.holes.map(over),
  };
}

/** A flat sheet as one sees it from its back; whatever has no back as it is. */
export function fromBack<G extends Goods>(document: Document, goods: G): G {
  const back = goods.kind === "flat" ? sheetBack(document, goods.sheet) : null;
  return back ? { ...goods, sheet: back } : goods;
}
