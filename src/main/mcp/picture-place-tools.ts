/**
 * The tools that bring a picture into the drawing: as paths, as a sticker, on a part or as
 * it is.
 */

import { z } from "zod";
import { BACKGROUND_TOLERANCE } from "../../shared/document/background.ts";
import { placeOnPart } from "../../shared/document/clip.ts";
import { engravingRaster, type Raster } from "../../shared/document/dither.ts";
import type { Keep } from "../../shared/document/fill-box.ts";
import type { Transaction } from "../../shared/document/history.ts";
import {
  type PictureSize,
  pictureMm,
  pictureSize,
} from "../../shared/document/image.ts";
import { TRACED_WHATS } from "../../shared/document/ink.ts";
import { boxOfIds, boxReport } from "../../shared/document/measure.ts";
import {
  type Document,
  DocumentError,
  type DrawObject,
  type Generated,
  type Layer,
  type Picture,
} from "../../shared/document/model.ts";
import { applyAll, type Operation } from "../../shared/document/operations.ts";
import { plateOf } from "../../shared/document/plates.ts";
import { asItCame } from "../../shared/document/ppi.ts";
import { REGISTRATION_LAYERS } from "../../shared/document/print-cut.ts";
import type { Bounds } from "../../shared/document/region.ts";
import { reshapeEdit } from "../../shared/document/scale.ts";
import {
  drawnSize,
  VECTOR_WORKS,
  VECTORIZE_MODES,
} from "../../shared/document/vectorize.ts";
import { placedUrl, type ToPlace, withoutRim } from "../without-rim.ts";
import { stillAsRead, whyEnded } from "./asked.ts";
import {
  type Filled,
  fillBox,
  filledWith,
  fillInput,
  keepInput,
} from "./picture-fill.ts";
import {
  bleedInput,
  chatPicture,
  DARK_BELOW,
  drawingPicture,
  exactReport,
  freePictureName,
  holesInput,
  noHandDrawnOutline,
  noUnchosenPicture,
  pictureOperations,
  SPECKS,
  saidPicture,
  shapeNamed,
  stairsWarning,
} from "./picture-help.ts";
import { recording } from "./run-tools.ts";
import {
  checkFreeName,
  geometryStep,
  mm,
  objectId,
  step,
  then,
} from "./tool-help.ts";
import { type Tool, tool, type Workspace } from "./workspace.ts";

/**
 * Puts a picture of the chat in place of a picture of the drawing, as replace_picture
 * does, for the tools that make the new one themselves, such as sticker_from_picture.
 */
async function replacePicture(
  workspace: Workspace,
  id: string,
  file: string,
  keep?: Keep,
): Promise<{
  id: string;
  width: number;
  height: number;
  cut?: Filled["report"]["cut"];
  engraved?: string;
}> {
  const document = workspace.history.document;
  const picture = document.objects[objectId(document, id)] as DrawObject;
  if (picture.kind !== "image") {
    throw new DocumentError(
      `${picture.name} is no picture; only a picture is replaced.`,
    );
  }
  if (picture.clip) {
    throw new DocumentError(
      `${picture.name} is cut to the outline of ${picture.clip}: put the new picture on with put_picture_on_part, part ${picture.clip}, which lays it over the part and cuts it to the outline again.`,
    );
  }
  const next = chatPicture(workspace, file);
  // As wide as the old one is what the new one shows, without its clear rim.
  const generated = workspace.origin?.(file);
  const shown = await withoutRim(workspace.work, document, next.bytes, {
    ...picture,
    ...(generated ? { generated } : {}),
  });
  const natural = pictureMm(pictureSize(shown.bytes) as PictureSize);
  const height = (picture.width * natural.height) / natural.width;
  // The new picture as it came: the engraving of the old one would stay otherwise.
  const replace: Extract<Operation, { type: "update-object" }> = {
    type: "update-object",
    id: picture.id,
    patch: {
      src: placedUrl(shown, next.url),
      height,
      original: undefined,
      raster: undefined,
      // Only a picture made for it goes round a cup in the place of another.
      ...(picture.wraps || generated?.wraps ? { wraps: generated?.wraps } : {}),
    },
  };
  // The whole area of the old one, cut anew at the end that the user says.
  const { operations, report } = keep
    ? await filledWith(
        workspace,
        picture.id,
        boxOfIds(document, [picture.id]) as Bounds,
        keep,
        [replace],
      )
    : { operations: [replace], report: { width: picture.width, height } };
  const engraving = picture.raster
    ? await engravedAnew(workspace, document, operations, picture)
    : [];
  stillAsRead(workspace, document, [picture.id]);
  step(workspace, `Replace the picture of ${picture.name}`, [
    ...operations,
    ...engraving,
  ]);
  return {
    id: picture.id,
    ...report,
    ...(picture.raster ? { engraved: picture.raster.mode } : {}),
  };
}

