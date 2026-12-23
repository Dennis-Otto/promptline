/**
 * An assembly guide of a design as a page to print as PDF: a cover with its title, a
 * picture and how long it takes, what the user needs, the parts with a letter, a
 * picture, their count and their size, and the steps, each with its number, its words,
 * the parts that it takes, a picture where it has one, and a tip or a caution. Plain
 * functions, so that the tests run them without a window; the main process prints the
 * page. docs/mcp.md
 */
import { checkThickness } from "./document/check.ts";
import { innerSpot } from "./document/inlay.ts";
import { boxOfIds } from "./document/measure.ts";
import type { Document, DrawObject } from "./document/model.ts";
import {
  DocumentError,
  plateArtboard,
  plateCornerOf,
  plateNameOf,
} from "./document/model.ts";
import type { Point } from "./document/path-data.ts";
import { memberIds } from "./document/refs.ts";
import type { Bounds } from "./document/region.ts";
import { elementOf, svgNumber } from "./document/svg.ts";
import { simplified } from "./document/trace.ts";
import { onPlates, partSize } from "./guide-plates.ts";
import { type Text, textOf } from "./i18n.ts";
import { areCopies } from "./solid/copies.ts";
import { type SolidPart, solidParts } from "./solid/parts.ts";
import { burnOf } from "./solid/product.ts";
import { ownThicknesses } from "./solid/sheets.ts";
import { LOOKS, type Look } from "./solid/views.ts";

/** The colours of the parts: the outline of each, and the fill and line of those a step takes. */
const OUTLINE = "#4a4a52";
const HIGHLIGHT_FILL = "#d6e6ff";
const HIGHLIGHT_LINE = "#0a64d8";

/** The letters of the parts: A to Z, then AA to AZ, BA to BZ and so on, as a spreadsheet names its columns. */
export function partLetter(at: number): string {
  let letters = "";
  for (let rest = at + 1; rest > 0; rest = Math.floor((rest - 1) / 26)) {
    letters = String.fromCharCode(65 + ((rest - 1) % 26)) + letters;
  }
  return letters;
}

/** Where an object lies: its layer, and its place among the objects of all layers. */
interface Place {
  readonly id: string;
  readonly layer: Document["layers"][number];
  readonly order: number;
}

const places = new WeakMap<Document, Map<string, Place[]>>();

/**
 * Where each object of a document lies, once per document: a guide draws each of its
 * thousands of parts by itself, and would else go through all the layers for each.
 */
function placesOf(document: Document): Map<string, Place[]> {
  let found = places.get(document);
  if (!found) {
    found = new Map();
    let order = 0;
    for (const layer of document.layers) {
      for (const id of layer.objects) {
        const place = { id, layer, order };
        order += 1;
        const own = found.get(id);
        if (own) {
          own.push(place);
        } else {
          found.set(id, [place]);
        }
      }
    }
    places.set(document, found);
  }
  return found;
}

/**
 * The objects as a picture of their own, an SVG fitted to what they draw with a
 * margin, and their size in mm: each outline in a dark grey, filled in the accent
 * where `highlighted`, in the order that they lie, the pictures over all the fills and the
 * lines over both, as a guide shows its parts with their holes; null where none draws.
 */
export function partsPicture(
  document: Document,
  ids: readonly string[],
  highlighted = false,
): {
  readonly svg: string;
  readonly width: number;
  readonly height: number;
} | null {
  const box = boxOfIds(document, ids);
  if (!box) {
    return null;
  }
  const margin = Math.max(box.width, box.height) * 0.04;
  const line = Math.max(box.width, box.height) / 160;
  const places = placesOf(document);
  const drawn = [...new Set(ids)]
    .flatMap((id) => places.get(id) ?? [])
    .sort((a, b) => a.order - b.order);
  const pictured = ({ id }: Place) => document.objects[id]?.kind === "image";
  // The fills of all first, then all the lines, so that no fill covers the line of a
  // hole that lies before its outline; the pictures once between them, as they would
  // cover the lines else, and a photo twice makes the guide twice as large.
  const styled = (
    places: readonly Place[],
    fill: string | null,
    stroke: string | null,
  ) =>
    places.map(({ id, layer }) =>
      elementOf(
        {
          ...(document.objects[id] as DrawObject),
          style: { fill, stroke, strokeWidth: line, gradient: null },
        } as DrawObject,
        layer.process,
      ),
    );
  const shapes = drawn.filter((place) => !pictured(place));
  // An engraved picture in greys, as the laser burns it: its light is the material.
  const images = drawn.filter(pictured).map((place) => {
    const [image] = styled([place], null, null);
    return burnOf(document, place.id) !== undefined
      ? `<g style="filter:grayscale(1)">${image}</g>`
      : image;
  });
  const elements = [
    ...styled(shapes, highlighted ? HIGHLIGHT_FILL : "#ffffff", null),
    ...images,
    ...styled(shapes, null, highlighted ? HIGHLIGHT_LINE : OUTLINE),
  ];
  const view = [
    box.x - margin,
    box.y - margin,
    box.width + 2 * margin,
    box.height + 2 * margin,
  ]
    .map(svgNumber)
    .join(" ");
  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view}" fill-rule="evenodd" preserveAspectRatio="xMidYMid meet">${elements.join("")}</svg>`,
    width: box.width,
    height: box.height,
  };
}

/** A part of the guide: its letter, its name, how many, its picture and its size in mm. */
export interface GuidePart {
  readonly letter: string;
  readonly name: string;
  readonly count: number;
  readonly picture: string;
  readonly width: number;
  readonly height: number;
  /**
   * The objects of the part as the guide took them, by which the parts of the model
   * have their letters, as an edit of the guide takes them for a view drawn anew.
   */
  readonly objects?: readonly string[] | undefined;
  /** The numbers of the plates that its pieces are cut from, where the design has several. */
  readonly plates?: readonly number[] | undefined;
  /** How thick its pieces are, in mm, each thickness once, where the parts of the guide aren't all alike. */
  readonly sheets?: readonly number[] | undefined;
  /**
   * How much material its first piece has, in mm², its holes left out, by which an edit
   * finds that the design has it otherwise now; none for a part that the laser cuts none of.
   */
  readonly area?: number | undefined;
}

/** How many of each of its parts a step puts on, by their letters, as its view shows them new. */
export type StepCounts = Readonly<Record<string, number>>;

/** A step of the guide, its parts by their letters. */
export interface GuideStep {
  readonly text: string;
  /** The chapter that the step belongs to, where the guide has chapters. */
  readonly chapter?: string | undefined;
  readonly parts: readonly string[];
  /**
   * How many of each part the step puts on, where its view shows it; a part that it
   * names without a count lies there from a step before, as what the new ones go on.
   */
  readonly counts?: StepCounts | undefined;
  /** One or more pictures as data URLs, such as photos or 3D pictures of the parts so far. */
  readonly pictures: readonly string[];
  readonly tip?: string | undefined;
  readonly warning?: string | undefined;
  /** What to hold until a part of a later step holds it, as Promptline writes it from the view. */
  readonly hold?: string | undefined;
}

/** A chapter of a guide, as the undercarriage of a car, with a picture of the piece as its steps leave it. */
export interface GuideChapter {
  readonly title: string;
  readonly picture: string;
}

/** A plate of the drawing with the letters of the parts that the laser cuts from it, which the list of the parts shows. */
export interface GuidePlate {
  /** Its number, counted from 1. */
  readonly number: number;
  /** Its name, as plateNames gives it; empty without one. */
  readonly name: string;
  readonly svg: string;
}

export type Difficulty = "easy" | "medium" | "hard";

export interface Guide {
  readonly title: string;
  /** Whether label_parts scored the letter of each part onto it, which the list of the parts says. */
  readonly lettered?: boolean | undefined;
  readonly subtitle?: string | undefined;
  readonly intro?: string | undefined;
  readonly time?: string | undefined;
  readonly difficulty?: Difficulty | undefined;
  readonly tools: readonly string[];
  /** The picture of the cover: a data URL, or the whole design as SVG. */
  readonly cover: { readonly url: string } | { readonly svg: string } | null;
  readonly parts: readonly GuidePart[];
  /** The plates with the letters of their parts, where the parts lie on them. */
  readonly plates?: readonly GuidePlate[] | undefined;
  /** The chapters with their pictures, by the addresses or the names that the guide has; those without a picture left out. */
  readonly chapters?: readonly GuideChapter[] | undefined;
  readonly steps: readonly GuideStep[];
  readonly finish?: string | undefined;
}

/** A part as the agent names it: by the ids of its objects or its groups, how many of it. */
export interface PartAsked {
  readonly name: string;
  readonly ids: readonly string[];
  readonly count?: number | undefined;
}

/**
 * How much copies of a part may differ in their size, their material and where their
 * lines lie, of each, as two strips of a wheel arch drawn by hand half a mm apart in
 * 186 mm.
 */
const COPY_SHARE = 0.01;

/** A number to a hundredth. */
const hundredth = (value: number) => Math.round(value * 100) / 100;

/** How far the marks on a part may reach past its box, in mm. */
const COPY_EDGE = 0.05;

