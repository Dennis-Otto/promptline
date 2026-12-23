/**
 * The letters that a font of single strokes lacks, made of those that it has: a letter
 * with a mark from the letter and the mark, as the fonts bring é and ü but no ć, ř or ő;
 * a Ł and a Đ from their letter and a stroke through it; the ı of Turkish from an i
 * without its dot; æ and œ from their two letters. So a tag says Łukasz, Jiří or Yıldız
 * in the hand of its font, where the engraving had a gap. The marks that a font draws
 * over its a are taken from there, with their place over it; the others are drawn of
 * them, or of a few lines of their size. Plain functions on the strokes of a face.
 */
import type { SingleLineFace } from "./single-line.ts";
import { movedPath } from "./text.ts";

/** A character: its advance and its strokes, y up, 1000 units to the em. */
type Strokes = readonly [advance: number, d: string];

/** The box of strokes, in the units of the font. */
interface StrokeBox {
  readonly left: number;
  readonly right: number;
  readonly bottom: number;
  readonly top: number;
}

/** The box of strokes that draw something, by their points and the handles of their curves. */
function boxOf(d: string): StrokeBox {
  const numbers = (d.match(/-?\d+(?:\.\d+)?/g) as string[]).map(Number);
  const xs = numbers.filter((_, at) => at % 2 === 0);
  const ys = numbers.filter((_, at) => at % 2 === 1);
  return {
    left: Math.min(...xs),
    right: Math.max(...xs),
    bottom: Math.min(...ys),
    top: Math.max(...ys),
  };
}

const middle = ({ left, right }: StrokeBox) => (left + right) / 2;

/** Strokes through points, moved by x and y. */
const line = (
  points: readonly (readonly [number, number])[],
  x: number,
  y: number,
) => `M${points.map(([px, py]) => `${px + x} ${py + y}`).join("L")}`;

/** The marks above a letter that the fonts draw over an a, by their combining character. */
const OVER_A = { "\u0301": "á", "\u0302": "â", "\u0308": "ä" } as const;

/** A mark above a letter: its strokes over the middle of the a of the font, 0 across, and over the top of it, 0 up. */
function overA(face: SingleLineFace, mark: keyof typeof OVER_A): string {
  const a = (face.a as Strokes)[1];
  const { top, ...sides } = boxOf(a);
  const across = middle({ top, ...sides });
  // The font draws the letter first and its mark after it.
  const own = (face[OVER_A[mark]] as Strokes)[1].slice(a.length);
  return movedPath(own, (x, y) => [x - across, y - top]);
}

/** Strokes put on their middle across. */
function centred(d: string): string {
  const across = middle(boxOf(d));
  return movedPath(d, (x, y) => [x - across, y]);
}

/** The strokes of the marks above a letter, over its middle and its top. */
const ABOVE: Readonly<Record<string, (face: SingleLineFace) => string>> = {
  "\u0301": (face) => overA(face, "\u0301"),
  "\u0302": (face) => overA(face, "\u0302"),
  // A caron is a circumflex on its head.
  "\u030C": (face) => {
    const hat = centred(overA(face, "\u0302"));
    const { bottom, top } = boxOf(hat);
    return movedPath(hat, (x, y) => [x, bottom + top - y]);
  },
  // Two acutes side by side, a little steeper than one.
  "\u030B": (face) => {
    const acute = centred(overA(face, "\u0301"));
    const { left, right } = boxOf(acute);
    const apart = (right - left) * 0.45;
    return [-apart, apart]
      .map((by) => movedPath(acute, (x, y) => [x * 0.7 + by, y]))
      .join("");
  },
  // One of the two dots.
  "\u0307": (face) =>
    centred(`M${overA(face, "\u0308").split("M")[1] as string}`),
  "\u0306": (face) => {
    const { left, right, bottom, top } = boxOf(overA(face, "\u0302"));
    const half = (right - left) / 2;
    const deep = (top - bottom) * 0.7;
    return line(
      [
        [-half, deep],
        [-half * 0.7, deep * 0.3],
        [0, 0],
        [half * 0.7, deep * 0.3],
        [half, deep],
      ],
      0,
      bottom,
    );
  },
  "\u0304": (face) => {
    const { left, right, bottom, top } = boxOf(overA(face, "\u0302"));
    const half = (right - left) / 2;
    return line(
      [
        [-half, 0],
        [half, 0],
      ],
      0,
      (bottom + top) / 2,
    );
  },
  "\u030A": (face) => {
    const { bottom } = boxOf(overA(face, "\u0301"));
    const r = 55;
    return line(
      Array.from({ length: 13 }, (_, at) => {
        const angle = (at * Math.PI) / 6;
        return [
          Math.round(r * Math.sin(angle)),
          Math.round(r - r * Math.cos(angle)),
        ];
      }),
      0,
      bottom,
    );
  },
};

/** The strokes of the marks below a letter, on its middle and the line that it stands on. */
const BELOW: Readonly<Record<string, (face: SingleLineFace) => string>> = {
  "\u0327": (face) => centred((face["¸"] as Strokes)[1]),
  // A small comma, clear of the letter.
  "\u0326": (face) => {
    const comma = centred((face[","] as Strokes)[1]);
    const { top } = boxOf(comma);
    return movedPath(comma, (x, y) => [x * 0.8, (y - top) * 0.8 - 60]);
  },
};

