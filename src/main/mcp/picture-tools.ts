/**
 * The tools that work on a picture of the drawing: inlays, cropping, cutting out, lines,
 * its text, depth and sharpness, and how it is engraved.
 */

import { z } from "zod";
import { SAM_PARTS } from "../../shared/crystal/segment.ts";
import {
  BACKGROUND_LIMITS,
  BACKGROUND_METHODS,
  BACKGROUND_TOLERANCE,
} from "../../shared/document/background.ts";
import {
  COMPARE_MODES,
  COMPARE_VIEWS,
  PREVIEW_SIZE,
  PREVIEW_SIZES,
} from "../../shared/document/compare.ts";
import {
  engravingRaster,
  RASTER_MODES,
  type Raster,
  unadjusted,
} from "../../shared/document/dither.ts";
import type { Author } from "../../shared/document/history.ts";
import { pointOnPicture, withinPicture } from "../../shared/document/image.ts";
import {
  INLAY_DEFAULTS,
  type Inlay,
  type InlayRefusal,
  inlayCorners,
  inlayRefusal,
  inlayShapes,
  inlaySide,
  MAX_FIT,
} from "../../shared/document/inlay.ts";
import {
  DEPTH_METHODS,
  DocumentError,
  type DrawObject,
  MAX_KERF,
  newId,
  type Picture,
} from "../../shared/document/model.ts";
import { applyAll, type Operation } from "../../shared/document/operations.ts";
import { platesOf } from "../../shared/document/plates.ts";
import { asItCame, keepAtPpiEdit } from "../../shared/document/ppi.ts";
import {
  isSingleLine,
  SINGLE_LINE_STROKE,
} from "../../shared/document/single-line.ts";
import { FONT_FAMILY, textOutline } from "../../shared/document/text.ts";
import {
  canvasBoxOf,
  placedLine,
  SURE_ENOUGH,
  textOfLines,
} from "../../shared/document/text-read.ts";
import { MOST_UPSCALE } from "../../shared/document/upscale.ts";
import { makeDepthMap } from "../depth-maps.ts";
import {
  ISNET_MEGABYTES,
  LINES_MEGABYTES,
  SAM_MEGABYTES,
  TEXT_MEGABYTES,
} from "../image3d-model.ts";
import { inlayShown } from "../inlay.ts";
import { upscalePicture } from "../upscale-pictures.ts";
import { stillAsked, stillAsRead, whyEnded } from "./asked.ts";
import { materialById, materialFor, modulesHere } from "./material-help.ts";
import { fillBox, filledWith, fillInput, keepInput } from "./picture-fill.ts";
import { picturePpi } from "./reading.ts";
import {
  boxAfter,
  fontFamily,
  fontFor,
  GROUPED,
  geometryStep,
  idsOf,
  layerHolding,
  mm,
  nestingOf,
  objectId,
  settledPictures,
  step,
} from "./tool-help.ts";
import {
  type Tool,
  type ToolImage,
  tool,
  type Workspace,
} from "./workspace.ts";

/** Why make_inlay makes no inlay, as the chat says it. */
const INLAY_REFUSED: Record<InlayRefusal, string> = {
  shapes:
    "None of the objects is a shape that an inlay is made of: a rectangle, an ellipse, a path closed all round or a text of a font with outlines, not one that is a pocket or an insert already.",
  variants:
    "The drawing has variants, whose drafts lie where the plate of the inserts would: pick one with pick_variant first.",
  plates:
    "The drawing takes the most plates already, so the inserts have none.",
  thin: "Nothing is left of the shapes once their kerf is made up for: they are too thin for a pocket.",
};

/**
 * The text of a picture as Tesseract reads it here: its lines with how sure it is and
 * their boxes in mm on the canvas, and with place each line that it is sure of written
 * as a text in its place, on the picture's layer right above it, as one step of
 * `author`; the agent's unless given.
 */
