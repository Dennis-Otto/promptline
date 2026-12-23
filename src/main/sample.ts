/**
 * The sample project of Promptline, which the build writes to dist/examples/ with its
 * names in English and in German, and which the menu opens in the language of the
 * window: the kit of an astronomical clock on the working area of the xTool X1, 615 ×
 * 320 mm, to cut from 3 mm birch plywood. On the left the dial: the lines of an
 * astrolabe for 50° north, drawn by the stereographic projection, the horizon, the
 * circles of equal altitude and of equal azimuth, the tropics, the equator and the
 * line of twilight, scored; day, twilight and night engraved in greys; and a ring of
 * twice twelve Roman hours. On the right a train of wheels with involute teeth that
 * mesh, each turned so that its teeth stand in the gaps of the next, whose module a
 * parameter drives, the large ones with curved spokes; a Graham escape wheel, the
 * pendulum with the name on its bob, the hands of the sun and the moon, and a comb
 * that tests the kerf. It is made with the tools that an agent calls: layers with
 * their processes, parameters and formulas, parametric parts, turns, holding tabs,
 * gradients engraved in greys, objects that keep to the centre of another and a text
 * on the radius of a circle. scripts/sample-project.ts writes the files again.
 */

import { archiveTime, packProject } from "../shared/document/file.ts";
import { History } from "../shared/document/history.ts";
import type { Document } from "../shared/document/model.ts";
import { startDocument } from "../shared/document/start.ts";
import type { Locale } from "../shared/i18n.ts";
import { mainLayout } from "./font.ts";
import { TOOLS } from "./mcp/tools.ts";
import type { Workspace } from "./mcp/workspace.ts";

type Point = readonly [number, number];

const n2 = (value: number) => Math.round(value * 100) / 100;
const n = (value: number) => String(n2(value));
const DEGREE = Math.PI / 180;

/** A line through points, as SVG path data, closed where asked. */
function polyline(points: readonly Point[], close = false): string {
  return `${points.map(([x, y], i) => `${i === 0 ? "M" : "L"}${n(x)} ${n(y)}`).join(" ")}${close ? " Z" : ""}`;
}

/** The point at a distance from a centre, at an angle clockwise from twelve o'clock. */
export function polar(cx: number, cy: number, r: number, angle: number): Point {
  return [cx + r * Math.sin(angle), cy - r * Math.cos(angle)];
}

/** Points on a circle from one angle to another, clockwise from twelve o'clock. */
function arc(
  cx: number,
  cy: number,
  r: number,
  from: number,
  to: number,
  steps: number,
): Point[] {
  return Array.from({ length: steps + 1 }, (_, k) =>
    polar(cx, cy, r, from + ((to - from) * k) / steps),
  );
}

/**
 * The rosette of a rose engine: circles of one radius whose centres go round the
 * middle at a distance, as path data.
 */
export function rosette(
  cx: number,
  cy: number,
  count: number,
  radius: number,
  distance: number,
  steps = 72,
): string {
  return Array.from({ length: count }, (_, i) => {
    const [ox, oy] = polar(cx, cy, distance, (i / count) * 2 * Math.PI);
    return polyline(arc(ox, oy, radius, 0, 2 * Math.PI, steps).slice(1), true);
  }).join(" ");
}

/** A circle of the projection: its centre, above the pole by dy, and its radius. */
export interface Circle {
  readonly dx: number;
  readonly dy: number;
  readonly radius: number;
}

/**
 * The plate of an astrolabe for a latitude, in degrees, whose edge is the tropic of
 * Capricorn at a radius in mm: the stereographic projection from the south pole of
 * the sky onto the plane of the equator, the north pole in the middle and the upper
 * meridian, where the sun stands at noon, straight up.
 */
