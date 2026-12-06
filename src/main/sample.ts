/**
 * The sample project of Promptline, which the build writes to
 * dist/examples/Promptline.promptline and the menu opens: the kit of a wall clock on
 * the working area of the xTool X1, 615 × 320 mm, to cut from 3 mm birch plywood. On
 * the left the dial, its middle engraved in greys and turned as guilloché, a rosette
 * and a band of waved rings scored around it, the minutes, the indices and the Roman
 * numerals engraved, and words on the radius of a helper circle; on the right the
 * train of wheels with involute teeth, which a parameter of their module drives, an
 * escape wheel, the hands, a living hinge for the case and a comb that tests the kerf.
 * It is made with the tools that an agent calls: layers with their processes,
 * parameters and formulas, parametric parts, holding tabs, a gradient engraved in
 * greys, copies around a circle, objects that keep to the centre of another and texts
 * on curves. scripts/sample-project.ts writes the file again.
 */
import { History } from "../shared/document/history.ts";
import type { Document } from "../shared/document/model.ts";
import { startDocument } from "../shared/document/start.ts";
import { mainLayout } from "./font.ts";
import { TOOLS, type Workspace } from "./mcp/tools.ts";

type Point = readonly [number, number];

const n2 = (value: number) => Math.round(value * 100) / 100;
const n = (value: number) => String(n2(value));

/** A line through points, as SVG path data, closed where asked. */
function polyline(points: readonly Point[], close = false): string {
  return `${points.map(([x, y], i) => `${i === 0 ? "M" : "L"}${n(x)} ${n(y)}`).join(" ")}${close ? " Z" : ""}`;
}

/** The point at a distance from a centre, at an angle clockwise from twelve o'clock. */
export function polar(cx: number, cy: number, r: number, angle: number): Point {
  return [cx + r * Math.sin(angle), cy - r * Math.cos(angle)];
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
  steps = 96,
): string {
  return Array.from({ length: count }, (_, i) => {
    const [ox, oy] = polar(cx, cy, distance, (i / count) * 2 * Math.PI);
    return polyline(
      Array.from({ length: steps }, (_, k): Point => {
        const a = (k / steps) * 2 * Math.PI;
        return [ox + radius * Math.cos(a), oy + radius * Math.sin(a)];
      }),
      true,
    );
  }).join(" ");
}

/**
 * The waved band of guilloché: rings a gap apart, each with its waves turned a little
 * further than the one inside it, which makes the moiré of a turned dial.
 */
export function wavedRings(
  cx: number,
  cy: number,
  inner: number,
  rings: number,
  gap: number,
  waves: number,
  depth: number,
  twist: number,
  steps = 360,
): string {
  return Array.from({ length: rings }, (_, j) =>
    polyline(
      Array.from({ length: steps }, (_, k) => {
        const a = (k / steps) * 2 * Math.PI;
        const r = inner + j * gap + depth * Math.sin(waves * a + j * twist);
        return polar(cx, cy, r, a);
      }),
      true,
    ),
  ).join(" ");
}

/** The minutes of a dial: a line from inner to outer for each minute but the hours. */
export function minuteTicks(
  cx: number,
  cy: number,
  inner: number,
  outer: number,
): string {
  return Array.from({ length: 60 }, (_, minute) => minute)
    .filter((minute) => minute % 5 !== 0)
    .map((minute) => {
      const a = (minute / 60) * 2 * Math.PI;
      return polyline([polar(cx, cy, inner, a), polar(cx, cy, outer, a)]);
    })
    .join(" ");
}

/**
 * A window of a wheel above its centre: the part of the ring between two radii that
 * spans an angle, its corners rounded, and how far the middle of its box lies above
 * the centre, which copies around the centre take as their radius.
 */
