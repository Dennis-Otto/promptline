/**
 * A picture made into one that goes all the way round a cup: its ends joined here on the
 * computer, where they are alike enough, or by a bridge that the picture model paints
 * between them, laid in where nobody sees it; and then the picture as the cup takes it,
 * begun where it is calmest. Plain functions on pixels in RGBA, for the thread of the
 * long work and the tests.
 */
import type { Pixels } from "../png.ts";
import { resized } from "../region-edit.ts";
import { bestCut, laidIn } from "./blend.ts";
import { beside, columnsOf, round, rowsOf } from "./pixels.ts";
import { type BridgePlan, bridgePlan } from "./plan.ts";
import { type Seam, seamAt } from "./seam.ts";

/** A picture that goes round, how its ends join, and where its middle lies. */
export interface Ring {
  readonly pixels: Pixels;
  readonly seam: Seam;
  /** Who joined them: nobody, as they ran on already, this computer, or the picture model. */
  readonly by: "own" | "here" | "model";
  /** The column in the middle of the picture that it was made from, which its motif lies round. */
  readonly middle: number;
}

/** The worse of two joins. */
function worse(a: Seam, b: Seam): Seam {
  return Math.max(a.tone, a.line) >= Math.max(b.tone, b.line) ? a : b;
}

/** The picture with each column moved down by a share of `by` rows, none at its middle, the more the farther from it, and the rows that miss a pixel then left out. */
function sheared(pixels: Pixels, by: number): Pixels {
  if (by === 0) {
    return pixels;
  }
  const { width, height, rgba } = pixels;
  const lost = Math.ceil(Math.abs(by) / 2);
  const rows = height - 2 * lost;
  const out = new Uint8Array(width * rows * 4);
  for (let x = 0; x < width; x += 1) {
    const down = by * ((x + 0.5) / width - 0.5);
    for (let y = 0; y < rows; y += 1) {
      const place = y + lost - down;
      const above = Math.max(0, Math.min(height - 1, Math.floor(place)));
      const below = Math.min(height - 1, above + 1);
      const share = place - above;
      const to = (y * width + x) * 4;
      for (let channel = 0; channel < 4; channel += 1) {
        out[to + channel] = Math.round(
          (rgba[(above * width + x) * 4 + channel] as number) * (1 - share) +
            (rgba[(below * width + x) * 4 + channel] as number) * share,
        );
      }
    }
  }
  return { width, height: rows, rgba: out };
}

/** How far the ends of a picture lie over each other, in shares of its width, to look for where they are alike. */
const OVERLAPS = [0.06, 0.08, 0.1, 0.12, 0.14, 0.16, 0.18, 0.2, 0.22, 0.24];

/** How far apart in height the ends may lie, in shares of the height, which a slant that nobody sees over the whole width makes up. */
const SLANT = 0.024;

/** The rows of the small picture that the ends are looked for on. */
const SOUGHT = 128;

/** What the best cut between two pictures leaves, for each row. */
function costOf(a: Pixels, b: Pixels): number {
  const cut = bestCut(a, b);
  let sum = 0;
  for (let y = 0; y < a.height; y += 1) {
    const at = (y * a.width + (cut[y] as number)) * 4;
    for (let channel = at - 4; channel < at + 4; channel += 1) {
      sum += ((a.rgba[channel] as number) - (b.rgba[channel] as number)) ** 2;
    }
  }
  return sum / a.height;
}

/** How many of the ways that look best on the small copy are tried on the picture itself, where a thin line shows. */
const TRIED = 8;

/**
 * The picture slanted, and how far its ends lie over each other, where the best cut
 * between them leaves the least: looked for on a small copy, and of the best there the
 * one that is best on the picture itself, as a thin line, such as a horizon, is lost on
 * a small one.
 */
