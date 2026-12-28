/**
 * The look that the papers of the user's business share, which Promptline prints on A4:
 * the quote (quote-page.ts) and the sheet that a customer approves (approval-page.ts).
 * Sober, black on white, with the name and the logo of the workshop where the user gave
 * them. Plain functions, so that the window, the main process and the tests share them.
 */
import { type Locale, type MessageKey, textOf } from "./i18n.ts";

/** Who makes the product, as the settings keep it: a name, and a logo as a data URL; "" for none. */
export interface Workshop {
  readonly name: string;
  readonly logo: string;
}

const ESCAPED: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/** A text as HTML shows it, letter by letter. */
export function escaped(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ESCAPED[character] as string);
}

/** The style of every paper. */
const PAPER = `
* { box-sizing: border-box; }
body { margin: 0; }
body, .paper { font-family: "Segoe UI", -apple-system, "Helvetica Neue", Arial, sans-serif; font-size: 10pt; line-height: 1.45; color: #1d1d22; }
header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 1.5pt solid #1d1d22; padding-bottom: 4mm; margin-bottom: 6mm; }
h1 { font-size: 20pt; font-weight: 600; margin: 0; letter-spacing: 0.01em; }
.about { margin: 1mm 0 0; color: #55555c; }
.facts { margin: 0; text-align: right; color: #55555c; }
.facts div { margin: 0; }
.facts b { color: #1d1d22; font-weight: 600; margin-right: 2mm; }
.workshop { display: flex; align-items: center; gap: 3mm; margin: 0 0 5mm; font-size: 11pt; font-weight: 600; }
.workshop img { display: block; max-width: 46mm; max-height: 15mm; object-fit: contain; }
`;

/** What stands at the top of a paper. */
export interface PaperTop {
  readonly title: string;
  /** What it is about, such as the name of the design; "" for nothing. */
  readonly about: string;
  /** The facts at its right, each with its label, such as the date. */
  readonly facts: readonly (readonly [label: string, value: string])[];
  readonly workshop?: Workshop | undefined;
}

/** The workshop above the title of a paper; "" where the user gave neither a name nor a logo. */
function workshopHtml(workshop: Workshop | undefined): string {
  const { name = "", logo = "" } = workshop ?? {};
  return name || logo
    ? `<p class="workshop">${logo ? `<img src="${escaped(logo)}" alt="${escaped(name)}">` : ""}${name ? `<span>${escaped(name)}</span>` : ""}</p>`
    : "";
}

/** The top of a paper: the workshop, the title and what it is about, and its facts. */
export function paperHeader({
  title,
  about,
  facts,
  workshop,
}: PaperTop): string {
  const lines = facts
    .map(
      ([label, value]) =>
        `<div><b>${escaped(label)}</b>${escaped(value)}</div>`,
    )
    .join("");
  return `${workshopHtml(workshop)}<header><div><h1>${escaped(title)}</h1>${about ? `<p class="about">${escaped(about)}</p>` : ""}</div><div class="facts">${lines}</div></header>`;
}

/** The style of a paper with its own after it. */
export function paperStyle(own: string): string {
  return PAPER + own;
}

/** A paper as a whole page of HTML, which runs no script and loads nothing. */
export function paperPage(
  title: string,
  style: string,
  body: string,
  locale: Locale,
): string {
  return `<!doctype html><html lang="${locale}"><head><meta charset="utf-8"><title>${escaped(title)}</title><style>${paperStyle(style)}</style></head><body>${body}</body></html>`;
}

/** A day as the language writes it, such as 19 December 2026 or 19. Dezember 2026. */
export function paperDate(date: Date, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === "de" ? "de-DE" : "en-GB", {
    dateStyle: "long",
  }).format(date);
}

/** A name for the file of a paper: what it is and its design, without the characters that a file name can't hold. */
export function paperFileName(
  title: MessageKey,
  design: string,
  ending: string,
  locale: Locale,
): string {
  const text = textOf(locale);
  const name = design
    .replace(/[\\/:*?"<>|\p{Cc}]/gu, "-")
    .trim()
    .slice(0, 100);
  return `${text(title)} ${name || text("window.untitled")}.${ending}`;
}
