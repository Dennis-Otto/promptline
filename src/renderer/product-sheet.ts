/**
 * The sheet of the product picture and that of the page to approve: what their fields
 * offer, which of them count for what a design is made into, and what they ask the main
 * process for, as the tools of the chat take it. An empty field leaves the choice to
 * the drawing. Plain functions, so that the tests run them without a page.
 */
import { COLOUR_WORDS } from "../shared/document/own-look.ts";
import type { MessageKey, Text } from "../shared/i18n.ts";
import { typedPrice } from "../shared/orders/change.ts";
import { GOODS, type GoodsKind } from "../shared/product/goods.ts";
import { BODIES, VESSELS } from "../shared/product/vessel.ts";
import {
  PRODUCT_BACKGROUNDS,
  type ProductBackground,
} from "../shared/solid/product.ts";
import { escapeHtml } from "./html.ts";

/** The fields of the sheet as they stand, each "" where the drawing decides. */
export interface ProductFields {
  readonly kind: string;
  readonly piece: string;
  readonly body: string;
  readonly colour: string;
  readonly stand: string;
  readonly light: string;
  /** Whether a flat sheet is engraved from behind, behind or front. */
  readonly side: string;
  readonly background: string;
  readonly shape: string;
  readonly motion: string;
  readonly turn: string;
}

/** The names of the fields that show only for some of what a design is made into. */
export const SOME_FIELDS = [
  "piece",
  "body",
  "colour",
  "stand",
  "light",
  "side",
] as const;
export type SomeField = (typeof SOME_FIELDS)[number];

const isVessel = (kind: GoodsKind) =>
  (VESSELS as readonly string[]).includes(kind);

/**
 * Which fields count for what a design is made into, of which the drawing gives so many;
 * `lying` where it is plates that nothing puts together, each as flat as one alone.
 */
export function fieldsFor(
  kind: GoodsKind,
  count: number,
  { body, stand }: Pick<ProductFields, "body" | "stand">,
  lying = false,
): ReadonlySet<SomeField> {
  const glass =
    body === "glass" ||
    (body === "" && (kind === "glass" || kind === "wine-glass"));
  return new Set<SomeField>([
    ...(count > 1 ? (["piece"] as const) : []),
    ...(isVessel(kind) ? (["body"] as const) : []),
    ...((isVessel(kind) && !glass) || kind === "flat"
      ? (["colour"] as const)
      : []),
    ...(kind === "crystal" || kind === "night-light"
      ? (["stand"] as const)
      : []),
    ...(kind === "night-light" ||
    (kind === "crystal" && stand !== "" && stand !== "none")
      ? (["light"] as const)
      : []),
    ...(kind === "night-light" || kind === "flat" || lying
      ? (["side"] as const)
      : []),
  ]);
}

/** An option of a select: its value and its words. */
type Option = readonly [value: string, words: string];

const optionsHtml = (options: readonly Option[], chosen: string) =>
  options
    .map(
      ([value, words]) =>
        `<option value="${value}"${value === chosen ? " selected" : ""}>${escapeHtml(words)}</option>`,
    )
    .join("");

/** The colours of a light that the sheet offers. */
const LIGHTS = ["blue", "green", "red", "pink", "orange"] as const;

const BACKGROUND_WORDS: Readonly<Record<ProductBackground, MessageKey>> = {
  white: "model3d.productWhite",
  grey: "model3d.productGrey",
  transparent: "model3d.productClear",
  dark: "product.dark",
  wall: "product.wall",
};

/** What the preview says of the design, for the options of the sheet; null before it came. */
export interface Shown {
  readonly kind: GoodsKind;
  readonly count: number;
  /** Whether it is plates that lie there, as nothing puts them together. */
  readonly lying?: boolean;
  readonly backgrounds: readonly ProductBackground[];
}

