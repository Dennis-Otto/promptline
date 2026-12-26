/**
 * The pictures as the tools of several subjects take them: a file of the chat that the user
 * chose, its pixels, its object on the drawing, and the box of what a preview shows.
 */

import { z } from "zod";
import {
  handDrawnOnScan,
  handDrawnRefusal,
} from "../../shared/document/blank-trace.ts";
import { MAX_BLEED } from "../../shared/document/bleed.ts";
import { boxOf } from "../../shared/document/check.ts";
import {
  type ClipShape,
  objectsShape,
  partShape,
} from "../../shared/document/clip.ts";
import type { ExactFound } from "../../shared/document/exact.ts";
import { firstFreeName } from "../../shared/document/free-name.ts";
import { isWebp, pictureSize } from "../../shared/document/image.ts";
import {
  type Document,
  DocumentError,
  type DrawObject,
  type Generated,
  newId,
  type Picture,
} from "../../shared/document/model.ts";
import type { Operation } from "../../shared/document/operations.ts";
import { MAX_SPECK, MIN_HOLE_AREA } from "../../shared/document/trace.ts";
import { drawnSize, MANY_SHAPES } from "../../shared/document/vectorize.ts";
import { LATE } from "../page.ts";
import { isPdf } from "../pdf-read.ts";
import { inlineWork } from "../work/jobs.ts";
import { newLayer } from "./material-help.ts";
import { idsOf, mm, targetLayer } from "./tool-help.ts";
import type { Workspace } from "./workspace.ts";

/** The bytes of a picture's data URL. */
export const dataBytes = (src: string) =>
  Buffer.from(src.slice(src.indexOf(",") + 1), "base64");

/** How many steps of the pixels a drawing traced from a picture may keep before the chat hears of them. */
const STAIRS_WARNING = 3;

/**
 * A warning where the drawings traced from a picture still have the steps of its
 * pixels, as short bends back and forth of up to one and a half of its pixels, with
 * what helps; none where they are smooth.
 */
export async function stairsWarning(
  workspace: Workspace,
  picture: DrawObject & { kind: "image" },
  ids: readonly string[],
): Promise<string | undefined> {
  const own = pictureSize(dataBytes(picture.original ?? picture.src));
  // A pixel of the picture in mm; a picture that can't be read, as fine as a drawing.
  const pixel = own
    ? Math.max(picture.width / own.width, picture.height / own.height)
    : 0.1;
  const document = workspace.history.document;
  const drawings = ids.flatMap((id) => {
    const drawing = document.objects[id];
    return drawing?.kind === "path" ? [drawing] : [];
  });
  // In the thread of the work: for a photo traced in colours, half a second.
  const steps = await (workspace.work ?? inlineWork).run("stairs", {
    drawings,
    longest: 1.5 * pixel,
  });
  const shapes = drawings.reduce((sum, { d }) => sum + drawnSize(d).shapes, 0);
  const warnings = [
    ...(steps >= STAIRS_WARNING
      ? [
          `The drawing still has ${steps} steps of the pixels of ${picture.name}, a pixel being ${Math.round(pixel * 100) / 100} mm: smooth_path on it smooths them, or a picture with more pixels traces finer.`,
        ]
      : []),
    ...(shapes > MANY_SHAPES
      ? [
          `The drawing has ${shapes} shapes, which the machine makes one after the other, as of a photo or a grainy scan: undo it and leave the small ones out with specks, such as 0.5 mm², have the picture prepared as line-art or silhouette, or engrave the picture itself with engrave_picture.`,
        ]
      : []),
  ];
  return warnings.length > 0 ? warnings.join(" ") : undefined;
}

/** What was made exact of a path, for the chat, its numbers to a hundredth of a mm. */
export function exactReport({
  circles,
  lines,
  ring,
  bars,
  oval,
  moved,
}: ExactFound) {
  const tidy = (value: number) => Math.round(value * 100) / 100;
  return {
    circles: circles.map(({ cx, cy, r }) => ({
      x: tidy(cx),
      y: tidy(cy),
      diameter: tidy(2 * r),
    })),
    straightEdges: lines,
    ...(ring === undefined ? {} : { ring: tidy(ring) }),
    ...(bars.length > 0 ? { bars: bars.map(tidy) } : {}),
    drawnOval: tidy(oval),
    movedAtMost: tidy(moved),
  };
}

/**
 * Why a WebP of the chat is no picture to work with: the window makes each one that
 * comes in a PNG or a JPEG, and this one it couldn't read.
 */
export const UNREAD_WEBP =
  "This WebP stayed a WebP: the window of Promptline makes each WebP that comes in a PNG or a JPEG, but couldn't read this one, as it was closed or busy, or the WebP is broken or has more than 40 megapixels. Ask the user to send it again, or as a PNG or a JPEG.";

