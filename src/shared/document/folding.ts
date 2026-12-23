/**
 * Folding things of paper and board for the cutter: a box with a tuck at each end, a
 * greeting card folded once, and an envelope for a card. Each is one closed outline to
 * cut and the lines to fold along, which the C1 presses into the board with its scoring
 * tool and the X1 engraves lightly. Its group keeps the numbers, so that a change draws
 * both again. Plain functions, so that the window and the chat make the same.
 */

import { c1ToolOf } from "./c1-tools.ts";
import { boxOf } from "./check.ts";
import { type Document, type DrawObject, type Id, newId } from "./model.ts";
import { apply, type Operation } from "./operations.ts";
import { CUT_LAYERS } from "./print-cut.ts";
import { boundsOf, outlinesOfData } from "./region.ts";

/** The things that fold, by their kind. */
export const FOLDING_KINDS = ["box", "card", "envelope"] as const;
export type FoldingKind = (typeof FOLDING_KINDS)[number];

/** Where a card folds: at its left side, as a book opens, or at its top. */
export const CARD_FOLDS = ["side", "top"] as const;
export type CardFold = (typeof CARD_FOLDS)[number];

/** A box with a tuck at each end, its tucks on opposite sides, as most cartons are. */
export interface FoldingBox {
  readonly kind: "box";
  /** The length, the width and the height inside, in mm, which its panels are the board larger than. */
  readonly length: number;
  readonly width: number;
  readonly height: number;
  /** The thickness of the board in mm, which the walls, the tucks and the flaps leave room for. */
  readonly thickness: number;
  /** How wide the flap is that glues the box shut along its height, in mm. */
  readonly glue: number;
}

/** A card folded once, by the size it has folded. */
export interface FoldingCard {
  readonly kind: "card";
  readonly width: number;
  readonly height: number;
  readonly fold: CardFold;
}

/** An envelope, by the size of the card that goes into it. */
export interface FoldingEnvelope {
  readonly kind: "envelope";
  readonly width: number;
  readonly height: number;
}

export type Folding = FoldingBox | FoldingCard | FoldingEnvelope;

/**
 * What each kind starts with: a small carton of thin board, and a card of A6 with its
 * envelope, which opens at its long side, so that it fits onto a sheet of A4.
 */
export const FOLDING_DEFAULTS: {
  readonly box: FoldingBox;
  readonly card: FoldingCard;
  readonly envelope: FoldingEnvelope;
} = {
  box: {
    kind: "box",
    length: 60,
    width: 40,
    height: 100,
    thickness: 0.4,
    glue: 12,
  },
  card: { kind: "card", width: 105, height: 148, fold: "side" },
  envelope: { kind: "envelope", width: 148, height: 105 },
};

/** The room around the card in its envelope, on each side, in mm. */
export const ENVELOPE_ROOM = 3;

/** The longest side that a folding thing takes, in mm, so that a typo can't fill a hall. */
export const MAX_FOLDING = 2000;

type Point = readonly [number, number];

/** The outline to cut and the lines to fold, from the top left corner of the whole. */
export interface FoldingLines {
  readonly width: number;
  readonly height: number;
  /** The outline as path data, closed. */
  readonly cut: string;
  /** The folds as path data, each a line or, for the envelope, the panel they surround. */
  readonly folds: string;
}

const tidy = (value: number) => Math.round(value * 10_000) / 10_000 + 0;

/** A closed outline through the points, moved by the corner, without repeated points, the last and the first among them. */
function outline(points: readonly Point[], dx: number, dy: number): string {
  const kept = points.filter(([x, y], at) => {
    const [px, py] = points.at(at - 1) as Point;
    return x !== px || y !== py;
  });
  return `${kept
    .map(
      ([x, y], at) => `${at === 0 ? "M" : "L"}${tidy(x + dx)} ${tidy(y + dy)}`,
    )
    .join(" ")} Z`;
}

/** Lines, each from one point to the next, moved by the corner. */
function lines(
  segments: readonly (readonly [Point, Point])[],
  dx: number,
  dy: number,
): string {
  return segments
    .map(
      ([[x0, y0], [x1, y1]]) =>
        `M${tidy(x0 + dx)} ${tidy(y0 + dy)} L${tidy(x1 + dx)} ${tidy(y1 + dy)}`,
    )
    .join(" ");
}