export async function readPictureText(
  workspace: Workspace,
  args: {
    readonly id: string;
    readonly place?: boolean | undefined;
    readonly fontFamily?: string | undefined;
  },
  author: Author = { kind: "agent", client: workspace.client },
): Promise<Record<string, unknown>> {
  const before = workspace.history.document;
  const picture = before.objects[objectId(before, args.id)] as DrawObject;
  if (picture.kind !== "image") {
    throw new DocumentError(
      `${picture.name} is no picture; only the text of a picture is read.`,
    );
  }
  if (!workspace.readText) {
    throw new DocumentError(
      "This client reads no text of pictures: only the window of Promptline does, with Tesseract.",
    );
  }
  // The font first, so that one that isn't there fails before Tesseract reads.
  const family = args.fontFamily ?? FONT_FAMILY;
  const font = args.place ? await fontFor(workspace, before, family) : null;
  const read = await workspace.readText(asItCame(picture));
  stillAsked(workspace);
  const lines = read.lines.map((line) => ({
    text: line.text,
    confidence: line.confidence,
    box: canvasBoxOf(picture, line.box),
  }));
  const answer = { text: textOfLines(read), lines };
  if (!font) {
    return answer;
  }
  // The picture as it is now, as the user may have moved it while Tesseract read it.
  let document = workspace.history.document;
  const now = document.objects[picture.id];
  if (now?.kind !== "image") {
    throw new DocumentError(
      `${picture.name} went while its text was read, so no text was written.`,
    );
  }
  const single = isSingleLine(family);
  const layer = layerHolding(document, now.id);
  const operations: Operation[] = [];
  const texts: string[] = [];
  for (const line of read.lines) {
    const placed =
      line.confidence >= SURE_ENOUGH
        ? placedLine(now, line, (text, fontSize) =>
            textOutline(font, text, fontSize),
          )
        : null;
    if (!placed) {
      continue;
    }
    const id = newId(document, "text");
    const operation: Operation = {
      type: "add-object",
      layer: layer.id,
      index: layer.objects.indexOf(now.id) + 1 + texts.length,
      object: {
        id,
        kind: "text",
        name: id,
        transform: placed.transform,
        style: single
          ? { fill: null, stroke: "#000000", strokeWidth: SINGLE_LINE_STROKE }
          : { fill: "#000000", stroke: null, strokeWidth: 0 },
        process: null,
        text: placed.text,
        fontFamily: family,
        fontSize: placed.fontSize,
        d: placed.d,
      },
    };
    document = applyAll(document, [operation]).document;
    operations.push(operation);
    texts.push(id);
  }
  if (texts.length === 0) {
    return {
      ...answer,
      texts,
      why: `No line was written: Tesseract is sure of none (${SURE_ENOUGH} or more), or found none.`,
    };
  }
  workspace.changed(
    workspace.history.commit({
      label: `Write the text of ${now.name}`,
      author,
      operations,
    }),
  );
  return { ...answer, texts };
}

