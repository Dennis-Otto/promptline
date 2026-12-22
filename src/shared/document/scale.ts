/**
 * Scaling, mirroring and turning objects as the chat asks for it: by a factor, or to a
 * width, a height or the diameter of their round part, about a point of the box of
 * what they draw or one given, and each part on its own where asked; and the place of
 * that box. Every kind of object takes them, a path and a text as well as a rectangle.
 */
import {
  boxOfIds,
  boxReport,
  LISTED_BOXES,
  ROUND,
  roundOf,
} from "./measure.ts";
import {
  type Document,
  DocumentError,
  type DrawObject,
  type Id,
  type Matrix,
} from "./model.ts";
import type { Operation } from "./operations.ts";
import { transformedPath } from "./path-data.ts";
import { membersOf, partsOf } from "./refs.ts";
import type { Bounds, Point } from "./region.ts";
import {
  multiply,
  scaleAbout,
  type TransformPath,
  type TransformStep,
  transformEdit,
  turnAbout,
} from "./transform.ts";

/** The points of a box that a change can keep where they are. */
export const ANCHORS = [
  "centre",
  "top-left",
  "top",
  "top-right",
  "right",
  "bottom-right",
  "bottom",
  "bottom-left",
  "left",
] as const;

export type Anchor = (typeof ANCHORS)[number];

/** The point of a box at an anchor. */
export function anchorPoint(box: Bounds, anchor: Anchor): Point {
  const across = anchor.endsWith("left")
    ? 0
    : anchor.endsWith("right")
      ? 1
      : 0.5;
  const down = anchor.startsWith("top")
    ? 0
    : anchor.startsWith("bottom")
      ? 1
      : 0.5;
  return [box.x + box.width * across, box.y + box.height * down];
}

/** Which way a change mirrors: side to side, upside down, or both. */
export type Mirror = "horizontal" | "vertical" | "both";

/** What a change does: one size at most, a mirror, a turn, about what. */
export interface Reshape {
  /** The factor of the size, both ways. */
  readonly scale?: number | undefined;
  /** The width or the height of the box of what is drawn, in mm; one alone keeps the proportions. */
  readonly width?: number | undefined;
  readonly height?: number | undefined;
  /** The diameter of the round part, in mm. */
  readonly diameter?: number | undefined;
  /** The point of the box that stays, the middle unless given. */
  readonly about?: Anchor | undefined;
  /** A point on the artboard in mm that stays, in place of one of the box. */
  readonly point?: Point | undefined;
  readonly mirror?: Mirror | undefined;
  /** Degrees to turn by, clockwise on the screen. */
  readonly rotate?: number | undefined;
  /** Whether each part changes on its own, about its own box. */
  readonly each?: boolean | undefined;
}

/** A part that a change scaled, by its factors across and down. */
export interface ReshapedPart {
  readonly ids: readonly Id[];
  readonly scaleX: number;
  readonly scaleY: number;
}

/** The step of a change, the parts that it changed, and the objects it left as they are because they are locked. */
export interface Reshaped extends TransformStep {
  readonly parts: readonly ReshapedPart[];
  readonly locked: readonly Id[];
}

/** The name of objects: of the group that they are, of one, or how many they are. */
export function nameOf(document: Document, ids: readonly Id[]): string {
  const first = document.objects[ids[0] as Id] as DrawObject;
  const group = first.group ? document.groups?.[first.group] : undefined;
  const members = new Set(group ? membersOf(document, group.id) : []);
  if (
    group &&
    members.size === ids.length &&
    ids.every((id) => members.has(id))
  ) {
    return group.name;
  }
  return ids.length === 1 ? first.name : `${ids.length} objects`;
}

/** The factors across and down that a change scales a part by. */
function factorsOf(
  document: Document,
  ids: readonly Id[],
  box: Bounds,
  reshape: Reshape,
): [number, number] {
  const { scale, width, height, diameter } = reshape;
  if (scale !== undefined) {
    return [scale, scale];
  }
  if (diameter !== undefined) {
    const round = roundOf(document, ids);
    if (!round || round.roundness < ROUND) {
      throw new DocumentError(
        `${nameOf(document, ids)} has no round part: ${
          round
            ? `its largest outline lies on a circle along ${Math.round(round.roundness * 100)} % of it, and a round part along ${ROUND * 100} % at least`
            : "it has no closed outline"
        }. Give a width or a height instead.`,
      );
    }
    const factor = diameter / round.diameter;
    return [factor, factor];
  }
  if (
    (width !== undefined && !(box.width > 0)) ||
    (height !== undefined && !(box.height > 0))
  ) {
    throw new DocumentError(
      `${nameOf(document, ids)} is a line without ${width === undefined ? "height" : "width"}, which no factor gives a size; give the other side.`,
    );
  }
  const across = width === undefined ? undefined : width / box.width;
  const down = height === undefined ? undefined : height / box.height;
  return [across ?? down ?? 1, down ?? across ?? 1];
}

