/**
 * The round and straight edges of a traced drawing made exact: a ring that a picture
 * shows a little oval becomes a circle, the edges of a bar straight lines, and what
 * lies free between them, such as the letters of a sign, keeps its own curves. Where a
 * letter meets the ring, it goes on in its own direction until it reaches the exact
 * edge, and is cut there: no soft bend towards the ring, no hook and no sliver. Nothing
 * is drawn anew by hand and nothing is patched, which the user had an agent do for an
 * hour. Plain functions on the parts of a path in mm, for the window and the chat alike.
 */
import { arcSegments, type Circle, circleOf } from "./arcs.ts";
import { heldPins } from "./constraints.ts";
import {
  add,
  between,
  type Cubic,
  cross,
  cubicsOf,
  distance,
  dot,
  type Piece,
  partOf,
  type Sample,
  samplesOf,
  scale,
  sub,
  unit,
} from "./cubics.ts";
import { worldParts, worldStyle } from "./join.ts";
import { type Document, IDENTITY, type Id } from "./model.ts";
import type { Operation } from "./operations.ts";
import { type Draft, type Point, toPathData } from "./path-data.ts";
import { type Bounds, boundsOf } from "./region.ts";
import { evenOddParts } from "./winding.ts";

/** A straight edge: a point of it, its direction, and how far it goes from there, both ways. */
interface Line {
  readonly at: Point;
  readonly way: Point;
  readonly from: number;
  readonly to: number;
}

/** A round edge: a circle, and the way round that the drawing goes along it, as it lies inside or outside it. */
interface Round {
  readonly circle: Circle;
  readonly turn: 1 | -1;
}

/**
 * An exact edge: a circle or a line, each with the way that the drawing goes along it,
 * so that the two edges of a thin bar or ring stay two.
 */
type Edge = Round | { readonly line: Line };

/** What is asked of the exact edges besides being round and straight. */
export interface ExactOptions {
  /** How wide the ring is in mm: its inner edge at this distance from its outer one; as drawn unless given. */
  readonly ring?: number | undefined;
  /** How wide each bar is in mm, about its middle; as drawn unless given. */
  readonly bar?: number | undefined;
}

/** What was made exact. */
export interface ExactFound {
  /** The circles, the largest first, and how many straight edges, in mm. */
  readonly circles: readonly Circle[];
  readonly lines: number;
  /** The width of the ring between the two largest circles about one middle, where there are such. */
  readonly ring?: number;
  /** The widths of the bars between two straight edges side by side. */
  readonly bars: readonly number[];
  /** How oval the largest circle was drawn: its longer axis by its shorter one. */
  readonly oval: number;
  /** How far an edge moved at most, in mm. */
  readonly moved: number;
}

// Shares of the longer side of the drawing.
/** How far apart the points of the parts are taken. */
const STEP = 1 / 1500;
/** How far an edge may lie off its circle or line and still be of it. */
const OFF = 0.009;
/** The least length of a straight edge, level or upright, and of one at a slant, which a letter has too. */
const LEVEL_LENGTH = 0.12;
const SLANT_LENGTH = 0.3;
/** The least stretch of an edge that counts, and the longest bend between two edges that is their corner. */
const LEAST_RUN = 0.004;
const CORNER = 0.03;
/** How far off an edge that is already followed may stray and still be of it, where a picture drew a ring uneven. */
const STRAY = 0.02;
/** How far a free line is looked along for where it runs calmly, and how far it goes on at most. */
const SOFT = 0.02;
const REACH = 0.045;
/** The radius below which a line bends towards an edge rather than on its own way. */
const TIGHT = 0.03;

/** The turn in degrees up to which a line runs along an edge. */
const ALONG = 15;
/** The cosine of the turn from one point to the next that is a corner: 14 degrees. */
const SHARP = 0.97;
/** The turn in degrees up to which a straight edge is meant level or upright. */
const LEVEL = 2;
/**
 * The sine of the turn up to which a point of a line runs straight along it, 1.5
 * degrees, and the share of its points that do so at least: a curve that only passes a
 * direction on its way, as in the middle of an S, is no line.
 */