/** The hook of an ą or an ę, from the foot of the letter at its right. */
const OGONEK = [
  [0, 0],
  [-35, -45],
  [-40, -90],
  [-15, -125],
  [35, -120],
] as const;

/**
 * The letters with a stroke through them: their letter, whether it goes through its
 * first line from the left or its last, how high up the letter, as a share of its height,
 * and how much of its own height it climbs, so that it slants.
 */
const STROKED: Readonly<
  Record<
    string,
    {
      readonly by: string;
      readonly through: "first" | "last";
      readonly high: number;
      readonly climb: number;
    }
  >
> = {
  ł: { by: "l", through: "last", high: 0.5, climb: 0.2 },
  Ł: { by: "L", through: "first", high: 0.52, climb: 0.3 },
  đ: { by: "d", through: "last", high: 0.8, climb: 0 },
  Đ: { by: "D", through: "first", high: 0.4, climb: 0 },
};

/** How far a stroke through a letter reaches to each side, in the units of the font. */
const STROKE_REACH = 110;

/** Where the lines of strokes cross a height, from the left. */
function crossings(d: string, y: number): number[] {
  return d
    .split("M")
    .flatMap((part) => {
      const numbers = (part.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
      const points = Array.from(
        { length: numbers.length / 2 },
        (_, at) => [numbers[2 * at], numbers[2 * at + 1]] as [number, number],
      );
      return points.slice(1).flatMap(([x1, y1], at) => {
        const [x0, y0] = points[at] as [number, number];
        return y0 > y !== y1 > y
          ? [x0 + ((x1 - x0) * (y - y0)) / (y1 - y0)]
          : [];
      });
    })
    .sort((one, two) => one - two);
}

/** The two letters that make one. */
const JOINED: Readonly<Record<string, readonly [string, string]>> = {
  æ: ["a", "e"],
  Æ: ["A", "E"],
  œ: ["o", "e"],
  Œ: ["O", "E"],
};

/** The strokes of an i or a j without its dot, which lies above the rest of it. */
function undotted(d: string): string {
  const parts = d
    .split("M")
    .slice(1)
    .map((part) => ({ part, box: boxOf(part) }));
  const top = Math.min(...parts.map(({ box }) => box.top));
  return parts
    .filter(({ box }) => box.bottom <= top)
    .map(({ part }) => `M${part}`)
    .join("");
}

/** A character of its own in a face, or made of others; undefined where none make it. */
export function composed(
  face: SingleLineFace,
  character: string,
): Strokes | undefined {
  if (character === "ı") {
    const [advance, d] = face.i as Strokes;
    return [advance, undotted(d)];
  }
  const stroked = STROKED[character];
  if (stroked) {
    const [advance, d] = face[stroked.by] as Strokes;
    const { bottom, top } = boxOf(d);
    const y = bottom + (top - bottom) * stroked.high;
    const x = crossings(d, y).at(
      stroked.through === "first" ? 0 : -1,
    ) as number;
    const up = ((top - bottom) * stroked.climb) / 2;
    const through = line(
      [
        [-STROKE_REACH, -Math.round(up)],
        [STROKE_REACH, Math.round(up)],
      ],
      Math.round(x),
      Math.round(y),
    );
    return [advance, `${d}${through}`];
  }
  const joined = JOINED[character];
  if (joined) {
    const [one, two] = joined.map((each) => face[each] as Strokes) as [
      Strokes,
      Strokes,
    ];
    // The second begins where the first ends, or where a script joins the two anyway.
    const by = Math.min(
      one[0],
      Math.round(boxOf(one[1]).right - boxOf(two[1]).left),
    );
    return [
      by + two[0],
      `${one[1]}${movedPath(two[1], (x, y) => [x + by, y])}`,
    ];
  }
  const [letter = "", mark = "", ...more] = character.normalize("NFD");
  const own = face[letter];
  if (!own?.[1] || more.length > 0) {
    return undefined;
  }
  const [advance, whole] = own;
  // Beside a tall letter the caron is an apostrophe, as Czech and Slovak print it.
  if (mark === "\u030C" && "dtlL".includes(letter)) {
    const [, quote] = face["'"] as Strokes;
    const x = boxOf(whole).right + 50 - boxOf(quote).left;
    return [
      Math.round(Math.max(advance, x + boxOf(quote).right + 60)),
      `${whole}${movedPath(quote, (px, py) => [px + x, py])}`,
    ];
  }
  // A letter with a dot of its own gives it up for the mark.
  const above = ABOVE[mark];
  const d = above && "ij".includes(letter) ? undotted(whole) : whole;
  const box = boxOf(d);
  const at = (strokes: string, x: number, y: number) =>
    `${d}${movedPath(strokes, (px, py) => [px + x, py + y])}`;
  if (above) {
    return [advance, at(above(face), middle(box), box.top)];
  }
  const below = BELOW[mark];
  if (below) {
    return [advance, at(below(face), middle(box), 0)];
  }
  return mark === "\u0328"
    ? [
        advance,
        `${d}${line(OGONEK, Math.round(box.right - (box.right - box.left) * 0.12), 0)}`,
      ]
    : undefined;
}
