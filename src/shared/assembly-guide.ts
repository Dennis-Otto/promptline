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
import { memberIds } from "./document/refs.ts";
import { elementOf, svgNumber } from "./document/svg.ts";
import type { Text } from "./i18n.ts";

/** The colours of the parts: the outline of each, and the fill and line of those a step takes. */
const OUTLINE = "#4a4a52";
const HIGHLIGHT_FILL = "#d6e6ff";
const HIGHLIGHT_LINE = "#0a64d8";

/** The letters of the parts, A to Z and then AA to AZ. */
export function partLetter(at: number): string {
  const letter = String.fromCharCode(65 + (at % 26));
  return at < 26 ? letter : `A${letter}`;
}

/**
 * The objects as a picture of their own, an SVG fitted to what they draw with a
 * margin, and their size in mm: each outline in a dark grey, filled in the accent
 * where `highlighted`, in the order that they lie, as a guide shows its parts; null
 * where none draws.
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
  const wanted = new Set(ids);
  const elements = document.layers.flatMap((layer) =>
    layer.objects
      .filter((id) => wanted.has(id))
      .map((id) =>
        elementOf(
          {
            ...(document.objects[id] as DrawObject),
            style: {
              fill: highlighted ? HIGHLIGHT_FILL : "#ffffff",
              stroke: highlighted ? HIGHLIGHT_LINE : OUTLINE,
              strokeWidth: line,
              gradient: null,
            },
          } as DrawObject,
          layer.process,
        ),
      ),
  );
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
 * The parts of the guide with their letters: as asked, or else each group of the
 * design, or else each object on a layer that is cut, as a part of its own; those that
 * draw nothing left out.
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
  return named
    .flatMap((part) => {
      const picture = partsPicture(document, memberIds(document, part.ids));
      return picture ? [{ part, picture }] : [];
    })
    .map(({ part, picture }, at) => ({
      letter: partLetter(at),
      name: part.name,
      count: part.count ?? 1,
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
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escaped(guide.title)}</title><style>${STYLE}</style></head><body><section class="cover"><div class="kind">${escaped(text("guide.kind"))}</div><h1>${escaped(guide.title)}</h1>${guide.subtitle ? `<div class="subtitle">${escaped(guide.subtitle)}</div>` : ""}${cover}<div class="facts">${facts}</div>${guide.intro ? `<div class="intro">${paragraphs(guide.intro)}</div>` : ""}<div class="made">${escaped(text("guide.made"))}</div></section><section class="need"><h2>${escaped(text("guide.need"))}</h2>${tools}<h3 class="sub">${escaped(text("guide.parts"))}</h3><div class="parts">${parts}</div></section><section class="steps">${steps}${finish}</section></body></html>`;
}

/** A name for the file of a guide: its title without the characters that a file name can't hold. */
export function guideFileName(title: string): string {
  const name = title
    .replace(/[\\/:*?"<>|\p{Cc}]/gu, "-")
    .trim()
    .slice(0, 100);
  return `${name || "Guide"}.pdf`;
}