/**
 * The box: from the left, the glue flap and the front, a side, the back and the other
 * side. The back carries the lid and its tuck on top, the front the bottom and its tuck
 * below; the sides carry a dust flap at each end.
 *
 * The board folds about its middle, so that two walls stand the distance of their folds
 * less its thickness apart: each wall is as wide as the inside and the board, for the
 * sizes to be those inside. A tuck goes in behind the wall across, so that the lid and
 * the bottom are as deep as the inside, no deeper. The sides end the board's thickness
 * before the lid and the bottom at each end, whose flaps lie under them, and the walls
 * are that much higher. The tucks and the dust flaps stay the thickness of the board
 * inside their panels.
 */
function boxLines(box: FoldingBox): FoldingLines {
  const { length, width, height, thickness: t, glue: g } = box;
  const l = length + t;
  const w = width + t;
  // From the fold of the lid to that of the bottom: the inside, half a board of each
  // dust flap and a whole one of the lid and the bottom beyond them.
  const h = height + 3 * t;
  const a = l + w;
  const b = 2 * l + w;
  const e = 2 * l + 2 * w;
  const lid = width;
  const tuck = Math.min(width / 2, height / 2, 30);
  const chamfer = Math.min(tuck / 2, (l - 2 * t) / 4);
  const dust = Math.min(l / 2 - t, w / 2);
  const slant = Math.min(dust / 2, (w - 2 * t) / 4);
  const glueSlant = Math.min(g, height / 4);
  const top = -(lid + tuck);
  const bottom = h + lid + tuck;
  // Where the sides end, below the lid and above the bottom.
  const under = t;
  const over = h - t;
  const points: Point[] = [
    [0, 0],
    [l, 0],
    [l, under],
    [l + t + slant, under - dust],
    [a - t - slant, under - dust],
    [a, under],
    [a, -lid],
    [a + t, -lid],
    [a + t, top + chamfer],
    [a + t + chamfer, top],
    [b - t - chamfer, top],
    [b - t, top + chamfer],
    [b - t, -lid],
    [b, -lid],
    [b, under],
    [b + t + slant, under - dust],
    [e - t - slant, under - dust],
    [e, under],
    [e, over],
    [e - t - slant, over + dust],
    [b + t + slant, over + dust],
    [b, over],
    [b, h],
    [a, h],
    [a, over],
    [a - t - slant, over + dust],
    [l + t + slant, over + dust],
    [l, over],
    [l, h + lid],
    [l - t, h + lid],
    [l - t, bottom - chamfer],
    [l - t - chamfer, bottom],
    [t + chamfer, bottom],
    [t, bottom - chamfer],
    [t, h + lid],
    [0, h + lid],
    [0, over],
    [-g, over - glueSlant],
    [-g, under + glueSlant],
    [0, under],
  ];
  const across = (y: number, from: number, to: number) =>
    [
      [from, y],
      [to, y],
    ] as const;
  const folds: (readonly [Point, Point])[] = [
    // The walls, then the lid with its tuck, the bottom with its tuck, and the dust flaps.
    ...[0, l, a, b].map(
      (x) =>
        [
          [x, under],
          [x, over],
        ] as const,
    ),
    across(0, a, b),
    across(-lid, a + t, b - t),
    across(h, 0, l),
    across(h + lid, t, l - t),
    across(under, l, a),
    across(under, b, e),
    across(over, l, a),
    across(over, b, e),
  ];
  return {
    width: tidy(g + e),
    height: tidy(bottom - top),
    cut: outline(points, g, -top),
    folds: lines(folds, g, -top),
  };
}

/** The card: twice as wide, or twice as high, as it is folded, with the fold between. */
function cardLines(card: FoldingCard): FoldingLines {
  const { width: w, height: h } = card;
  const side = card.fold === "side";
  const width = side ? 2 * w : w;
  const height = side ? h : 2 * h;
  return {
    width: tidy(width),
    height: tidy(height),
    cut: outline(
      [
        [0, 0],
        [width, 0],
        [width, height],
        [0, height],
      ],
      0,
      0,
    ),
    folds: lines(
      [
        side
          ? [
              [w, 0],
              [w, h],
            ]
          : [
              [0, h],
              [w, h],
            ],
      ],
      0,
      0,
    ),
  };
}

/**
 * The panel of an envelope and how far its flaps reach, in mm: those of the sides far
 * enough to glue the bottom flap onto, the top flap about a third of the way down, and
 * the bottom flap up to where the top one covers a strip of it to glue. What each flap
 * narrows by towards its end is no more than the flaps of the sides reach, so that the
 * four leave no part of the card uncovered.
 */
