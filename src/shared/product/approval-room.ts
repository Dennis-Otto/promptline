/**
 * What of the page to approve stands on its first sheet and what on its second: the line
 * to sign and the hint below it are never cut off, and the pictures keep a size that shows
 * something, so where the texts or the note of the user take too much, they go onto the
 * second. The heights are reckoned from the sizes of the style of the page
 * (approval-page.ts), a little too large rather than too small; what they miss, the
 * pictures give, and past that the sheet grows. Plain functions, for the page and its tests.
 */

/** The size of the letters of the texts: by how many of them there are, or in three columns of a sheet of their own. */
export type TextSize = "large" | "middle" | "small" | "many";

/** What stands on the page, as it is written there. */
export interface Written {
  /** What the page is for, and for whom, at its top. */
  readonly title: string;
  readonly customer: string;
  readonly workshop: { readonly name: string; readonly logo: string };
  /** The words above the texts, and each text of the list. */
  readonly hint: string;
  readonly texts: readonly string[];
  /** The rows beside them, each with its lines. */
  readonly rows: readonly (readonly string[])[];
  readonly note: string;
}

/** Where the texts and the note stand, and how large the texts are. */
export interface Room {
  readonly size: TextSize;
  readonly noteBelow: boolean;
}

/** A point in mm. */
const PT = 25.4 / 72;

/** The height of a line of the page beside its letters, and that of a line of the texts. */
const LEADING = 1.45;
const TEXT_LEADING = 1.3;

/** The width of the sheet between its margins, and that of each half of it, in mm. */
const WIDE = 178;
const HALF = 84.5;

/** The height of the sheet between its margins, and the least that its pictures take of it, in mm. */
const HIGH = 273;
const LEAST_PICTURES = 60;

/** The sizes of the texts, by how many lines they are at most. */
const SIZES = [
  { size: "large", most: 4, points: 15, wide: HALF, columns: 1, gap: 2.6 },
  { size: "middle", most: 9, points: 11.5, wide: HALF, columns: 1, gap: 2.6 },
  { size: "small", most: 24, points: 9, wide: 39, columns: 2, gap: 1.4 },
] as const;

/** The line that says that something is on the next page, with its space. */
const NEXT = 8;

/** What never changes below the words: the room for changes, the boxes, the line to sign and the hint. */
const BELOW = 71;

/** How wide a letter is, as a share of its size, about: narrow ones, wide ones, capitals, and those as wide as they are high. */
function widthOf(letter: string): number {
  return /[ -~¡-ɏ]/.test(letter)
    ? /[ .,:;'!|()ijlrtf-]/.test(letter)
      ? 0.34
      : /[mwMW@%&]/.test(letter)
        ? 0.92
        : /\p{Lu}/u.test(letter)
          ? 0.68
          : 0.57
    : 1.05;
}

/** How many lines a text takes in letters of a size, in points, on so much width. */
function linesOf(text: string, points: number, wide: number): number {
  // A word that doesn't fit leaves the rest of its line empty.
  const room = (wide * 0.92) / (points * PT);
  return text
    .split("\n")
    .reduce(
      (lines, line) =>
        lines +
        Math.max(
          1,
          Math.ceil(
            [...line].reduce((sum, letter) => sum + widthOf(letter), 0) / room,
          ),
        ),
      0,
    );
}

/** The height of a text in letters of a size, in mm. */
const high = (text: string, points: number, wide: number) =>
  linesOf(text, points, wide) * points * PT * LEADING;

/** The height of the top of the page, with the space below it. */
function topOf({ title, customer, workshop }: Written): number {
  const sign = workshop.logo ? 20 : workshop.name ? 11 : 0;
  const facts = 2 * high("", 10, WIDE) + high(customer, 10, 60);
  return sign + Math.max(12 + high(title, 10, 100), facts) + 10;
}

/** Where all of it stands, so that the pictures have the room that they need. */
export function roomOf(written: Written): Room {
  const { hint, texts, rows, note } = written;
  const beside = rows.reduce(
    (sum, lines) =>
      sum +
      2.6 +
      lines.reduce((height, line) => height + high(line, 10, 57), 0),
    0,
  );
  const above = 6.2 + high(hint, 8.5, HALF) + 2.5;
  /** The height of the list on the first sheet in each size that has room for its lines. */
  const listed = new Map<TextSize, number>(
    SIZES.flatMap(({ size, most, points, wide, columns, gap }) => {
      const lines = texts.map((text) => linesOf(text, points, wide));
      const all = lines.reduce((sum, count) => sum + count, 0);
      return all <= most
        ? [
            [
              size,
              (texts.length * gap + all * points * PT * TEXT_LEADING) / columns,
            ] as const,
          ]
        : [];
    }),
  );
  /** What the pictures have of the first sheet with these on it. */
  const left = ({ size, noteBelow }: Room) => {
    const list = listed.get(size) ?? NEXT;
    const under = note === "" ? 0 : noteBelow ? NEXT : 9 + high(note, 10, 170);
    return (
      HIGH - topOf(written) - 5 - Math.max(above + list, beside) - under - BELOW
    );
  };
  // In smaller letters they may still stay. Else the texts go first, as a list of names is
  // easy to check on a sheet of its own; what needn't go stays beside the pictures.
  const sizes: readonly TextSize[] = [
    ...listed.keys(),
    ...(texts.length > 0 ? (["many"] as const) : []),
  ];
  const rooms = (note === "" ? [false] : [false, true]).flatMap((noteBelow) =>
    sizes.map((size): Room => ({ size, noteBelow })),
  );
  return (
    rooms.find((room) => left(room) >= LEAST_PICTURES) ??
    rooms.reduce((best, room) => (left(room) > left(best) ? room : best))
  );
}
