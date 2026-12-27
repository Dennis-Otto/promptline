/**
 * What a customer checks before a product is made, read from the drawing: the texts and
 * the names in it spelled out in plain letters, its size, its material and how it is
 * made, in the words of a customer rather than of a machine. The sheet to approve
 * (approval-page.ts) shows it beside the pictures.
 */
import { boxSeen } from "../document/check.ts";
import { codeSummary } from "../document/code-spec.ts";
import { isO1 } from "../document/machines.ts";
import type { Material } from "../document/materials.ts";
import {
  type Document,
  type DrawObject,
  type Process,
  plateArtboard,
} from "../document/model.ts";
import { colourWord } from "../document/own-look.ts";
import { plateOf } from "../document/plate-objects.ts";
import type { Bounds } from "../document/region.ts";
import { placeholders } from "../document/series.ts";
import { backOf } from "../document/sides.ts";
import {
  formatNumber,
  type Locale,
  type MessageKey,
  type Text,
  textOf,
} from "../i18n.ts";
import { isLetter } from "../solid/marks.ts";
import { solidModel } from "../solid/model.ts";
import { drawnBox, type Goods, type GoodsKind } from "./goods.ts";
import { piecesOf, sheetBack } from "./pieces.ts";
import { vesselShape } from "./vessel.ts";

/** A text of the design as the customer reads it: how often it is there, and whether a code says it. */
export interface ApprovalText {
  readonly text: string;
  readonly times: number;
  readonly code: boolean;
}

/** What the drawing says of the product, in the language of the sheet. */
export interface ApprovalFacts {
  /** What it is, such as a mug. */
  readonly product: string;
  readonly texts: readonly ApprovalText[];
  /** The placeholders that no name has taken the place of yet, such as Name. */
  readonly open: readonly string[];
  readonly size: readonly string[];
  readonly material: string | null;
  readonly colour: string | null;
  readonly making: readonly string[];
  /** Whose texts these are: how many pieces the drawing gives, and how many of them the pictures show. */
  readonly pieces: number;
  readonly pictured: number;
}

/** An object that the product shows, and the process that makes it. */
interface Shown {
  readonly object: DrawObject;
  readonly process: Process;
  readonly plate: number;
  readonly box: Bounds;
}

/** What a product is called, such as Mug; by the other words where plates or one plate are anything, as their kind names none. */
export function goodsName(
  kind: GoodsKind,
  text: Text,
  other: "approval.single" | "product.title",
): string {
  return text(
    kind === "piece" || kind === "flat" ? other : `product.kind.${kind}`,
  );
}

/** Where a text lies whose font hasn't drawn it yet: the customer checks it all the same. */
const NOWHERE: Bounds = { x: 0, y: 0, width: 0, height: 0 };

/** How far apart two texts may stand, in mm, and still be read as one line. */
const LINE = 4;

/** A face of a product: the plate that it is drawn on, and its box there; all of the plate where it has none. */
interface Face {
  readonly plate: number;
  readonly box: Bounds | null;
}

/** The faces of a product, its back too where the drawing has one; null for all that is drawn. */
function facesOf(document: Document, goods: Goods): readonly Face[] | null {
  if (goods.kind === "piece") {
    return null;
  }
  if ("sheet" in goods && typeof goods.sheet !== "string") {
    const back = sheetBack(document, goods.sheet);
    return back ? [goods.sheet, back] : [goods.sheet];
  }
  const { plate } = goods as { readonly plate: number };
  return [
    { plate, box: null },
    ...(backOf(document, plate) ? [{ plate: plate + 1, box: null }] : []),
  ];
}

/** The objects of the products, as one reads them: line by line, each from the left. */
function shownObjects(document: Document, all: readonly Goods[]): Shown[] {
  const found = all.map((goods) => facesOf(document, goods));
  const faces = found.includes(null)
    ? null
    : (found as readonly (readonly Face[])[]).flat();
  const inside = (area: Bounds, box: Bounds) => {
    const x = box.x + box.width / 2 - area.x;
    const y = box.y + box.height / 2 - area.y;
    return x >= 0 && y >= 0 && x <= area.width && y <= area.height;
  };
  return document.layers
    .filter((layer) => layer.visible)
    .flatMap((layer) =>
      layer.objects.flatMap((id): Shown[] => {
        const object = document.objects[id];
        const process = object?.process ?? layer.process;
        if (
          !object ||
          object.helper ||
          process === "none" ||
          isLetter(object, layer)
        ) {
          return [];
        }
        const plate = plateOf(document, id);
        const box = boxSeen(object) ?? NOWHERE;
        return faces === null ||
          faces.some(
            (face) =>
              face.plate === plate &&
              (face.box === null || inside(face.box, box)),
          )
          ? [{ object, process, plate, box }]
          : [];
      }),
    )
    .sort((a, b) => {
      const down = a.box.y - b.box.y;
      return (
        a.plate - b.plate || (Math.abs(down) > LINE ? down : a.box.x - b.box.x)
      );
    });
}