const TRUE = 0.026;
const TRUE_SHARE = 0.6;
/** How much of its circle an edge covers at least, and how many shares of a turn are counted. */
const LEAST_ROUND = 0.3;
const TURNS = 180;
/** How long a stretch goes on round a circle at least to count for it, by its radius. */
const ROUND_STRETCH = 0.08;
/** How oval a circle may be drawn, and how far off its ellipse it may lie, by its radius. */
const MOST_OVAL = 1.12;
const ROUND_OFF = 0.03;
/**
 * How far a part of its own may lie off its circle, by its radius, to be one: a small
 * one, as the hole to hang a sign by, up to a radius of a share of the drawing, more than
 * a larger one, such as the inside of an o, which is meant a little narrow.
 */
const ROUND_PART_OFF = 0.035;
const HOLE_OFF = 0.08;
const HOLE_SIZE = 0.03;

/**
 * The map that makes an ellipse a circle of the same area about its middle: the conic
 * nearest the points by least squares, and how oval it is. Null where the points are no
 * ellipse, or one more oval than a picture draws a circle.
 */
function roundMap(
  points: readonly Point[],
): { map: (point: Point) => Point; circle: Circle; oval: number } | null {
  const box = boundsOf([points]) as Bounds;
  const size = Math.max(box.width, box.height) / 2;
  const middle: Point = [box.x + box.width / 2, box.y + box.height / 2];
  // a x² + b xy + c y² + d x + e y = 1, by the normal equations.
  const rows = points.map((point) => {
    const [x, y] = scale(sub(point, middle), 1 / size);
    return [x * x, x * y, y * y, x, y];
  });
  const matrix = Array.from({ length: 5 }, (_, i) => [
    ...Array.from({ length: 5 }, (_, j) =>
      rows.reduce((sum, r) => sum + (r[i] as number) * (r[j] as number), 0),
    ),
    rows.reduce((sum, r) => sum + (r[i] as number), 0),
  ]);
  const solved = solve(matrix);
  if (!solved) {
    return null;
  }
  const [a, b, c, d, e] = solved as [number, number, number, number, number];
  const determinant = 4 * a * c - b * b;
  if (!(determinant > 0 && a > 0)) {
    return null;
  }
  const centre: Point = [
    (b * e - 2 * c * d) / determinant,
    (b * d - 2 * a * e) / determinant,
  ];
  const level =
    1 + a * centre[0] ** 2 + b * centre[0] * centre[1] + c * centre[1] ** 2;
  // The root of the matrix of the ellipse, which takes it to a circle of radius 1.
  const [p, q, r] = [a / level, b / 2 / level, c / level];
  const root = Math.sqrt(p * r - q * q);
  const trace = Math.sqrt(p + r + 2 * root);
  const [m11, m12, m22] = [(p + root) / trace, q / trace, (r + root) / trace];
  const spread = Math.hypot(p - r, 2 * q);
  const oval = Math.sqrt((p + r + spread) / (p + r - spread));
  const radius = size / Math.sqrt(root);
  const at = add(middle, scale(centre, size));
  const map = (point: Point): Point => {
    const [x, y] = scale(sub(point, at), radius / size);
    return [at[0] + m11 * x + m12 * y, at[1] + m12 * x + m22 * y];
  };
  const off = Math.max(
    ...points.map((point) => Math.abs(distance(map(point), at) - radius)),
  );
  return oval <= MOST_OVAL && off <= ROUND_OFF * radius
    ? { map, circle: { cx: at[0], cy: at[1], r: radius }, oval }
    : null;
}

/** The solution of a system of linear equations by Gauss, the right side as its last column; null where it has none. */
function solve(rows: number[][]): number[] | null {
  const count = rows.length;
  for (let at = 0; at < count; at += 1) {
    let best = at;
    for (let row = at + 1; row < count; row += 1) {
      const [one, other] = [rows[row], rows[best]] as [number[], number[]];
      best =
        Math.abs(one[at] as number) > Math.abs(other[at] as number)
          ? row
          : best;
    }
    [rows[at], rows[best]] = [rows[best] as number[], rows[at] as number[]];
    const own = rows[at] as number[];
    const lead = own[at] as number;
    if (Math.abs(lead) < 1e-9) {
      return null;
    }
    rows.forEach((row, index) => {
      if (index !== at) {
        const share = (row[at] as number) / lead;
        row.forEach((value, column) => {
          row[column] = value - share * (own[column] as number);
        });
      }
    });
  }
  return rows.map((row, at) => (row[count] as number) / (row[at] as number));
}

