/**
 * How sure the photo of the bed is of the edge of a piece of material. A sheet of wood on
 * the honeycomb ends where the busy cells begin, or, on something as even as itself, in a
 * step of grey within a mm. Where a soft shadow lies across a board, the search ends the
 * piece in the shadow's slope, where there is no edge at all; where a hard one does, as of
 * a clamp right above, it ends it at a step that is as dark in each colour. There the
 * photo guesses, and what is laid by such an edge may miss the material. Along the
 * outline, a mm apart, this looks at what lies on both sides. Plain functions on pixels,
 * so that the tests run them without a window.
 */
import { inZone } from "../document/bed.ts";
import type { Point, Rgba } from "./lens.ts";

/** How far apart the places along an outline lie that are looked at, in mm. */
const STEP = 1;
/** How many places before and after one tell which way the outline goes there. */
const TURN = 3;
/** How far from its edge the piece and what lies beside it are looked at, from and to, in mm: the outline lies within the first of it. */
const BESIDE = [1.5, 5] as const;
/** How far along the edge what lies beside it is looked at, each way, in mm: a cell of the honeycomb and its walls. */
const ALONG = 2.5;
/** The spread of grey beside a piece from which on it is busy, as the honeycomb is: an even sheet spreads less than half of it. */
const BUSY = 18;
/** The least step of grey within a mm that is an edge, more than the grain of the material and the noise of the camera. */
const SHARP = 12;
/** The share of the whole change of grey that lies within that mm at an edge: a shadow's slope spreads it over several. */
const SHARP_SHARE = 0.4;
/** How dark a shadow makes a board, as the share of its light that stays: no darker, and no lighter, than this. */
const SHADE = [0.3, 0.9] as const;
/** How near to each other the shares of red, green and blue that stay lie where only a shadow fell. */
const SAME_HUE = 0.06;
/** The share of an outline that lies on the busy bed at least for a step of shade in the rest to be a shadow: another sheet of the same hue under all of a piece is none. */
const ON_BED = 0.2;
/** How long an unsure stretch is at least to count, in mm, and a clear one between two of them to part them. */
export const UNSURE_LENGTH = 8;
/** From which value of red, green and blue on a pixel is as bright as the camera tells, and the share of a holder that is so at least to be a gleam. */
const BLOWN = 250;
const GLEAM_SHARE = 0.5;

/** What the photo shows of the edge of a piece. */
export interface EdgeSeen {
  /** The share of its outline that shows as a clear edge, from 0 to 1. */
  readonly share: number;
  /** The stretches where it doesn't, each a line in mm from the corner of the photo. */
  readonly unsure: Point[][];
}

/** A place of an outline: where it lies, and the way out of the piece there. */
interface Place {
  readonly at: Point;
  readonly out: Point;
}

/**
 * The places along a closed line, a step apart, each with the way out of it: square to
 * the way from the places TURN before it to those after it, as an outline traced from
 * pixels goes in small steps, whose own ways lead anywhere.
 */
function placesOf(loop: readonly Point[]): Place[] {
  const lengths = loop.map(([x, y], at) => {
    const [nx, ny] = loop[(at + 1) % loop.length] as Point;
    return Math.hypot(nx - x, ny - y);
  });
  const whole = lengths.reduce((all, length) => all + length, 0);
  const count = Math.max(3, Math.round(whole / STEP));
  const points: Point[] = [];
  let [side, before] = [0, 0];
  for (let each = 0; each < count; each += 1) {
    const along = (each * whole) / count;
    while (along > before + (lengths[side] as number)) {
      before += lengths[side] as number;
      side += 1;
    }
    const [x, y] = loop[side] as Point;
    const [nx, ny] = loop[(side + 1) % loop.length] as Point;
    const share = (along - before) / ((lengths[side] as number) || 1);
    points.push([x + (nx - x) * share, y + (ny - y) * share]);
  }
  let twice = 0;
  points.forEach(([x, y], at) => {
    const [nx, ny] = points[(at + 1) % count] as Point;
    twice += x * ny - nx * y;
  });
  const turn = twice > 0 ? 1 : -1;
  return points.map((at, each): Place => {
    const [x0, y0] = points[(each + count - TURN) % count] as Point;
    const [x1, y1] = points[(each + TURN) % count] as Point;
    const length = Math.hypot(x1 - x0, y1 - y0) || 1;
    return {
      at,
      out: [(turn * (y1 - y0)) / length, (-turn * (x1 - x0)) / length],
    };
  });
}