function envelopeSizes(envelope: FoldingEnvelope) {
  const w = envelope.width + 2 * ENVELOPE_ROOM;
  const h = envelope.height + 2 * ENVELOPE_ROOM;
  const side = Math.min(w / 4, SIDE_FLAP);
  const above = 0.35 * h;
  const below = Math.min(h, h - above + Math.max(LEAST_STRIP, h / 10));
  return { w, h, side, above, below };
}

/** How far the flaps of the sides of an envelope reach at most, in mm. */
const SIDE_FLAP = 25;

/** How wide the strip is at least that the top flap of an envelope covers of the bottom one, in mm. */
const LEAST_STRIP = 10;

/**
 * The envelope: a panel with room around the card, a flap on each of its sides, which
 * fold in in turn: the sides, the bottom over them, and the top that closes it, over
 * the end of the bottom. The flaps narrow towards their ends, so that they don't meet in
 * the corners.
 */
function envelopeLines(envelope: FoldingEnvelope): FoldingLines {
  const { w, h, side, above, below } = envelopeSizes(envelope);
  const sideSlant = Math.min(side, h / 4);
  const belowSlant = Math.min(side, below / 2);
  const aboveSlant = Math.min(side, w / 5);
  const points: Point[] = [
    [0, 0],
    [aboveSlant, -above],
    [w - aboveSlant, -above],
    [w, 0],
    [w + side, sideSlant],
    [w + side, h - sideSlant],
    [w, h],
    [w - belowSlant, h + below],
    [belowSlant, h + below],
    [0, h],
    [-side, h - sideSlant],
    [-side, sideSlant],
  ];
  return {
    width: tidy(w + 2 * side),
    height: tidy(above + h + below),
    cut: outline(points, side, above),
    folds: outline(
      [
        [0, 0],
        [w, 0],
        [w, h],
        [0, h],
      ],
      side,
      above,
    ),
  };
}

/**
 * The panel that faces out in front once the thing is folded, from the top left corner
 * of the whole, in mm, which a name or an address goes on: the right half of a card
 * folded at its side, the lower half of one folded at its top (whose upper half then
 * stands upside down at the back), the panel of an envelope whose flaps fold behind
 * it; null for a box.
 */
export function foldingFront(
  folding: Folding,
): { x: number; y: number; width: number; height: number } | null {
  if (folding.kind === "card") {
    const { width: w, height: h } = folding;
    return folding.fold === "side"
      ? { x: w, y: 0, width: w, height: h }
      : { x: 0, y: h, width: w, height: h };
  }
  if (folding.kind === "envelope") {
    const { w, h, side, above } = envelopeSizes(folding);
    return { x: side, y: above, width: w, height: h };
  }
  return null;
}

/**
 * The front panel as a folding thing is drawn: that of an envelope from its folds, which
 * surround it, as an older Promptline drew its flaps in other sizes.
 */
function drawnFront(
  folding: Folding,
  folds: DrawObject,
): ReturnType<typeof foldingFront> {
  const panel =
    folding.kind === "envelope" && folds.kind === "path"
      ? boundsOf(outlinesOfData(folds.d).loops)
      : null;
  return panel ?? foldingFront(folding);
}

/** How much of the front panel words take at most across and down. */
export const FRONT_FILL = 0.8;

/** The outline and the folds of a folding thing, from the top left corner of the whole. */
export function foldingLines(folding: Folding): FoldingLines {
  return folding.kind === "box"
    ? boxLines(folding)
    : folding.kind === "card"
      ? cardLines(folding)
      : envelopeLines(folding);
}

/** The numbers that each kind takes, besides its kind. */
const NUMBERS: Record<FoldingKind, readonly string[]> = {
  box: ["length", "width", "height", "thickness", "glue"],
  card: ["width", "height"],
  envelope: ["width", "height"],
};

/** Why the numbers make no folding thing, or null for numbers that do. */
export function foldingProblem(raw: unknown): string | null {
  const folding = (raw ?? {}) as Record<string, unknown>;
  const kind = folding.kind as FoldingKind;
  if (typeof raw !== "object" || !FOLDING_KINDS.includes(kind)) {
    return "A folding thing is a box, a card or an envelope.";
  }
  const numbers = NUMBERS[kind];
  const wrong = numbers.find((key) => {
    const value = folding[key];
    return (
      typeof value !== "number" ||
      !Number.isFinite(value) ||
      value < 0 ||
      (value === 0 && key !== "thickness") ||
      value > MAX_FOLDING
    );
  });
  if (wrong) {
    return `The ${wrong} takes a number of mm above 0 and at most ${MAX_FOLDING}.`;
  }
  if (kind === "card" && !CARD_FOLDS.includes(folding.fold as CardFold)) {
    return "A card folds at its side or at its top.";
  }
  if (kind === "box") {
    const box = raw as FoldingBox;
    if (4 * box.thickness >= Math.min(box.length, box.width)) {
      return "The board takes less than a quarter of the length and of the width of the box.";
    }
    if (box.glue > box.width) {
      return "The glue flap is at most as wide as the side of the box.";
    }
  }
  return null;
}

