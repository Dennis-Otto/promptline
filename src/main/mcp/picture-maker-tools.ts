/**
 * The tools that make new pictures with a model, change a region of one, and keep the style
 * they follow.
 */

import { z } from "zod";
import { boxOf } from "../../shared/document/check.ts";
import {
  type ClipShape,
  type Framed,
  frameArea,
  PICTURE_SHAPES,
  referenceFrame,
} from "../../shared/document/clip.ts";
import { frameMatters } from "../../shared/document/frame-matters.ts";
import {
  isWebp,
  type PictureSize,
  pictureMm,
  pictureSize,
  placeOf,
} from "../../shared/document/image.ts";
import {
  type Document,
  DocumentError,
  type DrawObject,
  type Picture,
  type StyleReference,
  withOnly,
} from "../../shared/document/model.ts";
import { asItCame } from "../../shared/document/ppi.ts";
import { estimateOf } from "../../shared/picture-models.ts";
import { PICTURE_STYLES, shapeFor } from "../../shared/picture-styles.ts";
import { decodePng } from "../../shared/png.ts";
import { boxRegion, regionBox, regionOf } from "../../shared/region-edit.ts";
import { AGENT_PIXELS } from "../chat-pictures.ts";
import { NO_PICTURE_DEFAULTS, pictureAsk } from "../picture-ask.ts";
import type { JobRun, Made } from "../picture-jobs.ts";
import { REGION_PROBLEMS } from "../region-job.ts";
import { styleReferenceOf, styleReferenceState } from "../style-reference.ts";
import { placedUrl, type ToPlace, trimmedPicture } from "../without-rim.ts";
import { whyEnded } from "./asked.ts";
import {
  chatPicture,
  contentBox,
  dataBytes,
  drawingPicture,
  freePictureName,
  MAX_PREVIEW_DPI,
  noUnchosenPicture,
  PREVIEW_PIXELS,
  pictureOperations,
  saidPicture,
  shapeNamed,
  UNREAD_WEBP,
  whyNoPicture,
} from "./picture-help.ts";
import { idsOf, mm, step } from "./tool-help.ts";
import {
  isToolImage,
  type Tool,
  type ToolImage,
  tool,
  type Workspace,
} from "./workspace.ts";

/**
 * What `count` pictures of the picture model chosen now will cost, in US dollars, as
 * the answer of generate_pictures says it; nothing where the plan of the user pays or
 * the provider prices no picture.
 */
function estimated(workspace: Workspace, count: number): { estimate?: number } {
  const model = workspace.pictureModel?.();
  const estimate = model ? estimateOf(model, count) : undefined;
  return estimate === undefined ? {} : { estimate };
}

/**
 * Pictures of the chat, small, after the answer of a tool, so that the agent sees them
 * without reading their files, which may lie outside its folder; the answer alone
 * where the client makes no previews or none of the files can be read.
 */
function previewed(
  workspace: Workspace,
  files: readonly string[],
  said: object,
): ToolImage | object {
  const { attachment, preview } = workspace;
  const images =
    attachment && preview
      ? files.flatMap((file) => {
          try {
            const small = preview(attachment(file));
            return small ? [{ image: small, type: "image/jpeg" as const }] : [];
          } catch {
            return [];
          }
        })
      : [];
  const [first, ...more] = images;
  return first
    ? {
        ...first,
        ...(more.length > 0 ? { more } : {}),
        files,
        text: JSON.stringify(said),
      }
    : said;
}

/** The most names that personalize_picture takes at once. */
export const MAX_NAMES = 30;

/** What the picture model is asked for each name of personalize_picture. */
export function designPrompt(name: string, more?: string): string {
  return `The same design as this picture, in its style, its line weights and its layout, but with the words "${name}" in place of its own words, written the way the picture writes them.${more ? ` ${more}` : ""} Black shapes on white, crisp and clean, for a laser.`;
}

/**
 * The picture that personalize_picture starts from, as a data URL: a picture of the
 * drawing as it is, other objects or a group as the window draws them, or a picture
 * of the chat.
 */