/** Whether what a box holds lies on a part, by the box of the part. */
function holdsBox(part: Bounds, box: Bounds): boolean {
  return (
    box.x >= part.x - COPY_EDGE &&
    box.y >= part.y - COPY_EDGE &&
    box.x + box.width <= part.x + part.width + COPY_EDGE &&
    box.y + box.height <= part.y + part.height + COPY_EDGE
  );
}

/**
 * What a guide draws of a part by the ids of its objects: the outlines that the laser
 * cuts with their holes, which may be objects of their own; where the outlines are all
 * copies of one, as the four discs of the wheels, only the first, with what lies on
 * it, and how many copies there are, so that the list shows one disc at its own size
 * and four of it, never the four as they lie on the plates.
 */
function drawnOf(
  document: Document,
  ids: readonly string[],
  cut: ReadonlyMap<string, readonly SolidPart[]>,
): { readonly ids: readonly string[]; readonly copies: number } {
  const objects = memberIds(document, ids, { layers: true });
  const outlined = objects.flatMap((id) => cut.get(id) ?? []);
  const [first] = outlined;
  if (
    first === undefined ||
    outlined.length === 1 ||
    !outlined.every((part) => areCopies(document, part, first, COPY_SHARE))
  ) {
    return {
      ids: [
        ...objects,
        ...outlined.flatMap((part) =>
          part.sources.slice(1).map((source) => source.object),
        ),
      ],
      copies: 1,
    };
  }
  // The outline of the first copy, its holes, and what lies within it, as its marks.
  const own = new Set(first.sources.map((source) => source.object));
  const outlines = new Set(
    outlined.flatMap((part) => part.sources.map((source) => source.object)),
  );
  const on = objects.filter((id) => {
    const box = boxOfIds(document, [id]);
    return !outlines.has(id) && box !== null && holdsBox(first.box, box);
  });
  return { ids: [...own, ...on], copies: outlined.length };
}

/** A text cut to so many characters, never in the middle of one that takes two, such as an emoji. */
function cutTo(text: string, most: number): string {
  return text.slice(0, most).replace(/[\uD800-\uDBFF]$/, "");
}

/**
 * The name of a part as a guide keeps it: one that is longer than it may be, as the id
 * of a shape in an SVG, cut with an ellipsis, and the letter of the part for an empty one.
 */
function partName(name: string, letter: string): string {
  const words = name.trim() || letter;
  return words.length > GUIDE_LIMITS.name
    ? `${cutTo(words, GUIDE_LIMITS.name - 1)}…`
    : words;
}

/**
 * The parts of the guide with their letters: as asked, or else each group of the
 * design, or else each object on a layer that is cut that is the outline of a part,
 * as a part of its own, with its holes, and not where place_parts left all its parts
 * out of the piece, as a test cut; those that draw nothing left out. Each drawn with
 * its holes; one of copies of one outline at its own size, with how many there are
 * where the ask doesn't say; and how thick each is where they aren't all alike, those
 * without a thickness of their own as thick as the material, whose thickness the check
 * takes unless given.
 */
export function guideParts(
  document: Document,
  asked?: readonly PartAsked[],
  material = checkThickness(document),
): GuidePart[] {
  // The parts that the laser cuts by the object of their outline, once for all.
  const cut = new Map<string, SolidPart[]>();
  const solids = solidParts(document);
  const own = ownThicknesses(document, solids, material);
  for (const part of solids) {
    const { object } = part.sources[0] as { object: string };
    cut.set(object, [...(cut.get(object) ?? []), part]);
  }
  const left = document.assembly?.left ?? {};
  // A comb to try the fit, or a test of the material, is cut beside the piece, never part of it.
  const comb = (object: DrawObject) =>
    object.kind === "path" && object.generator?.type === "comb";
  const tries = new Set(
    Object.values(document.objects).flatMap((object) =>
      object.group && comb(object) ? [object.group] : [],
    ),
  );
  const groups = Object.values(document.groups ?? {}).filter(
    (group) => !group.test && !tries.has(group.id),
  );
  // The pieces of a part that was split are groups, which say nothing of how the user groups
  // the design: where they are all there are, each part counts by itself as before.
  const bySplit = groups.every((group) => group.piece);
  const named: readonly PartAsked[] =
    asked ??
    (!bySplit
      ? groups.map((group) => ({ name: group.name, ids: [group.id] }))
      : document.layers
          .filter((layer) => layer.visible && layer.process === "cut")
          .flatMap((layer) =>
            layer.objects
              .filter(
                (id) =>
                  !comb(document.objects[id] as DrawObject) &&
                  (cut.get(id) ?? []).some((part) => !(part.id in left)),
              )
              .map((id) => ({
                name: (document.objects[id] as DrawObject).name,
                ids: [id],
              })),
          ));
  // The plates that the pieces of each part are cut from, where there are several.
  const platesOf = (ids: readonly string[]) =>
    [
      ...new Set(
        ids.flatMap((id) => (cut.get(id) ?? []).map((part) => part.plate + 1)),
      ),
    ].sort((a, b) => a - b);
  const sheetsOf = (ids: readonly string[]) =>
    [
      ...new Set(
        ids.flatMap((id) =>
          (cut.get(id) ?? []).map((part) => own.get(part.id) ?? material),
        ),
      ),
    ].sort((a, b) => a - b);
  const parts = named
    .flatMap((part) => {
      const drawn = drawnOf(document, part.ids, cut);
      const picture = partsPicture(document, drawn.ids);
      return picture ? [{ part, picture, copies: drawn.copies }] : [];
    })
    .map(({ part, picture, copies }, at) => ({
      letter: partLetter(at),
      name: partName(part.name, partLetter(at)),
      count: part.count ?? copies,
      picture: picture.svg,
      width: picture.width,
      height: picture.height,
      objects: memberIds(document, part.ids, { layers: true }),
    }));
  const areas = parts.map(
    (part) => part.objects.flatMap((id) => cut.get(id) ?? [])[0]?.area,
  );
  const plates = parts.map((part) => platesOf(part.objects));
  const sheets = parts.map((part) => sheetsOf(part.objects));
  const several = (each: readonly number[][]) => new Set(each.flat()).size > 1;
  const [onSeveral, ofSeveral] = [several(plates), several(sheets)];
  return parts.map((part, at) => ({
    ...part,
    ...(onSeveral ? { plates: plates[at] as number[] } : {}),
    ...(ofSeveral ? { sheets: sheets[at] as number[] } : {}),
    ...(areas[at] === undefined ? {} : { area: hundredth(areas[at]) }),
  }));
}

/**
 * The letter of each part that the laser cuts, by its id in the model, as the parts of
 * a guide take the objects of its outline; those of no part of the guide left out.
 */
export function partLettersOf(
  document: Document,
  parts: readonly GuidePart[],
): Map<string, string> {
  const letters = new Map<string, string>();
  for (const part of parts) {
    for (const id of part.objects ?? []) {
      letters.set(id, part.letter);
    }
  }
  const lettered = new Map<string, string>();
  for (const part of solidParts(document)) {
    const letter = letters.get((part.sources[0] as { object: string }).object);
    if (letter !== undefined) {
      lettered.set(part.id, letter);
    }
  }
  return lettered;
}

/**
 * The picture of the parts of a guide as they lie on their plates, each with what lies
 * on it, for a cover without a picture of a design that isn't placed as a piece: never
 * a holder, a test plate or another thing beside the parts, and nothing that no device
 * makes. Of a design whose parts the laser doesn't cut out, all that a device makes;
 * null where none draws.
 */
export function guideDesign(
  document: Document,
  parts: readonly GuidePart[],
): string | null {
  const letters = partLettersOf(document, parts);
  const boxes = solidParts(document).flatMap((part) =>
    letters.has(part.id) ? [part.box] : [],
  );
  const own = new Set(parts.flatMap((part) => part.objects ?? []));
  const made = document.layers.flatMap((layer) =>
    layer.visible && layer.process !== "none" ? layer.objects : [],
  );
  const on =
    boxes.length === 0
      ? made
      : made.filter((id) => {
          const box = own.has(id) ? null : boxOfIds(document, [id]);
          return (
            own.has(id) ||
            (box !== null && boxes.some((part) => holdsBox(part, box)))
          );
        });
  return partsPicture(document, on)?.svg ?? null;
}

/** The colours of the plates of the guide: the plate, the outlines of its parts and their letters. */
const PLATE_FILL = "#f4f5f7";
const PLATE_EDGE = "#c9cad0";
const PLATE_PART = "#8a8a92";

/** How high and how wide a letter on the plates is, as a share of the size of its font. */
const LETTER_HIGH = 0.72;
const LETTER_WIDE = 0.65;

/** How far the outline that gives a letter its room may stray from that of its part, in mm. */
const SPOT_TOLERANCE = 0.2;

/**
 * Where the material of a part has the most room, on the artboard, and how much: once
 * for the copies of a shape, as the 96 profiles of the tyres of a car.
 */