/** The operations that engrave a picture just replaced as the old one was, by the window. */
async function engravedAnew(
  workspace: Workspace,
  document: Document,
  operations: readonly Operation[],
  { id, raster }: Picture,
): Promise<readonly Operation[]> {
  if (!workspace.geometry) {
    throw new DocumentError(
      "The picture is engraved; engraving the new one takes the window of Promptline.",
    );
  }
  const answer = await workspace.geometry(
    { kind: "engrave", ids: [id], raster: raster as Raster },
    applyAll(document, [...operations]).document,
  );
  if (answer && "unavailable" in answer) {
    throw new DocumentError(
      `The new picture can't be engraved: ${answer.unavailable}.`,
    );
  }
  return answer?.operations ?? [];
}

/**
 * The subject of a picture cut out here on the computer by ISNet, as one black
 * silhouette on white where asked, as one step: true, or why not, as words for the agent.
 */
async function cutHere(
  workspace: Workspace,
  picture: Picture,
  silhouette: boolean,
): Promise<true | string> {
  try {
    await geometryStep(
      workspace,
      {
        kind: "background",
        ids: [picture.id],
        tolerance: BACKGROUND_TOLERANCE,
        upscale: 1,
        method: "subject",
        ...(silhouette ? { silhouette } : {}),
      },
      `${picture.name} couldn't be read, so nothing of it was cut out.`,
    );
    return true;
  } catch (error) {
    // A call that ended is no reason to ask the picture model in its place.
    if (error instanceof DocumentError && whyEnded(workspace) === null) {
      return error.message;
    }
    throw error;
  }
}

/**
 * A picture drawn again as clean lines in its place, here by the model of line
 * drawings: true, or why not, as words for the agent.
 */
async function drawHere(
  workspace: Workspace,
  picture: Picture,
): Promise<true | string> {
  try {
    await geometryStep(
      workspace,
      { kind: "lines", ids: [picture.id] },
      `${picture.name} couldn't be read, so it wasn't drawn as lines.`,
    );
    return true;
  } catch (error) {
    // A call that ended is no reason to ask the picture model in its place.
    if (error instanceof DocumentError && whyEnded(workspace) === null) {
      return error.message;
    }
    throw error;
  }
}

