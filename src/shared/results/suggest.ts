/**
 * What to try next where a job came out too weak or too strong: rules of thumb, written
 * down here one by one, that a material test confirms.
 *
 * 1. What is proven comes first: where stronger values came out good on this material
 *    already, those are the ones to try after a job that was too weak, and the other way
 *    round.
 * 2. Where one job was too weak and another too strong, the values lie between: the
 *    middle of both. Where they contradict each other, such as the stronger one being too
 *    weak, or lie so close that nothing is between them, only a material test tells.
 * 3. Else a small step: 10 %, and 15 % for a cut that wasn't through, which has to be
 *    through for sure. Too weak: more power, as it takes no longer; at full power slower;
 *    and a pass more, each of them faster, before a cut gets very slow, as a slow one
 *    chars. Too strong: faster before less power, as it takes less time. A picture that
 *    goes by its dots rests longer or shorter on each in place of the speed.
 * 4. No step leaves what the module takes (laserProblem), nor goes further than three
 *    times from what Promptline's own material starts with. The third time in the same
 *    direction, a material test finds the place sooner.
 *
 * Plain functions, so that the window, the main process and the tests share them.
 */
import {
  C1_TOOL_INFO,
  type C1Settings,
  type C1Tool,
  c1Range,
} from "../document/c1-tools.ts";
import {
  BEAMS,
  type Laser,
  type LaserModule,
  laserFields,
  laserProblem,
  MATERIALS,
  materialLaser,
} from "../document/materials.ts";
import type { Process } from "../document/model.ts";
import { unsafeForLaser } from "../document/unsafe-material.ts";
import {
  lastWords,
  type Result,
  resultsLike,
  type Verdict,
  workModule,
} from "./result.ts";

/** What a step changes, or where its values come from. */
export type Change =
  | "proven"
  | "middle"
  | "more-power"
  | "less-power"
  | "slower"
  | "faster"
  | "longer-dots"
  | "shorter-dots"
  | "one-more-pass"
  | "more-pressure"
  | "less-pressure";

/** Why no values are suggested: only a material test tells, or nothing at all does. */
export type Stuck =
  "contradict" | "near" | "limit" | "far" | "unsafe" | "print" | "unknown";

/** What to try next: values of the laser or of the C1's tool, or why there are none. */
export interface Suggestion {
  readonly laser?: Laser;
  readonly c1?: C1Settings;
  readonly change?: Change;
  /** The result that the proven values, or the other side of the middle, come from. */
  readonly from?: Pick<Result, "at">;
  readonly stuck?: Stuck;
  /** Whether a material test tells more than the next step. */
  readonly test: boolean;
}

/** The size of a step, and that of a cut that wasn't through. */
const STEP = 1.1;
const CUT_STEP = 1.15;
/** What a step changes at least and at most, once its value is rounded. */
const LEAST = 1.04;
const MOST = 1.16;
/** A cut slower than this, in mm/s, chars: another pass comes first. */
const VERY_SLOW = 5;
/** How often a cut runs at most by a suggestion. */
const MOST_PASSES = 4;
/** How far a suggestion may go from what Promptline's own material starts with. */
const FURTHEST = 3;

/** A value rounded as one would type it: the larger, the rounder. */
function round(value: number): number {
  const grid =
    value >= 200
      ? 10
      : value >= 100
        ? 5
        : value >= 20
          ? 1
          : value >= 10
            ? 0.5
            : 0.1;
  return Math.round(Math.round(value / grid) * grid * 1000) / 1000;
}

/** A value a factor larger or smaller, rounded, where it stays within a range and the rounding keeps it a small step; else null. */
function stepped(
  value: number,
  factor: number,
  [low, high]: readonly [number, number],
  whole = false,
): number | null {
  const wanted = Math.min(high, Math.max(low, value * factor));
  const next = whole ? Math.round(wanted) : round(wanted);
  const ratio = next > value ? next / value : value / next;
  return next >= low && next <= high && ratio >= LEAST && ratio <= MOST
    ? next
    : null;
}

