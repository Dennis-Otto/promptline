/**
 * What the machine does with the shapes of an SVG or a DXF file, as the file itself says
 * it: by the names of its layers, by the colours and the widths of its lines, by its
 * dashes and its filled areas, as the programs for lasers read them. Red is cut, blue is
 * scored, a filled area is engraved, and in a drawing of one kind of line alone that line
 * is cut. Each kind of shape comes onto a layer of its own, so that whoever sees it
 * otherwise changes one layer; no power and no speed are made up, those come from the
 * material. As plain functions, so that the tests run them without a file.
 * docs/editor.md
 */
import { COLOR_NAMES, type ColorName } from "./iron-template.ts";
import { type NamedWork, namedProcess } from "./layer-words.ts";
import { light } from "./look.ts";
import { isO1, machineOf } from "./machines.ts";
import { boxOfObjects } from "./measure.ts";
import {
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
  type Id,
  type Layer,
  type Process,
  type Style,
} from "./model.ts";
import { newIds } from "./new-ids.ts";
import type { Operation } from "./operations.ts";
import type { ImportedShape, ShapeOrigin, SvgImport } from "./svg-import.ts";

/** The kinds of shapes that a file tells apart. */
export type ShapeKind =
  | "line"
  | "dashed"
  | "centre"
  | "area"
  /** Lines alone that are drawn to be seen, engraved as wide as they are. */
  | "wide"
  /** All that a printer or a crystal takes as one picture. */
  | "picture"
  | "clear";

/** The shapes of a file that lie on one new layer, and what the machine does there. */
export interface PlannedLayer {
  /** The layer of the file that they come from; null where it has none, or is no name. */
  readonly file: string | null;
  readonly kind: ShapeKind;
  /** The colour of its lines; null for areas and what has no colour of its own. */
  readonly color: string | null;
  readonly process: Process;
  /** The shapes by their places in the file. */
  readonly shapes: readonly number[];
}

/** The most layers that an import adds: a file with more comes in by its colours alone. */
export const MOST_LAYERS = 24;

/** From how many mm on a line is drawn to be seen, where the file has much thinner ones too. */
const WIDE = 0.5;
/** How many times as wide as the thinnest line a wide one is at least. */
const WIDER = 3;

/**
 * The name of a colour as #rrggbb by its hue, as whoever drew it means it: the blue of
 * every program, #0000ff, lies nearer to a purple than to most blues by its numbers.
 */
export function hueName(color: string): ColorName {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) =>
    Number.parseInt(color.slice(at, at + 2), 16),
  );
  const [most, least] = [Math.max(r, g, b), Math.min(r, g, b)];
  const strength = most - least;
  if (most < 80) {
    return "black";
  }
  if (strength < 40) {
    return least > 225 ? "white" : "grey";
  }
  const sixth =
    most === r
      ? (g - b) / strength
      : most === g
        ? 2 + (b - r) / strength
        : 4 + (r - g) / strength;
  const hue = (sixth * 60 + 360) % 360;
  const [name] = HUES.find(([, upTo]) => hue < upTo) as (typeof HUES)[number];
  if (name === "red" && strength < most * 0.45) {
    return "pink";
  }
  return name === "orange" && most < 170 ? "brown" : name;
}

/** The hues in degrees up to which a colour has its name. */
const HUES: readonly (readonly [ColorName, number])[] = [
  ["red", 16],
  ["orange", 45],
  ["yellow", 70],
  ["green", 160],
  ["turquoise", 190],
  ["blue", 255],
  ["purple", 285],
  ["pink", 343],
  ["red", 361],
];

/** What a shape is, before the others of the file say what that means. */
interface Facts {
  readonly said: NamedWork | null;
  readonly file: string | null;
  readonly kind: ShapeKind;
  /** The colour of its line, or of its area where it has no line. */
  readonly color: string;
  readonly name: ColorName;
  readonly width: number;
}

/** Whether a style fills an area: one near white with a line round it is only the paper. */
const filled = ({ fill, stroke }: Style) =>
  fill !== null && !(light(fill) && stroke !== null);

function factsOf({ style }: ImportedShape, origin: ShapeOrigin): Facts {
  const color = style.stroke ?? style.fill ?? "#000000";
  return {
    said: origin.process ?? (origin.layer ? namedProcess(origin.layer) : null),
    // The layer 0 is the one that every file of DXF has, whatever lies on it.
    file: origin.layer === "0" ? null : origin.layer,
    kind:
      style.fill === null && style.stroke === null
        ? "clear"
        : filled(style)
          ? "area"
          : origin.line === "solid"
            ? "line"
            : origin.line,
    color,
    name: hueName(color),
    width: style.strokeWidth,
  };
}

