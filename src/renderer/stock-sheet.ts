/**
 * The sheet of the user's stock: the sheets, the blanks and the offcuts as rows, each with
 * its small drawing, how many there are and where it lies, and above them what is to be
 * bought again; the form of one; which offcuts the parts of the drawing fit onto; and what
 * booking a job out changes, to look at first. As plain functions, so that the tests run
 * them without a page.
 */
import { Minus, Pencil, Plus, Trash2 } from "lucide";
import {
  type BlankShape,
  MAX_BLANK_NAME,
  MAX_BLANK_SIDE,
} from "../shared/document/document-blank.ts";
import { formatNumber, type MessageKey, textOf } from "../shared/i18n.ts";
import type { BookChoice, BookPlan } from "../shared/stock/book-out.ts";
import type { Rest, Shaped } from "../shared/stock/rest.ts";
import {
  inOrder,
  MAX_PLACE,
  MAX_WHY,
  missing,
  recordArea,
  STOCK_KINDS,
  type StockKind,
  type StockRecord,
  type StockWords,
  stockFound,
  stockFrom,
  stockName,
  stockSize,
  toBuy,
} from "../shared/stock/stock-record.ts";
import { escapeHtml } from "./html.ts";
import { formatMm, parseMm } from "./inspector.ts";
import { iconSvg } from "./layers.ts";
import { materialPickerHtml } from "./material-picker.ts";
import { shapePicture, stockPicture } from "./stock-picture.ts";

/** From how many records on the sheet offers its search. */
export const SEARCH_FROM = 8;