function bestOverlap(pixels: Pixels): { level: Pixels; overlap: number } {
  const scale = Math.min(1, SOUGHT / pixels.height);
  const small = resized(
    pixels,
    Math.max(16, Math.round(pixels.width * scale)),
    Math.max(1, Math.round(pixels.height * scale)),
  );
  const most = Math.ceil(small.height * SLANT);
  const cost = (level: Pixels, share: number, slant: number) => {
    const overlap = Math.max(2, Math.round(level.width * share));
    return (
      costOf(
        columnsOf(level, level.width - overlap, overlap),
        columnsOf(level, 0, overlap),
      ) *
      // Straight and little lost where that is as good.
      (1 + 0.05 * Math.abs(slant) + share)
    );
  };
  const ways: { cost: number; share: number; slant: number }[] = [];
  for (let slant = -most; slant <= most; slant += 1) {
    const level = sheared(small, slant);
    for (const share of OVERLAPS) {
      ways.push({ cost: cost(level, share, slant), share, slant });
    }
  }
  const order = (a: { cost: number }, b: { cost: number }) => a.cost - b.cost;
  const tried = [
    ...ways.sort(order).slice(0, TRIED),
    // The best that stands straight, as a level horizon wants it.
    ...ways.filter(({ slant }) => slant === 0).slice(0, 2),
  ].map(({ share, slant }) => {
    const level = sheared(pixels, slant / scale);
    return { cost: cost(level, share, slant), level, share };
  });
  const [{ level, share }] = tried.sort(order) as [(typeof tried)[number]];
  return { level, overlap: Math.max(2, Math.round(level.width * share)) };
}

/** How far into the picture a difference between its ends spreads, as a share of its width. */
const SPREAD = 0.35;

/**
 * The ends of a picture joined here: laid over each other where they are most alike,
 * cut where they differ least, and what they still differ by spread far into the picture.
 * It comes out narrower by what the ends lie over each other.
 */
export function joinedHere(picture: Pixels): Ring {
  const { level, overlap } = bestOverlap(picture);
  const { width, height } = level;
  const right = columnsOf(level, width - overlap, overlap);
  const left = columnsOf(level, 0, overlap);
  const cut = bestCut(right, left);
  const reach = overlap + Math.round(width * SPREAD);
  // Where the join is, and as far as what differs spreads: the right end up to the cut.
  const fresh = columnsOf(level, 0, reach);
  const old = beside([right, columnsOf(level, overlap, reach - overlap)]);
  const kept = new Uint8Array(reach * height);
  for (let y = 0; y < height; y += 1) {
    kept.fill(1, y * reach, y * reach + (cut[y] as number));
    kept[y * reach + reach - 1] = 1;
  }
  const pixels = beside([
    laidIn(old, fresh, kept),
    columnsOf(level, reach, width - overlap - reach),
  ]);
  return {
    pixels,
    seam: seamAt(pixels, 0, cut),
    by: "here",
    middle: Math.round(width / 2),
  };
}

/** How much wider than the way round a picture may be that goes round as it is, which is made up by its width. */
const NEARLY = 1.01;

/**
 * The ends of a picture joined without the picture model, for a cup whose way round is so
 * many times its height: as they are, where they join already, as those of a pattern or
 * of a picture that the model made well; else joined here, a picture that is too wide
 * from its middle.
 */
export function ringHere(picture: Pixels, ratio: number): Ring {
  const { width, height } = picture;
  if (width <= height * ratio * NEARLY) {
    const seam = seamAt(picture);
    if (!seam.visible) {
      return {
        pixels: picture,
        seam,
        by: "own",
        middle: Math.round(width / 2),
      };
    }
  }
  const wanted = Math.min(
    width,
    Math.round((height * ratio) / (1 - (OVERLAPS[0] as number))),
  );
  return joinedHere(
    columnsOf(picture, Math.floor((width - wanted) / 2), wanted),
  );
}

/** The share of the height of a picture that shows on a cup once its ends are joined. */
export function shownOf(picture: Pixels, ring: Ring, ratio: number): number {
  return Math.min(
    1,
    Math.min(ring.pixels.height, ring.pixels.width / ratio) / picture.height,
  );
}

/** The least width of a picture that is bridged, as a share of its height: of a narrower one, its top and its bottom go. */
const NARROWEST = 0.6;

/** The picture as it is bridged: its middle rows where it is too narrow for them all. */
function bridged(picture: Pixels): Pixels {
  const rows = Math.min(picture.height, Math.round(picture.width / NARROWEST));
  return rowsOf(picture, Math.floor((picture.height - rows) / 2), rows);
}

/** What the picture model gets to paint a bridge: the ends of the picture with a gap between them, and where the gap is. */
export interface BridgeCanvas {
  /** The picture's right end, the gap, softly filled from both sides, and its left end. */
  readonly canvas: Pixels;
  /** 1 in the gap and 0 beside it. */
  readonly region: Float32Array;
  readonly plan: BridgePlan;
}

