/**
 * The sheet that a customer approves before a product is made: its pictures, what it
 * is, the texts and names in it spelled out in plain letters, its size, its material
 * and how it is made, how many, and where the user wants it the price and the day; room
 * for changes, and a line to approve it with the date and a signature. One page on A4
 * in the look of the quote (paper.ts); a long list of names or a long note goes onto a
 * second, so that the line to sign is never cut off (product/approval-room.ts). Plain
 * functions, so that the window shows the page that the main process prints.
 */
import { money } from "./document/quote.ts";
import { formatNumber, type Locale, type MessageKey, textOf } from "./i18n.ts";
import {
  escaped,
  paperFileName,
  paperHeader,
  paperPage,
  paperStyle,
  type Workshop,
} from "./paper.ts";
import type { ApprovalFacts, ApprovalText } from "./product/approval.ts";
import { roomOf } from "./product/approval-room.ts";

/** A price on the sheet: in cents, with the VAT in percent that it holds; none for a business that charges none. */
export interface ApprovalPrice {
  readonly cents: number;
  readonly currency: string;
  readonly vat: number | null;
}

/** What the sheet says: what the drawing gives, and what the user adds, each "" or null where there is none. */
export interface Approval extends ApprovalFacts {
  /** What the customer ordered, in the user's words. */
  readonly title: string;
  readonly customer: string;
  readonly quantity: number;
  readonly price: ApprovalPrice | null;
  /** The day of the sheet and the day that the product is ready by, as the language writes them. */
  readonly date: string;
  readonly due: string;
  readonly note: string;
  readonly workshop: Workshop;
  /** The pictures as data URLs, the first the largest, three at most. */
  readonly pictures: readonly string[];
}

/** The most pictures on the sheet. */
export const MOST_PICTURES = 3;

/**
 * The style of the sheet: a page of A4, whose pictures take what the words leave, which
 * approval-room.ts reckons from the sizes here. Should the words take more than that all
 * the same, the sheet grows onto the next page rather than losing its end.
 */
const STYLE = `
@page { size: A4; margin: 0; }
.sheet { display: flex; flex-direction: column; width: 210mm; min-height: 297mm; padding: 13mm 16mm 11mm; background: #fff; box-decoration-break: clone; page-break-after: always; }
.sheet:last-child { page-break-after: auto; }
.sheet header { margin-bottom: 5mm; }
.pictures { display: grid; flex: 1 0 40mm; gap: 3mm; max-height: 116mm; }
.pictures.two, .pictures.three { grid-template-columns: 1.9fr 1fr; }
.pictures.three { grid-template-rows: 1fr 1fr; }
.pictures.three > :first-child { grid-row: 1 / 3; }
.pictures div { position: relative; min-height: 0; }
.pictures img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; }
.words { display: grid; grid-template-columns: 1fr 1fr; gap: 9mm; margin-top: 5mm; }
h2 { font-size: 10pt; font-weight: 600; margin: 0 0 1mm; }
.quiet { color: #55555c; font-size: 8.5pt; margin: 0 0 2.5mm; }
.texts { margin: 0; padding: 0; list-style: none; }
.texts li { padding: 1.2mm 0; border-bottom: 0.5pt solid #d6d6dc; white-space: pre-line; overflow-wrap: anywhere; line-height: 1.3; }
.texts.large li { font-size: 15pt; }
.texts.middle li { font-size: 11.5pt; }
.texts.small li { font-size: 9pt; padding: 0.6mm 0; }
.texts.small, .texts.many { column-gap: 6mm; }
.texts.small { columns: 2; }
.texts.many { columns: 3; margin-top: 4mm; }
.texts.many li { font-size: 10pt; break-inside: avoid; }
.texts small { color: #55555c; font-size: 8.5pt; margin-left: 2mm; }
.about-it { width: 100%; border-collapse: collapse; }
.about-it th, .about-it td { text-align: left; font-weight: normal; padding: 1.2mm 0; border-bottom: 0.5pt solid #d6d6dc; vertical-align: top; }
.about-it th { width: 27mm; color: #55555c; }
.about-it td div + div { margin-top: 0.4mm; }
.about-it .price td { font-weight: 600; }
.about-it .price small { font-weight: normal; color: #55555c; margin-left: 1.5mm; }
.note { margin: 4mm 0 0; padding: 2.5mm 3.5mm; border-left: 1.5pt solid #1d1d22; background: #f4f4f6; white-space: pre-line; }
.changes { margin-top: 5mm; break-inside: avoid; }
.changes div { height: 7.5mm; border-bottom: 0.5pt solid #a9a9b1; }
.approve { margin-top: 5mm; break-inside: avoid; border: 1pt solid #1d1d22; border-radius: 1.5mm; padding: 3.5mm 4.5mm 3mm; }
.boxes { display: flex; gap: 10mm; font-weight: 600; }
.boxes i { display: inline-block; width: 4mm; height: 4mm; margin-right: 2.2mm; border: 1pt solid #1d1d22; border-radius: 0.6mm; vertical-align: -0.6mm; }
.sign { display: grid; grid-template-columns: 1fr 2fr; gap: 8mm; margin-top: 11mm; }
.sign span { border-top: 0.5pt solid #1d1d22; padding-top: 0.8mm; color: #55555c; font-size: 8.5pt; }
.differs { margin: 3mm 0 0; color: #55555c; font-size: 8.5pt; }
`;

/** A text as the list shows it: a code says that it is one. */
const shownText = ({ text, code }: ApprovalText, locale: Locale) =>
  code ? textOf(locale)("approval.code", { text }) : text;

/** How often a text is there, where more than once. */
const timesText = ({ times }: ApprovalText, locale: Locale) =>
  times > 1 ? textOf(locale)("approval.times", { count: times }) : "";

