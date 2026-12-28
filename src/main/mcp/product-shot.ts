/**
 * A product picture as the tools take one, of whatever the design is made into: what the
 * drawing gives and the user says, checked, planned and drawn by the window. The tool of
 * the pictures offers its file; the sheet that a customer approves shows it.
 */
import { z } from "zod";
import { fromTheFront } from "../../shared/document/from-behind.ts";
import { colourByName } from "../../shared/document/own-look.ts";
import {
  GOODS,
  type Goods,
  type GoodsFound,
  type GoodsInput,
  goodsOf,
  STANDS,
} from "../../shared/product/goods.ts";
import {
  goodsBackground,
  goodsPlan,
  goodsReasons,
  goodsScene,
  hidesHandle,
  showsParts,
} from "../../shared/product/goods-scene.ts";
import { fromBack, isAssembled } from "../../shared/product/pieces.ts";
import type { ProductScene } from "../../shared/product/scene.ts";
import { BODIES } from "../../shared/product/vessel.ts";
import {
  type ProductAsk,
  type ProductInput,
  type ProductPlan,
  productAsk,
  productDocument,
  productLook,
  productPlan,
  productSize,
} from "../../shared/solid/product.ts";
import type { Pose } from "../../shared/solid/views.ts";
import { crystalShown } from "../crystal-window.ts";
import type { ProductFile } from "../product.ts";
import { viewPoses } from "../solidcraft/build.ts";
import { libraryOf } from "./material-help.ts";
import {
  bareModel,
  bareProblems,
  checked,
  type jointAt,
  modelForPictures,
  NO_VIEW,
  noLayersHiddenForViews,
  notDrawn,
  refusedFor,
} from "./model-stills.ts";
import type { Workspace } from "./workspace.ts";

/** A size in mm of what is made. */
const size = (least: number, most: number) =>
  z.number().min(least).max(most).optional();

/** What the design is made into, as each tool that shows it takes it; all of it is optional. */
export const GOODS_INPUT = {
  made_into: z
    .enum(GOODS)
    .optional()
    .describe(
      "What the design is made into, chosen from the machine, the material and the drawing unless given: piece: plates that are assembled, as place_parts placed them; mug, tumbler, bottle, glass or wine-glass: the design round it, the artboard its unrolled surface; crystal: the points inside its block; canvas: printed on a frame; panel: a thin plate, such as an aluminium picture, held off the wall; flat: one plate as cut, such as a sign, a tag, a bauble or a coaster; night-light: a clear acrylic plate that stands in a lit base",
    ),
  piece: z
    .number()
    .int()
    .min(1)
    .max(200)
    .optional()
    .describe(
      "Which one, counted from 1, where the design holds several: of the parts that are cut for flat and night-light, else the plate; the first unless given",
    ),
  body: z
    .enum(BODIES)
    .optional()
    .describe(
      "What a mug, a tumbler, a bottle or a glass is made of; as the name of the material says it unless given, else ceramic for a mug, steel for a tumbler and a bottle, clear glass for a glass",
    ),
  color: z
    .string()
    .min(3)
    .max(40)
    .optional()
    .describe(
      "The colour of the mug, of the coat of a tumbler, or of the sheet, as #rrggbb or a plain word such as black or navy blue; as the material says it unless given",
    ),
  width: size(10, 2000).describe(
    "The width in mm of a canvas, a panel or a sheet that the drawing has no outline of; the artboard unless given",
  ),
  height: size(10, 2000).describe(
    "The height in mm: of a mug, a tumbler, a bottle or a glass its whole height with the stem or the neck, of a canvas, a panel or a sheet its height",
  ),
  depth: size(0.5, 200).describe(
    "The depth in mm of the frame of a canvas (18 unless given), or the thickness of a panel or a plate",
  ),
  light: z
    .string()
    .min(3)
    .max(40)
    .optional()
    .describe(
      "The colour of the light of a base, as #rrggbb, warm, white or a plain word such as blue; warm for a night light and white for a crystal unless given",
    ),
  lit: z
    .boolean()
    .optional()
    .describe("Whether the light of the base is on; true unless given"),
  stand: z
    .enum(STANDS)
    .optional()
    .describe(
      "The base with the light: wood (unless given for a night light), black, or none (unless given for a crystal)",
    ),
  base: z
    .object({
      width: z.number().min(10).max(600),
      depth: z.number().min(10).max(600),
      height: z.number().min(5).max(200),
    })
    .optional()
    .describe("The size of the base in mm; to fit unless given"),
  from_behind: z
    .boolean()
    .optional()
    .describe(
      "Whether the drawing is mirrored, as clear flat sheets or a night light are engraved or printed from behind: the picture then shows it from the front, as the customer sees it. As the texts of the drawing say unless given, so give it only where its letters are outlines or a picture",
    ),
  second: z
    .boolean()
    .optional()
    .describe(
      "Whether a second mug behind the first shows the handle, where the side with the design hides it; true unless given",
    ),
};

