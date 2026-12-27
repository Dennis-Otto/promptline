/**
 * The sheet of the user's blanks: the blanks as tiles with their pictures, which a click
 * takes for this drawing or for a new one, each to edit, duplicate or delete; and the form
 * of one, whose few fields go by its kind, with where to buy it folded away. As plain
 * functions, so that the tests run them without a page.
 */
import { Copy, Pencil, Trash2 } from "lucide";
import {
  BLANK_MACHINES,
  type BlankRecord,
  blankFrom,
  blankSize,
  blanksFound,
  byName,
  liesFlat,
  MAX_BLANK_NOTE,
  MAX_BLANK_WORDS,
} from "../shared/blanks/blank-record.ts";
import {
  CRYSTAL_BLOCKS,
  CRYSTAL_RANGES,
  CRYSTAL_SHAPES,
} from "../shared/document/crystal.ts";
import { CUP_RANGES } from "../shared/document/cup.ts";
import {
  BLANK_KINDS,
  type BlankKind,
  MAX_BLANK_NAME,
  MAX_BLANK_SIDE,
} from "../shared/document/document-blank.ts";
import { allMachines, type Machine } from "../shared/document/machines.ts";
import type { Material } from "../shared/document/materials.ts";
import { type Locale, type MessageKey, textOf } from "../shared/i18n.ts";
import { webLink } from "../shared/web-address.ts";
import { blankPicture } from "./blank-picture.ts";
import { escapeHtml } from "./html.ts";
import { formatMm, machineLabel, parseMm } from "./inspector.ts";
import { iconSvg } from "./layers.ts";
import { materialPickerHtml } from "./material-picker.ts";

/** Whether a click on a blank lays this drawing onto it, or a new one. */
export type BlankInto = "this" | "new";

/** From how many blanks on the sheet offers its search. */
export const SEARCH_FROM = 7;

/** The parts of the list that stay: its buttons, the search, the tiles, and what a click takes a blank for. */
export function blankListHtml(count: number, locale: Locale): string {
  const say = (key: MessageKey) => escapeHtml(textOf(locale)(key));
  return (
    `<div class="blank-top"><input type="search" class="blank-find" name="blank-find" autocomplete="off" spellcheck="false" placeholder="${say("blanks.find")}" aria-label="${say("blanks.find")}"${count < SEARCH_FROM ? " hidden" : ""}>` +
    `<button type="button" class="blank-button" data-blank-act="save-current" title="${say("blanks.saveCurrentHint")}">${say("blanks.saveCurrent")}</button>` +
    `<button type="button" class="blank-button" data-blank-act="new">${say("blanks.new")}</button></div>` +
    `<div class="blank-grid" role="group" aria-label="${say("blanks.title")}"></div>` +
    '<p class="refusal" role="alert" hidden></p>' +
    `<div class="alert-buttons"><fieldset class="blank-into"><legend>${say("blanks.into")}</legend>` +
    `<label class="blank-check"><input type="radio" name="blank-into" value="this" checked> ${say("blanks.intoThis")}</label>` +
    `<label class="blank-check"><input type="radio" name="blank-into" value="new"> ${say("blanks.intoNew")}</label></fieldset>` +
    `<button type="button" data-blank-act="close">${say("blanks.close")}</button></div>`
  );
}

/**
 * The blanks that have the words typed as tiles, by their names, that of the drawing marked;
 * a line where there are none.
 */