export function astrolabe(latitude: number, capricorn: number) {
  const obliquity = 23.44;
  const equator = capricorn / Math.tan(((90 + obliquity) / 2) * DEGREE);
  /** How far from the pole a declination lies. */
  const reach = (declination: number) =>
    equator * Math.tan(((90 - declination) / 2) * DEGREE);
  /** Where a point of the meridian lies above the pole: up on the upper meridian. */
  const onMeridian = (declination: number) =>
    declination <= 90 ? reach(declination) : -reach(180 - declination);
  /** The circle of the points at an altitude above the horizon, in degrees. */
  const almucantar = (altitude: number): Circle => {
    const south = reach(latitude - 90 + altitude);
    const north = onMeridian(latitude + 90 - altitude);
    return {
      dx: 0,
      dy: (south + north) / 2,
      radius: Math.abs(south - north) / 2,
    };
  };
  // The circles of equal azimuth all go through the zenith and the nadir.
  const zenith = reach(latitude);
  const nadir = -reach(-latitude);
  const half = (zenith - nadir) / 2;
  /** The circle of the points at an azimuth, in degrees from the south; not 0 or 180. */
  const azimuth = (angle: number): Circle => ({
    dx: half * Math.tan((90 - angle) * DEGREE),
    dy: (zenith + nadir) / 2,
    radius: Math.abs(half / Math.cos((90 - angle) * DEGREE)),
  });
  return {
    equator,
    cancer: reach(obliquity),
    capricorn,
    horizon: almucantar(0),
    almucantar,
    azimuth,
  };
}

/**
 * The parts of a circle of the projection that lie where `inside` holds, as path
 * data: each a run of points, so that a circle that leaves the plate breaks off at
 * its edge. With `dash`, as many dashes as a run holds, each half of its step.
 */
export function arcsInside(
  cx: number,
  cy: number,
  circle: Circle,
  inside: (point: Point) => boolean,
  steps = 720,
  dash = 0,
): string {
  const runs: Point[][] = [];
  let run: Point[] = [];
  const centre: Point = [cx + circle.dx, cy - circle.dy];
  // From a point that is outside, if there is one, so that no run wraps round.
  const start =
    Array.from({ length: steps }, (_, k) => k).find(
      (k) =>
        !inside(
          polar(centre[0], centre[1], circle.radius, (k / steps) * 2 * Math.PI),
        ),
    ) ?? 0;
  for (let k = 0; k <= steps; k += 1) {
    const point = polar(
      centre[0],
      centre[1],
      circle.radius,
      ((start + k) / steps) * 2 * Math.PI,
    );
    if (inside(point)) {
      run.push(point);
    } else if (run.length > 0) {
      runs.push(run);
      run = [];
    }
  }
  if (run.length > 0) {
    runs.push(run);
  }
  const pieces =
    dash > 0
      ? runs.flatMap((each) =>
          Array.from({ length: Math.floor(each.length / dash) }, (_, k) =>
            each.slice(k * dash, k * dash + Math.ceil(dash / 2) + 1),
          ),
        )
      : runs;
  return pieces
    .filter((each) => each.length > 1)
    .map((each) => polyline(each))
    .join(" ");
}

/**
 * The part of a disc around a centre that lies outside a circle of the projection,
 * as one closed outline: an arc of the disc and an arc of the circle, between the
 * two points where they cross, which lie on either side of the meridian.
 */
export function outsideOf(
  cx: number,
  cy: number,
  radius: number,
  circle: Circle,
  steps = 180,
): string {
  // The circle's centre lies on the meridian, dy above the centre of the disc.
  const d = circle.dy;
  // Where the two circles cross, above the centre: x² + y² = r², x² + (y − d)² = ρ².
  const y = (radius ** 2 - circle.radius ** 2 + d ** 2) / (2 * d);
  const x = Math.sqrt(radius ** 2 - y ** 2);
  // The angles, clockwise from twelve o'clock, of the crossing on the right.
  const onDisc = Math.atan2(x, y);
  const onCircle = Math.atan2(x, y - d);
  return polyline(
    [
      // Round the disc on the side away from the circle, from right to left.
      ...arc(cx, cy, radius, onDisc, 2 * Math.PI - onDisc, steps),
      // And back along the circle, inside the disc.
      ...arc(
        cx + circle.dx,
        cy - d,
        circle.radius,
        2 * Math.PI - onCircle,
        onCircle,
        steps,
      ).slice(1, -1),
    ],
    true,
  );
}

/** Ticks around a centre: a line from inner to outer at each of `count` places but every `skip`th. */
export function ticks(
  cx: number,
  cy: number,
  count: number,
  inner: number,
  outer: number,
  skip = 0,
): string {
  return Array.from({ length: count }, (_, k) => k)
    .filter((k) => skip === 0 || k % skip !== 0)
    .map((k) => {
      const a = (k / count) * 2 * Math.PI;
      return polyline([polar(cx, cy, inner, a), polar(cx, cy, outer, a)]);
    })
    .join(" ");
}