/** The texts of the product: of its texts, of the names marked in its outlines, and what its codes say. */
function textsOf(shown: readonly Shown[]): ApprovalText[] {
  const found = new Map<string, ApprovalText>();
  for (const { object } of shown) {
    const code = object.kind === "path" ? object.code?.content : undefined;
    const said: string = code
      ? code.kind === "text"
        ? code.text
        : codeSummary(code)
      : object.kind === "text"
        ? object.text
        : object.kind === "path"
          ? (object.lettering?.text ?? "")
          : "";
    const text = said
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line !== "")
      .join("\n");
    if (text !== "") {
      const key = `${code !== undefined} ${text}`;
      found.set(key, {
        text,
        times: (found.get(key)?.times ?? 0) + 1,
        code: code !== undefined,
      });
    }
  }
  return [...found.values()];
}

/** Sizes as a customer reads them: in cm from 10 cm on, else in mm, joined by ×. */
export function sizeText(sizes: readonly number[], locale: Locale): string {
  const cm = Math.max(...sizes) >= 100;
  return `${sizes
    .map((size) =>
      formatNumber(locale, String(Number((cm ? size / 10 : size).toFixed(1)))),
    )
    .join(" × ")} ${cm ? "cm" : "mm"}`;
}

/** The lines of the size of the product. */
function sizeOf(
  document: Document,
  goods: Goods,
  library: readonly Material[],
  locale: Locale,
): string[] {
  const text = textOf(locale);
  const size = (...sizes: number[]) => sizeText(sizes, locale);
  const thick = (depth: number) =>
    text("approval.thick", { depth: sizeText([depth], locale) });
  switch (goods.kind) {
    case "piece": {
      const model = solidModel(document, library);
      const [width, depth, height] = [0, 1, 2].map(
        (at) => (model.max[at] as number) - (model.min[at] as number),
      ) as [number, number, number];
      return model.assembled
        ? [text("approval.box", { size: size(width, depth, height) })]
        : [text("approval.parts", { count: model.parts.length })];
    }
    case "crystal":
      return [
        text("approval.block", {
          size: size(goods.width, goods.height, goods.depth),
        }),
        ...(goods.base
          ? [
              text("approval.base", {
                size: size(
                  goods.base.width,
                  goods.base.depth,
                  goods.base.height,
                ),
              }),
            ]
          : []),
      ];
    case "canvas":
    case "panel":
      return [
        `${size(goods.box.width, goods.box.height)}, ${
          goods.kind === "canvas"
            ? text("approval.deep", { depth: sizeText([goods.depth], locale) })
            : thick(goods.depth)
        }`,
      ];
    case "flat":
      return [
        `${size(goods.sheet.box.width, goods.sheet.box.height)}, ${thick(goods.sheet.thickness)}`,
      ];
    case "night-light":
      return [
        text("approval.plate", {
          size: `${size(goods.sheet.box.width, goods.sheet.box.height)}, ${thick(goods.sheet.thickness)}`,
        }),
        text("approval.base", {
          size: size(goods.base.width, goods.base.depth, goods.base.height),
        }),
      ];
    default: {
      const { top, bottom } = goods.vessel;
      const { height } = vesselShape(goods.vessel);
      const design = drawnBox(document, goods.plate);
      const one = (value: number) => sizeText([value], locale);
      return [
        // A few tenths of a mm are the glaze, not a cone.
        Math.abs(top - bottom) < 1.5
          ? text("approval.round", { across: one(top), height: one(height) })
          : text("approval.cone", {
              top: one(top),
              bottom: one(bottom),
              height: one(height),
            }),
        ...(design
          ? [
              text("approval.design", {
                size: size(design.width, design.height),
              }),
            ]
          : []),
      ];
    }
  }
}