/** The area of the box round some shapes. */
function reach(shapes: readonly ImportedShape[]): number {
  const box = boxOfObjects(
    shapes.map((shape) => ({ ...shape, id: "", process: null }) as DrawObject),
  );
  return box ? box.width * box.height : 0;
}

/**
 * Which colours of the lines that nothing else tells apart are cut: those that Boxes.py
 * cuts in; else red; else, where no layer is named for cutting, the only one, black, or
 * the one that reaches furthest, as an outline lies round what is drawn on it.
 */
function cutColours(
  lines: readonly { readonly shape: ImportedShape; readonly facts: Facts }[],
  maker: SvgImport["maker"],
  named: boolean,
): (facts: Facts) => boolean {
  if (maker === "boxes.py") {
    return ({ name }) => name === "black" || name === "blue";
  }
  const names = new Set(lines.map(({ facts }) => facts.name));
  if (names.has("red") || named) {
    return ({ name }) => name === "red";
  }
  if (names.size <= 1 || names.has("black")) {
    return ({ name }) => names.size <= 1 || name === "black";
  }
  // Blue is scored by custom, so another colour lies round it.
  const [widest] = [...names]
    .filter((name) => name !== "blue")
    .map((name) => ({
      name,
      reach: reach(
        lines.filter(({ facts }) => facts.name === name).map((x) => x.shape),
      ),
    }))
    .sort((one, other) => other.reach - one.reach);
  return ({ name }) => name === widest?.name;
}

/** What a laser does with each shape, and the kind of layer that it comes onto. */
function laserWork(
  shapes: readonly ImportedShape[],
  facts: readonly Facts[],
  maker: SvgImport["maker"],
): { process: Process; kind: ShapeKind }[] {
  // A line in the colour and the width of those round the areas belongs to their picture,
  // such as the mouth of a face, and would be cut out of it otherwise.
  const key = (each: Facts) => `${each.color} ${each.width}`;
  const drawn = new Set(
    facts
      .filter(
        (each, at) =>
          each.kind === "area" &&
          (shapes[at] as ImportedShape).style.stroke !== null,
      )
      .map(key),
  );
  const thinnest = Math.min(
    ...facts.filter((each) => each.kind === "line").map((each) => each.width),
  );
  const wide = ({ width }: Facts) => width >= WIDE && width >= thinnest * WIDER;
  const seen = (each: Facts) =>
    each.kind === "line" && (drawn.has(key(each)) || wide(each));
  const cut = cutColours(
    facts.flatMap((each, at) =>
      each.kind === "line" && each.said === null && !seen(each)
        ? [{ shape: shapes[at] as ImportedShape, facts: each }]
        : [],
    ),
    maker,
    facts.some((each) => each.said === "cut"),
  );
  // Areas of one dark colour burn whole; those of several, or beside lines that are drawn
  // to be seen, burn as the picture that they are, each as deep as it is dark.
  const engraved = facts.flatMap((each, at) =>
    (each.said === null || each.said === "engrave") &&
    (each.kind === "area" || seen(each))
      ? [{ each, fill: (shapes[at] as ImportedShape).style.fill }]
      : [],
  );
  const picture =
    engraved.some(({ each }) => each.kind === "line" || light(each.color)) ||
    new Set(engraved.map(({ fill }) => fill)).size > 1;
  const areas: Process = picture ? "engrave-raster" : "engrave-vector";
  const areaKind = engraved.some(({ each }) => each.kind === "area")
    ? "area"
    : "wide";
  return facts.map((each) => {
    const { said, kind } = each;
    if (kind === "clear") {
      return { process: "none", kind };
    }
    if (said !== null && said !== "engrave") {
      return { process: said, kind: kind === "area" ? "line" : kind };
    }
    if (kind === "area" || seen(each)) {
      return { process: areas, kind: areaKind };
    }
    if (said === "engrave") {
      return { process: "engrave-vector", kind };
    }
    if (kind !== "line") {
      return { process: kind === "dashed" ? "score" : "none", kind };
    }
    // Boxes.py writes its notes in red.
    const note = maker === "boxes.py" && each.name === "red";
    return { process: note ? "none" : cut(each) ? "cut" : "score", kind };
  });
}

/**
 * What another machine does with each shape: the O1 prints whatever no layer names for
 * the X1, a cutter cuts each colour out of its own sheet, and a crystal takes all of it
 * as the picture that it engraves.
 */