export function wheelWindow(
  cx: number,
  cy: number,
  inner: number,
  outer: number,
  angle: number,
  steps = 72,
): { d: string; middle: number } {
  const mid = (inner + outer) / 2;
  const half = (outer - inner) / 2;
  // A squircle in the angle and the radius: straight along the sides, round at the
  // corners.
  const bent = (value: number) => Math.sign(value) * Math.abs(value) ** 0.3;
  const points = Array.from({ length: steps }, (_, k) => {
    const u = (k / steps) * 2 * Math.PI;
    return polar(
      cx,
      cy,
      mid + half * bent(Math.sin(u)),
      (angle / 2) * bent(Math.cos(u)),
    );
  });
  const ys = points.map(([, y]) => y);
  return {
    d: polyline(points, true),
    middle: cy - (Math.min(...ys) + Math.max(...ys)) / 2,
  };
}

/**
 * A hand of the clock, lying to the right of its arbor at x, y: a ring around the
 * arbor and a leaf to its tip, in one outline.
 */
export function hand(
  x: number,
  y: number,
  length: number,
  breadth: number,
  ring: number,
  steps = 40,
): string {
  // The leaf leaves the ring where it is half as broad as the ring, and ends in a tip
  // a millimetre broad, which the laser still makes.
  const meet = Math.PI / 6;
  const start = ring * Math.cos(meet);
  const width = (s: number) =>
    ring * Math.sin(meet) * (1 - s) +
    breadth * Math.sin(Math.PI * s) * (1 - 0.4 * s) +
    0.5 * s;
  const points: Point[] = [];
  for (let k = 0; k <= steps; k += 1) {
    const a = meet + ((2 * Math.PI - 2 * meet) * k) / steps;
    points.push([x + ring * Math.cos(a), y + ring * Math.sin(a)]);
  }
  for (let k = 1; k <= steps; k += 1) {
    const s = k / steps;
    points.push([x + start + (length - start) * s, y - width(s)]);
  }
  for (let k = steps - 1; k >= 1; k -= 1) {
    const s = k / steps;
    points.push([x + start + (length - start) * s, y + width(s)]);
  }
  return polyline(points, true);
}

/** A wheel of the train: its teeth, its centre and the windows between its spokes. */
interface Wheel {
  readonly name: string;
  readonly teeth: number;
  readonly centre: Point;
  readonly windows?: {
    readonly count: number;
    readonly inner: number;
    readonly outer: number;
    readonly angle: number;
  };
}

/**
 * The module of the teeth, in mm, and the material between the tips of two wheels
 * that lie side by side on the sheet: wheels that meshed there would cut into each
 * other, as the check of the drawing finds.
 */
const MODULE = 1.5;
const APART = 4;

/**
 * The wheels of the train side by side, each next one at an angle clockwise from
 * twelve o'clock from the one before, its centre the sum of their tip radii and the
 * material between them away.
 */
export function train(
  first: Point,
  wheels: readonly (Omit<Wheel, "centre"> & { readonly angle: number })[],
): Wheel[] {
  const made: Wheel[] = [];
  for (const wheel of wheels) {
    const before = made.at(-1);
    const centre = before
      ? polar(
          before.centre[0],
          before.centre[1],
          (MODULE * (before.teeth + wheel.teeth + 4)) / 2 + APART,
          wheel.angle,
        )
      : first;
    const { angle: _, ...rest } = wheel;
    made.push({ ...rest, centre });
  }
  return made;
}

/** A tool of Promptline by its name, called with its arguments, and its answer. */
export type ToolCall = (
  name: string,
  args: Record<string, unknown>,
) => Promise<Record<string, unknown>>;

/** The sample project, made step by step as an agent would make it. */
export async function sampleDocument(): Promise<Document> {
  // On the working area of the X1, which a new document has.
  const history = new History(startDocument("de"));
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
  });
  return history.document;
}

/** Where the dial lies, and its radius. */
const DIAL: Point = [165, 160];
const RADIUS = 150;
/** The colours of the lines: of the cuts, and of what is engraved and scored. */
const CUT = "#d6336c";
const INK = "#3b2412";

/**
 * The steps of the sample project, each a call of a tool of Promptline, on a new
 * document: the same steps that an agent takes over the MCP server, as the pictures
 * of the README show (test/pictures/demo-agent.mjs).
 */
