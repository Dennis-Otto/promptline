/**
 * A layered picture (Schichtbild): a picture made into sheets of plywood to cut and
 * stack, the lowest a full plate, each higher one cutting away more of what is dark, so
 * that the dark parts of the picture lie deep and the light ones stand high. Each sheet
 * is one outline to cut, its frame the same on all of them so that they stack true,
 * with its number engraved small in a corner of the frame; the sheets lie side by side.
 * The layers come from the brightness of the picture in even steps, or from its own
 * tones, as the tracing in colours finds them. A picture of the sheets stacked shows
 * how it will look, in the colours of the material. Plain functions on pixels in RGBA,
 * so that the tests run them without a page.
 */

import type { Look } from "./look.ts";
import {
  type Document,
  DocumentError,
  type DrawObject,
  type Id,
  type Layer,
  plateArtboard,
  plateAt,
  plateLeft,
  processLayer,
} from "./model.ts";
import type { Operation } from "./operations.ts";
import { SINGLE_LINE_STROKE, singleLineFont } from "./single-line.ts";
import { type OutlineFont, textOutline } from "./text.ts";
import { loopsOf, pathOfLoops, quantized, turning } from "./trace.ts";

/** How the layers are found: by even steps of brightness, or by the picture's own tones. */
export const LAYERED_MODES = ["levels", "tones"] as const;
export type LayeredMode = (typeof LAYERED_MODES)[number];

/** What the layers of a picture are made of. */
export interface LayeredOptions {
  /** How many sheets, 2 to 6. */
  readonly count: number;
  readonly mode: LayeredMode;
  /** How wide the frame around the picture is on each sheet, in mm. */
  readonly frame: number;
}

/** The fewest and the most sheets, and the narrowest and the widest frame in mm. */
export const LAYERED_LIMITS = {
  count: [2, 6],
  frame: [4, 50],
} as const;

/** Four sheets in even steps, in a frame of 8 mm, as the sheet starts. */
export const LAYERED_DEFAULTS: LayeredOptions = {
  count: 4,
  mode: "levels",
  frame: 8,
};

/** The least area of a hole or an island, in mm², below which it stays uncut: a speck. */
export const MIN_SPECK = 4;

/** The gap between two sheets side by side, in mm. */
const GAP = 5;

/** The single-line font of the numbers, which the laser engraves as lines. */
const NUMBER_FONT = "Hershey Sans";

/** The grey of a colour, from 0 for black to 255 for white. */
const greyOf = (red: number, green: number, blue: number) =>
  0.299 * red + 0.587 * green + 0.114 * blue;

/**
 * The grey from which each sheet keeps the picture, from the bottom up: 0 for the
 * lowest, which keeps all of it, then higher for each next. By levels, in even steps;
 * by tones, halfway between two of the picture's own tones, as many as there are
 * sheets, so that a picture of fewer tones gives fewer sheets.
 */
export function layerThresholds(
  rgba: Uint8Array,
  width: number,
  height: number,
  count: number,
  mode: LayeredMode,
): number[] {
  if (mode === "levels") {
    return Array.from({ length: count }, (_, at) =>
      Math.round((256 * at) / count),
    );
  }
  const greys = quantized(rgba, width, height, count)
    .palette.map(([red, green, blue]) => greyOf(red, green, blue))
    .sort((one, two) => one - two);
  return [
    0,
    ...greys
      .slice(1)
      .map((grey, at) => Math.round((grey + (greys[at] as number)) / 2)),
  ];
}

/**
 * The outline of one sheet as path data in mm from the outer corner of its frame: the
 * frame around the picture's size, and inside it the parts darker than the threshold
 * cut away, holes and islands smaller than a speck left as they are.
 */