/** How far a point lies from an edge: more than 0 outside a circle, or left of a line. */
function offEdge(edge: Edge, point: Point): number {
  return "circle" in edge
    ? distance(point, [edge.circle.cx, edge.circle.cy]) - edge.circle.r
    : cross(edge.line.way, sub(point, edge.line.at));
}

/** Whether a line at a point runs along an edge near it, the way that it goes. */
function runsAlong(edge: Edge, { at, way }: Sample, off: number): boolean {
  if (Math.abs(offEdge(edge, at)) > off) {
    return false;
  }
  const slant = Math.sin((ALONG * Math.PI) / 180);
  if ("circle" in edge) {
    const out = unit(sub(at, [edge.circle.cx, edge.circle.cy]));
    return Math.abs(dot(out, way)) <= slant && edge.turn * cross(out, way) > 0;
  }
  const along = dot(edge.line.way, sub(at, edge.line.at));
  return (
    Math.abs(cross(edge.line.way, way)) <= slant &&
    dot(edge.line.way, way) > 0 &&
    along >= edge.line.from - off &&
    along <= edge.line.to + off
  );
}

/** The point of an edge nearest a point. */
function onEdge(edge: Edge, point: Point): Point {
  if ("circle" in edge) {
    const centre: Point = [edge.circle.cx, edge.circle.cy];
    return add(centre, scale(unit(sub(point, centre)), edge.circle.r));
  }
  const { at, way } = edge.line;
  return add(at, scale(way, dot(way, sub(point, at))));
}

/** Where the way from a point in a direction meets an edge first, at most so far; null where it doesn't. */
function meets(
  edge: Edge,
  from: Point,
  way: Point,
  most: number,
): Point | null {
  const hits: number[] = [];
  if ("circle" in edge) {
    const to = sub(from, [edge.circle.cx, edge.circle.cy]);
    const half = dot(to, way);
    const under = half * half - dot(to, to) + edge.circle.r ** 2;
    hits.push(-half - Math.sqrt(under), -half + Math.sqrt(under));
  } else {
    hits.push(-offEdge(edge, from) / cross(edge.line.way, way));
  }
  const hit = hits.find((each) => each >= -1e-6 && each <= most);
  return hit === undefined ? null : add(from, scale(way, hit));
}

/** The points where two edges cross. */
function crossings(one: Edge, other: Edge): Point[] {
  const [a, b] = "line" in one ? [one, other] : [other, one];
  if ("line" in a) {
    const { at, way } = a.line;
    if ("line" in b) {
      const slant = cross(b.line.way, way);
      return Math.abs(slant) < 0.05
        ? []
        : [add(at, scale(way, -offEdge(b, at) / slant))];
    }
    const to = sub(at, [b.circle.cx, b.circle.cy]);
    const half = dot(to, way);
    const under = half * half - dot(to, to) + b.circle.r ** 2;
    // No numbers where the line passes the circle by, which are near nothing.
    return [-half - Math.sqrt(under), -half + Math.sqrt(under)].map((each) =>
      add(at, scale(way, each)),
    );
  }
  return [];
}

/**
 * The further circles about the middle of one: the distances from it at which lines run
 * round it one way over a good part of a turn, such as the inner edge of a ring that
 * letters cover in places.
 */
function circlesAbout(
  samples: readonly Sample[],
  { cx, cy, r }: Circle,
  off: number,
  step: number,
  turn: 1 | -1,
): Round[] {
  const slant = Math.sin((ALONG * Math.PI) / 180);
  type Near = { far: number; share: number };
  const near: Near[] = [];
  // Only stretches that go on round it a while: a letter crosses the way round too.
  let stretch: Near[] = [];
  const end = () => {
    if (stretch.length * step >= ROUND_STRETCH * r) {
      near.push(...stretch);
    }
    stretch = [];
  };
  for (const { at, way } of samples) {
    const from = sub(at, [cx, cy]);
    const far = Math.hypot(...from);
    if (
      Math.abs(dot(unit(from), way)) > slant ||
      turn * cross(from, way) < 0 ||
      far > r - off / 4
    ) {
      end();
      continue;
    }
    if (
      stretch.length > 0 &&
      Math.abs(far - (stretch.at(-1) as Near).far) > 2 * step
    ) {
      end();
    }
    stretch.push({
      far,
      share: Math.floor(
        (Math.atan2(from[1], from[0]) / Math.PI + 1) * (TURNS / 2),
      ),
    });
  }
  end();
  near.sort((a, b) => a.far - b.far);
  const found: { r: number; turns: number }[] = [];
  let first = 0;
  near.forEach((each, last) => {
    while (each.far - (near[first] as { far: number }).far > 2 * off) {
      first += 1;
    }
    // Only where the window is as full as it gets, so that a photo of points stays quick.
    if (last % 16 !== 15 && last !== near.length - 1) {
      return;
    }
    const held = near.slice(first, last + 1);
    const turns = new Set(held.map(({ share }) => share)).size;
    const middle = (held[Math.floor(held.length / 2)] as { far: number }).far;
    if (turns >= LEAST_ROUND * TURNS) {
      const before = found.find((one) => Math.abs(one.r - middle) <= 3 * off);
      if (!before) {
        found.push({ r: middle, turns });
      } else if (turns > before.turns) {
        Object.assign(before, { r: middle, turns });
      }
    }
  });
  return found.map((each) => ({ circle: { cx, cy, r: each.r }, turn }));
}

