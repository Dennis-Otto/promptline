/**
 * The names that the picture model drew into a design: for each its drafts, traced to
 * outlines, and the one that the user took. They belong to the outline of the design, so
 * that a name drawn once is there again for each list, each piece and each size of the
 * design, also for one of the pieces made of it (sameOutline). A series fills the design
 * with them (drawn-series.ts). Plain values and functions, for the window, the main
 * process, the worker of the nesting and the tests.
 */
import type { RegionShare } from "../region-edit.ts";
import {
  type Lettering,
  type LetteringBox,
  letteringBoxFrom,
  letteringProblem,
  letteringText,
  MAX_LETTERING,
} from "./lettering.ts";
import {
  LETTERING_FIELD,
  letteredPath,
  letteringPatch,
  letteringRoom,
  outlineBox,
  sharesOf,
} from "./lettering-edit.ts";
import { type Document, DocumentError, type Id, type Path } from "./model.ts";
import type { ObjectPatch } from "./operations.ts";
import { parsePath } from "./path-data.ts";
import type { Bounds } from "./region.ts";
import {
  MAX_SERIES,
  rowName,
  type SeriesOwn,
  type SeriesRow,
} from "./series.ts";

/** A draft of a name: the whole design with it as one outline, and in how many pieces. */
export interface NameDraft {
  readonly d: string;
  readonly pieces: number;
}

/** A name that was drawn: its drafts, oldest first, and the one that was taken. */
export interface DrawnName {
  readonly text: string;
  readonly drafts: readonly NameDraft[];
  readonly chosen: number;
  /** How long its pictures took, in seconds, for how long the next will. */
  readonly seconds?: number;
}

/** The design that the names were drawn into, as its outline was then. */
export interface NameBase {
  readonly d: string;
  readonly text: string;
  readonly area: RegionShare;
  /** The room of the name in the mm of the outline, which the outlines of the names share. */
  readonly room: LetteringBox;
  /** In how many pieces the design was, once a name was drawn into it. */
  readonly pieces?: number;
}

/** The list that the user made last for a design: its lines, how many of each, and the names left out. */
export interface KeptNames {
  readonly rows: string;
  readonly each: number;
  readonly out: readonly string[];
  /** Whether its pieces were laid onto the plates since, so that other lines are a list of its own. */
  readonly laid?: true;
}

/** A design with the names drawn into it. */
export interface NameFamily {
  readonly id: string;
  readonly base: NameBase;
  readonly names: readonly DrawnName[];
  readonly list: KeptNames;
}

/** The most drafts that a name keeps, the newest. */
export const MAX_NAME_DRAFTS = 8;

/** How far a point of an outline may lie from the same point of another, as a share of the outline. */
const SAME_SHARE = 1e-3;

/** The outline of a design with its name, as an object of the drawing or a template has it. */
export type LetteredOutline = Pick<Path, "d"> & {
  readonly lettering: Lettering;
};

/** The points and handles of an outline, one after the other. */
function pointsOf(d: string): (readonly [number, number])[] {
  return (parsePath(d) ?? []).flatMap((part) =>
    part.anchors.flatMap((anchor) => [
      anchor.at,
      anchor.in ?? anchor.at,
      anchor.out ?? anchor.at,
    ]),
  );
}

/** A word for how an outline is built, which it keeps in any size: its parts and points. */
export function outlineKey(d: string): string {
  const parts = parsePath(d) ?? [];
  return `${parts.length}:${parts.reduce((all, part) => all + part.anchors.length, 0)}`;
}

/** Whether two outlines are the same but for their place and their size, also stretched. */
export function sameOutline(one: string, other: string): boolean {
  if (one === other) {
    return true;
  }
  const [from, to] = [outlineBox(one), outlineBox(other)];
  const [points, others] = [pointsOf(one), pointsOf(other)];
  if (!from || !to || points.length !== others.length) {
    return false;
  }
  return points.every(([x, y], at) => {
    const [u, v] = others[at] as readonly [number, number];
    return (
      Math.abs((x - from.x) / from.width - (u - to.x) / to.width) <
        SAME_SHARE &&
      Math.abs((y - from.y) / from.height - (v - to.y) / to.height) < SAME_SHARE
    );
  });
}

/** Whether two rooms of a name are the same, in shares. */
function sameArea(one: RegionShare, other: RegionShare): boolean {
  return (["x", "y", "width", "height"] as const).every(
    (side) => Math.abs(one[side] - other[side]) < SAME_SHARE,
  );
}

/** The room of the name in a draft, as shares of the box of its outline. */
const draftArea = (base: NameBase, d: string): RegionShare =>
  sharesOf(base.room, outlineBox(d) as Bounds);