export function blankTilesHtml(
  blanks: readonly BlankRecord[],
  typed: string,
  locale: Locale,
  on: string | null,
): string {
  const text = textOf(locale);
  const found = byName(blanksFound(blanks, typed, locale));
  if (found.length === 0) {
    return `<p class="blank-note">${escapeHtml(text(blanks.length === 0 ? "blanks.empty" : "blanks.none"))}</p>`;
  }
  return found
    .map((blank) => {
      const id = escapeHtml(blank.id);
      const size = blankSize(blank, locale);
      const button = (act: string, key: MessageKey, icon: typeof Copy) => {
        const label = escapeHtml(text(key, { name: blank.name }));
        return `<button type="button" class="icon-button blank-icon" data-blank-${act}="${id}" title="${label}" aria-label="${label}">${iconSvg(icon)}</button>`;
      };
      const take = escapeHtml(text("blanks.take", { name: blank.name, size }));
      return (
        `<div class="blank-tile${blank.id === on ? " chosen" : ""}">` +
        `<button type="button" class="blank-take" data-blank="${id}" title="${take}" aria-label="${take}"${blank.id === on ? ' aria-current="true"' : ""}>${blankPicture(blank)}</button>` +
        `<span class="blank-name" title="${escapeHtml(blank.name)}">${escapeHtml(blank.name)}</span>` +
        `<span class="blank-size">${escapeHtml(size)}</span>` +
        `<span class="blank-actions">${button("edit", "blanks.edit", Pencil)}${button("copy", "blanks.duplicate", Copy)}${button("delete", "blanks.delete", Trash2)}</span></div>`
      );
    })
    .join("");
}

/** A blank as its form begins and goes on: what is known of it yet, without an id while it is new. */
export type BlankDraft = Partial<BlankRecord> & { readonly kind: BlankKind };

/** What the form of a blank offers. */
export interface BlankFormOffer {
  readonly library: readonly Material[];
  /** The user's own machines, which take what lies flat. */
  readonly machines: readonly Machine[];
  readonly currency: string;
  /** Whether something is selected on the canvas, whose outline a blank can take. */
  readonly selected: boolean;
}

/** The form of a blank with what is known of it. */
export function blankFormHtml(
  draft: BlankDraft,
  locale: Locale,
  offer: BlankFormOffer,
): string {
  const text = textOf(locale);
  const say = (key: MessageKey) => escapeHtml(text(key));
  const { library, currency } = offer;
  const words = (
    name: "supplier" | "article" | "link",
    most = MAX_BLANK_WORDS,
  ) =>
    `<label class="blank-field"><span class="blank-label">${say(`blanks.${name}`)}</span><input name="${name}" value="${escapeHtml(draft[name] ?? "")}" maxlength="${most}" autocomplete="off" spellcheck="false">${name === "link" ? `<button type="button" class="blank-button" data-blank-act="open-link">${say("blanks.openLink")}</button>` : ""}</label>`;
  const bought =
    draft.supplier || draft.article || draft.link || draft.note || draft.photo;
  return (
    `<div class="blank-fields"><div class="blank-head"><div class="blank-shown" aria-hidden="true"></div><div class="blank-heading">` +
    `<label class="blank-field"><span class="blank-label">${say("blanks.name")}</span><input name="name" value="${escapeHtml(draft.name ?? "")}" maxlength="${MAX_BLANK_NAME}" autocomplete="off" spellcheck="false" placeholder="${say("blanks.namePlaceholder")}"></label>` +
    `<label class="blank-field"><span class="blank-label">${say("blanks.kind")}</span><select name="kind">${BLANK_KINDS.map(
      (kind) =>
        `<option value="${kind}"${kind === draft.kind ? " selected" : ""}>${say(`blanks.kind.${kind}`)}</option>`,
    ).join("")}</select></label>` +
    `<label class="blank-field"><span class="blank-label">${say("blanks.material")}</span>${materialPickerHtml(
      "material",
      library,
      locale,
      {
        chosen: draft.material?.id ?? null,
        ...(draft.material ? { missing: draft.material.name } : {}),
        none: text("blanks.materialNone"),
        noneAlways: true,
      },
    )}</label>` +
    `<label class="blank-field" title="${say("blanks.priceHint")}"><span class="blank-label">${say("blanks.price")}</span><span class="blank-number"><input class="blank-figure" name="price" value="${number(draft.price, locale)}" inputmode="decimal" autocomplete="off"> <span class="blank-unit">${escapeHtml(currency)}</span></span></label>` +
    `</div></div>` +
    `<div class="blank-by-kind">${blankKindHtml(draft, locale, offer)}</div>` +
    `<details class="blank-more"${bought ? " open" : ""}><summary class="blank-buying">${say("blanks.buying")}</summary>` +
    words("supplier") +
    words("article") +
    words("link", 500) +
    `<label class="blank-field"><span class="blank-label">${say("blanks.note")}</span><textarea name="note" rows="2" maxlength="${MAX_BLANK_NOTE}">${escapeHtml(draft.note ?? "")}</textarea></label>` +
    `<div class="blank-field"><span class="blank-label">${say("blanks.photo")}</span><span class="blank-row"><button type="button" class="blank-button" data-blank-act="photo">${say("blanks.photoChoose")}</button><button type="button" class="blank-button" data-blank-act="photo-away"${draft.photo ? "" : " hidden"}>${say("blanks.reset")}</button></span></div>` +
    "</details></div>" +
    '<p class="refusal" role="alert" hidden></p>' +
    `<div class="alert-buttons"><button type="button" data-blank-act="back">${say("file.cancel")}</button>` +
    `<button type="submit" class="default" data-blank-act="save">${say("blanks.save")}</button></div>`
  );
}

