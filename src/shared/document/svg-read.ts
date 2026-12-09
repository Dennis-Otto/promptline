/**
 * What an SVG file of the chat holds, for an agent that builds on it, changes it or
 * improves it, rather than only placing it: its size in mm and the box of what it
 * draws there, how many of each element it has, the colours of its shapes, its groups
 * and layers by name, its texts, what import_svg leaves out, and its markup in parts,
 * all of it, as the Read tool of an agent cuts long lines of path data. Plain
 * functions, so that the tests run them without a file. docs/mcp.md
 */
import { shapesBox } from "./svg-files.ts";
import { decode, importSvg, type SvgImport, tags } from "./svg-import.ts";

/** The most characters of the markup in one answer, which an agent takes in one piece. */
export const SVG_PART = 40_000;
/** The most groups and texts that a reading names. */
export const LISTED = 50;

export interface SvgReading {
  readonly file: string;
  /** How many characters its markup has. */
  readonly characters: number;
  /** Its size in mm from its width, height and viewBox, where it says one. */
  readonly size: { readonly width: number; readonly height: number } | null;
  readonly viewBox: string | null;
  /** The box of what it draws at its own size, in mm, by the outlines of its shapes. */
  readonly drawing: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  } | null;
  /** How many of each element it has, by tag. */
  readonly elements: Readonly<Record<string, number>>;
  /** The colours of the strokes and the fills of its shapes, with how many shapes each. */
  readonly colours: {
    readonly stroke: Readonly<Record<string, number>>;
    readonly fill: Readonly<Record<string, number>>;
  };
  /** Its groups and layers by their names, the first LISTED. */
  readonly groups: readonly string[];
  /** Its texts, the first LISTED. */
  readonly texts: readonly string[];
  /** The tags that import_svg leaves out, such as text and image. */
  readonly leftOut: readonly string[];
  /** Why import_svg can't place it, where it can't; null where it can. */
  readonly problem: string | null;
  /** The part of its markup from `from`, at most SVG_PART characters. */
  readonly markup: string;
  readonly from: number;
  /** Where the next part starts; null at its end. */
  readonly next: number | null;
}

/** How many of each value, in the order that they come. */
function counted(values: readonly (string | null)[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const value of values) {
    if (value !== null) {
      counts[value] = (counts[value] ?? 0) + 1;
    }
  }
  return counts;
}

/**
 * What an SVG file holds, with the part of its markup from a character on; throws for
 * a start past its end. Markup that import_svg can't place says why in `problem`.
 */
export function svgReading(name: string, markup: string, from = 0): SvgReading {
  if (from > markup.length) {
    throw new Error(
      `${name} has ${markup.length} characters; a part from ${from} starts past its end.`,
    );
  }
  let imported: SvgImport | null = null;
  let problem: string | null = null;
  try {
    imported = importSvg(markup);
  } catch (error) {
    problem = (error as Error).message;
  }
  const open = tags(markup).filter((tag) => !tag.closing);
  const root = open.find((tag) => tag.name === "svg");
  const shapes = imported?.shapes ?? [];
  const groups = [
    ...new Set(
      open
        .filter((tag) => tag.name === "g")
        .map(
          (tag) =>
            tag.attributes["inkscape:label"] ??
            tag.attributes["data-name"] ??
            tag.attributes.id ??
            null,
        )
        .filter((label): label is string => label !== null),
    ),
  ];
  const texts = [...markup.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/g)]
    .map((match) =>
      decode((match[1] as string).replace(/<[^>]*>/g, " "))
        .replace(/\s+/g, " ")
        .trim(),
    )
    .filter((words) => words !== "");
  const end = Math.min(markup.length, from + SVG_PART);
  return {
    file: name,
    characters: markup.length,
    size: imported?.size ?? null,
    viewBox: root?.attributes.viewBox ?? null,
    drawing: shapesBox(shapes),
    elements: counted(open.map((tag) => tag.name)),
    colours: {
      stroke: counted(shapes.map((shape) => shape.style.stroke)),
      fill: counted(shapes.map((shape) => shape.style.fill)),
    },
    groups: groups.slice(0, LISTED),
    texts: texts.slice(0, LISTED),
    leftOut: imported?.skipped ?? [],
    problem,
    markup: markup.slice(from, end),
    from,
    next: end < markup.length ? end : null,
  };
}
