/**
 * The icons of Lucide (ISC), the same set as the icons of the window, to put into a
 * drawing: found by their names and tags, in English or by a German word for a common
 * motif, and placed as the area that their lines cover, a filled path to cut or
 * engrave, at a size in mm. The build writes the whole set into icons.json beside the
 * page, which the window and the chat read only when they first look for an icon.
 * Plain functions, for the window and the main process alike.
 */
import {
  type Document,
  DocumentError,
  type Id,
  newId,
  noSuchLayer,
  topOpenLayer,
} from "./model.ts";
import type { Operation } from "./operations.ts";
import { transformedPath } from "./path-data.ts";

/** An element of SVG of an icon, with its attributes, in the units of its box. */
export type IconNode = readonly [
  string,
  Readonly<Record<string, string | number>>,
];

/** An icon: its name, such as heart, the words it is found by, and its elements. */
export interface Icon {
  readonly name: string;
  readonly tags: readonly string[];
  readonly nodes: readonly IconNode[];
}

/** The box of an icon of Lucide, 24 units square, and the width of its lines in it. */
export const ICON_BOX = 24;
export const ICON_STROKE = 2;

/** The size that an icon takes unless asked, in mm: as wide and as high. */
export const ICON_SIZE = 30;

/** The most icons that a search gives. */
export const MAX_ICON_RESULTS = 200;

/**
 * German words for the motifs that a workshop engraves most, by the English word that
 * the names and tags of Lucide use, so that "Herz" finds the heart.
 */
export const GERMAN_WORDS: Readonly<Record<string, string>> = {
  anker: "anchor",
  auto: "car",
  baum: "tree",
  berg: "mountain",
  bier: "beer",
  blatt: "leaf",
  blitz: "zap",
  blume: "flower",
  boot: "sailboat",
  brief: "mail",
  buch: "book",
  dreieck: "triangle",
  fahrrad: "bicycle",
  feuer: "flame",
  fisch: "fish",
  flagge: "flag",
  flugzeug: "plane",
  geschenk: "gift",
  glocke: "bell",
  hammer: "hammer",
  hand: "hand",
  haus: "house",
  herz: "heart",
  hund: "dog",
  kaffee: "coffee",
  kalender: "calendar",
  kamera: "camera",
  katze: "cat",
  kreis: "circle",
  kreuz: "cross",
  krone: "crown",
  kuchen: "cake",
  lächeln: "smile",
  medaille: "medal",
  mond: "moon",
  musik: "music",
  ort: "map-pin",
  pfeil: "arrow",
  pfote: "paw",
  pokal: "trophy",
  quadrat: "square",
  raute: "diamond",
  regen: "rain",
  schere: "scissors",
  schiff: "ship",
  schloss: "lock",
  schlüssel: "key",
  schnee: "snow",
  schneeflocke: "snowflake",
  sonne: "sun",
  stern: "star",
  stift: "pencil",
  tasse: "cup",
  telefon: "phone",
  tropfen: "droplet",
  uhr: "clock",
  vogel: "bird",
  wasser: "droplet",
  weihnachten: "christmas",
  wein: "wine",
  welle: "waves",
  werkzeug: "wrench",
  wolke: "cloud",
};

/** A number of an attribute, 0 where it has none. */
function numberOf(value: string | number | undefined): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

/** The path data of an ellipse, as two arcs; none where a radius is 0. */
function ellipseData(cx: number, cy: number, rx: number, ry: number): string {
  if (rx <= 0 || ry <= 0) {
    return "";
  }
  return `M${cx - rx} ${cy} A${rx} ${ry} 0 1 0 ${cx + rx} ${cy} A${rx} ${ry} 0 1 0 ${cx - rx} ${cy} Z`;
}

