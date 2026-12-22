/**
 * A quote as the user reads it: its tables, which the sheet of the window shows, and
 * its page, which Promptline prints as a PDF on A4, sober as a quote of a business is:
 * the design and the date, what each plate takes of material and of each machine,
 * what a piece costs, the setup once, and the price of one piece and of the order with
 * the margin and the VAT; where a figure is missing, what it needs instead of a price.
 * Plain functions, so that the window, the main process and the tests share them.
 */
import { spokenTime } from "./document/job.ts";
import {
  money,
  type Quote,
  type QuoteMaterial,
  type QuoteNeed,
  WASTE_MARGIN,
} from "./document/quote.ts";
import { deviceName } from "./document/steps.ts";
import { formatNumber, type Locale, plateTitle, textOf } from "./i18n.ts";

const ESCAPED: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

function escaped(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ESCAPED[character] as string);
}

/** A number with at most so many decimals, in the language. */
function decimal(locale: Locale, value: number, places: number): string {
  return formatNumber(locale, String(Number(value.toFixed(places))));
}

/** A row of a table: its label, its detail and its amount, each escaped. */
function row(label: string, detail: string, amount: string, kind = ""): string {
  return `<tr${kind ? ` class="${kind}"` : ""}><th scope="row">${escaped(label)}</th><td class="detail">${escaped(detail)}</td><td class="amount">${escaped(amount)}</td></tr>`;
}

/** The text of what a quote needs, in the language: the setting or the thing that gives it. */
export function needText(
  need: QuoteNeed,
  quote: Quote,
  locale: Locale,
): string {
  const text = textOf(locale);
  return need === "materialPrice"
    ? text("quote.need.materialPrice", {
        material: (quote.material as QuoteMaterial).name[locale],
      })
    : text(`quote.need.${need}`);
}

/** The tables of a quote and what it needs, as HTML in the language. */
export function quoteTables(quote: Quote, locale: Locale): string {
  const text = textOf(locale);
  const cash = (cents: number | null) =>
    cents === null ? "–" : money(cents, quote.currency, locale);
  const needs =
    quote.needs.length > 0
      ? `<div class="quote-needs" role="status"><p>${escaped(text("quote.needs"))}</p><ul>${quote.needs
          .map((need) => `<li>${escaped(needText(need, quote, locale))}</li>`)
          .join("")}</ul></div>`
      : "";
  const plates = quote.plates
    .map((plate) => {
      const size = `${decimal(locale, plate.width, 1)} × ${decimal(locale, plate.height, 1)} mm`;
      const use = plate.use;
      const material = use
        ? row(
            text("quote.material", {
              name: (quote.material as QuoteMaterial).name[locale],
            }),
            use.per === "sheet"
              ? text("quote.useSheet", {
                  share: decimal(locale, use.amount, 2),
                  size,
                })
              : use.per === "piece"
                ? text("quote.usePiece", { count: use.amount })
                : text("quote.useM2", {
                    area: decimal(locale, use.amount, 4),
                    size,
                  }),
            cash(use.cost),
          )
        : row(text("quote.noMaterial"), size, "–");
      // Parts of another thickness than the material, whose price it takes all the same.
      const sheets =
        use && plate.sheets
          ? row(
              text("quote.sheets", {
                mm: plate.sheets
                  .map((sheet) => formatNumber(locale, sheet))
                  .join(" + "),
              }),
              "",
              "",
            )
          : "";
      const machines = plate.machines
        .map(
          (machine) =>
            row(
              deviceName(machine.device) || text("quote.laser"),
              spokenTime(machine.seconds),
              cash(machine.cost),
            ) +
            (machine.ink > 0
              ? row(text("price.ink"), "", cash(machine.ink))
              : ""),
        )
        .join("");
      return (
        `<tbody><tr class="plate"><th scope="rowgroup" colspan="3">${escaped(plateTitle(text, plate.plate, plate.name))}</th></tr>` +
        material +
        sheets +
        machines +
        "</tbody>"
      );
    })
    .join("");
  const piece = quote.piece;
  const pieceRows =
    row(text("quote.materials"), "", cash(piece.material)) +
    row(
      text("quote.machines"),
      quote.seconds > 0 ? spokenTime(quote.seconds) : "",
      cash(piece.machines),
    ) +
    (piece.ink > 0 ? row(text("price.ink"), "", cash(piece.ink)) : "") +
    row(
      text("quote.assembly"),
      text("quote.minutes", { minutes: piece.assemblyMinutes }),
      cash(piece.assembly),
    ) +
    row(text("quote.pieceCost"), "", cash(piece.total), "sum") +
    row(
      text("quote.setup"),
      quote.setup.minutes === null
        ? "–"
        : text("quote.minutes", { minutes: quote.setup.minutes }),
      cash(quote.setup.cost),
    );
  const percent = (value: number | null) =>
    value === null ? "–" : decimal(locale, value, 2);
  const both = quote.count > 1;
  const totalRow = (
    label: string,
    pick: (totals: NonNullable<Quote["one"]>) => number,
    kind = "",
  ) =>
    `<tr${kind ? ` class="${kind}"` : ""}><th scope="row">${escaped(label)}</th>` +
    `<td class="amount">${escaped(quote.one ? cash(pick(quote.one)) : "–")}</td>` +
    (both
      ? `<td class="amount">${escaped(quote.all ? cash(pick(quote.all)) : "–")}</td>`
      : "") +
    "</tr>";
  const totals =
    `<table class="quote-totals"><thead><tr><th></th><th scope="col" class="amount">${escaped(text("quote.one"))}</th>` +
    (both
      ? `<th scope="col" class="amount">${escaped(text("quote.many", { count: quote.count }))}</th>`
      : "") +
    "</tr></thead><tbody>" +
    totalRow(text("quote.costs"), (totals) => totals.costs) +
    totalRow(
      text("quote.margin", { rate: percent(quote.margin) }),
      (totals) => totals.margin,
    ) +
    totalRow(text("quote.net"), (totals) => totals.net, "sum") +
    totalRow(
      text("quote.vat", { rate: percent(quote.vat) }),
      (totals) => totals.vat,
    ) +
    totalRow(
      text(quote.vat === 0 ? "quote.total" : "quote.gross"),
      (totals) => totals.gross,
      "grand",
    ) +
    (both
      ? totalRow(text("quote.each"), (totals) => totals.each, "each")
      : "") +
    "</tbody></table>";
  const notes = [
    text("quote.ruleMaterial", { margin: WASTE_MARGIN }),
    text("quote.ruleTime"),
    // The law on small businesses is Germany's, which a quote in another currency isn't of.
    ...(quote.vat === 0
      ? [text(quote.currency === "EUR" ? "quote.smallBusiness" : "quote.noVat")]
      : []),
  ]
    .map((note) => `<li>${escaped(note)}</li>`)
    .join("");
  return (
    needs +
    `<h3>${escaped(text("quote.plates"))}</h3>` +
    `<table class="quote-lines">${plates || `<tbody>${row(text("quote.need.parts"), "", "–")}</tbody>`}</table>` +
    `<h3>${escaped(text("quote.perPiece"))}</h3>` +
    `<table class="quote-lines"><tbody>${pieceRows}</tbody></table>` +
    `<h3>${escaped(text("quote.totals"))}</h3>` +
    totals +
    `<ul class="quote-notes">${notes}</ul>`
  );
}

