/**
 * A small drawing of a record of the stock: a sheet as its rectangle, an offcut by its real
 * outline with the holes that jobs cut into it, also with the parts of a drawing as a nesting
 * lays them onto it, and a blank as its shelf draws it. As a plain function that gives SVG in
 * the colours of the window, so that the tests run it.
 */
import type { BlankRecord } from "../shared/blanks/blank-record.ts";
import type { BlankShape } from "../shared/document/document-blank.ts";
import { outlineOf, type Shaped } from "../shared/stock/rest.ts";
import { blankOf, type StockRecord } from "../shared/stock/stock-record.ts";
import { blankPicture } from "./blank-picture.ts";

const tidy = (value: number) => Math.round(value * 10) / 10;

const pathOf = (shape: BlankShape): string =>
  shape
    .map(
      (loop) => `M${loop.map(([x, y]) => `${tidy(x)} ${tidy(y)}`).join("L")}Z`,
    )
    .join("");

/** A sheet or an offcut by its outline, and the parts that lie on it. */
export function shapePicture(shaped: Shaped, parts: BlankShape = []): string {
  const { width, height } = shaped;
  const air = 0.04 * Math.max(width, height);
  return (
    `<svg class="blank-picture" viewBox="${[-air, -air, width + 2 * air, height + 2 * air].map(tidy).join(" ")}" aria-hidden="true">` +
    `<path class="blank-body stock-body" d="${pathOf(outlineOf(shaped))}"/>` +
    (parts.length > 0
      ? `<path class="stock-parts" d="${pathOf(parts)}"/>`
      : "") +
    "</svg>"
  );
}

/** The drawing of a record; a plain box for a blank that its shelf has no more. */
export function stockPicture(
  record: StockRecord,
  blanks: readonly BlankRecord[],
): string {
  if (record.kind !== "blank") {
    return shapePicture(record);
  }
  const blank = blankOf(record, blanks);
  return blank
    ? blankPicture(blank)
    : shapePicture({ width: 100, height: 100 });
}