/** The input of a tool of pictures for the user's words that name a picture not chosen. */
export const saidPicture = z
  .string()
  .min(4)
  .max(300)
  .optional()
  .describe(
    'Only where the user named this picture in the chat without choosing it with Use This One, or told you to choose, such as "take the second one" or "nimm das beste": the words of that ask, as the user wrote them. Never on your own',
  );

/**
 * Refuses a picture that a slideshow of the chat shows and the user didn't choose with
 * "Use This One", unless the user named it, in words that the chat has: the user
 * chooses of new pictures, not the agent (K4). Every tool that puts a picture of the
 * chat on the drawing, in a guide or into the style of the project asks it.
 */
export function noUnchosenPicture(
  workspace: Workspace,
  file: string,
  said: string | undefined,
): void {
  noUnchosenPictures(workspace, [file], said);
}

/** As noUnchosenPicture, for each of several pictures, all of them named at once. */
export function noUnchosenPictures(
  workspace: Workspace,
  files: readonly (string | undefined)[],
  said: string | undefined,
): void {
  const unchosen = [
    ...new Set(
      files.filter(
        (file): file is string =>
          file !== undefined && workspace.chosen?.(file) === false,
      ),
    ),
  ];
  if (unchosen.length === 0) {
    return;
  }
  if (said !== undefined && workspace.said?.(said)) {
    return;
  }
  const one = unchosen.length === 1;
  const these = one
    ? "this picture"
    : `these pictures (${unchosen.join(", ")})`;
  throw new DocumentError(
    said === undefined
      ? `The user hasn't chosen ${these}: the slideshow of the chat shows the new pictures, and the user takes one with Use This One, which comes to you as the next message with its file. End the turn and wait for that choice. Only where the user named ${one ? "this picture" : "them"} or told you to choose, give those words of the chat as said.`
      : `The user didn't write "${said}" in the chat. Give the user's own words that name ${these}, or end the turn and wait for the choice with Use This One.`,
  );
}

/** A picture of the chat as a data URL, read by the attachments of the workspace. */
export function chatPicture(
  workspace: Workspace,
  file: string,
): {
  bytes: Uint8Array;
  type: "png" | "jpeg";
  url: string;
} {
  if (!workspace.attachment) {
    throw new DocumentError(
      "This client can place no pictures: only the chat of Promptline sends them.",
    );
  }
  const bytes = workspace.attachment(file);
  if (bytes.length > MAX_PICTURE) {
    throw new DocumentError(
      `The picture has ${Math.round(bytes.length / 1024 / 1024)} MB, more than 20 MB.`,
    );
  }
  const size = pictureSize(bytes);
  if (!size) {
    throw new DocumentError(
      isPdf(bytes)
        ? "Only a PNG, a JPEG or a WebP can be placed as a picture: place a PDF as vectors with import_pdf."
        : isWebp(bytes)
          ? UNREAD_WEBP
          : "Only a PNG, a JPEG or a WebP can be placed.",
    );
  }
  return {
    bytes,
    type: size.type,
    url: `data:image/${size.type};base64,${Buffer.from(bytes).toString("base64")}`,
  };
}

/** The largest picture that an agent places, as the import takes it. */
export const MAX_PICTURE = 20 * 1024 * 1024;

/** The most pixels on the longer side of a preview, as the agent looks at it. */
export const PREVIEW_PIXELS = 768;

/** The highest density of a preview, 100 pixels per mm, which shows a tenth of a mm. */
export const MAX_PREVIEW_DPI = 2540;

/**
 * The box of what a document draws on the artboard, with a margin of a twentieth of its
 * longer side and at least 2 mm, or null where it draws nothing.
 */
export function contentBox(
  document: Document,
): { x: number; y: number; width: number; height: number } | null {
  const boxes = Object.values(document.objects).flatMap((object) => {
    const box = boxOf(object);
    return box ? [box] : [];
  });
  if (boxes.length === 0) {
    return null;
  }
  const left = Math.min(...boxes.map((box) => box.x));
  const top = Math.min(...boxes.map((box) => box.y));
  const right = Math.max(...boxes.map((box) => box.x + box.width));
  const bottom = Math.max(...boxes.map((box) => box.y + box.height));
  const margin = Math.max(2, Math.max(right - left, bottom - top) / 20);
  return {
    x: left - margin,
    y: top - margin,
    width: right - left + 2 * margin,
    height: bottom - top + 2 * margin,
  };
}

/** What a threshold of grey says to the tools that trace a picture. */
export const DARK_BELOW =
  "The grey from 0 (black) to 255 (white) under which a pixel is dark; halfway between the ink and the paper of the picture itself unless given";

/** The specks that the tools that trace a picture leave out. */
export const SPECKS = z
  .number()
  .min(0)
  .max(MAX_SPECK)
  .optional()
  .describe(
    "An area in mm² below which a shape or a hole is a speck and stays out, such as 0.5 for the grain of a scan or a photo; only those of fewer than four pixels unless given",
  );