/** The path data of a rectangle with its corners rounded by rx and ry, as SVG rounds them. */
function rectData(attributes: IconNode[1]): string {
  const [x, y] = [numberOf(attributes.x), numberOf(attributes.y)];
  const [width, height] = [
    numberOf(attributes.width),
    numberOf(attributes.height),
  ];
  if (width <= 0 || height <= 0) {
    return "";
  }
  // One radius stands for both where only one is given, and none is more than half a side.
  const given = [attributes.rx, attributes.ry];
  const rx = Math.min(numberOf(given[0] ?? given[1]), width / 2);
  const ry = Math.min(numberOf(given[1] ?? given[0]), height / 2);
  if (rx <= 0 || ry <= 0) {
    return `M${x} ${y} H${x + width} V${y + height} H${x} Z`;
  }
  const arc = `A${rx} ${ry} 0 0 1`;
  return (
    `M${x + rx} ${y} H${x + width - rx} ${arc} ${x + width} ${y + ry} ` +
    `V${y + height - ry} ${arc} ${x + width - rx} ${y + height} ` +
    `H${x + rx} ${arc} ${x} ${y + height - ry} V${y + ry} ${arc} ${x + rx} ${y} Z`
  );
}

/** The path data of the points of a polyline or a polygon, closed for a polygon. */
function pointsData(points: string | number | undefined, closed: boolean) {
  const numbers = String(points ?? "")
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  const pairs: string[] = [];
  for (let at = 0; at + 1 < numbers.length; at += 2) {
    pairs.push(`${numbers[at]} ${numbers[at + 1]}`);
  }
  if (pairs.length < 2 || numbers.some(Number.isNaN)) {
    return "";
  }
  return `M${pairs.join(" L")}${closed ? " Z" : ""}`;
}

/** The path data of one element of an icon; "" for one that draws nothing. */
/** A number of path data, after the spaces or the comma before it. */
const NUMBER = /^[\s,]*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/;

/**
 * Path data whose first move is absolute: a path of its own starts its relative `m`
 * at its numbers, while joined after another it would start where that one ends,
 * and the icon would come apart and grow. The pairs after it stay relative lines.
 */
export function absoluteStart(d: string): string {
  const start = /^\s*m/.exec(d);
  const x = start && NUMBER.exec(d.slice(start[0].length));
  const y = start && x && NUMBER.exec(d.slice(start[0].length + x[0].length));
  if (!start || !x || !y) {
    return d;
  }
  const rest = d.slice(start[0].length + x[0].length + y[0].length);
  return NUMBER.test(rest)
    ? `M${x[1]} ${y[1]} l${rest.replace(/^[\s,]*/, "")}`
    : `M${x[1]} ${y[1]}${rest}`;
}

function nodeData([tag, attributes]: IconNode): string {
  switch (tag) {
    case "path":
      return absoluteStart(String(attributes.d ?? ""));
    case "circle": {
      const r = numberOf(attributes.r);
      return ellipseData(
        numberOf(attributes.cx),
        numberOf(attributes.cy),
        r,
        r,
      );
    }
    case "ellipse":
      return ellipseData(
        numberOf(attributes.cx),
        numberOf(attributes.cy),
        numberOf(attributes.rx),
        numberOf(attributes.ry),
      );
    case "rect":
      return rectData(attributes);
    case "line":
      return `M${numberOf(attributes.x1)} ${numberOf(attributes.y1)} L${numberOf(attributes.x2)} ${numberOf(attributes.y2)}`;
    case "polyline":
    case "polygon":
      return pointsData(attributes.points, tag === "polygon");
    default:
      return "";
  }
}

/**
 * The path data of an icon in the units of its box: its lines, which a stroke draws,
 * and the parts that are filled as well, such as a dot; "" where none.
 */
export function iconPaths(nodes: readonly IconNode[]): {
  lines: string;
  filled: string;
} {
  const lines: string[] = [];
  const filled: string[] = [];
  for (const node of nodes) {
    const d = nodeData(node);
    if (d) {
      lines.push(d);
      const fill = node[1].fill;
      if (fill !== undefined && fill !== "none") {
        filled.push(d);
      }
    }
  }
  return { lines: lines.join(" "), filled: filled.join(" ") };
}

