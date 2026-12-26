/**
 * A picture over the whole of an area, as a photo printed onto a canvas from edge to
 * edge: as large as covers it in its proportions, and what reaches beyond cut off, at
 * the ends that are not to be kept. Which end goes is a matter of what the picture
 * shows, so the user says it, and says it anew without placing the picture again.
 * Plain functions, so that the tests run them without the window.
 */
import { type CropArea, cropArea } from "./image.ts";
import type { Picture } from "./model.ts";
import type { Bounds } from "./region.ts";

/** Which end of a picture stays whole where it is longer than what it fills. */
export const KEEPS = ["middle", "top", "bottom", "left", "right"] as const;
export type Keep = (typeof KEEPS)[number];

/** How much of what reaches beyond lies before the area, across and down. */
const BEFORE: Readonly<Record<Keep, readonly [number, number]>> = {
  middle: [0.5, 0.5],
  top: [0.5, 0],
  bottom: [0.5, 1],
  left: [0, 0.5],
  right: [1, 0.5],
};

/** How much may reach beyond the area at an end and stay, in mm, as rounding leaves it. */
const EVEN = 0.05;

/** How far a side may turn off the level and count as level, as a share of its length. */
const LEVEL = 1e-6;

/** A picture as it covers an area. */
export interface Covering {
  /** Its size and place before the cut. */
  readonly place: Pick<Picture, "width" | "height" | "transform">;
  /** The part of it that stays, in its own mm; null where all of it does. */
  readonly area: CropArea | null;
  /** How much is cut off at each end, as the canvas shows it, in mm. */
  readonly cut: Readonly<Record<"top" | "bottom" | "left" | "right", number>>;
}

const tidy = (value: number) => Math.round(value * 10_000) / 10_000 + 0;

/**
 * How a picture covers an area in mm on the artboard, the end that is kept whole; null
 * for one that is turned by another angle than a quarter, whose corners would leave
 * the area free.
 */
export function coverBox(
  picture: Picture,
  box: Bounds,
  keep: Keep = "middle",
): Covering | null {
  const [a, b, c, d] = picture.transform;
  const { width, height } = picture;
  const size = Math.hypot(a, b) + Math.hypot(c, d);
  const small = (value: number) => Math.abs(value) <= LEVEL * size;
  if (!((small(b) && small(c)) || (small(a) && small(d)))) {
    return null;
  }
  const across = Math.abs(a) * width + Math.abs(c) * height;
  const down = Math.abs(b) * width + Math.abs(d) * height;
  const factor = Math.max(box.width / across, box.height / down);
  const [w, h] = [width * factor, height * factor];
  const [over, below] = [
    across * factor - box.width,
    down * factor - box.height,
  ];
  const [left, top] = [over * BEFORE[keep][0], below * BEFORE[keep][1]];
  const place = {
    width: tidy(w),
    height: tidy(h),
    transform: [
      a,
      b,
      c,
      d,
      // Its corner where the sides that a mirror or a turn sends back begin.
      tidy(box.x - left - Math.min(0, a * w) - Math.min(0, c * h)),
      tidy(box.y - top - Math.min(0, b * w) - Math.min(0, d * h)),
    ] as const,
  };
  return {
    place,
    area:
      over <= EVEN && below <= EVEN
        ? null
        : cropArea(
            { ...picture, ...place },
            [box.x, box.y],
            [box.x + box.width, box.y + box.height],
          ),
    cut: {
      top,
      bottom: below - top,
      left,
      right: over - left,
    },
  };
}