export const TRACE_TOOLS: readonly Tool[] = [
  tool({
    name: "vectorize_picture",
    title: "Vectorize a picture for the laser",
    description: `Makes a picture (PNG or JPEG), by its id or name, into a drawing for the laser: with mode outline, its shapes as smooth Bézier curves with their holes, traced between the pixels: filled, on the first layer that engraves vectors, or with work cut as lines on the first that cuts (a new one where there is none). What is traced follows from how the picture looks: what is dark of line art, or the whole shape of a sign, a silhouette or a letter of one colour on a clear or plain background, light wood too, whose round and straight edges then come out exact, a ring that the picture drew oval as true circles, while letters keep their own curves; what and exact say otherwise. Leave threshold and smoothness out unless the result asks for them: a threshold near white traces the halo around a shape. A design that the user sent finished is traced with this tool and stays as it is, never built again with a font or shapes; where the name in it is to change, mark_name and change_name do that; with mode centerline, the middle lines of its dark strokes as single lines on a layer that scores, its dots, as of an ä, as small circles, for line art. With prepare, the picture is first made clean black on white, in place of the picture, which suits photos: silhouette, one solid black silhouette of its subject, by ISNet; line-art, a clean black line drawing, by the model of line drawings: both here on the computer in seconds, by the picture model only where they can't come. The picture goes unless keepPicture. With width, height or diameter, the drawing takes that size from its top left corner, by its outline, the diameter that of its round part, such as the outer diameter of a bauble without its hanger; else that of the picture. With saveSvg, the user chooses where the drawing is saved as an SVG file too. Returns the id of the drawing, what was traced, the edges made exact, how many shapes and points it has, and its box in mm.`,
    input: {
      id: z.string().describe("The id or the name of the picture"),
      mode: z
        .enum(VECTORIZE_MODES)
        .optional()
        .describe("outline (the default) or centerline"),
      work: z
        .enum(VECTOR_WORKS)
        .optional()
        .describe("What the outlines are for: engrave unless given, or cut"),
      what: z
        .enum(TRACED_WHATS)
        .optional()
        .describe(
          "What is traced: dark, shape, or auto as the picture looks, unless given",
        ),
      exact: z
        .boolean()
        .optional()
        .describe(
          "Whether round and straight edges come out exact; true for a shape and false for what is dark unless given",
        ),
      prepare: z
        .enum(["none", "line-art", "silhouette"])
        .optional()
        .describe(
          "How the picture is prepared first, none unless given: silhouette by ISNet, line-art by the model of line drawings, both here on the computer",
        ),
      threshold: z
        .number()
        .int()
        .min(1)
        .max(254)
        .optional()
        .describe(DARK_BELOW),
      specks: SPECKS,
      smoothness: z
        .enum(["fine", "medium", "strong"])
        .optional()
        .describe(
          "How smooth the curves are; finer keeps more detail; strong for a shape and medium for what is dark unless given",
        ),
      keepPicture: z
        .boolean()
        .optional()
        .describe("Whether the picture stays, false unless given"),
      width: mm("The width of the drawing").positive().optional(),
      height: mm("The height of the drawing").positive().optional(),
      diameter: mm("The diameter of the round part of the drawing")
        .positive()
        .optional(),
      saveSvg: z
        .boolean()
        .optional()
        .describe("Whether the user saves the drawing as an SVG file too"),
    },
    readOnly: false,
    run: async (
      workspace,
      {
        id,
        mode,
        work,
        what,
        exact,
        prepare,
        threshold,
        specks,
        smoothness,
        keepPicture,
        saveSvg,
        width,
        height,
        diameter,
      },
    ) => {
      const document = workspace.history.document;
      const picture = document.objects[objectId(document, id)] as DrawObject;
      if (picture.kind !== "image") {
        throw new DocumentError(
          `${picture.name} is no picture; only a picture is vectorized.`,
        );
      }
      const sized = width ?? height ?? diameter;
      if (diameter !== undefined && (width ?? height) !== undefined) {
        throw new DocumentError(
          "Give a width or a height (or both), or a diameter.",
        );
      }
      // A silhouette here on the computer by ISNet, a line drawing by the model of line
      // drawings; by the picture model where they can't come, and why not where no
      // picture model is there either. Nothing to prepare is prepared already.
      const local =
        prepare === "silhouette"
          ? await cutHere(workspace, picture, true)
          : prepare === "line-art"
            ? await drawHere(workspace, picture)
            : true;
      if (local !== true) {
        if (!workspace.generate) {
          throw new DocumentError(local);
        }
        const made = await workspace.generate(
          prepare === "silhouette"
            ? "Turn the main subject of this picture into one solid pure black silhouette on a plain pure white background: no inner detail, no grey, no shadow, nothing else around it."
            : "Turn this picture into clean black line art on a plain pure white background, as for a laser: bold even strokes, closed outlines, no shading, no grey, no hatching, no background, its subject and proportions unchanged.",
          1,
          [asItCame(picture)],
        );
        if ("why" in made || !made.files[0]) {
          throw new DocumentError(
            `The picture model prepared no picture: ${"why" in made ? made.why : "none came"}`,
          );
        }
        await replacePicture(workspace, picture.id, made.files[0]);
      }
      const { added, traced } = await geometryStep(
        workspace,
        {
          kind: "vectorize",
          ids: [picture.id],
          mode: mode ?? "outline",
          work,
          what,
          exact,
          threshold: threshold ?? null,
          ...(specks === undefined ? {} : { speck: specks }),
          smoothness: smoothness ?? null,
          keepPicture: keepPicture ?? false,
        },
        `Nothing in ${picture.name} is dark enough to vectorize; try a higher threshold.`,
        // The size asked for, in the same step, from the top left corner.
        sized === undefined
          ? undefined
          : (after, made) =>
              reshapeEdit(after, made, {
                width,
                height,
                diameter,
                about: "top-left",
              }).operations,
      );
      const drawing = added[0] as string;
      const saved =
        saveSvg && workspace.saveSvg
          ? await workspace.saveSvg([drawing])
          : undefined;
      const box = boxOfIds(workspace.history.document, [drawing]) as Bounds;
      const { d } = workspace.history.document.objects[
        drawing
      ] as DrawObject & {
        kind: "path";
      };
      const warning = await stairsWarning(workspace, picture, added);
      return {
        id: drawing,
        ...(traced ? { traced: traced.what } : {}),
        ...(traced?.exact ? { exact: exactReport(traced.exact) } : {}),
        ...drawnSize(d),
        ...(warning ? { warning } : {}),
        ...(prepare && prepare !== "none"
          ? {
              prepared: prepare,
              preparedBy:
                local !== true
                  ? "picture model"
                  : prepare === "silhouette"
                    ? "ISNet"
                    : "model of line drawings",
            }
          : {}),
        box: boxReport(box),
        ...(saved === undefined ? {} : { svgSaved: saved }),
      };
    },
  }),
  tool({
    name: "replace_picture",
    title: "Replace a picture",
    description:
      "Puts a picture of the chat, such as one that generate_pictures made, in place of a picture of the drawing, by its id or name: as wide as it was and as high as the new one's proportions ask, without its clear rim, at the same place; where the old one was engraved in raster, the new one is engraved anew in the same mode and with the same adjustments, never with the dots of the old picture. With keep, it covers exactly the area of the old one instead, and what reaches beyond is cut off at the other end: so a picture that was cropped, whose rest is gone, is cut anew in one call with its own file, as for 'cut it at the top, not at the bottom' with keep bottom. The step shows before and after in the chat like any other. Of the new pictures of a slideshow, only the one that the user chose with Use This One goes in, unless the user named one in the chat, whose words said then gives; else the call is refused. Returns the size in mm, and engraved with the mode where it is engraved.",
    input: {
      id: z.string().describe("The id or the name of the picture to replace"),
      file: z
        .string()
        .min(1)
        .describe("The path of the new picture, as the chat names it"),
      keep: keepInput.optional(),
      said: saidPicture,
    },
    readOnly: false,
    run: async (workspace, { id, file, keep, said }) => {
      noUnchosenPicture(workspace, file, said);
      return replacePicture(workspace, id, file, keep);
    },
  }),
];