/** A number in a field as the language writes it; nothing for none. */
const number = (value: number | undefined, locale: Locale): string =>
  value === undefined
    ? ""
    : escapeHtml(
        locale === "de" ? formatMm(value).replace(".", ",") : formatMm(value),
      );

/** The fields that go by the kind of a blank: its measures, where it takes print, and its machines. */
export function blankKindHtml(
  draft: BlankDraft,
  locale: Locale,
  { machines, selected }: Pick<BlankFormOffer, "machines" | "selected">,
): string {
  const text = textOf(locale);
  const say = (key: MessageKey) => escapeHtml(text(key));
  const field = (
    name: string,
    label: MessageKey,
    value: number | undefined,
    unit = "mm",
    hint?: MessageKey,
  ) =>
    `<label class="blank-measure"${hint ? ` title="${say(hint)}"` : ""}><span class="blank-label">${say(label)}</span><span class="blank-number"><input class="blank-figure" name="${name}" value="${number(value, locale)}" inputmode="decimal" autocomplete="off"> <span class="blank-unit">${unit}</span></span></label>`;
  const { kind, cup, crystal, margins } = draft;
  const flat = liesFlat(kind);
  const measures =
    kind === "cup"
      ? field("cup-top", "blanks.top", cup?.top) +
        field("cup-bottom", "blanks.bottom", cup?.bottom) +
        field("height", "blanks.wall", draft.height) +
        field(
          "cup-handle",
          "blanks.handle",
          cup?.handle ?? 0,
          "°",
          "blanks.handleHint",
        )
      : field("width", "blanks.width", draft.width) +
        field("height", "blanks.height", draft.height) +
        (kind === "crystal"
          ? field("depth", "blanks.depth", crystal?.depth) +
            `<label class="blank-measure"><span class="blank-label">${say("blanks.shape")}</span><select name="crystal-shape">${CRYSTAL_SHAPES.map(
              (shape) =>
                `<option value="${shape}"${shape === (crystal?.shape ?? "block") ? " selected" : ""}>${say(`inspector.crystalShape.${shape}`)}</option>`,
            ).join("")}</select></label>`
          : field("thickness", "blanks.thickness", draft.thickness) +
            (draft.outline
              ? ""
              : field(
                  "corner",
                  "blanks.corner",
                  draft.corner,
                  "mm",
                  "blanks.cornerHint",
                )));
  // The usual blocks of K9, whose sizes a click fills in.
  const usual =
    kind === "crystal"
      ? `<div class="blank-usual" role="group" aria-label="${say("blanks.usual")}">${Object.entries(
          CRYSTAL_BLOCKS,
        )
          .map(
            ([name, [width, height, depth, shape]]) =>
              `<button type="button" class="blank-button" data-blank-usual="${name}">${width} × ${height} × ${depth}${shape === "heart" ? ` · ${say("inspector.crystalShape.heart")}` : ""}</button>`,
          )
          .join("")}</div>`
      : "";
  // An outline of its own, or of where it takes print, from what is selected.
  const own = (part: "outline" | "area", label: string) =>
    `<div class="blank-own"><span class="blank-label">${label}</span><button type="button" class="blank-button" data-blank-act="take-${part}" title="${say("blanks.outlineHint")}"${selected ? "" : " disabled"}>${say("blanks.fromSelection")}</button>` +
    (draft[part]
      ? `<button type="button" class="blank-button" data-blank-act="drop-${part}">${say("blanks.reset")}</button>`
      : "") +
    "</div>";
  const area = draft.area
    ? own("area", say("blanks.areaOwn"))
    : `<div class="blank-measures">${(
        ["top", "right", "bottom", "left"] as const
      )
        .filter((side) => kind !== "cup" || side === "top" || side === "bottom")
        .map((side) =>
          field(
            `margin-${side}`,
            `blanks.margin${side[0]?.toUpperCase()}${side.slice(1)}` as MessageKey,
            margins?.[side] ?? 0,
          ),
        )
        .join("")}</div>${own("area", "")}`;
  const offered = allMachines(machines).filter(
    ({ id }) =>
      BLANK_MACHINES[kind].includes(id) || (flat && id.startsWith("own-")),
  );
  const taken = draft.machines ?? BLANK_MACHINES[kind];
  return (
    `<fieldset><legend>${say("blanks.measures")}</legend><div class="blank-measures">${measures}</div>${usual}` +
    (flat
      ? own(
          "outline",
          `${say("blanks.outline")}: ${say(draft.outline ? "blanks.outlineOwn" : "blanks.outlineNone")}`,
        )
      : "") +
    `</fieldset>` +
    // The laser stays clear of every face of a crystal by the margin of its block.
    (kind === "crystal"
      ? ""
      : `<fieldset title="${say("blanks.areaHint")}"><legend>${say("blanks.area")}</legend>${area}</fieldset>`) +
    (offered.length > 1
      ? `<fieldset class="blank-machines"><legend>${say("blanks.machines")}</legend>${offered
          .map(
            (machine) =>
              `<label class="blank-check blank-machine"><input type="checkbox" name="machine" value="${escapeHtml(machine.id)}"${taken.includes(machine.id) ? " checked" : ""}> ${escapeHtml(machineLabel(machine, text))}</label>`,
          )
          .join("")}</fieldset>`
      : "")
  );
}

