/**
 * What stands before the camera for what a design is made into, and from where the
 * camera looks at it: the scene with the marks of the design on it, the background that
 * suits it, and the frames of a picture, of a turn, or of a sway before a wall.
 */
import { frameOf } from "../document/assembly.ts";
import type { Look } from "../document/look.ts";
import { type Document, plateCornerOf } from "../document/model.ts";
import { lookByName } from "../document/own-look.ts";
import type { Point } from "../document/path-data.ts";
import type { Bounds } from "../document/region.ts";
import { type FaceLayer, faceLayers, type SolidModel } from "../solid/model.ts";
import { packedLines, shapeForm } from "../solid/packed.ts";
import {
  PRODUCT_BACKGROUNDS,
  type ProductAsk,
  type ProductBackground,
  type ProductLook,
  type ProductPlan,
  productAngles,
  productDocument,
  productLook,
  timing,
} from "../solid/product.ts";
import type { Pose } from "../solid/views.ts";
import {
  type Goods,
  type GoodsBase,
  markSpans,
  type Plate,
  vesselLook,
  vesselTurn,
} from "./goods.ts";
import { sheetBack } from "./pieces.ts";
import type { LightBase, ProductScene } from "./scene.ts";
import { moreTurns, vesselShape } from "./vessel.ts";

/** What is made into something else than plates put together, which render_3d draws. */
export type MadeGoods = Exclude<Goods, { readonly kind: "piece" }>;

/** The id of the one plate of a scene. */
const PLATE = "plate";

/** The marks on a box of a plate of the design, burnt in where a laser made them. */
function boxLayers(
  document: Document,
  plate: number,
  box: Bounds,
): readonly FaceLayer[] {
  const { x, y, width, height } = box;
  return (
    faceLayers(document, {
      plate,
      box,
      outline: [
        [x, y],
        [x + width, y],
        [x + width, y + height],
        [x, y + height],
      ],
    }) ?? []
  );
}

/** A plate alone as a model, upright with its front to the camera, its bottom on z = 0 and its middle at x = 0. */
function uprightModel(document: Document, sheet: Plate): SolidModel {
  const { box, thickness } = sheet;
  const { x, y, width, height } = box;
  const local = (points: readonly Point[]) =>
    points.map(([px, py]): Point => [px - x, py - y]);
  const outline = local(sheet.outline);
  const holes = sheet.holes.map(local);
  const { id, name, plate } = sheet;
  return {
    parts: [
      {
        id: PLATE,
        key: id,
        form: shapeForm(packedLines(outline, holes), width, height),
        name,
        width,
        height,
        outline,
        holes,
        frame: frameOf({
          at: [-width / 2, 0, height],
          facing: "front",
          turn: 0,
        }),
        facing: "front",
        front: faceLayers(productDocument(document), {
          plate,
          box,
          outline: sheet.outline,
        }),
        back: null,
        on: null,
      },
    ],
    joints: [],
    thickness,
    thicknessKnown: true,
    assembled: false,
    min: [-width / 2, 0, 0],
    max: [width / 2, thickness, height],
  };
}

/** The wood of a base of wood. */
const BEECH = lookByName("beech") as Look;

/** A base as the picture shows it: of beech, or painted black. */
function lightBase({ stand, ...base }: GoodsBase): LightBase {
  return {
    ...base,
    ...(stand === "wood"
      ? { wood: BEECH.sheet, grain: BEECH.grain }
      : { wood: "#2a2b2e", grain: null }),
  };
}

/** How far a second mug is turned, in degrees, so that its handle stands out to the right. */
const SECOND_TURN = 72;

/** From which turn on, in degrees, a mug shows its own handle beside its wall. */
const HANDLE_SHOWS = 38;

/** Whether the picture of a vessel hides its handle, seen from a turn of so many degrees. */
export function hidesHandle(goods: MadeGoods, turn: number): boolean {
  if (!("vessel" in goods) || goods.vessel.handle <= 0) {
    return false;
  }
  const round = Math.abs((((turn % 360) + 540) % 360) - 180);
  return round < HANDLE_SHOWS;
}