/**
 * The windows of a wheel between its curved spokes, as one path: the spokes leave the
 * hub and meet the rim straight, and bend by `sweep` between, as on the wheels of a
 * clock; each keeps its width across it, also where it bends, so that no spoke is a
 * thinner web than the check lets stand.
 */
export function crossings(
  cx: number,
  cy: number,
  hub: number,
  rim: number,
  spokes: number,
  width: number,
  sweep: number,
  steps = 24,
): string {
  const centre = (spoke: number, t: number) =>
    (spoke / spokes) * 2 * Math.PI +
    sweep * (t - Math.sin(2 * Math.PI * t) / (2 * Math.PI));
  const radius = (t: number) => hub + (rim - hub) * t;
  // Half the width as an angle at a radius, wider where the spoke runs aslant: how far
  // its angle turns for each mm outwards, times the radius, is the tangent of its slant.
  const half = (t: number) =>
    (width / 2 / radius(t)) *
    Math.hypot(
      1,
      (radius(t) * sweep * (1 - Math.cos(2 * Math.PI * t))) / (rim - hub),
    );
  const along = Array.from({ length: steps + 1 }, (_, k) => k / steps);
  return Array.from({ length: spokes }, (_, spoke) => {
    const next = spoke + 1;
    return polyline(
      [
        // Out along the one spoke, round the rim, in along the next, round the hub.
        ...along.map((t) =>
          polar(cx, cy, radius(t), centre(spoke, t) + half(t)),
        ),
        ...arc(
          cx,
          cy,
          rim,
          centre(spoke, 1) + half(1),
          centre(next, 1) - half(1),
          steps,
        ).slice(1, -1),
        ...[...along]
          .reverse()
          .map((t) => polar(cx, cy, radius(t), centre(next, t) - half(t))),
        ...arc(
          cx,
          cy,
          hub,
          centre(next, 0) - half(0),
          centre(spoke, 0) + half(0),
          steps,
        ).slice(1, -1),
      ],
      true,
    );
  }).join(" ");
}

/**
 * The escape wheel of a Graham escapement: teeth with a front almost along the radius
 * and a long curved back, each with a land at its tip that the laser still makes.
 */
export function escapeWheel(
  cx: number,
  cy: number,
  teeth: number,
  outer: number,
  root: number,
  steps = 8,
): string {
  const pitch = (2 * Math.PI) / teeth;
  const land = 0.5 / outer;
  const points: Point[] = [];
  for (let tooth = 0; tooth < teeth; tooth += 1) {
    const at = tooth * pitch;
    points.push(polar(cx, cy, root, at - 0.1 * pitch));
    points.push(polar(cx, cy, outer, at));
    for (let k = 0; k <= steps; k += 1) {
      const t = k / steps;
      points.push(
        polar(
          cx,
          cy,
          outer - (outer - root) * t ** 0.6,
          at + land + (0.72 * pitch - land) * t,
        ),
      );
    }
  }
  return polyline(points, true);
}

/**
 * An outline along an axis whose half width at each place is the widest of its
 * parts: a stem between two places, and discs centred on the axis, which together
 * make one outline, as their union.
 */
function axial(
  from: number,
  to: number,
  half: (at: number) => number,
  place: (at: number, side: number) => Point,
  steps: number,
): string {
  const along = Array.from(
    { length: steps + 1 },
    (_, k) => from + ((to - from) * k) / steps,
  );
  return polyline(
    [
      ...along.map((at) => place(at, half(at))),
      ...[...along].reverse().map((at) => place(at, -half(at))),
    ],
    true,
  );
}

/** How far a disc reaches across the axis at a place, 0 beside it. */
const discHalf = (at: number, middle: number, radius: number) =>
  Math.abs(at - middle) < radius
    ? Math.sqrt(radius ** 2 - (at - middle) ** 2)
    : 0;

/**
 * A hand of the clock, lying to the right of its arbor at x, y: a ring around the
 * arbor, a leaf to its tip a millimetre broad, and, where given, a disc on it at a
 * share of its length, such as the sun or the moon, in one outline.
 */