/** What a laser gives a place of the material, to compare two values of the same work: more is stronger. */
export function strengthOf(laser: Laser, dots: boolean): number {
  return dots
    ? laser.power * laser.passes * (laser.dot ?? 1)
    : (laser.power * laser.passes) / laser.speed;
}

/** Whether a process goes by the dots of a picture in place of a speed. */
const byDots = (process: Process, module: LaserModule, laser: Laser) =>
  laserFields(process, module, laser.beam).includes("dot");

/** Whether two values can be compared: the same lines, dots per inch and beam. */
const comparable = (one: Laser, two: Laser) =>
  one.lines === two.lines &&
  one.dpi === two.dpi &&
  (one.beam ?? BEAMS[0]) === (two.beam ?? BEAMS[0]);

/** The values that lie between two, as the middle of each value, or by the speed alone where they run a different number of times. */
function middleOf(tried: Laser, other: Laser, dots: boolean): Laser {
  const mean = (a: number, b: number) => (a + b) / 2;
  if (dots) {
    return {
      ...tried,
      power: Math.round(mean(tried.power, other.power)),
      dot: Math.round(mean(tried.dot ?? 0, other.dot ?? 0)),
    };
  }
  if (tried.passes === other.passes) {
    return {
      ...tried,
      power: Math.round(mean(tried.power, other.power)),
      speed: round(mean(tried.speed, other.speed)),
    };
  }
  const strength = Math.sqrt(
    strengthOf(tried, false) * strengthOf(other, false),
  );
  return {
    ...tried,
    speed: round((tried.power * tried.passes) / strength),
  };
}

/** The small step of a laser that was too weak or too strong; null where the module takes none. */
function stepOf(
  laser: Laser,
  process: Process,
  verdict: Verdict,
  dots: boolean,
  slowest: number,
): { laser: Laser; change: Change } | null {
  const cut = process === "cut";
  const size = cut && verdict === "weak" ? CUT_STEP : STEP;
  const power = (factor: number) =>
    stepped(laser.power, factor, [1, 100], true);
  const speed = (factor: number) => stepped(laser.speed, factor, [0.1, 1000]);
  const dot = (factor: number) =>
    stepped(laser.dot as number, factor, [40, 3000], true);
  if (verdict === "weak") {
    const more = power(size);
    if (more !== null) {
      return { laser: { ...laser, power: more }, change: "more-power" };
    }
    if (dots) {
      const longer = dot(size);
      return longer === null
        ? null
        : { laser: { ...laser, dot: longer }, change: "longer-dots" };
    }
    const slower = speed(1 / size);
    if (slower !== null && !(cut && slower < slowest)) {
      return { laser: { ...laser, speed: slower }, change: "slower" };
    }
    if (cut && laser.passes < MOST_PASSES) {
      const passes = laser.passes + 1;
      return {
        laser: {
          ...laser,
          passes,
          speed: round((laser.speed * passes) / (laser.passes * size)),
        },
        change: "one-more-pass",
      };
    }
    return null;
  }
  const less = power(1 / size);
  if (dots) {
    const shorter = dot(1 / size);
    if (shorter !== null) {
      return { laser: { ...laser, dot: shorter }, change: "shorter-dots" };
    }
  } else {
    const faster = speed(size);
    if (faster !== null) {
      return { laser: { ...laser, speed: faster }, change: "faster" };
    }
  }
  return less === null
    ? null
    : { laser: { ...laser, power: less }, change: "less-power" };
}

const stuck = (why: Stuck, test = true): Suggestion => ({ stuck: why, test });

/** What the C1's tool tries next: a little more or less pressure, within what the tool takes. */
function c1Step(c1: C1Settings, verdict: Verdict): Suggestion {
  const tool = c1.tool as C1Tool;
  if (C1_TOOL_INFO[tool].family === "print") {
    return stuck("print", false);
  }
  const { pressure } = c1;
  const next =
    pressure === undefined
      ? null
      : stepped(
          pressure,
          verdict === "weak" ? STEP : 1 / STEP,
          c1Range(tool, "pressure"),
          true,
        );
  return next === null
    ? stuck("limit", false)
    : {
        c1: { ...c1, pressure: next },
        change: verdict === "weak" ? "more-pressure" : "less-pressure",
        test: false,
      };
}

