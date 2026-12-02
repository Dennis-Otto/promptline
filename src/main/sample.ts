/**
 * The sample project of Promptline, which the build writes to
 * dist/examples/Promptline.promptline and the menu opens: a plaque to cut and engrave, ornamented from edge to edge, with
 * "Promptline" large in a cartouche in its middle. Leaves, berries, stars, blossoms
 * and tendrils fill the plate, each in its own place, and the grain of wood is scored
 * around them, so that no line burns twice. It is made with the tools that an agent
 * calls: layers with their processes, a parameter, holding tabs, a gradient engraved
 * in greys, a helper curve that words run along and one whose radius words take,
 * objects that keep to the centre of another, and copies around a circle.
 * scripts/sample-project.ts writes the file again.
 */
import { History } from "../shared/document/history.ts";
import type { Document } from "../shared/document/model.ts";
import { applyAll } from "../shared/document/operations.ts";
import { startDocument } from "../shared/document/start.ts";
import { mainLayout } from "./font.ts";
import { TOOLS, type Workspace } from "./mcp/tools.ts";

type Point = readonly [number, number];

/** Random numbers from a seed, the same each time, so that the file stays the same. */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const n = (value: number) => String(Math.round(value * 100) / 100);

/** A closed outline through points, as SVG path data. */
function closed(points: readonly Point[]): string {
  return `${points.map(([x, y], i) => `${i === 0 ? "M" : "L"}${n(x)} ${n(y)}`).join(" ")} Z`;
}

/** A circle as path data, in two arcs. */
function circle(cx: number, cy: number, r: number): string {
  return `M${n(cx - r)} ${n(cy)} A${n(r)} ${n(r)} 0 1 0 ${n(cx + r)} ${n(cy)} A${n(r)} ${n(r)} 0 1 0 ${n(cx - r)} ${n(cy)} Z`;
}

/** Whether a point lies inside a closed outline. */
function inside([x, y]: Point, outline: readonly Point[]): boolean {
  let within = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [xi, yi] = outline[i] as Point;
    const [xj, yj] = outline[j] as Point;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      within = !within;
    }
  }
  return within;
}

/**
 * The outline of a cartouche around its centre: a box whose corners are cut in by
 * quarter circles, with a round bulge in the middle of each side.
 */
export function cartouche(
  cx: number,
  cy: number,
  halfWidth: number,
  halfHeight: number,
  notch: number,
  bulge: number,
): Point[] {
  const points: Point[] = [];
  const arc = (ox: number, oy: number, r: number, from: number, to: number) => {
    for (let i = 0; i <= 12; i += 1) {
      const a = from + ((to - from) * i) / 12;
      points.push([ox + r * Math.cos(a), oy + r * Math.sin(a)]);
    }
  };
  const [l, r, t, b] = [
    cx - halfWidth,
    cx + halfWidth,
    cy - halfHeight,
    cy + halfHeight,
  ];
  const q = Math.PI / 2;
  // Clockwise from the top left: each corner a notch, each side a bulge outwards.
  arc(l, t, notch, q, 0);
  arc(cx, t, bulge, Math.PI, 2 * Math.PI);
  arc(r, t, notch, Math.PI, q);
  arc(r, cy, bulge, -q, q);
  arc(r, b, notch, -q, -Math.PI);
  arc(cx, b, bulge, 0, Math.PI);
  arc(l, b, notch, 0, -q);
  arc(l, cy, bulge, q, 3 * q);
  return points;
}

/** An ornament in its place: its kind, its middle, how far it reaches, and how it turns. */
export interface Ornament {
  readonly kind: "leaf" | "berries" | "star" | "blossom" | "tendril";
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly turn: number;
}

/**
 * Ornaments scattered over an area, each clear of the others and of the places that
 * are kept free, as many as fit: the larger first, the smaller in the gaps.
 */