export const stickerFromPicture = (tools: () => readonly Tool[]) =>
  tool({
    name: "sticker_from_picture",
    title: "Make a sticker of a picture",
    description:
      'Makes a sticker of a picture of the drawing in one step, for "make a sticker of this photo": with style photo, the default, ISNet cuts its subject out here on the computer, in seconds, without the picture model (which frees it onto white only where ISNet can\'t come); with style cartoon, the picture model redraws its subject as a cartoon on white, which takes a minute or two, and the result takes the place of the picture; then it is printed, its contour at the distance is cut (with holes, around its holes too, as make_sticker does), its print bleeds beyond the cut (bleed, 1 mm unless given), and registration marks come to the corners unless there are some or marks is false. Where neither can, the picture stays as it is and gets its contour. Returns whether the background went and by what (ISNet or the picture model), the contours and the marks.',
    input: {
      id: z.string().describe("The id or the name of the picture"),
      style: z
        .enum(["photo", "cartoon"])
        .optional()
        .describe("The subject as it is, or as a cartoon with clear outlines"),
      distance: mm("How far outside the cut runs, 2 unless given")
        .positive()
        .optional(),
      marks: z
        .boolean()
        .optional()
        .describe("Whether registration marks are added, true unless given"),
      holes: holesInput,
      bleed: bleedInput,
    },
    readOnly: false,
    run: async (outer, { id, style, distance, marks, holes, bleed }) => {
      // The picture cut out, the sticker and its marks, each a step of its tool, are one.
      const made: Transaction[] = [];
      const { history } = outer;
      const workspace = { ...outer, history: recording(history, made) };
      const document = history.document;
      const picture = document.objects[objectId(document, id)] as DrawObject;
      if (picture.kind !== "image") {
        throw new DocumentError(
          `${picture.name} is no picture; a sticker is made of a picture.`,
        );
      }
      const toolOf = (name: string) =>
        tools().find((each) => each.name === name) as Tool;
      // The subject alone, which the contour then follows: cut out here by ISNet, or
      // on plain white by the picture model, as a cartoon always.
      let freed: boolean | string =
        style === "cartoon" ? false : await cutHere(workspace, picture, false);
      const by = freed === true ? "ISNet" : "picture model";
      if (freed !== true && workspace.generate) {
        const drawn = await workspace.generate(
          style === "cartoon"
            ? "Turn the main subject of this picture into a clean cartoon with clear dark outlines and flat colours, on a plain pure white background, nothing else around it, no shadow."
            : "Cut out the main subject of this picture and put it on a plain pure white background, nothing else around it, no shadow, its look unchanged.",
          1,
          [asItCame(picture)],
        );
        if ("files" in drawn && drawn.files[0]) {
          await replacePicture(workspace, picture.id, drawn.files[0]);
          freed = true;
        } else if ("why" in drawn) {
          freed = drawn.why;
        }
      }
      const cut = (await toolOf("make_sticker").run(workspace, {
        ids: [picture.id],
        ...(distance === undefined ? {} : { distance }),
        ...(holes === undefined ? {} : { holes }),
        ...(bleed === undefined ? {} : { bleed }),
      } as never)) as { contours: string[] };
      // Registration marks, where there are none yet.
      const marked = workspace.history.document.layers.some(
        (layer) =>
          REGISTRATION_LAYERS.includes(layer.name) && layer.objects.length > 0,
      );
      if (marks !== false && !marked) {
        // On the plate of the sticker, whichever the window shows.
        toolOf("add_registration_marks").run(workspace, {
          plate: plateOf(workspace.history.document, picture.id) + 1,
        } as never);
      }
      history.merge(made, `Make a sticker of ${picture.name}`);
      workspace.changed(history.document);
      return {
        background: freed === true ? "removed" : "kept",
        ...(freed === true ? { by } : {}),
        ...(typeof freed === "string" ? { why: freed } : {}),
        contours: cut.contours,
        marks: marks !== false,
      };
    },
  });