/** The columns of a picture that a bridge keeps, from its middle. */
function keptOf(picture: Pixels, plan: BridgePlan): Pixels {
  return columnsOf(
    picture,
    Math.floor((picture.width - plan.kept) / 2),
    plan.kept,
  );
}

/** The picture for the model that paints the bridge between the ends of a picture, as high as the picture. */
export function bridgeCanvas(whole: Pixels, ratio: number): BridgeCanvas {
  const picture = bridged(whole);
  const { height } = picture;
  const plan = bridgePlan(picture.width, height, ratio);
  const { canvas: width, side, bridge } = plan;
  const kept = keptOf(picture, plan);
  const ends = beside([
    columnsOf(kept, -side, side),
    { width: bridge, height, rgba: new Uint8Array(bridge * height * 4) },
    columnsOf(kept, 0, side),
  ]);
  const given = new Uint8Array(width * height).fill(1);
  const region = new Float32Array(width * height);
  for (let y = 0; y < height; y += 1) {
    given.fill(0, y * width + side, y * width + side + bridge);
    region.fill(1, y * width + side, y * width + side + bridge);
  }
  const nothing = { ...ends, rgba: new Uint8Array(ends.rgba.length) };
  return { canvas: laidIn(ends, nothing, given), region, plan };
}

/** How far the model may have moved what it was told to keep, in shares of the height. */
const MOVED = 0.02;

/** How far a part of a picture is moved in another one of the same place, in whole pixels, where it is most alike. */
function movedBy(
  old: Pixels,
  fresh: Pixels,
  box: { x: number; y: number; width: number; height: number },
  most: number,
): { x: number; y: number } {
  const step = Math.max(1, Math.round(box.height / 96));
  let best = { x: 0, y: 0, cost: Number.POSITIVE_INFINITY };
  for (let dy = -most; dy <= most; dy += 1) {
    for (let dx = -most; dx <= most; dx += 1) {
      let sum = 0;
      let count = 0;
      for (let y = box.y + most; y < box.y + box.height - most; y += step) {
        for (let x = box.x + most; x < box.x + box.width - most; x += step) {
          const a = (y * old.width + x) * 4;
          const b = ((y + dy) * old.width + x + dx) * 4;
          sum += Math.abs(
            (old.rgba[a] as number) +
              (old.rgba[a + 1] as number) +
              (old.rgba[a + 2] as number) -
              (fresh.rgba[b] as number) -
              (fresh.rgba[b + 1] as number) -
              (fresh.rgba[b + 2] as number),
          );
          count += 1;
        }
      }
      const cost = (sum / count) * (1 + 0.002 * (dx * dx + dy * dy));
      if (cost < best.cost) {
        best = { x: dx, y: dy, cost };
      }
    }
  }
  return best;
}

/**
 * What the model made of a bridge, moved so that what it kept beside the gap lies where
 * it lay: looked for at the top and the bottom of each side, and moved between them.
 */
function aligned(old: Pixels, fresh: Pixels, side: number): Pixels {
  const { width, height } = old;
  const most = Math.max(2, Math.round(height * MOVED));
  const near = Math.min(side, Math.round(side / 2) + 2 * most);
  const half = Math.floor(height / 2);
  const at = (x: number, y: number) =>
    movedBy(old, fresh, { x, y, width: near, height: half }, most);
  const [a, b, c, d] = [
    at(side - near, 0),
    at(width - side, 0),
    at(side - near, height - half),
    at(width - side, height - half),
  ];
  const rgba = new Uint8Array(fresh.rgba.length);
  const within = (value: number, count: number) =>
    Math.max(0, Math.min(count - 1, value));
  for (let y = 0; y < height; y += 1) {
    const down = within((y / height - 0.25) * 2, 2);
    for (let x = 0; x < width; x += 1) {
      const across = within((x - side) / (width - 2 * side), 2);
      const between = (one: number, two: number, three: number, four: number) =>
        (one * (1 - across) + two * across) * (1 - down) +
        (three * (1 - across) + four * across) * down;
      const fromX = within(x + between(a.x, b.x, c.x, d.x), width);
      const fromY = within(y + between(a.y, b.y, c.y, d.y), height);
      const x0 = Math.floor(fromX);
      const y0 = Math.floor(fromY);
      const x1 = within(x0 + 1, width);
      const y1 = within(y0 + 1, height);
      const dx = fromX - x0;
      const dy = fromY - y0;
      for (let channel = 0; channel < 4; channel += 1) {
        const value = (px: number, py: number) =>
          fresh.rgba[(py * width + px) * 4 + channel] as number;
        rgba[(y * width + x) * 4 + channel] = Math.round(
          (value(x0, y0) * (1 - dx) + value(x1, y0) * dx) * (1 - dy) +
            (value(x0, y1) * (1 - dx) + value(x1, y1) * dx) * dy,
        );
      }
    }
  }
  return { width, height, rgba };
}

