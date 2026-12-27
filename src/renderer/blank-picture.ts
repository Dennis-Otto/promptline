/**
 * A small drawing of a blank for its tile, by its measures: a cup from the side with its
 * handle, a block of crystal with its depth, and what lies flat by its outline, each with
 * where it takes print as a dashed line; or the photo that the user gave it. As a plain
 * function that gives SVG in the colours of the window, so that the tests run it.
 */
import {
  type BlankRecord,
  blankArea,
  blankOutline,
  roundedShape,
} from "../shared/blanks/blank-record.ts";
import type { BlankShape } from "../shared/document/document-blank.ts";
import type { Crystal, Cup } from "../shared/document/model.ts";
import { escapeHtml } from "./html.ts";

const tidy = (value: number) => Math.round(value * 100) / 100;

/** The path data of closed outlines. */
const pathOf = (shape: BlankShape): string =>
  shape
    .map(
      (loop) => `M${loop.map(([x, y]) => `${tidy(x)} ${tidy(y)}`).join("L")}Z`,
    )
    .join("");

const line = (kind: string, d: string) => `<path class="${kind}" d="${d}"/>`;

/** A drawing of a size in mm with some air round it. */
function drawing(
  [x, y, width, height]: readonly [number, number, number, number],
  inside: string,
): string {
  const air = 0.06 * Math.max(width, height);
  return `<svg class="blank-picture" viewBox="${[x - air, y - air, width + 2 * air, height + 2 * air].map(tidy).join(" ")}" aria-hidden="true">${inside}</svg>`;
}

/** A cup from the side, as wide at its ends as it is, its handle beside it, and between which heights it takes print. */
function cupPicture(blank: BlankRecord, cup: Cup): string {
  const { height, margins } = blank;
  const wide = Math.max(cup.top, cup.bottom);
  // The edge of the wall at a height, from the middle.
  const half = (y: number) =>
    (cup.top + ((cup.bottom - cup.top) * y) / height) / 2;
  const band = (from: number, to: number) =>
    `M${[
      [-half(from), from],
      [half(from), from],
      [half(to), to],
      [-half(to), to],
    ]
      .map(([x, y]) => `${tidy(x as number)} ${tidy(y as number)}`)
      .join("L")}Z`;
  const reach = cup.handle > 0 ? 0.3 * wide : 0;
  const handle = reach
    ? line(
        "blank-edge",
        `M${tidy(half(0.2 * height))} ${tidy(0.2 * height)}h${tidy(0.5 * reach)}q${tidy(0.5 * reach)} 0 ${tidy(0.5 * reach)} ${tidy(0.3 * height)}t${tidy(-0.5 * reach)} ${tidy(0.3 * height)}H${tidy(half(0.8 * height))}`,
      )
    : "";
  return drawing(
    [-wide / 2, 0, wide + reach, height],
    handle +
      line("blank-body", band(0, height)) +
      (margins
        ? line("blank-area", band(margins.top, height - margins.bottom))
        : ""),
  );
}

/** A heart of a width and a height, from its left top corner. */
const heart = (width: number, height: number) => {
  const at = (x: number, y: number) => `${tidy(x * width)} ${tidy(y * height)}`;
  return `M${at(0.5, 1)}C${at(0.2, 0.75)} ${at(0, 0.55)} ${at(0, 0.3)}C${at(0, 0.1)} ${at(0.14, 0)} ${at(0.27, 0)}C${at(0.38, 0)} ${at(0.46, 0.07)} ${at(0.5, 0.17)}C${at(0.54, 0.07)} ${at(0.62, 0)} ${at(0.73, 0)}C${at(0.86, 0)} ${at(1, 0.1)} ${at(1, 0.3)}C${at(1, 0.55)} ${at(0.8, 0.75)} ${at(0.5, 1)}Z`;
};

/** A block of crystal seen from its front and a little from above, as deep as it is. */
function crystalPicture(blank: BlankRecord, crystal: Crystal): string {
  const { width, height } = blank;
  if (crystal.shape === "heart") {
    return drawing(
      [0, 0, width, height],
      line("blank-body", heart(width, height)),
    );
  }
  const back = tidy(0.35 * crystal.depth);
  return drawing(
    [0, -back, width + back, height + back],
    line("blank-body", `M0 0H${width}V${height}H0Z`) +
      line(
        "blank-edge",
        `M0 0L${back} ${-back}H${tidy(width + back)}V${tidy(height - back)}L${width} ${height}M${width} 0L${tidy(width + back)} ${-back}`,
      ),
  );
}

/** What of a blank shows on its tile: its photo, or a drawing of it. */
export function blankPicture(blank: BlankRecord): string {
  const { width, height, cup, crystal, kind, photo } = blank;
  if (photo) {
    return `<img class="blank-picture" src="${escapeHtml(photo)}" alt="">`;
  }
  if (cup) {
    return cupPicture(blank, cup);
  }
  if (crystal) {
    return crystalPicture(blank, crystal);
  }
  const area = blankArea(blank);
  const body =
    line(
      "blank-body",
      pathOf(blankOutline(blank) ?? roundedShape(0, 0, width, height, 0)),
    ) + (area ? line("blank-area", pathOf(area)) : "");
  // An acrylic light stands in its base.
  const base = kind === "light" ? tidy(0.12 * height) : 0;
  return drawing(
    [0, 0, width, height + base],
    body +
      (base
        ? line(
            "blank-base",
            `M${tidy(0.12 * width)} ${height}H${tidy(0.88 * width)}V${tidy(height + base)}H${tidy(0.12 * width)}Z`,
          )
        : ""),
  );
}
