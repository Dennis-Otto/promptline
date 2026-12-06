/**
 * The buttons that keep a variant of a design, one above the place of each beside the
 * artboard: a click keeps that one and removes the others. As plain functions, so
 * that the tests run them without a page.
 */
import type { Document } from "../shared/document/model.ts";
import { type VariantName, variantShift } from "../shared/document/variants.ts";
import { type Locale, textOf } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";

/** A button for each variant, in their order. */
export function variantPicksHtml(
  names: readonly VariantName[],
  locale: Locale,
): string {
  const text = textOf(locale);
  return names
    .map(
      (name) =>
        `<button type="button" class="variant-pick" data-variant="${name}" title="${escapeHtml(text("variants.hint"))}">${escapeHtml(text("variants.take", { name }))}</button>`,
    )
    .join("");
}

/** Where the button of a variant stands, in mm: above the middle of its place. */
export function variantPickAt(
  document: Document,
  name: VariantName,
): [number, number] {
  return [variantShift(document, name) + document.artboard.width / 2, 0];
}
