/**
 * A text fitted into a shape, such as a name onto a heart, a coaster or a plate: the
 * largest size of font at which the outline of its letters lies wholly inside the
 * shape, a margin from each of its edges, in the middle of the shape. Its letters as
 * the font draws them, not their box, so that a heart takes a name larger than the
 * box round it would; the size found by halving, to the hundredth of a mm. Where it is
 * asked for, the words are broken into two or three lines too, as even as they go,
 * and the lines that give the largest size win. A plain function, so that the window
 * and the chat fit the same.
 */
import type { Document, DrawObject, Id, Matrix } from "./model.ts";
import type { Operation } from "./operations.ts";
import {
  boundsOf,
  centroidOf,
  gridOf,
  liesInside,
  type Outlines,
  outlinesOf,
  outlinesOfData,
  type Point,
} from "./region.ts";
import { isSingleLine } from "./single-line.ts";
import {
  layoutOf,
  type OutlineFont,
  type TextLayout,
  textOutline,
  textWidth,
} from "./text.ts";

/** The margin in mm between the letters and the edge of the shape, unless another is given. */
export const FIT_MARGIN = 2;

/** The most lines that a text is broken into. */
export const MAX_FIT_LINES = 3;

/** How many heights of the shape the middle of the text tries, beside the middles of its area and its box. */
const MIDDLES = 16;

/** A size has to be this much larger before the text breaks into more lines for it. */
const BREAK_GAIN = 1.02;

/**
 * How the text is fitted: the margin, whether its words may break into lines, and the
 * largest size of font that it may take, as a name of a series that fits into a shape
 * no larger than the design had it.
 */
export interface FitTextOptions {
  readonly margin?: number | undefined;
  readonly lines?: boolean | undefined;
  readonly most?: number | undefined;
}

/** The text fitted: the step, its size of font, its words and how many lines they take. */
export interface FittedText {
  readonly label: string;
  readonly operations: Operation[];
  readonly fontSize: number;
  readonly text: string;
  readonly lines: number;
}

/** Whether an object is a text that the fitting takes: one that doesn't follow a curve. */
export function fittableText(object: DrawObject | undefined): boolean {
  return (
    object?.kind === "text" && object.along === undefined && !object.arcFrom
  );
}

/** Whether an object is a shape that a text fits into: one with a closed outline. */
export function closedShape(object: DrawObject | undefined): boolean {
  return (
    object !== undefined &&
    object.kind !== "text" &&
    outlinesOf(object).loops.length > 0
  );
}

/**
 * The text and the shape of a selection of just a text and a closed shape, which the
 * text fits into; null for any other selection.
 */
export function fitPair(
  document: Document,
  ids: readonly Id[],
): { text: Id; shape: Id } | null {
  // The inspector asks at each redraw, of a selection of thousands of paths too, whose
  // outlines nothing reads for it.
  if (ids.length !== 2) {
    return null;
  }
  const objects = ids.map((id) => document.objects[id]);
  const text = objects.find((each) => fittableText(each));
  const shape = objects.find((each) => each !== text && closedShape(each));
  return text && shape ? { text: text.id, shape: shape.id } : null;
}

/** How much narrower, in mm, a way to break words has to be to count as better. */
const NARROWER = 1e-9;

/** Words from one on broken into lines: where the lines after the first begin, and the widest. */
interface Broken {
  readonly breaks: readonly number[];
  readonly widest: number;
}

/**
 * The words of a text in a number of lines, as even as they go: of all the places to
 * break them, those that leave the widest line the narrowest, and of places as good the
 * first. The first line grows with each word that it takes and the rest shrinks, so the
 * place where the one passes the other is found by halving: measuring every way took
 * seconds for a page of text.
 */
export function brokenLines(
  font: OutlineFont,
  words: readonly string[],
  count: number,
  layout: TextLayout = {},
): string {
  const width = (from: number, to: number) =>
    textWidth(font, words.slice(from, to).join(" "), 10, layout);
  const last = words.length;
  /**
   * The words from one on in a number of lines, each at least a word, below lines of
   * which the widest is `above`: no line narrower than that makes them better.
   */
  const broken = (from: number, lines: number, above: number): Broken => {
    if (lines === 1) {
      return { breaks: [], widest: Math.max(above, width(from, last)) };
    }
    const at = (place: number) => {
      const first = width(from, place);
      const rest = broken(place, lines - 1, Math.max(above, first));
      return {
        breaks: [place, ...rest.breaks],
        widest: rest.widest,
        firstIsWider: first >= rest.widest,
      };
    };
    // The first place at which the first line is the wider: it or the one before.
    let low = from + 1;
    let high = last - lines + 1;
    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      if (at(middle).firstIsWider) {
        high = middle;
      } else {
        low = middle + 1;
      }
    }
    let best = at(low);
    for (let place = low - 1; place > from; place -= 1) {
      const before = at(place);
      if (before.widest > best.widest + NARROWER) {
        break;
      }
      best = before;
    }
    return best;
  };
  const best = broken(0, count, 0).breaks;
  return [0, ...best]
    .map((from, at) => words.slice(from, best[at] ?? words.length).join(" "))
    .join("\n");
}

/** The outlines moved by a distance. */
function shifted(outlines: Outlines, [dx, dy]: Point): Outlines {
  const move = (line: readonly Point[]) =>
    line.map(([x, y]): Point => [x + dx, y + dy]);
  return { loops: outlines.loops.map(move), lines: outlines.lines.map(move) };
}