/** The straight edges of the samples, level ones and upright ones exactly so, those side by side at one slant. */
function straightEdges(
  samples: readonly Sample[],
  step: number,
  size: number,
): Line[] {
  const degree = (way: Point) =>
    ((Math.atan2(way[1], way[0]) * 180) / Math.PI + 360) % 360;
  const apart = (a: number, b: number) => {
    const turn = Math.abs(a - b);
    return Math.min(turn, 360 - turn);
  };
  const angles = samples.map(({ way }) => degree(way));
  const lengths = new Float64Array(360);
  for (const angle of angles) {
    const own = Math.floor(angle);
    lengths[own] = (lengths[own] as number) + step;
  }
  // How long the lines within two degrees of each are together, the longest first.
  const around = Array.from(lengths, (_, at) => ({
    angle: at + 0.5,
    length: [-2, -1, 0, 1, 2].reduce(
      (sum, by) => sum + (lengths[(at + by + 360) % 360] as number),
      0,
    ),
  })).sort((a, b) => b.length - a.length);
  const ways: number[] = [];
  for (const { angle, length } of around) {
    if (
      length >= LEVEL_LENGTH * size &&
      ways.every((way) => apart(way, angle) > 4)
    ) {
      ways.push(angle);
    }
  }
  const lines: Line[] = [];
  for (const way of ways) {
    const along = samples.filter(
      (_, at) => apart(angles[at] as number, way) <= 4,
    );
    // The mean slant of what runs that way, made level or upright where it is meant so.
    const mean =
      way +
      along.reduce((sum, sample) => {
        // The shorter way round, from -180 to 180.
        return sum + ((degree(sample.way) - way + 540) % 360) - 180;
      }, 0) /
        along.length;
    const square = Math.round(mean / 90) * 90;
    const level = Math.abs(mean - square) <= LEVEL;
    const angle = ((level ? square : mean) * Math.PI) / 180;
    const direction: Point = [Math.cos(angle), Math.sin(angle)];
    const places = along
      .map(({ at, way: own }) => ({
        off: cross(direction, at),
        along: dot(direction, at),
        true: Math.abs(cross(direction, own)) <= TRUE ? 1 : 0,
      }))
      .sort((a, b) => a.off - b.off);
    const least = (level ? LEVEL_LENGTH : SLANT_LENGTH) * size;
    let first = 0;
    let best: { from: number; to: number } | null = null;
    const keep = () => {
      if (best && (best.to - best.from + 1) * step >= least) {
        const held = places.slice(best.from, best.to + 1);
        const alongs = held.map((each) => each.along);
        const share =
          held.reduce((sum, each) => sum + each.true, 0) / held.length;
        if (share < TRUE_SHARE) {
          best = null;
          return;
        }
        const off = (held[Math.floor(held.length / 2)] as { off: number }).off;
        lines.push({
          at: [-direction[1] * off, direction[0] * off],
          way: direction,
          from: Math.min(...alongs),
          to: Math.max(...alongs),
        });
      }
      best = null;
    };
    places.forEach(({ off }, last) => {
      while (off - (places[first] as { off: number }).off > OFF * size) {
        first += 1;
      }
      if (best && first > best.to) {
        keep();
      }
      if (!best || last - first > best.to - best.from) {
        best = { from: first, to: last };
      }
    });
    keep();
  }
  return lines;
}