/** What a tool took of what the design is made into. */
export type GoodsArgs = z.infer<z.ZodObject<typeof GOODS_INPUT>>;

/** The colours of light by a plain word: those of lamps, which are clearer than those of things. */
const LIGHTS: readonly (readonly [RegExp, string])[] = [
  [/warm/, "#ffd9a0"],
  [/white|weiß|weiss|cold|kalt|cool/, "#eaf2ff"],
  [/orange/, "#ff8f35"],
  [/yellow|gelb/, "#ffd23c"],
  [/turquoise|t(?:ü|ue)rkis|petrol|cyan/, "#2fd6d8"],
  [/pink|rosa|magenta/, "#ff5fb0"],
  [/purple|violet|lila/, "#9b5cff"],
  [/green|gr(?:ü|ue)n/, "#3fe07a"],
  [/blue|blau/, "#3d76ff"],
  [/\bred\b|\brot/, "#ff4a3d"],
];

/** A colour as #rrggbb, or by a plain word; null where it is neither. */
function colourOf(
  said: string,
  words: readonly (readonly [RegExp, string])[] = [],
): string | null {
  const plain = said.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(plain)) {
    return plain;
  }
  return words.find(([word]) => word.test(plain))?.[1] ?? colourByName(plain);
}

/** What a tool took, as the drawing takes it, with each colour that isn't one. */
export function goodsInput(args: GoodsArgs): {
  readonly input: GoodsInput;
  readonly reasons: readonly string[];
} {
  const reasons: string[] = [];
  const colour = (
    said: string | undefined,
    words?: readonly (readonly [RegExp, string])[],
  ) => {
    const found = said === undefined ? undefined : colourOf(said, words);
    if (found === null) {
      reasons.push(
        `"${said}" is no colour that Promptline knows: give it as #rrggbb, or as a plain word such as black, white, blue or red.`,
      );
    }
    return found ?? undefined;
  };
  const { made_into, piece, body, width, height, depth, lit, stand, base } =
    args;
  return {
    input: {
      kind: made_into,
      piece,
      body,
      colour: colour(args.color),
      width,
      height,
      depth,
      light: colour(args.light, LIGHTS),
      lit,
      stand,
      base,
    },
    reasons,
  };
}

/** What a picture shows, as its tool asks for it and as the drawing says it. */
export function shotGoods(
  workspace: Workspace,
  args: GoodsArgs,
  /** Whether the picture asks for the parts of a piece, which only plates put together have. */
  parts = false,
): GoodsFound {
  const { input, reasons } = goodsInput(args);
  const found = goodsOf(
    fromTheFront(workspace.history.document, args.from_behind),
    input.kind === undefined && parts ? { ...input, kind: "piece" } : input,
    libraryOf(workspace),
  );
  return { ...found, reasons: [...reasons, ...found.reasons] };
}

/** How a picture is asked for by a tool: how it shows, and what the design is made into. */
export type ShotArgs = GoodsArgs &
  ProductInput & {
    readonly pose?: readonly z.infer<typeof jointAt>[] | undefined;
    readonly bare?: string | undefined;
    /** Of a flat sheet its back, as the page to approve shows it beside the front. */
    readonly back?: boolean | undefined;
  };

/** A product picture that the window drew, with what it shows. */
export interface ProductShot {
  readonly made: ProductFile;
  readonly ask: ProductAsk;
  readonly goods: Goods;
  /** How many of them the drawing gives, which piece chooses from. */
  readonly count: number;
  readonly plan: ProductPlan;
  readonly width: number;
  readonly height: number;
  /** How long the window took, in ms. */
  readonly ms: number;
}

/** What of a scene a user asked to leave out: the marks on its faces. */
function bareScene(scene: ProductScene): ProductScene {
  switch (scene.kind) {
    case "plates":
    case "night-light":
      return { ...scene, model: bareModel(scene.model) };
    case "crystal":
      return { ...scene, points: new Float32Array() };
    default:
      return { ...scene, face: { ...scene.face, layers: [] } };
  }
}

