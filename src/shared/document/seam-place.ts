/**
 * Where a part that is larger than the machine is cut apart: as few seams as the largest
 * piece allows, each where it hurts least. A seam keeps away from holes, letters and small
 * details where a line beside them does as well, never runs along an edge, where it would
 * leave a sliver, takes the shorter way through the material, and prefers pieces of about
 * one size. Its tabs are as large as the material and the piece let them be, spread evenly,
 * each with material all round it and clear of what is drawn there. Plain functions.
 */
import type { Point } from "./path-data.ts";
import {
  halfOf,
  overSeam,
  type Seam,
  type SeamJoint,
  sizeOfNeck,
  type Tab,
} from "./seam.ts";
import { webWidth } from "./web.ts";

/** A line that is cut into the part: its outline, a hole, or a slit that doesn't close. */
export interface CutLine {
  readonly kind: "outline" | "hole" | "slit";
  readonly points: readonly Point[];
}

/** Something drawn on the part, by its box, and what a seam through it costs. */
export interface Drawn {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly cost: number;
}

/** The part to place seams in. */
export interface Ground {
  readonly cuts: readonly CutLine[];
  readonly drawn: readonly Drawn[];
}

/** What the seams go by. */
export interface SeamRules {
  readonly joint: SeamJoint;
  /** How thick the material is, in mm. */
  readonly thickness: number;
  /** The kerf that the edges make up for, in mm. */
  readonly kerf: number;
}

/** A seam placed: with the range that it can move in, the others as they are. */
export interface PlacedSeam extends Seam {
  readonly from: number;
  readonly to: number;
  /** What it does to the part, less being better, to tell one way of cutting from another. */
  readonly cost: number;
  /** Where it passes the material, from one end of each stretch to the other, along it. */
  readonly contacts: readonly (readonly [number, number])[];
}

/** Why no seams can be placed: a place out of reach, or nowhere enough material to hold. */
export type NoSeams =
  | {
      readonly why: "range";
      readonly seam: number;
      readonly from: number;
      readonly to: number;
    }
  | { readonly why: "narrow"; readonly width: number };

/** The least that two pieces touch each other along a seam at its widest place, in mm. */
export const LEAST_CONTACT = 5;

/** The smallest and the largest tab, in mm: a smaller one breaks off, a larger one only costs length. */
const TAB_SIZES = [6, 20] as const;

/** How many tabs of its size lie along a seam: one for each so many of its widths. */
const PITCH = 3.2;

/** How many times its size a seam is long at least at its widest place, so that two small tabs hold it rather than a large one. */
const LENGTH = 5;

/** The share of a tab that the next smaller one tried has. */
const SMALLER = 0.8;

/** What a seam costs, by what it does to the part. */
const COSTS = {
  /** Through the material from edge to edge, by its length and the size of the part, so that it goes straight across. */
  contact: 10,
  /** Along an edge or through it aslant, for each mm of the edge that lies beside the seam. */
  beside: 1.5,
  /** Through a hole, or one near enough to leave a thin web, by its share of the part: small ones most. */
  hole: 30,
  /** Through a slit. */
  slit: 10,
  /** Where two pieces touch along a place too short for a tab. */
  short: 12,
  /** Beside what is drawn, or with a tab in it, by what a seam through it costs. */
  near: 0.4,
  /** How many mm a tab moves along the seam rather than through what is drawn, by what a seam through it costs. */
  away: 3,
  /** The most that all that is drawn on the part and that all slits count for. */
  most: 60,
  /** Pieces of another size than the others. */
  uneven: 15,
} as const;

/** The narrowest web of material beside a seam or a tab, in mm. */
const webOf = ({ thickness, kerf }: SeamRules) => webWidth(thickness, kerf);

/** The smallest tab that holds in the material: its neck as wide as the material is thick. */
const leastTab = ({ joint, thickness }: SeamRules) =>
  Math.max(TAB_SIZES[0], sizeOfNeck(joint, thickness));

