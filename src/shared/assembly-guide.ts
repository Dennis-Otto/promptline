/**
 * An assembly guide of a design as a page to print as PDF: a cover with its title, a
 * picture and how long it takes, what the user needs, the parts with a letter, a
 * picture, their count and their size, and the steps, each with its number, its words,
 * the parts that it takes, a picture where it has one, and a tip or a caution. Plain
 * functions, so that the tests run them without a window; the main process prints the
 * page. docs/mcp.md
 */
import { boxOfIds } from "./document/measure.ts";
import type { Document, DrawObject } from "./document/model.ts";
import { DocumentError } from "./document/model.ts";
import { memberIds } from "./document/refs.ts";
import { elementOf, svgNumber } from "./document/svg.ts";
import type { Text } from "./i18n.ts";
import { type SolidPart, solidParts } from "./solid/parts.ts";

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
 * where `highlighted`, in the order that they lie, the lines over all the fills, as a
 * guide shows its parts with their holes; null where none draws.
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
  // The fills of all first, then all the lines, so that no fill covers the line of a
  // hole that lies before its outline.
  const styled = (fill: string | null, stroke: string | null) =>
    drawn.map(({ id, layer }) =>
      elementOf(
        {
          ...(document.objects[id] as DrawObject),
          style: { fill, stroke, strokeWidth: line, gradient: null },
        } as DrawObject,
        layer.process,
      ),
    );
  const elements = [
    ...styled(highlighted ? HIGHLIGHT_FILL : "#ffffff", null),
    ...styled(null, highlighted ? HIGHLIGHT_LINE : OUTLINE),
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
}