/**
 * The two straight edges of each bar, one there and one back with the bar between them,
 * and how far apart they lie: level or upright ones, or ones across most of the drawing,
 * as the stroke of a letter is no bar.
 */
function barsOf(
  lines: readonly Line[],
  size: number,
): { one: number; other: number; width: number }[] {
  return lines.flatMap((line, one) =>
    lines.flatMap((next, other) => {
      // An outline goes clockwise, so that what it holds lies on this side of an edge.
      const width = offEdge({ line }, next.at);
      const [from, to] = [
        Math.max(line.from, -next.to),
        Math.min(line.to, -next.from),
      ];
      const level = Math.abs(line.way[0] * line.way[1]) < 1e-6;
      return other > one &&
        dot(line.way, next.way) < -1 + 1e-9 &&
        width > size / 1000 &&
        width < size / 8 &&
        to > from &&
        (level || to - from > 0.6 * size)
        ? [{ one, other, width }]
        : [];
    }),
  );
}

/** A stretch of a part: along an edge, or free, by its first and its last sample. */
interface Run {
  readonly edge: Edge | null;
  readonly from: number;
  readonly to: number;
}

/** Whether a free stretch that leaves an edge and comes back to it is but a flaw of it: never far from it. */
function isFlaw(
  edge: Edge,
  samples: readonly Sample[],
  { from, to }: Run,
  size: number,
): boolean {
  const count = samples.length;
  let far = 0;
  for (let at = from; at <= to; at += 1) {
    const { at: point } = samples[((at % count) + count) % count] as Sample;
    far = Math.max(far, Math.abs(offEdge(edge, point)));
  }
  return far <= OFF * size;
}

/**
 * The stretches of a closed part along the edges and between them, all round from a
 * stretch along an edge; null where none is long enough. A free one that leaves its
 * edge hardly at all is no letter but a flaw of the edge.
 */
function runsOf(
  samples: readonly Sample[],
  edges: readonly Edge[],
  step: number,
  size: number,
): Run[] | null {
  const count = samples.length;
  const labels = samples.map((sample) =>
    edges.findIndex((edge) => runsAlong(edge, sample, OFF * size)),
  );
  // An edge that is followed goes on while the line runs along it, a little farther off
  // too, both ways round.
  for (const way of [1, -1]) {
    for (let by = 1; by < 2 * count; by += 1) {
      const at = (((way * by) % count) + count) % count;
      const before = labels[(at - way + count) % count] as number;
      if (
        labels[at] === -1 &&
        before >= 0 &&
        runsAlong(edges[before] as Edge, samples[at] as Sample, STRAY * size)
      ) {
        labels[at] = before;
      }
    }
  }
  const runs: { label: number; length: number; from: number }[] = [];
  labels.forEach((label, at) => {
    const last = runs.at(-1);
    if (last?.label === label) {
      last.length += 1;
    } else {
      runs.push({ label, length: 1, from: at });
    }
  });
  // The first and the last are one where the part begins within a stretch.
  if (runs.length > 1 && runs[0]?.label === runs.at(-1)?.label) {
    const last = runs.pop() as { length: number; from: number };
    const first = runs[0] as { length: number; from: number };
    first.from = last.from - count;
    first.length += last.length;
  }
  const kept = runs.filter(
    ({ label, length }) => label >= 0 && length * step >= LEAST_RUN * size,
  );
  if (kept.length === 0) {
    return null;
  }
  const made: Run[] = [];
  kept.forEach((run, index) => {
    const next = kept[(index + 1) % kept.length] as (typeof kept)[number];
    const edge = edges[run.label] as Edge;
    const end = run.from + run.length - 1;
    const start = next.from + (index + 1 === kept.length ? count : 0);
    made.push({ edge, from: run.from, to: end });
    if (start > end + 1 || next.label !== run.label) {
      made.push({ edge: null, from: end, to: start });
    }
  });
  // Flaws of an edge: free, with the same edge before and after, and never far from it.
  const sound: Run[] = [];
  for (let at = 0; at < made.length; at += 1) {
    const run = made[at] as Run;
    const before = sound.at(-1);
    const after = made[at + 1];
    const flaw =
      run.edge === null &&
      before?.edge &&
      after?.edge === before.edge &&
      isFlaw(before.edge, samples, run, size);
    if (flaw) {
      sound[sound.length - 1] = { ...before, to: (after as Run).to };
      at += 1;
    } else {
      sound.push(run);
    }
  }
  return sound;
}