/** A colour as the mean of its red, green and blue over a patch; null where the photo shows none of it. */
type ColourAt = (
  x: number,
  y: number,
) => readonly [number, number, number] | null;

/**
 * What shows at a place of an outline: the busy bed beside the piece, a step of grey, a
 * step that may be only a hard shadow, or no edge; null where the photo ends beside it,
 * so that it says nothing.
 */
type Seen = "bed" | "step" | "shade" | "none" | null;

function seenAt(
  colourAt: ColourAt,
  { at: [x, y], out: [ox, oy] }: Place,
): Seen {
  const [near, far] = BESIDE;
  const point = (away: number, along: number) =>
    colourAt(x + away * ox - along * oy, y + away * oy + along * ox);
  const grey = ([red, green, blue]: readonly [number, number, number]) =>
    (red + green + blue) / 3;
  // What lies beside the piece: its colour, and how much its grey spreads.
  let [count, squares] = [0, 0];
  const beside: [number, number, number] = [0, 0, 0];
  const within: [number, number, number] = [0, 0, 0];
  for (let away = near; away <= far; away += 0.5) {
    for (let along = -ALONG; along <= ALONG; along += 0.5) {
      const [outer, inner] = [point(away, along), point(-away, along)];
      if (!(outer && inner)) {
        return null;
      }
      count += 1;
      squares += grey(outer) ** 2;
      for (const channel of [0, 1, 2] as const) {
        beside[channel] += outer[channel];
        within[channel] += inner[channel];
      }
    }
  }
  const [outside, inside] = [grey(beside) / count, grey(within) / count];
  if (Math.sqrt(Math.max(0, squares / count - outside ** 2)) >= BUSY) {
    return "bed";
  }
  // Even on both sides: the steepest step of grey across the edge, within a mm.
  const across: number[] = [];
  for (let away = -near - 0.5; away <= near + 0.5; away += 0.5) {
    const greys = [-1, -0.5, 0, 0.5, 1].map((along) =>
      grey(point(away, along) as readonly [number, number, number]),
    );
    across.push(greys.reduce((all, each) => all + each, 0) / greys.length);
  }
  const steepest = Math.max(
    ...across
      .slice(2)
      .map((each, step) => Math.abs(each - (across[step] as number))),
  );
  if (steepest < SHARP || steepest < SHARP_SHARE * Math.abs(inside - outside)) {
    return "none";
  }
  // A shadow takes the same share of each colour, another material rarely does.
  const [dark, light] = inside < outside ? [within, beside] : [beside, within];
  const shares = dark.map(
    (value, channel) => value / (light[channel] as number),
  );
  const [least, most] = [Math.min(...shares), Math.max(...shares)];
  return least >= SHADE[0] && most <= SHADE[1] && most - least <= SAME_HUE
    ? "shade"
    : "step";
}

/**
 * How sure a photo at a scale of pixels per mm is of the outline of a piece, given in mm
 * from its corner: the share of it that shows as a clear edge, and the stretches that
 * don't. What the photo doesn't show, beyond its border, says nothing.
 */
