/**
 * How a list of names stands that the picture model draws into a design, each name by
 * itself: which it drew before, which it draws now, which need a look and which failed;
 * and what the rest takes before it starts, in pictures, in time and in money. All of it
 * is read off the names that are drawn (drawn-names.ts) and off what runs, so that a list
 * goes on where it stopped, also after a start of the app. Plain values and functions,
 * for the window, the chat and the agent.
 */
import { type NameFamily, outlineOfName } from "./document/drawn-names.ts";
import type { Id } from "./document/model.ts";
import type {
  CountedName,
  NameList,
  SkippedRow,
} from "./document/name-list.ts";
import type { Text } from "./i18n.ts";
import { estimateOf, formatDollars, paidModel } from "./picture-models.ts";
import { pictureWhy } from "./picture-why.ts";
import type { PictureModel } from "./settings.ts";

/** The design of a list: objects of the drawing, or a template of the library by its id. */
export type NameSource =
  | { readonly ids: readonly Id[] }
  | {
      readonly template: string;
      /** What its other fields say in each piece, such as a date. */
      readonly values?: Readonly<Record<string, string>>;
    };

/** How a name stands: not drawn yet, waiting for its turn, being drawn, drawn, drawn in more pieces than the design, or failed. */
export type NameState =
  "new" | "waiting" | "drawing" | "done" | "look" | "failed";

/** A name of the list as the sheet shows it. */
export interface NameTile extends CountedName {
  readonly state: NameState;
  /** The outline of the design with the name, where it is drawn. */
  readonly d?: string;
  /** How many pieces the design falls into with it, where they are more than before. */
  readonly pieces?: number;
  /** How many drafts there are of it, and which one is taken, counted from 1. */
  readonly drafts: number;
  readonly draft: number;
  /** Why it wasn't drawn. */
  readonly why?: string;
  /** The user leaves it out of the plates. */
  readonly out?: true;
  /** The name that the design has already, which nothing draws. */
  readonly own?: true;
}

/** What a list takes without the names left out: its pieces, the names that aren't drawn yet, their pictures and about how long. */
export interface NamePlan {
  readonly pieces: number;
  readonly names: number;
  /** The names that are still to be drawn, in the order of the list. */
  readonly fresh: readonly string[];
  readonly pictures: number;
  readonly seconds: number;
}

/** What draws the names of a design now. */
export interface NameRun {
  /** The job of the pictures, by which it is cancelled. */
  readonly job: string;
  readonly waiting: readonly string[];
  readonly drawing: string | null;
}

/** Why a list stopped before its last name, and when it can go on, where that is known. */
export interface NameStop {
  readonly why: string;
  readonly resets: number | null;
}

/** How the names of a design ended that weren't drawn, and why the list stopped. */
export interface NameEnd {
  readonly failed: ReadonlyMap<string, string>;
  readonly stopped: NameStop | null;
}

/** What came of a list once it ended: the names drawn and those that failed, how many are left, and why it stopped. */
export interface NamesEnded {
  readonly family: string;
  readonly job: string;
  readonly drawn: readonly string[];
  /** Those of the names drawn whose design falls into more pieces than before. */
  readonly loose: readonly string[];
  readonly failed: readonly string[];
  readonly left: number;
  readonly stopped: NameStop | null;
  readonly cancelled: boolean;
  readonly cost?: number;
}

/** All that the sheet and the agent see of a list. */
export interface NameLook {
  /** The name that the design has. */
  readonly base: string;
  /** The placeholders of its texts, which the columns of a table fill. */
  readonly fields: readonly string[];
  readonly tiles: readonly NameTile[];
  readonly plan: NamePlan;
  readonly skipped: readonly SkippedRow[];
  readonly tooMany: boolean;
  /** The list as it was typed or read, and how many of each row. */
  readonly rows: string;
  readonly each: number;
  /** More of each row were asked for than a series makes. */
  readonly cut?: true;
  readonly run: NameRun | null;
  readonly stopped: NameStop | null;
}

/** How long a name takes in seconds, as measured with ChatGPT, until one was drawn into the design. */
export const NAME_SECONDS = 55;

/** How many pictures a name is drawn in unless the user takes one. */
export const NAME_DRAFTS = 2;