/** The scene of what a design is made into; the points of a crystal come from the work that makes them. */
export function goodsScene(
  document: Document,
  goods: MadeGoods,
  {
    points = new Float32Array(),
    second = false,
  }: {
    readonly points?: Float32Array | undefined;
    /** Whether a second mug behind the first shows the handle. */
    readonly second?: boolean;
  } = {},
): ProductScene {
  switch (goods.kind) {
    case "crystal": {
      const { width, height, depth, shape, base } = goods;
      return {
        kind: "crystal",
        block: { width, height, depth, shape },
        points,
        base: base && lightBase(base),
      };
    }
    case "canvas":
    case "panel": {
      const { box, plate, depth, sheet, side, kind } = goods;
      return {
        kind: "panel",
        face: {
          width: box.width,
          height: box.height,
          layers: boxLayers(productDocument(document), plate, box),
          burnt: productLook(document).burnt,
        },
        made: kind,
        depth,
        sheet,
        side,
      };
    }
    case "flat": {
      const look: ProductLook = {
        ...productLook(document),
        ...(goods.colour === null
          ? {}
          : { wood: goods.colour, grain: null, clear: false }),
      };
      return {
        kind: "plates",
        alone: true,
        model: uprightModel(document, goods.sheet),
        look,
      };
    }
    case "night-light": {
      const { base, sheet, sunk } = goods;
      return {
        kind: "night-light",
        model: uprightModel(document, sheet),
        look: productLook(document),
        sunk,
        base: lightBase(base),
      };
    }
    default: {
      const { vessel, colour, bare, engraved, engrave, plate } = goods;
      const [x, y] = plateCornerOf(document, plate);
      const { width, height } = document.artboard;
      return {
        kind: "vessel",
        vessel,
        face: {
          width,
          height,
          layers: boxLayers(
            productDocument(document, vesselLook(colour, engrave)),
            plate,
            { x, y, width, height },
          ),
          burnt: productLook(document).burnt,
        },
        colour,
        bare,
        engraved,
        engrave,
        second: second ? SECOND_TURN : null,
      };
    }
  }
}

/** The background that suits what a design is made into, unless asked. */
export function goodsBackground(goods: Goods): ProductBackground {
  switch (goods.kind) {
    case "crystal":
      return "dark";
    case "night-light":
      return goods.base.lit ? "dark" : "grey";
    case "canvas":
    case "panel":
      return "wall";
    case "piece":
    case "flat":
      return "white";
    default:
      // Frosted glass shows in the dark, a print on glass before a light ground.
      return goods.vessel.body === "glass"
        ? goods.engraved
          ? "dark"
          : "grey"
        : "white";
  }
}

/**
 * The backgrounds that a picture of what a design is made into can have: a wall behind
 * what hangs on one alone, and no clear one behind a light that is on, which shows in
 * the dark.
 */
export function backgroundsOf(goods: Goods): readonly ProductBackground[] {
  const hangs = ["canvas", "panel", "flat"].includes(goods.kind);
  const glows = goods.kind === "night-light" && goods.base.lit;
  return PRODUCT_BACKGROUNDS.filter(
    (background) =>
      (background !== "wall" || hangs) &&
      (background !== "transparent" || !glows),
  );
}

/** From where the camera looks unless asked: degrees round from the front and above. */
function goodsView(
  document: Document,
  goods: MadeGoods,
  wall: boolean,
): { readonly turn: number; readonly tilt: number } {
  switch (goods.kind) {
    case "crystal":
      return { turn: 24, tilt: 11 };
    case "night-light":
      return { turn: 20, tilt: 9 };
    case "canvas":
    case "panel":
    case "flat":
      return wall ? { turn: 20, tilt: 3 } : { turn: 26, tilt: 9 };
    default:
      return {
        turn: vesselTurn(document, goods.plate, goods.vessel.handle),
        tilt: { mug: 15, tumbler: 11, bottle: 7, glass: 10, "wine-glass": 7 }[
          goods.kind
        ],
      };
  }
}

/** How high and how far round what a design is made into reaches, in mm. */
function reachOf(goods: MadeGoods): {
  readonly height: number;
  readonly round: number;
} {
  switch (goods.kind) {
    case "crystal":
      return {
        height: goods.height + (goods.base?.height ?? 0),
        round: Math.hypot(goods.width, goods.depth) / 2,
      };
    case "canvas":
    case "panel":
      return { height: goods.box.height, round: goods.box.width / 2 };
    case "flat":
      return {
        height: goods.sheet.box.height,
        round: goods.sheet.box.width / 2,
      };
    case "night-light":
      return {
        height: goods.sheet.box.height + goods.base.height - goods.sunk,
        round: goods.base.width / 2,
      };
    default: {
      const { height, radius } = vesselShape(goods.vessel);
      return { height, round: radius };
    }
  }
}