/** The options of each select of the sheet as HTML, for what the design is made into. */
export function productOptions(
  fields: ProductFields,
  shown: Shown | null,
  text: Text,
): Readonly<Record<Exclude<keyof ProductFields, "turn" | "shape">, string>> {
  const auto: Option = ["", text("product.auto")];
  // What the drawing says by itself shows only while nothing else is chosen.
  const kinds: Option =
    shown && fields.kind === ""
      ? [
          "",
          text("product.autoIs", {
            kind: text(`product.kind.${shown.kind}`),
          }),
        ]
      : auto;
  const backgrounds = shown?.backgrounds ?? PRODUCT_BACKGROUNDS;
  return {
    kind: optionsHtml(
      [
        kinds,
        ...GOODS.map((kind): Option => [kind, text(`product.kind.${kind}`)]),
      ],
      fields.kind,
    ),
    piece: optionsHtml(
      [
        // One that isn't chosen is all of them on the page to approve.
        ["", text("product.whichAll")],
        ...Array.from(
          { length: shown?.count ?? 1 },
          (_, at): Option => [String(at + 1), String(at + 1)],
        ),
      ],
      fields.piece,
    ),
    body: optionsHtml(
      [
        auto,
        ...BODIES.map((body): Option => [body, text(`product.body.${body}`)]),
      ],
      fields.body,
    ),
    colour: optionsHtml(
      [
        auto,
        ...COLOUR_WORDS.map((word): Option => [word, text(`colour.${word}`)]),
      ],
      fields.colour,
    ),
    stand: optionsHtml(
      [
        // A night light stands in a base always; a crystal in none by itself.
        ...(shown?.kind === "night-light"
          ? []
          : [["none", text("product.stand.none")] as const]),
        ["wood", text("product.stand.wood")],
        ["black", text("product.stand.black")],
      ],
      fields.stand,
    ),
    light: optionsHtml(
      [
        auto,
        ["warm", text("product.light.warm")],
        ["white", text("product.light.white")],
        ...LIGHTS.map((word): Option => [word, text(`colour.${word}`)]),
        ["off", text("product.light.off")],
      ],
      fields.light,
    ),
    side: optionsHtml(
      [
        auto,
        ["front", text("product.side.front")],
        ["behind", text("product.side.behind")],
      ],
      fields.side,
    ),
    background: optionsHtml(
      [
        auto,
        ...PRODUCT_BACKGROUNDS.filter((each) => backgrounds.includes(each)).map(
          (each): Option => [each, text(BACKGROUND_WORDS[each])],
        ),
      ],
      fields.background,
    ),
    motion: optionsHtml(
      [
        ["still", text("model3d.productStill")],
        ["turntable:gif", text("model3d.productTurntable")],
        ["turntable:video", text("model3d.productTurntableVideo")],
        ...(shown?.kind === "piece"
          ? ([
              ["assembly:gif", text("model3d.productAssembly")],
              ["assembly:video", text("model3d.productAssemblyVideo")],
            ] as const)
          : []),
      ],
      fields.motion,
    ),
  };
}

/** What the design is made into, as the fields say, for render_product and make_approval_sheet. */
export function goodsAsked(
  fields: ProductFields,
  shown: Pick<Shown, "kind" | "count" | "lying"> | null,
): Readonly<Record<string, unknown>> {
  const { kind, piece, body, colour, stand, light, side, background, turn } =
    fields;
  const counts = shown
    ? fieldsFor(shown.kind, shown.count, fields, shown.lying)
    : new Set<SomeField>();
  const said = (name: SomeField, value: string) =>
    counts.has(name) && value !== "";
  return {
    ...(kind === "" ? {} : { made_into: kind }),
    ...(said("piece", piece) ? { piece: Number(piece) } : {}),
    ...(said("body", body) ? { body } : {}),
    ...(said("colour", colour) ? { color: colour } : {}),
    ...(said("stand", stand) ? { stand } : {}),
    ...(said("light", light)
      ? light === "off"
        ? { lit: false }
        : { light }
      : {}),
    ...(said("side", side) ? { from_behind: side === "behind" } : {}),
    ...(background === "" ? {} : { background }),
    ...(turn === "" ? {} : { turn: Number(turn) }),
  };
}

