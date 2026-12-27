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
import {
  type GoodsKind,
  goodsKind,
  NOTHING_DRAWN,
} from "../../shared/product/goods.ts";
import { backgroundsOf } from "../../shared/product/goods-scene.ts";
import { isAssembled } from "../../shared/product/pieces.ts";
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
  type ProductBackground,
  productFileName,
  SHOWN_PIXELS,
  TURN_FRAMES,
  TURN_SECONDS,
  VIDEO_FPS,
} from "../../shared/solid/product.ts";
import { LOOKS } from "../../shared/solid/views.ts";
import { bareWords, jointAt, modelGaps } from "./model-stills.ts";
import { GOODS_INPUT, productShot } from "./product-shot.ts";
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
      "still: a picture, unless given; turntable: the camera goes once round the piece, as it turns on a turntable, and sways from side to side of one that hangs on a wall; assembly: the parts come in one after another, in the order of place_parts, each the way that it goes in, until the piece stands whole",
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
      "white, grey: light grey with a soft gradient, dark: a dark room, in which glass and light show best, wall: a plain wall that a sign, a canvas or a panel hangs on, or transparent: clear, for a PNG alone, with the soft shadow kept; the one that suits what is made unless given",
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
      "From where the camera looks, as show_3d; unless given, or turn and tilt, as such a product is photographed: from the front right and a little above, a mug from where its design reads best",
    ),
  turn: z
    .number()
    .min(-180)
    .max(180)
    .optional()
    .describe(
      "Degrees round the piece from the front, positive to the right, such as 35 for the front right, 180 for the back, and of a mug or a glass the middle of the artboard in front at 0; for a view of your own instead of look",
    ),
  tilt: z
    .number()
    .min(-30)
    .max(90)
    .optional()
    .describe(
      "Degrees from above the floor, 0 level with it, 90 straight from above; 22 for plates put together and less for the others unless given",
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
  ...GOODS_INPUT,
};

/** What render_product takes. */
type ProductArgs = z.infer<z.ZodObject<typeof PRODUCT_INPUT>>;

/**
 * A product picture or an animation of what the design is made into: drawn in the
 * window, offered in the chat on a card to download and kept as a file of the chat,
 * with a small JPEG of it for the agent to look at.
 */
export async function madeProduct(
  workspace: Workspace,
  args: ProductArgs,
): Promise<ToolImage> {
  const { offerFile } = workspace;
  const { made, ask, goods, plan, width, height, ms } = await productShot(
    // A client that offers no file has nowhere to put the picture.
    offerFile ? workspace : { ...workspace, product: undefined },
    args,
    "The product picture waits",
  );
  const name = productFileName(args.title, ask.format);
  const file = await (offerFile as NonNullable<typeof offerFile>)(
    made.bytes,
    name,
  );
  const moving = formatKind(ask.format) !== "picture";
  return {
    image: made.preview,
    type: "image/jpeg",
    files: [file],
    text: JSON.stringify({
      title: args.title,
      made_into: goods.kind,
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
      ms,
      note: `The chat shows the ${moving ? "animation" : "picture"} on a card with Download, which saves it where the user chooses: tell the user that it is there. The picture here is a small ${moving ? "frame of it" : "copy of it"} for you to look at; the file is a file of the chat as well.`,
    }),
  };
}

/** Why a product picture of the window can't be made, in the words of the window rather than with the tools of an agent. */
export function windowReason(
  workspace: Workspace,
  args: Pick<ProductArgs, "made_into">,
  error: unknown,
  locale: Locale,
): string {
  if (!(error instanceof DocumentError)) {
    throw error;
  }
  const text = textOf(locale);
  const { document } = workspace.history;
  if ((args.made_into ?? goodsKind(document)) !== "piece") {
    return error.message.includes(NOTHING_DRAWN)
      ? text("product.empty")
      : error.message;
  }
  const { missing, moving } = modelGaps(workspace);
  const gaps = [...missing, ...moving];
  return solidParts(document).length === 0
    ? text("model3d.empty")
    : gaps.length > 0
      ? text("model3d.productGaps", {
          gaps: gaps.map((gap) => problemText(gap, text)).join(" "),
        })
      : error.message;
}

/** What the window says where it asked for something that no sheet of it can ask. */
const WRONG_ASK = {
  error: "The window asked for a product picture that it can't make.",
};

/**
 * A product picture that the window asks for with its options, which render_product
 * checks as it checks the agent's: its file and its name, or why not.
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
    return WRONG_ASK;
  }
  try {
    const made = await madeProduct(workspace, parsed.data);
    const { file, name } = JSON.parse(made.text) as {
      file: string;
      name: string;
    };
    return { file, name };
  } catch (error) {
    return { error: windowReason(workspace, parsed.data, error, locale) };
  }
}

/** The longer side of the small picture that the sheet of the window shows, in pixels. */
const SHEET_PIXELS = 768;

/** A small picture of a product for the sheet of the window, with what the design is made into and the backgrounds that fit it. */
export interface ProductPreview {
  /** The picture as a data URL, which the page may show. */
  readonly picture: string;
  readonly kind: GoodsKind;
  /** How many of them the drawing gives, to choose from. */
  readonly count: number;
  /** Whether its parts lie on their plates, as nothing puts them together. */
  readonly lying: boolean;
  readonly background: ProductBackground;
  readonly backgrounds: readonly ProductBackground[];
}

/** A product picture as the sheet of the window shows it before it is made: small, and on no card of the chat. */
export async function previewFromWindow(
  workspace: Workspace,
  asked: unknown,
  locale: Locale = "en",
): Promise<ProductPreview | { readonly error: string }> {
  const parsed = z.object(PRODUCT_INPUT).safeParse(asked);
  if (!parsed.success) {
    return WRONG_ASK;
  }
  try {
    const { made, goods, count, ask } = await productShot(
      workspace,
      { ...parsed.data, pixels: SHEET_PIXELS },
      "The product picture waits",
    );
    return {
      picture: `data:image/jpeg;base64,${Buffer.from(made.preview).toString("base64")}`,
      kind: goods.kind,
      count,
      lying: goods.kind === "piece" && !isAssembled(workspace.history.document),
      background: ask.background,
      backgrounds: backgroundsOf(goods),
    };
  } catch (error) {
    return { error: windowReason(workspace, parsed.data, error, locale) };
  }
}