export function scatter(
  random: () => number,
  area: { left: number; top: number; right: number; bottom: number },
  free: (point: Point) => boolean,
  first: readonly Ornament[] = [],
  tries = 14000,
): Ornament[] {
  const placed: Ornament[] = [...first];
  const kinds: [Ornament["kind"], number, number, number][] = [
    // kind, share, smallest and largest reach
    ["leaf", 0.4, 6.5, 13],
    ["berries", 0.17, 3.6, 5],
    ["star", 0.13, 3, 5.8],
    ["blossom", 0.17, 4.2, 7.8],
    ["tendril", 0.13, 4, 6.8],
  ];
  for (let attempt = 0; attempt < tries; attempt += 1) {
    // The larger in the first tries, the smaller later, which fill the gaps.
    const shrink = 1 - 0.6 * (attempt / tries);
    let pick = random();
    let chosen = kinds[0] as (typeof kinds)[number];
    for (const kind of kinds) {
      if (pick < kind[1]) {
        chosen = kind;
        break;
      }
      pick -= kind[1];
    }
    const [kind, , small, large] = chosen;
    const r = (small + (large - small) * random()) * shrink;
    const x = area.left + r + (area.right - area.left - 2 * r) * random();
    const y = area.top + r + (area.bottom - area.top - 2 * r) * random();
    const turn = random() * 2 * Math.PI;
    const ring = Array.from({ length: 10 }, (_, i): Point => {
      const a = (i / 10) * 2 * Math.PI;
      return [x + r * Math.cos(a), y + r * Math.sin(a)];
    });
    if (![[x, y] as Point, ...ring].every(free)) {
      continue;
    }
    if (
      placed.some(
        (other) => Math.hypot(other.x - x, other.y - y) < other.r + r + 0.9,
      )
    ) {
      continue;
    }
    placed.push({ kind, x, y, r, turn });
  }
  return placed;
}

/** A point of an ornament, turned with it and moved to its place. */
function placer(ornament: Ornament) {
  const c = Math.cos(ornament.turn);
  const s = Math.sin(ornament.turn);
  return ([x, y]: Point): Point => [
    ornament.x + x * c - y * s,
    ornament.y + x * s + y * c,
  ];
}

/**
 * The lines of the ornaments, as path data: their outlines, the veins of the leaves
 * and the spirals of the tendrils, which are engraved as lines; and the berries and
 * the hearts of the blossoms, which are engraved as filled dots.
 */