/** The outline of a family that a design has now: that of the design itself, or of a name drawn into it; null for another design. */
function outlineIn(
  { base, names }: NameFamily,
  { d, lettering }: LetteredOutline,
): Pick<NameBase, "d" | "text" | "area"> | null {
  const { area } = lettering;
  const text = letteringText(lettering.text);
  if (
    text === base.text &&
    sameArea(area, base.area) &&
    sameOutline(d, base.d)
  ) {
    return base;
  }
  const draft = names
    .filter((name) => name.text === text)
    .flatMap((name) => name.drafts)
    .find(
      (each) =>
        sameOutline(d, each.d) && sameArea(area, draftArea(base, each.d)),
    );
  return draft ? { d: draft.d, text, area: draftArea(base, draft.d) } : null;
}

/** Whether a design is the one of a family, or one of the pieces that were made of it. */
export function inFamily(family: NameFamily, design: LetteredOutline): boolean {
  return outlineIn(family, design) !== null;
}

/** A family for a design that has none: no name drawn yet, and an empty list. */
export function newFamily(
  id: string,
  { d, lettering }: LetteredOutline,
): NameFamily {
  const room = letteringRoom(d, lettering);
  if (!room) {
    throw new DocumentError(
      "The design is no closed outline any more, which alone can hold a name.",
    );
  }
  return {
    id,
    base: {
      d,
      text: letteringText(lettering.text),
      area: lettering.area,
      room,
    },
    names: [],
    list: { rows: "", each: 1, out: [] },
  };
}

/** The outline of a name in a family: that of the design for its own, else the draft taken; null for one not drawn yet. */
export function outlineOfName(
  { base, names }: NameFamily,
  text: string,
): NameDraft | null {
  const drawn = names.find((name) => name.text === text);
  return (
    drawn?.drafts[drawn.chosen] ??
    (text === base.text ? { d: base.d, pieces: base.pieces ?? 1 } : null)
  );
}

/**
 * A family with new drafts of a name, the best of them taken: the first in as few pieces
 * as any of them.
 */
export function withDrafts(
  family: NameFamily,
  text: string,
  drafts: readonly NameDraft[],
  seconds?: number,
): NameFamily {
  const before = family.names.find((name) => name.text === text);
  const best = drafts.reduce((first, each) =>
    each.pieces < first.pieces ? each : first,
  );
  const all = [...(before?.drafts ?? []), ...drafts].slice(-MAX_NAME_DRAFTS);
  const taken = seconds ?? before?.seconds;
  const drawn: DrawnName = {
    text,
    drafts: all,
    chosen: all.lastIndexOf(best),
    ...(taken === undefined ? {} : { seconds: taken }),
  };
  return {
    ...family,
    names: before
      ? family.names.map((name) => (name === before ? drawn : name))
      : [...family.names, drawn],
  };
}

/**
 * A family with the drafts of a name that was drawn by itself, not of a list: into the
 * design, or into a piece that was made of it, whose outline lies in other mm. `before` is
 * in how many pieces the design was.
 */
export function withName(
  family: NameFamily,
  { d, lettering }: LetteredOutline,
  drawn: {
    readonly text: string;
    readonly drafts: readonly NameDraft[];
    readonly before: number;
    readonly seconds: number;
  },
): NameFamily {
  const { base } = family;
  const { text, before, seconds } = drawn;
  // The piece may hold less than the whole room, as where its name is the widest part of
  // it and shorter than that of the design: its outline of the family has the same share.
  const own = outlineIn(family, { d, lettering });
  const area = letteringRoom(d, lettering);
  const drafts = drawn.drafts.flatMap((draft) => {
    const laid =
      own &&
      area &&
      letteringPatch(
        { d: own.d, name: "", lettering: own },
        { text, area },
        draft.d,
      );
    return laid ? [{ d: laid.d, pieces: draft.pieces }] : [];
  });
  return drafts.length === 0
    ? family
    : withDrafts(
        { ...family, base: { ...base, pieces: base.pieces ?? before } },
        text,
        drafts,
        seconds,
      );
}

/** A family with the next draft of a name taken; the family itself where it has no other. */
export function withNextDraft(family: NameFamily, text: string): NameFamily {
  return {
    ...family,
    names: family.names.map((name) =>
      name.text === text
        ? { ...name, chosen: (name.chosen + 1) % name.drafts.length }
        : name,
    ),
  };
}

const record = (raw: unknown) => (raw ?? {}) as Record<string, unknown>;

/** The drafts of a file, each checked. */
function draftsFrom(raw: unknown): NameDraft[] {
  return (Array.isArray(raw) ? raw : []).flatMap((each) => {
    const { d, pieces } = record(each);
    return typeof d === "string" && outlineBox(d) && Number.isInteger(pieces)
      ? [{ d, pieces: Math.max(1, pieces as number) }]
      : [];
  });
}