/** What the form of a blank holds: its texts by the names of its fields, and the machines that are ticked. */
export interface BlankFields {
  readonly values: Readonly<Record<string, string>>;
  readonly machines: readonly string[];
}

/** The fields of a form of a blank from its pairs. */
export function blankFields(
  pairs: Iterable<[string, FormDataEntryValue]>,
): BlankFields {
  const values: Record<string, string> = {};
  const machines: string[] = [];
  for (const [name, value] of pairs) {
    if (name === "machine") {
      machines.push(String(value));
    } else {
      values[name] = String(value).trim();
    }
  }
  return { values, machines };
}

/**
 * The blank as its form says it so far, with a number that is wrong or missing left out:
 * what a change of its kind and its small drawing go by.
 */
export function blankDraftOf(
  { values, machines }: BlankFields,
  before: BlankDraft,
): BlankDraft {
  const kind = values.kind as BlankKind;
  const mm = (name: string) => parseMm(values[name] ?? "") ?? undefined;
  const say = (name: string) => values[name] || undefined;
  const { id, outline, area, photo, crystal } = before;
  const same = kind === before.kind;
  const flat = liesFlat(kind);
  const [top, bottom] = [mm("cup-top"), mm("cup-bottom")];
  const depth = mm("depth");
  const draft: Record<keyof BlankRecord, unknown> = {
    id,
    name: values.name ?? "",
    kind,
    width: mm("width"),
    height: mm("height"),
    thickness: flat ? mm("thickness") : undefined,
    corner: flat ? mm("corner") : undefined,
    outline: flat ? outline : undefined,
    cup:
      kind === "cup" && (top || bottom)
        ? {
            ...before.cup,
            top: top ?? bottom,
            bottom: bottom ?? top,
            handle: mm("cup-handle") ?? 0,
          }
        : undefined,
    crystal:
      kind === "crystal" && depth
        ? { ...crystal, shape: say("crystal-shape"), depth }
        : undefined,
    margins: {
      top: mm("margin-top") ?? 0,
      right: mm("margin-right") ?? 0,
      bottom: mm("margin-bottom") ?? 0,
      left: mm("margin-left") ?? 0,
    },
    // Where one of another kind takes print says nothing of this one.
    area: same || (flat && liesFlat(before.kind)) ? area : undefined,
    // Those of the kind before are none of this one's, and a crystal has one that its form
    // doesn't ask for; the usual one stays the first.
    machines:
      same && BLANK_MACHINES[kind].length > 1
        ? [
            ...(before.machines ?? []).filter((each) =>
              machines.includes(each),
            ),
            ...machines.filter((each) => !before.machines?.includes(each)),
          ]
        : undefined,
    material: say("material")
      ? values.material === before.material?.id
        ? before.material
        : { id: values.material, name: values.material }
      : undefined,
    price: mm("price"),
    supplier: say("supplier"),
    article: say("article"),
    link: say("link"),
    note: say("note"),
    photo,
  };
  return Object.fromEntries(
    Object.entries(draft).filter(([, value]) => value !== undefined),
  ) as unknown as BlankDraft;
}