function letterSpots(): (part: SolidPart) => {
  readonly at: Point;
  readonly room: number;
} {
  const spots = new Map<string, ReturnType<typeof innerSpot>>();
  return (part) => {
    const { x, y } = part.box;
    // Closed, so that the line from the last point to the first counts, and coarser
    // than the laser cuts it: thousands of points say no more about the room of a letter.
    const loops = [part.outline, ...part.holeLines].map((loop) =>
      simplified([...loop, loop[0] as Point], SPOT_TOLERANCE).map(
        (point): Point => [
          Math.round((point[0] - x) * 100) / 100,
          Math.round((point[1] - y) * 100) / 100,
        ],
      ),
    );
    const key = JSON.stringify(loops);
    const { at, room } = spots.get(key) ?? innerSpot(loops);
    spots.set(key, { at, room });
    return { at: [at[0] + x, at[1] + y], room };
  };
}

/** What the picture of a plate shows, in mm on the artboard: the plate with a margin round it. */
function plateView(document: Document, plate: number): Bounds {
  const [x, y] = plateCornerOf(document, plate);
  const { width, height } = plateArtboard(document, plate);
  const margin = Math.max(width, height) * 0.01;
  return {
    x: x - margin,
    y: y - margin,
    width: width + 2 * margin,
    height: height + 2 * margin,
  };
}

/**
 * The plates that the parts of the guide are cut from, each as a picture with the
 * letter of each part on its material, so that the user finds a part on the plates by
 * its letter: as the laser cuts them, each outline with its holes, the letter where the
 * part has the most room for it, and as large as that allows. Only the plates that hold a part of the guide.
 */
export function guidePlates(
  document: Document,
  parts: readonly GuidePart[],
): GuidePlate[] {
  const letters = partLettersOf(document, parts);
  const cut = solidParts(document).filter((part) => letters.has(part.id));
  const spotOf = letterSpots();
  const plates = [...new Set(cut.map((part) => part.plate))].sort(
    (a, b) => a - b,
  );
  return plates.map((plate) => {
    const [x, y] = plateCornerOf(document, plate);
    const { width, height } = plateArtboard(document, plate);
    const longest = Math.max(width, height);
    const on = cut.filter((part) => part.plate === plate);
    const outlines = on.flatMap((part) => part.elements).join("");
    const marks = on
      .map((part) => {
        const letter = letters.get(part.id) as string;
        // On the material of the part, where it has the most room, and never in a hole or
        // a bay, where another part may lie.
        const { at, room } = spotOf(part);
        const size = Math.min(
          Math.max(
            (2 * room) / Math.hypot(LETTER_HIGH, LETTER_WIDE * letter.length),
            longest / 120,
          ),
          longest / 40,
        );
        return `<text x="${svgNumber(at[0])}" y="${svgNumber(at[1])}" font-size="${svgNumber(size)}" stroke-width="${svgNumber(size / 5)}">${letter}</text>`;
      })
      .join("");
    const shown = plateView(document, plate);
    const view = [shown.x, shown.y, shown.width, shown.height]
      .map(svgNumber)
      .join(" ");
    // The outlines once, in the colours of the plate in place of those of their layers:
    // all the fills first, then all the lines, so that no fill covers a line.
    const id = `plate-parts-${plate + 1}`;
    return {
      number: plate + 1,
      name: plateNameOf(document, plate),
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view}" preserveAspectRatio="xMidYMid meet"><style>.plate-parts *{fill:inherit;stroke:inherit;stroke-width:inherit;fill-rule:inherit}</style><defs><g id="${id}" class="plate-parts">${outlines}</g></defs><rect x="${svgNumber(x)}" y="${svgNumber(y)}" width="${svgNumber(width)}" height="${svgNumber(height)}" rx="${svgNumber(longest / 150)}" fill="${PLATE_FILL}" stroke="${PLATE_EDGE}" stroke-width="${svgNumber(longest / 400)}"/><use href="#${id}" fill="#ffffff" stroke="none" fill-rule="evenodd"/><use href="#${id}" fill="none" stroke="${PLATE_PART}" stroke-width="${svgNumber(longest / 700)}"/><g font-weight="700" text-anchor="middle" dominant-baseline="central" fill="#1d1d22" stroke="#ffffff" paint-order="stroke">${marks}</g></svg>`,
    };
  });
}

/** Parts of a step that hold only once another part is on: their letters, how many pieces they are, and the letter of that part. */
export interface HoldGroup {
  readonly letters: readonly string[];
  readonly pieces: number;
  readonly by: string;
}

/**
 * The note of a step about its new parts that hold only once a part of a later step is
 * on, as the outer ring of a wheel holds only with its tyre: each group of them with
 * the letter of that part, in the language of `text`.
 */
export function holdNote(
  groups: readonly HoldGroup[],
  text: Text,
  language: string,
): string {
  const list = new Intl.ListFormat(language, { type: "conjunction" });
  return groups
    .map((group) =>
      group.pieces === 1
        ? text("guide.holdOne", {
            part: group.letters[0] as string,
            by: group.by,
          })
        : text("guide.holdMany", {
            count: group.pieces,
            parts: list.format(group.letters),
            by: group.by,
          }),
    )
    .join(" ");
}

/** The sentences of a note of what to hold in the words of `text`, with the values in them by their names. */
function holdSentences(
  note: string,
  text: Text,
  key: "guide.holdOne" | "guide.holdMany",
): { readonly at: number; readonly values: Record<string, string> }[] {
  // The template with a mark for each value, which stays as the text is made a pattern.
  const names = ["part", "by", "count", "parts"];
  const marked = Object.fromEntries(names.map((name) => [name, `<${name}>`]));
  const values: Record<string, string> = {
    part: "[A-Z]{1,2}",
    by: "[A-Z]{1,2}",
    count: "\\d+",
    parts: ".+?",
  };
  const pattern = text(key, marked)
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replace(/<(\w+)>/g, (_, name: string) => `(?<${name}>${values[name]})`);
  return [...note.matchAll(new RegExp(pattern, "g"))].map((match) => ({
    at: match.index,
    values: match.groups as Record<string, string>,
  }));
}

/**
 * The groups of a note of what to hold, read back from the words that holdNote writes in
 * the language of `text`; none for a note in other words.
 */
export function holdGroups(note: string, text: Text): HoldGroup[] {
  return [
    ...holdSentences(note, text, "guide.holdOne").map(({ at, values }) => ({
      at,
      letters: [values.part as string],
      pieces: 1,
      by: values.by as string,
    })),
    ...holdSentences(note, text, "guide.holdMany").map(({ at, values }) => ({
      at,
      letters: [...(values.parts as string).matchAll(/\b[A-Z]{1,2}\b/g)].map(
        ([letter]) => letter,
      ),
      pieces: Number(values.count),
      by: values.by as string,
    })),
  ]
    .sort((one, other) => one.at - other.at)
    .map(({ at: _, ...group }) => group);
}

const ESCAPED: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

function escaped(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ESCAPED[character] as string);
}

/** Words with their paragraphs: a blank line starts a new one, a single break a line. */
function paragraphs(words: string): string {
  return words
    .trim()
    .split(/\n\s*\n/)
    .map((each) => `<p>${escaped(each).replace(/\n/g, "<br>")}</p>`)
    .join("");
}