/**
 * Where a free stretch really begins, from one of its ends: the sample from which it runs
 * calmly on its own way, clear of the edge and of the soft bend towards it, and the point
 * where it meets the edge on that way; or its end and the point of the edge nearest to
 * it, where it doesn't.
 */
function startOf(
  edge: Edge,
  free: readonly Sample[],
  step: number,
  size: number,
): { skip: number; at: Point } {
  const most = Math.max(
    1,
    Math.floor(Math.min(free.length / 3, (SOFT * size) / step)),
  );
  // On which side of the edge the stretch lies, by where it is once it left it.
  const side = Math.sign(
    offEdge(edge, (free[Math.min(free.length - 1, 2 * most)] as Sample).at),
  );
  const span = Math.max(2, Math.round((LEAST_RUN * size) / step));
  const wayAt = (at: number) =>
    unit(
      sub(
        (free[at] as Sample).at,
        (free[Math.min(free.length - 1, at + span)] as Sample).at,
      ),
    );
  let skip = 0;
  for (let at = 0; at <= most; at += 1) {
    const own = free[at] as Sample;
    // Not yet out on its side of the edge, right before a corner, or in the bend to it.
    const beyond = side * offEdge(edge, own.at) < 0;
    const corner = dot(own.way, (free[at + 1] as Sample).way) < SHARP;
    const turn = Math.acos(
      Math.max(
        -1,
        Math.min(
          1,
          dot(wayAt(at), wayAt(Math.min(at + span, free.length - 2))),
        ),
      ),
    );
    if (beyond || corner || turn > (span * step) / (TIGHT * size)) {
      skip = at + 1;
    }
  }
  // Where it runs calmly, and gets to the edge on its way there; one that bends all along,
  // or that runs beside the edge once it is past its corner, is cut where it is.
  const calm = skip > most ? 0 : skip;
  const met = meets(edge, (free[calm] as Sample).at, wayAt(calm), REACH * size);
  return met
    ? { skip: calm, at: met }
    : { skip: 0, at: onEdge(edge, (free[0] as Sample).at) };
}

/** How far a stretch goes about the middle of a circle, in radians, from one point to another, as near as can be to a sweep. */
function sweepTo(
  circle: Circle,
  from: Point,
  to: Point,
  about: number,
): number {
  const centre: Point = [circle.cx, circle.cy];
  const [a, b] = [sub(from, centre), sub(to, centre)];
  const turn = Math.atan2(cross(a, b), dot(a, b));
  return turn + 2 * Math.PI * Math.round((about - turn) / (2 * Math.PI));
}

/** Twice the area within samples, less than 0 where they go round it the other way. */
const turningOf = (samples: readonly Sample[]) =>
  samples.reduce(
    (sum, { at }, index) =>
      sum + cross((samples.at(index - 1) as Sample).at, at),
    0,
  );

/**
 * A closed part with its stretches along edges made exact and its free ones as they are,
 * each taken on along its own way to the edge; null where nothing of it lies along one.
 */