/** The icons of the data that the build writes: a list of [name, tags, elements]. */
export function iconsFrom(raw: unknown): Icon[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.flatMap((entry: unknown) => {
    const [name, tags, nodes] = Array.isArray(entry) ? entry : [];
    return typeof name === "string" &&
      Array.isArray(tags) &&
      Array.isArray(nodes) &&
      nodes.every(
        (node: unknown) =>
          Array.isArray(node) &&
          typeof node[0] === "string" &&
          typeof node[1] === "object" &&
          node[1] !== null,
      )
      ? [
          {
            name,
            tags: tags.filter((tag): tag is string => typeof tag === "string"),
            nodes: nodes as IconNode[],
          },
        ]
      : [];
  });
}

/**
 * The icons that an empty search shows first, the motifs that a workshop engraves
 * most; the rest follow by their names.
 */
export const POPULAR_ICONS: readonly string[] = [
  "heart",
  "star",
  "house",
  "tree-pine",
  "flower",
  "leaf",
  "sun",
  "moon",
  "cloud",
  "snowflake",
  "paw-print",
  "dog",
  "cat",
  "bird",
  "fish",
  "crown",
  "gift",
  "cake",
  "coffee",
  "wine",
  "eighth-note",
  "anchor",
  "sailboat",
  "person-cycling",
  "car",
  "plane",
  "rocket",
  "mountain",
  "map-pin",
  "key",
  "bell",
  "camera",
  "scissors",
  "hammer",
  "wrench",
  "face-slightly-smiling",
  "trophy",
  "award",
  "sparkles",
  "flame",
];

/**
 * The words that a word of a search stands for: itself in small letters, and the
 * English of each German word that begins with it, from three letters on, so that
 * "Ster" already finds the star.
 */
function meanings(word: string): string[] {
  const small = word.toLowerCase();
  const german =
    small.length < 3
      ? []
      : Object.entries(GERMAN_WORDS)
          .filter(([key]) => key.startsWith(small))
          .map(([, english]) => english);
  return [small, ...german];
}

/** How well an icon fits one word of a search, in any of its meanings; 0 for not at all. */
function fit(icon: Icon, word: string): number {
  return Math.max(...meanings(word).map((meaning) => fitOne(icon, meaning)));
}

/** How well an icon fits one word: by its name first, then by its tags; 0 for not at all. */
function fitOne(icon: Icon, word: string): number {
  const parts = icon.name.split("-");
  if (icon.name === word) {
    return 100;
  }
  if (parts[0] === word) {
    return 80;
  }
  if (parts.includes(word)) {
    return 60;
  }
  if (icon.name.includes(word)) {
    return 40;
  }
  if (icon.tags.some((tag) => tag === word)) {
    return 30;
  }
  if (icon.tags.some((tag) => tag.startsWith(word))) {
    return 20;
  }
  return icon.tags.some((tag) => tag.includes(word)) ? 10 : 0;
}

/**
 * The icons that fit a search of one or more words, the best first: each word in its
 * name or its tags, the name counting most, a shorter name before a longer one. An
 * empty search gives the popular ones first, then the rest by their names. At most
 * `limit` of them.
 */
