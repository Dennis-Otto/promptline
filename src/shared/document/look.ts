/**
 * How a design looks made of its material, for a customer to approve: the sheet in the
 * colour of the material, the grain of wood across it, engraved areas and lines in the
 * colour that the laser burns or frosts, cuts as the dark line of a burnt edge or the
 * bright one of polished acrylic, and nothing of helpers or of layers the laser leaves.
 */
import { keptBy } from "../kept.ts";
import { MATERIALS } from "./materials.ts";
import type { Document, DrawObject, Process } from "./model.ts";

/** The colours of a material and of what the laser makes of it. */
export interface Look {
  readonly material: string;
  /** The sheet, and the grain across it where it is wood; null for none. */
  readonly sheet: string;
  readonly grain: string | null;
  /** What an engraving, a cut and a score look like. */
  readonly engrave: string;
  readonly cut: string;
  readonly score: string;
}

/** The look of each material that Promptline knows. */
export const LOOKS: Readonly<Record<string, Look>> = {
  "plywood-3": {
    material: "plywood-3",
    sheet: "#e8d1a4",
    grain: "#cfae78",
    engrave: "#5b3a1f",
    cut: "#3a2412",
    score: "#9a7044",
  },
  "plywood-6": {
    material: "plywood-6",
    sheet: "#e3c995",
    grain: "#c9a36a",
    engrave: "#563619",
    cut: "#2f1d0e",
    score: "#946a3e",
  },
  "poplar-3": {
    material: "poplar-3",
    sheet: "#efe0bd",
    grain: "#d9c393",
    engrave: "#5e4126",
    cut: "#3b2714",
    score: "#9c7a50",
  },
  "poplar-4": {
    material: "poplar-4",
    sheet: "#ecdcb6",
    grain: "#d5bd8a",
    engrave: "#5a3d22",
    cut: "#382411",
    score: "#98764b",
  },
  "poplar-6": {
    material: "poplar-6",
    sheet: "#e8d6ad",
    grain: "#d0b782",
    engrave: "#563a20",
    cut: "#34210f",
    score: "#937146",
  },
  "walnut-3": {
    material: "walnut-3",
    sheet: "#7a563a",
    grain: "#5c3e27",
    engrave: "#2b1a0e",
    cut: "#1d1109",
    score: "#4a3020",
  },
  "mdf-3": {
    material: "mdf-3",
    sheet: "#b98b5c",
    grain: null,
    engrave: "#4a2c15",
    cut: "#2a180a",
    score: "#7d5530",
  },
  "acrylic-3": {
    material: "acrylic-3",
    sheet: "#cfdde6",
    grain: null,
    engrave: "#f7fbfd",
    cut: "#eef5f9",
    score: "#e2ecf2",
  },
  "leather-2": {
    material: "leather-2",
    sheet: "#8c5a2c",
    grain: null,
    engrave: "#3c2210",
    cut: "#2a170a",
    score: "#5e3a1c",
  },
  "card-1": {
    material: "card-1",
    sheet: "#efe8da",
    grain: null,
    engrave: "#6b4a2d",
    cut: "#4a321c",
    score: "#a98b68",
  },
  "anodised-aluminium": {
    material: "anodised-aluminium",
    sheet: "#27313b",
    grain: null,
    engrave: "#dfe3e8",
    cut: "#dfe3e8",
    score: "#b9c0c8",
  },
  slate: {
    material: "slate",
    sheet: "#3b4045",
    grain: null,
    engrave: "#c4c9ce",
    cut: "#c4c9ce",
    score: "#9aa1a8",
  },
};

/**
 * The material of a document: the one that the user chose, else, for a document of an
 * older Promptline, as the laser of its layers says, the first that has the values of
 * one of its layers for that layer's process; null for none.
 */
export function documentMaterial(document: Document): string | null {
  if (document.material) {
    return document.material.id;
  }
  for (const material of MATERIALS) {
    const matches = document.layers.some((layer) => {
      const own = material.laser[layer.process];
      return (
        own !== undefined &&
        layer.laser !== undefined &&
        own.power === layer.laser.power &&
        own.speed === layer.laser.speed &&
        own.passes === layer.laser.passes
      );
    });
    if (matches) {
      return material.id;
    }
  }
  return null;
}

/** The look of a material, birch plywood where Promptline knows none. */
export function lookOf(material: string | null): Look {
  return (material && LOOKS[material]) || (LOOKS["plywood-3"] as Look);
}