function exactPart(
  curves: readonly Cubic[],
  samples: readonly Sample[],
  edges: readonly Edge[],
  step: number,
  size: number,
): { part: Draft; moved: number } | null {
  const count = samples.length;
  const sample = (at: number) =>
    samples[((at % count) + count) % count] as Sample;
  const runs = runsOf(samples, edges, step, size);
  if (!runs) {
    return null;
  }
  let moved = 0;
  // Where each stretch along an edge begins and ends now, and what lies between two.
  const joints = runs.map((run, index) => {
    if (run.edge) {
      for (let at = run.from; at <= run.to; at += 1) {
        moved = Math.max(moved, Math.abs(offEdge(run.edge, sample(at).at)));
      }
      return null;
    }
    const before = (runs[index - 1] as Run).edge as Edge;
    const after = (runs[(index + 1) % runs.length] as Run).edge as Edge;
    const free = Array.from({ length: run.to - run.from + 1 }, (_, by) =>
      sample(run.from + by),
    );
    const middle = (free[Math.floor(free.length / 2)] as Sample).at;
    const corner =
      free.length * step <= CORNER * size
        ? crossings(before, after)
            .sort((a, b) => distance(a, middle) - distance(b, middle))
            .find((each) => distance(each, middle) <= CORNER * size)
        : undefined;
    if (corner || free.length < 4) {
      const at = corner ?? onEdge(after, middle);
      return { start: at, end: at, pieces: [] as Piece[] };
    }
    const start = startOf(before, free, step, size);
    const end = startOf(after, [...free].reverse(), step, size);
    const first = run.from + start.skip;
    const last = run.to - end.skip;
    const whole = Math.floor(last / count) - Math.floor(first / count);
    return {
      start: start.at,
      end: end.at,
      pieces: [
        { to: sample(first).at },
        ...between(curves, sample(first), sample(last), whole),
        { to: end.at },
      ],
    };
  });
  const pieces: Piece[] = [];
  const at = (index: number) =>
    joints[((index % runs.length) + runs.length) % runs.length];
  const firstJoint = at(-1);
  if (!firstJoint) {
    // The whole part is one circle.
    const edge = (runs[0] as Run).edge as Round;
    const begin = onEdge(edge, sample(0).at);
    const round = arcSegments(
      edge.circle,
      begin,
      edge.turn * 2 * Math.PI,
      begin,
    );
    return { part: partOf(begin, round), moved };
  }
  runs.forEach((run, index) => {
    const joint = joints[index];
    if (joint) {
      pieces.push(...joint.pieces);
      return;
    }
    const edge = run.edge as Edge;
    const [from, to] = [
      (at(index - 1) as { end: Point }).end,
      (at(index + 1) as { start: Point }).start,
    ];
    if ("line" in edge) {
      pieces.push({ to });
      return;
    }
    const centre: Point = [edge.circle.cx, edge.circle.cy];
    let about = 0;
    for (let each = run.from; each < run.to; each += 1) {
      const [a, b] = [
        sub(sample(each).at, centre),
        sub(sample(each + 1).at, centre),
      ];
      about += Math.atan2(cross(a, b), dot(a, b));
    }
    pieces.push(
      ...arcSegments(
        edge.circle,
        from,
        sweepTo(edge.circle, from, to, about),
        to,
      ),
    );
  });
  const part = partOf(firstJoint.end, pieces);
  // A sliver beside an edge would lie down flat on it: what loses half of its area stays.
  const [before, after] = [samples, samplesOf(cubicsOf(part), step)].map(
    turningOf,
  ) as [number, number];
  return after / before > 0.5 ? { part, moved } : null;
}

/** The one edge of a part that is a circle, the way round that it goes. */
function roundOf(circle: Circle, samples: readonly Sample[]): Round[] {
  const { at, way } = samples[0] as Sample;
  const turn = cross(sub(at, [circle.cx, circle.cy]), way) > 0 ? 1 : -1;
  return [{ circle, turn }];
}

/**
 * The parts of a drawing with their round and straight edges exact, and what was found:
 * nothing where the drawing has none. A ring drawn a little oval makes the whole drawing
 * as much narrower or wider, so that its letters keep their place in it.
 */