export function searchIcons(
  icons: readonly Icon[],
  query: string,
  limit = MAX_ICON_RESULTS,
): Icon[] {
  const words = query
    .trim()
    .split(/[\s,]+/)
    .filter(Boolean);
  const rated = icons.map((icon) => {
    const fits = words.map((word) => fit(icon, word));
    const popular = POPULAR_ICONS.indexOf(icon.name);
    // Without words, the popular icons count by their place in the list.
    const score = words.length
      ? fits.reduce((sum, each) => sum + each, 0)
      : popular < 0
        ? 0
        : POPULAR_ICONS.length - popular;
    return { icon, score, fits };
  });
  const every = rated.filter(({ fits }) => fits.every((each) => each > 0));
  // Where no icon fits all the words, those that fit some, the most first.
  const scored =
    every.length > 0 || words.length < 2
      ? every
      : rated.filter(({ fits }) => fits.some((each) => each > 0));
  scored.sort(
    (one, two) =>
      two.score - one.score ||
      (words.length ? one.icon.name.length - two.icon.name.length : 0) ||
      one.icon.name.localeCompare(two.icon.name),
  );
  return scored
    .slice(0, Math.max(0, Math.min(limit, MAX_ICON_RESULTS)))
    .map(({ icon }) => icon);
}

/** The geometry that the window computes for an icon, as CanvasKit does it. */
export interface IconGeometry {
  /** The area that lines of a width cover, with round ends and corners; null where none. */
  stroke(d: string, width: number): string | null;
  /** Two areas united into one; null where nothing is left. */
  unite(a: string, b: string): string | null;
}

/** Where an icon goes: its top left corner and its size in mm, the layer, and its name. */
export interface IconPlace {
  readonly x: number;
  readonly y: number;
  readonly size: number;
  /** The layer by its id; the top layer that isn't locked unless given. */
  readonly layer?: Id | undefined;
  /** The name of the object; that of the icon unless given. */
  readonly name?: string | undefined;
}

/** The first of a name, then the name with 2, 3 … that no object or group has. */
function freeName(document: Document, base: string): string {
  const taken = new Set(
    [
      ...Object.values(document.objects),
      ...Object.values(document.groups ?? {}),
    ].map((each) => each.name),
  );
  let number = 1;
  while (taken.has(number === 1 ? base : `${base} ${number}`)) {
    number += 1;
  }
  return number === 1 ? base : `${base} ${number}`;
}

/**
 * The step that puts an icon into the drawing as the area that its lines cover, at a
 * size in mm and as wide as Lucide draws them, filled in black on the layer: as a
 * laser cuts or engraves a line of a width. Null where nothing of it is left.
 */
export function iconEdit(
  document: Document,
  icon: { readonly name: string; readonly nodes: readonly IconNode[] },
  place: IconPlace,
  geometry: IconGeometry,
): { label: string; operations: Operation[]; id: Id } | null {
  if (!(place.size > 0 && Number.isFinite(place.size))) {
    throw new DocumentError(
      `The size of an icon is ${place.size}; it takes a positive number of mm.`,
    );
  }
  const layerId = place.layer ?? topOpenLayer(document)?.id;
  const layer = document.layers.find((each) => each.id === layerId);
  if (!layer) {
    throw new DocumentError(
      layerId === undefined
        ? "Every layer is locked; name a layer, or unlock one first."
        : noSuchLayer(document, layerId).message,
    );
  }
  const scale = place.size / ICON_BOX;
  const placed = (d: string) =>
    d ? transformedPath(d, [scale, 0, 0, scale, place.x, place.y]) : null;
  const paths = iconPaths(icon.nodes);
  const lines = placed(paths.lines);
  const stroked = lines ? geometry.stroke(lines, ICON_STROKE * scale) : null;
  const filled = placed(paths.filled);
  const area = stroked && filled ? geometry.unite(stroked, filled) : stroked;
  if (!area) {
    return null;
  }
  const id = newId(document, "path");
  return {
    id,
    label: `Add the icon ${icon.name}`,
    operations: [
      {
        type: "add-object",
        layer: layer.id,
        index: layer.objects.length,
        object: {
          id,
          kind: "path",
          name: freeName(document, place.name ?? icon.name),
          transform: [1, 0, 0, 1, 0, 0],
          style: { fill: "#000000", stroke: null, strokeWidth: 0 },
          process: null,
          d: area,
        },
      },
    ],
  };
}