async function templatePicture(
  workspace: Workspace,
  ref: string,
): Promise<string> {
  const document = workspace.history.document;
  let parts: string[];
  try {
    parts = idsOf(document, [ref]);
  } catch {
    return chatPicture(workspace, ref).url;
  }
  const only = document.objects[parts[0] as string] as DrawObject;
  if (parts.length === 1 && only.kind === "image") {
    return asItCame(only);
  }
  if (!workspace.picture) {
    throw new DocumentError(
      "This takes the window of Promptline, which draws the template as a picture.",
    );
  }
  const shown = withOnly(document, parts);
  const region = contentBox(shown) ?? { x: 0, y: 0, ...shown.artboard };
  const picture = await workspace.picture(
    shown,
    (PREVIEW_PIXELS * 25.4) / Math.max(region.width, region.height),
    false,
    // Its pictures at the size that it shows them, not whole, as an export takes them.
    { region, shrunk: true },
  );
  if (!(picture instanceof Uint8Array)) {
    throw new DocumentError(
      `The window drew no picture of the template: ${whyNoPicture(picture.unavailable)}.`,
    );
  }
  return `data:image/png;base64,${Buffer.from(picture).toString("base64")}`;
}

/** The most pixels on the longer side of a picture of a part that new pictures start from. */
export const REFERENCE_PIXELS = 1024;

/** The objects of the drawing that lie on a shape, within its box, and those that draw it. */
function onShape(document: Document, shape: ClipShape): string[] {
  const { x, y, width, height } = shape.box;
  const near = 0.5;
  const on = Object.values(document.objects).flatMap((object) => {
    const box = boxOf(object);
    return box &&
      box.x >= x - near &&
      box.y >= y - near &&
      box.x + box.width <= x + width + near &&
      box.y + box.height <= y + height + near
      ? [object.id]
      : [];
  });
  return [...new Set([...shape.objects, ...on])];
}

/**
 * A picture of a part, or of a shape, and what lies on it, as the window draws it, for
 * the picture model to start from: framed with a margin in a shape of picture that the
 * model makes, so that the new picture lies exactly over the part again.
 */
async function partPicture(
  workspace: Workspace,
  shape: ClipShape,
): Promise<{ bytes: Uint8Array; framed: Framed }> {
  if (!workspace.picture) {
    throw new DocumentError(
      "This takes the window of Promptline, which draws the part as a picture.",
    );
  }
  const document = workspace.history.document;
  const framed = referenceFrame(shape.part, shape.box);
  const region = frameArea(shape.box, framed.frame);
  const bytes = await workspace.picture(
    withOnly(document, onShape(document, shape)),
    Math.min(
      MAX_PREVIEW_DPI,
      (REFERENCE_PIXELS * 25.4) / Math.max(region.width, region.height),
    ),
    false,
    // Its pictures at the size that it shows them, not whole, as an export takes them.
    { region, shrunk: true },
  );
  if (!(bytes instanceof Uint8Array)) {
    throw new DocumentError(
      `The window drew no picture of ${shape.name}: ${bytes.unavailable}.`,
    );
  }
  return { bytes, framed };
}

/** A light grey square that holds the place of a picture that is still being made. */
export const PLACEHOLDER_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEUlEQVR42mN4+vQVVsQwtCQAl3WtASNxmg0AAAAASUVORK5CYII=";

/**
 * Puts the first picture that a job made in place of the placeholder that held its
 * place, as wide as it was and as high as the picture's proportions ask, or, where its
 * clear rim went, as large as what it shows fits in that place, in its middle; where the job
 * made none, the placeholder goes, with its layer where nothing else lies on it. A
 * placeholder that the user took back or changed is left as it is, and so is one of
 * another drawing, which may have the same id.
 */