/** The names of a file, each checked, those without a draft left out. */
function namesFrom(raw: unknown): DrawnName[] {
  return (Array.isArray(raw) ? raw : []).flatMap((each) => {
    const { text: said, drafts: kept, chosen, seconds } = record(each);
    const drafts = draftsFrom(kept);
    const text = typeof said === "string" ? said.normalize("NFC") : "";
    return text === letteringText(text) &&
      text !== "" &&
      text.length <= MAX_LETTERING &&
      drafts.length > 0
      ? [
          {
            text,
            drafts,
            chosen:
              Number.isInteger(chosen) && drafts[chosen as number]
                ? (chosen as number)
                : 0,
            ...(typeof seconds === "number" && seconds > 0 ? { seconds } : {}),
          },
        ]
      : [];
  });
}

/** A list as the window or a file gives it, checked: what isn't right is as if it wasn't there. */
export function keptNamesFrom(raw: unknown): KeptNames {
  const { rows, each, out, laid } = record(raw);
  return {
    rows: typeof rows === "string" ? rows : "",
    each:
      typeof each === "number" && Number.isFinite(each)
        ? Math.min(MAX_SERIES, Math.max(1, Math.round(each)))
        : 1,
    out: (Array.isArray(out) ? out : []).filter(
      (name): name is string => typeof name === "string",
    ),
    ...(laid === true ? { laid } : {}),
  };
}

/** A family as a file keeps it, checked; null for one whose design isn't right. */
export function familyFrom(id: string, raw: unknown): NameFamily | null {
  const { base, names, list } = record(raw);
  const { d, text, area, room, pieces } = record(base);
  const box = letteringBoxFrom(room);
  if (
    typeof d !== "string" ||
    !outlineBox(d) ||
    letteringProblem({ text, area }) !== null ||
    !box
  ) {
    return null;
  }
  return {
    id,
    base: {
      d,
      text: letteringText(text as string),
      area: area as RegionShare,
      room: box,
      ...(Number.isInteger(pieces) ? { pieces: pieces as number } : {}),
    },
    names: namesFrom(names),
    list: keptNamesFrom(list),
  };
}

/** The outlines of the names of a series, and where in the design they go. */
export interface DrawnNames {
  /** The object of the design whose outline holds the name. */
  readonly id: Id;
  /** The room of the name in the mm of the outlines. */
  readonly room: LetteringBox;
  /** What of that room the design has now: less where its name is an edge of it and doesn't fill the room. */
  readonly now: LetteringBox;
  readonly outlines: readonly { readonly text: string; readonly d: string }[];
}

/** The outlines of a family for some names, or for all of them that are drawn, to lay over a design of it as it is now. */
export function drawnNames(
  family: NameFamily,
  design: LetteredOutline & { readonly id: Id },
  wanted?: readonly string[],
): DrawnNames {
  const own = outlineIn(family, design) ?? family.base;
  const texts = wanted ?? [
    ...new Set([family.base.text, ...family.names.map((name) => name.text)]),
  ];
  return {
    id: design.id,
    room: family.base.room,
    now: letteringRoom(own.d, own) as LetteringBox,
    outlines: texts.flatMap((text) => {
      const outline = outlineOfName(family, text);
      return outline ? [{ text, d: outline.d }] : [];
    }),
  };
}

/** The name that a row gives, tidied; empty where it gives none, which leaves the design as it is. */
const nameIn = (row: SeriesRow) => letteringText(row[LETTERING_FIELD] ?? "");

/** The names of rows that no outline is there for, each once. */
export function namesMissing(
  { outlines }: Pick<DrawnNames, "outlines">,
  rows: readonly SeriesRow[],
): string[] {
  const there = new Set(outlines.map((outline) => outline.text));
  return [...new Set(rows.map(nameIn))].filter(
    (name) => name !== "" && !there.has(name),
  );
}

/**
 * What the outline of a design becomes for a row of a series: the one that was drawn with
 * the name of the row, at the size that the design has now. A DocumentError for a name
 * that wasn't drawn.
 */
export function drawnPatch(
  document: Document,
  { id, room, now, outlines }: DrawnNames,
  row: SeriesRow,
): ObjectPatch {
  const text = nameIn(row);
  const outline = outlines.find((each) => each.text === text);
  const path = letteredPath(document, id);
  const patch =
    outline &&
    path &&
    letteringPatch(path, { text, area: now, whole: room }, outline.d);
  if (!patch) {
    throw new DocumentError(
      `The name “${text}” isn't drawn into the design yet.`,
    );
  }
  return patch;
}

/** How a series fills the outline of a design with the drawn names of its rows, each copy named as its name. */
export function drawnFill(document: Document, drawn: DrawnNames): SeriesOwn {
  return {
    change: (object, row) =>
      object.id === drawn.id && nameIn(row) !== ""
        ? drawnPatch(document, drawn, row)
        : null,
    name: (row, at) => nameIn(row) || rowName(row, at),
  };
}