/** The numbers of a folding thing as its group keeps them: those of its kind and no others. */
export function keptFolding(folding: Folding): Folding {
  return folding.kind === "box"
    ? {
        kind: "box",
        length: folding.length,
        width: folding.width,
        height: folding.height,
        thickness: folding.thickness,
        glue: folding.glue,
      }
    : folding.kind === "card"
      ? {
          kind: "card",
          width: folding.width,
          height: folding.height,
          fold: folding.fold,
        }
      : { kind: "envelope", width: folding.width, height: folding.height };
}

/** The names of what the step adds, in the language of the window; English unless given. */
export interface FoldingNames {
  /** The name of the group, numbered: Folding box 1, Folding box 2, … */
  readonly title: string;
  readonly outline: string;
  readonly folds: string;
  /** The names of new layers, where the document has none that cuts or scores. */
  readonly cutLayer: string;
  readonly scoreLayer: string;
}

/** The names in English, by the kind. */
export function foldingNames(kind: FoldingKind): FoldingNames {
  return {
    title:
      kind === "box" ? "Folding box" : kind === "card" ? "Card" : "Envelope",
    outline: "outline",
    folds: "folds",
    cutLayer: CUT_LAYERS[0] as string,
    scoreLayer: "Score",
  };
}

/** The style of a line that cuts: thin and red, as the layers that cut show. */
export const CUT_STYLE = { fill: null, stroke: "#e03131", strokeWidth: 0.1 };
const SCORE_STYLE = { fill: null, stroke: "#1c7ed6", strokeWidth: 0.1 };

/**
 * The step that adds a folding thing with its top left corner at a point: its outline
 * on the first layer that cuts and its folds on the first layer that scores, each a
 * new layer on top where the document has none, as a group under a name that no other
 * group has. Throws a RangeError for numbers that make none.
 */
export function foldingEdit(
  document: Document,
  folding: Folding,
  place: { readonly x: number; readonly y: number; readonly name?: string },
  names: FoldingNames = foldingNames(folding.kind),
): { label: string; operations: Operation[]; group: Id; ids: [Id, Id] } {
  const problem = foldingProblem(folding);
  if (problem) {
    throw new RangeError(problem);
  }
  const made = foldingLines(folding);
  let number = 1;
  while (
    Object.values(document.groups ?? {}).some(
      (group) => group.name === `${names.title} ${number}`,
    )
  ) {
    number += 1;
  }
  const title = place.name ?? `${names.title} ${number}`;
  let running = document;
  const operations: Operation[] = [];
  const run = (operation: Operation) => {
    running = apply(running, operation).document;
    operations.push(operation);
  };
  const layerFor = (process: "cut" | "score", name: string): Id => {
    // The folds go on a layer that the C1 embosses, not one of its pen or its foil.
    const found = running.layers.find(
      (layer) =>
        layer.process === process &&
        (process === "cut" || c1ToolOf(layer) === "emboss-line"),
    );
    if (found) {
      return found.id;
    }
    const id = newId(running, "layer");
    run({
      type: "add-layer",
      layer: {
        id,
        name,
        visible: true,
        locked: false,
        process,
        objects: [],
      },
      index: running.layers.length,
    });
    return id;
  };
  const cutLayer = layerFor("cut", names.cutLayer);
  const scoreLayer = layerFor("score", names.scoreLayer);
  const group = newId(running, "group");
  run({
    type: "add-group",
    group: { id: group, name: title, folding: keptFolding(folding) },
  });
  const add = (layer: Id, name: string, d: string, style: typeof CUT_STYLE) => {
    const id = newId(running, "path");
    run({
      type: "add-object",
      layer,
      index: (
        running.layers.find((each) => each.id === layer) as {
          objects: readonly Id[];
        }
      ).objects.length,
      object: {
        id,
        kind: "path",
        name: `${title} ${name}`,
        transform: [1, 0, 0, 1, place.x, place.y],
        style,
        process: null,
        group,
        d,
      },
    });
    return id;
  };
  const cut = add(cutLayer, names.outline, made.cut, CUT_STYLE);
  const folds = add(scoreLayer, names.folds, made.folds, SCORE_STYLE);
  return { label: `Add ${title}`, operations, group, ids: [cut, folds] };
}