export function layerOutline(
  rgba: Uint8Array,
  width: number,
  height: number,
  widthMm: number,
  heightMm: number,
  threshold: number,
  frame: number,
): string {
  const perMm = width / widthMm;
  const pad = Math.max(1, Math.round(frame * perMm));
  const [outerWidth, outerHeight] = [width + 2 * pad, height + 2 * pad];
  const mask = new Uint8Array(outerWidth * outerHeight).fill(1);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const at = (y * width + x) * 4;
      const grey = greyOf(
        rgba[at] as number,
        rgba[at + 1] as number,
        rgba[at + 2] as number,
      );
      mask[(y + pad) * outerWidth + x + pad] = grey >= threshold ? 1 : 0;
    }
  }
  const speck = MIN_SPECK * perMm * (height / heightMm);
  const loops = loopsOf(mask, outerWidth, outerHeight).filter(
    (loop) => Math.abs(turning(loop)) >= 2 * speck,
  );
  return pathOfLoops(
    loops,
    outerWidth,
    outerHeight,
    (outerWidth * widthMm) / width,
    (outerHeight * heightMm) / height,
    [1, 0, 0, 1, 0, 0],
  );
}

/**
 * The outlines of the sheets of a picture of pixels, of a size in mm, from the bottom
 * up; null where the picture has but one tone, which makes no layers.
 */
export function layeredOutlines(
  rgba: Uint8Array,
  width: number,
  height: number,
  widthMm: number,
  heightMm: number,
  options: LayeredOptions,
): string[] | null {
  const thresholds = layerThresholds(
    rgba,
    width,
    height,
    options.count,
    options.mode,
  );
  return thresholds.length < 2
    ? null
    : thresholds.map((threshold) =>
        layerOutline(
          rgba,
          width,
          height,
          widthMm,
          heightMm,
          threshold,
          options.frame,
        ),
      );
}

/** The names of what a layered picture adds, in the language of the window. */
export interface LayeredNames {
  /** The name of a sheet, by its number from the bottom. */
  readonly sheet: (number: number) => string;
  /** The layers that cut and that engrave, where the document has none. */
  readonly cut: string;
  readonly engrave: string;
}

/**
 * The step that lays the sheets of a picture side by side below it, in rows across
 * the artboard: each sheet a group of its outline, on the top layer that cuts, and of
 * its number in the corner of its frame, on the top layer that engraves, a new layer
 * of each where there is none. The picture stays. A DocumentError where the picture is
 * none; also the ids of the groups.
 */