/** The length of the longest stretch of material that a seam passes. */
const widestOf = (contacts: readonly (readonly [number, number])[]) =>
  contacts.reduce((most, [from, to]) => Math.max(most, to - from), 0);

/** Into how many bands the ground is cut, to find the edges beside a place. */
const BANDS = 512;

/** Lines as pairs of points along the seam and over it, seen from a line at 0. */
interface Edge {
  readonly a: Point;
  readonly b: Point;
  readonly slit: boolean;
}

/** The ground as a direction of seams sees it. */
class Along {
  readonly low: number;
  readonly high: number;
  /** The most that a seam may pass. */
  readonly breadth: number;
  readonly #edges: readonly Edge[];
  readonly #lines: readonly {
    readonly kind: CutLine["kind"];
    readonly low: number;
    readonly high: number;
  }[];
  readonly #drawn: readonly {
    readonly from: Point;
    readonly to: Point;
    readonly cost: number;
  }[];
  /** The side of a square as large as the material, which lengths are compared with. */
  readonly #side: number;
  readonly #web: number;
  /** The edges that lie in or beside each band of the ground, so that a place looks only at those of its own. */
  readonly #bands: readonly (readonly Edge[])[];

  constructor({ cuts, drawn }: Ground, axis: Seam["axis"], web: number) {
    const from = { axis, at: 0 };
    const lines = cuts.map(({ kind, points }) => ({
      kind,
      points: points.map((point) => overSeam(from, point)),
    }));
    let twice = 0;
    this.#edges = lines
      .flatMap(({ kind, points }) =>
        points.slice(kind === "slit" ? 1 : 0).map((b, at): Edge => {
          const a = points[
            kind === "slit" ? at : (at + points.length - 1) % points.length
          ] as Point;
          return { a, b, slit: kind === "slit" };
        }),
      )
      .filter(({ a, b }) => a[0] !== b[0] || a[1] !== b[1]);
    const range = (points: readonly Point[], over: 0 | 1) => {
      let [low, high] = [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
      for (const point of points) {
        low = Math.min(low, point[over]);
        high = Math.max(high, point[over]);
      }
      return { low, high };
    };
    this.#lines = lines.map(({ kind, points }) => {
      let own = 0;
      points.forEach(([x, y], at) => {
        const [nx, ny] = points[(at + 1) % points.length] as Point;
        own += x * ny - nx * y;
      });
      twice +=
        kind === "outline"
          ? Math.abs(own)
          : kind === "hole"
            ? -Math.abs(own)
            : 0;
      return { kind, ...range(points, 1) };
    });
    const outer = lines.flatMap(({ kind, points }) =>
      kind === "outline" ? points : [],
    );
    ({ low: this.low, high: this.high } = range(outer, 1));
    const across = range(outer, 0);
    this.breadth = across.high - across.low;
    this.#side = Math.sqrt(twice / 2);
    this.#web = web;
    const bands = Array.from({ length: BANDS }, (): Edge[] => []);
    for (const edge of this.#edges) {
      const [one, other] = [edge.a[1], edge.b[1]];
      const last = this.#band(Math.max(one, other) + web);
      for (
        let at = this.#band(Math.min(one, other) - web);
        at <= last;
        at += 1
      ) {
        (bands[at] as Edge[]).push(edge);
      }
    }
    this.#bands = bands;
    this.#drawn = drawn.map(({ x, y, width, height, cost }) => ({
      from: overSeam(from, [x, y]),
      to: overSeam(from, [x + width, y + height]),
      cost,
    }));
  }

  #band(at: number): number {
    const share = (at - this.low) / (this.high - this.low);
    return Math.min(BANDS - 1, Math.max(0, Math.floor(share * BANDS)));
  }

  /** The edges that a line at a place passes or lies beside. */
  #beside(at: number): readonly Edge[] {
    return this.#bands[this.#band(at)] as readonly Edge[];
  }

  /** The stretches of material that a line at a place passes, from one end of each to the other. */
  contacts(at: number): (readonly [number, number])[] {
    const passed = (slit: boolean) =>
      this.#beside(at)
        .filter(
          (edge) => edge.slit === slit && edge.a[1] <= at !== edge.b[1] <= at,
        )
        .map(({ a, b }) => a[0] + ((at - a[1]) * (b[0] - a[0])) / (b[1] - a[1]))
        .sort((one, other) => one - other);
    // Inside from the first edge of the outline to the second, and so on; a slit parts what
    // lies there, though it is cut out of nothing.
    const edges = passed(false);
    const slits = passed(true);
    return edges.flatMap((from, index) => {
      const to = edges[index + 1];
      if (index % 2 === 1 || to === undefined) {
        return [];
      }
      const ends = [
        from,
        ...slits.filter((slit) => slit > from && slit < to),
        to,
      ];
      return ends
        .slice(1)
        .map((end, each) => [ends[each] as number, end] as const);
    });
  }

  /** What a seam costs at a place, as COSTS says. */
  cost(at: number, rules: SeamRules, largest: number): number {
    const web = this.#web;
    const least = 2 * (halfOf(rules.joint, leastTab(rules)) + web);
    const contacts = this.contacts(at);
    const reach = Math.min(largest, widestOf(contacts) / LENGTH);
    let cost = 0;
    for (const [from, to] of contacts) {
      cost +=
        (COSTS.contact * (to - from)) / this.#side +
        (to - from < least ? COSTS.short : 0);
    }
    for (const { a, b } of this.#beside(at)) {
      const [low, high] = a[1] < b[1] ? [a[1], b[1]] : [b[1], a[1]];
      const beside = Math.min(high, at + web) - Math.max(low, at - web);
      if (beside >= 0) {
        // The part of the edge that lies beside the seam: all of one that runs along it.
        const share = high > low ? beside / (high - low) : 1;
        cost += COSTS.beside * Math.abs(b[0] - a[0]) * share;
      }
    }
    let slits = 0;
    for (const { kind, low, high } of this.#lines) {
      if (kind === "slit") {
        slits += low <= at && at <= high ? COSTS.slit : 0;
      } else if (kind === "hole" && low - web < at && at < high + web) {
        cost += COSTS.hole * (1 - (high - low) / (this.high - this.low));
      }
    }
    let drawn = 0;
    for (const { from, to, cost: own } of this.#drawn) {
      // Through it, or so near beside it that it stands on the edge or a tab reaches into it.
      drawn +=
        from[1] < at && at < to[1]
          ? own
          : from[1] - Math.max(web, reach) < at && at < to[1] + web
            ? own * COSTS.near
            : 0;
    }
    return cost + Math.min(COSTS.most, slits) + Math.min(COSTS.most, drawn);
  }

  /** The tabs of a size along a line at a place, and whether every stretch that takes one has all of its own. */
  tabs(
    at: number,
    size: number,
    joint: SeamJoint,
  ): { tabs: Tab[]; served: number; whole: boolean } {
    const web = this.#web;
    const near = this.#edges.filter(
      ({ a, b }) =>
        Math.max(a[1], b[1]) > at - web &&
        Math.min(a[1], b[1]) < at + size + web,
    );
    const drawn = this.#drawn.filter(
      ({ from, to }) => to[1] > at && from[1] < at + size,
    );
    // Whether a tab has material all round it, and through how much it cuts that is drawn there.
    const clear = (middle: number, half: number) =>
      near.every(
        (edge) =>
          !passesBox(edge, [
            [middle - half - web, at - web],
            [middle + half + web, at + size + web],
          ]),
      );
    const through = (middle: number, half: number) =>
      drawn.reduce(
        (sum, { from, to, cost }) =>
          sum + (to[0] > middle - half && from[0] < middle + half ? cost : 0),
        0,
      );
    let [served, whole] = [0, true];
    const tabs = this.contacts(at).flatMap(([from, to]): Tab[] => {
      const length = to - from;
      // The fingers of a comb are as wide as the gaps between them, an odd number in all.
      const fingers = joint === "fingers";
      const count = fingers
        ? Math.floor((length / size - 1) / 2)
        : length < 2 * (halfOf(joint, size) + web)
          ? 0
          : Math.max(1, Math.round(length / (PITCH * 2 * halfOf(joint, size))));
      if (count < 1) {
        return [];
      }
      const half = fingers ? length / (2 * count + 1) / 2 : halfOf(joint, size);
      const own = Array.from({ length: count }, (_, index) => {
        const slot = length / count;
        const middle = fingers
          ? from + (4 * index + 3) * half
          : from + (index + 0.5) * slot;
        const room = fingers ? 0 : Math.floor(slot / 2 - half);
        // The nearest place to its own that is clear of the edges and of what is drawn.
        const best = Array.from({ length: 2 * room + 1 }, (_, step) => {
          const off = (step % 2 === 0 ? 1 : -1) * Math.ceil(step / 2);
          return { middle: middle + off, off: Math.abs(off) };
        })
          .filter((each) => clear(each.middle, fingers ? half - web : half))
          .map((each) => ({ ...each, cost: through(each.middle, half) }))
          .sort(
            (one, other) =>
              one.off +
              one.cost * COSTS.away -
              (other.off + other.cost * COSTS.away),
          )[0];
        return best
          ? [{ tab: { at: best.middle, size, half }, cost: best.cost }]
          : [];
      }).flat();
      served += own.length > 0 ? 1 : 0;
      whole &&= own.length === count;
      // A tab through a letter shows more than any other: those beside the letters hold
      // alone where they are half of all, and two at least.
      const least = Math.min(...own.map(({ cost }) => cost));
      const beside = own.filter(({ cost }) => cost === least);
      return (beside.length >= Math.max(2, count / 2) ? beside : own).map(
        ({ tab }) => tab,
      );
    });
    return { tabs, served, whole };
  }
}

