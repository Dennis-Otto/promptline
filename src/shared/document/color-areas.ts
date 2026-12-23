/**
 * A picture as areas of a few colours, for tracing it in colours: the colours that tell
 * its pixels apart best, each pixel with the nearest of them; the soft edges between two
 * areas, as a smooth drawing or a JPEG has them, given to the areas that they lie
 * between; and which of the colours are the paper. Plain functions on pixels in RGBA, so
 * that the tests run them without a page.
 */

/** A colour as its red, green and blue, each from 0 to 255. */
export type Rgb = [number, number, number];

/** The colours of a picture, and for each of its pixels which of them it has, -1 for a clear one. */
export interface ColorAreas {
  readonly palette: Rgb[];
  readonly labels: Int16Array;
}

/**
 * How far the pixels of one colour lie from it on average, in steps of its channels, as
 * the grain of a photo or the blocks of a JPEG scatter them: such a colour isn't split.
 */
const GRAIN = 8;

/** How near two colours lie to be one, in steps of their channels. */
const SAME_COLOR = 3 * GRAIN;

/** How often the colours move to the middles of their pixels at most. */
const ROUNDS = 10;

/** The colours of the histogram of a picture: how many pixels each has, and the mean of them. */
interface Shades {
  readonly weights: Float64Array;
  /** Red, green and blue of each shade, one after the other. */
  readonly means: Float64Array;
}

/** Some shades that one colour stands for: their pixels, and how far they scatter in each channel. */
interface Box {
  readonly shades: readonly number[];
  readonly weight: number;
  /** The squares of how far its pixels lie from their mean, added up, by channel. */
  readonly scatter: Rgb;
}

const channels: readonly (0 | 1 | 2)[] = [0, 1, 2];

/** The mean of shades by their pixels. */
function meanOf(shades: readonly number[], { weights, means }: Shades): Rgb {
  let weight = 0;
  const sum: Rgb = [0, 0, 0];
  for (const shade of shades) {
    const pixels = weights[shade] as number;
    weight += pixels;
    for (const channel of channels) {
      sum[channel] += pixels * (means[shade * 3 + channel] as number);
    }
  }
  return [sum[0] / weight, sum[1] / weight, sum[2] / weight];
}

function boxOf(shades: readonly number[], all: Shades): Box {
  const mean = meanOf(shades, all);
  let weight = 0;
  const scatter: Rgb = [0, 0, 0];
  for (const shade of shades) {
    const pixels = all.weights[shade] as number;
    weight += pixels;
    for (const channel of channels) {
      const off = (all.means[shade * 3 + channel] as number) - mean[channel];
      scatter[channel] += pixels * off * off;
    }
  }
  return { shades, weight, scatter };
}

const scatterOf = ({ scatter }: Box) => scatter[0] + scatter[1] + scatter[2];

/**
 * A box as two, split along the channel in which its pixels scatter most, where the
 * means of the two halves tell its pixels apart best.
 */
function split(box: Box, all: Shades): [Box, Box] {
  const channel = channels.reduce((most, each) =>
    box.scatter[each] > box.scatter[most] ? each : most,
  );
  const value = (shade: number) => all.means[shade * 3 + channel] as number;
  const sorted = [...box.shades].sort((a, b) => value(a) - value(b));
  const pixels = (shade: number) => all.weights[shade] as number;
  const whole = sorted.reduce(
    (sum, shade) => sum + pixels(shade) * value(shade),
    0,
  );
  let [weight, sum, cut, best] = [0, 0, 1, Number.NEGATIVE_INFINITY];
  for (let at = 0; at < sorted.length - 1; at += 1) {
    const shade = sorted[at] as number;
    weight += pixels(shade);
    sum += pixels(shade) * value(shade);
    const apart =
      (sum * sum) / weight + (whole - sum) ** 2 / (box.weight - weight);
    if (apart > best) {
      [best, cut] = [apart, at + 1];
    }
  }
  return [boxOf(sorted.slice(0, cut), all), boxOf(sorted.slice(cut), all)];
}