/** What stands above the texts: whose they are, where the drawing gives several pieces. */
function hintOf({ pieces, pictured }: ApprovalFacts, locale: Locale): string {
  const text = textOf(locale);
  return [
    ...(pieces > 1 ? [text("approval.textsAll", { count: pieces })] : []),
    ...(pictured < pieces ? [text("approval.pictureOne")] : []),
    text("approval.textsHint"),
  ].join(" ");
}

/** The list of the texts, each letter by letter, with how often it is there where more than once. */
function textList(
  texts: readonly ApprovalText[],
  size: string,
  locale: Locale,
): string {
  return `<ul class="texts ${size}">${texts
    .map((each) => {
      const times = timesText(each, locale);
      return `<li>${escaped(shownText(each, locale))}${times ? `<small>${escaped(times)}</small>` : ""}</li>`;
    })
    .join("")}</ul>`;
}

/** The sheet as HTML, for the page that is printed and for the window that shows it. */
export function approvalBody(approval: Approval, locale: Locale): string {
  const text = textOf(locale);
  const { texts, price, workshop } = approval;
  const hint = hintOf(approval, locale);
  const header = (more = "") =>
    paperHeader({
      title: text("approval.title"),
      about: approval.title + more,
      facts: [
        [text("approval.date"), approval.date],
        ...(approval.customer
          ? [[text("approval.customer"), approval.customer] as const]
          : []),
      ],
      workshop,
    });
  const vat = price?.vat
    ? text("approval.inclVat", { rate: formatNumber(locale, price.vat) })
    : "";
  const facts: readonly (readonly [
    label: MessageKey,
    values: readonly (string | null)[],
    small?: string,
  ])[] = [
    ["approval.product", [approval.product]],
    ["approval.size", approval.size],
    ["approval.material", [approval.material]],
    ["approval.colour", [approval.colour]],
    ["approval.making", approval.making],
    ["approval.quantity", [formatNumber(locale, approval.quantity)]],
    [
      "approval.price",
      [price && money(price.cents, price.currency, locale)],
      vat,
    ],
    ["approval.due", [approval.due]],
  ];
  const rows = facts.flatMap(([label, values, small]) => {
    const lines = values.filter((value): value is string => !!value);
    return lines.length > 0 ? [{ label, lines, small }] : [];
  });
  const { size, noteBelow } = roomOf({
    title: approval.title,
    customer: approval.customer,
    workshop,
    hint,
    texts: texts.map((each) =>
      `${shownText(each, locale)} ${timesText(each, locale)}`.trimEnd(),
    ),
    rows: rows.map(({ lines, small }) =>
      small ? [`${lines[0]} ${small}`] : lines,
    ),
    note: approval.note,
  });
  const note = `<p class="note">${escaped(approval.note)}</p>`;
  const pictures = approval.pictures.slice(0, MOST_PICTURES);
  const count = ["none", "one", "two", "three"][pictures.length] as string;
  const spelled =
    texts.length === 0
      ? `<p class="quiet">${escaped(text("approval.noTexts"))}</p>`
      : `<p class="quiet">${escaped(hint)}</p>${
          size === "many"
            ? `<p>${escaped(text("approval.textsNext", { count: texts.length }))}</p>`
            : textList(texts, size, locale)
        }`;
  const first =
    header() +
    `<div class="pictures ${count}">${pictures
      .map((src) => `<div><img src="${escaped(src)}" alt=""></div>`)
      .join("")}</div>` +
    `<div class="words"><section><h2>${escaped(text("approval.texts"))}</h2>${spelled}</section><section><table class="about-it"><tbody>` +
    rows
      .map(
        ({ label, lines, small }) =>
          `<tr${label === "approval.price" ? ' class="price"' : ""}><th scope="row">${escaped(text(label))}</th><td>${lines.map((line) => `<div>${escaped(line)}${small ? `<small>${escaped(small)}</small>` : ""}</div>`).join("")}</td></tr>`,
      )
      .join("") +
    "</tbody></table></section></div>" +
    (approval.note === ""
      ? ""
      : noteBelow
        ? `<p class="differs">${escaped(text("approval.noteNext"))}</p>`
        : note) +
    `<section class="changes"><h2>${escaped(text("approval.changes"))}</h2><div></div><div></div></section>` +
    `<section class="approve"><div class="boxes"><span><i></i>${escaped(text("approval.asShown"))}</span><span><i></i>${escaped(text("approval.withChanges"))}</span></div>` +
    `<div class="sign"><span>${escaped(text("approval.signDate"))}</span><span>${escaped(text("approval.signature"))}</span></div></section>` +
    `<p class="differs">${escaped(text("approval.differs"))}</p>`;
  const second =
    (size === "many"
      ? `<h2>${escaped(text("approval.texts"))}</h2><p class="quiet">${escaped(hint)}</p>${textList(texts, size, locale)}`
      : "") + (noteBelow ? note : "");
  return `<div class="paper"><div class="sheet">${first}</div>${second ? `<div class="sheet">${header(" · 2")}${second}</div>` : ""}</div>`;
}

/** The style of the sheet, for the window that shows it. */
export const APPROVAL_STYLE = paperStyle(STYLE);

/** The sheet as a whole page of HTML, to print. */
export function approvalPage(approval: Approval, locale: Locale): string {
  return paperPage(
    `${textOf(locale)("approval.title")} – ${approval.title}`,
    STYLE,
    approvalBody(approval, locale),
    locale,
  );
}

/** The name of the file of a sheet: what it is, for whom, and what kind of file. */
export function approvalFileName(
  title: string,
  ending: "pdf" | "png" | "jpg",
  locale: Locale,
): string {
  return paperFileName("approval.title", title, ending, locale);
}