export function fillPlaceholder(
  workspace: Workspace,
  id: string,
  made: Made,
  trimmed?: ToPlace,
): void {
  const document = workspace.history.document;
  const holder = document.objects[id];
  if (
    whyEnded(workspace) !== null ||
    holder?.kind !== "image" ||
    holder.src !== PLACEHOLDER_URL
  ) {
    return;
  }
  // The layer of the placeholder, and its place there.
  const layer = document.layers.find((each) =>
    each.objects.includes(id),
  ) as (typeof document.layers)[number];
  const file = "files" in made ? made.files[0] : undefined;
  if (!file) {
    step(workspace, `Remove ${holder.name}`, [
      { type: "remove-object", id },
      ...(layer.objects.length === 1
        ? [{ type: "remove-layer" as const, id: layer.id }]
        : []),
    ]);
    return;
  }
  const picture = chatPicture(workspace, file);
  const shown =
    trimmed && !frameMatters(document, holder)
      ? trimmed
      : { bytes: picture.bytes };
  const natural = pictureMm(pictureSize(shown.bytes) as PictureSize);
  const src = placedUrl(shown, picture.url);
  const heightOf = (width: number) => (width * natural.height) / natural.width;
  // What it shows without its rim fits into the place, whatever its proportions.
  const width = Math.min(
    holder.width,
    (holder.height * natural.width) / natural.height,
  );
  const height = heightOf(width);
  const place = shown.cut
    ? placeOf(holder, {
        x: (holder.width - width) / 2,
        y: (holder.height - height) / 2,
        width,
        height,
      })
    : { height: heightOf(holder.width) };
  // A generated picture keeps its prompt and its provider, which only a new object takes.
  const generated = workspace.origin?.(file);
  step(workspace, `Place ${holder.name}`, [
    { type: "remove-object", id },
    {
      type: "add-object",
      layer: layer.id,
      index: layer.objects.indexOf(id),
      object: {
        ...holder,
        ...place,
        src,
        ...(generated ? { generated, unscaled: src } : {}),
      },
    },
  ]);
}