/** The size of the product shown; what another of the pieces has otherwise is said to be that of the one shown. */
function sizesOf(
  document: Document,
  goods: Goods,
  all: readonly Goods[],
  library: readonly Material[],
  locale: Locale,
): string[] {
  const others = all.map((each) => sizeOf(document, each, library, locale));
  return sizeOf(document, goods, library, locale).map((line, at) =>
    others.every((lines) => lines[at] === line)
      ? line
      : textOf(locale)("approval.sizeShown", { size: line }),
  );
}

/** The name of the material: that of the drawing, else what such a product is made of; null where nothing says it. */
function materialOf(
  document: Document,
  goods: Goods,
  library: readonly Material[],
  locale: Locale,
): string | null {
  const text = textOf(locale);
  const { material } = document;
  if (material) {
    return (
      library.find((each) => each.id === material.id)?.name[locale] ??
      material.name
    );
  }
  if ("vessel" in goods) {
    return text(`approval.body.${goods.vessel.body}`);
  }
  return goods.kind === "canvas" || goods.kind === "crystal"
    ? text(`approval.of.${goods.kind}`)
    : null;
}

/** A way that a product is made, by the key of its words. */
type MadeWay = Extract<MessageKey, `approval.made.${string}`>;

/** How the product is made, each way once, in plain words. */
function makingOf(
  document: Document,
  goods: Goods,
  shown: readonly Shown[],
  locale: Locale,
): string[] {
  const text = textOf(locale);
  if (goods.kind === "crystal") {
    return [text("approval.made.inside")];
  }
  const engraved: MadeWay =
    "vessel" in goods && goods.vessel.body === "glass"
      ? "approval.made.frosted"
      : "vessel" in goods && goods.vessel.body === "steel" && !goods.bare
        ? "approval.made.steel"
        : goods.kind === "night-light"
          ? "approval.made.glowing"
          : "approval.made.engraved";
  const marks: MadeWay[] = [];
  const outlines: MadeWay[] = [];
  for (const { process, plate } of shown) {
    const { machine } = plateArtboard(document, plate);
    const prints = isO1(machine) || process === "print-and-cut";
    const cuts = process === "cut" || process === "print-and-cut";
    // A design round a vessel is made by its rotary, whatever flat artboard it was drawn on.
    if ("vessel" in goods) {
      marks.push(goods.engraved ? engraved : "approval.made.printed");
      continue;
    }
    if (prints) {
      marks.push("approval.made.printed");
    } else if (!cuts && machine !== "c1") {
      marks.push(process === "score" ? "approval.made.scored" : engraved);
    }
    if (cuts && !isO1(machine)) {
      outlines.push(
        machine === "c1" ? "approval.made.knife" : "approval.made.cut",
      );
    }
  }
  // What is on it first, then its shape, wherever each lies on the plate.
  return [...new Set([...marks, ...outlines])].map((way) => text(way));
}

/**
 * What the drawing says of the product that a customer approves, in the language of the
 * sheet. `all` are the products that the page is for, where the drawing gives several: the
 * customer checks the texts of each of them, though the pictures show one.
 */
export function approvalFacts(
  document: Document,
  goods: Goods,
  library: readonly Material[],
  locale: Locale,
  all: readonly Goods[] = [goods],
): ApprovalFacts {
  const text = textOf(locale);
  const shown = shownObjects(document, all);
  // Parts that lie on their plates show all in one picture, whether one or several pieces.
  const lying =
    goods.kind === "piece" ? piecesOf(document, { goods, count: 1 }) : null;
  // The colour of a glaze or a coat, or one that the user gave a sheet; glass and bare
  // metal are of their own.
  const colour =
    "vessel" in goods
      ? goods.vessel.body === "glass" || goods.bare
        ? null
        : goods.colour
      : goods.kind === "flat"
        ? goods.colour
        : null;
  return {
    product: goodsName(goods.kind, text, "approval.single"),
    texts: textsOf(shown),
    open: placeholders(
      document,
      shown.map(({ object }) => object.id),
    ),
    size: sizesOf(document, goods, all, library, locale),
    material: materialOf(document, goods, library, locale),
    colour: colour && text(`colour.${colourWord(colour)}`),
    making: makingOf(document, goods, shown, locale),
    pieces: lying ?? all.length,
    pictured: lying ?? 1,
  };
}