/**
 * What to try next after a job that came out as the user says, by the results of the
 * same work on the same material before it; null where it was good.
 */
export function suggestionFor(
  tried: Pick<Result, "device" | "material" | "work" | "verdict">,
  results: readonly Result[],
): Suggestion | null {
  const { device, work, verdict, material } = tried;
  if (verdict === "good") {
    return null;
  }
  if (device === "O1") {
    return stuck("print", false);
  }
  if (work.c1) {
    return c1Step(work.c1, verdict);
  }
  const { laser, process } = work;
  if (!laser) {
    return stuck("unknown");
  }
  if (unsafeForLaser(material.name)) {
    return stuck("unsafe", false);
  }
  const module = workModule(work, device);
  if (!module) {
    return stuck("unknown", false);
  }
  const dots = byDots(process, module, laser);
  const strength = strengthOf(laser, dots);
  const before = resultsLike(results, tried);
  const known = lastWords(before).filter(
    (each) => each.work.laser && comparable(each.work.laser, laser),
  );
  const strengthIn = (result: Result) =>
    strengthOf(result.work.laser as Laser, dots);
  // What lies on the side to go to, the nearest first; and what speaks against going there.
  const side = verdict === "weak" ? 1 : -1;
  const ahead = known
    .filter((each) => (strengthIn(each) - strength) * side > 0)
    .sort((a, b) => (strengthIn(a) - strengthIn(b)) * side);
  const against = known.some(
    (each) =>
      each.verdict !== verdict && (strengthIn(each) - strength) * side < 0,
  );
  const proven = ahead.find((each) => each.verdict === "good");
  const other = ahead.find(
    (each) => each.verdict !== verdict && each.verdict !== "good",
  );
  // What is proven lies beyond one that was too much already: both can't be right.
  if (
    against ||
    (proven && other && ahead.indexOf(other) < ahead.indexOf(proven))
  ) {
    return stuck("contradict");
  }
  if (proven) {
    return {
      laser: proven.work.laser as Laser,
      change: "proven",
      from: proven,
      test: false,
    };
  }
  if (other) {
    // The furthest that came out as this one lies nearer to the other side.
    const nearest = ahead
      .slice(0, ahead.indexOf(other))
      .reduce((_, each) => each.work.laser as Laser, laser);
    const between = middleOf(nearest, other.work.laser as Laser, dots);
    const at = strengthOf(between, dots);
    const ends = [strengthOf(nearest, dots), strengthIn(other)];
    return laserProblem(between) === null &&
      at > Math.min(...ends) &&
      at < Math.max(...ends)
      ? { laser: between, change: "middle", from: other, test: false }
      : stuck("near");
  }
  const start = startOf(material.id, process, module);
  const slowest = Math.max(VERY_SLOW, start ? (start.speed * 2) / 3 : 0);
  // It goes on from the furthest that was tried in this direction.
  const last = ahead.at(-1)?.work.laser ?? laser;
  const next = stepOf(last, process, verdict, dots, slowest);
  if (!next || laserProblem(next.laser)) {
    return stuck("limit");
  }
  if (start && comparable(start, next.laser)) {
    const ratio = strengthOf(next.laser, dots) / strengthOf(start, dots);
    if (ratio > FURTHEST || ratio < 1 / FURTHEST) {
      return stuck("far");
    }
  }
  return {
    ...next,
    test:
      before.slice(0, 2).filter((each) => each.verdict === verdict).length ===
      2,
  };
}

/** What Promptline's own material starts with for a process on a module; undefined for the user's own. */
function startOf(
  id: string,
  process: Process,
  module: LaserModule,
): Laser | undefined {
  const material = MATERIALS.find((each) => each.id === id);
  return material && materialLaser(material, process, module);
}