export function edgeSeen(
  photo: Rgba,
  scale: number,
  outline: readonly Point[],
): EdgeSeen {
  const { data, width, height } = photo;
  // The mean colour of half a mm about a point; null outside the photo or where it is clear.
  const reach = Math.max(0, Math.round(scale / 4 - 0.5));
  const colourAt: ColourAt = (x, y) => {
    const [column, row] = [Math.floor(x * scale), Math.floor(y * scale)];
    if (
      column - reach < 0 ||
      row - reach < 0 ||
      column + reach >= width ||
      row + reach >= height
    ) {
      return null;
    }
    const sum: [number, number, number] = [0, 0, 0];
    for (let py = row - reach; py <= row + reach; py += 1) {
      for (let px = column - reach; px <= column + reach; px += 1) {
        const at = (py * width + px) * 4;
        if (data[at + 3] === 0) {
          return null;
        }
        for (const channel of [0, 1, 2] as const) {
          sum[channel] += data[at + channel] as number;
        }
      }
    }
    const pixels = (2 * reach + 1) ** 2;
    return [sum[0] / pixels, sum[1] / pixels, sum[2] / pixels];
  };
  const places = placesOf(outline);
  const seen = places.map((place) => seenAt(colourAt, place));
  const judged = seen.filter((each) => each !== null).length;
  const onBed = seen.filter((each) => each === "bed").length;
  const shaded = onBed >= ON_BED * judged;
  const unsure = runsOf(
    seen.map((each) => each === "none" || (each === "shade" && shaded)),
  );
  const doubted = unsure.reduce((all, run) => all + run.length, 0);
  return {
    share: judged === 0 ? 1 : Math.max(0, 1 - doubted / judged),
    unsure: unsure.map((run) => run.map((at) => (places[at] as Place).at)),
  };
}

/**
 * Whether what the photo found as a holder may be only a gleam of light on a shiny sheet:
 * most of it as bright as the camera tells, which a clamp of white plastic isn't quite.
 */
export function gleams(
  { data, width, height }: Rgba,
  scale: number,
  outline: readonly Point[],
): boolean {
  const xs = outline.map(([x]) => x);
  const ys = outline.map(([, y]) => y);
  const loops = [outline];
  let [inside, blown] = [0, 0];
  for (let y = Math.min(...ys) + 0.5; y < Math.max(...ys); y += 1) {
    for (let x = Math.min(...xs) + 0.5; x < Math.max(...xs); x += 1) {
      const [column, row] = [Math.floor(x * scale), Math.floor(y * scale)];
      if (
        column >= 0 &&
        row >= 0 &&
        column < width &&
        row < height &&
        inZone(loops, [x, y])
      ) {
        const at = (row * width + column) * 4;
        inside += 1;
        blown += Number(
          Math.min(
            data[at] as number,
            data[at + 1] as number,
            data[at + 2] as number,
          ) >= BLOWN,
        );
      }
    }
  }
  return inside > 0 && blown >= GLEAM_SHARE * inside;
}

/**
 * The runs of places round a closed line that hold, as lists of their indexes in order:
 * a gap shorter than UNSURE_LENGTH between two joins them, and a shorter run is none.
 */
export function runsOf(holds: readonly boolean[]): number[][] {
  const count = holds.length;
  const least = UNSURE_LENGTH / STEP;
  // From a place that doesn't hold, and holds for no run before it, on once round.
  let start = -1;
  let quiet = 0;
  for (let at = 0; at < 2 * count && start < 0; at += 1) {
    quiet = holds[at % count] ? 0 : quiet + 1;
    start = quiet >= least ? (at + 1) % count : -1;
  }
  if (start < 0) {
    return count >= least && holds.some(Boolean)
      ? [Array.from(holds, (_, at) => at)]
      : [];
  }
  const runs: number[][] = [];
  let run: number[] = [];
  let gap: number[] = [];
  for (let step = 0; step < count; step += 1) {
    const at = (start + step) % count;
    if (holds[at]) {
      run.push(...(run.length > 0 ? gap : []), at);
      gap = [];
    } else {
      gap.push(at);
      if (gap.length >= least && run.length > 0) {
        runs.push(run);
        run = [];
      }
    }
  }
  // The last run has ended: the places before the first of all are quiet.
  return runs.filter((each) => each.length >= least);
}