/** How far beside the gap the bridge may begin, as a share of the side. */
const REACH = 0.5;

/**
 * The picture with the bridge that the model made between its ends: brought to where the
 * ends lie, cut into them where both are most alike, and in their colours there.
 */
export function bridgedBy(
  picture: Pixels,
  { canvas, plan }: BridgeCanvas,
  made: Pixels,
): Ring {
  const { width, height } = canvas;
  const { side } = plan;
  const fresh = aligned(canvas, resized(made, width, height), side);
  const reach = Math.floor(side * REACH);
  const right = width - side;
  const part = (pixels: Pixels, from: number) => columnsOf(pixels, from, reach);
  const first = bestCut(part(canvas, side - reach), part(fresh, side - reach));
  const last = bestCut(part(fresh, right), part(canvas, right));
  const kept = new Uint8Array(width * height).fill(1);
  for (let y = 0; y < height; y += 1) {
    kept.fill(
      0,
      y * width + side - reach + (first[y] as number),
      y * width + right + (last[y] as number),
    );
  }
  const laid = laidIn(canvas, fresh, kept);
  const whole = keptOf(bridged(picture), plan);
  // The bridge with what it changed beside it, and the picture between.
  const pixels = beside([
    columnsOf(laid, side - reach, width - 2 * side + 2 * reach),
    columnsOf(whole, reach, whole.width - 2 * reach),
  ]);
  return {
    pixels,
    seam: worse(
      seamAt(pixels, 0, first),
      seamAt(pixels, right - side + reach, last),
    ),
    by: "model",
    middle: Math.round(width - 2 * side + reach + whole.width / 2),
  };
}

/** How far from the back of the cup the picture may begin, as a share of the way round. */
const BACK = 0.14;

/** The column near the back of a picture that goes round where it is calmest, so that its ends meet where a hair's breadth shows least. */
function calmest({ pixels, middle }: Ring): number {
  const { width, height, rgba } = pixels;
  const back = middle + Math.round(width / 2);
  const reach = Math.round(width * BACK);
  const wide = Math.max(2, Math.round(width / 200));
  const change = (column: number) => {
    let sum = 0;
    for (let y = 1; y < height; y += 1) {
      const here = (y * width + round(column, width)) * 4;
      const beyond = (y * width + round(column + 1, width)) * 4;
      for (let channel = 0; channel < 4; channel += 1) {
        sum +=
          Math.abs(
            (rgba[here + channel] as number) -
              (rgba[beyond + channel] as number),
          ) +
          Math.abs(
            (rgba[here + channel] as number) -
              (rgba[here - width * 4 + channel] as number),
          );
      }
    }
    return sum;
  };
  const changes = Array.from({ length: 2 * reach + 2 * wide }, (_, at) =>
    change(back - reach - wide + at),
  );
  let best = { at: 0, sum: Number.POSITIVE_INFINITY };
  for (let at = 0; at < 2 * reach; at += 1) {
    const sum = changes
      .slice(at, at + 2 * wide)
      .reduce((all, each) => all + each, 0);
    if (sum < best.sum) {
      best = { at, sum };
    }
  }
  return round(back - reach + best.at, width);
}

/**
 * The picture as the cup takes it: as many rows from its middle as the way round is wide,
 * begun at the back where it is calmest; or, where a handle takes a share of the way
 * round, with its motif across from the handle and what lies behind that cut away.
 */
export function cupPicture(ring: Ring, ratio: number, handle: number): Pixels {
  const { pixels, middle } = ring;
  const rows = Math.min(pixels.height, Math.round(pixels.width / ratio));
  const shown = rowsOf(pixels, Math.floor((pixels.height - rows) / 2), rows);
  const width = Math.round(pixels.width * (1 - handle / 360));
  return handle > 0
    ? columnsOf(shown, middle - Math.floor(width / 2), width)
    : columnsOf(shown, calmest({ ...ring, pixels: shown }), width);
}
