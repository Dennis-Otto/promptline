/**
 * Two pictures of the same place laid together so that nobody sees where: the cut runs
 * from the top to the bottom where they differ least, as the texture quilting of Efros
 * and Freeman cuts, and what they still differ by along it spreads smoothly into one of
 * them, as the seamless cloning of Pérez, Gangnet and Blake does by its gradients.
 * Plain functions on pixels in RGBA.
 */
import type { Pixels } from "../png.ts";

/** How far apart two pixels lie, squared, over their colour and their alpha. */
function apart(a: Pixels, b: Pixels, pixel: number): number {
  let sum = 0;
  for (let at = pixel * 4; at < pixel * 4 + 4; at += 1) {
    const by = (a.rgba[at] as number) - (b.rgba[at] as number);
    sum += by * by;
  }
  return sum;
}

/**
 * The cut between two pictures of the same place, `a` left of it and `b` from it on:
 * for each row the first column of `b`, from 1 to the last, at most one column farther
 * in the next row, where the pictures differ least on both sides of it.
 */
export function bestCut(a: Pixels, b: Pixels): Int32Array {
  const { width, height } = a;
  const cost = new Float64Array(width * height);
  for (let y = 0; y < height; y += 1) {
    let before = apart(a, b, y * width);
    for (let x = 1; x < width; x += 1) {
      const pixel = y * width + x;
      const here = apart(a, b, pixel);
      // A little for each pixel, so that a cut through what is alike goes straight.
      cost[pixel] = before + here + 1;
      before = here;
    }
  }
  const from = new Int8Array(width * height);
  for (let y = 1; y < height; y += 1) {
    for (let x = 1; x < width; x += 1) {
      const above = (y - 1) * width + x;
      let best = cost[above] as number;
      let step = 0;
      if (x > 1 && (cost[above - 1] as number) < best) {
        best = cost[above - 1] as number;
        step = -1;
      }
      if (x < width - 1 && (cost[above + 1] as number) < best) {
        best = cost[above + 1] as number;
        step = 1;
      }
      const pixel = y * width + x;
      cost[pixel] = (cost[pixel] as number) + best;
      from[pixel] = step;
    }
  }
  const cut = new Int32Array(height);
  const last = (height - 1) * width;
  let x = 1;
  for (let at = 2; at < width; at += 1) {
    if ((cost[last + at] as number) < (cost[last + x] as number)) {
      x = at;
    }
  }
  for (let y = height - 1; y >= 0; y -= 1) {
    cut[y] = x;
    x += from[y * width + x] as number;
  }
  return cut;
}

/** How many channels a field has: red, green, blue and alpha. */
const CHANNELS = 4;

/** Values on a grid, some of them given and the others to find. */
interface Field {
  readonly width: number;
  readonly height: number;
  /** 1 where the value is given. */
  readonly given: Uint8Array;
  readonly values: Float32Array;
  /** The picture that the values are for, which they run through as its shapes let them. */
  readonly guide: Float32Array;
}

/** How far apart two neighbours of a picture lie, of 255, where values run from one to the other only half as well: more than a brush or a grain has, less than the edge of a hill before the sky. */
const EDGE = 18;

/** The least that values run over an edge, so that every place gets some. */
const LEAST = 0.002;

/** How well values run from a place of a picture to one of the same picture or of a smaller copy, 1 where both look the same. */
function runs(
  guide: Float32Array,
  one: number,
  other: number,
  there = guide,
): number {
  let square = 0;
  for (let channel = 0; channel < CHANNELS; channel += 1) {
    square +=
      ((guide[one * CHANNELS + channel] as number) -
        (there[other * CHANNELS + channel] as number)) **
      2;
  }
  return LEAST + 1 / (1 + (square / (EDGE * EDGE)) ** 2);
}

/** How often each size of the grid is evened out, from the coarsest to the finest. */
const ROUNDS = 24;

/** A field half as large, each value the mean of the given ones that it stands for. */
function halved(field: Field): Field {
  const width = Math.ceil(field.width / 2);
  const height = Math.ceil(field.height / 2);
  const given = new Uint8Array(width * height);
  const values = new Float32Array(width * height * CHANNELS);
  const count = new Uint8Array(width * height);
  const guide = new Float32Array(width * height * CHANNELS);
  for (let y = 0; y < height; y += 1) {
    const below = Math.min(2 * y + 1, field.height - 1);
    for (let x = 0; x < width; x += 1) {
      const beyond = Math.min(2 * x + 1, field.width - 1);
      for (let channel = 0; channel < CHANNELS; channel += 1) {
        const at = (px: number, py: number) =>
          field.guide[(py * field.width + px) * CHANNELS + channel] as number;
        guide[(y * width + x) * CHANNELS + channel] =
          (at(2 * x, 2 * y) +
            at(beyond, 2 * y) +
            at(2 * x, below) +
            at(beyond, below)) /
          4;
      }
    }
  }
  for (let y = 0; y < field.height; y += 1) {
    for (let x = 0; x < field.width; x += 1) {
      const from = y * field.width + x;
      if (field.given[from] !== 1) {
        continue;
      }
      const to = (y >> 1) * width + (x >> 1);
      given[to] = 1;
      count[to] = (count[to] as number) + 1;
      for (let channel = 0; channel < CHANNELS; channel += 1) {
        values[to * CHANNELS + channel] =
          (values[to * CHANNELS + channel] as number) +
          (field.values[from * CHANNELS + channel] as number);
      }
    }
  }
  for (let at = 0; at < count.length; at += 1) {
    for (let channel = 0; channel < CHANNELS && given[at] === 1; channel += 1) {
      values[at * CHANNELS + channel] =
        (values[at * CHANNELS + channel] as number) / (count[at] as number);
    }
  }
  return { width, height, given, values, guide };
}