export async function drawSample(call: ToolCall): Promise<void> {
  const id = async (name: string, args: Record<string, unknown>) =>
    (await call(name, args)).id as string;
  const [cx, cy] = DIAL;

  // The layers: the parts are cut, the indices and the words engraved as lines, the
  // guilloché scored, and the middle of the dial engraved in greys beneath it all.
  await call("update_layer", { id: "layer-1", name: "Teile" });
  await call("update_layer", { id: "engrave", name: "Zifferblatt" });
  const score = await id("add_layer", { name: "Guilloché", process: "score" });
  const raster = await id("add_layer", {
    name: "Sonnenschliff",
    process: "engrave-raster",
  });
  await call("move_layer", { id: raster, position: 3 });

  // The parameters that the parts follow: the module of the teeth, the arbor that
  // every wheel turns on, and the thickness of the plywood, which the comb tests.
  await call("set_parameter", {
    name: "Modul",
    expression: String(MODULE),
    description: "The module of the teeth of every wheel, in mm",
  });
  await call("set_parameter", {
    name: "Achse",
    expression: "4",
    description: "The diameter of the arbors",
  });
  await call("set_parameter", {
    name: "Dicke",
    expression: "3",
    description: "The thickness of the plywood",
  });

  // The dial, held in the sheet by four tabs, and the bore of its arbor.
  const dial = await id("add_shape", {
    kind: "ellipse",
    x: cx,
    y: cy,
    radiusX: RADIUS,
    radiusY: RADIUS,
    name: "Zifferblatt",
    layer: "layer-1",
    fill: null,
    stroke: CUT,
    strokeWidth: 0.1,
  });
  await call("update_object", { id: dial, tabs: { count: 4, width: 0.6 } });
  const arbor = await id("add_shape", {
    kind: "ellipse",
    x: cx,
    y: cy,
    radiusX: 2,
    radiusY: 2,
    name: "Bohrung Zifferblatt",
    layer: "layer-1",
    fill: null,
    stroke: CUT,
    strokeWidth: 0.1,
  });
  await call("update_object", {
    id: arbor,
    formulas: { width: "Achse", height: "Achse" },
  });

  // The middle: a sunburst engraved in greys, the rosette of a rose engine over it
  // and the waved band around it, both scored.
  await call("add_shape", {
    kind: "ellipse",
    x: cx,
    y: cy,
    radiusX: 27,
    radiusY: 27,
    name: "Sonnenschliff",
    layer: raster,
    stroke: null,
    gradient: {
      kind: "radial",
      stops: [
        { offset: 0, color: "#ffffff" },
        { offset: 0.55, color: "#e9d3b0" },
        { offset: 1, color: "#8a5a2e" },
      ],
    },
  });
  await call("add_shape", {
    kind: "path",
    d: rosette(cx, cy, 36, 12, 11),
    x: 0,
    y: 0,
    name: "Rosette",
    layer: score,
    fill: null,
    stroke: INK,
    strokeWidth: 0.15,
  });
  await call("add_shape", {
    kind: "path",
    d: wavedRings(cx, cy, 31, 18, 2.15, 24, 1.1, 0.42),
    x: 0,
    y: 0,
    name: "Wellenband",
    layer: score,
    fill: null,
    stroke: INK,
    strokeWidth: 0.15,
  });

  // The chapter ring: two lines, the minutes, and twelve indices around the dial.
  for (const [name, r, width] of [
    ["Rand außen", 143, 0.6],
    ["Rand innen", 124.5, 0.35],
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
  await call("add_shape", {
    kind: "path",
    d: minuteTicks(cx, cy, 131, 138.5),
    x: 0,
    y: 0,
    name: "Minuten",
    layer: "engrave",
    fill: null,
    stroke: INK,
    strokeWidth: 0.45,
  });
  const index = await id("add_shape", {
    kind: "rect",
    x: cx - 1.4,
    y: cy - 139,
    width: 2.8,
    height: 12,
    cornerRadius: 0.6,
    name: "Index",
    layer: "engrave",
    fill: INK,
    stroke: null,
  });
  const { copies: indices } = await call("repeat_objects", {
    ids: [index],
    count: 12,
    radius: 133,
  });
  await call("group_objects", {
    ids: [index, ...(indices as string[])],
    name: "Indizes",
  });

  // The Roman numerals, each kept on its place around the arbor.
  const numerals = [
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
  for (const [hour, numeral] of numerals.entries()) {
    const text = await id("add_text", {
      text: numeral,
      x: cx,
      y: cy,
      fontSize: 13,
      name: `Ziffer ${numeral}`,
      layer: "engrave",
      fill: INK,
    });
    const [px, py] = polar(0, 0, 112, (hour / 12) * 2 * Math.PI);
    await call("centre_on", { id: text, on: arbor, dx: px, dy: py });
  }

  // The words: the name under twelve, a line on a hidden helper circle above it, and
  // one along the bottom of the same circle.
  const name = await id("add_text", {
    text: "Promptline",
    x: cx,
    y: cy,
    fontSize: 9,
    letterSpacing: 0.5,
    name: "Name",
    layer: "engrave",
    fill: INK,
  });
  await call("centre_on", { id: name, on: arbor, dy: -85 });
  const guides = await id("add_layer", {
    name: "Hilfslinien",
    process: "none",
  });
  const helper = await id("add_shape", {
    kind: "ellipse",
    x: cx,
    y: cy,
    radiusX: 98,
    radiusY: 98,
    name: "Hilfskreis",
    layer: guides,
    fill: null,
    stroke: "#adb5bd",
    strokeWidth: 0.1,
  });
  await call("update_object", { id: helper, helper: true });
  const motto = await id("add_text", {
    text: "TEMPUS FUGIT · MMXXVI",
    x: cx,
    y: cy + 90,
    fontSize: 4.2,
    letterSpacing: 0.9,
    name: "Devise",
    layer: "engrave",
    fill: INK,
  });
  await call("text_along", {
    id: motto,
    curve: helper,
    at: 0.25,
    offset: 1,
    flip: true,
  });
  const line = await id("add_text", {
    text: "PARAMETRISCH · KI · LASER",
    x: cx,
    y: cy - 74,
    fontSize: 3,
    letterSpacing: 0.6,
    name: "Zeile",
    layer: "engrave",
    fill: INK,
  });
  await call("text_radius_from", { id: line, from: helper, offset: -24 });
  await call("centre_on", { id: line, on: arbor, dy: -75 });
  await call("update_layer", { id: guides, visible: false });

  // The train of wheels, whose module and arbors follow the parameters, the windows
  // between their spokes copied around each centre.
  const wheels = train(
    [395, 74],
    [
      {
        name: "Rad 72",
        teeth: 72,
        angle: 0,
        windows: { count: 6, inner: 14, outer: 44, angle: 0.78 },
      },
      { name: "Trieb 16", teeth: 16, angle: (110 / 180) * Math.PI },
      {
        name: "Rad 56",
        teeth: 56,
        angle: (140 / 180) * Math.PI,
        windows: { count: 5, inner: 11, outer: 33, angle: 0.92 },
      },
      { name: "Trieb 12", teeth: 12, angle: (200 / 180) * Math.PI },
      {
        name: "Rad 40",
        teeth: 40,
        angle: (250 / 180) * Math.PI,
        windows: { count: 4, inner: 9, outer: 22, angle: 1.05 },
      },
    ],
  );
  for (const wheel of wheels) {
    const [x, y] = wheel.centre;
    const gear = await id("add_part", {
      type: "gear",
      numbers: { teeth: wheel.teeth, module: MODULE, bore: 4 },
      x,
      y,
      layer: "layer-1",
    });
    await call("update_object", {
      id: gear,
      name: wheel.name,
      formulas: { module: "Modul", bore: "Achse" },
    });
    if (wheel.windows) {
      const { count, inner, outer, angle } = wheel.windows;
      const window = wheelWindow(x, y, inner, outer, angle);
      const first = await id("add_shape", {
        kind: "path",
        d: window.d,
        x: 0,
        y: 0,
        name: `${wheel.name} Fenster`,
        layer: "layer-1",
        fill: null,
        stroke: CUT,
        strokeWidth: 0.1,
      });
      await call("repeat_objects", {
        ids: [first],
        count,
        radius: window.middle,
      });
      // Its count of teeth engraved on its hub, which goes where the wheel goes.
      const label = await id("add_text", {
        text: `z ${wheel.teeth}`,
        x,
        y,
        fontSize: n2((inner - 2) * 0.3),
        name: `${wheel.name} Zahl`,
        layer: "engrave",
        fill: INK,
      });
      await call("centre_on", {
        id: label,
        on: gear,
        dy: n2((inner + 2) / 2 + 1),
      });
    }
  }

  // The escape wheel, a star of thirty points with its bore and three windows.
  const [ex, ey] = [575, 45];
  const escapeWheel = await id("add_shape", {
    kind: "star",
    points: 30,
    outer: 24,
    inner: 20.5,
    x: ex,
    y: ey,
    name: "Hemmungsrad",
    layer: "layer-1",
    fill: null,
    stroke: CUT,
    strokeWidth: 0.1,
  });
  const escapeBore = await id("add_shape", {
    kind: "ellipse",
    x: ex,
    y: ey,
    radiusX: 2,
    radiusY: 2,
    name: "Bohrung Hemmungsrad",
    layer: "layer-1",
    fill: null,
    stroke: CUT,
    strokeWidth: 0.1,
  });
  await call("update_object", {
    id: escapeBore,
    formulas: { width: "Achse", height: "Achse" },
  });
  const escapeWindow = wheelWindow(ex, ey, 6, 16.5, 1.3);
  const spoke = await id("add_shape", {
    kind: "path",
    d: escapeWindow.d,
    x: 0,
    y: 0,
    name: "Hemmungsrad Fenster",
    layer: "layer-1",
    fill: null,
    stroke: CUT,
    strokeWidth: 0.1,
  });
  await call("repeat_objects", {
    ids: [spoke],
    count: 3,
    radius: escapeWindow.middle,
  });
  await call("group_objects", {
    ids: [escapeWheel, escapeBore, spoke],
    name: "Hemmung",
  });

  // The hands, each a ring and a leaf in one outline, with the bore of its arbor.
  for (const [label, y, length, breadth, ring] of [
    ["Minutenzeiger", 262, 118, 4.2, 5.5],
    ["Stundenzeiger", 293, 84, 5.4, 6.5],
  ] as const) {
    await call("add_shape", {
      kind: "path",
      d: hand(352, y, length, breadth, ring),
      x: 0,
      y: 0,
      name: label,
      layer: "layer-1",
      fill: null,
      stroke: CUT,
      strokeWidth: 0.1,
    });
    await call("add_shape", {
      kind: "ellipse",
      x: 352,
      y,
      radiusX: 1.5,
      radiusY: 1.5,
      name: `${label} Bohrung`,
      layer: "layer-1",
      fill: null,
      stroke: CUT,
      strokeWidth: 0.1,
    });
  }

  // The living hinge that bends the band of the case, and the comb that tests the
  // kerf in the plywood that the parameter names.
  await call("add_shape", {
    kind: "hinge",
    x: 488,
    y: 252,
    width: 112,
    height: 46,
    slit: 14,
    bridge: 3,
    spacing: 2,
    name: "Filmscharnier",
    layer: "layer-1",
    fill: null,
    stroke: CUT,
    strokeWidth: 0.1,
  });
  const comb = await id("add_part", {
    type: "comb",
    numbers: { material: 3, slots: 6 },
    x: 520,
    y: 200,
    layer: "layer-1",
  });
  await call("update_object", {
    id: comb,
    name: "Testkamm",
    formulas: { material: "Dicke" },
  });

  // What the X1 does on each layer, for 3 mm birch plywood.
  await call("set_material", { material: "plywood-3" });
}