/** A step of the guide, its parts by their letters. */
export interface GuideStep {
  readonly text: string;
  readonly parts: readonly string[];
  /** One or more pictures as data URLs, such as photos or 3D pictures of the parts so far. */
  readonly pictures: readonly string[];
  readonly tip?: string | undefined;
  readonly warning?: string | undefined;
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
 * How much copies of a part may differ in their size and their material, of each, as
 * two strips of a wheel arch drawn by hand half a mm apart in 186 mm.
 */
const COPY_SHARE = 0.01;

/** How far the marks on a copy may reach past its box, in mm. */
const COPY_EDGE = 0.05;

/** Whether two parts that the laser cuts are copies of one: the same size, either way round, as many holes and as much material. */
function copyOf(part: SolidPart, first: SolidPart): boolean {
  const near = (a: number, b: number) => Math.abs(a - b) <= b * COPY_SHARE;
  const { width, height } = first.box;
  return (
    part.holes === first.holes &&
    near(part.area, first.area) &&
    ((near(part.box.width, width) && near(part.box.height, height)) ||
      (near(part.box.width, height) && near(part.box.height, width)))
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
  const objects = memberIds(document, ids);
  const outlined = objects.flatMap((id) => cut.get(id) ?? []);
  const [first] = outlined;
  if (
    first === undefined ||
    outlined.length === 1 ||
    !outlined.every((part) => copyOf(part, first))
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
  const { x, y, width, height } = first.box;
  const on = objects.filter((id) => {
    const box = boxOfIds(document, [id]);
    return (
      !outlines.has(id) &&
      box !== null &&
      box.x >= x - COPY_EDGE &&
      box.y >= y - COPY_EDGE &&
      box.x + box.width <= x + width + COPY_EDGE &&
      box.y + box.height <= y + height + COPY_EDGE
    );
  });
  return { ids: [...own, ...on], copies: outlined.length };
}

/**
 * The parts of the guide with their letters: as asked, or else each group of the
 * design, or else each object on a layer that is cut, as a part of its own; those that
 * draw nothing left out. Each drawn with its holes; one of copies of one outline at
 * its own size, with how many there are where the ask doesn't say.
 */
export function guideParts(
  document: Document,
  asked?: readonly PartAsked[],
): GuidePart[] {
  const groups = Object.values(document.groups ?? {});
  const named: readonly PartAsked[] =
    asked ??
    (groups.length > 0
      ? groups.map((group) => ({ name: group.name, ids: [group.id] }))
      : document.layers
          .filter((layer) => layer.visible && layer.process === "cut")
          .flatMap((layer) =>
            layer.objects.map((id) => ({
              name: (document.objects[id] as DrawObject).name,
              ids: [id],
            })),
          ));
  // The parts that the laser cuts by the object of their outline, once for all.
  const cut = new Map<string, SolidPart[]>();
  for (const part of solidParts(document)) {
    const { object } = part.sources[0] as { object: string };
    cut.set(object, [...(cut.get(object) ?? []), part]);
  }
  return named
    .flatMap((part) => {
      const drawn = drawnOf(document, part.ids, cut);
      const picture = partsPicture(document, drawn.ids);
      return picture ? [{ part, picture, copies: drawn.copies }] : [];
    })
    .map(({ part, picture, copies }, at) => ({
      letter: partLetter(at),
      name: part.name,
      count: part.count ?? copies,
      picture: picture.svg,
      width: picture.width,
      height: picture.height,
    }));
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

/** A size in mm as the guide shows it: whole mm, or a tenth below 10 mm. */
function mm(value: number): string {
  return value < 10
    ? String(Math.round(value * 10) / 10)
    : String(Math.round(value));
}

/** The look of the guide on A4: clear, calm and easy to follow, in print. */
const STYLE = `
@page { size: A4; margin: 14mm 14mm 16mm; }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; font-family: "Segoe UI", -apple-system, "Helvetica Neue", Arial, sans-serif; font-size: 10.5pt; line-height: 1.45; color: #1d1d22; }
h1 { margin: 0 0 4mm; font-size: 28pt; line-height: 1.1; letter-spacing: -0.02em; }
h2 { margin: 0 0 5mm; font-size: 18pt; letter-spacing: -0.01em; }
h3.sub { margin: 0 0 3mm; color: #55555c; font-size: 9pt; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; }
p { margin: 0 0 2mm; }
.cover { display: flex; flex-direction: column; min-height: 265mm; break-after: page; }
.cover .kind { margin-bottom: 3mm; color: ${HIGHLIGHT_LINE}; font-size: 10pt; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; }
.cover .subtitle { margin: -1mm 0 5mm; color: #55555c; font-size: 14pt; }
.cover .picture { display: flex; align-items: center; justify-content: center; margin: 4mm 0 6mm; padding: 8mm; border-radius: 4mm; background: #f4f5f7; }
.cover .picture img { display: block; max-width: 100%; max-height: 130mm; border-radius: 2mm; }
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
.lettered { margin: -1mm 0 3mm; color: #55555c; }
.parts { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4mm; }
.part { break-inside: avoid; display: flex; flex-direction: column; padding: 3mm; border: 0.3mm solid #e1e2e6; border-radius: 3mm; }
.part .shape { display: flex; align-items: center; justify-content: center; height: 30mm; margin: 1mm 0 2mm; }
.part .shape svg { max-width: 100%; max-height: 100%; }
.part .name { font-weight: 600; }
.part .size { color: #6b6b73; font-size: 8.5pt; }
.letter { display: inline-flex; align-items: center; justify-content: center; min-width: 6.5mm; height: 6.5mm; padding: 0 1.5mm; border-radius: 3.25mm; background: #1d1d22; color: #fff; font-size: 9pt; font-weight: 700; }
.part .head { display: flex; align-items: center; justify-content: space-between; }
.count { font-size: 11pt; font-weight: 700; }
.step { break-inside: avoid; display: grid; grid-template-columns: 13mm 1fr; gap: 0 4mm; margin-bottom: 7mm; padding-bottom: 6mm; border-bottom: 0.3mm solid #e1e2e6; }
.step .number { display: flex; align-items: center; justify-content: center; width: 11mm; height: 11mm; border-radius: 50%; background: ${HIGHLIGHT_LINE}; color: #fff; font-size: 14pt; font-weight: 700; }
.step h3 { margin: 1.5mm 0 2mm; font-size: 12pt; }
.uses { display: flex; flex-wrap: wrap; gap: 2mm; margin: 2mm 0 3mm; }
.use { display: flex; align-items: center; gap: 2mm; padding: 1.5mm 2.5mm 1.5mm 1.5mm; border-radius: 2mm; background: #f4f5f7; }
.use .shape { display: flex; width: 16mm; height: 12mm; align-items: center; justify-content: center; }
.use .shape svg { max-width: 100%; max-height: 100%; }
.step .pictures { display: grid; grid-template-columns: repeat(auto-fit, minmax(55mm, 1fr)); gap: 3mm; margin: 2mm 0 3mm; }
.step .picture img { display: block; max-width: 100%; max-height: 95mm; border-radius: 2mm; }
.note { display: flex; gap: 2.5mm; margin-top: 2mm; padding: 2.5mm 3.5mm; border-radius: 2mm; }
.note b { flex: none; }
.tip { background: #e8f6ec; color: #17602b; }
.warning { background: #fdeceb; color: #9b1c1c; }
.finish { break-inside: avoid; padding: 6mm; border-radius: 3mm; background: #f4f5f7; }
`;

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
        `<div class="part"><div class="head"><span class="letter">${part.letter}</span><span class="count">${part.count}×</span></div><div class="shape">${part.picture}</div><div class="name">${escaped(part.name)}</div><div class="size">${mm(part.width)} × ${mm(part.height)} mm</div></div>`,
    )
    .join("");
  const steps = guide.steps
    .map((step, at) => {
      const uses = step.parts
        .map((letter) => byLetter.get(letter))
        .filter((part): part is GuidePart => part !== undefined)
        .map(
          (part) =>
            `<div class="use"><span class="letter">${part.letter}</span><div class="shape">${part.picture}</div><span>${escaped(part.name)}${part.count > 1 ? ` (${part.count}×)` : ""}</span></div>`,
        )
        .join("");
      return `<div class="step"><div class="number">${at + 1}</div><div><h3>${escaped(text("guide.step", { n: at + 1 }))}</h3>${paragraphs(step.text)}${uses ? `<div class="uses">${uses}</div>` : ""}${step.pictures.length > 0 ? `<div class="pictures">${step.pictures.map((picture) => `<div class="picture"><img src="${escaped(picture)}" alt=""></div>`).join("")}</div>` : ""}${step.tip ? `<div class="note tip"><b>${escaped(text("guide.tip"))}</b><span>${escaped(step.tip)}</span></div>` : ""}${step.warning ? `<div class="note warning"><b>${escaped(text("guide.warning"))}</b><span>${escaped(step.warning)}</span></div>` : ""}</div></div>`;
    })
    .join("");
  const finish = guide.finish
    ? `<div class="finish"><h2>${escaped(text("guide.done"))}</h2>${paragraphs(guide.finish)}</div>`
    : "";
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escaped(guide.title)}</title><style>${STYLE}</style></head><body><section class="cover"><div class="kind">${escaped(text("guide.kind"))}</div><h1>${escaped(guide.title)}</h1>${guide.subtitle ? `<div class="subtitle">${escaped(guide.subtitle)}</div>` : ""}${cover}<div class="facts">${facts}</div>${guide.intro ? `<div class="intro">${paragraphs(guide.intro)}</div>` : ""}<div class="made">${escaped(text("guide.made"))}</div></section><section class="need"><h2>${escaped(text("guide.need"))}</h2>${tools}<h3 class="sub">${escaped(text("guide.parts"))}</h3>${lettered}<div class="parts">${parts}</div></section><section class="steps">${steps}${finish}</section></body></html>`;
}

/** A name for the file of a guide: its title without the characters that a file name can't hold. */
export function guideFileName(title: string): string {
  const name = title
    .replace(/[\\/:*?"<>|\p{Cc}]/gu, "-")
    .trim()
    .slice(0, 100);
  return `${name || "Guide"}.pdf`;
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
  steps: 60,
  text: 1500,
  stepParts: 26,
  pictures: 4,
  note: 500,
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

/** A step of a kept guide: its pictures by their names in the folder of the guide. */
export interface GuideStepSource {
  readonly text: string;
  readonly parts: readonly string[];
  readonly pictures: readonly string[];
  readonly tip?: string | undefined;
  readonly warning?: string | undefined;
}

/**
 * A guide as Promptline keeps it beside its PDF, which the phone shows step by step
 * and an edit makes anew: its texts, its parts as they were made, its pictures by
 * their names, and the whole design for a cover without a picture.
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
  /** The picture of the cover by its name; null for the whole design. */
  readonly cover: string | null;
  /** The whole design as SVG, as the guide was first made; null for an empty one. */
  readonly design: string | null;
  readonly parts: readonly GuidePart[];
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

/** An optional text of at most `most` characters, as a kept guide holds it. */
function optional(value: unknown, most: number): string | undefined | null {
  if (value === undefined) {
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
  return textUpTo(part.letter, 2) &&
    textUpTo(part.name, 80) &&
    Number.isSafeInteger(part.count) &&
    (part.count as number) >= 1 &&
    typeof part.picture === "string" &&
    Number.isFinite(part.width) &&
    Number.isFinite(part.height)
    ? {
        letter: part.letter,
        name: part.name,
        count: part.count as number,
        picture: part.picture,
        width: part.width as number,
        height: part.height as number,
      }
    : null;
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
  return textUpTo(step.text, GUIDE_LIMITS.text) &&
    parts &&
    pictures &&
    tip !== null &&
    warning !== null
    ? {
        text: step.text,
        parts,
        pictures,
        ...(tip === undefined ? {} : { tip }),
        ...(warning === undefined ? {} : { warning }),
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
      (guide.design === null || typeof guide.design === "string") &&
      tools &&
      parts &&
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
    design: guide.design as string | null,
    parts,
    steps,
    ...kept,
  };
}

/** A kept guide as its page shows it, each picture by the address that `url` gives its name. */
export function guideOf(
  source: GuideSource,
  url: (name: string) => string,
): Guide {
  return {
    title: source.title,
    subtitle: source.subtitle,
    intro: source.intro,
    time: source.time,
    difficulty: source.difficulty,
    lettered: source.lettered,
    tools: source.tools,
    cover:
      source.cover !== null
        ? { url: url(source.cover) }
        : source.design === null
          ? null
          : { svg: source.design },
    parts: source.parts,
    steps: source.steps.map((step) => ({
      text: step.text,
      parts: step.parts,
      pictures: step.pictures.map(url),
      tip: step.tip,
      warning: step.warning,
    })),
    finish: source.finish,
  };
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
  /** The name of the picture that the view of the step drew. */
  readonly view?: string | undefined;
  readonly tip?: string | undefined;
  readonly warning?: string | undefined;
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
 * of a view in place of its first, or before the pictures given.
 */
function changedStep(
  step: GuideStepSource,
  edit: GuideStepEdit,
): GuideStepSource {
  const pictures =
    edit.view === undefined
      ? edit.pictures
      : [edit.view, ...(edit.pictures ?? step.pictures.slice(1))];
  return noted(
    noted(
      {
        ...step,
        ...(edit.text === undefined ? {} : { text: edit.text }),
        ...(edit.parts === undefined ? {} : { parts: edit.parts }),
        ...(pictures === undefined ? {} : { pictures }),
      },
      "tip",
      edit.tip,
    ),
    "warning",
    edit.warning,
  );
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
        const added = changedStep(
          { text: edit.text, parts: [], pictures: [] },
          edit,
        );
        return [...now.slice(0, after), added, ...now.slice(after)];
      }
      const step = place(edit.step, "step") - 1;
      if (edit.op === "remove") {
        return now.filter((_, each) => each !== step);
      }
      if (edit.op === "move") {
        const to = place(edit.to, "to") - 1;
        const rest = now.filter((_, each) => each !== step);
        return [
          ...rest.slice(0, to),
          now[step] as GuideStepSource,
          ...rest.slice(to),
        ];
      }
      if (edit.text === "") {
        throw new DocumentError(
          `${which} can't leave step ${step + 1} without words.`,
        );
      }
      return now.map((each, index) =>
        index === step ? changedStep(each, edit) : each,
      );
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
  | { readonly kind: "gone" };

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