/**
 * Finds the values that aren't given, each the mean of those around it, so that they
 * run smoothly between the given ones like a skin stretched over them, and hardly over
 * an edge of the picture that they are for: what the sky at one end differs by from that
 * at the other colours the sky, not the hills before it. Past the edge of the grid the
 * values go on as they are. From a coarse grid to the fine one, so that what lies far
 * from any given value comes out right in a few rounds.
 */
export function stretched(field: Field): void {
  const { width, height, given, values, guide } = field;
  if (Math.min(width, height) > 2) {
    const coarse = halved(field);
    stretched(coarse);
    // From the four places of the coarse grid that lie round each, those most that look
    // like it, so that nothing of the sky gets into the hills on the way back.
    const near = (at: number, count: number) =>
      Math.max(0, Math.min(count - 1, (at >> 1) + (at % 2 === 0 ? -1 : 1)));
    for (let y = 0; y < height; y += 1) {
      const row = (y >> 1) * coarse.width;
      const other = near(y, coarse.height) * coarse.width;
      for (let x = 0; x < width; x += 1) {
        const to = y * width + x;
        if (given[to] === 1) {
          continue;
        }
        const column = x >> 1;
        const beside = near(x, coarse.width);
        const share = (from: number, near: number) =>
          near * runs(guide, to, from, coarse.guide);
        const a = share(row + column, 9);
        const b = share(row + beside, 3);
        const c = share(other + column, 3);
        const d = share(other + beside, 1);
        for (let channel = 0; channel < CHANNELS; channel += 1) {
          const value = (from: number) =>
            coarse.values[from * CHANNELS + channel] as number;
          values[to * CHANNELS + channel] =
            (a * value(row + column) +
              b * value(row + beside) +
              c * value(other + column) +
              d * value(other + beside)) /
            (a + b + c + d);
        }
      }
    }
  }
  // How well the values run from each place to the one at its right and to the one below.
  const across = new Float32Array(width * height);
  const down = new Float32Array(width * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const at = y * width + x;
      across[at] = x < width - 1 ? runs(guide, at, at + 1) : 0;
      down[at] = y < height - 1 ? runs(guide, at, at + width) : 0;
    }
  }
  for (let turn = 0; turn < ROUNDS; turn += 1) {
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const at = y * width + x;
        if (given[at] === 1) {
          continue;
        }
        const right = across[at] as number;
        const below = down[at] as number;
        const left = x > 0 ? (across[at - 1] as number) : 0;
        const above = y > 0 ? (down[at - width] as number) : 0;
        const all = right + below + left + above;
        // Past an edge of the grid nothing counts, so its place is of no matter.
        const toRight = (right > 0 ? at + 1 : at) * CHANNELS;
        const toBelow = (below > 0 ? at + width : at) * CHANNELS;
        const toLeft = (left > 0 ? at - 1 : at) * CHANNELS;
        const toAbove = (above > 0 ? at - width : at) * CHANNELS;
        const to = at * CHANNELS;
        for (let channel = 0; channel < CHANNELS; channel += 1) {
          values[to + channel] =
            (right * (values[toRight + channel] as number) +
              below * (values[toBelow + channel] as number) +
              left * (values[toLeft + channel] as number) +
              above * (values[toAbove + channel] as number)) /
            all;
        }
      }
    }
  }
}

/**
 * A new picture laid between what is kept: where `kept` is 1, the old picture stays as
 * it is, and everywhere else the new one shows, brought to the colours of the old one
 * along the line where they meet and less and less farther in, each shape of it by what
 * it differs by itself. Both show the same place, and where the old one has nothing to
 * say, `kept` is 0.
 */
export function laidIn(old: Pixels, fresh: Pixels, kept: Uint8Array): Pixels {
  const { width, height } = old;
  const values = new Float32Array(width * height * CHANNELS);
  for (let at = 0; at < values.length; at += 1) {
    if (kept[at >> 2] === 1) {
      values[at] = (old.rgba[at] as number) - (fresh.rgba[at] as number);
    }
  }
  stretched({
    width,
    height,
    given: kept,
    values,
    guide: Float32Array.from(fresh.rgba),
  });
  const rgba = new Uint8Array(old.rgba);
  for (let at = 0; at < values.length; at += 1) {
    if (kept[at >> 2] !== 1) {
      rgba[at] = Math.max(
        0,
        Math.min(
          255,
          Math.round((fresh.rgba[at] as number) + (values[at] as number)),
        ),
      );
    }
  }
  return { width, height, rgba };
}
