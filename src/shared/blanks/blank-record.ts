/**
 * The blanks of the user's shelf: what is bought ready to be decorated, such as a tumbler,
 * a slate, a block of crystal or an acrylic light, kept once with its measures, where it
 * takes print, the machines that take it, its material and what it costs, then taken for a
 * drawing with one click (use-blank.ts). Sheets that parts are cut from are no blanks but
 * stock. What a file or a call gives is taken leniently: a detail that is wrong goes, and a
 * blank without its measures is none. Plain functions, so that the window, the chat and the
 * computers that share the library know the same blanks.
 */
import type { Point } from "../document/bed.ts";
import {
  CRYSTAL_DEFAULTS,
  CRYSTAL_MACHINE,
  CRYSTAL_RANGES,
  crystalArtboard,
  crystalProblem,
} from "../document/crystal.ts";
import {
  cupArtboard,
  cupProblem,
  isRotary,
  ROTARY,
  unrolledWidth,
  X1_DIAMETERS,
  X1_ROTARY,
} from "../document/cup.ts";
import {
  BLANK_KINDS,
  type BlankKind,
  type BlankShape,
  type DocumentBlank,
  MAX_BLANK_NAME,
  MAX_BLANK_PRICE,
  MAX_BLANK_SIDE,
  MAX_BLANK_THICKNESS,
  shapeProblem,
} from "../document/document-blank.ts";
import { MACHINES } from "../document/machines.ts";
import {
  type Artboard,
  type Crystal,
  type Cup,
  type DocumentMaterial,
  documentMaterialProblem,
} from "../document/model.ts";
import { type Bounds, boundsOf } from "../document/region.ts";
import { formatNumber, type Locale, textOf } from "../i18n.ts";
import { webLink } from "../web-address.ts";

/** How far from each edge of the blank it takes no print, in mm. */
export interface BlankMargins {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

/** A blank as the shelf keeps it. */
export interface BlankRecord {
  readonly id: string;
  readonly name: string;
  readonly kind: BlankKind;
  /** Its front in mm: of a cup its surface unrolled, as wide as it is round and as high as its wall. */
  readonly width: number;
  readonly height: number;
  /** How thick what lies flat is, in mm. */
  readonly thickness?: number | undefined;
  /** The radius of the corners of what lies flat, in mm; half its shorter side for a round one. */
  readonly corner?: number | undefined;
  /** The outline of what lies flat and is no rectangle, in mm from the corner of its box. */
  readonly outline?: BlankShape | undefined;
  /** The diameters and the handle of a cup. */
  readonly cup?: Cup | undefined;
  /** The depth and the shape of a block of crystal, and its points. */
  readonly crystal?: Crystal | undefined;
  /** Where it takes print: within these margins, or within an outline of its own; all of it without. */
  readonly margins?: BlankMargins | undefined;
  readonly area?: BlankShape | undefined;
  /** The machines that take it, by their ids, the one that it is made on by itself first. */
  readonly machines: readonly string[];
  /** Its material in the library, whose values the layers take. */
  readonly material?: DocumentMaterial | undefined;
  /** What one costs to buy, in the currency of the settings. */
  readonly price?: number | undefined;
  readonly supplier?: string | undefined;
  /** Its number in the catalog of the supplier. */
  readonly article?: string | undefined;
  /** Where to buy it again, an address of the public web, which only a click opens. */
  readonly link?: string | undefined;
  readonly note?: string | undefined;
  /** A small photo of it, as a data URL of JPEG or PNG. */
  readonly photo?: string | undefined;
}

/** The machines that take each kind of blank, the usual one first. */
export const BLANK_MACHINES: Readonly<Record<BlankKind, readonly string[]>> = {
  cup: [ROTARY, X1_ROTARY],
  crystal: [CRYSTAL_MACHINE],
  flat: ["o1", "x1", "o1-small", "c1"],
  light: ["x1", "o1", "o1-small"],
  picture: ["o1", "x1", "o1-small"],
};

/** The most characters of the supplier, of the number and of the note of a blank. */
export const MAX_BLANK_WORDS = 80;
export const MAX_BLANK_NOTE = 500;

/** The most characters of the photo of a blank, which each computer that shares the library copies. */
export const MAX_BLANK_PHOTO = 80_000;

const PHOTO = /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/]+=*$/;

/** Whether what a blank is made of lies flat on the bed or the board. */
export function liesFlat(kind: BlankKind): boolean {
  return kind !== "cup" && kind !== "crystal";
}

const hundredth = (value: number) => Math.round(value * 100) / 100;

const within = (value: unknown, least: number, most: number): value is number =>
  typeof value === "number" && value >= least && value <= most;