/** The look of the guide on A4: clear, calm and easy to follow, in print. */
const STYLE = `
@page { size: A4; margin: 14mm 14mm 16mm; }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; font-family: "Segoe UI", -apple-system, "Helvetica Neue", Arial, sans-serif; font-size: 10.5pt; line-height: 1.45; color: #1d1d22; overflow-wrap: anywhere; }
h1 { margin: 0 0 4mm; font-size: 28pt; line-height: 1.1; letter-spacing: -0.02em; }
h2 { margin: 0 0 5mm; font-size: 18pt; letter-spacing: -0.01em; }
h3.sub { margin: 0 0 3mm; color: #55555c; font-size: 9pt; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; }
p { margin: 0 0 2mm; }
.cover { display: flex; flex-direction: column; min-height: 265mm; break-after: page; }
.cover .kind { margin-bottom: 3mm; color: ${HIGHLIGHT_LINE}; font-size: 10pt; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; }
.cover .subtitle { margin: -1mm 0 5mm; color: #55555c; font-size: 14pt; }
.cover .picture { display: flex; align-items: center; justify-content: center; margin: 4mm 0 6mm; padding: 8mm; border-radius: 4mm; background: #f4f5f7; }
.cover .picture:has(> img) { padding: 0; background: none; }
.cover .picture img { display: block; max-width: 100%; max-height: 140mm; border-radius: 2mm; }
.cover .picture svg { width: 100%; height: auto; max-height: 130mm; }
.shape svg *, .cover .picture svg * { vector-effect: non-scaling-stroke; stroke-width: 1.1px; }
.cover .picture svg * { stroke-width: 1.4px; }
.facts { display: flex; flex-wrap: wrap; gap: 3mm; margin-bottom: 5mm; }
.fact { padding: 2mm 4mm; border-radius: 2mm; background: #f4f5f7; }
.fact b { display: block; color: #6b6b73; font-size: 7.5pt; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; }
.intro { font-size: 11.5pt; }
.made { margin-top: auto; color: #8a8a92; font-size: 8pt; }
section.need { break-after: page; }
.tools { columns: 2; margin: 0 0 7mm; padding: 0; list-style: none; }
.tools li { break-inside: avoid; margin-bottom: 1.5mm; padding-left: 7mm; position: relative; }
.tools li::before { content: ""; position: absolute; left: 0; top: 1mm; width: 3.4mm; height: 3.4mm; border: 0.35mm solid #8a8a92; border-radius: 0.8mm; }
.lettered, .hint { margin: -1mm 0 3mm; color: #55555c; }
.parts { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4mm; }
.part { break-inside: avoid; display: flex; flex-direction: column; padding: 3mm; border: 0.3mm solid #e1e2e6; border-radius: 3mm; }
.part .shape { display: flex; align-items: center; justify-content: center; height: 30mm; margin: 1mm 0 2mm; }
.part .shape svg { max-width: 100%; max-height: 100%; }
.part .name { font-weight: 600; }
.part .size { color: #6b6b73; font-size: 8.5pt; }
.letter { display: inline-flex; align-items: center; justify-content: center; min-width: 6.5mm; height: 6.5mm; padding: 0 1.5mm; border-radius: 3.25mm; background: #1d1d22; color: #fff; font-size: 9pt; font-weight: 700; }
.part .head { display: flex; align-items: center; justify-content: space-between; }
.count { font-size: 11pt; font-weight: 700; }
.step { break-inside: avoid; display: grid; grid-template-columns: 13mm 1fr; gap: 0 4mm; margin-bottom: 4mm; padding-bottom: 3mm; border-bottom: 0.3mm solid #e1e2e6; }
.step .number { display: flex; align-items: center; justify-content: center; width: 11mm; height: 11mm; border-radius: 50%; background: ${HIGHLIGHT_LINE}; color: #fff; font-size: 14pt; font-weight: 700; }
.step .progress { margin: 0.5mm 0 1mm; color: #8a8a92; font-size: 7.5pt; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; }
.step .do { font-size: 11pt; }
.uses { display: flex; flex-wrap: wrap; gap: 2mm; margin: 1.5mm 0 2mm; }
.use { display: flex; align-items: center; gap: 2mm; padding: 1.2mm 2.5mm 1.2mm 1.2mm; border-radius: 2mm; background: #f4f5f7; }
.use .shape { display: flex; width: 14mm; height: 10mm; align-items: center; justify-content: center; }
.use .shape svg { max-width: 100%; max-height: 100%; }
.use .many { margin-left: 1mm; font-size: 11pt; font-weight: 700; }
.use .from { color: #6b6b73; font-size: 8.5pt; }
.use.before { opacity: 0.55; }
.step .pictures { display: grid; grid-template-columns: repeat(auto-fit, minmax(55mm, 1fr)); gap: 3mm; margin: 1mm 0 2mm; }
.step .picture img { display: block; max-width: 100%; max-height: 68mm; border-radius: 2mm; }
.note { display: flex; gap: 2.5mm; margin-top: 1.5mm; padding: 2mm 3.5mm; border-radius: 2mm; }
.note b { flex: none; }
.tip { background: #e8f6ec; color: #17602b; }
.warning { background: #fdeceb; color: #9b1c1c; }
.hold { background: #eaf1fb; color: #1f4e8c; }
section.need:has(+ section.plates) { break-after: auto; }
section.plates { break-after: page; margin-top: 8mm; }
.plates h2, .plates .hint { break-after: avoid; }
.plate { break-inside: avoid; margin: 0 0 5mm; }
.plate figcaption { margin-bottom: 1.5mm; font-weight: 600; }
.plate svg { display: block; width: 100%; height: auto; max-height: 115mm; }
h2.chapter { break-after: avoid; margin: 3mm 0 5mm; padding-bottom: 2mm; border-bottom: 0.6mm solid ${HIGHLIGHT_LINE}; }
h2.chapter span { color: #6b6b73; font-size: 10.5pt; font-weight: 400; letter-spacing: 0; }
.cover.chaptered .picture img { max-height: 112mm; }
.cover.chaptered .picture:has(+ .facts ~ .chapters li:nth-child(7)) img { max-height: 84mm; }
.chapters { display: grid; grid-template-columns: repeat(auto-fit, minmax(28mm, 1fr)); gap: 2.4mm; margin: 2mm 0 5mm; padding: 0; list-style: none; }
.chapters li { padding: 1.8mm; border: 0.3mm solid #e1e2e6; border-radius: 2.5mm; }
.chapters img { display: block; width: 100%; height: 19mm; margin-bottom: 1mm; object-fit: contain; }
.chapters b, .chapters small { display: block; line-height: 1.3; }
.chapters b { font-size: 9pt; }
.chapters small { color: #6b6b73; font-size: 8pt; }
.finish { break-inside: avoid; padding: 6mm; border-radius: 3mm; background: #f4f5f7; }
`;

/** The chapters of steps in their order, each with its first and its last step, counted from 0. */
export function chaptersOf(
  steps: readonly { readonly chapter?: string | undefined }[],
): { readonly title: string; readonly from: number; readonly to: number }[] {
  const chapters: { title: string; from: number; to: number }[] = [];
  for (const [at, { chapter }] of steps.entries()) {
    const last = chapters.at(-1);
    if (last && last.title === chapter && last.to === at - 1) {
      last.to = at;
    } else if (chapter !== undefined) {
      chapters.push({ title: chapter, from: at, to: at });
    }
  }
  return chapters;
}

/** The page of the guide, in the language of `text`, which the main process prints as PDF. */
export function guideHtml(guide: Guide, text: Text): string {
  const byLetter = new Map(guide.parts.map((part) => [part.letter, part]));
  const facts = [
    ...(guide.time ? [[text("guide.time"), escaped(guide.time)] as const] : []),
    ...(guide.difficulty
      ? [
          [
            text("guide.level"),
            escaped(text(`guide.${guide.difficulty}`)),
          ] as const,
        ]
      : []),
    [
      text("guide.parts"),
      String(guide.parts.reduce((sum, part) => sum + part.count, 0)),
    ] as const,
    [text("guide.steps"), String(guide.steps.length)] as const,
  ]
    .map(
      ([label, value]) =>
        `<div class="fact"><b>${escaped(label)}</b>${value}</div>`,
    )
    .join("");
  const cover = guide.cover
    ? `<div class="picture">${"url" in guide.cover ? `<img src="${escaped(guide.cover.url)}" alt="">` : guide.cover.svg}</div>`
    : "";
  const lettered = guide.lettered
    ? `<p class="lettered">${escaped(text("guide.lettered"))}</p>`
    : "";
  const tools =
    guide.tools.length > 0
      ? `<h3 class="sub">${escaped(text("guide.tools"))}</h3><ul class="tools">${guide.tools.map((tool) => `<li>${escaped(tool)}</li>`).join("")}</ul>`
      : "";
  const parts = guide.parts
    .map(
      (part) =>
        `<div class="part"><div class="head"><span class="letter">${part.letter}</span><span class="count">${part.count}×</span></div><div class="shape">${part.picture}</div><div class="name">${escaped(part.name)}</div><div class="size">${escaped([partSize(part, text), onPlates(part.plates, text)].filter(Boolean).join(" · "))}</div></div>`,
    )
    .join("");
  const chapters = chaptersOf(guide.steps).map(({ title, from, to }) => ({
    title,
    from,
    words:
      from === to
        ? text("guide.step", { n: from + 1 })
        : text("guide.stepsFromTo", { from: from + 1, to: to + 1 }),
    picture: guide.chapters?.find((chapter) => chapter.title === title)
      ?.picture,
  }));
  // The chapters on the cover, each with the piece as its steps leave it.
  const overview =
    chapters.length > 1
      ? `<ol class="chapters">${chapters.map((chapter) => `<li>${chapter.picture ? `<img src="${escaped(chapter.picture)}" alt="">` : ""}<b>${escaped(chapter.title)}</b><small>${escaped(chapter.words)}</small></li>`).join("")}</ol>`
      : "";
  const note = (kind: "tip" | "warning" | "hold", words: string | undefined) =>
    words
      ? `<div class="note ${kind}"><b>${escaped(text(`guide.${kind}`))}</b><span>${escaped(words)}</span></div>`
      : "";
  const steps = guide.steps
    .map((step, at) => {
      const uses = step.parts
        .map((letter) => byLetter.get(letter))
        .filter((part): part is GuidePart => part !== undefined)
        .map((part) => {
          // How many the step puts on, where its view says it; a part that it names
          // besides lies there from a step before, paler.
          const many = step.counts?.[part.letter];
          const before = step.counts !== undefined && many === undefined;
          const counted =
            step.counts === undefined
              ? part.count > 1
                ? ` (${part.count}×)`
                : ""
              : "";
          // Where to find the parts that it puts on.
          const from = before ? "" : onPlates(part.plates, text);
          return `<div class="use${before ? " before" : ""}"><span class="letter">${part.letter}</span><div class="shape">${part.picture}</div><span>${escaped(part.name)}${counted}</span>${many === undefined ? "" : `<span class="many">${many}×</span>`}${from ? `<span class="from">${escaped(from)}</span>` : ""}</div>`;
        })
        .join("");
      const begins =
        step.chapter !== undefined &&
        step.chapter !== guide.steps[at - 1]?.chapter
          ? chapters.find((chapter) => chapter.from === at)
          : undefined;
      const heading = begins
        ? `<h2 class="chapter">${escaped(begins.title)} <span>${escaped(begins.words)}</span></h2>`
        : "";
      return `${heading}<div class="step"><div class="number">${at + 1}</div><div><div class="progress">${escaped(text("guide.progress", { n: at + 1, count: guide.steps.length }))}</div><div class="do">${paragraphs(step.text)}</div>${uses ? `<div class="uses">${uses}</div>` : ""}${step.pictures.length > 0 ? `<div class="pictures">${step.pictures.map((picture) => `<div class="picture"><img src="${escaped(picture)}" alt=""></div>`).join("")}</div>` : ""}${note("hold", step.hold)}${note("tip", step.tip)}${note("warning", step.warning)}</div></div>`;
    })
    .join("");
  const plates =
    guide.plates && guide.plates.length > 0
      ? `<section class="plates"><h2>${escaped(text("guide.plates"))}</h2><p class="hint">${escaped(text("guide.platesHint"))}</p>${guide.plates
          .map(
            (plate) =>
              `<figure class="plate"><figcaption>${escaped([text("guide.plate", { n: plate.number }), plate.name].filter(Boolean).join(" · "))}</figcaption>${plate.svg}</figure>`,
          )
          .join("")}</section>`
      : "";
  const finish = guide.finish
    ? `<div class="finish"><h2>${escaped(text("guide.done"))}</h2>${paragraphs(guide.finish)}</div>`
    : "";
  return `<!doctype html><html lang="${text("guide.lang")}"><head><meta charset="utf-8"><title>${escaped(guide.title)}</title><style>${STYLE}</style></head><body><section class="cover${overview ? " chaptered" : ""}"><div class="kind">${escaped(text("guide.kind"))}</div><h1>${escaped(guide.title)}</h1>${guide.subtitle ? `<div class="subtitle">${escaped(guide.subtitle)}</div>` : ""}${cover}<div class="facts">${facts}</div>${guide.intro ? `<div class="intro">${paragraphs(guide.intro)}</div>` : ""}${overview}<div class="made">${escaped(text("guide.made"))}</div></section><section class="need"><h2>${escaped(text("guide.need"))}</h2>${tools}<h3 class="sub">${escaped(text("guide.parts"))}</h3>${lettered}<div class="parts">${parts}</div></section>${plates}<section class="steps">${steps}${finish}</section></body></html>`;
}

