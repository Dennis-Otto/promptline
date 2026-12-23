/**
 * The tool that shows an agent the drawing as the window draws it.
 */

import { z } from "zod";
import {
  DocumentError,
  plateArtboard,
  plateLeft,
  plateTop,
  withOnly,
} from "../../shared/document/model.ts";
import {
  contentBox,
  MAX_PREVIEW_DPI,
  PREVIEW_PIXELS,
  whyNoPicture,
} from "./picture-help.ts";
import { idsOf, mm, shownPlate } from "./tool-help.ts";
import { type Tool, type ToolImage, tool } from "./workspace.ts";

/** The most pixels on the longer side of a preview that the agent may ask for. */
export const MAX_PREVIEW_PIXELS = 1600;

/** How a preview shows the drawing. */
export const PREVIEW_MODES = [
  "drawing",
  "outline",
  "material",
  "as-lasered",
] as const;

export const PREVIEW_TOOLS: readonly Tool[] = [
  tool({
    name: "render_preview",
    title: "Look at the canvas",
    description:
      "A picture of the artboard as the window draws it, at most `pixels` (768 unless given) on its longer side: the whole artboard, or of a drawing of several plates the whole plate that the window shows (show_plate), or a region of it in mm at that full size, such as 30 mm around a place that check_document names, or with zoom the box of the objects or groups of ids, which it shows alone. Look at details with a region or zoom, never by changing the artboard. Modes: drawing, as the canvas shows it; outline, each shape as the hairline of its outline in the colour of its process (cut red, score blue, engrave black, a picture grey, no process light grey), without fills, so that holes, openings of letters and white lines show as the laser follows them; material, over the photo of the bed; as-lasered, as it looks burnt into its material. A fill never makes a hole closed or open for the laser: look with outline. Ask for small pictures, and for detail only where it matters: a picture costs tokens by its pixels, about 800 at 768 and 1,500 from about 1,100 on, the most that a model takes, whatever the JPEG; a region of a few hundred pixels shows a detail for less. Returns the picture and what it shows.",
    input: {
      ids: z
        .array(z.string())
        .optional()
        .describe(
          "Ids or names of the objects to show alone, or of their groups or layers",
        ),
      zoom: z
        .boolean()
        .optional()
        .describe(
          "Whether the picture shows only the box of what it shows, at its full size",
        ),
      region: z
        .object({
          x: mm("The left edge"),
          y: mm("The top edge"),
          width: mm("The width").positive(),
          height: mm("The height").positive(),
        })
        .optional()
        .describe("The part of the artboard to show, in mm"),
      mode: z
        .enum(PREVIEW_MODES)
        .optional()
        .describe("How the picture shows the drawing, drawing unless given"),
      pixels: z
        .number()
        .int()
        .min(128)
        .max(MAX_PREVIEW_PIXELS)
        .optional()
        .describe("The pixels of the longer side, 768 unless given"),
    },
    readOnly: true,
    run: async (workspace, { ids, zoom, region, mode, pixels }) => {
      if (!workspace.picture) {
        throw new DocumentError(
          "This takes the window of Promptline, which draws the canvas.",
        );
      }
      const document = workspace.history.document;
      const shown = ids ? withOnly(document, idsOf(document, ids)) : document;
      // Of several plates, the plate that the window shows, where the user looks, as
      // large as the working area of its machine.
      const plate = shownPlate(workspace);
      const { width, height } = plateArtboard(document, plate);
      const area =
        region ??
        (zoom
          ? contentBox(shown)
          : plate > 0
            ? {
                x: plateLeft(document, plate),
                y: plateTop(document, plate),
                width,
                height,
              }
            : null);
      const side = area
        ? Math.max(area.width, area.height)
        : Math.max(width, height);
      // The density that fits the longer side into the pixels of the picture.
      const dpi = Math.min(
        MAX_PREVIEW_DPI,
        ((pixels ?? PREVIEW_PIXELS) * 25.4) / side,
      );
      const bed = mode === "material";
      const picture = await workspace.picture(
        shown,
        dpi,
        mode === "as-lasered",
        {
          ...(area ? { region: area } : {}),
          ...(mode === "outline" ? { outline: true } : {}),
          ...(bed ? { bed } : {}),
          // A preview: its pictures at the size that it shows them, decoded off the
          // page, not whole, as an export takes them.
          shrunk: true,
        },
      );
      if (!(picture instanceof Uint8Array)) {
        throw new DocumentError(
          `The window drew no picture: ${whyNoPicture(picture.unavailable)}.`,
        );
      }
      const round = (value: number) => Math.round(value * 10) / 10;
      const what =
        area && !region && !zoom
          ? `Plate ${plate + 1} of ${width} × ${height} mm`
          : area
            ? `The region from ${round(area.x)}, ${round(area.y)} mm of ${round(area.width)} × ${round(area.height)} mm`
            : `The artboard of ${width} × ${height} mm`;
      const how =
        mode && mode !== "drawing"
          ? `, as ${mode}${bed && !document.bed?.photo ? " without a photo of the bed, which capture_bed takes" : ""}`
          : "";
      // As a smaller JPEG where one is, but as lasered, whose dots show as they are,
      // and as outlines, whose hairlines would lose their colour in a JPEG.
      const small =
        mode === "as-lasered" || mode === "outline"
          ? null
          : (workspace.compact?.(picture) ?? null);
      return {
        image: small?.image ?? picture,
        ...(small ? { type: small.type } : {}),
        text: `${what} at ${Math.round(dpi)} dpi, ${round(dpi / 25.4)} pixels per mm${ids ? `, only ${ids.join(", ")}` : ""}${how}.`,
      } satisfies ToolImage;
    },
  }),
];