/** The plan of a picture or a turn of what a design is made into: a sway from side to side of what hangs on a wall. */
export function goodsPlan(
  document: Document,
  goods: MadeGoods,
  ask: ProductAsk,
): ProductPlan {
  const wall = ask.background === "wall";
  const view = goodsView(document, goods, wall);
  const [yaw, pitch] = productAngles(
    ask.look
      ? ask
      : {
          look: null,
          turn: ask.turn ?? view.turn,
          tilt: ask.tilt ?? view.tilt,
        },
  );
  const { height, round } = reachOf(goods);
  const base = {
    pose: {},
    floor: 0,
    target: [0, 0, height / 2] as const,
    radius: Math.hypot(height / 2, round),
  };
  const frame = (heading: number) => ({
    shown: [PLATE],
    moves: {},
    yaw: heading,
    pitch,
  });
  if (ask.motion === "still") {
    return { ...base, frames: [frame(yaw)], delay: 0, turning: false };
  }
  const { frames, seconds } = timing(ask, 1);
  return {
    ...base,
    frames: Array.from({ length: frames }, (_, at) => {
      const share = (2 * Math.PI * at) / frames;
      return frame(wall ? yaw * Math.cos(share) : yaw + share);
    }),
    delay: Math.round((seconds * 1000) / frames),
    turning: true,
  };
}

/** A picture of a product from another side, beside the first. */
export interface FurtherView {
  readonly turn: number;
  readonly tilt?: number;
  /** Whether the light of its base is on, and what lies behind it. */
  readonly lit?: boolean;
  readonly background?: ProductBackground;
  /** Of a flat sheet its back, straight from there. */
  readonly back?: true;
}

/**
 * What else a customer looks at beside the first picture, taken from a turn of so many
 * degrees or from the best side: the sides of a vessel that it hides, an acrylic by day
 * with its light off, and what is flat straight from the front, as it is drawn, and from
 * the back where the drawing has one.
 */
export function furtherViews(
  document: Document,
  goods: Goods,
  turn?: number,
): readonly FurtherView[] {
  switch (goods.kind) {
    case "piece":
      return [];
    case "night-light":
      return goods.base.lit
        ? [{ turn: 0, tilt: 3, lit: false, background: "grey" }]
        : [];
    case "crystal":
    case "canvas":
    case "panel":
      return [{ turn: 0, tilt: 0 }];
    case "flat":
      return [
        { turn: 0, tilt: 0 },
        ...(sheetBack(document, goods.sheet)
          ? [{ turn: 0, tilt: 0, back: true as const }]
          : []),
      ];
    default:
      return moreTurns(
        markSpans(document, goods.plate),
        goods.vessel.handle,
        turn ?? vesselTurn(document, goods.plate, goods.vessel.handle),
      ).map((side) => ({ turn: side }));
  }
}

/** Whether a picture asks for the parts of a piece: coming in, apart, a few of them, or moved. */
export function showsParts(ask: {
  readonly motion?: ProductAsk["motion"] | undefined;
  readonly apart?: boolean | undefined;
  readonly parts?: number | null | undefined;
  readonly pose?: Pose | undefined;
}): boolean {
  return (
    ask.motion === "assembly" ||
    ask.apart === true ||
    (ask.parts ?? null) !== null ||
    Object.keys(ask.pose ?? {}).length > 0
  );
}

/** Why a picture can't be made of what a design is made into as asked, each reason. */
export function goodsReasons(
  goods: Goods,
  ask: Pick<ProductAsk, "motion" | "background" | "apart" | "parts" | "pose">,
): string[] {
  const reasons: string[] = [];
  if (goods.kind !== "piece" && showsParts(ask)) {
    reasons.push(
      `The design is made into a ${goods.kind}, which has no parts to put together, to move or to show apart: take a picture or a turntable without parts, pose and apart, or give made_into piece for plates that are assembled.`,
    );
  }
  const { background } = ask;
  if (!backgroundsOf(goods).includes(background)) {
    reasons.push(
      background === "wall"
        ? `A ${goods.kind} doesn't hang on a wall: take the background white, grey, dark or transparent.`
        : "The light of a night light shows in the dark, which a clear background isn't: take dark, or lit false.",
    );
  }
  return reasons;
}