export function exactParts(
  parts: readonly Draft[],
  options: ExactOptions = {},
): { parts: Draft[]; found: ExactFound } | null {
  // Each hole the other way round than what it lies in, as a trace has them.
  const facing = evenOddParts(parts).parts;
  const closed = facing.filter(
    (part) => part.closed && part.anchors.length > 1,
  );
  const boxOf = (part: Draft) =>
    boundsOf([part.anchors.map(({ at }) => at)]) as Bounds;
  const largest = [...closed].sort((a, b) => {
    const [one, other] = [boxOf(a), boxOf(b)];
    return other.width * other.height - one.width * one.height;
  })[0];
  if (!largest) {
    return null;
  }
  const whole = boxOf(largest);
  const size = Math.max(whole.width, whole.height);
  const step = STEP * size;
  // The largest circle of the drawing first, which says how oval all of it is drawn.
  const round = roundMap(
    samplesOf(cubicsOf(largest), step).map(({ at }) => at),
  );
  const placed = round
    ? facing.map((part) => ({
        closed: part.closed,
        anchors: part.anchors.map((anchor) => ({
          at: round.map(anchor.at),
          ...(anchor.in ? { in: round.map(anchor.in) } : {}),
          ...(anchor.out ? { out: round.map(anchor.out) } : {}),
        })),
      }))
    : facing;
  const looked = placed.map((part) => {
    const curves = part.closed && part.anchors.length > 1 ? cubicsOf(part) : [];
    return { part, curves, samples: samplesOf(curves, step) };
  });
  const main = facing.indexOf(largest);
  // Parts that are circles of their own, such as a hole to hang the sign by.
  const alone = looked.map(({ samples }, index) => {
    if (round && index === main) {
      return round.circle;
    }
    const fitted =
      samples.length > 12 ? circleOf(samples.map(({ at }) => at)) : null;
    const sharp = samples.some(
      ({ way }, at) =>
        dot(way, (samples[(at + 1) % samples.length] as Sample).way) < 0.9,
    );
    return fitted &&
      !sharp &&
      fitted.off <=
        fitted.circle.r *
          (fitted.circle.r <= HOLE_SIZE * size ? HOLE_OFF : ROUND_PART_OFF)
      ? fitted.circle
      : null;
  });
  const free = looked.flatMap(({ samples }, index) =>
    alone[index] ? [] : samples,
  );
  const ways = [1, -1] as const;
  const inner = round
    ? ways
        .flatMap((way) =>
          circlesAbout(free, round.circle, OFF * size, step, way),
        )
        .sort((a, b) => b.circle.r - a.circle.r)
    : [];
  const [widest] = inner;
  if (options.ring !== undefined && round && widest) {
    inner[0] = {
      ...widest,
      circle: { ...widest.circle, r: round.circle.r - options.ring },
    };
  }
  const rest = free.filter(
    (sample) => !inner.some((each) => runsAlong(each, sample, OFF * size)),
  );
  const lines = straightEdges(rest, step, size);
  const bars = barsOf(lines, size);
  for (const { one, other, width } of options.bar === undefined ? [] : bars) {
    // Each edge away from the other, half of what the bar lacks.
    const by = (width - (options.bar as number)) / 2;
    const out = (line: Line): Line => ({
      ...line,
      at: add(line.at, scale([-line.way[1], line.way[0]], by)),
    });
    lines[one] = out(lines[one] as Line);
    lines[other] = out(lines[other] as Line);
  }
  const edges: Edge[] = [...inner, ...lines.map((line) => ({ line }))];
  let moved = 0;
  const made = looked.map(({ part, curves, samples }, index) => {
    const own = alone[index];
    const exact = own
      ? exactPart(curves, samples, roundOf(own, samples), step, size)
      : samples.length > 0 && edges.length > 0
        ? exactPart(curves, samples, edges, step, size)
        : null;
    moved = Math.max(moved, exact?.moved ?? 0);
    return exact?.part ?? part;
  });
  const circles = [
    ...alone.filter((each) => each !== null),
    ...inner.map(({ circle }) => circle),
  ].sort((a, b) => b.r - a.r);
  if (circles.length + lines.length === 0) {
    return null;
  }
  return {
    parts: made,
    found: {
      circles,
      lines: lines.length,
      ...(round && inner[0]
        ? { ring: round.circle.r - inner[0].circle.r }
        : {}),
      bars: bars.map(({ width }) => options.bar ?? width),
      oval: round?.oval ?? 1,
      moved,
    },
  };
}

/**
 * The step that makes the round and straight edges of the paths among ids exact, each in
 * its place on the artboard, and what it found; null where none has such an edge.
 */
export function exactEdit(
  document: Document,
  ids: readonly Id[],
  options: ExactOptions = {},
): {
  label: string;
  operations: Operation[];
  found: ExactFound[];
  ids: Id[];
} | null {
  const found: ExactFound[] = [];
  const changed: Id[] = [];
  const operations = ids.flatMap((id): Operation[] => {
    const path = document.objects[id];
    const made =
      path?.kind === "path" ? exactParts(worldParts(path), options) : null;
    if (!(path && made)) {
      return [];
    }
    found.push(made.found);
    changed.push(id);
    return [
      {
        type: "update-object",
        id,
        patch: {
          d: toPathData(made.parts),
          transform: IDENTITY,
          ...worldStyle(path),
          generator: undefined,
          constraints: undefined,
        },
      },
    ];
  });
  return operations.length === 0
    ? null
    : {
        label: `Make the round and straight edges of ${changed.length} path(s) exact`,
        operations: heldPins(document, operations),
        found,
        ids: changed,
      };
}
