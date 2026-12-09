/**
 * Shapes out of an SVG file, as drawings from other programs come: rectangles,
 * circles, ellipses, lines, polylines, polygons and paths, in groups with transforms
 * and styles, measured in mm from the size of the file and its viewBox. Without a
 * parser of XML of its own, as it takes only the tags and attributes of shapes; what
 * it can't draw yet, such as text and images, it counts, so that the user learns of
 * it. A path filled by the rule of even and odd, from its attribute, its style or the
 * rule of its class, has its parts turned so that the canvas, which fills by the
 * winding, leaves its holes open as the file means them. As plain functions, so that
 * the tests run them without a file.
 */
import type { Matrix, Style } from "./model.ts";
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

export interface SvgImport {
  readonly shapes: readonly ImportedShape[];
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
    if (name.startsWith("#x") || name.startsWith("#X")) {
      return String.fromCodePoint(Number.parseInt(name.slice(2), 16));
    }
    if (name.startsWith("#")) {
      return String.fromCodePoint(Number(name.slice(1)));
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

const NAMED: Record<string, string> = {
  black: "#000000",
  white: "#ffffff",
  red: "#ff0000",
  lime: "#00ff00",
  green: "#008000",
  blue: "#0000ff",
  yellow: "#ffff00",
  orange: "#ffa500",
  purple: "#800080",
  magenta: "#ff00ff",
  fuchsia: "#ff00ff",
  cyan: "#00ffff",
  aqua: "#00ffff",
  gray: "#808080",
  grey: "#808080",
  silver: "#c0c0c0",
  maroon: "#800000",
  navy: "#000080",
  teal: "#008080",
  olive: "#808000",
};

/** A paint of SVG as #rrggbb; null for none; undefined for one it can't read, such as a gradient. */
export function parseColor(value: string): string | null | undefined {
  const text = value.trim().toLowerCase();
  if (text === "none" || text === "transparent") {
    return null;
  }
  if (text === "currentcolor") {
    return "#000000";
  }
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(text);
  if (short) {
    return `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`;
  }
  if (/^#[0-9a-f]{6}$/.test(text)) {
    return text;
  }
  const rgb = /^rgba?\(([^)]*)\)$/.exec(text);
  if (rgb) {
    const parts = (rgb[1] as string)
      .split(/[\s,/]+/)
      .filter(Boolean)
      .slice(0, 3);
    const channels = parts.map((part) =>
      part.endsWith("%")
        ? Math.round((Number.parseFloat(part) / 100) * 255)
        : Math.round(Number(part)),
    );
    if (
      channels.length === 3 &&
      channels.every((channel) => channel >= 0 && channel <= 255)
    ) {
      return `#${channels.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
    }
    return undefined;
  }
  return NAMED[text];
}

/** What a tag paints with, from its attributes and its style, over what it inherits. */
interface Paint {
  readonly fill: string | null;
  readonly stroke: string | null;
  /** The width of the stroke in units of the file. */
  readonly strokeWidth: number;
  readonly hidden: boolean;
  /** Whether it fills by the rule of even and odd rather than by the winding, as fill-rule says. */
  readonly evenOdd: boolean;
}

const INHERITED: Paint = {
  fill: "#000000",
  stroke: null,
  strokeWidth: 1,
  hidden: false,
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
    return parsed === undefined ? parent[key] : parsed;
  };
  const rule = declared["fill-rule"]?.trim().toLowerCase();
  const width = declared["stroke-width"];
  const strokeWidth =
    width === undefined
      ? parent.strokeWidth
      : (numbers(width)[0] ?? parent.strokeWidth);
  return {
    fill: colour("fill"),
    stroke: colour("stroke"),
    strokeWidth: Math.max(0, strokeWidth),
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

const NOT_YET = new Set(["text", "image", "use"]);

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
  const [, , boxWidth = 0, boxHeight = 0] = viewBox;
  const unit =
    viewBox.length === 4 && boxWidth > 0
      ? width !== null
        ? width / boxWidth
        : height !== null && boxHeight > 0
          ? height / boxHeight
          : MM_PER_PX
      : MM_PER_PX;
  // The size of a unit of the file in mm as the shapes are drawn.
  const drawn = unit * scale;
  const origin: Matrix =
    viewBox.length === 4
      ? [1, 0, 0, 1, -(viewBox[0] as number), -(viewBox[1] as number)]
      : IDENTITY;
  const size =
    width !== null && height !== null
      ? { width: tidy(width), height: tidy(height) }
      : viewBox.length === 4 && boxWidth > 0 && boxHeight > 0
        ? { width: tidy(boxWidth * unit), height: tidy(boxHeight * unit) }
        : null;

  const shapes: ImportedShape[] = [];
  const skipped = new Set<string>();
  const classes = classRules(markup);
  // The paint that the svg element itself sets, such as fill="none", goes to all inside it.
  const stack: { matrix: Matrix; paint: Paint; skip: boolean }[] = [
    {
      matrix: origin,
      paint: paintOf(root.attributes, INHERITED, classes),
      skip: false,
    },
  ];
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
  let inside = false;
  for (const tag of all) {
    if (tag === root) {
      inside = true;
      continue;
    }
    if (!inside) {
      continue;
    }
    const top = stack.at(-1) as (typeof stack)[number];
    if (tag.closing) {
      if (tag.name === "svg" && stack.length === 1) {
        break;
      }
      if (stack.length > 1) {
        stack.pop();
      }
      continue;
    }
    const matrix = multiply(
      top.matrix,
      parseTransform(tag.attributes.transform),
    );
    const paint = paintOf(tag.attributes, top.paint, classes);
    // Every open tag holds what is inside it until it closes, a shape too.
    if (!tag.selfClosing) {
      stack.push({
        matrix,
        paint,
        skip:
          top.skip || SKIPPED_CONTAINERS.has(tag.name) || NOT_YET.has(tag.name),
      });
    }
    if (top.skip || paint.hidden) {
      continue;
    }
    if (NOT_YET.has(tag.name)) {
      skipped.add(tag.name);
      continue;
    }
    const shape = shapeOf(tag, matrix, paint, drawn, nameOf);
    if (shape) {
      shapes.push(shape);
    }
  }
  return { shapes, skipped: [...skipped], size };
}

/** A shape of a tag in mm: its lengths times the unit, and its transform with its place in mm. */
function shapeOf(
  tag: Tag,
  matrix: Matrix,
  paint: Paint,
  unit: number,
  nameOf: (tag: Tag, kind: string) => string,
): ImportedShape | null {
  const a = tag.attributes;
  const n = (key: string) => numbers(a[key] ?? "")[0] ?? 0;
  const style: Style = {
    fill: paint.fill,
    stroke: paint.stroke,
    strokeWidth: tidy(paint.strokeWidth * unit),
  };
  // The transform in mm: the matrix of the file, its place scaled by the unit.
  const placed = (x: number, y: number): Matrix => {
    const [ma, mb, mc, md, me, mf] = multiply(matrix, [1, 0, 0, 1, x, y]);
    return [ma, mb, mc, md, me * unit, mf * unit].map(
      tidy,
    ) as unknown as Matrix;
  };
  switch (tag.name) {
    case "rect": {
      const width = n("width") * unit;
      const height = n("height") * unit;
      if (!(width > 0 && height > 0)) {
        return null;
      }
      const radius = Math.max(n("rx"), n("ry")) * unit;
      return {
        kind: "rect",
        name: nameOf(tag, "Rectangle"),
        transform: placed(n("x"), n("y")),
        style,
        width: tidy(width),
        height: tidy(height),
        cornerRadius: tidy(Math.min(radius, width / 2, height / 2)),
      };
    }
    case "circle":
    case "ellipse": {
      const radiusX = (tag.name === "circle" ? n("r") : n("rx")) * unit;
      const radiusY = (tag.name === "circle" ? n("r") : n("ry")) * unit;
      if (!(radiusX > 0 && radiusY > 0)) {
        return null;
      }
      return {
        kind: "ellipse",
        name: nameOf(tag, tag.name === "circle" ? "Circle" : "Ellipse"),
        transform: placed(n("cx"), n("cy")),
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
            ? `M${n("x1")} ${n("y1")} L${n("x2")} ${n("y2")}`
            : points(a.points);
      const closed = tag.name === "polygon" && raw ? `${raw} Z` : raw;
      const scaled = closed === null ? null : scalePathData(closed, unit);
      if (!scaled) {
        return null;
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