/** The picture or the animation that the sheet makes: `mp4` where the window records one. */
export function productAsked(
  fields: ProductFields,
  shown: Shown | null,
  title: string,
  mp4: boolean,
): Readonly<Record<string, unknown>> {
  const [motion, kind] = fields.motion.split(":");
  return {
    title,
    motion,
    // A picture takes the format that fits its background by itself.
    ...(kind === "video"
      ? { format: mp4 ? "mp4" : "webm" }
      : kind === "gif"
        ? { format: "gif" }
        : {}),
    shape: fields.shape,
    ...goodsAsked(fields, shown),
  };
}

/** What the preview of the sheet asks for: the picture of a still, seen as the animation begins. */
export function previewAsked(
  fields: ProductFields,
  shown: Shown | null,
): Readonly<Record<string, unknown>> {
  return productAsked({ ...fields, motion: "still" }, shown, "Preview", false);
}

/** The fields of the page to approve as the user typed them. */
export interface ApprovalFields {
  readonly title: string;
  readonly language: string;
  readonly customer: string;
  readonly quantity: string;
  readonly texts: string;
  readonly price: string;
  /** The user's own price, where the page shows it. */
  readonly own: string;
  readonly due: string;
  readonly note: string;
}

/** A number as the user types it, with a point or a comma; null for none. */
function typed(value: string): number | null {
  const number = Number(value.trim().replace(",", "."));
  return value.trim() === "" || !Number.isFinite(number) || number < 0
    ? null
    : number;
}

/**
 * Whether the page is to show a price of the user's own that can't be read as one: a
 * page without the price that the user typed would go to the customer unnoticed.
 */
export function isPriceWrong({
  price,
  own,
}: Pick<ApprovalFields, "price" | "own">): boolean {
  const cents = typedPrice(own);
  return (
    price === "own" &&
    (cents === undefined || (cents === null && own.trim() !== ""))
  );
}

/**
 * The drawing that the fields of a sheet were filled in for, told apart from another by
 * its tab: two tabs can have the same name, and the customer of one is none of the other.
 * A tab as it began takes the drawing of a file that is opened there, so what was typed
 * before anything was drawn in it counts no more.
 */
export class ChosenDrawing {
  #tab: number | undefined;
  #blank = true;
  #number = 0;

  /** The number of the drawing of a tab: the same until the sheet opens for another. */
  of(
    tab: number | undefined,
    document: { readonly objects: object } | undefined,
  ): number {
    if (this.#blank || tab !== this.#tab) {
      this.#number += 1;
    }
    this.#tab = tab;
    this.#blank = Object.keys(document?.objects ?? {}).length === 0;
    return this.#number;
  }
}

/** What the page to approve asks for, with the product as its own sheet shows it. */
export function approvalAsked(
  fields: ApprovalFields,
  product: Readonly<Record<string, unknown>>,
): Readonly<Record<string, unknown>> {
  const { title, language, customer, quantity, texts, price, own, due, note } =
    fields;
  const cents = typedPrice(own) ?? null;
  const words = texts
    .split(/\r?\n/)
    .map((line) => line.trim().slice(0, 500))
    .filter((line) => line !== "")
    .slice(0, 300);
  return {
    ...product,
    language,
    ...(title.trim() ? { title: title.trim().slice(0, 80) } : {}),
    quantity: Math.max(1, Math.round(typed(quantity) ?? 1)),
    ...(customer.trim() ? { customer: customer.trim().slice(0, 100) } : {}),
    ...(words.length > 0 ? { texts: words } : {}),
    ...(price === "quote"
      ? { price: "quote" }
      : price === "own" && cents !== null
        ? { price: cents / 100 }
        : {}),
    ...(due ? { due } : {}),
    ...(note.trim() ? { note: note.trim().slice(0, 600) } : {}),
  };
}