/** How far the print of a sticker reaches beyond its cut. */
export const bleedInput = mm(
  "How far the print reaches beyond the cut, so that no white rim shows: 1 unless given, 0 for none",
)
  .min(0)
  .max(MAX_BLEED)
  .optional();

/** What a contour does with the holes of a shape or a picture, as its tools say it. */
export const HOLES = `Holes, such as the inside of an "a": with holes true, the contour goes around them too, inside each at the distance, for a picture around what is clear or white inside what it shows; with holes false, it follows the outer outline alone, a shape's holes filled first; unless given, a picture's goes around it alone and a shape's keeps its holes. Outside, a hole narrower than twice the distance closes. Specks of a picture under ${MIN_HOLE_AREA} mm², shapes and holes, are left out where more of it is larger, and so are those that a hole with holes true leaves after the distance.`;

/** The input of the tools of contours that says what becomes of the holes. */
export const holesInput = z
  .boolean()
  .optional()
  .describe(
    "Whether the contour goes around the holes too, such as the inside of an \"a\", of pictures and shapes alike; false for the outer outline alone. Unless given, a picture's contour goes around it alone and a shape's keeps its holes",
  );

/**
 * The shape that a call names: a part of list_parts by its id or its name, else the
 * closed outlines of objects, a group or a layer by their ids or names; null where it
 * names none of them. A DocumentError where it names something without a closed
 * outline, such as a picture or an open line.
 */
export function shapeNamed(document: Document, ref: string): ClipShape | null {
  const part = partShape(document, ref);
  if (part) {
    return part;
  }
  let ids: string[];
  try {
    ids = idsOf(document, [ref]);
  } catch {
    return null;
  }
  const objects = ids.map((id) => document.objects[id] as DrawObject);
  const only = objects.length === 1 ? (objects[0] as DrawObject) : null;
  const shape = objectsShape(
    objects,
    only ? only.id : ref,
    only ? only.name : ref,
  );
  if (!shape) {
    throw new DocumentError(
      `${ref} has no closed outline that a picture could be cut to: name a part of list_parts, or a closed shape such as a rectangle, an ellipse or a closed path.`,
    );
  }
  return shape;
}

/** Refuses an outline drawn by hand on the scan under the drawing, which trace_blank traces exactly instead. */
export function noHandDrawnOutline(
  document: Document,
  ids: readonly string[],
): void {
  const drawn = ids.find((id) => handDrawnOnScan(document, id));
  if (drawn) {
    throw handDrawnRefusal(document.objects[drawn]?.name || drawn);
  }
}

/** A picture of the drawing by its id or its name; undefined where none has it. */
export function drawingPicture(
  document: Document,
  ref: string,
): Picture | undefined {
  const object = Object.hasOwn(document.objects, ref)
    ? document.objects[ref]
    : Object.values(document.objects).find((each) => each.name === ref);
  return object?.kind === "image" ? object : undefined;
}

/**
 * Why the window drew no picture, for the agent: one that took too long was busy, as
 * with a 3D view or other pictures, and the agent offered the user a button "the window
 * is free again" instead of asking again itself.
 */
export function whyNoPicture(unavailable: string): string {
  return unavailable === LATE
    ? "the window is busy, as with a 3D view, a large photo of the bed or other pictures asked at the same time. Ask again yourself in a moment, one picture at a time; never ask the user to free the window or to say when it is"
    : unavailable;
}

/** The first of Picture, Picture 2, Picture 3 … that no object or group has. */
export const freePictureName = (document: Document) =>
  firstFreeName(document, "Picture");

/**
 * The operations that put a picture onto the artboard: onto the layer given, or onto
 * a new layer for raster engraving named after it; with the id it gets.
 */
export function pictureOperations(
  workspace: Workspace,
  document: Document,
  picture: {
    readonly name: string;
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
    readonly src: string;
    readonly generated?: Generated | undefined;
    readonly layer?: string | undefined;
  },
): { id: string; layer: string; operations: Operation[] } {
  const id = newId(document, "image");
  const layer = picture.layer
    ? targetLayer(document, picture.layer)
    : newId(document, "layer");
  const operations: Operation[] = [
    ...(picture.layer
      ? []
      : [
          {
            type: "add-layer" as const,
            layer: newLayer(workspace, layer, picture.name, "engrave-raster"),
            index: document.layers.length,
          },
        ]),
    {
      type: "add-object",
      layer,
      index:
        document.layers.find((each) => each.id === layer)?.objects.length ?? 0,
      object: {
        id,
        kind: "image",
        name: picture.name,
        transform: [1, 0, 0, 1, picture.x, picture.y],
        style: { fill: null, stroke: null, strokeWidth: 0 },
        process: null,
        width: picture.width,
        height: picture.height,
        src: picture.src,
        // A generated picture keeps 500 pixels per inch of its size, made from this.
        ...(picture.generated
          ? { generated: picture.generated, unscaled: picture.src }
          : {}),
        ...(picture.generated?.wraps ? { wraps: true } : {}),
      },
    },
  ];
  return { id, layer, operations };
}
