/**
 * Shapes out of an SVG file, as drawings from other programs come: rectangles,
 * circles, ellipses, lines, polylines, polygons and paths, in groups with transforms
 * and styles, and those that a use tag draws again, as the symbols of Illustrator and
 * the clones of Inkscape, measured in mm from the size of the file and its viewBox. Without a
 * parser of XML of its own, as it takes only the tags and attributes of shapes; what
 * it can't draw yet, such as text and images, it counts, so that the user learns of
 * it. A path filled by the rule of even and odd, from its attribute, its style or the
 * rule of its class, has its parts turned so that the canvas, which fills by the
 * winding, leaves its holes open as the file means them. As plain functions, so that
 * the tests run them without a file.
 */
import { namedProcess } from "./layer-words.ts";
import { type Matrix, PROCESSES, type Process, type Style } from "./model.ts";
import { evenOdd } from "./winding.ts";

/** A shape of the file, in mm, before the document gives it an id. */
export type ImportedShape =
  | {
      readonly kind: "rect";
      readonly name: string;
      readonly transform: Matrix;
      readonly style: Style;
      readonly width: number;
      readonly height: number;
      readonly cornerRadius: number;
    }
  | {
      readonly kind: "ellipse";
      readonly name: string;
      readonly transform: Matrix;
      readonly style: Style;
      readonly radiusX: number;
      readonly radiusY: number;
    }
  | {
      readonly kind: "path";
      readonly name: string;
      readonly transform: Matrix;
      readonly style: Style;
      readonly d: string;
    };

/** Where a shape comes from in its file, which says what the machine does with it. */
export interface ShapeOrigin {
  /** The layer of the file that holds it, by its name; null for a file without layers. */
  readonly layer: string | null;
  /** The process that Promptline's own export wrote beside it. */
  readonly process: Process | null;
  /** How its line is drawn: a dashed one is mostly a fold, one of dashes and dots a centre. */
  readonly line: "solid" | "dashed" | "centre";
  /** The block of a DXF that it is a part of, by the number of the insert, and its name. */
  readonly block: { readonly insert: number; readonly name: string } | null;
}

export interface SvgImport {
  readonly shapes: readonly ImportedShape[];
  /** Where each of the shapes comes from, in their order. */
  readonly origins: readonly ShapeOrigin[];
  /** The program that made the file, where its colours mean something of their own. */
  readonly maker: "boxes.py" | null;
  /** The names of the tags that it left out, once each, such as text and image. */
  readonly skipped: readonly string[];
  /** The size of the file in mm, where it says one. */
  readonly size: { readonly width: number; readonly height: number } | null;
}

/** The most elements that an import takes, so that a huge file can't freeze the app. */
export const MAX_ELEMENTS = 20_000;

const MM_PER_PX = 25.4 / 96;

const UNITS: Record<string, number> = {
  "": MM_PER_PX,
  px: MM_PER_PX,
  mm: 1,
  cm: 10,
  in: 25.4,
  pt: 25.4 / 72,
  pc: 25.4 / 6,
};

/** A length with its unit in mm, or null for none or a percentage. */
export function lengthMm(value: string | undefined): number | null {
  const match =
    /^\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)\s*([a-z]*)\s*$/i.exec(
      value ?? "",
    );
  const unit = match?.[2]?.toLowerCase() ?? "";
  if (!match || !(unit in UNITS)) {
    return null;
  }
  return Number(match[1]) * (UNITS[unit] as number);
}

export interface Tag {
  readonly name: string;
  readonly attributes: Readonly<Record<string, string>>;
  readonly closing: boolean;
  readonly selfClosing: boolean;
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
};

export function decode(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, entity) => {
    const name = String(entity);
    if (name.startsWith("#")) {
      const code = /^#x/i.test(name)
        ? Number.parseInt(name.slice(2), 16)
        : Number(name.slice(1));
      // A number that no character has stays as it is written, rather than fail the file.
      return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    }
    return ENTITIES[name.toLowerCase()] ?? whole;
  });
}

/**
 * The tags of the markup, in one pass that steps over comments, sections of
 * character data, declarations and instructions whole, and over text.
 */