export function layeredEdit(
  document: Document,
  pictureId: Id,
  outlines: readonly string[],
  frame: number,
  names: LayeredNames,
): { label: string; operations: Operation[]; ids: Id[] } {
  const picture = document.objects[pictureId];
  if (picture?.kind !== "image") {
    throw new DocumentError(`${pictureId} is no picture.`);
  }
  const operations: Operation[] = [];
  const layers: Layer[] = [];
  const layerOf = (process: "cut" | "engrave-vector", name: string) => {
    const running = { ...document, layers: [...document.layers, ...layers] };
    const { layer, added } = processLayer(running, process, name);
    if (added) {
      layers.push(layer);
      operations.push({
        type: "add-layer",
        layer,
        index: running.layers.length,
      });
    }
    return layer;
  };
  const cutting = layerOf("cut", names.cut);
  const engraving = layerOf("engrave-vector", names.engrave);
  // Ids that neither the document nor this step has yet.
  const taken = new Set<string>();
  const fresh = (prefix: string) => {
    let n = 1;
    const free = (id: string) =>
      !(taken.has(id) || document.objects[id] || document.groups?.[id]);
    while (!free(`${prefix}-${n}`)) {
      n += 1;
    }
    taken.add(`${prefix}-${n}`);
    return `${prefix}-${n}`;
  };
  // Below the picture, where its corners reach lowest, in rows across the artboard.
  const [a, b, c, d, e, f] = picture.transform;
  const corners = [
    [0, 0],
    [picture.width, 0],
    [0, picture.height],
    [picture.width, picture.height],
  ].map(([x, y]) => [
    a * (x as number) + c * (y as number) + e,
    b * (x as number) + d * (y as number) + f,
  ]);
  const left = Math.min(...corners.map(([x]) => x as number));
  const bottom = Math.max(...corners.map(([, y]) => y as number));
  const [width, height] = [
    picture.width + 2 * frame,
    picture.height + 2 * frame,
  ];
  // The right edge of the plate that the picture lies on.
  const plate = plateAt(
    document,
    corners.reduce((sum, [x]) => sum + (x as number) / corners.length, 0),
    corners.reduce((sum, [, y]) => sum + (y as number) / corners.length, 0),
  );
  const edge =
    plateLeft(document, plate) + plateArtboard(document, plate).width;
  // The number fits the corner of the frame, at most 5 mm high.
  const size = Math.min(5, frame * 0.6);
  // Promptline brings the font, whose digits all draw.
  const font = singleLineFont(NUMBER_FONT) as OutlineFont;
  const ids: Id[] = [];
  let [x, y] = [left, bottom + 2 * GAP];
  outlines.forEach((outline, at) => {
    if (at > 0 && x + width > edge) {
      [x, y] = [left, y + height + GAP];
    }
    const number = at + 1;
    const group = fresh("group");
    ids.push(group);
    operations.push({
      type: "add-group",
      group: { id: group, name: names.sheet(number) },
    });
    const sheet: DrawObject = {
      id: fresh("path"),
      kind: "path",
      name: names.sheet(number),
      transform: [1, 0, 0, 1, x, y],
      style: { fill: null, stroke: "#e03131", strokeWidth: 0.1 },
      process: null,
      group,
      d: outline,
    };
    const label: DrawObject = {
      id: fresh("text"),
      kind: "text",
      name: `${names.sheet(number)} · ${number}`,
      transform: [
        1,
        0,
        0,
        1,
        x + (frame - size * 0.6) / 2,
        y + (frame - size) / 2,
      ],
      style: { fill: null, stroke: "#000000", strokeWidth: SINGLE_LINE_STROKE },
      process: null,
      group,
      text: String(number),
      fontFamily: NUMBER_FONT,
      fontSize: size,
      d: textOutline(font, String(number), size) as string,
    };
    for (const [object, layer] of [
      [sheet, cutting],
      [label, engraving],
    ] as const) {
      const placed = operations.filter(
        (operation) =>
          operation.type === "add-object" && operation.layer === layer.id,
      ).length;
      operations.push({
        type: "add-object",
        layer: layer.id,
        index: layer.objects.length + placed,
        object,
      });
    }
    x += width + GAP;
  });
  return {
    label: `Make a layered picture of ${picture.name}`,
    operations,
    ids,
  };
}

/** A colour as #rrggbb mixed with black by a share from 0 to 1. */
function darker(color: string, share: number): string {
  const value = Number.parseInt(color.slice(1, 7), 16);
  return `#${[value >> 16, (value >> 8) & 255, value & 255]
    .map((channel) =>
      Math.round(channel * (1 - share))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

/**
 * A picture of the sheets stacked as they will be glued, as SVG: the lowest first,
 * each next on top of it with a soft shadow, the deeper ones darker, in the colours of
 * the material's look; the holes of each sheet show those below.
 */
export function stackedPreviewSvg(
  outlines: readonly string[],
  widthMm: number,
  heightMm: number,
  look: Look,
): string {
  const count = outlines.length;
  const sheets = outlines
    .map((outline, at) => {
      const share = ((count - 1 - at) / count) * 0.45;
      return (
        `<path d="${outline}" transform="translate(0.6 0.6)" fill="#000000" fill-opacity="0.25" fill-rule="evenodd"/>` +
        `<path d="${outline}" fill="${darker(look.sheet, share)}" fill-rule="evenodd" stroke="${look.cut}" stroke-width="0.2"/>`
      );
    })
    .join("");
  const round = (value: number) => Math.round(value * 100) / 100;
  return `<svg xmlns="http://www.w3.org/2000/svg" class="stacked-sheets" viewBox="-1 -1 ${round(widthMm + 3)} ${round(heightMm + 3)}">${sheets}</svg>`;
}
