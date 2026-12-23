/**
 * The pictures and the animations of the finished product, which render_product makes for an
 * agent and the window for the user.
 */

import { z } from "zod";
import { MAX_VIEW_TITLE } from "../../shared/chat-log.ts";
import {
  MAX_ASSEMBLY_PARTS,
  MAX_JOINTS,
} from "../../shared/document/assembly.ts";
import { DocumentError } from "../../shared/document/model.ts";
import { type Locale, textOf } from "../../shared/i18n.ts";
import { problemText } from "../../shared/solid/check.ts";
import { solidParts } from "../../shared/solid/parts.ts";
import {
  formatKind,
  MAX_FRAMES as MAX_PRODUCT_FRAMES,
  MAX_SECONDS as MAX_PRODUCT_SECONDS,
  MIN_FRAMES as MIN_PRODUCT_FRAMES,
  MIN_PRODUCT_PIXELS,
  MIN_SECONDS as MIN_PRODUCT_SECONDS,
  MOST_PIXELS,
  PRODUCT_BACKGROUNDS,
  PRODUCT_FORMATS,
  PRODUCT_MOTIONS,
  PRODUCT_SHAPES,
  productAsk,
  productDocument,
  productFileName,
  productLook,
  productPlan,
  productSize,
  SHOWN_PIXELS,
  TURN_FRAMES,
  TURN_SECONDS,
  VIDEO_FPS,
} from "../../shared/solid/product.ts";
import { LOOKS, type Pose } from "../../shared/solid/views.ts";
import { viewPoses } from "../solidcraft/build.ts";
import {
  bareModel,
  bareWords,
  checked,
  jointAt,
  modelForPictures,
  modelGaps,
  NO_VIEW,
  refusedFor,
} from "./model-stills.ts";
import type { ToolImage, Workspace } from "./workspace.ts";

/** The input of render_product, which the command of the 3D view takes as well. */
export const PRODUCT_INPUT = {
  title: z
    .string()
    .min(1)
    .max(MAX_VIEW_TITLE)
    .describe(
      "What the picture shows, in the user's language, such as the name of the piece; the file takes it as its name",
    ),
  motion: z
    .enum(PRODUCT_MOTIONS)
    .optional()
    .describe(
      "still: a picture, unless given; turntable: the camera goes once round the piece, as it turns on a turntable; assembly: the parts come in one after another, in the order of place_parts, each the way that it goes in, until the piece stands whole",
    ),
  format: z
    .enum(PRODUCT_FORMATS)
    .optional()
    .describe(
      `jpeg or png for a picture, gif, webm or mp4 for an animation (a video at ${VIDEO_FPS} frames a second, mp4 for Instagram); a JPEG unless given, a PNG on a clear background, a GIF for an animation`,
    ),
  background: z
    .enum(PRODUCT_BACKGROUNDS)
    .optional()
    .describe(
      "white (unless given), grey: light grey with a soft gradient, or transparent: clear, for a PNG alone, with the soft shadow kept",
    ),
  shape: z
    .enum(PRODUCT_SHAPES)
    .optional()
    .describe(
      "square (1:1, unless given), portrait (4:5, the tallest post of Instagram), landscape (3:2) or story (9:16, for a story or a reel)",
    ),
  pixels: z
    .number()
    .int()
    .min(MIN_PRODUCT_PIXELS)
    .max(MOST_PIXELS.picture)
    .optional()
    .describe(
      `The pixels of the longer side: a picture ${SHOWN_PIXELS.picture} unless given, ${MOST_PIXELS.picture} at most; a GIF ${SHOWN_PIXELS.gif}, ${MOST_PIXELS.gif} at most; a video ${SHOWN_PIXELS.video}, ${MOST_PIXELS.video} at most`,
    ),
  look: z
    .enum(LOOKS)
    .optional()
    .describe(
      "From where the camera looks, as show_3d; unless given, or turn and tilt, from the front right and a little above, as a product is photographed",
    ),
  turn: z
    .number()
    .min(-180)
    .max(180)
    .optional()
    .describe(
      "Degrees round the piece from the front, positive to the right, such as 35 for the front right; for a view of your own instead of look",
    ),
  tilt: z
    .number()
    .min(-30)
    .max(90)
    .optional()
    .describe(
      "Degrees from above the floor, 0 level with it, 90 straight from above; 22 unless given",
    ),
  parts: z
    .number()
    .int()
    .min(1)
    .max(MAX_ASSEMBLY_PARTS)
    .optional()
    .describe(
      "How many parts show, in the order of place_parts; all unless given",
    ),
  pose: z
    .array(jointAt)
    .max(MAX_JOINTS)
    .optional()
    .describe("Where joints stand, such as a lid open; 0 for the others"),
  apart: z
    .boolean()
    .optional()
    .describe("Whether the parts show apart, as an exploded view"),
  frames: z
    .number()
    .int()
    .min(MIN_PRODUCT_FRAMES)
    .max(MAX_PRODUCT_FRAMES)
    .optional()
    .describe(
      `The frames of a GIF: ${TURN_FRAMES} for a turn unless given, about 12 a second for an assembly; more is smoother and larger`,
    ),
  seconds: z
    .number()
    .min(MIN_PRODUCT_SECONDS)
    .max(MAX_PRODUCT_SECONDS)
    .optional()
    .describe(
      `How long an animation takes: ${TURN_SECONDS} for a turn unless given, an assembly about 0.6 for each part and a moment at its end`,
    ),
  bare: bareWords,
};