export function tags(markup: string): Tag[] {
  const found: Tag[] = [];
  const tag =
    /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<![^>]*>|<\?[\s\S]*?\?>|<(\/?)([a-zA-Z][\w:.-]*)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/g;
  for (const match of markup.matchAll(tag)) {
    // A comment, a section of data, a declaration or an instruction: no tag.
    if (match[2] === undefined) {
      continue;
    }
    const attributes: Record<string, string> = {};
    for (const pair of (match[3] as string).matchAll(
      /([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g,
    )) {
      attributes[pair[1] as string] = decode((pair[2] ?? pair[3]) as string);
    }
    found.push({
      name: (match[2] as string).replace(/^svg:/, ""),
      attributes,
      closing: match[1] === "/",
      selfClosing: match[4] === "/",
    });
  }
  return found;
}

/** The numbers in a list, as SVG writes them: with commas or spaces, and signs as separators. */
function numbers(text: string): number[] {
  return (text.match(/[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/gi) ?? []).map(
    Number,
  );
}

function multiply(a: Matrix, b: Matrix): Matrix {
  return [
    a[0] * b[0] + a[2] * b[1],
    a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3],
    a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4],
    a[1] * b[4] + a[3] * b[5] + a[5],
  ];
}

const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

/** The matrix of a transform attribute; the identity for one it can't read. */
export function parseTransform(text: string | undefined): Matrix {
  let matrix = IDENTITY;
  for (const [, name, args] of (text ?? "").matchAll(
    /(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)/g,
  )) {
    const [p = 0, q, r, s, t, u] = numbers(args as string);
    let next: Matrix;
    switch (name) {
      case "matrix":
        next = [p, q ?? 0, r ?? 0, s ?? 1, t ?? 0, u ?? 0];
        break;
      case "translate":
        next = [1, 0, 0, 1, p, q ?? 0];
        break;
      case "scale":
        next = [p, 0, 0, q ?? p, 0, 0];
        break;
      case "rotate": {
        const radians = (p * Math.PI) / 180;
        const cos = Math.cos(radians);
        const sin = Math.sin(radians);
        const [cx, cy] = [q ?? 0, r ?? 0];
        next = [
          cos,
          sin,
          -sin,
          cos,
          cx - cos * cx + sin * cy,
          cy - sin * cx - cos * cy,
        ];
        break;
      }
      case "skewX":
        next = [1, 0, Math.tan((p * Math.PI) / 180), 1, 0, 0];
        break;
      default:
        next = [1, Math.tan((p * Math.PI) / 180), 0, 1, 0, 0];
    }
    matrix = multiply(matrix, next);
  }
  return matrix;
}

/** The colours that CSS has a name for, each name with its red, green and blue. */
const NAMED: ReadonlyMap<string, string> = new Map(
  Array.from(
    `
      aliceblue f0f8ff antiquewhite faebd7 aqua 00ffff aquamarine 7fffd4 azure f0ffff beige
      f5f5dc bisque ffe4c4 black 000000 blanchedalmond ffebcd blue 0000ff blueviolet 8a2be2
      brown a52a2a burlywood deb887 cadetblue 5f9ea0 chartreuse 7fff00 chocolate d2691e
      coral ff7f50 cornflowerblue 6495ed cornsilk fff8dc crimson dc143c cyan 00ffff darkblue
      00008b darkcyan 008b8b darkgoldenrod b8860b darkgray a9a9a9 darkgreen 006400 darkgrey
      a9a9a9 darkkhaki bdb76b darkmagenta 8b008b darkolivegreen 556b2f darkorange ff8c00
      darkorchid 9932cc darkred 8b0000 darksalmon e9967a darkseagreen 8fbc8f darkslateblue
      483d8b darkslategray 2f4f4f darkslategrey 2f4f4f darkturquoise 00ced1 darkviolet
      9400d3 deeppink ff1493 deepskyblue 00bfff dimgray 696969 dimgrey 696969 dodgerblue
      1e90ff firebrick b22222 floralwhite fffaf0 forestgreen 228b22 fuchsia ff00ff gainsboro
      dcdcdc ghostwhite f8f8ff gold ffd700 goldenrod daa520 gray 808080 green 008000
      greenyellow adff2f grey 808080 honeydew f0fff0 hotpink ff69b4 indianred cd5c5c indigo
      4b0082 ivory fffff0 khaki f0e68c lavender e6e6fa lavenderblush fff0f5 lawngreen 7cfc00
      lemonchiffon fffacd lightblue add8e6 lightcoral f08080 lightcyan e0ffff
      lightgoldenrodyellow fafad2 lightgray d3d3d3 lightgreen 90ee90 lightgrey d3d3d3
      lightpink ffb6c1 lightsalmon ffa07a lightseagreen 20b2aa lightskyblue 87cefa
      lightslategray 778899 lightslategrey 778899 lightsteelblue b0c4de lightyellow ffffe0
      lime 00ff00 limegreen 32cd32 linen faf0e6 magenta ff00ff maroon 800000
      mediumaquamarine 66cdaa mediumblue 0000cd mediumorchid ba55d3 mediumpurple 9370db
      mediumseagreen 3cb371 mediumslateblue 7b68ee mediumspringgreen 00fa9a mediumturquoise
      48d1cc mediumvioletred c71585 midnightblue 191970 mintcream f5fffa mistyrose ffe4e1
      moccasin ffe4b5 navajowhite ffdead navy 000080 oldlace fdf5e6 olive 808000 olivedrab
      6b8e23 orange ffa500 orangered ff4500 orchid da70d6 palegoldenrod eee8aa palegreen
      98fb98 paleturquoise afeeee palevioletred db7093 papayawhip ffefd5 peachpuff ffdab9
      peru cd853f pink ffc0cb plum dda0dd powderblue b0e0e6 purple 800080 rebeccapurple
      663399 red ff0000 rosybrown bc8f8f royalblue 4169e1 saddlebrown 8b4513 salmon fa8072
      sandybrown f4a460 seagreen 2e8b57 seashell fff5ee sienna a0522d silver c0c0c0 skyblue
      87ceeb slateblue 6a5acd slategray 708090 slategrey 708090 snow fffafa springgreen
      00ff7f steelblue 4682b4 tan d2b48c teal 008080 thistle d8bfd8 tomato ff6347 turquoise
      40e0d0 violet ee82ee wheat f5deb3 white ffffff whitesmoke f5f5f5 yellow ffff00
      yellowgreen 9acd32
    `.matchAll(/([a-z]+)\s+([0-9a-f]{6})/g),
    ([, name, hex]) => [name as string, `#${hex}`],
  ),
);

/** A number of red, green or blue as CSS writes it, to 255 or in %. */
const channelOf = (part: string) =>
  Math.round(
    part.endsWith("%") ? (Number.parseFloat(part) / 100) * 255 : Number(part),
  );

/** Red, green and blue of a hue in degrees, a saturation and a lightness from 0 to 1. */
function ofHue(hue: number, saturation: number, lightness: number): number[] {
  const reach = saturation * Math.min(lightness, 1 - lightness);
  return [0, 8, 4].map((from) => {
    const at = (((from + hue / 30) % 12) + 12) % 12;
    return Math.round(
      255 * (lightness - reach * Math.max(-1, Math.min(at - 3, 9 - at, 1))),
    );
  });
}

/**
 * A paint of SVG as #rrggbb; null for none, a colour that is wholly clear among them;
 * undefined for one it can't read, such as a gradient.
 */
export function parseColor(value: string): string | null | undefined {
  const text = value.trim().toLowerCase();
  if (text === "none" || text === "transparent") {
    return null;
  }
  if (text === "currentcolor") {
    return "#000000";
  }
  // Of one digit or two for each of red, green, blue and how solid it is.
  const digits = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(text)?.[1];
  if (digits) {
    const long = digits.length < 6 ? digits.replace(/./g, "$&$&") : digits;
    return long.slice(6) === "00" ? null : `#${long.slice(0, 6)}`;
  }
  const [, model, args] = /^(rgb|hsl)a?\(([^)]*)\)$/.exec(text) ?? [];
  if (args !== undefined) {
    const [one = "", two = "", three = "", alpha = "1"] = args
      .split(/[\s,/]+/)
      .filter(Boolean);
    const channels =
      model === "rgb"
        ? [one, two, three].map(channelOf)
        : ofHue(
            Number.parseFloat(one),
            Number.parseFloat(two) / 100,
            Number.parseFloat(three) / 100,
          );
    if (
      three === "" ||
      !channels.every((channel) => channel >= 0 && channel <= 255)
    ) {
      return undefined;
    }
    return Number.parseFloat(alpha) === 0
      ? null
      : `#${channels.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
  }
  return NAMED.get(text);
}

/** The width and the height that a share in % of a length is of, in units of the file. */
interface Room {
  readonly width: number;
  readonly height: number;
}

/** What a length is a share of where it is given in %: across, down, or of both as a radius is. */
type Along = "width" | "height" | "both";

/**
 * A length of a shape in units of the file: a number as it is, a share of the room it
 * lies in, and one with a unit, such as 80mm, as so many pixels of CSS, as SVG has them.
 */
function lengthIn(value: string | undefined, room: Room, along: Along): number {
  const [number = 0] = numbers(value ?? "");
  if (/^[^a-z]*%\s*$/i.test(value ?? "")) {
    const whole =
      along === "both"
        ? Math.hypot(room.width, room.height) / Math.SQRT2
        : room[along];
    return (number * whole) / 100;
  }
  const measured = /[a-z]\s*$/i.test(value ?? "") ? lengthMm(value) : null;
  return measured === null ? number : measured / MM_PER_PX;
}

/**
 * The matrix that fits a viewBox into a width and a height, as preserveAspectRatio says:
 * as large as fits, in the middle, unless it names another place or stretches it.
 */
function fitted(
  [left, top, across, down]: readonly number[],
  width: number,
  height: number,
  preserve: string | undefined,
): Matrix {
  const [sx, sy] = [width / (across as number), height / (down as number)];
  const way = preserve?.trim() ?? "";
  if (way.startsWith("none")) {
    return [sx, 0, 0, sy, -(left as number) * sx, -(top as number) * sy];
  }
  const s = way.endsWith("slice") ? Math.max(sx, sy) : Math.min(sx, sy);
  const share = (axis: "x" | "Y") => {
    const at = new RegExp(`${axis}(Min|Mid|Max)`).exec(way)?.[1] ?? "Mid";
    return at === "Min" ? 0 : at === "Mid" ? 0.5 : 1;
  };
  return [
    s,
    0,
    0,
    s,
    share("x") * (width - (across as number) * s) - (left as number) * s,
    share("Y") * (height - (down as number) * s) - (top as number) * s,
  ];
}

/** What a tag paints with, from its attributes and its style, over what it inherits. */
interface Paint {
  readonly fill: string | null;
  readonly stroke: string | null;
  /** The width of the stroke in units of the file. */
  readonly strokeWidth: number;
  readonly hidden: boolean;
  readonly dashed: boolean;
  /** Whether it fills by the rule of even and odd rather than by the winding, as fill-rule says. */
  readonly evenOdd: boolean;
}

const INHERITED: Paint = {
  fill: "#000000",
  stroke: null,
  strokeWidth: 1,
  hidden: false,
  dashed: false,
  evenOdd: false,
};

/** The properties of declarations of CSS, such as `fill: none; stroke: #000`. */
function declarations(text: string): Record<string, string> {
  const declared: Record<string, string> = {};
  for (const declaration of text.split(";")) {
    const [property, ...rest] = declaration.split(":");
    if (property && rest.length > 0) {
      declared[property.trim().toLowerCase()] = rest.join(":").trim();
    }
  }
  return declared;
}

/** The rules of the style sheets of a file for each class, by its name. */
type Classes = ReadonlyMap<string, Readonly<Record<string, string>>>;

/**
 * The rules of the style sheets of the markup for a class, such as
 * `.cls-1 { fill: none; stroke: #000 }` as Illustrator and CorelDRAW write them; a
 * rule of any other selector is left out.
 */
function classRules(markup: string): Classes {
  const rules = new Map<string, Record<string, string>>();
  for (const sheet of markup.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) {
    const text = (sheet[1] as string)
      .replace(/<!\[CDATA\[|\]\]>/g, "")
      .replace(/\/\*[\s\S]*?\*\//g, "");
    for (const rule of text.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const declared = declarations(rule[2] as string);
      for (const selector of (rule[1] as string).split(",")) {
        const name = /^\s*\.([\w-]+)\s*$/.exec(selector)?.[1];
        if (name) {
          rules.set(name, { ...rules.get(name), ...declared });
        }
      }
    }
  }
  return rules;
}

/**
 * The paint of a tag: its attributes, under the rules of its classes, under its own
 * style, over what it inherits.
 */
function paintOf(
  attributes: Record<string, string>,
  parent: Paint,
  classes: Classes,
  room: Room,
): Paint {
  const declared: Record<string, string> = { ...attributes };
  for (const name of (attributes.class ?? "").split(/\s+/)) {
    Object.assign(declared, classes.get(name));
  }
  Object.assign(declared, declarations(attributes.style ?? ""));
  const colour = (key: "fill" | "stroke") => {
    const value = declared[key];
    if (value === undefined || value === "inherit") {
      return parent[key];
    }
    const parsed = parseColor(value);
    // A line in a paint that it can't read is still a line, which the laser follows.
    return parsed !== undefined
      ? parsed
      : (parent[key] ?? (key === "stroke" ? "#000000" : null));
  };
  const rule = declared["fill-rule"]?.trim().toLowerCase();
  const width = declared["stroke-width"];
  const strokeWidth =
    width === undefined || numbers(width).length === 0
      ? parent.strokeWidth
      : lengthIn(width, room, "both");
  const dashes = declared["stroke-dasharray"];
  return {
    fill: colour("fill"),
    stroke: colour("stroke"),
    strokeWidth: Math.max(0, strokeWidth),
    // Dashes of no length, as "none" and "0", are a whole line.
    dashed:
      dashes === undefined || dashes.trim() === "inherit"
        ? parent.dashed
        : numbers(dashes).some((length) => length > 0),
    // The rule is inherited, as SVG has it; one it doesn't know leaves that of its parent.
    evenOdd:
      rule === "evenodd" ? true : rule === "nonzero" ? false : parent.evenOdd,
    hidden:
      parent.hidden ||
      declared.display === "none" ||
      declared.visibility === "hidden",
  };
}

/** Numbers in mm to a ten-thousandth, without a negative zero. */
function tidy(value: number): number {
  return Math.round(value * 10_000) / 10_000 + 0;
}

/** The letters of the commands of path data, and how many numbers each takes. */
const ARGUMENTS: Record<string, number> = {
  m: 2,
  l: 2,
  h: 1,
  v: 1,
  c: 6,
  s: 4,
  q: 4,
  t: 2,
  a: 7,
  z: 0,
};

/**
 * Path data with every length times a factor: the numbers of each command, and of
 * an arc its radii and its end, but not its turn or its flags. Null for data that
 * isn't a path of SVG.
 */
export function scalePathData(d: string, factor: number): string | null {
  const out: string[] = [];
  let index = 0;
  const text = d.trim();
  let command = "";
  const skip = () => {
    while (index < text.length && /[\s,]/.test(text[index] as string)) {
      index += 1;
    }
  };
  const number = (flag: boolean): number | null => {
    skip();
    if (flag) {
      const character = text[index];
      if (character === "0" || character === "1") {
        index += 1;
        return Number(character);
      }
      return null;
    }
    const match = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i.exec(
      text.slice(index),
    );
    if (!match) {
      return null;
    }
    index += match[0].length;
    return Number(match[0]);
  };
  skip();
  if (!/^[Mm]/.test(text)) {
    return null;
  }
  while (index < text.length) {
    skip();
    const letter = text[index] as string;
    if (/[a-z]/i.test(letter)) {
      if (!((letter.toLowerCase() as string) in ARGUMENTS)) {
        return null;
      }
      command = letter;
      index += 1;
      out.push(command);
      if (command.toLowerCase() === "z") {
        continue;
      }
    } else if (command.toLowerCase() === "z" || command === "") {
      return null;
    }
    const count = ARGUMENTS[command.toLowerCase()] as number;
    const values: string[] = [];
    for (let at = 0; at < count; at += 1) {
      const arc = command.toLowerCase() === "a";
      const value = number(arc && (at === 3 || at === 4));
      if (value === null) {
        return null;
      }
      values.push(
        String(arc && at >= 2 && at <= 4 ? value : tidy(value * factor)),
      );
    }
    out.push(values.join(" "));
    skip();
  }
  return out.join(" ").replace(/([A-Za-z]) /g, "$1");
}

function points(text: string | undefined): string | null {
  const values = numbers(text ?? "");
  if (values.length < 4) {
    return null;
  }
  const pairs: string[] = [];
  for (let at = 0; at + 1 < values.length; at += 2) {
    pairs.push(`${values[at]} ${values[at + 1]}`);
  }
  return `M${pairs.join(" L")}`;
}

const SKIPPED_CONTAINERS = new Set([
  "defs",
  "clipPath",
  "mask",
  "symbol",
  "marker",
  "pattern",
  "linearGradient",
  "radialGradient",
  "style",
  "script",
  "metadata",
  "title",
  "desc",
  "foreignObject",
]);

const NOT_YET = new Set(["text", "image"]);

/** The element that a use tag draws again, by its id; none for one of another file. */
function usedId(tag: Tag): string | null {
  const href = tag.attributes.href ?? tag.attributes["xlink:href"] ?? "";
  return href.startsWith("#") ? href.slice(1) : null;
}

/** Where what an open tag holds ends: at the tag that closes it, itself where it holds nothing. */
function endOf(all: readonly Tag[], from: number): number {
  let open = 0;
  for (let at = from; at < all.length; at += 1) {
    const { closing, selfClosing } = all[at] as Tag;
    open += closing ? -1 : selfClosing ? 0 : 1;
    if (open <= 0) {
      return at;
    }
  }
  return all.length - 1;
}

/** Where a tag is drawn: its place, what it inherits, and the room that lengths in % are of. */
interface Frame {
  readonly matrix: Matrix;
  readonly paint: Paint;
  readonly room: Room;
  readonly skip: boolean;
  readonly layer: LayerOfFile;
}

/** The layer that a tag lies on, by its name, and the process that Promptline's export gave it. */
type LayerOfFile = Pick<ShapeOrigin, "layer" | "process">;

const NO_LAYER: LayerOfFile = { layer: null, process: null };

/**
 * The layer that a group of the file is, as Inkscape, Illustrator and Promptline write
 * theirs, else the one that it lies on: any other group is one of its layer.
 */
function layerWithin(tag: Tag, around: LayerOfFile): LayerOfFile {
  const { attributes: a } = tag;
  const process = PROCESSES.find((each) => each === a["data-process"]) ?? null;
  const name = a["inkscape:label"] ?? a["data-name"] ?? a.id ?? null;
  if (tag.name !== "g") {
    // An object of Promptline's with a process of its own.
    return process ? { layer: around.layer, process } : around;
  }
  if (process || a["inkscape:groupmode"] === "layer") {
    return { layer: name, process };
  }
  // The layers of Illustrator are groups like any other: one whose name says what is done
  // with it counts, however deep it lies.
  return name && namedProcess(name) ? { layer: name, process: null } : around;
}

/**
 * The shapes of an SVG file in mm, its size, and what it left out; throws a plain
 * Error for markup that isn't SVG or that has too many elements. A scale draws the
 * shapes that much larger; the size stays that of the file.
 */
export function importSvg(markup: string, scale = 1): SvgImport {
  const all = tags(markup);
  const root = all.find((tag) => tag.name === "svg" && !tag.closing);
  if (!root) {
    throw new Error("The file has no <svg> element.");
  }
  if (all.length > MAX_ELEMENTS) {
    throw new Error(
      `The file has ${all.length} elements; Promptline takes ${MAX_ELEMENTS} at most.`,
    );
  }
  // The size of a unit of the file in mm: from its width and its viewBox.
  const viewBox = numbers(root.attributes.viewBox ?? "");
  const width = lengthMm(root.attributes.width);
  const height = lengthMm(root.attributes.height);
  const [left = 0, top = 0, boxWidth = 0, boxHeight = 0] = viewBox;
  const boxed = viewBox.length === 4 && boxWidth > 0;
  // Where the two sides don't give the same, by more than the rounding of a file, the
  // drawing fits into them as in a browser.
  const uneven =
    boxed &&
    width !== null &&
    height !== null &&
    width > 0 &&
    height > 0 &&
    boxHeight > 0 &&
    Math.abs((width * boxHeight) / (height * boxWidth) - 1) > 1e-3
      ? fitted(viewBox, width, height, root.attributes.preserveAspectRatio)
      : null;
  const unit = uneven
    ? uneven[0]
    : boxed
      ? width !== null
        ? width / boxWidth
        : height !== null && boxHeight > 0
          ? height / boxHeight
          : MM_PER_PX
      : MM_PER_PX;
  // The size of a unit of the file in mm as the shapes are drawn.
  const drawn = unit * scale;
  const origin: Matrix = uneven
    ? [1, 0, 0, uneven[3] / unit, uneven[4] / unit, uneven[5] / unit]
    : [1, 0, 0, 1, -left, -top];
  const whole: Room = boxed
    ? { width: boxWidth, height: boxHeight }
    : { width: (width ?? 0) / unit, height: (height ?? 0) / unit };
  const size =
    width !== null && height !== null
      ? { width: tidy(width), height: tidy(height) }
      : viewBox.length === 4 && boxWidth > 0 && boxHeight > 0
        ? { width: tidy(boxWidth * unit), height: tidy(boxHeight * unit) }
        : null;

  const shapes: ImportedShape[] = [];
  const origins: ShapeOrigin[] = [];
  const skipped = new Set<string>();
  const classes = classRules(markup);
  // Where each element with an id is, for the use tags that draw it again.
  const places = new Map<string, number>();
  all.forEach(({ attributes, closing }, at) => {
    if (attributes.id && !closing && !places.has(attributes.id)) {
      places.set(attributes.id, at);
    }
  });
  const counts: Record<string, number> = {};
  const nameOf = (tag: Tag, kind: string) => {
    const label =
      tag.attributes["data-name"] ??
      tag.attributes["inkscape:label"] ??
      tag.attributes.id;
    if (label) {
      return label;
    }
    counts[kind] = (counts[kind] ?? 0) + 1;
    return `${kind} ${counts[kind]}`;
  };
  let count = 0;
  // Draws the tags from one place to another within a frame; `within` names the use tags
  // that are being drawn, so that an element that uses itself, or one that uses it, ends.
  const draw = (
    from: number,
    to: number,
    frame: Frame,
    within: readonly number[] = [],
  ) => {
    const stack: Frame[] = [frame];
    for (let at = from; at <= to; at += 1) {
      const tag = all[at] as Tag;
      const top = stack.at(-1) as Frame;
      if (tag.closing) {
        if (tag.name === "svg" && stack.length === 1) {
          break;
        }
        if (stack.length > 1) {
          stack.pop();
        }
        continue;
      }
      drawTag(at, top, stack, within);
    }
  };
  const drawTag = (
    place: number,
    top: Frame,
    stack: Frame[],
    within: readonly number[],
  ) => {
    const tag = all[place] as Tag;
    // A few elements that use each other can draw millions.
    count += 1;
    if (count > MAX_ELEMENTS) {
      throw new Error(
        `The file draws more than ${MAX_ELEMENTS} elements, some of them again and again; Promptline takes ${MAX_ELEMENTS} at most.`,
      );
    }
    const inner = tag.name === "svg" ? innerSvg(tag, top.room) : null;
    const room = inner?.room ?? top.room;
    const own = multiply(top.matrix, parseTransform(tag.attributes.transform));
    const matrix = inner ? multiply(own, inner.matrix) : own;
    const paint = paintOf(tag.attributes, top.paint, classes, top.room);
    const layer = layerWithin(tag, top.layer);
    // Every open tag holds what is inside it until it closes, a shape too.
    if (!tag.selfClosing) {
      stack.push({
        matrix,
        paint,
        room,
        layer,
        skip:
          top.skip || SKIPPED_CONTAINERS.has(tag.name) || NOT_YET.has(tag.name),
      });
    }
    if (top.skip || paint.hidden) {
      return;
    }
    if (NOT_YET.has(tag.name)) {
      skipped.add(tag.name);
      return;
    }
    if (tag.name === "use") {
      drawUsed(tag, { matrix, paint, room, layer, skip: false }, [
        ...within,
        place,
      ]);
      return;
    }
    const shape = shapeOf(tag, matrix, paint, room, drawn, nameOf);
    if (shape === "broken") {
      skipped.add(tag.name);
    } else if (shape) {
      shapes.push(shape);
      origins.push({
        ...layer,
        line: paint.dashed ? "dashed" : "solid",
        block: null,
      });
    }
  };
  // Draws the element that a use tag names, moved by its x and y, in its paint; a symbol
  // or an svg in the room that the tag gives it, as another would be there itself.
  const drawUsed = (tag: Tag, frame: Frame, within: readonly number[]) => {
    const at = places.get(usedId(tag) ?? "");
    const end = at === undefined ? -1 : endOf(all, at);
    if (
      at === undefined ||
      within.some((place) => place >= at && place <= end)
    ) {
      skipped.add(tag.name);
      return;
    }
    const used = all[at] as Tag;
    const { x, y, width: across, height: down } = tag.attributes;
    const matrix = multiply(frame.matrix, [
      1,
      0,
      0,
      1,
      lengthIn(x, frame.room, "width"),
      lengthIn(y, frame.room, "height"),
    ]);
    if (used.name !== "symbol" && used.name !== "svg") {
      draw(at, end, { ...frame, matrix }, within);
      return;
    }
    const inner = innerSvg(
      {
        ...used,
        attributes: {
          ...used.attributes,
          ...(across === undefined ? {} : { width: across }),
          ...(down === undefined ? {} : { height: down }),
        },
      },
      frame.room,
    );
    draw(
      at + 1,
      end - 1,
      {
        matrix: multiply(matrix, inner.matrix),
        paint: paintOf(used.attributes, frame.paint, classes, frame.room),
        room: inner.room,
        layer: frame.layer,
        skip: false,
      },
      within,
    );
  };
  // The paint that the svg element itself sets, such as fill="none", goes to all inside it.
  draw(all.indexOf(root) + 1, all.length - 1, {
    matrix: origin,
    paint: paintOf(root.attributes, INHERITED, classes, whole),
    room: whole,
    layer: NO_LAYER,
    skip: false,
  });
  return {
    shapes,
    origins,
    maker: /Created with Boxes\.py/.test(markup) ? "boxes.py" : null,
    skipped: [...skipped],
    size,
  };
}

/** The room of an svg inside another, and the matrix that fits what it holds into its place there. */
function innerSvg(tag: Tag, around: Room): { room: Room; matrix: Matrix } {
  const a = tag.attributes;
  const [x, y] = [
    lengthIn(a.x, around, "width"),
    lengthIn(a.y, around, "height"),
  ];
  const width = lengthIn(a.width ?? "100%", around, "width");
  const height = lengthIn(a.height ?? "100%", around, "height");
  const place: Matrix = [1, 0, 0, 1, x, y];
  const viewBox = numbers(a.viewBox ?? "");
  const [, , across = 0, down = 0] = viewBox;
  return across > 0 && down > 0 && width > 0 && height > 0
    ? {
        room: { width: across, height: down },
        matrix: multiply(
          place,
          fitted(viewBox, width, height, a.preserveAspectRatio),
        ),
      }
    : { room: { width, height }, matrix: place };
}

/** A number of a matrix, to ten decimals: it stands for the hundreds of mm of a shape. */
const exact = (value: number) => Math.round(value * 1e10) / 1e10 + 0;

/**
 * A shape of a tag in mm: its lengths times the unit and the scale of its transform, so
 * that a drawing in thousandths of a mm, or one within 0 and 1, keeps its size to the
 * last decimal; its transform keeps the turn, the flip, the skew and the place. Null for
 * a tag that draws nothing, "broken" for a path whose data can't be read.
 */
function shapeOf(
  tag: Tag,
  matrix: Matrix,
  paint: Paint,
  room: Room,
  scale: number,
  nameOf: (tag: Tag, kind: string) => string,
): ImportedShape | "broken" | null {
  const a = tag.attributes;
  const n = (key: string, along: Along) => lengthIn(a[key], room, along);
  const [ma, mb, mc, md] = matrix;
  // As much larger as the transform makes the shape, by its area; a flattened one stays.
  const larger = Math.sqrt(Math.abs(ma * md - mb * mc)) || 1;
  const unit = scale * larger;
  const style: Style = {
    fill: paint.fill,
    stroke: paint.stroke,
    strokeWidth: tidy(paint.strokeWidth * unit),
  };
  const placed = (x: number, y: number): Matrix => {
    const [, , , , e, f] = multiply(matrix, [1, 0, 0, 1, x, y]);
    return [
      exact(ma / larger),
      exact(mb / larger),
      exact(mc / larger),
      exact(md / larger),
      tidy(e * scale),
      tidy(f * scale),
    ];
  };
  switch (tag.name) {
    case "rect": {
      const width = n("width", "width") * unit;
      const height = n("height", "height") * unit;
      if (!(width > 0 && height > 0)) {
        return null;
      }
      const radius = Math.max(n("rx", "width"), n("ry", "height")) * unit;
      return {
        kind: "rect",
        name: nameOf(tag, "Rectangle"),
        transform: placed(n("x", "width"), n("y", "height")),
        style,
        width: tidy(width),
        height: tidy(height),
        cornerRadius: tidy(Math.min(radius, width / 2, height / 2)),
      };
    }
    case "circle":
    case "ellipse": {
      const round = tag.name === "circle";
      const radiusX = (round ? n("r", "both") : n("rx", "width")) * unit;
      const radiusY = (round ? n("r", "both") : n("ry", "height")) * unit;
      if (!(radiusX > 0 && radiusY > 0)) {
        return null;
      }
      return {
        kind: "ellipse",
        name: nameOf(tag, round ? "Circle" : "Ellipse"),
        transform: placed(n("cx", "width"), n("cy", "height")),
        style,
        radiusX: tidy(radiusX),
        radiusY: tidy(radiusY),
      };
    }
    case "line":
    case "polyline":
    case "polygon":
    case "path": {
      const raw =
        tag.name === "path"
          ? (a.d ?? null)
          : tag.name === "line"
            ? `M${n("x1", "width")} ${n("y1", "height")} L${n("x2", "width")} ${n("y2", "height")}`
            : points(a.points);
      const closed = tag.name === "polygon" && raw ? `${raw} Z` : raw;
      if (!closed?.trim()) {
        return null;
      }
      const scaled = scalePathData(closed, unit);
      if (!scaled) {
        return "broken";
      }
      const d = paint.evenOdd ? evenOdd(scaled) : scaled;
      return {
        kind: "path",
        name: nameOf(tag, tag.name === "path" ? "Path" : "Line"),
        transform: placed(0, 0),
        style:
          tag.name === "line" || tag.name === "polyline"
            ? { ...style, fill: tag.name === "line" ? null : style.fill }
            : style,
        d,
      };
    }
    default:
      return null;
  }
}