export const PICTURE_MAKER_TOOLS: readonly Tool[] = [
  tool({
    name: "generate_pictures",
    title: "Generate pictures",
    description:
      "Makes new pictures with the picture model that the user chose under the chat: the image generation of Codex, which the user's ChatGPT subscription runs, the OpenAI API, Nano Banana 3 or Nano Banana Pro of Google, or these through OpenRouter with GPT Image 2.6, whose pictures cost the user's own money by a key or a sign-in of their own, as the answer's estimate in US dollars says where the provider prices a picture; the chat shows what each job costs, and refuses a job once the user's monthly budget of pictures is reached. Up to 4 different ones of what the prompt describes, or new ones from pictures given, such as one with its background removed, in another style (a cartoon, a line drawing) or prepared for engraving. from names pictures of the drawing by their ids or names, or pictures of the chat by their paths: those that the user sent, that generate_pictures made, and those that your tools showed you, such as render_preview and show_3d, which they keep as files of the chat and name. from may also name one part of list_parts, or a closed shape or group, by its id or name, for a picture made for that part, such as a realistic texture of metal or wood on the side of a plane: Promptline draws the part and what lies on it as the picture to start from, framed with a margin, and the new pictures then lie exactly over the part with put_picture_on_part, which cuts them to its outline; never place such a picture with add_picture. It takes a minute or two, in the background: it answers at once with a job, so that the turn may end and the chat goes on; the chat shows how long it runs, then the pictures as a slideshow, where the user chooses one with Use This One, which comes to you as the user's next message, with the file. A motif of others, such as a character of a game or a film or a logo, the user decides on: say in one sentence that it suits private use only, then make it as asked; the picture model may refuse it by its own rules, which the job then says. Of several, never choose one yourself unless the user told you to. Placed on the drawing, a generated picture keeps exactly 500 pixels per inch of its size, so that the same engraving settings give the same result at every size: Promptline brings it there in the background, by Lanczos in a moment and, where it grew, sharp by Real-ESRGAN after, and again from the picture as it came whenever its size changes; never upscale it. To see them in this turn, call wait_for_pictures with the job; place one with add_picture, or put it in place of a picture of the drawing with replace_picture, only where the user asked so or chose it. Given place, where the user asked for the picture on the drawing, a placeholder holds that place until the first picture takes it, as wide and in its proportions. The drafts are made side by side and each shows in the slideshow as soon as it is there; cancel_pictures stops a job. format asks for square, landscape (1536×1024) or portrait (1024×1536); without it, the pictures take the proportions of place with its height, of the part, or of the one picture of the drawing that they start from, else square. transparent asks for the motif alone on a clear background, for stickers, prints of the O1 and engravings without a background; Promptline checks that it really is clear and removes a plain background itself where not. style takes a style of the list for the laser, whose words Promptline adds, worded for the material and the module: line (a line drawing), woodcut, stipple, grey (high-contrast greyscale), relief (for depth engraving) or photo (prepared for engraving); none leaves out the one that the user chose under the chat, which applies otherwise, as does the user's choice of transparent. The style reference of the project, the first picture that the user chose, goes with every request as a reference of its style, so that all sides of a piece look alike, unless style_reference is false or the user turned it off. Returns the job, the id of the placeholder, what the request asked: its shape, whether clear, its style and whether the style reference went with it, and what the pictures will cost in US dollars, where the picture model is paid by a key and its provider prices a picture.",
    input: {
      prompt: z
        .string()
        .min(1)
        .describe("What the pictures show, or what changes in those given"),
      count: z.number().int().min(1).max(4).optional(),
      from: z
        .array(z.string())
        .max(4)
        .optional()
        .describe(
          "Ids or names of pictures of the drawing, paths of pictures of the chat, or the id or name of one part or closed shape, that the new ones start from",
        ),
      place: z
        .object({
          x: mm("The left edge"),
          y: mm("The top edge"),
          width: mm("The width").positive(),
          height: mm(
            "The height that the picture will take, whose proportions with the width choose the format of the picture: landscape, portrait or square; as high as wide unless given",
          )
            .positive()
            .optional(),
        })
        .optional()
        .describe(
          "Where the first picture goes on the drawing when it is ready: its top left corner, its width, and the height that it will take, which its placeholder holds meanwhile; what a picture on a clear background shows fits into it, without its clear rim",
        ),
      format: z
        .enum(["square", "landscape", "portrait"])
        .optional()
        .describe(
          "The format of the pictures: square 1024×1024, landscape 1536×1024 or portrait 1024×1536",
        ),
      transparent: z
        .boolean()
        .optional()
        .describe(
          "The motif alone on a clear background; as the user chose under the chat unless given",
        ),
      style: z
        .enum([...PICTURE_STYLES, "none"])
        .optional()
        .describe(
          "A style for the laser: line, woodcut, stipple, grey, relief or photo; none for no style; as the user chose under the chat unless given",
        ),
      style_reference: z
        .boolean()
        .optional()
        .describe(
          "False to leave the style reference of the project out; it goes with the request otherwise",
        ),
    },
    readOnly: false,
    run: async (
      workspace,
      {
        prompt,
        count,
        from,
        place,
        format,
        transparent,
        style,
        style_reference,
      },
    ) => {
      if (!workspace.generate) {
        throw new DocumentError(
          "This client generates no pictures: only the chat of Promptline does, with the picture model that the user chose under it.",
        );
      }
      const document = workspace.history.document;
      // Pictures of the drawing and of the chat as they are, and a part drawn as a
      // picture, framed, which the new pictures lie over again.
      const sources: string[] = [];
      let framed: Framed | undefined;
      let reference: string | undefined;
      for (const each of from ?? []) {
        const picture = drawingPicture(document, each);
        const shape = picture ? null : shapeNamed(document, each);
        if (picture) {
          sources.push(asItCame(picture));
        } else if (shape) {
          if (framed) {
            throw new DocumentError(
              "Give one part at a time: each new picture is laid onto the part that it was drawn from.",
            );
          }
          if (place) {
            throw new DocumentError(
              "A picture of a part goes onto the part with put_picture_on_part once the user chose it, cut to its outline: leave place out.",
            );
          }
          const drawn = await partPicture(workspace, shape);
          framed = drawn.framed;
          sources.push(
            `data:image/png;base64,${Buffer.from(drawn.bytes).toString("base64")}`,
          );
          reference = workspace.keep?.(drawn.bytes, "image/png");
        } else {
          sources.push(chatPicture(workspace, each).url);
        }
      }
      const generate = workspace.generate;
      // The one picture of the drawing that the request starts from gives its proportions.
      const pictures = (from ?? []).flatMap((each) => {
        const picture = drawingPicture(document, each);
        return picture ? [picture] : [];
      });
      const ask = pictureAsk(
        document,
        {
          prompt,
          format,
          transparent,
          style,
          styleReference: style_reference,
          place,
          framed,
          source:
            pictures.length === 1 && sources.length === 1
              ? (pictures[0] as Picture)
              : undefined,
        },
        workspace.pictureDefaults?.() ?? NO_PICTURE_DEFAULTS,
      );
      if (ask.reference) {
        sources.push(ask.reference);
      }
      const options = {
        ...(ask.shape ? { shape: ask.shape } : {}),
        ...(ask.clear ? { clear: true } : {}),
        ...(ask.style ? { style: ask.style } : {}),
      };
      // The first picture without its clear rim, once for the job: it fills the
      // placeholder at once, as the drawing may be another by the time it is read.
      let trimmed: ToPlace | undefined;
      let trimming: Promise<void> | undefined;
      const trimmedFirst = async (file: string) => {
        try {
          const { bytes } = chatPicture(workspace, file);
          trimmed = await trimmedPicture(workspace.work, bytes);
        } catch {
          // One that can't be read says so as it is placed.
        }
      };
      const trim = ([file]: readonly string[]): Promise<void> => {
        if (placeholder && file) {
          trimming ??= trimmedFirst(file);
        }
        return trimming ?? Promise.resolve();
      };
      const make = async (run?: JobRun) => {
        const made = await generate(ask.prompt, count ?? 1, sources, framed, {
          ...options,
          run: run && {
            ...run,
            landed: (files) => void trim(files).then(() => run.landed(files)),
          },
        });
        await trim("files" in made ? made.files : []);
        return made;
      };
      // A placeholder holds the place of the first picture until it is there, in the
      // proportions of the format asked.
      let placeholder: string | undefined;
      if (place) {
        const document = workspace.history.document;
        const held = pictureOperations(workspace, document, {
          name: freePictureName(document),
          ...place,
          height:
            place.height ??
            place.width / (ask.shape ? PICTURE_SHAPES[ask.shape] : 1),
          src: PLACEHOLDER_URL,
        });
        step(workspace, "Hold the place of a picture", held.operations);
        placeholder = held.id;
      }
      const fill = (made: Made) => {
        if (placeholder) {
          fillPlaceholder(workspace, placeholder, made, trimmed);
        }
      };
      const held = {
        ...(placeholder ? { placeholder } : {}),
        ...(framed ? { part: framed.frame.part } : {}),
        ...(reference ? { reference } : {}),
        shape: ask.shape ?? "square",
        transparent: ask.clear,
        ...(ask.style ? { style: ask.style } : {}),
        styleReference: Boolean(ask.reference),
        ...estimated(workspace, count ?? 1),
      };
      if (workspace.pictureJobs) {
        return {
          job: workspace.pictureJobs.start(count ?? 1, make, {
            // The first picture takes the place of the placeholder at once.
            first: (files) => fill({ files: [...files] }),
            ready: fill,
          }),
          ...held,
        };
      }
      // Without the jobs of the app, the tool waits for its pictures.
      const made = await make();
      fill(made);
      if ("why" in made) {
        throw new DocumentError(
          `The picture model made no picture: ${made.why}`,
        );
      }
      return previewed(workspace, made.files, {
        files: made.files,
        ...(made.missing ? { missing: made.missing } : {}),
        ...held,
      });
    },
  }),
  tool({
    name: "wait_for_pictures",
    title: "Wait for pictures",
    description:
      "Waits until the pictures of a job of generate_pictures are made, for at most five minutes, where they are needed in this turn, such as to place one. Returns the paths of the new pictures and the pictures themselves, small, in the same order, or that the job still runs; missing says how many of those asked for didn't come, and why, such as one that the picture model refused; join how the ends of a picture of make_wrap_picture join. The user chooses among several in the slideshow of the chat.",
    input: {
      job: z.string().describe("The job that generate_pictures answered with"),
    },
    readOnly: true,
    run: async (workspace, { job }) => {
      if (!workspace.pictureJobs) {
        throw new DocumentError(
          "This client makes no pictures in the background: generate_pictures answers with them.",
        );
      }
      const made = await workspace.pictureJobs.wait(job);
      if (made === undefined) {
        throw new DocumentError(`There is no job ${job} of generate_pictures.`);
      }
      if (made === null) {
        return { job, running: true };
      }
      if ("why" in made) {
        if (made.cancelled) {
          return { job, cancelled: true, files: [] };
        }
        throw new DocumentError(
          `The picture model made no picture: ${made.why}`,
        );
      }
      return previewed(workspace, made.files, {
        files: made.files,
        ...(made.missing ? { missing: made.missing } : {}),
        ...(made.join ? { join: made.join } : {}),
        ...(made.cancelled ? { cancelled: true } : {}),
      });
    },
  }),
  tool({
    name: "cancel_pictures",
    title: "Cancel pictures",
    description:
      "Cancels a job of generate_pictures, personalize_picture or make_depth_map that still runs, where the user asks to stop it or the request was wrong: its runs of Codex end and its requests to the API stop at once. The pictures that came already stay in the chat; the placeholder of a job that brought none goes. The chat says that it was cancelled. Returns whether the job still ran.",
    input: {
      job: z.string().describe("The job, as generate_pictures answered it"),
    },
    readOnly: false,
    run: (workspace, { job }) => {
      if (!workspace.pictureJobs) {
        throw new DocumentError(
          "This client makes no pictures in the background, so there is no job to cancel.",
        );
      }
      return { job, cancelled: workspace.pictureJobs.cancel(job) };
    },
  }),
  tool({
    name: "change_picture_region",
    title: "Change one spot of a picture",
    description:
      "Remakes one spot of a picture and keeps the rest exactly, pixel for pixel, as the user does with Change only this under a chosen picture: for a change of a detail, such as other eyes, a word on a sign or an object taken away, rather than generate_pictures, which makes the whole picture anew. Name the spot as a box in shares of the picture's width and height from its top left, from 0 to 1, round for an ellipse in it; or mask, a picture of the chat as large as the picture or of its proportions whose opaque or bright pixels mark the spot. prompt says what changes there, not the whole picture. Runs in the background as a job, as generate_pictures does, and the chat shows the new pictures to choose from; wait_for_pictures gives their paths. Only a PNG can change, as pictures of the picture model are.",
    input: {
      picture: z
        .string()
        .describe(
          "The path of a picture of the chat, or the id or name of a picture of the drawing",
        ),
      region: z
        .object({
          x: z
            .number()
            .min(0)
            .max(1)
            .describe("The left edge, as a share of the width"),
          y: z
            .number()
            .min(0)
            .max(1)
            .describe("The top edge, as a share of the height"),
          width: z.number().positive().max(1).describe("The width, as a share"),
          height: z
            .number()
            .positive()
            .max(1)
            .describe("The height, as a share"),
          round: z
            .boolean()
            .optional()
            .describe("The ellipse in the box rather than the box"),
        })
        .optional()
        .describe("The spot that changes, as a box"),
      mask: z
        .string()
        .optional()
        .describe(
          "The path of a picture of the chat that marks the spot, instead of region",
        ),
      prompt: z.string().min(1).max(2000).describe("What changes in the spot"),
      count: z
        .number()
        .int()
        .min(1)
        .max(4)
        .optional()
        .describe("How many drafts to choose from; 1 unless asked"),
    },
    readOnly: false,
    run: async (workspace, { picture, region, mask, prompt, count }) => {
      const generate = workspace.generate;
      if (!generate) {
        throw new DocumentError(
          "This client makes no pictures: only the chat of Promptline does.",
        );
      }
      if ((region === undefined) === (mask === undefined)) {
        throw new DocumentError(
          "Name the spot that changes: region as a box, or mask as a picture of the chat; one of them.",
        );
      }
      const drawn = drawingPicture(workspace.history.document, picture);
      const bytes = drawn
        ? new Uint8Array(dataBytes(drawn.original ?? drawn.src))
        : chatPicture(workspace, picture).bytes;
      const original = decodePng(bytes);
      if (!original) {
        throw new DocumentError(REGION_PROBLEMS.png);
      }
      let weight: Float32Array;
      if (region) {
        weight = boxRegion(
          original.width,
          original.height,
          region,
          region.round === true,
        );
      } else {
        const marks = decodePng(chatPicture(workspace, mask as string).bytes);
        if (!marks) {
          throw new DocumentError(REGION_PROBLEMS.mask);
        }
        weight = regionOf(marks, original.width, original.height);
      }
      if (!regionBox(weight, original.width)) {
        throw new DocumentError(REGION_PROBLEMS.empty);
      }
      const drafts = count ?? 1;
      const make = (run?: JobRun) =>
        generate(prompt, drafts, [], undefined, {
          shape: shapeFor(original.width, original.height),
          region: { original, region: weight },
          run,
        });
      if (workspace.pictureJobs) {
        return { job: workspace.pictureJobs.start(drafts, make) };
      }
      const made = await make();
      if ("why" in made) {
        throw new DocumentError(
          `The picture model made no picture: ${made.why}`,
        );
      }
      return previewed(workspace, made.files, { files: made.files });
    },
  }),
  tool({
    name: "set_style_reference",
    title: "Set the style of the project",
    description:
      "The style reference of the project: the picture whose style every later generate_pictures takes, so that all sides of a piece look alike. The first picture that the user chooses of a slideshow becomes it by itself, and the user sees it under the chat, where they turn it off or remove it. picture makes another the reference: a picture of the drawing by its id or name, or a picture of the chat by its path, only where the user asks for it; of the new pictures of a slideshow, one that the user didn't choose with Use This One only with said, the user's words that name it, else the call is refused. use false turns it off for new pictures and true on again; remove takes it away, so that the next picture chosen becomes it. Without any, it changes nothing and says what there is. One step. Returns whether there is one, whether it is on, and its prompt.",
    input: {
      picture: z
        .string()
        .optional()
        .describe(
          "The id or name of a picture of the drawing, or the path of a picture of the chat",
        ),
      use: z
        .boolean()
        .optional()
        .describe("Whether new pictures take it; on unless turned off"),
      remove: z.boolean().optional().describe("Takes the style reference away"),
      said: saidPicture,
    },
    readOnly: false,
    run: (workspace, { picture, use, remove, said }) => {
      const document = workspace.history.document;
      if (remove) {
        if (picture !== undefined || use !== undefined) {
          throw new DocumentError(
            "remove takes the style reference away: give it alone.",
          );
        }
        if (document.styleReference) {
          step(workspace, "Remove the style of the project", [
            { type: "set-style-reference", reference: null },
          ]);
        }
        return styleReferenceState(workspace.history.document);
      }
      let reference = document.styleReference ?? null;
      if (picture !== undefined) {
        const shrink = workspace.styleSmall;
        if (!shrink) {
          throw new DocumentError(
            "This client keeps no style reference: only the chat of Promptline does.",
          );
        }
        const drawn = drawingPicture(document, picture);
        const bytes = drawn
          ? new Uint8Array(
              Buffer.from(
                (drawn.original ?? drawn.src).slice(
                  (drawn.original ?? drawn.src).indexOf(",") + 1,
                ),
                "base64",
              ),
            )
          : chatPicture(workspace, picture).bytes;
        if (!drawn) {
          noUnchosenPicture(workspace, picture, said);
        }
        reference = styleReferenceOf(
          bytes,
          shrink,
          drawn?.generated?.prompt ?? workspace.origin?.(picture)?.prompt,
        );
        if (!reference) {
          throw new DocumentError(
            "Only a PNG, a JPEG or a WebP can be the style reference.",
          );
        }
      }
      if (!reference) {
        if (use !== undefined) {
          throw new DocumentError(
            "The project has no style reference yet: the first picture that the user chooses becomes it, or give picture.",
          );
        }
        return styleReferenceState(document);
      }
      const { off: _off, ...on } = reference;
      const wanted: StyleReference =
        use === false ? { ...on, off: true } : use === true ? on : reference;
      if (JSON.stringify(wanted) !== JSON.stringify(document.styleReference)) {
        step(
          workspace,
          picture !== undefined
            ? "Keep the style of the project"
            : use === false
              ? "Turn the style of the project off"
              : "Turn the style of the project on",
          [{ type: "set-style-reference", reference: wanted }],
        );
      }
      return styleReferenceState(workspace.history.document);
    },
  }),
  tool({
    name: "show_pictures",
    title: "Show pictures of the chat",
    description: `Shows you pictures of the chat by their paths, small, at most ${AGENT_PIXELS} pixels on their longer side: new ones that generate_pictures made, the one that the user chose of a slideshow, and pictures that the user sent, such as a sketch drawn in the chat. Use it to look at them rather than reading their files, which may lie outside your folder, or placing them on the drawing. Returns the pictures in the order of the paths.`,
    input: {
      files: z
        .array(z.string())
        .min(1)
        .max(8)
        .describe("The paths of the pictures, as the chat named them"),
    },
    readOnly: true,
    run: (workspace, { files }) => {
      if (!workspace.attachment || !workspace.preview) {
        throw new DocumentError(
          "This client shows no pictures of the chat: only the chat of Promptline has them.",
        );
      }
      const attachment = workspace.attachment;
      for (const file of files) {
        attachment(file);
      }
      const shown = previewed(workspace, files, { files });
      if (!isToolImage(shown) || (shown.more?.length ?? 0) + 1 < files.length) {
        throw new DocumentError(
          files.some((file) => isWebp(attachment(file)))
            ? UNREAD_WEBP
            : "Only a PNG, a JPEG or a WebP can be shown.",
        );
      }
      return shown;
    },
  }),
  tool({
    name: "personalize_picture",
    title: "Make a design anew for other names",
    description:
      "Makes the same design with other names or words, for a design that is organic or traced, such as a drawn or generated picture with a name in it, which combine_shapes can't rebuild cleanly: the picture model draws the template anew for each name, in its style and layout, count pictures each (2 unless given). The template is a picture, an object or a group of the drawing by its id or name, which Promptline draws as a picture first, or a picture of the chat by its path. Unless all, it makes only the first name, as a sample for the user to judge before the rest; with all, every name. Each name is a job of the background, as generate_pictures makes them, which the chat shows as a slideshow in the order of the names, where the user chooses one each. Then vectorize each choice, bring it to the size of the template, put it on a layer that cuts, and nest them. Returns the jobs by name, and the names not yet made.",
    input: {
      template: z
        .string()
        .min(1)
        .describe(
          "The id or the name of a picture, an object or a group, or the path of a picture of the chat",
        ),
      names: z
        .array(z.string().min(1).max(80))
        .min(1)
        .max(MAX_NAMES)
        .describe("The names or words, one design each"),
      prompt: z
        .string()
        .max(1000)
        .optional()
        .describe(
          "What else the new designs keep or change, such as the font or the paw prints",
        ),
      count: z.number().int().min(1).max(4).optional(),
      all: z
        .boolean()
        .optional()
        .describe(
          "Whether to make every name now, after the user liked the sample; else the first alone",
        ),
    },
    readOnly: false,
    run: async (workspace, { template, names, prompt, count, all }) => {
      const generate = workspace.generate;
      if (!generate) {
        throw new DocumentError(
          "This client generates no pictures: only the chat of Promptline does, with the picture model that the user chose under it.",
        );
      }
      const source = await templatePicture(workspace, template);
      const chosen = all ? names : names.slice(0, 1);
      const made: { name: string; job?: string; files?: string[] }[] = [];
      for (const name of chosen) {
        const make = (run?: JobRun) =>
          generate(
            designPrompt(name, prompt),
            count ?? 2,
            [source],
            undefined,
            {
              run,
            },
          );
        if (workspace.pictureJobs) {
          made.push({
            name,
            job: workspace.pictureJobs.start(count ?? 2, make),
          });
        } else {
          // Without the jobs of the app, the tool waits for the pictures of each.
          const pictures = await make();
          if ("why" in pictures) {
            throw new DocumentError(
              `The picture model made no picture: ${pictures.why}`,
            );
          }
          made.push({ name, files: pictures.files });
        }
      }
      return { made, left: names.slice(chosen.length) };
    },
  }),
];
