/**
 * A picture over the whole of an area, for add_picture, crop_picture and
 * replace_picture: what the area is, and the operations that lay the picture over it and
 * cut off what reaches beyond, all in the one step of the tool.
 */
import { z } from "zod";
import { coverBox, KEEPS, type Keep } from "../../shared/document/fill-box.ts";
import { boxOfIds, boxReport } from "../../shared/document/measure.ts";
import {
  bedPlate,
  type Document,
  DocumentError,
  type Id,
  type Picture,
  plateArtboard,
  plateLeft,
  plateTop,
} from "../../shared/document/model.ts";
import { applyAll, type Operation } from "../../shared/document/operations.ts";
import { type Bounds, boundsOf } from "../../shared/document/region.ts";
import { stillAsked, stillAsRead } from "./asked.ts";
import { idsOf, mm, shownPlate } from "./tool-help.ts";
import type { Workspace } from "./workspace.ts";

/** What a picture fills, as the tools take it. */
export const fillInput = z
  .union([
    z.string().min(1),
    z.strictObject({
      x: mm("The left edge"),
      y: mm("The top edge"),
      width: mm("The width").positive(),
      height: mm("The height").positive(),
    }),
  ])
  .describe(
    'What the picture covers from edge to edge, in its proportions, the rest of it cut off, as a photo printed onto a whole canvas: a box in mm on the artboard, "material" for the piece that the photo of the bed found, "plate" for the plate shown, or the id or the name of an object or a group for its box',
  );

export const keepInput = z
  .enum(KEEPS)
  .describe(
    'The end of the picture that stays whole where it is longer than what it fills, so that it is cut at the other: "bottom" cuts at the top alone; "middle", the default, at both ends alike',
  );

/** A box as an error says it. */
const saidBox = (box: Bounds) => {
  const { x, y, width, height } = boxReport(box);
  return `x ${x}, y ${y}, ${width} × ${height} mm`;
};

/** The box of the one piece of material on the bed, on the canvas. */
function materialBox(document: Document): Bounds {
  const { pieces, zone, zoneBy } = document.bed ?? {};
  const found =
    zoneBy !== "user" && pieces && pieces.length > 0
      ? pieces
      : zone && zone.length > 0
        ? [zone]
        : [];
  const at = bedPlate(document);
  const boxes = found.map((loops) => {
    const box = boundsOf(loops) as Bounds;
    return {
      ...box,
      x: box.x + plateLeft(document, at),
      y: box.y + plateTop(document, at),
    };
  });
  const [box, ...more] = boxes;
  if (!box) {
    throw new DocumentError(
      "No photo of the bed found material here: take one with capture_bed, or give a box.",
    );
  }
  if (more.length > 0) {
    throw new DocumentError(
      `The photo of the bed found ${boxes.length} pieces of material, so give the box of the one: ${boxes.map(saidBox).join("; ")}.`,
    );
  }
  return box;
}

/** The box that a picture is to fill, on the canvas in mm. */
export function fillBox(
  workspace: Workspace,
  fill: z.infer<typeof fillInput>,
): Bounds {
  if (typeof fill !== "string") {
    return fill;
  }
  const { document } = workspace.history;
  if (fill === "material") {
    return materialBox(document);
  }
  if (fill === "plate") {
    const at = shownPlate(workspace);
    const { width, height } = plateArtboard(document, at);
    return {
      x: plateLeft(document, at),
      y: plateTop(document, at),
      width,
      height,
    };
  }
  const box = boxOfIds(document, idsOf(document, [fill]));
  if (!box || !(box.width > 0 && box.height > 0)) {
    throw new DocumentError(`${fill} has no area to fill.`);
  }
  return box;
}

/** What the answer of a tool says of a picture that fills an area: its box, and what was cut off where, in mm. */
export interface Filled {
  readonly operations: readonly Operation[];
  readonly report: {
    readonly width: number;
    readonly height: number;
    readonly cut?: Readonly<Record<string, number>>;
  };
}

/**
 * The operations that lay a picture over a box and cut off the rest, by the window, which
 * has its pixels; after `before`, those of the same step that place the picture or
 * change it.
 */
export async function filledWith(
  workspace: Workspace,
  id: Id,
  box: Bounds,
  keep: Keep | undefined,
  before: readonly Operation[] = [],
): Promise<Filled> {
  const { document } = workspace.history;
  const placed = applyAll(document, [...before]).document;
  const picture = placed.objects[id] as Picture;
  const covering = coverBox(picture, box, keep);
  if (!covering) {
    throw new DocumentError(
      `${picture.name} is turned, so that its corners would leave the area free: turn it upright first.`,
    );
  }
  const lay: Operation = { type: "update-object", id, patch: covering.place };
  const { area, cut } = covering;
  const round = (value: number) => Math.round(value * 100) / 100;
  if (!area) {
    return {
      operations: [...before, lay],
      report: { width: round(box.width), height: round(box.height) },
    };
  }
  if (!workspace.geometry) {
    throw new DocumentError(
      "This takes the window of Promptline, which cuts the picture.",
    );
  }
  const answer = await workspace.geometry(
    { kind: "crop", ids: [id], area },
    applyAll(placed, [lay]).document,
  );
  stillAsked(workspace);
  stillAsRead(workspace, document, [id]);
  if (!answer || "unavailable" in answer) {
    throw new DocumentError(
      `${picture.name} couldn't be cut${answer ? `: ${answer.unavailable}` : ""}.`,
    );
  }
  return {
    operations: [...before, lay, ...answer.operations],
    report: {
      width: round(box.width),
      height: round(box.height),
      cut: Object.fromEntries(
        Object.entries(cut)
          .map(([end, length]) => [end, round(length)] as const)
          .filter(([, length]) => length > 0),
      ),
    },
  };
}