/** A text of a blank without the white space round it, cut to the most that it may have; none where it says nothing. */
function wordsFrom(raw: unknown, most: number): string | undefined {
  const words = typeof raw === "string" ? raw.trim().slice(0, most).trim() : "";
  return words || undefined;
}

/** An outline to a hundredth of a mm; none where it is wrong. */
export function shapeFrom(raw: unknown): BlankShape | undefined {
  return raw === undefined || raw === null || shapeProblem(raw)
    ? undefined
    : (raw as BlankShape).map((loop) =>
        loop.map(([x, y]): Point => [hundredth(x), hundredth(y)]),
      );
}

/** Where a blank of a size takes print, by an outline of its own; none for one that reaches beyond it. */
function areaFrom(
  raw: unknown,
  width: number,
  height: number,
): BlankShape | undefined {
  const area = shapeFrom(raw);
  const box = area && (boundsOf(area) as Bounds);
  return box &&
    box.x > -1 &&
    box.y > -1 &&
    box.x + box.width < width + 1 &&
    box.y + box.height < height + 1
    ? area
    : undefined;
}

/** The margins of a blank of a size; none where they are wrong, leave nothing, or are none. */
function marginsFrom(
  raw: unknown,
  width: number,
  height: number,
): BlankMargins | undefined {
  const given = (raw ?? {}) as Record<string, unknown>;
  const side = (key: keyof BlankMargins) =>
    within(given[key], 0, MAX_BLANK_SIDE) ? hundredth(given[key]) : 0;
  const margins = {
    top: side("top"),
    right: side("right"),
    bottom: side("bottom"),
    left: side("left"),
  };
  const { top, right, bottom, left } = margins;
  return top + right + bottom + left === 0 ||
    left + right >= width ||
    top + bottom >= height
    ? undefined
    : margins;
}

/** The measures of a blank by its kind; null where one is missing or wrong. */
function measuresFrom(
  kind: BlankKind,
  raw: Record<string, unknown>,
): Pick<
  BlankRecord,
  "width" | "height" | "thickness" | "corner" | "outline" | "cup" | "crystal"
> | null {
  const { height } = raw;
  if (!within(height, 1, MAX_BLANK_SIDE)) {
    return null;
  }
  if (kind === "cup") {
    const given = (raw.cup ?? {}) as Partial<Cup>;
    const asked = { ...given, handle: given.handle ?? 0 } as Cup;
    if (cupProblem(asked)) {
      return null;
    }
    // Rounded first, so that the width is that of the cup which is kept.
    const cup = {
      ...asked,
      top: hundredth(asked.top),
      bottom: hundredth(asked.bottom),
    };
    return {
      width: unrolledWidth(cup),
      height: hundredth(height),
      cup: {
        top: cup.top,
        bottom: cup.bottom,
        handle: cup.handle,
        ...(cup.grip ? { grip: cup.grip } : {}),
        ...(cup.motorEnd ? { motorEnd: cup.motorEnd } : {}),
      },
    };
  }
  const { width } = raw;
  if (!within(width, 1, MAX_BLANK_SIDE)) {
    return null;
  }
  const size = { width: hundredth(width), height: hundredth(height) };
  if (kind === "crystal") {
    const crystal = {
      ...CRYSTAL_DEFAULTS,
      ...((raw.crystal ?? {}) as object),
    } as Crystal;
    const [low, high] = CRYSTAL_RANGES.side;
    return crystalProblem(crystal) ||
      !(within(width, low, high) && within(height, low, high))
      ? null
      : {
          ...size,
          crystal: crystalArtboard(width, height, crystal).crystal as Crystal,
        };
  }
  const outline = shapeFrom(raw.outline);
  const corner = within(raw.corner, 0.01, MAX_BLANK_SIDE)
    ? hundredth(Math.min(raw.corner, width / 2, height / 2))
    : undefined;
  return {
    ...size,
    ...(within(raw.thickness, 0.01, MAX_BLANK_THICKNESS)
      ? { thickness: hundredth(raw.thickness) }
      : {}),
    ...(outline ? { outline } : corner ? { corner } : {}),
  };
}

/** Whether a machine takes a blank: one of its kind, or of the user's own for what lies flat. */
export function takesBlank(machine: string, kind: BlankKind): boolean {
  return (
    BLANK_MACHINES[kind].includes(machine) ||
    (liesFlat(kind) && /^own-[a-z0-9-]{1,60}$/.test(machine))
  );
}

/**
 * The machines that a blank goes on where none are named: those of its kind whose working
 * area holds it, either way round, and of its cup those that hold it; the usual one alone
 * where none does.
 */