/** How many names a word of the chat says before it counts the rest. */
const SAID_NAMES = 6;

/** How many of the names drawn last say how long the next takes. */
const RECENT = 6;

/** About how long a name of a design takes, in seconds: as those drawn last took. */
export function secondsEach({ names }: Pick<NameFamily, "names">): number {
  const took = names
    .flatMap((name) => (name.seconds === undefined ? [] : [name.seconds]))
    .slice(-RECENT);
  return took.length === 0
    ? NAME_SECONDS
    : took.reduce((sum, each) => sum + each, 0) / took.length;
}

/** How the names of a list stand in a design, and what the rest takes with so many drafts each. */
export function nameLook(
  family: NameFamily,
  list: NameList,
  fields: readonly string[],
  drafts: number,
  run: NameRun | null,
  end: NameEnd | null,
): NameLook {
  const { base } = family;
  const { rows, each, out } = family.list;
  const tiles = list.names.map((name): NameTile => {
    const { text } = name;
    const outline = outlineOfName(family, text);
    const drawn = family.names.find((each) => each.text === text);
    const loose = outline !== null && outline.pieces > (base.pieces ?? 1);
    const why = end?.failed.get(text);
    const state =
      run?.drawing === text
        ? "drawing"
        : run?.waiting.includes(text)
          ? "waiting"
          : why !== undefined
            ? "failed"
            : outline
              ? loose
                ? "look"
                : "done"
              : "new";
    return {
      ...name,
      state,
      ...(outline ? { d: outline.d } : {}),
      ...(loose ? { pieces: outline.pieces } : {}),
      drafts: drawn?.drafts.length ?? 0,
      draft: (drawn?.chosen ?? 0) + 1,
      ...(state === "failed" ? { why: why as string } : {}),
      ...(out.includes(text) ? { out: true as const } : {}),
      ...(text === base.text && !drawn ? { own: true as const } : {}),
    };
  });
  const wanted = tiles.filter((tile) => !tile.out);
  const fresh = wanted
    .filter((tile) => tile.d === undefined)
    .map((tile) => tile.text);
  return {
    base: base.text,
    fields,
    tiles,
    plan: {
      pieces: wanted.reduce((sum, tile) => sum + tile.count, 0),
      names: wanted.length,
      fresh,
      pictures: fresh.length * drafts,
      seconds: fresh.length * secondsEach(family),
    },
    skipped: list.skipped,
    tooMany: list.tooMany,
    rows,
    each,
    run,
    stopped: run ? null : (end?.stopped ?? null),
  };
}

/** A time as a plan says it: under a minute and a half in seconds, to the next ten, else in minutes. */
export function aboutTime(seconds: number, text: Text): string {
  return seconds <= 90
    ? text("names.seconds", {
        count: Math.max(10, Math.ceil(seconds / 10) * 10),
      })
    : text("names.minutes", { count: Math.ceil(seconds / 60) });
}

/** What the names that are still to be drawn take, as the sheet and the tools say it. */
export interface NameTakes {
  readonly names: number;
  readonly pictures: number;
  readonly seconds: number;
  /** Whether a key of the user pays for them, not the plan. */
  readonly paid?: true;
  /** What they cost in US dollars, where the provider prices a picture. */
  readonly estimate?: number;
}

/** What the names of a plan take with a picture model. */
export function nameTakes(plan: NamePlan, model: PictureModel): NameTakes {
  const { fresh, pictures, seconds } = plan;
  const estimate = estimateOf(model, pictures);
  return {
    names: fresh.length,
    pictures,
    seconds: Math.round(seconds),
    ...(paidModel(model) ? { paid: true as const } : {}),
    ...(estimate === undefined ? {} : { estimate }),
  };
}

/**
 * What a list of so many names takes before it starts, in words: how many are new, their
 * pictures of the plan or what they cost with an own key, about how long, and that those
 * drawn before cost nothing.
 */