/** A day as the window writes it, such as "3 Nov 2026". */
function day(iso: string, locale: StockWords["locale"]): string {
  return new Intl.DateTimeFormat(locale === "de" ? "de-DE" : "en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(iso));
}

const button = (
  act: string,
  label: string,
  { hint, disabled }: ButtonLook = {},
) =>
  `<button type="button" class="blank-button" data-stock-act="${act}"${hint ? ` title="${escapeHtml(hint)}"` : ""}${disabled ? " disabled" : ""}>${escapeHtml(label)}</button>`;

interface ButtonLook {
  readonly hint?: string;
  readonly disabled?: boolean;
}

/** What the list shows beside its records. */
export interface StockListLook {
  readonly count: number;
  /** Whether something is drawn, which can be laid onto an offcut and booked out. */
  readonly drawn: boolean;
}

/** The parts of the list that stay: its search and its buttons, the rows, and what the drawing can do with them. */
export function stockListHtml(
  { count, drawn }: StockListLook,
  { locale }: Pick<StockWords, "locale">,
): string {
  const text = textOf(locale);
  const find = escapeHtml(text("stock.find"));
  return (
    `<div class="blank-top"><input type="search" class="blank-find" name="stock-find" autocomplete="off" spellcheck="false" placeholder="${find}" aria-label="${find}"${count < SEARCH_FROM ? " hidden" : ""}>` +
    `<span class="stock-add">${escapeHtml(text("stock.add"))}</span>` +
    STOCK_KINDS.map((kind) =>
      button(`new-${kind}`, text(`stock.kind.${kind}`)),
    ).join("") +
    `</div><div class="stock-list"></div>` +
    '<p class="refusal" role="alert" hidden></p>' +
    `<div class="alert-buttons"><span class="stock-drawing">${button("fit", text("stock.fit"), { hint: text("stock.fitHint"), disabled: !drawn })}${button("book", text("stock.book"), { hint: text("stock.bookHint"), disabled: !drawn })}</span>` +
    `<button type="button" data-stock-act="close">${escapeHtml(text("blanks.close"))}</button></div>`
  );
}

/** The details of a record below its name: its size, where it lies and since when, and its lowest number. */
function details(record: StockRecord, words: StockWords): string {
  const text = textOf(words.locale);
  return [
    stockSize(record, words),
    record.place,
    record.kind === "offcut" && record.since
      ? text("stock.since", { day: day(record.since, words.locale) })
      : undefined,
    record.least ? text("stock.atLeast", { count: record.least }) : undefined,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** A record as a row: its drawing, its words, its number with a button each way, and what can be done with it. */
function rowHtml(
  record: StockRecord,
  words: StockWords,
  on: string | null,
): string {
  const text = textOf(words.locale);
  const id = escapeHtml(record.id);
  const name = stockName(record, words);
  const icon = (act: string, key: MessageKey, image: typeof Plus, off = "") => {
    const label = escapeHtml(text(key, { name }));
    return `<button type="button" class="icon-button blank-icon" data-stock-${act}="${id}" title="${label}" aria-label="${label}"${off}>${iconSvg(image)}</button>`;
  };
  const low = missing(record) > 0;
  const take = escapeHtml(text("stock.takeHint", { name }));
  return (
    `<div class="stock-row${record.id === on ? " chosen" : ""}" role="listitem">` +
    `<span class="stock-picture">${stockPicture(record, words.blanks)}</span>` +
    `<span class="stock-words${record.kind === "offcut" ? " stock-wide" : ""}"><span class="blank-name" title="${escapeHtml(name)}">${escapeHtml(name)}</span><span class="blank-size" title="${escapeHtml(details(record, words))}">${escapeHtml(details(record, words))}</span></span>` +
    (record.kind === "offcut"
      ? ""
      : `<span class="stock-count${low ? " low" : ""}">${icon("less", "stock.less", Minus, record.count === 0 ? " disabled" : "")}<output aria-label="${escapeHtml(text("stock.countOf", { name }))}">${formatNumber(words.locale, record.count)}</output>${icon("more", "stock.more", Plus)}</span>`) +
    `<button type="button" class="blank-button" data-stock="${id}" title="${take}" aria-label="${take}">${escapeHtml(text("stock.take"))}</button>` +
    `<span class="blank-actions">${icon("edit", "stock.edit", Pencil)}${icon("delete", "stock.delete", Trash2)}</span></div>`
  );
}

/**
 * The records that have the words typed as rows below their kinds, that of the drawing
 * marked, with what is to be bought again above them; a line where there are none.
 */
export function stockRowsHtml(
  records: readonly StockRecord[],
  typed: string,
  words: StockWords,
  on: string | null,
): string {
  const text = textOf(words.locale);
  const found = inOrder(stockFound(records, words, typed), words);
  if (found.length === 0) {
    return `<p class="blank-note">${escapeHtml(text(records.length === 0 ? "stock.empty" : "stock.none"))}</p>`;
  }
  const low = toBuy(records, words);
  return (
    (low.length > 0
      ? `<div class="stock-buy"><span>${escapeHtml(text("stock.buy", { names: low.map((record) => `${missing(record)} × ${stockName(record, words)}`).join(", ") }))}</span>${button("copy-buy", text("stock.copyBuy"))}</div>`
      : "") +
    STOCK_KINDS.map((kind) => {
      const own = found.filter((record) => record.kind === kind);
      const title = escapeHtml(text(`stock.kinds.${kind}`));
      return own.length === 0
        ? ""
        : `<h3 class="stock-head">${title}</h3><div class="stock-rows" role="list" aria-label="${title}">${own.map((record) => rowHtml(record, words, on)).join("")}</div>`;
    }).join("")
  );
}

/** A record as its form begins and goes on: what is known of it yet, without an id while it is new. */
export type StockDraft = Partial<StockRecord> & { readonly kind: StockKind };

/** An outline that the form of an offcut offers, of the photo under the drawing, of what a job left, or of the selection. */
export interface OfferedShape extends Shaped {
  readonly from: "photo" | "rest" | "selection";
}

/** What the form of a record offers. */
export interface StockFormOffer {
  readonly currency: string;
  readonly shapes: readonly OfferedShape[];
  /** The blanks that the stock counts already, by their ids. */
  readonly counted: readonly string[];
}

/** A number in a field as the language writes it; nothing for none. */
const figure = (value: number | undefined, { locale }: StockWords): string =>
  value === undefined
    ? ""
    : escapeHtml(
        locale === "de" ? formatMm(value).replace(".", ",") : formatMm(value),
      );

/** The form of a record with what is known of it: the few fields of its kind, the rest folded away. */
export function stockFormHtml(
  draft: StockDraft,
  words: StockWords,
  { currency, shapes, counted }: StockFormOffer,
): string {
  const text = textOf(words.locale);
  const say = (key: MessageKey) => escapeHtml(text(key));
  const { kind, material } = draft;
  const number = (
    name: string,
    label: MessageKey,
    value: number | undefined,
    unit = "",
    hint?: MessageKey,
  ) =>
    `<label class="blank-measure"${hint ? ` title="${say(hint)}"` : ""}><span class="blank-label">${say(label)}</span><span class="blank-number"><input class="blank-figure" name="${name}" value="${figure(value, words)}" inputmode="decimal" autocomplete="off">${unit ? ` <span class="blank-unit">${escapeHtml(unit)}</span>` : ""}</span></label>`;
  const line = (
    name: string,
    label: MessageKey,
    value: string | undefined,
    most: number,
    placeholder = "",
  ) =>
    `<label class="blank-field"><span class="blank-label">${say(label)}</span><input name="${name}" value="${escapeHtml(value ?? "")}" maxlength="${most}" autocomplete="off" spellcheck="false" placeholder="${escapeHtml(placeholder)}"></label>`;
  const open = words.blanks.filter(
    ({ id }) => id === draft.blank?.id || !counted.includes(id),
  );
  const what =
    kind === "blank"
      ? `<label class="blank-field"><span class="blank-label">${say("stock.kind.blank")}</span><select name="blank">${open
          .map(
            ({ id, name }) =>
              `<option value="${escapeHtml(id)}"${id === draft.blank?.id ? " selected" : ""}>${escapeHtml(name)}</option>`,
          )
          .join("")}</select></label>`
      : `<label class="blank-field"><span class="blank-label">${say("blanks.material")}</span>${materialPickerHtml(
          "material",
          words.library,
          words.locale,
          {
            chosen: material?.id ?? null,
            ...(material ? { missing: material.name } : {}),
            none: text("stock.chooseMaterial"),
            noneAlways: true,
          },
        )}</label>`;
  const measures =
    (draft.outline
      ? `<p class="stock-own"><span>${escapeHtml(text("stock.ownOutline", { size: stockSize({ width: 0, height: 0, ...draft, thickness: undefined }, words) }))}</span>${button("drop-outline", text("blanks.reset"))}</p>`
      : number("width", "blanks.width", draft.width, "mm") +
        number("height", "blanks.height", draft.height, "mm")) +
    number("thickness", "blanks.thickness", draft.thickness, "mm");
  const from =
    kind === "offcut" && shapes.length > 0
      ? `<fieldset><legend>${say("stock.outlineFrom")}</legend><div class="stock-shapes">${shapes
          .map((shape, at) => {
            const label = escapeHtml(
              `${text(`stock.from.${shape.from}`)}: ${stockSize({ ...shape, kind: "offcut" }, words)}`,
            );
            return `<button type="button" class="stock-shape" data-stock-shape="${at}" title="${label}" aria-label="${label}">${shapePicture(shape)}</button>`;
          })
          .join("")}</div></fieldset>`
      : "";
  const bookings = draft.bookings ?? [];
  return (
    `<div class="blank-fields"><div class="blank-head"><div class="blank-shown" aria-hidden="true"></div><div class="blank-heading">${what}` +
    line(
      "place",
      "stock.place",
      draft.place,
      MAX_PLACE,
      text("stock.placeExample"),
    ) +
    `</div></div>${from}` +
    (kind === "blank"
      ? ""
      : `<fieldset><legend>${say("blanks.measures")}</legend><div class="blank-measures">${measures}</div></fieldset>`) +
    (kind === "offcut"
      ? ""
      : `<fieldset><legend>${say("stock.there")}</legend><div class="blank-measures">${number("count", "stock.count", draft.count ?? (draft.id ? 0 : 1))}${number("least", "stock.least", draft.least, "", "stock.leastHint")}${
          kind === "sheet"
            ? number(
                "price",
                "stock.price",
                draft.price,
                currency,
                "stock.priceHint",
              )
            : ""
        }</div></fieldset>`) +
    `<details class="blank-more"><summary class="blank-buying">${say("stock.more.title")}</summary>` +
    (kind === "blank"
      ? ""
      : line(
          "name",
          "stock.name",
          draft.name,
          MAX_BLANK_NAME,
          text("stock.nameExample"),
        )) +
    `<label class="blank-field"><span class="blank-label">${say("stock.sinceField")}</span><input type="date" name="since" value="${draft.since?.slice(0, 10) ?? ""}"></label>` +
    (kind === "offcut"
      ? `<label class="blank-field" title="${say("stock.worthHint")}"><span class="blank-label">${say("stock.worth")}</span><span class="blank-number"><input class="blank-figure" name="price" value="${figure(draft.price, words)}" inputmode="decimal" autocomplete="off"> <span class="blank-unit">${escapeHtml(currency)}</span></span></label>`
      : "") +
    (bookings.length > 0
      ? `<h3 class="stock-head">${say("stock.bookings")}</h3><ul class="stock-bookings">${bookings
          .map(
            ({ at, by, count, why }) =>
              `<li class="stock-booking"><span>${escapeHtml(day(at, words.locale))}</span><span>${by > 0 ? "+" : "−"}${formatNumber(words.locale, Math.abs(by))} → ${formatNumber(words.locale, count)}</span><span>${escapeHtml(why ?? text("stock.byHand"))}</span></li>`,
          )
          .join("")}</ul>`
      : "") +
    "</details></div>" +
    '<p class="refusal" role="alert" hidden></p>' +
    `<div class="alert-buttons"><button type="button" data-stock-act="back">${say("file.cancel")}</button>` +
    `<button type="submit" class="default" data-stock-act="save">${say("blanks.save")}</button></div>`
  );
}

/** What a form of the sheet holds, by the names of its fields. */
export type StockFields = Readonly<Record<string, string>>;

/** The fields of a form from its pairs; the last of a name counts. */
export function stockFields(
  pairs: Iterable<[string, FormDataEntryValue]>,
): StockFields {
  return Object.fromEntries(
    [...pairs].map(([name, value]) => [name, String(value).trim()]),
  );
}

/** The record as its form says it so far, a number that is wrong or missing left out. */
export function stockDraftOf(
  fields: StockFields,
  before: StockDraft,
  { blanks, library, locale }: StockWords,
): StockDraft {
  const { kind, id, outline, bookings } = before;
  const mm = (name: string) => parseMm(fields[name] ?? "") ?? undefined;
  const blank = blanks.find((each) => each.id === fields.blank);
  const material = library.find((each) => each.id === fields.material);
  const draft: Partial<Record<keyof StockRecord, unknown>> = {
    id,
    kind,
    name: fields.name || undefined,
    material: material
      ? { id: material.id, name: material.name[locale] }
      : fields.material && fields.material === before.material?.id
        ? before.material
        : undefined,
    blank: blank && { id: blank.id, name: blank.name },
    outline,
    width: outline ? before.width : mm("width"),
    height: outline ? before.height : mm("height"),
    thickness: mm("thickness"),
    count: mm("count"),
    least: mm("least"),
    price: mm("price"),
    place: fields.place || undefined,
    since: fields.since || undefined,
    bookings,
  };
  return Object.fromEntries(
    Object.entries(draft).filter(([, value]) => value !== undefined),
  ) as unknown as StockDraft;
}

/** The record of a form, to keep, or why not in the words of the window. */
export function readStockForm(
  fields: StockFields,
  before: StockDraft,
  words: StockWords,
): StockRecord | string {
  const text = textOf(words.locale);
  const draft = stockDraftOf(fields, before, words);
  const { kind } = draft;
  if (kind === "blank" ? !draft.blank : !draft.material) {
    return text(
      kind === "blank" ? "stock.refused.blank" : "stock.refused.material",
    );
  }
  // An id only so that it is checked whole: the main process gives a new one its own.
  const record = stockFrom({ ...draft, id: before.id ?? "new" });
  if (!record) {
    return text("blanks.refused.size", { most: MAX_BLANK_SIDE });
  }
  const { count } = fields;
  if (
    kind !== "offcut" &&
    (draft.count === undefined || !/^\d{1,5}$/.test(count as string))
  ) {
    return text("stock.refused.count");
  }
  return fields.price && !record.price ? text("blanks.refused.price") : record;
}

/** An offcut that all parts of the drawing fit onto, with them as they would lie on it. */
export interface FitShown {
  readonly id: string;
  readonly turned: boolean;
  readonly parts: BlankShape;
}

/** The search for offcuts as it stands: the how-manyth it tries, and what it found. */
export interface FitLook {
  readonly at: number;
  readonly of: number;
  readonly running: boolean;
  readonly fits: readonly FitShown[];
  /** The sheets that the parts can go onto instead, the smallest first. */
  readonly sheets: readonly StockRecord[];
}

/** Which offcuts the parts of the drawing fit onto, the smallest first, or a sheet instead where none takes them all. */
export function stockFitHtml(
  { at, of, running, fits, sheets }: FitLook,
  records: readonly StockRecord[],
  words: StockWords,
  asItLies: (record: StockRecord, turned: boolean) => Shaped,
): string {
  const text = textOf(words.locale);
  const found = fits.flatMap((fit) => {
    const record = records.find((each) => each.id === fit.id);
    return record ? [{ ...fit, record }] : [];
  });
  const said = running
    ? text("stock.fitting", { at, of })
    : of === 0
      ? text("stock.fitNoOffcut")
      : found.length === 0
        ? text(of === 1 ? "stock.fitNotOne" : "stock.fitNone", { of })
        : text(found.length === 1 ? "stock.fitOne" : "stock.fitMany", {
            count: found.length,
          });
  const tile = (record: StockRecord, picture: string, more = "") =>
    `<div class="stock-fit"><span class="blank-shown">${picture}</span><span class="blank-name">${escapeHtml(stockName(record, words))}</span><span class="blank-size">${escapeHtml(details(record, words))}</span>${more ? `<span class="blank-size">${escapeHtml(more)}</span>` : ""}` +
    `<button type="button" class="blank-button" data-stock="${escapeHtml(record.id)}">${escapeHtml(text("stock.take"))}</button></div>`;
  return (
    `<p class="stock-said" role="status">${running ? '<span class="ring" aria-hidden="true"></span>' : ""}${escapeHtml(said)}</p>` +
    (found.length > 0
      ? `<div class="stock-fits">${found
          .map(({ record, turned, parts }) =>
            tile(
              record,
              shapePicture(asItLies(record, turned), parts),
              turned ? text("stock.turned") : "",
            ),
          )
          .join("")}</div>`
      : running
        ? ""
        : sheets.length > 0
          ? `<p class="stock-said">${escapeHtml(text("stock.fitSheet"))}</p><div class="stock-fits">${sheets
              .slice(0, 3)
              .map((record) =>
                tile(
                  record,
                  shapePicture(record),
                  text("stock.thereCount", { count: record.count }),
                ),
              )
              .join("")}</div>`
          : `<p class="blank-note">${escapeHtml(text("stock.fitNoSheet"))}</p>`) +
    '<p class="refusal" role="alert" hidden></p>' +
    `<div class="alert-buttons"><button type="button" data-stock-act="back">${escapeHtml(text("stock.toList"))}</button></div>`
  );
}

/**
 * What booking a job out changes, to look at and to change before: how many of what goes,
 * with the number before and after it, and what is left, to be kept as an offcut or not.
 */
export function stockBookHtml(
  plan: BookPlan,
  words: StockWords,
  why: string,
): string {
  const text = textOf(words.locale);
  const say = (key: MessageKey) => escapeHtml(text(key));
  const lines = plan.lines
    .map(({ records, count }, at) => {
      const [first, ...others] = records as readonly [
        StockRecord,
        ...StockRecord[],
      ];
      const label = (record: StockRecord) =>
        `${stockName(record, words)} · ${details(record, words)}`;
      const which =
        others.length === 0
          ? `<input type="hidden" name="which-${at}" value="${escapeHtml(first.id)}"><span class="stock-words"><span class="blank-name">${escapeHtml(stockName(first, words))}</span><span class="blank-size">${escapeHtml(details(first, words))}</span></span>`
          : `<select name="which-${at}" aria-label="${say("stock.which")}">${records
              .map(
                (record) =>
                  `<option value="${escapeHtml(record.id)}">${escapeHtml(label(record))}</option>`,
              )
              .join("")}</select>`;
      return first.kind === "offcut"
        ? `<div class="stock-line"><span class="stock-picture">${stockPicture(first, words.blanks)}</span>${which}<label class="blank-check"><input type="checkbox" name="take-${at}" value="1" checked> ${say("stock.usedUp")}</label></div>`
        : `<div class="stock-line"><span class="stock-picture">${stockPicture(first, words.blanks)}</span>${which}<label class="blank-number"><input class="blank-figure stock-few" name="take-${at}" value="${count}" inputmode="numeric" autocomplete="off" aria-label="${say("stock.howMany")}"> <output class="stock-after" data-stock-after="${at}"></output></label></div>`;
    })
    .join("");
  const rests = plan.rests
    .map((rest) => restHtml(rest, plan.rests.length > 1, words))
    .join("");
  const nothing = plan.lines.length === 0 && plan.rests.length === 0;
  return (
    `<div class="blank-fields">` +
    (plan.unknown
      ? `<p class="stock-said">${escapeHtml(text("stock.unknown", { name: plan.unknown.name }))}</p>`
      : nothing
        ? `<p class="stock-said">${say("stock.nothingToBook")}</p>`
        : "") +
    (lines
      ? `<fieldset><legend>${say("stock.goes")}</legend>${lines}</fieldset>`
      : "") +
    (rests
      ? `<fieldset><legend>${say("stock.left")}</legend>${rests}` +
        `<label class="blank-field"><span class="blank-label">${say("stock.place")}</span><input name="place" maxlength="${MAX_PLACE}" autocomplete="off" spellcheck="false" placeholder="${say("stock.placeExample")}" value="${escapeHtml(plan.lines.flatMap(({ records }) => (records[0]?.kind === "offcut" && records[0].place) || [])[0] ?? "")}"></label></fieldset>`
      : "") +
    (nothing
      ? ""
      : `<label class="blank-field"><span class="blank-label">${say("stock.why")}</span><input name="why" maxlength="${MAX_WHY}" autocomplete="off" spellcheck="false" value="${escapeHtml(why)}"></label>`) +
    '</div><p class="refusal" role="alert" hidden></p>' +
    `<div class="alert-buttons"><button type="button" data-stock-act="back">${say("file.cancel")}</button>` +
    (nothing
      ? ""
      : `<button type="submit" class="default" data-stock-act="book-now">${say("stock.bookNow")}</button>`) +
    "</div>"
  );
}

/** What a plate leaves: its drawing, how large it is, and whether it is kept, whole or as its largest rectangle. */
function restHtml(rest: Rest, several: boolean, words: StockWords): string {
  const text = textOf(words.locale);
  const { plate, width, height, largest, outline } = rest;
  const size = (of: { readonly width: number; readonly height: number }) =>
    `${formatNumber(words.locale, of.width)} × ${formatNumber(words.locale, of.height)} mm`;
  const option = (value: string, key: MessageKey, of?: typeof largest) =>
    `<option value="${value}">${escapeHtml(text(key, { size: of ? size(of) : "" }))}</option>`;
  return (
    `<div class="stock-line"><span class="stock-picture stock-large">${shapePicture(rest)}</span>` +
    `<label class="stock-words">${several ? `<span class="blank-size">${escapeHtml(text("stock.ofPlate", { plate: plate + 1 }))}</span>` : ""}` +
    `<select name="keep-${plate}" aria-label="${escapeHtml(text("stock.left"))}">${option("whole", "stock.keepWhole", { width, height })}${outline ? option("square", "stock.keepSquare", largest) : ""}${option("none", "stock.keepNone")}</select></label></div>`
  );
}

/** The records that lines of a plan take by the fields so far, each with its number now and after, below 0 as it is reckoned. */
export function bookAfter(
  plan: BookPlan,
  fields: StockFields,
): { readonly record: StockRecord; readonly after: number }[] {
  return plan.lines.map(({ records }, at) => {
    const record = (records.find((each) => each.id === fields[`which-${at}`]) ??
      records[0]) as StockRecord;
    return { record, after: record.count - amount(fields[`take-${at}`]) };
  });
}

const amount = (typed: string | undefined): number =>
  /^\d{1,6}$/.test(typed ?? "") ? Number(typed) : 0;

/** What a line says of the number of its record: before, after it, and where there are too few. */
export function afterText(
  { record, after }: ReturnType<typeof bookAfter>[number],
  { locale }: Pick<StockWords, "locale">,
): string {
  const text = textOf(locale);
  const now = formatNumber(locale, record.count);
  return after < 0
    ? text("stock.tooFew", { count: record.count })
    : `${now} → ${formatNumber(locale, after)}`;
}

/** What the user chose of a plan, from its fields. */
export function bookChoiceOf(plan: BookPlan, fields: StockFields): BookChoice {
  return {
    take: bookAfter(plan, fields).map(({ record, after }) => ({
      id: record.id,
      count: record.count - after,
    })),
    keep: plan.rests.flatMap(({ plate }) => {
      const how = fields[`keep-${plate}`];
      return how === "whole" || how === "square"
        ? [{ plate, place: fields.place, square: how === "square" }]
        : [];
    }),
    why: fields.why,
  };
}

/** The outlines that an offcut can take: the pieces on the photo, what the drawing left, and the selection. */
export function offeredShapes(
  photo: readonly Shaped[],
  rests: readonly Rest[],
  selection: Shaped | null,
): OfferedShape[] {
  const plain = ({ width, height, outline }: Shaped) => ({
    width,
    height,
    ...(outline ? { outline } : {}),
  });
  return [
    ...rests.map((rest) => ({ from: "rest" as const, ...plain(rest) })),
    ...photo.map((piece) => ({ from: "photo" as const, ...plain(piece) })),
    ...(selection ? [{ from: "selection" as const, ...plain(selection) }] : []),
  ].filter((shape) => recordArea(shape) > 0);
}