/**
 * The blank of a form, to keep, or why not in the words of the window: a missing name or
 * measure, a name that another blank has, margins that leave nothing, no machine, or a
 * price or an address that is none. The names of its material come from the library.
 */
export function readBlankForm(
  fields: BlankFields,
  before: BlankDraft,
  others: readonly BlankRecord[],
  library: readonly Material[],
  locale: Locale,
): BlankRecord | string {
  const text = textOf(locale);
  const { values } = fields;
  const draft = blankDraftOf(fields, before);
  const { kind, name = "" } = draft;
  if (!name) {
    return text("blanks.refused.name");
  }
  const taken = others.find(
    (each) =>
      each.id !== before.id && each.name.toLowerCase() === name.toLowerCase(),
  );
  if (taken) {
    return text("blanks.refused.taken", { name: taken.name });
  }
  const material = library.find((each) => each.id === draft.material?.id);
  // An id only so that it is checked whole: the main process gives a new one its own.
  const blank = blankFrom({
    ...draft,
    id: before.id ?? "new",
    ...(material
      ? { material: { id: material.id, name: material.name[locale] } }
      : {}),
  });
  if (!blank) {
    const [low, high] =
      kind === "cup" ? CUP_RANGES.diameter : CRYSTAL_RANGES.side;
    return kind === "cup"
      ? text("blanks.refused.cup", { low, high, most: CUP_RANGES.handle[1] })
      : kind === "crystal"
        ? text("blanks.refused.crystal", { low, high })
        : text("blanks.refused.size", { most: MAX_BLANK_SIDE });
  }
  const margins = Object.values({ ...draft.margins });
  if (!blank.area && !blank.margins && margins.some((side) => side > 0)) {
    return text("blanks.refused.margins");
  }
  if (draft.machines?.length === 0) {
    return text("blanks.refused.machine");
  }
  if (values.price && !blank.price) {
    return text("blanks.refused.price");
  }
  return values.link && !webLink(values.link)
    ? text("blanks.refused.link")
    : blank;
}

/** The blank of a form as its small drawing takes it, once its measures are known; null before. */
export function blankPreview(draft: BlankDraft): BlankRecord | null {
  return blankFrom({ ...draft, id: "shown", name: draft.name || "-" });
}