/** The scene and the plan of plates that are put together, as render_3d has them; null with a reason. */
function plates(
  workspace: Workspace,
  args: ShotArgs,
  ask: ProductAsk | null,
  reasons: string[],
): { readonly scene: ProductScene; readonly plan: ProductPlan } | null {
  const drawn = workspace.history.document;
  // What is put together stands as it was placed; plates that lie there are seen from the front.
  const document = isAssembled(drawn)
    ? drawn
    : fromTheFront(drawn, args.from_behind);
  const {
    reasons: lacking,
    model,
    order,
  } = modelForPictures(
    workspace,
    true,
    args.bare,
    "A product picture",
    productDocument(document),
  );
  reasons.unshift(...lacking);
  if (
    ask?.motion === "assembly" &&
    model &&
    Math.min(ask.parts ?? order.length, order.length) < 2
  ) {
    reasons.push(
      "An assembly takes 2 parts at least, and the model shows 1: place the parts with place_parts, or take a picture or a turntable.",
    );
  }
  return model && ask
    ? {
        scene: {
          kind: "plates",
          alone: false,
          model,
          look: productLook(document),
        },
        plan: productPlan(model, order, ask),
      }
    : null;
}

/**
 * Draws a product picture or an animation of what the design is made into, in the
 * window, each reason why it can't at once: where the design is plates put together, by
 * the checks of render_3d. `lead` says what waits, such as "The product picture waits".
 */
export async function productShot(
  workspace: Workspace,
  args: ShotArgs,
  lead: string,
): Promise<ProductShot> {
  const { product, history } = workspace;
  const document = fromTheFront(history.document, args.from_behind);
  const reasons: string[] = [];
  if (!product) {
    reasons.push(
      "This client draws no 3D pictures: the window of Promptline does.",
    );
  }
  let pose: Pose = {};
  checked(reasons, () => {
    pose = viewPoses(history.document, {
      ...NO_VIEW,
      pose: Object.fromEntries(
        (args.pose ?? []).map((each) => [each.joint, each.at]),
      ),
    }).pose;
  });
  // Who asks for the parts coming in, or for a lid open, means the plates put together.
  const {
    goods: front,
    count,
    reasons: wrong,
  } = shotGoods(
    workspace,
    args,
    args.pose !== undefined || showsParts({ ...args, pose }),
  );
  reasons.push(...wrong);
  const goods = args.back ? fromBack(document, front) : front;
  const { ask, reasons: refused } = productAsk(
    { ...args, background: args.background ?? goodsBackground(goods) },
    pose,
  );
  reasons.push(...refused);
  reasons.push(...(ask ? goodsReasons(goods, ask) : []));
  let shown: {
    readonly scene: ProductScene;
    readonly plan: ProductPlan;
  } | null = null;
  if (goods.kind === "piece") {
    shown = plates(workspace, args, ask, reasons);
  } else {
    checked(reasons, () => noLayersHiddenForViews(workspace));
    reasons.push(...bareProblems(workspace, args.bare));
    if (ask && reasons.length === 0) {
      const plan = goodsPlan(document, goods, ask);
      const crystal =
        goods.kind === "crystal"
          ? await crystalShown(
              document,
              goods.plate,
              workspace.work,
              workspace.decodePicture,
            )
          : null;
      shown = {
        plan,
        scene: goodsScene(document, goods, {
          points: crystal?.points,
          // One camera on one side: a turn shows the handle by itself.
          second:
            (args.second ?? true) &&
            ask.motion === "still" &&
            ask.look === null &&
            ask.turn === null &&
            hidesHandle(
              goods,
              ((plan.frames[0]?.yaw as number) * -180) / Math.PI,
            ),
        }),
      };
    }
  }
  if (reasons.length > 0 || !shown || !ask || !product) {
    throw refusedFor(reasons, lead);
  }
  const { width, height } = productSize(ask.shape, ask.format, ask.pixels);
  const started = Date.now();
  const made = await product({
    scene: args.bare === undefined ? shown.scene : bareScene(shown.scene),
    plan: shown.plan,
    background: ask.background,
    format: ask.format,
    width,
    height,
  });
  if ("unavailable" in made) {
    throw refusedFor(
      [notDrawn("The product picture wasn't", made.unavailable)],
      lead,
    );
  }
  return {
    made,
    ask,
    goods,
    count,
    plan: shown.plan,
    width,
    height,
    ms: Date.now() - started,
  };
}