function otherWork(
  { said, kind }: Facts,
  machine: "printer" | "cutter" | "crystal",
): { process: Process; kind: ShapeKind } {
  if (kind === "clear" || said === "none") {
    return { process: "none", kind };
  }
  if (machine === "crystal") {
    return { process: "engrave-raster", kind: "picture" };
  }
  if (machine === "printer") {
    return said === "cut" || said === "score"
      ? { process: said, kind: kind === "area" ? "line" : kind }
      : { process: "print-and-cut", kind: "picture" };
  }
  const process =
    said === "engrave"
      ? "engrave-vector"
      : (said ?? (kind === "dashed" ? "score" : "cut"));
  return {
    process: kind === "centre" && said === null ? "none" : process,
    kind: kind === "area" ? "line" : kind,
  };
}

/** How the machine of a drawing works, as it tells what a file means. */
function workerOf(
  document: Document,
): "laser" | "printer" | "cutter" | "crystal" {
  const machine = machineOf(document.artboard);
  return machine?.crystal
    ? "crystal"
    : isO1(machine?.id)
      ? "printer"
      : machine?.id === "c1"
        ? "cutter"
        : "laser";
}

/** What is made first lies at the bottom: what is engraved before what is cut out. */
const RANK: Readonly<Record<Process, number>> = {
  none: 0,
  "engrave-raster": 1,
  "print-and-cut": 1,
  "engrave-vector": 2,
  score: 3,
  cut: 4,
};

/** The layers that the shapes of a file come onto, from the bottom to the top. */
export function planImport(
  document: Document,
  { shapes, origins, maker }: SvgImport,
): PlannedLayer[] {
  const facts = shapes.map((shape, at) =>
    factsOf(shape, origins[at] as ShapeOrigin),
  );
  const worker = workerOf(document);
  const works =
    worker === "laser"
      ? laserWork(shapes, facts, maker)
      : facts.map((each) => otherWork(each, worker));
  const sorted = (files: boolean, shades: boolean): PlannedLayer[] => {
    const layers = new Map<string, PlannedLayer & { shapes: number[] }>();
    facts.forEach((each, at) => {
      const { process, kind } = works[at] as (typeof works)[number];
      const file = files ? each.file : null;
      const color =
        kind === "line" ? (shades ? each.color : COLOR_NAMES[each.name]) : null;
      const key = JSON.stringify([file, process, kind, color]);
      const layer = layers.get(key);
      if (layer) {
        layer.shapes.push(at);
      } else {
        layers.set(key, { file, kind, color, process, shapes: [at] });
      }
    });
    return [...layers.values()].sort(
      (one, other) => RANK[one.process] - RANK[other.process],
    );
  };
  const whole = sorted(true, true);
  if (whole.length <= MOST_LAYERS) {
    return whole;
  }
  const byColour = sorted(false, true);
  return byColour.length <= MOST_LAYERS ? byColour : sorted(false, false);
}

/** The words that name the new layers, as the window or the chat has them. */
export interface ImportWords {
  /** Lines of a colour, with {color} for its name. */
  readonly lines: string;
  readonly dashed: string;
  readonly centre: string;
  readonly area: string;
  readonly wide: string;
  readonly picture: string;
  /** What has neither a line nor an area, such as the frame of a page. */
  readonly clear: string;
  readonly colors: Readonly<Record<ColorName, string>>;
}

/** The words of the chat, whose agent reads English. */
export const IMPORT_WORDS: ImportWords = {
  lines: "{color} lines",
  dashed: "Dashed lines",
  centre: "Centre lines",
  area: "Filled areas",
  wide: "Wide lines",
  picture: "Drawing",
  clear: "Without a colour",
  colors: Object.fromEntries(
    Object.keys(COLOR_NAMES).map((name) => [
      name,
      `${name.slice(0, 1).toUpperCase()}${name.slice(1)}`,
    ]),
  ) as Record<ColorName, string>,
};

/** A layer that an import added, and what it says of the shapes on it. */
export interface ImportedLayer {
  readonly id: Id;
  readonly name: string;
  readonly process: Process;
  /** The colour of its lines; null for areas and for lines told apart otherwise. */
  readonly color: string | null;
  /** How many objects lie on it. */
  readonly objects: number;
}

/**
 * The names of the new layers of a file: by the layer of the file or by what lies on it,
 * the name of the file behind it, or that alone for a file of one kind.
 */
export function layerNames(
  planned: readonly PlannedLayer[],
  title: string,
  words: ImportWords,
): string[] {
  const what = ({ kind, color }: PlannedLayer) =>
    kind === "line"
      ? words.lines.replace(
          "{color}",
          words.colors[hueName(color ?? "#000000")],
        )
      : words[kind];
  const taken = new Set<string>();
  return planned.map((layer) => {
    const alike = planned.filter((each) => each.file === layer.file).length;
    const parts = [
      ...(layer.file ? [layer.file] : []),
      ...(alike > 1 || (!layer.file && planned.length > 1)
        ? [what(layer)]
        : []),
    ];
    const wanted = parts.join(", ");
    let name = wanted;
    for (let n = 2; taken.has(name); n += 1) {
      name = `${wanted} ${n}`;
    }
    taken.add(name);
    return name ? `${name} (${title})` : title;
  });
}