/**
 * Fits a text into a shape, as one step: its size of font the largest at which its
 * letters lie inside the shape at the margin, its middle on the middle of the shape,
 * as it turns and leans; why not where it is no text, follows a curve, the shape has
 * no closed outline, or the text doesn't fit at any size.
 */
export function fitTextEdit(
  document: Document,
  textId: Id,
  shapeId: Id,
  font: OutlineFont,
  options: FitTextOptions = {},
): FittedText | string {
  const text = document.objects[textId];
  const shape = document.objects[shapeId];
  if (text?.kind !== "text") {
    return `${text?.name ?? textId} is no text.`;
  }
  if (!fittableText(text)) {
    return `${text.name} follows a curve, so its letters can't be fitted.`;
  }
  if (!(shape && closedShape(shape))) {
    return `${shape?.name ?? shapeId} is no closed shape that a text fits into.`;
  }
  const margin = options.margin ?? FIT_MARGIN;
  const area = outlinesOf(shape).loops;
  const around = boundsOf(area) as NonNullable<ReturnType<typeof boundsOf>>;
  const grid = gridOf({ loops: area, lines: [] });
  // The middles that the text may take: on the upright line through the middle of the
  // area of the shape, from that middle outward, so that the text stays as near to it
  // as its size lets it, and higher up in a heart, which is wider there.
  const [x, y] = centroidOf(area);
  const middles = [
    y,
    around.y + around.height / 2,
    ...Array.from(
      { length: MIDDLES + 1 },
      (_, at) => around.y + (around.height * at) / MIDDLES,
    ).sort((one, two) => Math.abs(one - y) - Math.abs(two - y)),
  ].map((height): Point => [x, height]);
  const [a, b, c, d] = text.transform;
  const turn: Matrix = [a, b, c, d, 0, 0];
  const layout = layoutOf(text);
  // The letters of a font close by themselves; those of single strokes stay lines.
  const closing = !isSingleLine(text.fontFamily);
  /** Where the words fit in a size, its outline and its move, or null where they don't. */
  const fitAt = (words: string, layout: TextLayout, size: number) => {
    const outline = textOutline(font, words, size, layout) as string;
    const outlines = outlinesOfData(outline, turn, closing);
    const box = boundsOf([...outlines.loops, ...outlines.lines]) as NonNullable<
      ReturnType<typeof boundsOf>
    >;
    for (const [x, y] of middles) {
      const move: Point = [
        x - box.x - box.width / 2,
        y - box.y - box.height / 2,
      ];
      if (liesInside(area, shifted(outlines, move), margin, grid)) {
        return { outline, move };
      }
    }
    return null;
  };
  /** The largest size in hundredths of a mm at which the words fit, by halving. */
  const largest = (words: string, layout: TextLayout) => {
    const sample = textOutline(font, words, 10, layout);
    if (!sample) {
      return null;
    }
    const box = boundsOf(
      Object.values(outlinesOfData(sample, turn, closing)).flat(),
    ) as NonNullable<ReturnType<typeof boundsOf>>;
    // Above the size at which its box fills the box of the shape, it doesn't fit.
    const most = Math.ceil(
      1250 *
        Math.min(
          (around.width - 2 * margin) / Math.max(box.width, 1e-6),
          (around.height - 2 * margin) / Math.max(box.height, 1e-6),
        ),
    );
    let low = 0;
    let high =
      Math.min(
        Math.max(most, 0),
        Math.floor((options.most ?? Number.POSITIVE_INFINITY) * 100),
      ) + 1;
    let found: { size: number; outline: string; move: Point } | null = null;
    // Below a largest size, most words fit at it, which one try tells.
    if (options.most !== undefined && high > 1) {
      const top = fitAt(words, layout, (high - 1) / 100);
      if (top) {
        return { size: (high - 1) / 100, ...top };
      }
    }
    while (high - low > 1) {
      const middle = Math.floor((low + high) / 2);
      const fit = fitAt(words, layout, middle / 100);
      if (fit) {
        low = middle;
        found = { size: middle / 100, ...fit };
      } else {
        high = middle;
      }
    }
    return found;
  };
  // The text as it is, then its words in one, two and three lines where that is asked.
  const words = text.text.split(/\s+/).filter(Boolean);
  const tries: { words: string; layout: TextLayout; lines: number }[] = [
    {
      words: text.text,
      layout,
      lines: text.text.split("\n").length,
    },
  ];
  for (let count = 1; options.lines && count <= MAX_FIT_LINES; count += 1) {
    const broken =
      count <= words.length ? brokenLines(font, words, count, layout) : null;
    if (broken !== null && broken !== text.text) {
      tries.push({
        words: broken,
        layout: count > 1 ? { ...layout, align: "center" } : layout,
        lines: count,
      });
    }
  }
  let best: {
    words: string;
    layout: TextLayout;
    lines: number;
    size: number;
    outline: string;
    move: Point;
  } | null = null;
  for (const each of tries) {
    const found = largest(each.words, each.layout);
    if (found && (!best || found.size > best.size * BREAK_GAIN)) {
      best = { ...each, ...found };
    }
  }
  if (!best) {
    return `${text.name} doesn't fit into ${shape.name} at a margin of ${margin} mm.`;
  }
  return {
    label: `Fit ${text.name} into ${shape.name}`,
    operations: [
      {
        type: "update-object",
        id: text.id,
        patch: {
          fontSize: best.size,
          d: best.outline,
          transform: [a, b, c, d, ...best.move],
          ...(best.words === text.text ? {} : { text: best.words }),
          ...(best.layout.align === layout.align
            ? {}
            : { align: best.layout.align }),
        },
      },
    ],
    fontSize: best.size,
    text: best.words,
    lines: best.lines,
  };
}