/** What render_product takes. */
type ProductArgs = z.infer<z.ZodObject<typeof PRODUCT_INPUT>>;

/**
 * A product picture or an animation of the model, by the checks of render_3d: drawn
 * in the window, offered in the chat on a card to download and kept as a file of the
 * chat, with a small JPEG of it for the agent to look at.
 */
export async function madeProduct(
  workspace: Workspace,
  args: ProductArgs,
): Promise<ToolImage> {
  const { product, offerFile } = workspace;
  const document = workspace.history.document;
  const { reasons, model, order } = modelForPictures(
    workspace,
    Boolean(product && offerFile),
    args.bare,
    "A product picture",
    productDocument(document),
  );
  let pose: Pose = {};
  checked(reasons, () => {
    pose = viewPoses(document, {
      ...NO_VIEW,
      pose: Object.fromEntries(
        (args.pose ?? []).map((each) => [each.joint, each.at]),
      ),
    }).pose;
  });
  const { ask, reasons: refused } = productAsk(args, pose);
  reasons.push(...refused);
  if (
    ask?.motion === "assembly" &&
    model &&
    Math.min(ask.parts ?? order.length, order.length) < 2
  ) {
    reasons.push(
      "An assembly takes 2 parts at least, and the model shows 1: place the parts with place_parts, or take a picture or a turntable.",
    );
  }
  if (reasons.length > 0 || !model || !ask || !product || !offerFile) {
    throw refusedFor(reasons, "The product picture waits");
  }
  const plan = productPlan(model, order, ask);
  const { width, height } = productSize(ask.shape, ask.format, ask.pixels);
  const started = Date.now();
  const made = await product({
    model: args.bare === undefined ? model : bareModel(model),
    plan,
    look: productLook(document),
    background: ask.background,
    format: ask.format,
    width,
    height,
  });
  if ("unavailable" in made) {
    throw new DocumentError(
      `The product picture wasn't drawn: ${made.unavailable}.`,
    );
  }
  const took = Date.now() - started;
  const name = productFileName(args.title, ask.format);
  const file = await offerFile(made.bytes, name);
  const moving = formatKind(ask.format) !== "picture";
  return {
    image: made.preview,
    type: "image/jpeg",
    files: [file],
    text: JSON.stringify({
      title: args.title,
      file,
      name,
      format: ask.format,
      width,
      height,
      background: ask.background,
      ...(moving
        ? {
            frames: made.frames,
            seconds: Math.round((made.frames * plan.delay) / 100) / 10,
          }
        : {}),
      bytes: made.bytes.length,
      ms: took,
      note: `The chat shows the ${moving ? "animation" : "picture"} on a card with Download, which saves it where the user chooses: tell the user that it is there. The picture here is a small ${moving ? "frame of it" : "copy of it"} for you to look at; the file is a file of the chat as well.`,
    }),
  };
}

/**
 * A product picture that the command of the 3D view asks for, with its options, which
 * render_product checks as it checks the agent's: its file and its name for the window,
 * or why not, a model that isn't whole yet in the words of the window rather than with
 * the tools of an agent.
 */
export async function productFromWindow(
  workspace: Workspace,
  asked: unknown,
  locale: Locale = "en",
): Promise<
  { readonly file: string; readonly name: string } | { readonly error: string }
> {
  const parsed = z.object(PRODUCT_INPUT).safeParse(asked);
  if (!parsed.success) {
    return {
      error: "The window asked for a product picture that it can't make.",
    };
  }
  try {
    const made = await madeProduct(workspace, parsed.data);
    const { file, name } = JSON.parse(made.text) as {
      file: string;
      name: string;
    };
    return { file, name };
  } catch (error) {
    if (!(error instanceof DocumentError)) {
      throw error;
    }
    const text = textOf(locale);
    const { missing, moving } = modelGaps(workspace);
    const gaps = [...missing, ...moving];
    return {
      error:
        solidParts(workspace.history.document).length === 0
          ? text("model3d.empty")
          : gaps.length > 0
            ? text("model3d.productGaps", {
                gaps: gaps.map((gap) => problemText(gap, text)).join(" "),
              })
            : error.message,
    };
  }
}