export function ornamentPaths(ornaments: readonly Ornament[]): {
  lines: string;
  dots: string;
} {
  const lines: string[] = [];
  const dots: string[] = [];
  for (const ornament of ornaments) {
    const at = placer(ornament);
    const { r } = ornament;
    if (ornament.kind === "leaf") {
      // Two curves from tip to tip, a vein along it and three pairs across.
      const outline: Point[] = [];
      for (let i = 0; i <= 16; i += 1) {
        const t = i / 16;
        outline.push([
          r * (2 * t - 1),
          0.42 * r * Math.sin(Math.PI * t) ** 0.8,
        ]);
      }
      for (let i = 15; i >= 1; i -= 1) {
        const t = i / 16;
        outline.push([
          r * (2 * t - 1),
          -0.42 * r * Math.sin(Math.PI * t) ** 0.8,
        ]);
      }
      lines.push(closed(outline.map(at)));
      const [a, b] = [at([-r * 1.15, 0]), at([r * 0.85, 0])];
      lines.push(`M${n(a[0])} ${n(a[1])} L${n(b[0])} ${n(b[1])}`);
      for (const along of [-0.45, 0, 0.45]) {
        for (const side of [-1, 1]) {
          const [p, q] = [
            at([r * along, 0]),
            at([r * (along + 0.3), side * 0.28 * r]),
          ];
          lines.push(`M${n(p[0])} ${n(p[1])} L${n(q[0])} ${n(q[1])}`);
        }
      }
    } else if (ornament.kind === "berries") {
      // Three berries in a bunch, and their stalks.
      const [stem] = [at([0, -r * 0.95])];
      for (const angle of [
        Math.PI / 2,
        (7 * Math.PI) / 6,
        (11 * Math.PI) / 6,
      ]) {
        const [bx, by] = at([
          0.45 * r * Math.cos(angle),
          0.45 * r * Math.sin(angle) + 0.15 * r,
        ]);
        dots.push(circle(bx, by, 0.36 * r));
        lines.push(`M${n(stem[0])} ${n(stem[1])} L${n(bx)} ${n(by)}`);
      }
    } else if (ornament.kind === "star") {
      lines.push(
        closed(
          Array.from({ length: 10 }, (_, i) => {
            const a = (i / 10) * 2 * Math.PI - Math.PI / 2;
            const reach = i % 2 === 0 ? r : r * 0.42;
            return at([reach * Math.cos(a), reach * Math.sin(a)]);
          }),
        ),
      );
      const [cx, cy] = at([0, 0]);
      dots.push(circle(cx, cy, 0.14 * r));
    } else if (ornament.kind === "blossom") {
      // Five petals in one outline, and a heart.
      lines.push(
        closed(
          Array.from({ length: 60 }, (_, i) => {
            const a = (i / 60) * 2 * Math.PI;
            const reach = r * (0.55 + 0.45 * Math.abs(Math.cos(2.5 * a)));
            return at([reach * Math.cos(a), reach * Math.sin(a)]);
          }),
        ),
      );
      const [cx, cy] = at([0, 0]);
      dots.push(circle(cx, cy, 0.22 * r));
      // A large one has a second ring of petals inside, turned between the first,
      // and a ring of seeds around its heart.
      if (r > 9) {
        lines.push(
          closed(
            Array.from({ length: 60 }, (_, i) => {
              const a = (i / 60) * 2 * Math.PI + Math.PI / 5;
              const reach = r * 0.6 * (0.5 + 0.5 * Math.abs(Math.cos(2.5 * a)));
              return at([reach * Math.cos(a), reach * Math.sin(a)]);
            }),
          ),
        );
        for (let i = 0; i < 10; i += 1) {
          const a = (i / 10) * 2 * Math.PI;
          const [sx, sy] = at([0.32 * r * Math.cos(a), 0.32 * r * Math.sin(a)]);
          dots.push(circle(sx, sy, 0.035 * r));
        }
      }
    } else {
      // A spiral of two and a half turns, from the outside in.
      const spiral = Array.from({ length: 48 }, (_, i) => {
        const t = i / 47;
        const a = t * 5 * Math.PI;
        const reach = r * (1 - 0.88 * t);
        return at([reach * Math.cos(a), reach * Math.sin(a)]);
      });
      lines.push(
        spiral
          .map(([x, y], i) => `${i === 0 ? "M" : "L"}${n(x)} ${n(y)}`)
          .join(" "),
      );
    }
  }
  return { lines: lines.join(" "), dots: dots.join(" ") };
}

/**
 * The grain of wood over an area, as lines that wave and break off around each
 * ornament and each place that is kept free, so that nothing is scored twice.
 */
export function grain(
  random: () => number,
  area: { left: number; top: number; right: number; bottom: number },
  free: (point: Point) => boolean,
  ornaments: readonly Ornament[],
  spacing = 1.05,
  step = 1.4,
): string {
  const parts: string[] = [];
  const clear = ([x, y]: Point) =>
    free([x, y]) &&
    !ornaments.some(
      (each) =>
        Math.abs(each.x - x) < each.r + 0.8 &&
        Math.hypot(each.x - x, each.y - y) < each.r + 0.8,
    );
  const phase = random() * 10;
  for (let y0 = area.top; y0 <= area.bottom; y0 += spacing) {
    let run: Point[] = [];
    const flush = () => {
      if (run.length > 1) {
        parts.push(
          run
            .map(([x, y], i) => `${i === 0 ? "M" : "L"}${n(x)} ${n(y)}`)
            .join(" "),
        );
      }
      run = [];
    };
    for (let x = area.left; x <= area.right; x += step) {
      // Long slow waves, with a knot here and there.
      const y =
        y0 +
        0.35 * Math.sin(x / 23 + y0 / 9 + phase) +
        0.25 * Math.sin(x / 7.3 + y0 / 3.1);
      if (clear([x, y])) {
        run.push([x, y]);
      } else {
        flush();
      }
    }
    flush();
  }
  return parts.join(" ");
}

