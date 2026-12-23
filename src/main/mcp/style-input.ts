/**
 * The look of an object as a call gives it: its colours and gradients, its process and its
 * text.
 */

import { z } from "zod";
import type { Gradient } from "../../shared/document/gradient.ts";
import { PROCESSES, type Style } from "../../shared/document/model.ts";
import { TEXT_ALIGNS } from "../../shared/document/text.ts";
import { mm } from "./tool-help.ts";

/** The layout of a text, which add_text and update_object take. */
export const textLayout = {
  letterSpacing: z
    .number()
    .optional()
    .describe("The space added between the letters of a text, in mm"),
  lineHeight: z
    .number()
    .positive()
    .optional()
    .describe(
      "The distance of the lines as a share of the size, 1.2 unless given",
    ),
  align: z
    .enum(TEXT_ALIGNS)
    .optional()
    .describe("Which side the lines of a text line up on"),
  arc: z
    .number()
    .optional()
    .describe(
      "The radius in mm of a circle that the text runs along, its middle at the top; below 0 along the bottom; 0 for a straight text",
    ),
};

/** The height of the capitals of a text, which sets its size of font in its font. */
export const capHeight = mm(
  "How high the capitals of a text are, as letters 12 mm high on a sign mean: sets the size of the font that gives it in the font, in place of fontSize",
)
  .positive()
  .optional();

const color = z
  .string()
  .regex(/^#[0-9a-f]{6}$/)
  .nullable()
  .describe("A colour as #rrggbb, or null for none");

export const process = z
  .enum(PROCESSES)
  .describe(
    "What the machine does: cut, score, engrave-vector, engrave-raster, print-and-cut or none",
  );

const gradient = z
  .object({
    kind: z.enum(["linear", "radial"]),
    angle: z
      .number()
      .optional()
      .describe(
        "The direction of a linear gradient in degrees: 0 left to right, 90 top to bottom, 45 from the top left to the bottom right",
      ),
    stops: z
      .array(
        z.object({
          offset: z
            .number()
            .min(0)
            .max(1)
            .describe("0 at the start, 1 at the end"),
          color: z.string().regex(/^#[0-9a-f]{6}$/),
        }),
      )
      .min(2)
      .max(16),
  })
  .nullable()
  .describe(
    "A gradient that fills the shape instead of its fill colour, over its box: linear at an angle, or radial from its middle, through 2 to 16 colour stops; null takes it away",
  );

export const shapeStyle = {
  fill: color.optional(),
  stroke: color.optional(),
  strokeWidth: mm("The width of the stroke").nonnegative().optional(),
  gradient: gradient.optional(),
};

/** A gradient as the tools take it, with the angle that a radial one doesn't need. */
export function gradientOf(
  value: z.infer<typeof gradient> | undefined,
): Gradient | null | undefined {
  return value ? { ...value, angle: value.angle ?? 0 } : value;
}

/** The style of a new object: that of its kind, with the fill or the gradient and the stroke that the call gives. */
export function painted(
  base: Style,
  {
    fill,
    stroke,
    strokeWidth,
    gradient: shade,
  }: {
    readonly fill?: string | null | undefined;
    readonly stroke?: string | null | undefined;
    readonly strokeWidth?: number | undefined;
    readonly gradient?: z.infer<typeof gradient> | undefined;
  },
): Style {
  return {
    fill: shade
      ? (shade.stops[0]?.color as string)
      : fill === undefined
        ? base.fill
        : fill,
    stroke: stroke === undefined ? base.stroke : stroke,
    strokeWidth: strokeWidth ?? base.strokeWidth,
    ...(shade ? { gradient: gradientOf(shade) as Gradient } : {}),
  };
}