/** A colour as #rrggbb between two others, by a share from the first. */
export function mixColour(from: string, to: string, share: number): string {
  const channel = (color: string, at: number) =>
    Number.parseInt(color.slice(1 + at * 2, 3 + at * 2), 16);
  return `#${[0, 1, 2]
    .map((at) =>
      Math.round(
        channel(from, at) + (channel(to, at) - channel(from, at)) * share,
      )
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

/**
 * The colour that an engraving in greys leaves of a colour of the drawing: black burns as
 * dark as the laser burns, white stays the sheet, and a grey between burns as deep as it
 * is dark. A colour that doesn't read burns whole.
 */
function shade(color: string, look: Look): string {
  return mixColour(look.sheet, look.engrave, 1 - luminance(color) / 255);
}

/** How wide the beam of the laser burns the line of an engraving, in mm. */
export const BEAM = 0.15;

/** How an object looks made, kept for it as long as it is made the same way. */
const looked = new WeakMap<
  DrawObject,
  {
    readonly process: Process;
    readonly look: Look;
    readonly printed: boolean;
    readonly made: DrawObject | null;
  }
>();

/**
 * An object as it looks made: its style in the colours of the look by its process, or as
 * it is drawn where an ink prints it (`printed`), as the O1 does; null for one that isn't
 * made: a helper, one of no process, or a picture to cut or to score, of which no machine
 * makes anything.
 */
export function lookedObject(
  object: DrawObject,
  process: Process,
  look: Look,
  printed = false,
): DrawObject | null {
  const known = looked.get(object);
  if (
    known?.process === process &&
    known.look === look &&
    known.printed === printed
  ) {
    return known.made;
  }
  const made = madeObject(object, process, look, printed);
  looked.set(object, { process, look, printed, made });
  return made;
}

function madeObject(
  object: DrawObject,
  process: Process,
  look: Look,
  printed: boolean,
): DrawObject | null {
  if (object.helper || process === "none") {
    return null;
  }
  const lined = process === "cut" || process === "score";
  if (object.kind === "image") {
    return lined ? null : object;
  }
  if (printed && !lined) {
    return object;
  }
  const { style } = object;
  if (lined) {
    return {
      ...object,
      style: {
        fill: null,
        stroke: process === "cut" ? look.cut : look.score,
        strokeWidth: process === "cut" ? 0.3 : 0.2,
      },
    };
  }
  if (process === "print-and-cut") {
    // What is printed keeps its colours; its edge is cut.
    return {
      ...object,
      style: { ...style, stroke: look.cut, strokeWidth: 0.3 },
    };
  }
  if (process === "engrave-raster") {
    // An engraving in greys: each colour burns as deep as it is dark, also each stop of
    // a gradient, as the raster of the laser burns it.
    const { gradient } = style;
    return {
      ...object,
      style: {
        fill: style.fill === null ? null : shade(style.fill, look),
        stroke: style.stroke === null ? null : shade(style.stroke, look),
        strokeWidth: Math.max(style.strokeWidth, BEAM),
        ...(gradient
          ? {
              gradient: {
                ...gradient,
                stops: gradient.stops.map((stop) => ({
                  ...stop,
                  color: shade(stop.color, look),
                })),
              },
            }
          : {}),
      },
    };
  }
  // An engraving as the laser makes it, which goes by the layer and never by the colour:
  // an area burns whole, a white one like a black one, without the line round it, and a
  // shape without an area as a line as thin as the beam, however wide it is drawn.
  // A gradient that was taken away leaves null, and no area where there is no fill.
  const filled = style.fill !== null || Boolean(style.gradient);
  return {
    ...object,
    style: {
      fill: filled ? look.engrave : null,
      stroke: filled ? null : look.engrave,
      strokeWidth: BEAM,
    },
  };
}

/** Whether a colour as #rrggbb is light, as white and near it, which looks like bare material on the canvas. */
export function light(color: string): boolean {
  return luminance(color) > 0.8 * 255;
}

/** How bright a colour as #rrggbb is, from 0 for black to 255 for white; 0 for any other text. */
function luminance(color: string): number {
  if (!/^#[0-9a-f]{6}$/i.test(color)) {
    return 0;
  }
  const value = Number.parseInt(color.slice(1), 16);
  const [red, green, blue] = [value >> 16, (value >> 8) & 255, value & 255];
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

const tidy = (value: number) => Math.round(value * 100) / 100;

/**
 * The grain of wood across a sheet as SVG path data: wavy lines from left to right a
 * few mm apart, each bending in its own way, the same for the same size.
 */
export function grainPath(width: number, height: number): string {
  return grains({ width, height });
}

/** The grain of the sizes of sheet shown last, some 80 KB each, as while one is dragged to its size. */
const grains = keptBy(
  ({ width, height }: { width: number; height: number }) =>
    `${width}×${height}`,
  ({ width, height }) => grainOf(width, height),
  8,
);

function grainOf(width: number, height: number): string {
  // A small generator of numbers, so that the grain stays as it is.
  let seed = 7;
  const next = () => {
    seed = (seed * 16_807) % 2_147_483_647;
    return seed / 2_147_483_647;
  };
  const lines: string[] = [];
  const step = 4;
  // Each line keeps 2.5 mm from the top and the bottom, which its waves don't leave.
  for (
    let y = 2.5 + next() * step;
    y < height - 2.5;
    y += step * (0.5 + next())
  ) {
    const waves = 1 + next() * 3;
    const swing = 0.4 + next() * 1.3;
    const phase = next() * Math.PI * 2;
    const points: string[] = [];
    for (let x = 0; x <= width; x += Math.max(2, width / 80)) {
      const dy =
        swing * Math.sin((x / width) * waves * Math.PI * 2 + phase) +
        0.2 * Math.sin(x / 7 + phase * 3);
      points.push(`${tidy(x)} ${tidy(y + dy)}`);
    }
    lines.push(`M${points.join(" L")}`);
  }
  return lines.join(" ");
}