/**
 * The style of a shape on a layer of a process: on one that cuts or scores, the line
 * that the laser follows, in the colour of its stroke or else of its fill, without a
 * fill, so that a drawing made to be seen filled shows every outline that is cut;
 * on any other layer as the file paints it.
 */
export function styleOn(style: Style, process: Process): Style {
  if (process !== "cut" && process !== "score") {
    return style;
  }
  return {
    fill: null,
    stroke: style.stroke ?? style.fill ?? DEFAULT_STYLE.stroke,
    strokeWidth: style.stroke ? style.strokeWidth : DEFAULT_STYLE.strokeWidth,
  };
}

/** The new layers of a file, empty yet, and where each of its shapes goes. */
export interface LaidOut {
  readonly layers: readonly (ImportedLayer & {
    readonly operation: Operation;
  })[];
  /** The shapes from the bottom layer to the top one: its place in the file, its layer, its place there and its style on it. */
  readonly places: readonly {
    readonly shape: number;
    readonly layer: Id;
    readonly index: number;
    readonly style: Style;
  }[];
}

/** The new layers that the shapes of a file come onto, `above` so many that the document has. */
export function laidOut(
  document: Document,
  imported: SvgImport,
  title: string,
  words: ImportWords,
  fresh: (kind: string) => Id,
  above: number,
): LaidOut {
  const planned = planImport(document, imported);
  const names = layerNames(planned, title, words);
  const layers = planned.map(({ process, color, shapes }, at) => {
    const layer: Layer = {
      id: fresh("layer"),
      name: names[at] as string,
      visible: true,
      locked: false,
      process,
      objects: [],
    };
    return {
      id: layer.id,
      name: layer.name,
      process,
      color,
      objects: shapes.length,
      operation: { type: "add-layer", layer, index: above + at } as Operation,
    };
  });
  return {
    layers,
    places: planned.flatMap(({ process, shapes }, at) =>
      shapes.map((shape, index) => ({
        shape,
        layer: (layers[at] as (typeof layers)[number]).id,
        index,
        style: styleOn(
          (imported.shapes[shape] as ImportedShape).style,
          process,
        ),
      })),
    ),
  };
}

/** The step that brings a file into the document, and the layers that it adds. */
export interface ImportEdit {
  readonly label: string;
  readonly operations: readonly Operation[];
  readonly layers: readonly ImportedLayer[];
}

/**
 * The step that puts the shapes of a file onto new layers on top, a layer for each kind of
 * work that planImport finds, each block of a DXF that has several shapes as a group.
 */
export function importEdit(
  document: Document,
  imported: SvgImport,
  file: string,
  words: ImportWords = IMPORT_WORDS,
): ImportEdit {
  const { next: fresh } = newIds(document);
  const { layers, places } = laidOut(
    document,
    imported,
    file.replace(/\.(svg|dxf)$/i, ""),
    words,
    fresh,
    document.layers.length,
  );
  const { groups, groupOf } = blocksOf(imported, fresh);
  return {
    label: `Import ${file}`,
    operations: [
      ...layers.map(({ operation }) => operation),
      ...groups,
      ...places.map(({ shape: at, layer, index, style }): Operation => {
        const shape = imported.shapes[at] as ImportedShape;
        const group = groupOf(at);
        return {
          type: "add-object",
          layer,
          index,
          object: {
            ...shape,
            id: fresh(shape.kind),
            style,
            process: null,
            ...(group ? { group } : {}),
          },
        };
      }),
    ],
    layers: layers.map(({ operation: _operation, ...layer }) => layer),
  };
}

/** The groups of the blocks that a file inserts with more than one shape each. */
function blocksOf(
  { origins }: SvgImport,
  fresh: (kind: string) => Id,
): { groups: Operation[]; groupOf: (shape: number) => Id | null } {
  const counts = new Map<number, number>();
  for (const { block } of origins) {
    if (block) {
      counts.set(block.insert, (counts.get(block.insert) ?? 0) + 1);
    }
  }
  const ids = new Map<number, Id>();
  const groups: Operation[] = [];
  for (const { block } of origins) {
    if (
      block &&
      (counts.get(block.insert) as number) > 1 &&
      !ids.has(block.insert)
    ) {
      const id = fresh("group");
      ids.set(block.insert, id);
      groups.push({ type: "add-group", group: { id, name: block.name } });
    }
  }
  return {
    groups,
    groupOf: (shape) => {
      const { block } = origins[shape] as ShapeOrigin;
      return (block && ids.get(block.insert)) ?? null;
    },
  };
}