/** The label of a change, as the history translates it: by its size first, then its mirror, then its turn. */
function labelOf(reshape: Reshape, sized: boolean, name: string): string {
  return sized
    ? `Scale ${name}`
    : reshape.mirror
      ? `Flip ${name}`
      : `Rotate ${name} by ${reshape.rotate}°`;
}

/**
 * The step that scales, mirrors and turns objects, in this order, about the middle of
 * the box of what they draw or the point given: all as one, or each part on its own
 * about its own box. A locked object stays as it is; a DocumentError where nothing
 * would change, or the call asks for something that can't be.
 */
export function reshapeEdit(
  document: Document,
  ids: readonly Id[],
  reshape: Reshape,
  transformPath: TransformPath = transformedPath,
): Reshaped {
  const sizes = [
    reshape.scale,
    reshape.width ?? reshape.height,
    reshape.diameter,
  ].filter((size) => size !== undefined).length;
  if (sizes > 1) {
    throw new DocumentError(
      "Give one size: a scale, a width or a height (or both), or a diameter.",
    );
  }
  if (sizes === 0 && !reshape.mirror && !reshape.rotate) {
    throw new DocumentError(
      "Give what changes: a scale, a width or a height, a diameter, a mirror or a rotation.",
    );
  }
  if (reshape.point && (reshape.about || reshape.each)) {
    throw new DocumentError(
      "A point is where everything scales and turns about, so it goes without about and each.",
    );
  }
  const locked = ids.filter((id) => document.objects[id]?.locked);
  const open = ids.filter((id) => !locked.includes(id));
  if (open.length === 0) {
    throw new DocumentError(
      `${nameOf(document, ids)} is locked, so it keeps its size, its turn and its place; unlock it first.`,
    );
  }
  const [flipX, flipY] = [
    reshape.mirror === "horizontal" || reshape.mirror === "both" ? -1 : 1,
    reshape.mirror === "vertical" || reshape.mirror === "both" ? -1 : 1,
  ];
  const operations: Operation[] = [];
  const parts = (reshape.each ? partsOf(document, open) : [open]).map(
    (part): ReshapedPart => {
      const box = boxOfIds(document, part);
      if (!box) {
        throw new DocumentError(
          `${nameOf(document, part)} draws nothing yet, so it has no size to change.`,
        );
      }
      const [scaleX, scaleY] = factorsOf(document, part, box, reshape);
      const fixed =
        reshape.point ?? anchorPoint(box, reshape.about ?? "centre");
      const world: Matrix = multiply(
        turnAbout(reshape.rotate ?? 0, fixed),
        scaleAbout(flipX * scaleX, flipY * scaleY, fixed),
      );
      operations.push(
        ...(
          transformEdit(
            document,
            part,
            world,
            "",
            transformPath,
          ) as TransformStep
        ).operations,
      );
      return { ids: part, scaleX, scaleY };
    },
  );
  return {
    label: labelOf(reshape, sizes > 0, nameOf(document, open)),
    operations,
    parts,
    locked,
  };
}

/**
 * What a change did, as the chat reads it: the box of each part after it and its factors,
 * of the first LISTED_BOXES and how many more with the box of them all, and what stayed as
 * it was because it is locked.
 */
export function reshapeReport(after: Document, done: Reshaped) {
  const factor = (value: number) => Math.round(value * 10_000) / 10_000;
  const more = done.parts.length - LISTED_BOXES;
  return {
    parts: done.parts.slice(0, LISTED_BOXES).map((part) => ({
      name: nameOf(after, part.ids),
      ...boxReport(boxOfIds(after, part.ids) as Bounds),
      scaleX: factor(part.scaleX),
      scaleY: factor(part.scaleY),
    })),
    ...(more > 0
      ? {
          more,
          together: boxReport(
            boxOfIds(
              after,
              done.parts.flatMap((part) => part.ids),
            ) as Bounds,
          ),
        }
      : {}),
    ...(done.locked.length > 0 ? { locked: done.locked } : {}),
  };
}

/** The step that moves objects so that the box of what they draw has its left edge or its top edge there. */
export function placeEdit(
  document: Document,
  ids: readonly Id[],
  left: number | undefined,
  top: number | undefined,
): Operation[] {
  const box = boxOfIds(document, ids);
  if (!box) {
    throw new DocumentError(
      `${nameOf(document, ids)} draws nothing yet, so it has no box to place.`,
    );
  }
  const dx = left === undefined ? 0 : left - box.x;
  const dy = top === undefined ? 0 : top - box.y;
  return ids.map((id): Operation => {
    const [a, b, c, d, e, f] = (document.objects[id] as DrawObject).transform;
    return {
      type: "update-object",
      id,
      patch: { transform: [a, b, c, d, tidy(e + dx), tidy(f + dy)] },
    };
  });
}

/** A place to a ten-thousandth of a mm. */
function tidy(value: number): number {
  return Math.round(value * 10_000) / 10_000 + 0;
}