/** The square of how far two colours lie apart. */
function apart(a: readonly number[], b: readonly number[]): number {
  return channels.reduce<number>(
    (sum, channel) =>
      sum + ((a[channel] as number) - (b[channel] as number)) ** 2,
    0,
  );
}

/**
 * The colour that shades stand for: the mean of those as near as grain to the shade of
 * the most pixels, so that the soft edges of a red shape don't make its red paler.
 */
function colorOf(shades: readonly number[], all: Shades): Rgb {
  const most = shades.reduce((best, shade) =>
    (all.weights[shade] as number) > (all.weights[best] as number)
      ? shade
      : best,
  );
  const own = all.means.subarray(most * 3, most * 3 + 3);
  const near = shades.filter(
    (shade) =>
      apart(
        [
          all.means[shade * 3] as number,
          all.means[shade * 3 + 1] as number,
          all.means[shade * 3 + 2] as number,
        ],
        [own[0] as number, own[1] as number, own[2] as number],
      ) <=
      SAME_COLOR ** 2,
  );
  return meanOf(near, all).map((value) => Math.round(value)) as Rgb;
}

/** Which of the colours each shade is nearest to. */
function nearestOf(
  palette: readonly Rgb[],
  { means }: Shades,
): Int16Array<ArrayBuffer> {
  const nearest = new Int16Array(means.length / 3);
  for (let shade = 0; shade < nearest.length; shade += 1) {
    const [r, g, b] = [
      means[shade * 3] as number,
      means[shade * 3 + 1] as number,
      means[shade * 3 + 2] as number,
    ];
    let least = Number.POSITIVE_INFINITY;
    for (let at = 0; at < palette.length; at += 1) {
      const color = palette[at] as Rgb;
      const each =
        (r - color[0]) ** 2 + (g - color[1]) ** 2 + (b - color[2]) ** 2;
      if (each < least) {
        least = each;
        nearest[shade] = at;
      }
    }
  }
  return nearest;
}

/** The shades of each colour, those of a colour without any left out. */
function grouped(nearest: Int16Array): number[][] {
  const groups = new Map<number, number[]>();
  nearest.forEach((at, shade) => {
    const group = groups.get(at);
    if (group) {
      group.push(shade);
    } else {
      groups.set(at, [shade]);
    }
  });
  return [...groups].sort(([a], [b]) => a - b).map(([, shades]) => shades);
}

/** Two colours as near as the grain of a photo made one, until none are left. */
function merged(groups: readonly number[][], all: Shades): number[][] {
  const kept = groups.map((shades) => [...shades]);
  for (let at = 0; at < kept.length; at += 1) {
    const other = kept.findIndex(
      (shades, index) =>
        index > at &&
        apart(meanOf(shades, all), meanOf(kept[at] as number[], all)) <
          SAME_COLOR ** 2,
    );
    if (other > at) {
      (kept[at] as number[]).push(...(kept.splice(other, 1)[0] as number[]));
      at = -1;
    }
  }
  return kept;
}

/**
 * The colours of a picture, at most a count of them, and for each pixel the one nearest
 * to it, -1 for a clear one. From the histogram of its pixels, of 15 bits each: the
 * colour whose pixels scatter most is split in two where that tells them apart best, so
 * that a small red shape on much white paper gets a colour before the grain of the
 * paper does; then the colours move to the middles of their pixels, and two as near as
 * the grain of a photo become one. The same picture gives the same colours.
 */