/** Whether a straight line passes a box, by its corners. */
function passesBox(
  { a, b }: Edge,
  [low, high]: readonly [Point, Point],
): boolean {
  let [from, to] = [0, 1];
  for (const over of [0, 1] as const) {
    const way = b[over] - a[over];
    if (way === 0) {
      if (a[over] <= low[over] || a[over] >= high[over]) {
        return false;
      }
      continue;
    }
    const [one, other] = [
      (low[over] - a[over]) / way,
      (high[over] - a[over]) / way,
    ];
    from = Math.max(from, Math.min(one, other));
    to = Math.min(to, Math.max(one, other));
  }
  return from < to;
}

/** The sizes of tabs to try, the largest first. */
function sizesOf(ground: Along, rules: SeamRules): number[] {
  if (rules.joint === "straight") {
    return [0];
  }
  const least = leastTab(rules);
  const sizes = [
    Math.max(least, Math.min(TAB_SIZES[1], ground.breadth / LENGTH)),
  ];
  while ((sizes.at(-1) as number) > least) {
    sizes.push(Math.max(least, (sizes.at(-1) as number) * SMALLER));
  }
  return sizes.map((size) => Math.round(size * 10) / 10);
}

/** The best tabs along a line at a place, of the sizes given: in every stretch of material that takes one. */
function bestTabs(
  ground: Along,
  at: number,
  width: number,
  sizes: readonly number[],
  rules: SeamRules,
): Tab[] {
  let best: ReturnType<Along["tabs"]> = { tabs: [], served: 0, whole: false };
  const least = sizes.at(-1);
  for (const size of sizes) {
    if (size > width / LENGTH && size !== least) {
      continue;
    }
    const made = ground.tabs(at, size, rules.joint);
    const more = made.served - best.served;
    if (more > 0 || (more === 0 && made.whole && !best.whole)) {
      best = made;
    }
  }
  return best.tabs;
}