/** The names that Windows keeps for its devices, whatever ending a file gives them. */
const DEVICE_NAME = /^(?:con|prn|aux|nul|com\d|lpt\d)$/i;

/**
 * A name for the file of a guide: its title without the characters that a file name
 * can't hold, and none that Windows would take for a device, such as AUX.
 */
export function guideFileName(title: string): string {
  const name = cutTo(title.replace(/[\\/:*?"<>|\p{Cc}]/gu, "-").trim(), 100);
  return `${name || "Guide"}${DEVICE_NAME.test(name) ? "-" : ""}.pdf`;
}

/**
 * The longest texts and the most items of a guide, as make_assembly_guide takes them,
 * which an edit keeps to as well.
 */
export const GUIDE_LIMITS = {
  title: 120,
  subtitle: 200,
  intro: 2000,
  time: 40,
  tool: 120,
  tools: 30,
  /** As many as the letters of one and two characters, A to ZZ. */
  parts: 702,
  /** The name of a part. */
  name: 80,
  /** The most of one part, as make_assembly_guide takes a count. */
  count: 999,
  /** The most objects of one part, and the most plates, as a drawing has them. */
  objects: 100_000,
  plates: 100,
  steps: 60,
  text: 1500,
  stepParts: 26,
  pictures: 4,
  note: 500,
  /** The note of what to hold, which Promptline writes for each part that holds later. */
  hold: 2000,
  /** The title of a chapter. */
  chapter: 60,
  finish: 1000,
} as const;

/**
 * The name of a picture of a kept guide, its file in the folder of the guide: a key of
 * its bytes and the ending of its kind, so that the same picture is the same name.
 */
const PICTURE_NAME = /^[0-9a-f]{24}\.(?:png|jpg)$/;

/** Whether a value names a picture of a kept guide. */
export function isGuidePicture(value: unknown): value is string {
  return typeof value === "string" && PICTURE_NAME.test(value);
}

/**
 * What the 3D picture of a step shows, by the parts themselves rather than by their places
 * in the order, so that an update draws it anew once the design or the order is another.
 */
export interface GuideStepView {
  /** The picture, by its name among those of the step. */
  readonly picture: string;
  /** The new parts of the step, by their ids in the model. */
  readonly focus: readonly string[];
  /**
   * The last part that shows, in the order of the steps, where that isn't the last new one;
   * without it, a view of no new part shows the whole piece.
   */
  readonly last?: string | undefined;
  /** Whether the whole piece shows round the new parts. */
  readonly whole?: true | undefined;
  readonly look?: Look | undefined;
  /** Where joints stand, by their ids; the others at 0. */
  readonly pose?: Readonly<Record<string, number | "min" | "max">> | undefined;
  readonly apart?: true | undefined;
  /** Whether the new parts show in place rather than lifted out of it. */
  readonly inPlace?: true | undefined;
}

/** A step of a kept guide: its pictures by their names in the folder of the guide. */
export interface GuideStepSource {
  readonly text: string;
  readonly chapter?: string | undefined;
  readonly parts: readonly string[];
  readonly counts?: StepCounts | undefined;
  readonly pictures: readonly string[];
  /** What its 3D picture shows; none for a step of photos, or of a guide made before. */
  readonly view?: GuideStepView | undefined;
  readonly tip?: string | undefined;
  readonly warning?: string | undefined;
  readonly hold?: string | undefined;
}

/**
 * A guide as Promptline keeps it beside its PDF, which the phone shows step by step
 * and an edit makes anew: its texts, its parts as they were made, its pictures by
 * their names, and for a cover without a picture the finished piece, or the parts as
 * they lie on the plates.
 */
export interface GuideSource {
  readonly title: string;
  readonly subtitle?: string | undefined;
  readonly intro?: string | undefined;
  readonly language: "en" | "de";
  readonly time?: string | undefined;
  readonly difficulty?: Difficulty | undefined;
  /** Whether label_parts scored the letter of each part onto it. */
  readonly lettered?: boolean | undefined;
  readonly tools: readonly string[];
  /** The picture of the cover by its name; null for the finished piece, or the design without one. */
  readonly cover: string | null;
  /** The finished piece in 3D by the name of its picture, where its parts are placed. */
  readonly piece?: string | undefined;
  /** The parts as they lie on the plates as SVG, as the guide was first made; null for an empty design. */
  readonly design: string | null;
  readonly parts: readonly GuidePart[];
  /** The plates with the letters of their parts; none in a guide made before them. */
  readonly plates?: readonly GuidePlate[] | undefined;
  /** The chapters with their pictures, by the addresses or the names that the guide has; those without a picture left out. */
  readonly chapters?: readonly GuideChapter[] | undefined;
  readonly steps: readonly GuideStepSource[];
  readonly finish?: string | undefined;
}

/** A text of at most `most` characters; `empty` allows none. */
function textUpTo(
  value: unknown,
  most: number,
  empty = false,
): value is string {
  return (
    typeof value === "string" &&
    value.length <= most &&
    (empty || value.length > 0)
  );
}

/**
 * An optional text of at most `most` characters, as a kept guide holds it; an empty one,
 * as an agent gives a field that it has nothing for, is none.
 */
function optional(value: unknown, most: number): string | undefined | null {
  if (value === undefined || value === "") {
    return undefined;
  }
  return textUpTo(value, most) ? value : null;
}

/** A list of the items that `each` takes, at most `most` and at least `least`; null else. */
function listOf<T>(
  value: unknown,
  each: (item: unknown) => T | null,
  most: number,
  least = 0,
): T[] | null {
  if (!Array.isArray(value) || value.length > most || value.length < least) {
    return null;
  }
  const items = value.map(each);
  return items.includes(null) ? null : (items as T[]);
}

function partFrom(raw: unknown): GuidePart | null {
  const part = (raw ?? {}) as Record<string, unknown>;
  const objects =
    part.objects === undefined
      ? undefined
      : listOf(
          part.objects,
          (id) => (typeof id === "string" ? id : null),
          GUIDE_LIMITS.objects,
        );
  const plates =
    part.plates === undefined
      ? undefined
      : listOf(
          part.plates,
          (plate) =>
            Number.isSafeInteger(plate) && (plate as number) >= 1
              ? (plate as number)
              : null,
          GUIDE_LIMITS.plates,
        );
  const sheets =
    part.sheets === undefined
      ? undefined
      : listOf(
          part.sheets,
          (sheet) => (Number.isFinite(sheet) ? (sheet as number) : null),
          GUIDE_LIMITS.plates,
        );
  return textUpTo(part.letter, 2) &&
    typeof part.name === "string" &&
    Number.isSafeInteger(part.count) &&
    (part.count as number) >= 1 &&
    typeof part.picture === "string" &&
    Number.isFinite(part.width) &&
    Number.isFinite(part.height) &&
    objects !== null &&
    plates !== null &&
    sheets !== null
    ? {
        letter: part.letter,
        name: partName(part.name, part.letter),
        count: part.count as number,
        picture: part.picture,
        width: part.width as number,
        height: part.height as number,
        ...(objects === undefined ? {} : { objects }),
        ...(plates === undefined ? {} : { plates }),
        ...(sheets === undefined ? {} : { sheets }),
        ...(Number.isFinite(part.area) ? { area: part.area as number } : {}),
      }
    : null;
}

/** The counts of a step by the letters of its parts, each a whole number from 1; null for anything else. */
export function stepCountsFrom(
  value: unknown,
  parts: readonly string[],
): StepCounts | undefined | null {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }
  const entries = Object.entries(value);
  return entries.every(
    ([letter, count]) =>
      parts.includes(letter) &&
      Number.isSafeInteger(count) &&
      count >= 1 &&
      count <= GUIDE_LIMITS.count,
  )
    ? (Object.fromEntries(entries) as StepCounts)
    : null;
}

/** A plate of a kept guide; null for anything else. */
function plateFrom(raw: unknown): GuidePlate | null {
  const plate = (raw ?? {}) as Record<string, unknown>;
  return Number.isSafeInteger(plate.number) &&
    (plate.number as number) >= 1 &&
    textUpTo(plate.name, GUIDE_LIMITS.title, true) &&
    typeof plate.svg === "string"
    ? { number: plate.number as number, name: plate.name, svg: plate.svg }
    : null;
}

/** A chapter of a kept guide, its picture by its name; null for anything else. */
function chapterFrom(raw: unknown): GuideChapter | null {
  const chapter = (raw ?? {}) as Record<string, unknown>;
  return textUpTo(chapter.title, GUIDE_LIMITS.chapter) &&
    isGuidePicture(chapter.picture)
    ? { title: chapter.title, picture: chapter.picture }
    : null;
}

/** What the picture of a step shows, as the file of a guide holds it; undefined for anything else, which loses only the update. */
function viewFrom(
  raw: unknown,
  pictures: readonly string[],
): GuideStepView | undefined {
  const view = (raw ?? {}) as Record<string, unknown>;
  const id = (value: unknown) => (typeof value === "string" ? value : null);
  const focus = listOf(view.focus, id, GUIDE_LIMITS.objects);
  const last = view.last === undefined ? undefined : id(view.last);
  const pose = Object.entries((view.pose ?? {}) as Record<string, unknown>);
  if (
    !(
      pictures.includes(view.picture as string) &&
      focus &&
      last !== null &&
      (view.look === undefined || LOOKS.includes(view.look as Look)) &&
      pose.every(
        ([, at]) => at === "min" || at === "max" || Number.isFinite(at),
      )
    )
  ) {
    return undefined;
  }
  return {
    picture: view.picture as string,
    focus,
    ...(last === undefined ? {} : { last }),
    ...(view.whole === true ? { whole: true } : {}),
    ...(view.look === undefined ? {} : { look: view.look as Look }),
    ...(pose.length === 0
      ? {}
      : {
          pose: Object.fromEntries(pose) as NonNullable<GuideStepView["pose"]>,
        }),
    ...(view.apart === true ? { apart: true } : {}),
    ...(view.inPlace === true ? { inPlace: true } : {}),
  };
}

function stepFrom(raw: unknown): GuideStepSource | null {
  const step = (raw ?? {}) as Record<string, unknown>;
  const parts = listOf(
    step.parts,
    (letter) => (textUpTo(letter, 2) ? letter : null),
    GUIDE_LIMITS.stepParts,
  );
  const pictures = listOf(
    step.pictures,
    (name) => (isGuidePicture(name) ? name : null),
    GUIDE_LIMITS.pictures,
  );
  const tip = optional(step.tip, GUIDE_LIMITS.note);
  const warning = optional(step.warning, GUIDE_LIMITS.note);
  const hold = optional(step.hold, GUIDE_LIMITS.hold);
  const chapter = optional(step.chapter, GUIDE_LIMITS.chapter);
  const counts = parts ? stepCountsFrom(step.counts, parts) : null;
  const view = viewFrom(step.view, pictures ?? []);
  return textUpTo(step.text, GUIDE_LIMITS.text) &&
    parts &&
    pictures &&
    tip !== null &&
    warning !== null &&
    hold !== null &&
    chapter !== null &&
    counts !== null
    ? {
        text: step.text,
        ...(chapter === undefined ? {} : { chapter }),
        parts,
        ...(counts === undefined ? {} : { counts }),
        pictures,
        ...(view === undefined ? {} : { view }),
        ...(tip === undefined ? {} : { tip }),
        ...(warning === undefined ? {} : { warning }),
        ...(hold === undefined ? {} : { hold }),
      }
    : null;
}

/** A kept guide as its file holds it; null where it holds none, or a wrong one. */
export function guideSourceFrom(raw: unknown): GuideSource | null {
  const guide = (raw ?? {}) as Record<string, unknown>;
  const texts = {
    subtitle: optional(guide.subtitle, GUIDE_LIMITS.subtitle),
    intro: optional(guide.intro, GUIDE_LIMITS.intro),
    time: optional(guide.time, GUIDE_LIMITS.time),
    finish: optional(guide.finish, GUIDE_LIMITS.finish),
  };
  const tools = listOf(
    guide.tools,
    (tool) => (textUpTo(tool, GUIDE_LIMITS.tool) ? tool : null),
    GUIDE_LIMITS.tools,
  );
  const parts = listOf(guide.parts, partFrom, GUIDE_LIMITS.parts);
  const plates =
    guide.plates === undefined
      ? undefined
      : listOf(guide.plates, plateFrom, GUIDE_LIMITS.plates);
  const chapters =
    guide.chapters === undefined
      ? undefined
      : listOf(guide.chapters, chapterFrom, GUIDE_LIMITS.steps);
  const steps = listOf(guide.steps, stepFrom, GUIDE_LIMITS.steps, 1);
  const difficulty = guide.difficulty;
  if (
    !(
      textUpTo(guide.title, GUIDE_LIMITS.title) &&
      (guide.language === "en" || guide.language === "de") &&
      Object.values(texts).every((value) => value !== null) &&
      (difficulty === undefined ||
        difficulty === "easy" ||
        difficulty === "medium" ||
        difficulty === "hard") &&
      (guide.lettered === undefined || guide.lettered === true) &&
      (guide.cover === null || isGuidePicture(guide.cover)) &&
      (guide.piece === undefined || isGuidePicture(guide.piece)) &&
      (guide.design === null || typeof guide.design === "string") &&
      tools &&
      parts &&
      plates !== null &&
      chapters !== null &&
      steps
    )
  ) {
    return null;
  }
  const kept = Object.fromEntries(
    Object.entries({ ...texts, difficulty, lettered: guide.lettered }).filter(
      ([, value]) => value !== undefined,
    ),
  );
  return {
    title: guide.title as string,
    language: guide.language,
    tools,
    cover: guide.cover as string | null,
    ...(guide.piece === undefined ? {} : { piece: guide.piece as string }),
    design: guide.design as string | null,
    parts,
    ...(plates === undefined ? {} : { plates }),
    ...(chapters === undefined ? {} : { chapters }),
    steps,
    ...kept,
  };
}

/** The names of all the pictures of a kept guide: its cover, the finished piece and those of its steps. */
export function guidePictureNames(source: GuideSource): string[] {
  return [
    ...new Set([
      ...[source.cover, source.piece].filter(
        (name) => typeof name === "string",
      ),
      ...(source.chapters ?? []).map((chapter) => chapter.picture),
      ...source.steps.flatMap((step) => step.pictures),
    ]),
  ];
}

/** A kept guide as its page shows it, each picture by the address that `url` gives its name. */
export function guideOf(
  source: GuideSource,
  url: (name: string) => string,
): Guide {
  const cover = source.cover ?? source.piece ?? null;
  return {
    title: source.title,
    subtitle: source.subtitle,
    intro: source.intro,
    time: source.time,
    difficulty: source.difficulty,
    lettered: source.lettered,
    tools: source.tools,
    cover:
      cover !== null
        ? { url: url(cover) }
        : source.design === null
          ? null
          : { svg: source.design },
    parts: source.parts,
    plates: source.plates,
    chapters: source.chapters?.map(({ title, picture }) => ({
      title,
      picture: url(picture),
    })),
    steps: source.steps.map((step) => ({
      text: step.text,
      chapter: step.chapter,
      parts: step.parts,
      counts: step.counts,
      pictures: step.pictures.map(url),
      tip: step.tip,
      warning: step.warning,
      hold: step.hold,
    })),
    finish: source.finish,
  };
}

/**
 * What a new guide would have more of than its file holds, so that it could be neither
 * edited nor shown on the phone, each as a reason: its parts, the letters of a step, and
 * its steps together with the `turns` that Promptline puts before them.
 */
export function guideOverflow(
  parts: number,
  steps: readonly (readonly string[])[],
  turns: number,
): string[] {
  const crowded = steps.flatMap((letters, at) =>
    letters.length > GUIDE_LIMITS.stepParts ? [at + 1] : [],
  );
  const count = steps.length + turns;
  return [
    ...(parts > GUIDE_LIMITS.parts
      ? [
          `The guide has ${parts} parts, and the letters A to ZZ name ${GUIDE_LIMITS.parts}: name the parts of the piece in parts, copies as one part.`,
        ]
      : []),
    ...(crowded.length > 0
      ? [
          `Step ${crowded.join(", ")} takes parts of more than ${GUIDE_LIMITS.stepParts} letters: put them on in several steps.`,
        ]
      : []),
    ...(count > GUIDE_LIMITS.steps
      ? [
          `A guide has at most ${GUIDE_LIMITS.steps} steps, and this one ${count} with the ${turns} that turn a plate of two sides over: join steps that put on alike parts.`,
        ]
      : []),
  ];
}

/** What the design has otherwise now than as a guide was made: a part by its letter, or a new one, which has none. */
export interface GuideChange {
  readonly letter?: string;
  readonly name: string;
  readonly change: "gone" | "size" | "shape" | "moved" | "new";
}

/** How far a part may lie or measure otherwise and still be the same, in mm, as numbers are kept to a ten-thousandth. */
const SAME_PART = 0.02;

/** How much more or less material a part may have and still be the same: so many mm², and so large a share of it. */
const SAME_AREA = 0.05;
const SAME_SHARE = 1e-4;

/** The top left corner of what a picture of the guide shows, in mm on the artboard, from the view of its SVG. */
function cornerOf(svg: string): Point {
  const [x = 0, y = 0] = (/viewBox="([^"]*)"/.exec(svg)?.[1] ?? "")
    .split(" ")
    .map(Number);
  return [x, y];
}

/**
 * What the design has otherwise now than as a guide was made, so that the user hears that
 * its list, its map of the plates and its pictures show the piece as it was: parts that
 * are gone, of another size or shape, or elsewhere on their plates, and, of a guide whose
 * views put on every part of the piece, those that came to it. A guide made before its
 * parts knew their objects tells nothing.
 */
export function guideChanges(
  document: Document,
  guide: Pick<GuideSource, "parts" | "plates" | "steps">,
): GuideChange[] {
  const known = guide.parts.flatMap((part) => {
    const ids = part.objects?.filter((id) => document.objects[id]);
    return ids && part.objects?.length
      ? [{ part, ids, there: boxOfIds(document, ids) !== null }]
      : [];
  });
  // The parts of now in one go, by the letters of the guide.
  const there = known.filter((each) => each.there);
  const drawn = new Map(
    guideParts(
      document,
      there.map(({ part, ids }) => ({ name: part.name, ids })),
    ).map((now, at) => [
      (there[at] as (typeof there)[number]).part.letter,
      now,
    ]),
  );
  // How far each plate of the map lies elsewhere on the canvas, which moves no part on it.
  const plates = (guide.plates ?? []).map(({ number, svg }) => {
    const { x, y } = plateView(document, number - 1);
    const [wasX, wasY] = cornerOf(svg);
    return [x - wasX, y - wasY] as const;
  });
  const near = (one: number, other: number) =>
    Math.abs(one - other) <= SAME_PART;
  const changes = known.flatMap(({ part }): GuideChange[] => {
    const { letter, name } = part;
    const now = drawn.get(letter);
    if (!now) {
      return [{ letter, name, change: "gone" }];
    }
    if (!(near(now.width, part.width) && near(now.height, part.height))) {
      return [{ letter, name, change: "size" }];
    }
    if (
      part.area !== undefined &&
      Math.abs((now.area ?? 0) - part.area) > SAME_AREA + part.area * SAME_SHARE
    ) {
      return [{ letter, name, change: "shape" }];
    }
    const [[x, y], [wasX, wasY]] = [
      cornerOf(now.picture),
      cornerOf(part.picture),
    ];
    return plates.length === 0 ||
      plates.some(([dx, dy]) => near(x - wasX, dx) && near(y - wasY, dy))
      ? []
      : [{ letter, name, change: "moved" }];
  });
  if (!guide.steps.some((step) => step.counts)) {
    return changes;
  }
  const letters = partLettersOf(document, guide.parts);
  return [
    ...changes,
    ...solidParts(document).flatMap((part): GuideChange[] =>
      document.assembly?.parts[part.id] && !letters.has(part.id)
        ? [{ name: part.name, change: "new" }]
        : [],
    ),
  ];
}

/** What the editor of a guide calls the parts that changed: each by its letter, one that came to the piece by its name. */
export function changedParts(changes: readonly GuideChange[]): string[] {
  return changes.map(({ letter, name }) => letter ?? name);
}

/** The most parts that changed that the answer of an edit names. */
const NAMED_CHANGES = 12;

/** What the agent hears of the changes of the design since a guide was made; undefined for none. */
export function changesText(
  changes: readonly GuideChange[],
): string | undefined {
  if (changes.length === 0) {
    return undefined;
  }
  const said: Record<GuideChange["change"], string> = {
    gone: "is gone",
    size: "has another size",
    shape: "has another shape",
    moved: "lies elsewhere on the plates",
    new: "is new and has no letter",
  };
  const named = changes
    .slice(0, NAMED_CHANGES)
    .map(
      ({ letter, name, change }) =>
        `${letter === undefined ? name : `${name} ${letter}`} ${said[change]}`,
    );
  const more = changes.length - named.length;
  return `The design changed since this guide was made: ${named.join(", ")}${more > 0 ? ` and ${more} more` : ""}. The list of its parts, its map of the plates and its pictures still show it as it was: tell the user, and call edit_assembly_guide with update where they build the design of now.`;
}

/** Why a guide can't be made: its steps counted from 1. */
export type GuideRefusal =
  /** Steps without a picture, as the user wants one or more in each. */
  | { readonly kind: "bare"; readonly steps: readonly number[] }
  /** Steps that show only pictures of other steps, as the user wants one of each step itself. */
  | { readonly kind: "borrowed"; readonly steps: readonly number[] }
  /** Letters of parts that the guide hasn't. */
  | {
      readonly kind: "letters";
      readonly letters: readonly string[];
      readonly known: readonly string[];
    };

/**
 * Why the steps of a guide can't be made, as make_assembly_guide refuses them and an
 * edit does, in this order: letters of parts that it hasn't, steps without a picture,
 * and steps that show only pictures that other steps show too. A picture is by what
 * it shows, such as its name in a kept guide, so the same one under two names counts
 * once; empty where none.
 */
export function guideRefusals(
  steps: readonly {
    readonly parts: readonly string[];
    readonly pictures: readonly string[];
  }[],
  letters: readonly string[],
): GuideRefusal[] {
  const known = new Set(letters);
  const unknown = [
    ...new Set(
      steps.flatMap((step) => step.parts).filter((one) => !known.has(one)),
    ),
  ];
  const bare = steps.flatMap((step, at) =>
    step.pictures.length === 0 ? [at + 1] : [],
  );
  const shown = new Map<string, number>();
  for (const picture of steps.flatMap((step) => [...new Set(step.pictures)])) {
    shown.set(picture, (shown.get(picture) ?? 0) + 1);
  }
  const borrowed = steps.flatMap((step, at) =>
    step.pictures.length === 0 ||
    step.pictures.some((picture) => shown.get(picture) === 1)
      ? []
      : [at + 1],
  );
  return [
    ...(unknown.length > 0
      ? [{ kind: "letters" as const, letters: unknown, known: letters }]
      : []),
    ...(bare.length > 0 ? [{ kind: "bare" as const, steps: bare }] : []),
    ...(borrowed.length > 0
      ? [{ kind: "borrowed" as const, steps: borrowed }]
      : []),
  ];
}

/**
 * A change of the steps of a guide, as edit_assembly_guide takes it: a step's words,
 * parts, pictures, tip or caution changed (an empty tip or caution goes), a step moved
 * to another place, one added after a step (0 for the first), or one removed. The
 * steps count from 1, as the guide stands when the change comes. The picture of a view
 * comes first: in place of the step's first picture, or before the pictures given.
 */
export interface GuideStepEdit {
  readonly op: "change" | "move" | "add" | "remove";
  readonly step?: number | undefined;
  readonly to?: number | undefined;
  readonly after?: number | undefined;
  readonly text?: string | undefined;
  readonly parts?: readonly string[] | undefined;
  /** The names of the pictures of the step, all of them, or all after that of its view. */
  readonly pictures?: readonly string[] | undefined;
  /** What the view of the step drew, with the name of its picture. */
  readonly view?: GuideStepView | undefined;
  /** How many of each part the view shows new, and what to hold, which come with a view drawn anew. */
  readonly counts?: StepCounts | undefined;
  readonly hold?: string | undefined;
  readonly tip?: string | undefined;
  readonly warning?: string | undefined;
  /** The chapter that the step begins, or belongs to; an empty one takes it away. */
  readonly chapter?: string | undefined;
}

/** A step in a chapter, or in none for an empty one. */
function inChapter(
  step: GuideStepSource,
  chapter: string | undefined,
): GuideStepSource {
  const { chapter: _gone, ...rest } = step;
  return chapter ? { ...rest, chapter } : rest;
}

/** A step with the tip or caution given, which an empty text takes away. */
function noted(
  step: GuideStepSource,
  key: "tip" | "warning",
  value: string | undefined,
): GuideStepSource {
  if (value === undefined) {
    return step;
  }
  const { [key]: _gone, ...rest } = step;
  return value === "" ? rest : { ...rest, [key]: value };
}

/**
 * A step changed as `edit` says, its words, parts and pictures where given; the picture
 * of a view in place of its first, or before the pictures given, with the counts and
 * what to hold of that view, which those of the picture before go with; the counts of
 * the parts that it still names, where it names others.
 */
function changedStep(
  step: GuideStepSource,
  edit: GuideStepEdit,
): GuideStepSource {
  const pictures =
    edit.view === undefined
      ? edit.pictures
      : [edit.view.picture, ...(edit.pictures ?? step.pictures.slice(1))];
  const { counts: _counts, hold: _hold, view: _view, ...rest } = step;
  // What a picture shows goes with it.
  const view =
    edit.view ??
    (step.view && (pictures ?? step.pictures).includes(step.view.picture)
      ? step.view
      : undefined);
  // A view drawn anew names the parts that it puts on besides those that the step named.
  const parts =
    edit.parts ??
    (edit.view !== undefined && edit.counts
      ? [...new Set([...step.parts, ...Object.keys(edit.counts)])]
      : step.parts);
  const counts = edit.view === undefined ? step.counts : edit.counts;
  const kept =
    counts &&
    Object.fromEntries(
      Object.entries(counts).filter(([letter]) => parts.includes(letter)),
    );
  const hold = edit.view === undefined ? step.hold : edit.hold;
  return noted(
    noted(
      {
        ...rest,
        ...(edit.text === undefined ? {} : { text: edit.text }),
        parts,
        ...(kept && Object.keys(kept).length > 0 ? { counts: kept } : {}),
        ...(pictures === undefined ? {} : { pictures }),
        ...(view === undefined ? {} : { view }),
        ...(hold === undefined ? {} : { hold }),
      },
      "tip",
      edit.tip,
    ),
    "warning",
    edit.warning,
  );
}

/**
 * The steps with the one at `from` moved to `to`, both counted from 0, in the chapter that
 * it comes to lie in, as one moved from the wheels into the cabin would cut the cabin in
 * two: it keeps its own beside a step of that, or where it is all of its chapter and lies
 * between two others, else it takes that of the step before it, or of the one after it as
 * the first.
 */
export function movedSteps<T extends { readonly chapter?: string | undefined }>(
  steps: readonly T[],
  from: number,
  to: number,
): T[] {
  const step = steps[from] as T;
  const rest = steps.filter((_, at) => at !== from);
  const beside = [rest[to - 1], rest[to]].filter((each) => each !== undefined);
  const own = step.chapter;
  const [first, second] = beside;
  const within = second !== undefined && first?.chapter === second.chapter;
  const alone = rest.every((each) => each.chapter !== own);
  const keeps =
    first === undefined ||
    beside.some((each) => each.chapter === own) ||
    (alone && !within);
  let moved = step;
  if (!keeps) {
    const { chapter: _gone, ...others } = step;
    const chapter = first.chapter;
    moved = { ...others, ...(chapter === undefined ? {} : { chapter }) } as T;
  }
  return [...rest.slice(0, to), moved, ...rest.slice(to)];
}

/**
 * The steps with their notes of what to hold as the steps stand now, in `language`, from
 * the words of `was`: a part waits only for one that a later step puts on, so that after a
 * move or a removal no note says to hold it for a part that is on already or never comes.
 * A note in other words stays as it is.
 */
export function heldSteps(
  steps: readonly GuideStepSource[],
  was: GuideSource["language"],
  language: GuideSource["language"] = was,
): GuideStepSource[] {
  return steps.map((step, at) => {
    const groups = holdGroups(step.hold ?? "", textOf(was));
    if (groups.length === 0) {
      return step;
    }
    const waiting = groups.filter(({ by }) =>
      steps
        .slice(at + 1)
        .some((later) =>
          later.counts ? by in later.counts : later.parts.includes(by),
        ),
    );
    if (waiting.length === groups.length && language === was) {
      return step;
    }
    const { hold: _gone, ...rest } = step;
    return waiting.length === 0
      ? rest
      : { ...rest, hold: holdNote(waiting, textOf(language), language) };
  });
}

/**
 * The chapters with their pictures after a change of the steps: one that has another title
 * now keeps its picture, found by the pictures of its steps, and one that is gone goes.
 */
export function keptChapters(
  chapters: readonly GuideChapter[],
  before: readonly GuideStepSource[],
  after: readonly GuideStepSource[],
): GuideChapter[] {
  const titles = new Set(chaptersOf(after).map(({ title }) => title));
  const old = new Set(chaptersOf(before).map(({ title }) => title));
  return chapters.flatMap(({ title, picture }) => {
    if (titles.has(title)) {
      return [{ title, picture }];
    }
    const own = new Set(
      before.flatMap((step) => (step.chapter === title ? step.pictures : [])),
    );
    const now = after.find(
      ({ chapter, pictures }) =>
        chapter !== undefined &&
        !old.has(chapter) &&
        pictures.some((each) => own.has(each)),
    )?.chapter;
    return now === undefined ? [] : [{ title: now, picture }];
  });
}

/**
 * The steps of a guide after the changes, one after another; a DocumentError names
 * the first change that can't be made, such as a step that isn't there.
 */
export function editedSteps(
  steps: readonly GuideStepSource[],
  edits: readonly GuideStepEdit[],
): GuideStepSource[] {
  return edits.reduce<GuideStepSource[]>(
    (now, edit, at) => {
      const which = `Change ${at + 1} (${edit.op})`;
      const place = (value: number | undefined, name: string, least = 1) => {
        if (
          value === undefined ||
          !Number.isInteger(value) ||
          value < least ||
          value > now.length
        ) {
          throw new DocumentError(
            `${which} needs ${name} from ${least} to ${now.length}, the steps of the guide at that point; it got ${value ?? "none"}.`,
          );
        }
        return value;
      };
      if (edit.op === "add") {
        const after = place(edit.after, "after", 0);
        if (!edit.text) {
          throw new DocumentError(`${which} needs the text of the new step.`);
        }
        // In the chapter of the step before it, or of the first, unless it begins one.
        const added = inChapter(
          changedStep({ text: edit.text, parts: [], pictures: [] }, edit),
          edit.chapter ?? now[Math.max(0, after - 1)]?.chapter,
        );
        return [...now.slice(0, after), added, ...now.slice(after)];
      }
      const step = place(edit.step, "step") - 1;
      if (edit.op === "remove") {
        return now.filter((_, each) => each !== step);
      }
      if (edit.op === "move") {
        return movedSteps(now, step, place(edit.to, "to") - 1);
      }
      if (edit.text === "") {
        throw new DocumentError(
          `${which} can't leave step ${step + 1} without words.`,
        );
      }
      // A chapter takes the steps after it with it that were in the same one as it.
      const was = now[step]?.chapter;
      const next = now.findIndex(
        (each, index) => index > step && each.chapter !== was,
      );
      const last = next < 0 ? now.length : next;
      return now.map((each, index) => {
        const changed = index === step ? changedStep(each, edit) : each;
        return edit.chapter !== undefined && index >= step && index < last
          ? inChapter(changed, edit.chapter)
          : changed;
      });
    },
    [...steps],
  );
}

/** Why an edit of a guide in the window can't be saved: as a guide is refused, or more. */
export type GuideEditRefusal =
  | GuideRefusal
  /** A guide without a title. */
  | { readonly kind: "title" }
  /** Steps without words. */
  | { readonly kind: "text"; readonly steps: readonly number[] }
  /** The files of the guide or of a picture are gone, as after Promptline started again. */
  | { readonly kind: "gone" }
  /** Its pictures can't be drawn anew, as parts of the design aren't placed in 3D. */
  | { readonly kind: "model" };

/**
 * Why a guide as the editor of the window has it can't be saved, as the main process
 * refuses it too: no title, steps without words, then as guideRefusals says. A picture
 * is by what it shows, as there; empty where none.
 */
export function editRefusals(
  title: string,
  steps: readonly {
    readonly text: string;
    readonly parts: readonly string[];
    readonly pictures: readonly string[];
  }[],
  letters: readonly string[],
): GuideEditRefusal[] {
  const wordless = steps.flatMap((step, at) =>
    step.text.trim() ? [] : [at + 1],
  );
  return [
    ...(title.trim() ? [] : [{ kind: "title" as const }]),
    ...(wordless.length > 0
      ? [{ kind: "text" as const, steps: wordless }]
      : []),
    ...guideRefusals(steps, letters),
  ];
}