export function quantized(
  rgba: Uint8Array,
  width: number,
  height: number,
  count: number,
): ColorAreas {
  const bins = new Float64Array(32_768);
  const sums = new Float64Array(32_768 * 3);
  const bin = (at: number) =>
    (((rgba[at * 4] as number) >> 3) << 10) |
    (((rgba[at * 4 + 1] as number) >> 3) << 5) |
    ((rgba[at * 4 + 2] as number) >> 3);
  const pixels = width * height;
  for (let at = 0; at < pixels; at += 1) {
    if ((rgba[at * 4 + 3] as number) >= 128) {
      const index = bin(at);
      bins[index] = (bins[index] as number) + 1;
      for (const channel of channels) {
        sums[index * 3 + channel] =
          (sums[index * 3 + channel] as number) +
          (rgba[at * 4 + channel] as number);
      }
    }
  }
  const used = Array.from(bins.keys()).filter((index) => bins[index]);
  const all: Shades = {
    weights: Float64Array.from(used, (index) => bins[index] as number),
    means: Float64Array.from(
      { length: used.length * 3 },
      (_, at) =>
        (sums[(used[Math.floor(at / 3)] as number) * 3 + (at % 3)] as number) /
        (bins[used[Math.floor(at / 3)] as number] as number),
    ),
  };
  const boxes =
    used.length > 0
      ? [
          boxOf(
            used.map((_, shade) => shade),
            all,
          ),
        ]
      : [];
  while (boxes.length < count) {
    // A picture of hardly any contrast still has two tones.
    const least = boxes.length === 1 ? 0 : GRAIN ** 2;
    const next = boxes
      .filter((box) => scatterOf(box) > least * box.weight)
      .reduce<Box | null>(
        (most, box) => (!most || scatterOf(box) > scatterOf(most) ? box : most),
        null,
      );
    if (!next) {
      break;
    }
    boxes.splice(boxes.indexOf(next), 1, ...split(next, all));
  }
  let groups = boxes.map((box) => [...box.shades]);
  let nearest = new Int16Array(used.length);
  for (let round = 0; round < ROUNDS; round += 1) {
    const now = nearestOf(
      groups.map((shades) => meanOf(shades, all)),
      all,
    );
    if (round > 0 && now.every((at, shade) => at === nearest[shade])) {
      break;
    }
    nearest = now;
    groups = grouped(now);
  }
  groups = merged(groups, all);
  const labelOf = new Int16Array(32_768).fill(-1);
  groups.forEach((shades, label) => {
    for (const shade of shades) {
      labelOf[used[shade] as number] = label;
    }
  });
  const labels = new Int16Array(pixels);
  for (let at = 0; at < pixels; at += 1) {
    labels[at] =
      (rgba[at * 4 + 3] as number) >= 128 ? (labelOf[bin(at)] as number) : -1;
  }
  return {
    palette: groups.map((shades) => colorOf(shades, all)),
    labels,
  };
}

/** How far off the line between two colours another may lie to be a mix of them, in steps of its channels. */
const MIX_OFF = 40;

/** The least share of either of two colours in a mix of them. */
const MIX_LEAST = 0.1;

/** How many pixels of a picture a soft edge is wide at most. */
const SOFT_EDGE = 3;

/** Whether a colour is a mix of two others, as the pixels of a soft edge between them are. */
function mixOf(color: Rgb, a: Rgb, b: Rgb): boolean {
  const share =
    channels.reduce<number>(
      (sum, channel) =>
        sum + (color[channel] - a[channel]) * (b[channel] - a[channel]),
      0,
    ) / apart(a, b);
  const on = channels.map(
    (channel) => a[channel] + (b[channel] - a[channel]) * share,
  );
  return (
    share >= MIX_LEAST &&
    share <= 1 - MIX_LEAST &&
    apart(color, on) <= MIX_OFF ** 2
  );
}

/**
 * The pixels that lie in a square of a side in pixels of their own colour: all but the
 * lines and the edges narrower than it.
 */