export const PICTURE_TOOLS: readonly Tool[] = [
  tool({
    name: "make_inlay",
    title: "Make an inlay",
    description:
      "Makes an inlay (Intarsie) of shapes, named by their ids or names or by groups: each shape becomes a pocket cut out of the base plate where it lay, and an insert of a second material that fills it. The kerf of each material, from the library unless given, is made up for in the outlines themselves: each pocket is cut half the base's kerf inside its shape, each insert half the insert's kerf outside, so that both come out at the size of the shape; the export doesn't make up for it again. fit makes each insert smaller on each side for a loose fit, or larger for a tight one. A laser can't cut a pocket's corner sharper than its beam: where a shape has a tip that its pocket would round off (deeper than 0.05 mm), round, true unless given, rounds that shape by the radius of the beam first, the pocket and the insert alike. Each pocket and its insert are a group, and with two shapes or more, numbers, true unless given, engraves a small number beside each pocket and on its insert. The pockets cut on a layer Base plate with the base's values, the inserts on a layer Insert with the insert's values, on a new plate after the last, as they are of the other material; the numbers on layers that engrave. The shapes go. With nest, true unless given, the inserts nest onto their plate, beside the app, which shows each layout as it tries it; Escape ends the nesting and keeps the inlay. All of it is one step that undo takes back. Not while the drawing has variants. Needs the window. Returns the groups of the pockets and of the inserts, numbered alike, the plate of the inserts counted from 1, how many plates the drawing takes, the kerfs and the fit in mm, the sharp corners (how many, the deepest in mm, and whether they were rounded), the shapes of which nothing was left, and the nesting (how many inserts no plate took), or stopped where Escape ended it.",
    input: {
      ids: z.array(z.string()).min(1).describe(GROUPED),
      insert: z
        .string()
        .describe(
          "The id of the material of the inserts, as list_materials names it",
        ),
      base: z
        .string()
        .optional()
        .describe(
          "The id of the material of the base plate; the drawing's material unless given",
        ),
      baseKerf: mm("The kerf of the base plate, in place of its material's")
        .min(0)
        .max(MAX_KERF)
        .optional(),
      insertKerf: mm("The kerf of the inserts, in place of their material's")
        .min(0)
        .max(MAX_KERF)
        .optional(),
      fit: mm(
        "How much smaller each insert is on each side: loose above 0, tight below; 0 unless given",
      )
        .min(-MAX_FIT)
        .max(MAX_FIT)
        .optional(),
      round: z
        .boolean()
        .optional()
        .describe(
          "Whether shapes with corners too sharp for their pockets are rounded by the radius of the beam; true unless given",
        ),
      numbers: z
        .boolean()
        .optional()
        .describe(
          "Whether each pocket and its insert get an engraved number; true unless given",
        ),
      nest: z
        .boolean()
        .optional()
        .describe(
          "Whether the inserts nest onto their plate; true unless given, false leaves them where their shapes lay",
        ),
    },
    readOnly: false,
    run: async (workspace, input) => {
      const document = workspace.history.document;
      const shapes = inlayShapes(document, idsOf(document, input.ids));
      const refused = inlayRefusal(document, shapes);
      if (refused) {
        throw new DocumentError(INLAY_REFUSED[refused]);
      }
      const base = materialFor(workspace, input.base);
      const insert = materialById(workspace, input.insert);
      for (const material of [base, insert]) {
        if (!material.laser.cut) {
          throw new DocumentError(
            `${material.name.en} isn't cut by the laser, so it makes no inlay: list_materials names those that are.`,
          );
        }
      }
      const inlay: Inlay = {
        base: inlaySide(base, "en", input.baseKerf, modulesHere(workspace)),
        insert: inlaySide(
          insert,
          "en",
          input.insertKerf,
          modulesHere(workspace),
        ),
        fit: input.fit ?? INLAY_DEFAULTS.fit,
        round: input.round ?? INLAY_DEFAULTS.round,
        numbers: input.numbers ?? INLAY_DEFAULTS.numbers,
      };
      if (!workspace.geometry) {
        throw new DocumentError(
          "This takes the window of Promptline, which computes the geometry.",
        );
      }
      const answer = await workspace.geometry(
        { kind: "inlay", ids: shapes, inlay },
        document,
      );
      stillAsRead(workspace, document, shapes);
      if (answer && "unavailable" in answer) {
        throw new DocumentError(
          `The geometry can't be computed: ${answer.unavailable}.`,
        );
      }
      if (!answer) {
        throw new DocumentError(INLAY_REFUSED.thin);
      }
      const outcome = await inlayShown(
        nestingOf(workspace),
        workspace.history,
        answer,
        (look) => workspace.progress?.(look),
        (label, operations) => step(workspace, label, operations),
        input.nest ?? true,
      );
      if (outcome.kind === "cancelled") {
        throw new DocumentError(
          "The inlay ended before its result, as the drawing changed meanwhile, so nothing changed; make it again if the user still wants it.",
        );
      }
      const groups = answer.operations.flatMap((operation) =>
        operation.type === "add-group" && operation.group.inlay
          ? [{ id: operation.group.id, part: operation.group.inlay.part }]
          : [],
      );
      const gone = new Set(
        answer.operations.flatMap((operation) =>
          operation.type === "remove-object" ? [operation.id] : [],
        ),
      );
      const corners = inlayCorners(document, shapes, inlay);
      const { nested } = outcome;
      return {
        pockets: groups
          .filter((each) => each.part === "pocket")
          .map((each) => each.id),
        inserts: groups
          .filter((each) => each.part === "insert")
          .map((each) => each.id),
        plate: platesOf(document) + 1,
        plates: platesOf(workspace.history.document),
        kerf: { base: inlay.base.kerf, insert: inlay.insert.kerf },
        fit: inlay.fit,
        corners: {
          count: corners.count,
          deepest: corners.deepest,
          rounded: inlay.round && corners.count > 0,
        },
        skipped: shapes.filter((id) => !gone.has(id)),
        nested:
          nested === "stopped" || nested === null
            ? nested
            : { left: nested.left },
      };
    },
  }),
  tool({
    name: "crop_picture",
    title: "Crop a picture",
    description:
      "Cuts a picture, named by its id or name, to a part of it: x, y from its top left corner, and the width and the height of the part, all in mm of the picture as get_document gives its size; the part stays where it was on the artboard. With fill in place of them, the picture covers a whole area, such as the material, the plate or a shape, as large as it takes in its proportions, and what reaches beyond is cut off, at the end that keep doesn't name. What is cut off is gone: for a picture of the chat that is to be cut otherwise than it was, call replace_picture with its file and keep. An engraved picture is engraved again from the part. Returns the id and the box in mm, and with fill how much was cut off at which end.",
    input: {
      id: z.string(),
      x: mm("From the left edge of the picture").nonnegative().optional(),
      y: mm("From the top edge of the picture").nonnegative().optional(),
      width: mm("The width of the part").positive().optional(),
      height: mm("The height of the part").positive().optional(),
      fill: fillInput.optional(),
      keep: keepInput.optional(),
    },
    readOnly: false,
    run: async (workspace, { id, fill, keep, x, y, width, height }) => {
      const document = workspace.history.document;
      const picture = document.objects[objectId(document, id)] as DrawObject;
      if (picture.kind !== "image") {
        throw new DocumentError(
          `${picture.name} is no picture; only a picture is cropped.`,
        );
      }
      if (fill !== undefined) {
        const { operations, report } = await filledWith(
          workspace,
          picture.id,
          fillBox(workspace, fill),
          keep,
        );
        const after = step(workspace, `Crop ${picture.name}`, [...operations]);
        return {
          id: picture.id,
          ...boxAfter(after, [picture.id]),
          ...(report.cut ? { cut: report.cut } : {}),
        };
      }
      if (
        x === undefined ||
        y === undefined ||
        width === undefined ||
        height === undefined
      ) {
        throw new DocumentError(
          "Give the part that stays by x, y, width and height, or what the picture fills with fill.",
        );
      }
      const part = withinPicture(picture, { x, y, width, height });
      if (!part) {
        throw new DocumentError(
          `The part leaves less than 0.5 mm of ${picture.name}, which is ${picture.width} × ${picture.height} mm.`,
        );
      }
      await geometryStep(
        workspace,
        { kind: "crop", ids: [picture.id], area: part },
        `${picture.name} couldn't be cropped.`,
      );
      return {
        id: picture.id,
        ...boxAfter(workspace.history.document, [picture.id]),
      };
    },
  }),
  tool({
    name: "remove_background",
    title: "Remove a background",
    description: `Makes the background of a picture, named by its id or name, clear, here on the computer, without the picture model, its quota or an upload. method auto, the default, clears a plain background at once and has ISNet cut the subject of any other out, as of a photo; plain clears only the colour of its edge; subject has ISNet cut the subject out whatever the background, such as a product on a white table with its shadow, or a person before a wall. A picture whose background is clear already, as cut_out_object or ISNet left it, keeps it whatever the method: nothing is cut out again, and no step is made unless its clear rim goes. A plain background is the colour that most of its edge shares, white, near-uniform or any other, and everything of that colour within a tolerance that the edge reaches, from the edges inwards, so that the inside of a letter of that colour stays; the pixels along the line between them partly clear, so that the edge stays smooth. ISNet downloads once (${ISNET_MEGABYTES} MB) at its first use, as the bar above the canvas shows, then takes a second on the graphics card or some on the processor, and keeps the edge of the subject soft. upscale makes a picture of few pixels up to four times larger first, smoothly. The clear rim round what is left goes too, unless something goes by the frame of the picture, such as a print of the O1 or a hole that keeps its middle: what the picture shows stays exactly where it was, and its size and its middle are now those of what one sees. An engraved picture is engraved again. One step. Only where ISNet can't come, or the user asks for it, generate_pictures frees the subject with the picture model. Returns the id and its box in mm.`,
    input: {
      id: z.string(),
      tolerance: z
        .number()
        .min(BACKGROUND_LIMITS[0])
        .max(BACKGROUND_LIMITS[1])
        .optional()
        .describe(
          `How far a colour may lie from that of the background, as a share of the whole range; ${BACKGROUND_TOLERANCE} unless given`,
        ),
      upscale: z
        .number()
        .int()
        .min(1)
        .max(MOST_UPSCALE)
        .optional()
        .describe(
          "How many times larger the picture is made first; 1 unless given",
        ),
      method: z
        .enum(BACKGROUND_METHODS)
        .optional()
        .describe(
          "auto (the default): a plain background cleared, the subject of any other cut out by ISNet; plain: only the colour of the edge; subject: ISNet cuts the subject out",
        ),
    },
    readOnly: false,
    run: async (workspace, { id, tolerance, upscale, method }) => {
      const document = workspace.history.document;
      const picture = document.objects[objectId(document, id)] as DrawObject;
      if (picture.kind !== "image") {
        throw new DocumentError(
          `${picture.name} is no picture; only a picture has a background to remove.`,
        );
      }
      await geometryStep(
        workspace,
        {
          kind: "background",
          ids: [picture.id],
          tolerance: tolerance ?? BACKGROUND_TOLERANCE,
          upscale: upscale ?? 1,
          method: method ?? "auto",
        },
        method === "plain"
          ? `${picture.name} has no plain background to remove: its edge shows no one colour, or it is clear already; method subject has ISNet cut its subject out.`
          : `${picture.name} couldn't be read, so nothing of it was cut out.`,
      );
      return {
        id: picture.id,
        ...boxAfter(workspace.history.document, [picture.id]),
      };
    },
  }),
  tool({
    name: "cut_out_object",
    title: "Cut out the object at a point",
    description: `Cuts out the object at a point of a picture, named by its id or name, here on the computer, without the picture model, its quota or an upload: SAM (Segment Anything, as SlimSAM) finds the object at the point and makes the rest of the picture clear, so that one of several things on a photo stays, such as one cup of a table, one person of a group, or one flower of a bunch, where remove_background would keep them all. x and y are the point in mm on the artboard, as get_document gives positions: on the middle of the object, not its edge. part takes the whole object (the default), a part of it, or a detail, as SAM sees three sizes of what lies there. SAM downloads once (${SAM_MEGABYTES} MB) at its first use, as the bar above the canvas shows, then sees the picture in a few seconds. The clear rim round the object goes too, as remove_background says, and the object stays where it was. An engraved picture is engraved again. One step; the user's right click on a selected picture offers the same, Cut Out the Object Here. Returns the id and its box in mm.`,
    input: {
      id: z.string().describe("The id or the name of the picture"),
      x: mm("The point across, on the artboard"),
      y: mm("The point down, on the artboard"),
      part: z
        .enum(SAM_PARTS)
        .optional()
        .describe(
          "whole (the default), part or detail of what lies at the point",
        ),
    },
    readOnly: false,
    run: async (workspace, { id, x, y, part }) => {
      const document = workspace.history.document;
      const picture = document.objects[objectId(document, id)] as DrawObject;
      if (picture.kind !== "image") {
        throw new DocumentError(
          `${picture.name} is no picture; only an object of a picture is cut out.`,
        );
      }
      const point = pointOnPicture(picture, [x, y]);
      if (!point) {
        throw new DocumentError(
          `The point ${x}, ${y} mm lies outside ${picture.name}: give a point on the object, within the picture.`,
        );
      }
      await geometryStep(
        workspace,
        { kind: "object", ids: [picture.id], point, part: part ?? "whole" },
        `${picture.name} couldn't be read, so nothing of it was cut out.`,
      );
      return {
        id: picture.id,
        ...boxAfter(workspace.history.document, [picture.id]),
      };
    },
  }),
  tool({
    name: "draw_as_lines",
    title: "Draw a picture as lines",
    description: `Draws a picture, named by its id or name, again as clean black lines on white, in its place, here on the computer, without the picture model, its quota or an upload: the contours and the main lines of what it shows, as an artist draws them, by Informative Drawings, a model of line drawings, as for engraving a photo as a drawing, a colouring page, or before vectorize_picture with mode centerline. Its model downloads once (${LINES_MEGABYTES} MB) at its first use, as the bar above the canvas shows, then takes a moment on the graphics card or some seconds on the processor. A picture with its background cleared first, as by remove_background, gives lines of its subject alone. An engraved picture is engraved again. One step. Only where the model can't come, or the user asks for a drawing in another style, generate_pictures draws it with the picture model. Returns the id.`,
    input: {
      id: z.string().describe("The id or the name of the picture"),
    },
    readOnly: false,
    run: async (workspace, { id }) => {
      const document = workspace.history.document;
      const picture = document.objects[objectId(document, id)] as DrawObject;
      if (picture.kind !== "image") {
        throw new DocumentError(
          `${picture.name} is no picture; only a picture is drawn as lines.`,
        );
      }
      await geometryStep(
        workspace,
        { kind: "lines", ids: [picture.id] },
        `${picture.name} couldn't be read, so it wasn't drawn as lines.`,
      );
      return { id: picture.id };
    },
  }),
  tool({
    name: "read_text",
    title: "Read the text of a picture",
    description: `Reads the text of a picture, named by its id or name, here on the computer by Tesseract, without the picture model, its quota or an upload: each line, in German or English, with how sure Tesseract is of it from 0 to 100 and its box in mm on the canvas, such as of a photo of a sign, a scanned label or a sketch with words. Read a text so rather than by looking at the picture: it costs nothing and gives where each line lies. Its language data download once (${TEXT_MEGABYTES} MB) at its first use, as the bar above the canvas shows, then it takes a few seconds. place writes each line that it is sure of (${SURE_ENOUGH} or more) as a text in its place, its letters as large as fill the line's box, on the picture's layer right above it, in a font (Inter unless given), as one step; the picture stays, so that the texts can be checked against it, and hidden or removed after. Printed letters read well, handwriting and letters along a curve badly. Returns the text, its lines, and with place the ids of the texts written.`,
    input: {
      id: z.string().describe("The id or the name of the picture"),
      place: z
        .boolean()
        .optional()
        .describe(
          "Whether each line that Tesseract is sure of is written as a text in its place; false unless given",
        ),
      fontFamily,
    },
    readOnly: false,
    run: (workspace, args) => readPictureText(workspace, args),
  }),
  tool({
    name: "make_depth_map",
    title: "Make a depth map",
    description:
      'Makes a depth map of a picture, named by its id or name, for relief engraving in greys: a new picture in grey of how near each point is, near white and far black, so that the laser burns the far parts deepest; as large as the picture and in its place, right above it, engraved in grey and selected; the picture stays, no longer engraved. One step. method local, the default, estimates it here on the computer with Depth Anything V2 Small, which downloads once (27 MB) at the first depth map, then takes seconds. method picture-model has the picture model draw it instead, the one that generate_pictures uses ("über Claude" or "über Codex" means this): only where the user asks for it or is unhappy with the local one; it runs in the background for a minute or two and answers with a job at once (wait_for_pictures waits for it), then the depth map follows. Named a depth map, the call makes it again from its picture, in its place, such as with the picture model after a local one. invert makes near black and far white. Contrast, gamma and the lines per mm come from engrave_picture afterwards. Returns the id of the depth map, or the job.',
    input: {
      id: z.string(),
      method: z
        .enum(DEPTH_METHODS)
        .optional()
        .describe(
          "local here on the computer, the default; picture-model with the picture model of the chat, where the user asks for it",
        ),
      invert: z
        .boolean()
        .optional()
        .describe(
          "Near black and far white; false unless given, or as the depth map named was",
        ),
    },
    readOnly: false,
    run: async (workspace, { id, method, invert }) => {
      try {
        return await makeDepthMap(
          workspace,
          { id: objectId(workspace.history.document, id), method, invert },
          (label, operations) => step(workspace, label, operations),
        );
      } catch (error) {
        // Stopped by the user, who needs no word on why there is no depth map.
        if (whyEnded(workspace)) {
          workspace.showDepth?.(null);
        }
        throw error;
      }
    },
  }),
  tool({
    name: "upscale_picture",
    title: "Make a picture larger and sharp",
    description:
      "Makes a picture of the drawing, named by its id or name, larger and sharp, for a part that is larger than its pixels allow, as check_document or the inspector says of a picture that is too coarse: here on the computer with Real-ESRGAN, which downloads once (2.5 MB) at the first call and then takes about four minutes for a picture of 1024 × 1024, tile by tile, as the bar above the canvas shows; where it can't download, by Lanczos, which makes up no detail. The picture keeps its size in mm and is engraved again where it was engraved. One step. factor 2 to 4; as much as its size needs unless given. A picture that keeps 500 pixels per inch, as a generated one does, is refused: it is sharp already; bring_picture_to_500_ppi keeps a photo so, which suits engraving better than a factor. Returns the id, the factor and the method, model or local, with why where it is local.",
    input: {
      id: z.string(),
      factor: z
        .number()
        .int()
        .min(2)
        .max(4)
        .optional()
        .describe(
          "How many times larger; as much as its size needs unless given",
        ),
    },
    readOnly: false,
    run: (workspace, { id, factor }) =>
      upscalePicture(
        workspace,
        { id: objectId(workspace.history.document, id), factor },
        (label, operations) => {
          step(workspace, label, operations);
        },
      ),
  }),
  tool({
    name: "bring_picture_to_500_ppi",
    title: "Bring a picture to 500 PPI",
    description:
      "Keeps a picture of the drawing, named by its id or name, at 500 pixels per inch of its size from now on, as a generated picture is from the start, so that the same engraving settings give the same result at every size: its pixels as they are now, before an engraving, become what it is made from, and Promptline makes it again from them whenever its size changes. For a photo or a scan that the user placed, which keeps its own pixels otherwise, as the inspector's Bring to 500 PPI does; only where the user asks. In the background, as the bar above the canvas shows: Lanczos makes it 500 PPI in a moment, and where it grew, Real-ESRGAN makes it sharp after; an export waits for the first. One step, none for a picture that keeps 500 PPI already. Returns the id, its pixels per inch now, whether it keeps 500, and its state: making while it is being brought to 500 PPI, sharpening while the model makes it sharp.",
    input: { id: z.string() },
    readOnly: false,
    run: (workspace, { id }) => {
      const document = workspace.history.document;
      const found = objectId(document, id);
      const edit = keepAtPpiEdit(document, found);
      if (!edit && document.objects[found]?.kind !== "image") {
        throw new DocumentError(
          `${(document.objects[found] as DrawObject).name} is no picture: name a picture of the drawing by its id or name.`,
        );
      }
      if (edit) {
        step(workspace, edit.label, edit.operations);
      }
      const picture = workspace.history.document.objects[found] as Picture;
      const state = workspace.ppi?.state(found) ?? null;
      return {
        id: found,
        ppi: picturePpi(picture).now,
        kept: true,
        ...(state ? { state } : {}),
      };
    },
  }),
];