/** The style of the page of a quote, for A4: black on white, its tables ruled thin. */
const STYLE = `
@page { size: A4; margin: 18mm 18mm 20mm; }
* { box-sizing: border-box; }
body { margin: 0; font-family: "Segoe UI", -apple-system, "Helvetica Neue", Arial, sans-serif; font-size: 10pt; line-height: 1.45; color: #1d1d22; }
header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 1.5pt solid #1d1d22; padding-bottom: 4mm; margin-bottom: 6mm; }
h1 { font-size: 20pt; font-weight: 600; margin: 0; letter-spacing: 0.01em; }
.about { margin: 1mm 0 0; color: #55555c; }
.facts { margin: 0; text-align: right; color: #55555c; }
.facts div { margin: 0; }
.facts b { color: #1d1d22; font-weight: 600; margin-right: 2mm; }
h3 { font-size: 10.5pt; font-weight: 600; margin: 6mm 0 2mm; text-transform: uppercase; letter-spacing: 0.06em; color: #55555c; }
table { width: 100%; border-collapse: collapse; page-break-inside: auto; }
tr { page-break-inside: avoid; }
th, td { text-align: left; font-weight: normal; padding: 1.6mm 0; border-bottom: 0.5pt solid #d6d6dc; vertical-align: top; }
td.detail { color: #55555c; padding-left: 4mm; }
.amount { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; padding-left: 4mm; }
thead th { color: #55555c; font-size: 9pt; }
tr.plate th { font-weight: 600; padding-top: 3mm; border-bottom: 0.5pt solid #1d1d22; }
tr.sum th, tr.sum td { font-weight: 600; }
tr.grand th, tr.grand td { font-weight: 700; font-size: 11pt; border-top: 1.2pt solid #1d1d22; border-bottom: 1.2pt solid #1d1d22; }
tr.each th, tr.each td { color: #55555c; }
.quote-totals { width: 70%; margin-left: auto; }
.quote-needs { border: 1pt solid #b3261e; color: #b3261e; padding: 3mm 4mm; margin-bottom: 4mm; }
.quote-needs p { margin: 0 0 1mm; font-weight: 600; }
.quote-needs ul { margin: 0; padding-left: 5mm; }
.quote-notes { margin: 8mm 0 0; padding-left: 4mm; color: #55555c; font-size: 8.5pt; }
.quote-notes li { margin-bottom: 1mm; }
`;

/** What a page of a quote says above its tables: the design, its date and the pieces. */
export interface QuoteAbout {
  /** The name of the design, such as that of its project. */
  readonly design: string;
  /** The day of the quote, as the language writes it. */
  readonly date: string;
}

/** The page of a quote as HTML for a PDF, in the language. */
export function quotePage(
  quote: Quote,
  about: QuoteAbout,
  locale: Locale,
): string {
  const text = textOf(locale);
  const facts = [
    [text("quote.date"), about.date],
    [text("quote.count"), String(quote.count)],
  ]
    .map(
      ([label, value]) =>
        `<div><b>${escaped(label as string)}</b>${escaped(value as string)}</div>`,
    )
    .join("");
  return `<!doctype html><html lang="${locale}"><head><meta charset="utf-8"><title>${escaped(text("quote.title"))} – ${escaped(about.design)}</title><style>${STYLE}</style></head><body><header><div><h1>${escaped(text("quote.title"))}</h1><p class="about">${escaped(about.design)}</p></div><div class="facts">${facts}</div></header>${quoteTables(quote, locale)}</body></html>`;
}

/** The day of a quote as the language writes it, such as 19 December 2026 or 19. Dezember 2026. */
export function quoteDate(date: Date, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === "de" ? "de-DE" : "en-GB", {
    dateStyle: "long",
  }).format(date);
}

/** A name for the file of a quote: its design without the characters that a file name can't hold. */
export function quoteFileName(design: string, locale: Locale): string {
  const name = design
    .replace(/[\\/:*?"<>|\p{Cc}]/gu, "-")
    .trim()
    .slice(0, 100);
  return `${textOf(locale)("quote.title")} ${name || textOf(locale)("window.untitled")}.pdf`;
}