export function machinesFor(
  blank: Pick<BlankRecord, "kind" | "width" | "height" | "cup">,
): string[] {
  const fitting = BLANK_MACHINES[blank.kind].filter((id) => {
    if (id === X1_ROTARY) {
      const { top, bottom } = blank.cup as Cup;
      return [top, bottom].every((each) => within(each, ...X1_DIAMETERS));
    }
    const machine = MACHINES.find((each) => each.id === id);
    if (!(machine && liesFlat(blank.kind))) {
      return true;
    }
    const [long, short] = [
      Math.max(blank.width, blank.height),
      Math.min(blank.width, blank.height),
    ];
    return (
      long <= Math.max(machine.width, machine.height) &&
      short <= Math.min(machine.width, machine.height)
    );
  });
  return fitting.length > 0 ? fitting : BLANK_MACHINES[blank.kind].slice(0, 1);
}

/**
 * A blank as a file, a call or the window gives it, its wrong details left out; null where
 * its id, its name, its kind or one of its measures is wrong or missing.
 */
export function blankFrom(raw: unknown): BlankRecord | null {
  const given = (raw ?? {}) as Record<string, unknown>;
  const { id, kind } = given;
  const name = wordsFrom(given.name, MAX_BLANK_NAME);
  if (
    typeof id !== "string" ||
    !/^[\w-]{1,80}$/.test(id) ||
    !name ||
    !(BLANK_KINDS as readonly unknown[]).includes(kind)
  ) {
    return null;
  }
  const of = kind as BlankKind;
  const measures = measuresFrom(of, given);
  if (!measures) {
    return null;
  }
  // Inside a crystal, the margin of its block says where the laser works.
  const area =
    of === "crystal"
      ? undefined
      : areaFrom(given.area, measures.width, measures.height);
  const margins =
    area || of === "crystal"
      ? undefined
      : marginsFrom(given.margins, measures.width, measures.height);
  const machines = [
    ...new Set(
      (Array.isArray(given.machines) ? given.machines : []).filter(
        (each): each is string =>
          typeof each === "string" && takesBlank(each, of),
      ),
    ),
  ];
  const material = given.material as DocumentMaterial | undefined;
  const words = {
    supplier: wordsFrom(given.supplier, MAX_BLANK_WORDS),
    article: wordsFrom(given.article, MAX_BLANK_WORDS),
    link: webLink(given.link)?.address,
    note: wordsFrom(given.note, MAX_BLANK_NOTE),
    photo:
      typeof given.photo === "string" &&
      given.photo.length <= MAX_BLANK_PHOTO &&
      PHOTO.test(given.photo)
        ? given.photo
        : undefined,
  };
  return {
    id,
    name,
    kind: of,
    ...measures,
    ...(margins ? { margins } : {}),
    ...(area ? { area } : {}),
    machines:
      machines.length > 0 ? machines : machinesFor({ kind: of, ...measures }),
    ...(material && !documentMaterialProblem(material)
      ? { material: { id: material.id, name: material.name.trim() } }
      : {}),
    ...(within(given.price, 0.01, MAX_BLANK_PRICE)
      ? { price: hundredth(given.price) }
      : {}),
    ...Object.fromEntries(
      Object.entries(words).filter(([, value]) => value !== undefined),
    ),
  };
}

/** How far a side of a round corner drawn as an outline stays from the corner itself, in mm. */
const ROUND_ERROR = 0.02;

/** A rectangle with round corners as an outline, from its left top corner; one of four points for square ones. */
export function roundedShape(
  x: number,
  y: number,
  width: number,
  height: number,
  corner: number,
): BlankShape {
  const radius = Math.min(Math.max(corner, 0), width / 2, height / 2);
  if (radius === 0) {
    return [
      [
        [x, y],
        [x + width, y],
        [x + width, y + height],
        [x, y + height],
      ],
    ];
  }
  // So many sides to a quarter of a turn that none cuts off more of it than that.
  const sides = Math.max(
    2,
    Math.ceil(
      Math.PI / 4 / Math.acos(1 - Math.min(ROUND_ERROR, radius / 2) / radius),
    ),
  );
  // The middle of each corner and where its quarter begins, clockwise from the left top.
  const corners = [
    [x + radius, y + radius, Math.PI],
    [x + width - radius, y + radius, 1.5 * Math.PI],
    [x + width - radius, y + height - radius, 0],
    [x + radius, y + height - radius, 0.5 * Math.PI],
  ] as const;
  return [
    corners.flatMap(([across, down, from]) =>
      Array.from({ length: sides + 1 }, (_, at): Point => {
        const turn = from + (at / sides) * (Math.PI / 2);
        return [
          hundredth(across + radius * Math.cos(turn)),
          hundredth(down + radius * Math.sin(turn)),
        ];
      }),
    ),
  ];
}