export const PICTURE_PLACE_TOOLS: readonly Tool[] = [
  tool({
    name: "put_picture_on_part",
    title: "Put a picture on a part",
    description:
      "Lays a picture onto a part and cuts it to the part's outline, in one step: it covers the part edge to edge, and nothing of it reaches the parts beside it, clear outside the outline and in its holes, in the window, on the phone and in the files for xTool Studio. The picture is a picture of the chat by its path, such as one that generate_pictures drew from a picture of the part, or a picture of the drawing by its id or name. The part is a part of list_parts by its id or name, or any closed shape by its id or name, such as a rectangle, an ellipse, a closed path or a group of them. A picture that generate_pictures drew from a picture of this part lies exactly where the part was in it; any other covers the part and a margin round it, in its own proportions, in the middle. With keep_place, a picture of the drawing stays where it is and is only cut. Of the new pictures of a slideshow, only the one that the user chose with Use This One goes on, unless the user named one in the chat, whose words said then gives; else the call is refused. Unless engrave is false, Promptline engraves it in dots, optimized as engrave_picture with optimize does, which xTool Studio takes as they are, so that the laser burns nothing outside the outline; an engraved picture keeps its engraving. Leave engrave false for a print of the O1, which prints nothing where the picture is clear. A picture that generate_pictures made keeps 500 pixels per inch of its size on the part. Returns the id of the picture, its layer, the part, whether it lay over the frame that it was drawn in, its place and size in mm and how it is engraved.",
    input: {
      picture: z
        .string()
        .min(1)
        .describe(
          "The path of a picture of the chat, or the id or the name of a picture of the drawing",
        ),
      part: z
        .string()
        .min(1)
        .describe(
          "The id or the name of a part of list_parts, or of a closed shape or a group",
        ),
      keep_place: z
        .boolean()
        .optional()
        .describe(
          "Whether a picture of the drawing stays where it is and is only cut, false unless given",
        ),
      engrave: z
        .boolean()
        .optional()
        .describe(
          "Whether Promptline engraves it in dots, true unless given; false for a print",
        ),
      name: z
        .string()
        .optional()
        .describe("The name of a new picture of the chat on the drawing"),
      said: saidPicture,
    },
    readOnly: false,
    run: async (
      workspace,
      { picture, part, keep_place, engrave, name, said },
    ) => {
      const document = workspace.history.document;
      const shape = shapeNamed(document, part);
      if (!shape) {
        throw new DocumentError(
          `There is no part or shape ${part}: list_parts names the parts by their ids.`,
        );
      }
      noHandDrawnOutline(document, shape.objects);
      if (!workspace.geometry) {
        throw new DocumentError(
          "This takes the window of Promptline, which cuts the picture.",
        );
      }
      const drawn = drawingPicture(document, picture);
      if (keep_place && !drawn) {
        throw new DocumentError(
          "keep_place keeps a picture of the drawing where it is; a picture of the chat has no place yet.",
        );
      }
      const operations: Operation[] = [];
      let id: string;
      let generated: Generated | undefined;
      let ratio: number;
      let pictureName: string;
      if (drawn) {
        id = drawn.id;
        generated = drawn.generated;
        ratio = drawn.width / drawn.height;
        pictureName = drawn.name;
      } else {
        const chat = chatPicture(workspace, picture);
        noUnchosenPicture(workspace, picture, said);
        const natural = pictureMm(pictureSize(chat.bytes) as PictureSize);
        generated = workspace.origin?.(picture);
        ratio = natural.width / natural.height;
        pictureName = name ?? freePictureName(document);
        checkFreeName(document, pictureName, "");
        const placed = pictureOperations(workspace, document, {
          name: pictureName,
          x: 0,
          y: 0,
          width: natural.width,
          height: natural.height,
          src: chat.url,
          generated,
        });
        id = placed.id;
        operations.push(...placed.operations);
      }
      const place = keep_place
        ? null
        : placeOnPart(shape, ratio, generated?.frame);
      if (place) {
        operations.push({
          type: "update-object",
          id,
          patch: {
            transform: [1, 0, 0, 1, place.x, place.y],
            width: place.width,
            height: place.height,
          },
        });
      }
      // Engraved by Promptline unless it is or the call says not, so that the cut
      // engraving goes to xTool Studio dot by dot.
      const raster =
        drawn?.raster ?? (engrave === false ? undefined : engravingRaster());
      if (raster && !drawn?.raster) {
        operations.push({ type: "update-object", id, patch: { raster } });
      }
      const asked = applyAll(document, operations).document;
      const answer = await workspace.geometry(
        {
          kind: "clip",
          ids: [id],
          loops: shape.loops,
          part: shape.part,
          name: shape.name,
        },
        asked,
      );
      stillAsRead(workspace, document, [id, ...shape.objects]);
      if (answer && "unavailable" in answer) {
        throw new DocumentError(
          `The picture can't be cut: ${answer.unavailable}.`,
        );
      }
      if (!answer) {
        throw new DocumentError(
          `Nothing of ${pictureName} lies on ${shape.name}, so nothing of it would be left: leave keep_place out to lay it over the part.`,
        );
      }
      const after = step(
        workspace,
        place ? `Put ${pictureName} on ${shape.name}` : answer.label,
        [...operations, ...answer.operations],
      );
      const made = after.objects[id] as Picture;
      const [, , , , x, y] = made.transform;
      return {
        id,
        layer: (after.layers.find((each) => each.objects.includes(id)) as Layer)
          .id,
        part: shape.part,
        framed: place?.framed ?? false,
        x,
        y,
        width: made.width,
        height: made.height,
        engraved: made.raster?.mode ?? "none",
      };
    },
  }),
  tool({
    name: "add_picture",
    title: "Place a picture",
    description:
      "Places a picture (PNG, JPEG or WebP, which comes as a PNG or a JPEG) that the user sent with a message of the chat, by the path that the message names, with its top left corner at x, y. Given a width or a height alone, the other follows its proportions; given neither, it has the size of its density. For a print or an engraving over a whole area, such as 'print this over the whole canvas', give fill in place of x, y and the size, with 'material' for the piece on the bed: the picture covers it and what reaches beyond is cut off, at the end that keep doesn't name, which cut then says. The clear rim round what a PNG shows is cut off as it is placed, which rim then says, so that its place and its size are those of what one sees; keep_rim leaves it. It comes onto a new layer for raster engraving, named after it, or onto the layer given. Only the pictures of the chat can be placed, and of the new pictures of a slideshow only the one that the user chose with Use This One, unless the user named one in the chat, whose words said then gives; else the call is refused. A picture that generate_pictures made keeps 500 pixels per inch of its size, brought there in the background and again whenever its size changes, from the picture as it came; one that the user sent keeps its own pixels. Returns its id, its layer and its size in mm.",
    input: {
      file: z
        .string()
        .min(1)
        .describe(
          "The path of the picture, as the message of the chat names it",
        ),
      x: mm("The left edge").optional(),
      y: mm("The top edge").optional(),
      width: mm("The width").positive().optional(),
      height: mm("The height").positive().optional(),
      fill: fillInput.optional(),
      keep: keepInput.optional(),
      name: z.string().optional(),
      layer: z.string().optional().describe("The id or the name of the layer"),
      keep_rim: z
        .boolean()
        .optional()
        .describe(
          "Whether the clear rim stays, false unless given: only where the frame of the picture means something, as of pictures that lie on each other by it",
        ),
      said: saidPicture,
    },
    readOnly: false,
    run: (workspace, args) => {
      if (!workspace.attachment) {
        throw new DocumentError(
          "This client can place no pictures: only the chat of Promptline sends them.",
        );
      }
      // First what the file is: a PDF goes to import_pdf, whatever its place.
      const picture = chatPicture(workspace, args.file);
      const { x, y, fill } = args;
      if (fill === undefined && (x === undefined || y === undefined)) {
        throw new DocumentError(
          "Give the place by x and y, or what the picture fills with fill.",
        );
      }
      const area = fill === undefined ? null : fillBox(workspace, fill);
      // A generated picture keeps its prompt and its provider.
      const generated = workspace.origin?.(args.file);
      if (generated?.frame) {
        throw new DocumentError(
          `This picture was drawn from a picture of the part ${generated.frame.part}, to lie on it: put it on with put_picture_on_part, which lays it exactly over the part and cuts it to its outline, so that nothing of it reaches the parts beside it.`,
        );
      }
      noUnchosenPicture(workspace, args.file, args.said);
      const own = (args.file.split(/[\\/]/).pop() as string).replace(
        /\.(png|jpe?g|webp)$/i,
        "",
      );
      const name = args.name ?? own;
      checkFreeName(workspace.history.document, name, "");
      const place = (shown: ToPlace) => {
        const document = workspace.history.document;
        // The size of its density, or the one given, in its proportions.
        const natural = pictureMm(pictureSize(shown.bytes) as PictureSize);
        const width =
          args.width ??
          (args.height === undefined
            ? natural.width
            : (args.height * natural.width) / natural.height);
        const height = args.height ?? (width * natural.height) / natural.width;
        const { id, layer, operations } = pictureOperations(
          workspace,
          document,
          {
            name,
            x: x ?? 0,
            y: y ?? 0,
            width,
            height,
            src: placedUrl(shown, picture.url),
            generated,
            layer: args.layer,
          },
        );
        const placed = (made: Omit<Filled, "operations">, all = operations) => {
          step(workspace, `Place ${name}`, all);
          return {
            id,
            layer,
            ...made.report,
            ...(shown.cut ? { rim: "cut off" } : {}),
          };
        };
        return area
          ? filledWith(workspace, id, area, args.keep, operations).then(
              (filled) => placed(filled, [...filled.operations]),
            )
          : placed({ report: { width, height } });
      };
      // What it shows takes the size and the place, not the clear rim round it.
      return then(
        args.keep_rim
          ? { bytes: picture.bytes }
          : withoutRim(
              workspace.work,
              workspace.history.document,
              picture.bytes,
              generated ? { generated } : {},
            ),
        place,
      );
    },
  }),
];