function solidPixels(
  labels: Int16Array,
  width: number,
  height: number,
  side: number,
): Uint8Array {
  // How far the same colour goes on to the right of each pixel, and how many rows down
  // it goes on so far, up to the side of the square: a square starts where both reach it.
  const across = new Uint8Array(labels.length);
  const down = new Uint8Array(labels.length);
  for (let at = labels.length - 1; at >= 0; at -= 1) {
    const same = at % width < width - 1 && labels[at + 1] === labels[at];
    across[at] = same ? Math.min(side, (across[at + 1] as number) + 1) : 1;
    if (across[at] === side) {
      const below = at + width;
      down[at] =
        below < labels.length && labels[below] === labels[at]
          ? Math.min(side, (down[below] as number) + 1)
          : 1;
    }
  }
  // Each square spread over its pixels, down and then across.
  const solid = new Uint8Array(labels.length);
  for (let x = 0; x < width; x += 1) {
    let left = 0;
    for (let at = x; at < labels.length; at += width) {
      left = down[at] === side ? side : left - 1;
      solid[at] = left > 0 ? 1 : 0;
    }
  }
  for (let y = 0; y < height; y += 1) {
    let left = 0;
    for (let at = y * width; at < (y + 1) * width; at += 1) {
      left = solid[at] ? side : left - 1;
      solid[at] = left > 0 ? 1 : 0;
    }
  }
  return solid;
}

/** The areas beside a place, up to a reach in steps of a pixel of the picture, as a bit for each. */
type Beside = (at: number) => number;

function besideOf(
  labels: Int16Array,
  width: number,
  reach: number,
  pixel: number,
): Beside {
  return (at) => {
    const [x, y] = [at % width, Math.floor(at / width)];
    let beside = 0;
    for (let dy = -reach; dy <= reach; dy += pixel) {
      for (let dx = -reach; dx <= reach; dx += pixel) {
        const label =
          x + dx >= 0 && x + dx < width
            ? (labels[(y + dy) * width + x + dx] ?? -1)
            : -1;
        beside |= label < 0 ? 0 : 1 << label;
      }
    }
    return beside;
  };
}

/** A colour of the palette with its place there. */
interface Named {
  readonly color: Rgb;
  readonly label: number;
}

/** The nearest of some colours to one, and the square of how far it lies; `own` of none. */
function nearestTo(
  color: Rgb,
  among: readonly Named[],
  own: number,
): { readonly label: number; readonly off: number } {
  return among.reduce(
    (best, each) => {
      const off = apart(color, each.color);
      return off < best.off ? { label: each.label, off } : best;
    },
    { label: own, off: Number.POSITIVE_INFINITY },
  );
}

/** The colour of a pixel. */
const colorAt = (rgba: Uint8Array, at: number): Rgb => [
  rgba[at * 4] as number,
  rgba[at * 4 + 1] as number,
  rgba[at * 4 + 2] as number,
];

/**
 * The areas without the soft edges between two of them: a pixel in no square of its area
 * wider than such an edge, whose colour is a mix of those of two other areas beside it,
 * goes to the nearer of these. Its rings of pink round a red shape on white would each be
 * drawn as a shape of its own, beside the line of the shape itself. A picture made a
 * whole number of times larger says so as its pixel.
 */
export function withoutSoftEdges(
  { palette, labels }: ColorAreas,
  rgba: Uint8Array,
  width: number,
  height: number,
  pixel = 1,
): Int16Array {
  const reach = SOFT_EDGE * pixel + 1;
  const solid = solidPixels(labels, width, height, reach);
  // How many solid pixels each colour has: none where only edges and thin lines have it.
  const areas = palette.map(() => 0);
  for (let at = 0; at < labels.length; at += 1) {
    const label = labels[at] as number;
    if (label >= 0 && solid[at]) {
      areas[label] = (areas[label] as number) + 1;
    }
  }
  const beside = besideOf(labels, width, reach, pixel);
  const all = palette.map((color, label): Named => ({ color, label }));
  const among = (from: readonly Named[], bits: number) =>
    from.filter(({ label }) => bits & (1 << label));
  const made = Int16Array.from(labels);
  for (let at = 0; at < labels.length; at += 1) {
    const own = labels[at] as number;
    if (own < 0 || solid[at]) {
      continue;
    }
    const others = among(all, beside(at) & ~(1 << own));
    if (others.length < 2) {
      continue;
    }
    // Of two that have an area before one that is an edge, or a thin line, itself.
    const color = colorAt(rgba, at);
    const mixed = (of: readonly Named[]) =>
      nearestTo(
        color,
        of.filter((one) =>
          of.some((two) => two !== one && mixOf(color, one.color, two.color)),
        ),
        own,
      );
    const wide = mixed(others.filter(({ label }) => areas[label])).label;
    made[at] = wide === own ? mixed(others).label : wide;
  }
  // A colour that only edges have left goes too, to the nearest beside each pixel of it;
  // one that is a shade of another where that one is beside it, so that a dark red line
  // apart from a red shape stays.
  const kinds = edgeKinds(all, labels, made, areas);
  const stays = all.filter(({ label }) => kinds[label] === "own");
  return stays.length === palette.length
    ? made
    : made.map((label, at) => {
        const kind = label < 0 ? "own" : kinds[label];
        const near = kind === "own" ? [] : among(stays, beside(at));
        return kind === "edge" ||
          near.some(
            ({ color }) =>
              apart(color, palette[label] as Rgb) <= EDGE_SHADE ** 2,
          )
          ? nearestTo(colorAt(rgba, at), near, label).label
          : label;
      });
}