/** The outline and the folds of a folding group: the path that a layer scores holds the folds. */
function membersOf(
  document: Document,
  group: Id,
): { cut: DrawObject; folds: DrawObject } | null {
  const members = document.layers.flatMap((layer) =>
    layer.objects
      .map((id) => document.objects[id] as DrawObject)
      .filter((object) => object.group === group && object.kind === "path")
      .map((object) => ({
        object,
        scores: (object.process ?? layer.process) === "score",
      })),
  );
  const cut = members.filter((member) => !member.scores);
  const folds = members.filter((member) => member.scores);
  return cut.length === 1 && folds.length === 1
    ? {
        cut: (cut[0] as { object: DrawObject }).object,
        folds: (folds[0] as { object: DrawObject }).object,
      }
    : null;
}

/**
 * The moves of what lies on a folding thing, such as the words on a card, as its front
 * panel moves with new numbers: each by the way from the middle of the panel before to
 * the middle now, and a text that no longer fits the panel made smaller about its own
 * middle. None for a box, which has no front.
 */
function decorated(
  document: Document,
  group: Id,
  { cut, folds }: { cut: DrawObject; folds: DrawObject },
  before: Folding,
  after: Folding,
): Operation[] {
  const [was, now] = [drawnFront(before, folds), foldingFront(after)];
  if (!(was && now)) {
    return [];
  }
  // As the outline lies, which a turn of the whole turned with it.
  const [a, b, c, d] = cut.transform;
  const [x, y] = [
    now.x + now.width / 2 - was.x - was.width / 2,
    now.y + now.height / 2 - was.y - was.height / 2,
  ];
  const [dx, dy] = [a * x + c * y, b * x + d * y];
  const [across, down] = [
    Math.abs(a) * now.width + Math.abs(c) * now.height,
    Math.abs(b) * now.width + Math.abs(d) * now.height,
  ];
  return Object.values(document.objects).flatMap((object): Operation[] => {
    if (
      object.group !== group ||
      object.id === cut.id ||
      object.id === folds.id
    ) {
      return [];
    }
    const box = object.kind === "text" ? boxOf(object) : null;
    const share = box ? Math.min(1, across / box.width, down / box.height) : 1;
    const scale = share < 1 ? share * FRONT_FILL : 1;
    const [e, f, g, h, i, j] = object.transform;
    const [mx, my] = box
      ? [box.x + box.width / 2, box.y + box.height / 2]
      : [0, 0];
    return [
      {
        type: "update-object",
        id: object.id,
        patch: {
          transform: [
            scale * e,
            scale * f,
            scale * g,
            scale * h,
            tidy(mx + scale * (i - mx) + dx),
            tidy(my + scale * (j - my) + dy),
          ],
        },
      },
    ];
  });
}

/**
 * The step that draws a folding thing again from new numbers, kept by its group: its
 * outline and its folds where they are, and what else its group holds, such as words,
 * on the front panel as it was. Throws a RangeError for a group without its outline and
 * its folds, and for numbers that make none.
 */
export function foldingRebuild(
  document: Document,
  group: Id,
  folding: Folding,
): { label: string; operations: Operation[] } {
  const kept = document.groups?.[group];
  const members = kept?.folding ? membersOf(document, group) : null;
  if (!(kept?.folding && members)) {
    throw new RangeError(
      "The group holds no folding thing with its outline and its folds.",
    );
  }
  const problem = foldingProblem(folding);
  if (problem) {
    throw new RangeError(problem);
  }
  const made = foldingLines(folding);
  return {
    label: `Change ${kept.name}`,
    operations: [
      {
        type: "update-group",
        id: group,
        patch: { folding: keptFolding(folding) },
      },
      { type: "update-object", id: members.cut.id, patch: { d: made.cut } },
      { type: "update-object", id: members.folds.id, patch: { d: made.folds } },
      ...decorated(document, group, members, kept.folding, folding),
    ],
  };
}

/** The group of a folding thing whose every object, and nothing else, the selection holds. */
export function selectedFolding(
  document: Document,
  selection: readonly Id[],
): Id | null {
  const groups = new Set(
    selection.map((id) => document.objects[id]?.group ?? null),
  );
  const [group] = [...groups];
  if (groups.size !== 1 || !group || !document.groups?.[group]?.folding) {
    return null;
  }
  const members = Object.values(document.objects).filter(
    (object) => object.group === group,
  );
  return members.length === selection.length ? group : null;
}