export function nameTakesText(
  count: number,
  { names, pictures, seconds, paid, estimate }: NameTakes,
  text: Text,
): string {
  if (names === 0) {
    return text("names.planNone", { count });
  }
  const words = { count: names, pictures, time: aboutTime(seconds, text) };
  const takes =
    estimate !== undefined
      ? text("names.planCost", {
          ...words,
          cost: formatDollars(text, estimate),
        })
      : text(paid ? "names.planKey" : "names.planPlan", words);
  const known = count - names;
  return known === 0
    ? takes
    : `${takes} ${text("names.planKnown", { count: known })}`;
}

/** What is asked of a list: its design, its rows, the kept ones unless given, how many of each row, and the drafts of each name. */
export interface NameAsk {
  readonly source: NameSource;
  readonly rows?: string | undefined;
  readonly each?: number | undefined;
  readonly drafts: number;
  /** The rows are those of the sheet, where the user edits the list that the design has. */
  readonly edits?: true;
}

/** What the user does with a name of the list: another draft, left out, or taken in again. */
export const NAME_ACTS = ["next", "out", "in"] as const;
export type NameAct = (typeof NAME_ACTS)[number];

/** What the window asks of a list, checked, as nothing of it is trusted; null for no such thing. */
export function nameAskFrom(raw: unknown): NameAsk | null {
  const { source, rows, each, drafts } = (raw ?? {}) as Record<string, unknown>;
  const { ids, template, values } = (source ?? {}) as Record<string, unknown>;
  const design: NameSource | null = Array.isArray(ids)
    ? { ids: ids.filter((id) => typeof id === "string") }
    : typeof template === "string"
      ? {
          template,
          values: Object.fromEntries(
            Object.entries(values ?? {}).filter(
              (pair): pair is [string, string] => typeof pair[1] === "string",
            ),
          ),
        }
      : null;
  return (
    design && {
      source: design,
      ...(typeof rows === "string" ? { rows } : {}),
      ...(typeof each === "number" ? { each } : {}),
      drafts: drafts === 1 ? 1 : NAME_DRAFTS,
      edits: true,
    }
  );
}

/** Names in a sentence, the first few of them. */
function saidNames(names: readonly string[], text: Text): string {
  const shown = names.slice(0, SAID_NAMES).map((name) => `“${name}”`);
  const more = names.length - shown.length;
  return [
    shown.join(", "),
    ...(more > 0 ? [text("series.more", { count: more })] : []),
  ].join(" ");
}

/**
 * The word of the chat once a list ended: how many names are there and what to do with
 * them, those that need a look or failed, why it stopped, what is left, and what it cost.
 */
export function namesEndedText(
  end: NamesEnded,
  text: Text,
  month: { readonly spent: number; readonly budget: number | null },
): string {
  const { drawn, loose, failed, left, stopped, cancelled, cost } = end;
  const spent = formatDollars(text, month.spent);
  return [
    ...(cancelled ? [text("names.chatCancelled")] : []),
    ...(stopped
      ? [text("names.chatStopped", { why: pictureWhy(stopped.why, text) })]
      : []),
    ...(drawn.length > 0
      ? [
          text("names.chatDrawn", { count: drawn.length }),
          text("names.chatNext", { count: drawn.length }),
        ]
      : []),
    ...(loose.length > 0
      ? [text("names.chatLoose", { names: saidNames(loose, text) })]
      : []),
    ...(failed.length > 0
      ? [text("names.chatFailed", { names: saidNames(failed, text) })]
      : []),
    ...(left > 0 ? [text("names.chatLeft", { count: left })] : []),
    ...(cost === undefined
      ? []
      : [
          month.budget === null
            ? text("chat.pictureCost", {
                cost: formatDollars(text, cost),
                spent,
              })
            : text("chat.pictureCostBudget", {
                cost: formatDollars(text, cost),
                spent,
                budget: formatDollars(text, month.budget),
              }),
        ]),
  ].join(" ");
}

/** How many of the pieces of a list are ready to be laid out: drawn, and not left out. */
export function readyNames(look: NameLook): {
  readonly names: number;
  readonly pieces: number;
  /** The names that are neither ready nor left out. */
  readonly missing: number;
} {
  const wanted = look.tiles.filter((tile) => !tile.out);
  const ready = wanted.filter((tile) => tile.d !== undefined);
  return {
    names: ready.length,
    pieces: ready.reduce((sum, tile) => sum + tile.count, 0),
    missing: wanted.length - ready.length,
  };
}