export function hand(
  x: number,
  y: number,
  length: number,
  breadth: number,
  ring: number,
  disc: { readonly at: number; readonly radius: number } | null = null,
  steps = 160,
): string {
  const leaf = (s: number) =>
    breadth * Math.sin(Math.PI * s) * (1 - 0.4 * s) + 0.5 * s;
  return axial(
    x - ring,
    x + length,
    (at) =>
      Math.max(
        discHalf(at, x, ring),
        at < x ? 0 : leaf((at - x) / length),
        disc ? discHalf(at, x + disc.at * length, disc.radius) : 0,
      ),
    (at, side) => [at, y + side],
    steps,
  );
}

/**
 * The pendulum, hanging from a ring at the top: a rod down to the middle of its bob,
 * all one outline.
 */
export function pendulum(
  x: number,
  top: number,
  length: number,
  rod: number,
  ring: number,
  bob: number,
  steps = 240,
): string {
  const hook = top + ring;
  const middle = hook + length;
  return axial(
    top,
    middle + bob,
    (at) =>
      Math.max(
        discHalf(at, hook, ring),
        at > hook && at < middle ? rod / 2 : 0,
        discHalf(at, middle, bob),
      ),
    (at, side) => [x + side, at],
    steps,
  );
}

/** A wheel of the train: its teeth, its centre, its turn in degrees and its spokes. */
export interface Wheel {
  readonly name: string;
  readonly teeth: number;
  readonly centre: Point;
  readonly turn: number;
  readonly spokes?: number;
}

/**
 * The wheels of a train that mesh, each next one at an angle, in degrees clockwise
 * from twelve o'clock, from the one before: its centre the sum of their pitch radii
 * and the play away, and its turn such that its teeth stand in the gaps of the one
 * before, which the involute flanks keep apart by the play.
 */
export function train(
  first: Point,
  wheels: readonly (Omit<Wheel, "centre" | "turn"> & {
    readonly angle: number;
  })[],
  module: number,
  play: number,
): Wheel[] {
  const made: Wheel[] = [];
  const mod = (value: number, by: number) => ((value % by) + by) % by;
  for (const { angle, ...wheel } of wheels) {
    const before = made.at(-1);
    if (!before) {
      made.push({ ...wheel, centre: first, turn: 0 });
      continue;
    }
    const centre = polar(
      before.centre[0],
      before.centre[1],
      (module * (before.teeth + wheel.teeth)) / 2 + play,
      angle * DEGREE,
    );
    // How far, clockwise, the next tooth of the one before stands from the line of
    // the centres; on the pitch circles that is as far back on this one, where a gap
    // has to stand.
    const offset = mod(before.turn - angle, 360 / before.teeth);
    const back = (-offset * before.teeth) / wheel.teeth;
    const turn = mod(angle + 180 + back - 180 / wheel.teeth, 360 / wheel.teeth);
    made.push({ ...wheel, centre, turn });
  }
  return made;
}

/** A tool of Promptline by its name, called with its arguments, and its answer. */
export type ToolCall = (
  name: string,
  args: Record<string, unknown>,
) => Promise<Record<string, unknown>>;

/** The sample project in a language, made step by step as an agent would make it. */
export async function sampleDocument(language: Locale): Promise<Document> {
  // On the working area of the X1, which a new document has.
  const history = new History(startDocument(language));
  history.layout = mainLayout;
  const workspace: Workspace = {
    history,
    client: "Promptline",
    changed: () => {},
  };
  await drawSample(async (name, args) => {
    const tool = TOOLS.find(
      (each) => each.name === name,
    ) as (typeof TOOLS)[number];
    return (await tool.run(workspace, args as never)) as Record<
      string,
      unknown
    >;
  }, language);
  return history.document;
}

/** Where the dial lies, its radius and that of the plate of the astrolabe in it. */
const DIAL: Point = [165, 160];
const RADIUS = 150;
const PLATE = 120;
/** The latitude of the plate, in degrees: the middle of Europe. */
const LATITUDE = 50;
/** The module of the teeth and the play between the centres of two wheels, in mm. */
const MODULE = 1.5;
const PLAY = 0.8;
/** The colours of the lines: of the cuts, and of what is engraved and scored. */
const CUT = "#d6336c";
const INK = "#3b2412";

const ROMAN = [
  "XII",
  "I",
  "II",
  "III",
  "IIII",
  "V",
  "VI",
  "VII",
  "VIII",
  "IX",
  "X",
  "XI",
];