/** How near another colour lies to one that only edges have, for it to be a shade of that, in steps of its channels. */
const EDGE_SHADE = 2 * SAME_COLOR;

/**
 * What each colour is: one of its own, with a solid pixel or with thin lines; one of soft
 * edges, of which most went to others; or a shade of a colour with an area, without one
 * itself, as the dark rim is that a JPEG gives a red shape.
 */
function edgeKinds(
  all: readonly Named[],
  before: Int16Array,
  after: Int16Array,
  areas: readonly number[],
): readonly ("own" | "edge" | "shade")[] {
  const had = new Float64Array(all.length);
  const has = new Float64Array(all.length);
  for (let at = 0; at < before.length; at += 1) {
    const [was, is] = [before[at] as number, after[at] as number];
    if (was >= 0) {
      had[was] = (had[was] as number) + 1;
      has[is] = (has[is] as number) + 1;
    }
  }
  const wide = all.filter(({ label }) => areas[label]);
  return all.map(({ color, label }) =>
    areas[label]
      ? "own"
      : (has[label] as number) * 2 <= (had[label] as number)
        ? "edge"
        : nearestTo(color, wide, label).off <= EDGE_SHADE ** 2
          ? "shade"
          : "own",
  );
}

/** The grey from which a colour of a tracing is the paper, which stays untraced. */
export const PAPER_GREY = 235;

/** The grey from which a colour without a tint may be paper in the light of a room. */
const DIM_PAPER_GREY = 180;

/** How far the channels of a colour without a tint lie apart at most. */
const TINT = 30;

/** The least share of the edge of the picture that such a paper lies along. */
const PAPER_EDGE = 0.1;

/** The grey of a colour. */
export function greyOf([r, g, b]: Rgb): number {
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

/**
 * Which of the colours are the paper, by their places in the palette: one nearly white,
 * and a light one without a tint that lies along the edge of the picture, as the paper
 * of a drawing photographed in the light of a room does; a light grey shape in the
 * middle of the paper is none.
 */
export function paperOf(
  { palette, labels }: ColorAreas,
  width: number,
  height: number,
): Set<number> {
  const edge = new Float64Array(palette.length);
  const count = (at: number) => {
    const label = labels[at] as number;
    if (label >= 0) {
      edge[label] = (edge[label] as number) + 1;
    }
  };
  for (let x = 0; x < width; x += 1) {
    count(x);
    count((height - 1) * width + x);
  }
  for (let y = 0; y < height; y += 1) {
    count(y * width);
    count(y * width + width - 1);
  }
  return new Set(
    palette.flatMap((color, at) =>
      greyOf(color) >= PAPER_GREY ||
      (greyOf(color) >= DIM_PAPER_GREY &&
        Math.max(...color) - Math.min(...color) <= TINT &&
        (edge[at] as number) >= PAPER_EDGE * 2 * (width + height))
        ? [at]
        : [],
    ),
  );
}