export const ENGRAVE_TOOLS: readonly Tool[] = [
  tool({
    name: "engrave_picture",
    title: "Engrave a picture in raster",
    description:
      "Prepares a picture (PNG or JPEG), named by its id or name, for raster engraving: in grey, or in dots of black and white by error diffusion (floyd-steinberg; atkinson, which keeps light parts light; jarvis and stucki, calmer in even greys), by an ordered pattern, in round dots of a halftone whose spacing cell (0.2 to 5 mm, 0.6 unless given) sets, or at a threshold, at linesPerMm lines per mm (1 to 50), else those of the machine of the artboard (list_machines), else 10. The adjustments stay on the picture, which keeps itself as it came: the numbers given change those it has, a new mode keeps them, reset takes brightness, contrast, gamma and sharpen back to neutral first. optimize sets what suits most pictures for a laser at once — the dots of Floyd and Steinberg, the greys stretched to their whole range, sharpened, a little harder and lighter in the middle, swapped for a dark material — which the numbers given then change: levels stretches the greys, sharpen (0 to 3) brings out edges and details, contrast and brightness (-100 to 100), gamma (0.1 to 10, above 1 lighter middle greys), invert for a dark material. What is clear in the picture, as the background of a cut-out, stays unburnt with all of them. compare_engraving shows the methods side by side first. The picture then shows what the laser burns, and the SVG takes it so. none puts the picture back as it came. For the cut line around a sticker, add_contour traces what the picture shows. Returns the raster it has now.",
    input: {
      id: z.string(),
      mode: z.enum([...RASTER_MODES, "none"]).optional(),
      optimize: z
        .enum(["light", "dark"])
        .optional()
        .describe("Sets what suits a laser on a light or a dark material"),
      reset: z
        .boolean()
        .optional()
        .describe(
          "Takes brightness, contrast, gamma and sharpen back to neutral before the numbers given",
        ),
      levels: z.boolean().optional(),
      sharpen: z.number().min(0).max(3).optional(),
      contrast: z.number().min(-100).max(100).optional(),
      brightness: z.number().min(-100).max(100).optional(),
      gamma: z.number().min(0.1).max(10).optional(),
      invert: z.boolean().optional(),
      threshold: z
        .number()
        .min(0)
        .max(255)
        .optional()
        .describe(
          "For the mode threshold: the grey from 0 (black) to 255 (white) under which a dot is black",
        ),
      cell: z
        .number()
        .min(0.2)
        .max(5)
        .optional()
        .describe(
          "For the mode halftone: how far apart its round dots are, in mm",
        ),
      linesPerMm: z
        .number()
        .min(1)
        .max(50)
        .optional()
        .describe(
          "The lines per mm, as the machine engraves them; those of the machine of the artboard otherwise",
        ),
    },
    readOnly: false,
    run: async (workspace, { id, mode, optimize, reset, ...numbers }) => {
      const document = workspace.history.document;
      const picture = document.objects[objectId(document, id)] as DrawObject;
      if (picture.kind !== "image") {
        throw new DocumentError(
          `${picture.name} is no picture; only a picture is engraved in raster.`,
        );
      }
      // What it has, which optimize sets anew at the lines it had, and reset takes back.
      const before = picture.raster;
      const kept: Partial<Raster> = optimize
        ? {
            ...engravingRaster(optimize),
            ...(before?.linesPerMm ? { linesPerMm: before.linesPerMm } : {}),
          }
        : (before ?? {});
      const raster: Raster | null =
        mode === "none"
          ? null
          : {
              ...(reset && kept.mode ? unadjusted(kept as Raster) : kept),
              ...Object.fromEntries(
                Object.entries(numbers).filter(
                  ([, value]) => value !== undefined,
                ),
              ),
              mode: mode ?? kept.mode ?? "floyd-steinberg",
            };
      await geometryStep(
        workspace,
        { kind: "engrave", ids: [picture.id], raster },
        `Nothing would change: ${picture.name} shows its picture as it came already.`,
      );
      return {
        id: picture.id,
        mode: raster?.mode ?? "none",
        ...(raster ? { raster } : {}),
      };
    },
  }),
  tool({
    name: "compare_engraving",
    title: "Compare the raster methods",
    description:
      "Shows how a picture, named by its id or name, engraves in each raster method, as small previews side by side in the colours of the drawing's material: grey, floyd-steinberg, jarvis, stucki, atkinson, threshold, halftone and ordered, or the modes given, at the lines per mm it is engraved at, with the adjustments it has, else those that optimize sets. view whole (the default) shows all of it as it looks from a step back; detail its middle at the real dots, one pixel each. size is the longer side of each preview in pixels, 64 to 512, 256 unless given. The window shows them in its sheet Compare as they come, where the user picks one with a click: show them and let the user pick unless they told you to choose; engrave_picture with that mode applies it and keeps the adjustments. Changes nothing.",
    input: {
      id: z.string(),
      modes: z
        .array(z.enum(RASTER_MODES))
        .min(1)
        .max(RASTER_MODES.length)
        .optional(),
      view: z.enum(COMPARE_VIEWS).optional(),
      size: z
        .number()
        .int()
        .min(PREVIEW_SIZES[0])
        .max(PREVIEW_SIZES[1])
        .optional(),
    },
    readOnly: true,
    run: async (workspace, { id, modes, view, size }) => {
      await settledPictures(workspace);
      const document = workspace.history.document;
      const picture = document.objects[objectId(document, id)] as DrawObject;
      if (picture.kind !== "image") {
        throw new DocumentError(
          `${picture.name} is no picture; only a picture is engraved in raster.`,
        );
      }
      if (!workspace.compare) {
        throw new DocumentError(
          "This takes the window of Promptline, which engraves the picture.",
        );
      }
      const asked = [...new Set(modes ?? COMPARE_MODES)];
      const answer = await workspace.compare(
        {
          id: picture.id,
          modes: asked,
          view: view ?? "whole",
          size: size ?? PREVIEW_SIZE,
        },
        document,
      );
      if ("unavailable" in answer) {
        throw new DocumentError(
          `The methods can't be compared: ${answer.unavailable}.`,
        );
      }
      const [first, ...rest] = answer.previews;
      if (!first) {
        throw new DocumentError(
          "The methods can't be compared: the window stopped before the first, as another comparison began.",
        );
      }
      const mm = (value: number) => Math.round(value * 10) / 10;
      const { mode: _mode, ...adjustments } = answer.raster;
      return {
        image: first.png,
        more: rest.map((each) => ({ image: each.png })),
        text:
          `${picture.name} engraved at ${answer.lines} lines per mm, ${view === "detail" ? "its middle at the real dots" : "whole"}, in this order: ${answer.previews.map((each, at) => `${at + 1} ${each.mode}`).join(", ")}; ${Object.keys(adjustments).length > 0 ? `with ${JSON.stringify(adjustments)}` : "as it came"}` +
          (answer.whole
            ? "."
            : `, of its middle ${mm(answer.area.width)} × ${mm(answer.area.height)} mm, as it is large.`) +
          " The window shows them in its sheet Compare, where the user picks one; engrave_picture with that mode applies it.",
      } satisfies ToolImage;
    },
  }),
];