/** At how many places a seam is tried at most, a mm apart or more. */
const PLACES = 400;

/**
 * The seams that cut a part apart in one direction so that no piece is longer than
 * `most`, tabs and kerf included, the first at the place that `moved` gives for it, if
 * any, and so on; or why there are none.
 */
export function placeSeams(
  shape: Ground,
  axis: Seam["axis"],
  most: number,
  rules: SeamRules,
  moved: readonly (number | undefined)[] = [],
): PlacedSeam[] | NoSeams {
  const ground = new Along(shape, axis, webOf(rules));
  const { low, high } = ground;
  const total = high - low;
  const end = most - rules.kerf;
  const seamsFor = (size: number) =>
    Math.ceil((total - end) / (end - size) - 1e-9);
  const all = sizesOf(ground, rules);
  const count = seamsFor(all.at(-1) as number);
  const sizes = all.filter((size) => seamsFor(size) === count);
  const longest = end - (sizes[0] as number);
  // A piece takes at least the tab that reaches into it, and what holds round that.
  const shortest = Math.min(
    (sizes[0] as number) + 2 * webOf(rules),
    total / (count + 1),
  );
  const reach = (at: number): readonly [number, number] => [
    Math.max(
      low + shortest * (at + 1),
      high - end - longest * (count - 1 - at),
    ),
    Math.min(high - shortest * (count - at), low + longest * (at + 1)),
  ];
  // The best way to each place of each seam, from the first to the last.
  let ways: { at: number; cost: number; before: number[] }[] = [
    { at: low, cost: 0, before: [] },
  ];
  const uneven = (length: number) =>
    COSTS.uneven * ((length * (count + 1)) / total - 1) ** 2;
  for (let seam = 0; seam < count; seam += 1) {
    const [from, to] = reach(seam);
    const own = moved[seam];
    // At whole mm from the edge of the part, and at the very start of the range, from where
    // the seams after it still reach the end.
    const step = Math.max(1, Math.ceil((to - from) / PLACES));
    const start = low + Math.ceil(from - low);
    const places =
      own === undefined
        ? [
            from,
            ...Array.from(
              { length: Math.max(0, Math.floor((to - start) / step) + 1) },
              (_, at) => start + at * step,
            ),
          ]
        : [own];
    const next = places.flatMap((at) => {
      let best: (typeof ways)[number] | undefined;
      let least = Number.POSITIVE_INFINITY;
      for (const way of ways) {
        const length = at - way.at;
        const cost = way.cost + uneven(length);
        if (
          length <= longest + 1e-6 &&
          length >= shortest - 1e-6 &&
          cost < least
        ) {
          [best, least] = [way, cost];
        }
      }
      return best && at >= from - 1e-6 && at <= to + 1e-6
        ? [
            {
              at,
              cost:
                least +
                (own === undefined
                  ? ground.cost(at, rules, sizes[0] as number)
                  : 0),
              before: [...best.before, at],
            },
          ]
        : [];
    });
    if (next.length === 0) {
      return { why: "range", seam, from, to };
    }
    ways = next;
  }
  const { before: places } = ways.reduce((best, way) =>
    way.cost + uneven(high - way.at) < best.cost + uneven(high - best.at)
      ? way
      : best,
  );
  const seams: PlacedSeam[] = [];
  for (const [index, at] of places.entries()) {
    const contacts = ground.contacts(at);
    const width = widestOf(contacts);
    if (width < LEAST_CONTACT) {
      return { why: "narrow", width };
    }
    const tabs =
      rules.joint === "straight"
        ? []
        : bestTabs(ground, at, width, sizes, rules);
    const [from, to] = reach(index);
    const [last, next] = [places[index - 1] ?? low, places[index + 1]];
    seams.push({
      axis,
      at,
      joint: rules.joint,
      tabs,
      contacts,
      cost: ground.cost(at, rules, sizes[0] as number),
      from: Math.max(
        from,
        last + shortest,
        (next ?? high) - (next === undefined ? end : longest),
      ),
      to: Math.min(to, last + longest, (next ?? high) - shortest),
    });
  }
  return seams;
}