/**
 * The steps of the sample project, each a call of a tool of Promptline, on a new
 * document: the same steps that an agent takes over the MCP server, as the pictures
 * of the README show (test/pictures/demo-agent.mjs). The language is that of the names
 * alone; the drawing is the same in each.
 */
export async function drawSample(
  call: ToolCall,
  language: Locale,
): Promise<void> {
  const named = (english: string, german: string) =>
    language === "de" ? german : english;
  const id = async (name: string, args: Record<string, unknown>) =>
    (await call(name, args)).id as string;
  const [cx, cy] = DIAL;
  const cut = (args: Record<string, unknown>) =>
    id("add_shape", {
      layer: "layer-1",
      fill: null,
      stroke: CUT,
      strokeWidth: 0.1,
      ...args,
    });
  const line = (layer: string, width: number, args: Record<string, unknown>) =>
    id("add_shape", {
      kind: "path",
      x: 0,
      y: 0,
      layer,
      fill: null,
      stroke: INK,
      strokeWidth: width,
      ...args,
    });

  // The layers: the parts are cut, the rings and the numerals engraved as lines, the
  // lines of the sky scored, and day, twilight and night engraved in greys beneath.
  await call("update_layer", { id: "layer-1", name: named("Parts", "Teile") });
  await call("update_layer", {
    id: "engrave",
    name: named("Dial", "Zifferblatt"),
  });
  const score = await id("add_layer", {
    name: named("Sky", "Himmel"),
    process: "score",
  });
  const raster = await id("add_layer", {
    name: named("Day and night", "Tag und Nacht"),
    process: "engrave-raster",
  });
  await call("move_layer", { id: raster, position: 3 });

  // The parameters that the parts follow: the module of the teeth, the arbors that
  // the wheels turn on, and the thickness of the plywood, which the comb tests.
  const module = named("Module", "Modul");
  const arbors = named("Arbor", "Achse");
  const thickness = named("Thickness", "Dicke");
  await call("set_parameter", {
    name: module,
    expression: String(MODULE),
    description: named(
      "The module of the teeth of every wheel, in mm",
      "Der Modul der Zähne aller Räder, in mm",
    ),
  });
  await call("set_parameter", {
    name: arbors,
    expression: "4",
    description: named(
      "The diameter of the arbors",
      "Der Durchmesser der Achsen",
    ),
  });
  await call("set_parameter", {
    name: thickness,
    expression: "3",
    description: named(
      "The thickness of the plywood",
      "Die Dicke des Sperrholzes",
    ),
  });

  // The dial, held in the sheet by four tabs, and the bore of its arbor.
  const dial = await cut({
    kind: "ellipse",
    x: cx,
    y: cy,
    radiusX: RADIUS,
    radiusY: RADIUS,
    name: named("Dial", "Zifferblatt"),
  });
  await call("update_object", { id: dial, tabs: { count: 4, width: 0.6 } });
  const arbor = await cut({
    kind: "ellipse",
    x: cx,
    y: cy,
    radiusX: 2,
    radiusY: 2,
    name: named("Dial bore", "Bohrung Zifferblatt"),
  });
  await call("update_object", {
    id: arbor,
    formulas: { width: arbors, height: arbors },
  });

  // Day, twilight and night: the plate light, the sky below the horizon darker, and
  // below the line of twilight, 18° under it, darkest.
  const plate = astrolabe(LATITUDE, PLATE);
  const twilight = plate.almucantar(-18);
  await call("add_shape", {
    kind: "ellipse",
    x: cx,
    y: cy,
    radiusX: PLATE,
    radiusY: PLATE,
    name: named("Day", "Tag"),
    layer: raster,
    stroke: null,
    gradient: {
      kind: "radial",
      stops: [
        { offset: 0, color: "#ffffff" },
        { offset: 1, color: "#e8d8bc" },
      ],
    },
  });
  for (const [name, circle, color] of [
    [named("Twilight", "Dämmerung"), plate.horizon, "#a8845a"],
    [named("Night", "Nacht"), twilight, "#4a2c14"],
  ] as const) {
    await call("add_shape", {
      kind: "path",
      d: outsideOf(cx, cy, PLATE, circle),
      x: 0,
      y: 0,
      name,
      layer: raster,
      fill: color,
      stroke: null,
    });
  }

  // The lines of the sky, scored: the circles of equal altitude every 5°, those of
  // equal azimuth every 15° above the horizon, the line of twilight in dashes, and
  // the rosette of a rose engine round the pole.
  const onPlate = ([x, y]: Point) => Math.hypot(x - cx, y - cy) <= PLATE;
  const aboveHorizon = ([x, y]: Point) =>
    onPlate([x, y]) &&
    Math.hypot(x - cx - plate.horizon.dx, y - (cy - plate.horizon.dy)) <=
      plate.horizon.radius;
  await line(score, 0.15, {
    d: Array.from({ length: 17 }, (_, k) =>
      arcsInside(cx, cy, plate.almucantar(5 * (k + 1)), onPlate),
    ).join(" "),
    name: named("Circles of altitude", "Höhenkreise"),
  });
  // Each vertical circle holds an azimuth and the one opposite; the meridian is a line.
  const meridianFoot = plate.horizon.dy - plate.horizon.radius;
  await line(score, 0.15, {
    d: [
      polyline([
        [cx, cy - PLATE],
        [cx, cy - meridianFoot],
      ]),
      ...[15, 30, 45, 60, 75, 90, 105, 120, 135, 150, 165].map((angle) =>
        arcsInside(cx, cy, plate.azimuth(angle), aboveHorizon),
      ),
    ].join(" "),
    name: named("Arcs of azimuth", "Azimutbögen"),
  });
  await line(score, 0.2, {
    d: arcsInside(cx, cy, twilight, onPlate, 720, 6),
    name: named("Line of twilight", "Dämmerungslinie"),
  });
  await line(score, 0.12, {
    d: rosette(cx, cy, 30, 5, 4.5),
    name: named("Pole", "Pol"),
  });

  // Engraved: the horizon, the tropics, the equator and the edge of the plate, and
  // the ring of twice twelve hours around it, with its quarters.
  await line("engrave", 0.6, {
    d: arcsInside(cx, cy, plate.horizon, onPlate),
    name: named("Horizon", "Horizont"),
  });
  for (const [name, r, width] of [
    [named("Tropic of Cancer", "Wendekreis des Krebses"), plate.cancer, 0.35],
    [named("Equator", "Äquator"), plate.equator, 0.35],
    [
      named("Tropic of Capricorn", "Wendekreis des Steinbocks"),
      plate.capricorn,
      0.6,
    ],
    [named("Inner ring of hours", "Stundenring innen"), 124, 0.35],
    [named("Outer ring of hours", "Stundenring außen"), 146, 0.7],
  ] as const) {
    await call("add_shape", {
      kind: "ellipse",
      x: cx,
      y: cy,
      radiusX: r,
      radiusY: r,
      name,
      layer: "engrave",
      fill: null,
      stroke: INK,
      strokeWidth: width,
    });
  }
  await line("engrave", 0.35, {
    d: `${ticks(cx, cy, 96, 142.5, 146, 2)} ${ticks(cx, cy, 48, 139.5, 146, 2)}`,
    name: named("Quarter hours", "Viertelstunden"),
  });
  for (const [hour, numeral] of [...ROMAN, ...ROMAN].entries()) {
    const text = await id("add_text", {
      text: numeral,
      x: cx,
      y: cy,
      fontSize: 8.5,
      name: `${named("Hour", "Stunde")} ${hour + 1}`,
      layer: "engrave",
      fill: INK,
    });
    const [px, py] = polar(0, 0, 133, (hour / 24) * 2 * Math.PI);
    await call("centre_on", { id: text, on: arbor, dx: n2(px), dy: n2(py) });
  }

  // The train of wheels, each turned so that its teeth stand in the gaps of the
  // next, whose module and arbors follow the parameters; the large wheels with
  // curved spokes, their counts of teeth engraved on their hubs.
  const wheelName = named("Wheel", "Rad");
  const pinionName = named("Pinion", "Trieb");
  const wheels = train(
    [400, 80],
    [
      { name: `${wheelName} 80`, teeth: 80, angle: 0, spokes: 6 },
      { name: `${pinionName} 16`, teeth: 16, angle: 115 },
      { name: `${wheelName} 64`, teeth: 64, angle: 150, spokes: 5 },
      { name: `${pinionName} 12`, teeth: 12, angle: 235 },
      { name: `${wheelName} 48`, teeth: 48, angle: 200, spokes: 5 },
    ],
    MODULE,
    PLAY,
  );
  for (const wheel of wheels) {
    const [x, y] = wheel.centre;
    const gear = await id("add_part", {
      type: "gear",
      numbers: { teeth: wheel.teeth, module: MODULE, bore: 4 },
      x: n2(x),
      y: n2(y),
      layer: "layer-1",
    });
    await call("update_object", {
      id: gear,
      name: wheel.name,
      rotation: n2(wheel.turn),
      formulas: { module, bore: arbors },
    });
    if (wheel.spokes) {
      const root = (MODULE * wheel.teeth) / 2 - 1.25 * MODULE;
      const hub = 4 + wheel.teeth / 16;
      await cut({
        kind: "path",
        d: crossings(x, y, hub, root - 5, wheel.spokes, 3, 0.7),
        x: 0,
        y: 0,
        name: `${wheel.name} ${named("spokes", "Speichen")}`,
      });
      const label = await id("add_text", {
        text: `z ${wheel.teeth}`,
        x,
        y,
        fontSize: 2.4,
        name: `${wheel.name} ${named("number", "Zahl")}`,
        layer: "engrave",
        fill: INK,
      });
      await call("centre_on", { id: label, on: gear, dy: n2(hub - 2.4) });
    }
  }

  // The escape wheel of a Graham escapement, with its bore and four curved spokes.
  const [ex, ey] = [560, 52];
  await cut({
    kind: "path",
    d: `${escapeWheel(ex, ey, 30, 26, 21.5)} ${crossings(ex, ey, 6, 17.5, 4, 2.8, 0.9)}`,
    x: 0,
    y: 0,
    name: named("Escape wheel", "Hemmungsrad"),
  });
  const escapeBore = await cut({
    kind: "ellipse",
    x: ex,
    y: ey,
    radiusX: 2,
    radiusY: 2,
    name: named("Escape wheel bore", "Bohrung Hemmungsrad"),
  });
  await call("update_object", {
    id: escapeBore,
    formulas: { width: arbors, height: arbors },
  });

  // The pendulum: a ring to hang it, a rod and the bob, which carries the name and,
  // on the radius of a hidden circle, the year.
  const [px, top, length, bob] = [588, 98, 118, 15];
  await cut({
    kind: "path",
    d: pendulum(px, top, length, 4, 6, bob),
    x: 0,
    y: 0,
    name: named("Pendulum", "Pendel"),
  });
  await cut({
    kind: "ellipse",
    x: px,
    y: top + 6,
    radiusX: 2,
    radiusY: 2,
    name: named("Pendulum hole", "Pendel Aufhängung"),
  });
  const bobCentre = top + 6 + length;
  const rim = await id("add_shape", {
    kind: "ellipse",
    x: px,
    y: bobCentre,
    radiusX: bob - 2,
    radiusY: bob - 2,
    name: named("Bob", "Linse"),
    layer: "engrave",
    fill: null,
    stroke: INK,
    strokeWidth: 0.4,
  });
  const name = await id("add_text", {
    text: "Promptline",
    x: px,
    y: bobCentre,
    fontSize: 4.2,
    name: "Name",
    layer: "engrave",
    fill: INK,
  });
  await call("centre_on", { id: name, on: rim, dy: -1 });
  const guides = await id("add_layer", {
    name: named("Guides", "Hilfslinien"),
    process: "none",
  });
  const helper = await id("add_shape", {
    kind: "ellipse",
    x: px,
    y: bobCentre,
    radiusX: 8.5,
    radiusY: 8.5,
    name: named("Guide circle", "Hilfskreis"),
    layer: guides,
    fill: null,
    stroke: "#adb5bd",
    strokeWidth: 0.1,
  });
  await call("update_object", { id: helper, helper: true });
  const year = await id("add_text", {
    text: "MMXXVI",
    x: px,
    y: bobCentre + 4,
    fontSize: 2.6,
    letterSpacing: 0.5,
    name: named("Year", "Jahr"),
    layer: "engrave",
    fill: INK,
  });
  await call("text_radius_from", { id: year, from: helper, down: true });
  await call("centre_on", { id: year, on: rim, dy: 6.5 });
  await call("update_layer", { id: guides, visible: false });

  // The hands of the sun and the moon, ring, leaf and disc in one outline each, with
  // the bores of their arbors, and the sun and the moon engraved on their discs.
  for (const [label, x, y, handLength, breadth, ring, disc, sign] of [
    [
      named("Sun hand", "Sonnenzeiger"),
      345,
      293,
      118,
      3.6,
      5.5,
      { at: 0.74, radius: 8 },
      "sun",
    ],
    [
      named("Moon hand", "Mondzeiger"),
      480,
      262,
      84,
      4.2,
      6,
      { at: 0.78, radius: 6.5 },
      "moon",
    ],
  ] as const) {
    await cut({
      kind: "path",
      d: hand(x, y, handLength, breadth, ring, disc),
      x: 0,
      y: 0,
      name: label,
    });
    await cut({
      kind: "ellipse",
      x,
      y,
      radiusX: 1.5,
      radiusY: 1.5,
      name: `${label} ${named("bore", "Bohrung")}`,
    });
    const [sx, sr] = [x + disc.at * handLength, disc.radius];
    await call("add_shape", {
      layer: "engrave",
      name: `${label} ${named("picture", "Bild")}`,
      fill: INK,
      stroke: null,
      ...(sign === "sun"
        ? {
            kind: "star",
            points: 12,
            outer: sr - 1.2,
            inner: (sr - 1.2) * 0.55,
            x: n2(sx),
            y,
          }
        : {
            kind: "path",
            x: 0,
            y: 0,
            d: polyline(
              [
                ...arc(sx, y, sr - 1.2, 0, Math.PI, 24),
                ...arc(sx + 2.4, y, sr - 1.6, Math.PI, 0, 24),
              ],
              true,
            ),
          }),
    });
  }

  // The disc of the phases of the moon: sixty fine teeth, two moons engraved in
  // greys on opposite sides and the stars between them.
  const [mx, my] = [366, 200];
  const moonDisc = await id("add_part", {
    type: "gear",
    numbers: { teeth: 60, module: 0.9, bore: 4 },
    x: mx,
    y: my,
    layer: "layer-1",
  });
  await call("update_object", {
    id: moonDisc,
    name: named("Moon phase disc", "Mondphasenscheibe"),
    formulas: { bore: arbors },
  });
  for (const [index, side] of [-1, 1].entries()) {
    await call("add_shape", {
      kind: "ellipse",
      x: mx + side * 14.5,
      y: my,
      radiusX: 8.5,
      radiusY: 8.5,
      name: `${named("Moon", "Mond")} ${index + 1}`,
      layer: raster,
      stroke: null,
      gradient: {
        kind: "radial",
        stops: [
          { offset: 0, color: "#ffffff" },
          { offset: 0.7, color: "#d9c4a0" },
          { offset: 1, color: "#8a6a44" },
        ],
      },
    });
  }
  await call("add_shape", {
    kind: "path",
    x: 0,
    y: 0,
    d: [0, 28, 152, 180, 208, 332]
      .map((degrees, k) => {
        const [sx, sy] = polar(mx, my, k % 3 === 1 ? 19 : 14, degrees * DEGREE);
        const size = k % 3 === 1 ? 1.6 : 2.4;
        return polyline(
          Array.from({ length: 10 }, (_, i) =>
            polar(
              sx,
              sy,
              i % 2 === 0 ? size : size * 0.42,
              (i / 10) * 2 * Math.PI,
            ),
          ),
          true,
        );
      })
      .join(" "),
    name: named("Stars", "Sterne"),
    layer: "engrave",
    fill: INK,
    stroke: null,
  });

  // The comb that tests the kerf in the plywood that the parameter names.
  const comb = await id("add_part", {
    type: "comb",
    numbers: { material: 3, slots: 6 },
    x: 505,
    y: 288,
    layer: "layer-1",
  });
  await call("update_object", {
    id: comb,
    name: named("Test comb", "Testkamm"),
    formulas: { material: thickness },
  });

  // What the X1 does on each layer, for 3 mm birch plywood.
  await call("set_material", { material: "plywood-3" });
  // The wheels lie as they mesh, nearer to each other than the check's least gap,
  // which is meant so: they stand as they are.
  await call("acknowledge_findings", { kind: "too-close" });
}

/**
 * The file of the sample project in a language, as the build writes it: its entries
 * carry the time of the epoch given, in seconds, never of the moment, so that the same
 * source always makes the same bytes.
 */
export async function sampleProject(
  language: Locale,
  epoch?: string,
): Promise<Uint8Array> {
  return packProject(
    await sampleDocument(language),
    "sample",
    undefined,
    archiveTime(epoch),
  );
}