/** The sample project, made step by step as an agent would make it. */
export async function sampleDocument(): Promise<Document> {
  // On its artboard of 300 × 200 mm, which its drawing fills, not the X1's of a new one.
  const history = new History(
    applyAll(startDocument("de"), [
      { type: "set-artboard", artboard: { width: 300, height: 200 } },
    ]).document,
  );
  history.layout = mainLayout;
  const workspace: Workspace = {
    history,
    client: "Promptline",
    changed: () => {},
  };
  const call = async (name: string, args: Record<string, unknown>) => {
    const tool = TOOLS.find(
      (each) => each.name === name,
    ) as (typeof TOOLS)[number];
    return (await tool.run(workspace, args as never)) as Record<
      string,
      unknown
    >;
  };
  const id = async (name: string, args: Record<string, unknown>) =>
    (await call(name, args)).id as string;
  const random = seeded(20261201);
  const brown = "#4a2a12";

  // The layers: the outline is cut, the grain scored, the ornaments engraved as
  // lines, and the middle of the cartouche engraved in greys.
  await call("update_layer", { id: "engrave", name: "Ornamente" });
  const score = await id("add_layer", { name: "Maserung", process: "score" });
  const raster = await id("add_layer", {
    name: "Schattierung",
    process: "engrave-raster",
  });
  // The greys lie beneath everything else.
  await call("move_layer", { id: raster, position: 3 });

  // The plate, whose corners the parameter Rand rounds, with holding tabs, and two
  // holes to hang it, each in a ring of dots.
  await call("set_parameter", { name: "Rand", expression: "12" });
  const plate = await id("add_shape", {
    kind: "rect",
    x: 10,
    y: 10,
    width: 280,
    height: 180,
    name: "Platte",
    layer: "layer-1",
    fill: null,
    stroke: "#d6336c",
    strokeWidth: 0.1,
  });
  await call("update_object", {
    id: plate,
    formulas: { cornerRadius: "Rand" },
    tabs: { count: 4, width: 0.6 },
  });
  const frame = await id("add_shape", {
    kind: "rect",
    x: 16,
    y: 16,
    width: 268,
    height: 168,
    name: "Zierrahmen",
    layer: "engrave",
    fill: null,
    stroke: brown,
    strokeWidth: 0.5,
  });
  await call("update_object", {
    id: frame,
    formulas: { cornerRadius: "Rand - 6" },
  });
  const holes: Point[] = [
    [30, 30],
    [270, 30],
  ];
  for (const [index, [hx, hy]] of holes.entries()) {
    await call("add_shape", {
      kind: "ellipse",
      x: hx,
      y: hy,
      radiusX: 2.6,
      radiusY: 2.6,
      name: `Aufhängung ${index + 1}`,
      layer: "layer-1",
      fill: null,
      stroke: "#d6336c",
      strokeWidth: 0.1,
    });
    const dot = await id("add_shape", {
      kind: "ellipse",
      x: hx,
      y: hy - 5.2,
      radiusX: 0.55,
      radiusY: 0.55,
      name: `Perle ${index + 1}`,
      layer: "engrave",
      fill: brown,
      stroke: null,
    });
    const { copies } = await call("repeat_objects", {
      ids: [dot],
      count: 14,
      radius: 5.2,
    });
    await call("group_objects", {
      ids: [dot, ...(copies as string[])],
      name: `Perlenkranz ${index + 1}`,
    });
  }

  // The cartouche in the middle: two outlines, and its inside shaded in greys.
  const [cx, cy] = [150, 100];
  const outer = cartouche(cx, cy, 82, 31, 11, 7);
  const inner = cartouche(cx, cy, 78.5, 27.5, 11, 7);
  const keep = cartouche(cx, cy, 86, 35, 11, 7);
  await call("add_shape", {
    kind: "path",
    d: closed(outer),
    x: 0,
    y: 0,
    name: "Kartusche",
    layer: "engrave",
    fill: null,
    stroke: brown,
    strokeWidth: 0.6,
  });
  const shade = await id("add_shape", {
    kind: "path",
    d: closed(inner),
    x: 0,
    y: 0,
    name: "Kartusche innen",
    layer: raster,
    stroke: brown,
    strokeWidth: 0.3,
    gradient: {
      kind: "radial",
      stops: [
        { offset: 0, color: "#ffffff" },
        { offset: 0.72, color: "#f1e2c8" },
        { offset: 1, color: "#c49a6c" },
      ],
    },
  });

  // The ornaments, from edge to edge of the frame, clear of the cartouche and the
  // holes, and the grain around them.
  const area = { left: 18.5, top: 18.5, right: 281.5, bottom: 181.5 };
  const free = (point: Point) =>
    !inside(point, keep) &&
    holes.every(([hx, hy]) => Math.hypot(point[0] - hx, point[1] - hy) > 8);
  // A few large ones first, beside the cartouche and above and below it, then the
  // others around them.
  const large: Ornament[] = [
    { kind: "blossom", x: 43, y: 100, r: 15, turn: 0.3 },
    { kind: "blossom", x: 257, y: 100, r: 15, turn: 1.1 },
    { kind: "leaf", x: 112, y: 40, r: 13, turn: -0.25 },
    { kind: "leaf", x: 188, y: 40, r: 13, turn: Math.PI + 0.25 },
    { kind: "leaf", x: 112, y: 160, r: 13, turn: 0.25 },
    { kind: "leaf", x: 188, y: 160, r: 13, turn: Math.PI - 0.25 },
  ];
  const ornaments = scatter(random, area, free, large);
  const { lines, dots } = ornamentPaths(ornaments);
  const leaves = await id("add_shape", {
    kind: "path",
    d: lines,
    x: 0,
    y: 0,
    name: "Ranken und Blätter",
    layer: "engrave",
    fill: null,
    stroke: brown,
    strokeWidth: 0.35,
  });
  const berries = await id("add_shape", {
    kind: "path",
    d: dots,
    x: 0,
    y: 0,
    name: "Beeren",
    layer: "engrave",
    fill: brown,
    stroke: null,
  });
  await call("group_objects", { ids: [leaves, berries], name: "Ornament" });
  await call("add_shape", {
    kind: "path",
    d: grain(random, area, free, ornaments),
    x: 0,
    y: 0,
    name: "Holzmaserung",
    layer: score,
    fill: null,
    stroke: "#7a4a22",
    strokeWidth: 0.25,
  });

  // The words: the name large in the cartouche, a line along a helper curve above
  // it, and one below that takes the radius of the same curve.
  const title = await id("add_text", {
    text: "Promptline",
    x: 100,
    y: 90,
    fontSize: 22,
    letterSpacing: 0.4,
    name: "Name",
    layer: "engrave",
    fill: "#3a200c",
  });
  await call("centre_on", { id: title, on: shade, dy: -0.5 });
  // The helper curve lies on a layer of its own, hidden, which shows it when wanted.
  const guides = await id("add_layer", {
    name: "Hilfslinien",
    process: "none",
  });
  const arch = await id("add_shape", {
    kind: "ellipse",
    x: cx,
    y: cy + 4,
    radiusX: 62,
    radiusY: 24,
    name: "Bogen",
    layer: guides,
    fill: null,
    stroke: "#adb5bd",
    strokeWidth: 0.1,
  });
  await call("update_object", { id: arch, helper: true });
  const above = await id("add_text", {
    text: "• PARAMETRISCH · KI · LASER •",
    x: 120,
    y: 76,
    fontSize: 3.8,
    letterSpacing: 0.5,
    name: "Bogen oben",
    layer: "engrave",
    fill: brown,
  });
  await call("text_along", { id: above, curve: arch, at: 0.75, offset: 0.8 });
  const below = await id("add_text", {
    text: "VEKTOREDITOR FÜR XTOOL",
    x: 125,
    y: 118,
    fontSize: 3.8,
    letterSpacing: 0.5,
    name: "Bogen unten",
    layer: "engrave",
    fill: brown,
  });
  await call("update_layer", { id: guides, visible: false });
  await call("text_radius_from", {
    id: below,
    from: arch,
    offset: 40,
    down: true,
  });
  await call("centre_on", { id: below, on: shade, dy: 16 });
  return history.document;
}