/** The outline of a blank on its artboard; null for one that is the whole artboard, and for a crystal, whose block the drawing knows. */
export function blankOutline(blank: BlankRecord): BlankShape | null {
  const { width, height, corner, outline } = blank;
  return outline ?? (corner ? roundedShape(0, 0, width, height, corner) : null);
}

/**
 * Where a blank takes print, on its artboard: its own outline of it, or within its margins,
 * whose corners go round with the blank's; null where all of it does.
 */
export function blankArea(blank: BlankRecord): BlankShape | null {
  const { width, height, corner = 0, margins, area } = blank;
  if (area || !margins) {
    return area ?? null;
  }
  const { top, right, bottom, left } = margins;
  return roundedShape(
    left,
    top,
    width - left - right,
    height - top - bottom,
    corner - Math.min(top, right, bottom, left),
  );
}

/** What a document keeps of a blank that it is for. */
export function documentBlank(blank: BlankRecord): DocumentBlank {
  const { id, name, kind, width, height, thickness, price } = blank;
  const [outline, area] = [blankOutline(blank), blankArea(blank)];
  return {
    id,
    name,
    kind,
    width,
    height,
    ...(thickness ? { thickness } : {}),
    ...(outline ? { outline } : {}),
    ...(area ? { area } : {}),
    ...(price ? { price } : {}),
  };
}

/** The artboard that a blank takes on one of its machines. */
export function blankArtboard(blank: BlankRecord, machine: string): Artboard {
  const { width, height, cup, crystal } = blank;
  if (cup) {
    return cupArtboard(cup, height, isRotary(machine) ? machine : ROTARY);
  }
  return crystal
    ? crystalArtboard(width, height, crystal)
    : { width, height, machine };
}

/** The measures of a blank as one line, such as "Ø 85/60 × 110 mm" or "100 × 100 × 5 mm". */
export function blankSize(blank: BlankRecord, locale: Locale): string {
  const mm = (value: number) => formatNumber(locale, value);
  const { width, height, thickness, corner, cup, crystal } = blank;
  if (cup) {
    const across =
      cup.top === cup.bottom ? mm(cup.top) : `${mm(cup.top)}/${mm(cup.bottom)}`;
    return `Ø ${across} × ${mm(height)} mm`;
  }
  const deep = crystal?.depth ?? thickness;
  const round = width === height && corner === hundredth(width / 2);
  return `${round ? `Ø ${mm(width)}` : `${mm(width)} × ${mm(height)}`}${deep ? ` × ${mm(deep)}` : ""} mm`;
}

/** A name as names are compared: small, with single spaces, and a number apart from its unit or not. */
const plain = (name: string) =>
  name
    .toLowerCase()
    .replace(/(\d)\s+(?=(?:ml|cl|l|mm|cm)\b)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();

/**
 * The one of some things with names that a name means: the one of that name, whatever its
 * capitals, else the only one whose name has all of its words; null where none or several
 * may be meant.
 */
export function namedOne<
  T extends { readonly id: string; readonly name: string },
>(things: readonly T[], name: string): T | null {
  const wanted = plain(name);
  if (!wanted) {
    return null;
  }
  const exact = things.filter(
    (each) => each.id === name || plain(each.name) === wanted,
  );
  const words = wanted.split(" ");
  const [only, ...more] =
    exact.length > 0
      ? exact
      : things.filter((each) => {
          // A number also without its unit: "Weinglas 350".
          const own = plain(each.name)
            .split(" ")
            .flatMap((word) => [word, word.replace(/(?<=\d)[a-z]+$/, "")]);
          return words.every((word) => own.includes(word));
        });
  return only && more.length === 0 ? only : null;
}

/** The blanks whose name, supplier, number, note or material has each word typed; all of them for nothing typed. */
export function blanksFound(
  blanks: readonly BlankRecord[],
  typed: string,
  locale: Locale,
): BlankRecord[] {
  const text = textOf(locale);
  const words = plain(typed).split(" ").filter(Boolean);
  return blanks.filter((blank) => {
    const all = plain(
      [
        blank.name,
        text(`blanks.kind.${blank.kind}`),
        blankSize(blank, locale),
        blank.material?.name,
        blank.supplier,
        blank.article,
        blank.note,
      ]
        .filter(Boolean)
        .join(" "),
    );
    return words.every((word) => all.includes(word));
  });
}

/** The blanks by their names, as a list shows them. */
export function byName<T extends { readonly name: string }>(
  things: readonly T[],
): T[] {
  return [...things].sort((one, other) =>
    one.name.localeCompare(other.name, "de", { numeric: true }),
  );
}
