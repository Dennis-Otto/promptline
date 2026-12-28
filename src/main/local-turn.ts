/**
 * A message of the chat that Promptline answers here on the computer, without the agent
 * and its quota: one short, clear request about one picture, of the drawing or sent with
 * the message, such as "stell das frei", "mach daraus einen Vektor, 290 mm breit", "make
 * a depth map" or "lies den Text", to open the drawing in xTool Studio, to draw another
 * name in a design or a template of the user's, to picture the product for a shop or for
 * its customer (local-product.ts), to list the orders or to keep how a job came out,
 * which runs the tool that the agent would call, at once. A message that asks for more,
 * names something else or is unclear goes to the agent, as does one whose local tool
 * fails, with why.
 */

import type { ObjectReference } from "../shared/attachments.ts";
import type { BlankRecord } from "../shared/blanks/blank-record.ts";
import { freeName } from "../shared/document/copies.ts";
import { letterings } from "../shared/document/lettering-edit.ts";
import type { Document } from "../shared/document/model.ts";
import { type Template, templateFields } from "../shared/document/templates.ts";
import { MANY_SHAPES } from "../shared/document/vectorize.ts";
import { formatNumber, type Locale, textOf } from "../shared/i18n.ts";
import type { StockRecord, StockWords } from "../shared/stock/stock-record.ts";
import { blankAnswer } from "./local-blank.ts";
import { mirrorAnswer } from "./local-mirror.ts";
import { type DrawnAnswer, namesAnswer } from "./local-names.ts";
import { ordersAnswer } from "./local-orders.ts";
import { productAnswer } from "./local-product.ts";
import { resultAnswer } from "./local-results.ts";
import { stockAnswer } from "./local-stock.ts";
import { MOST_WORDS, POLITE, wordsOf, writtenName } from "./local-words.ts";
import { pickedPlace } from "./pictures.ts";

/**
 * What a message asks of the tools here: the tool, its input besides the picture, and
 * the picture that it works on: one of the drawing, or without an id the one that came
 * with the message, which is placed first; none where the tool takes none.
 */
export interface LocalRequest {
  readonly tool:
    | "remove_background"
    | "draw_as_lines"
    | "make_depth_map"
    | "vectorize_picture"
    | "add_3d_model"
    | "read_text"
    | "open_in_xtool"
    | "change_name"
    | "insert_template"
    | "draw_names"
    | "transform_objects"
    | "list_orders"
    | "mark_run"
    | "add_result"
    | "keep_values"
    | "render_product"
    | "make_approval_sheet"
    | "use_blank"
    | "list_blanks"
    | "list_stock"
    | "find_offcut";
  readonly input: Readonly<Record<string, unknown>>;
  readonly picture: { readonly id?: string; readonly name: string } | null;
  /** The blank of the user's that it takes, or all of them, for its answer. */
  readonly blanks?: readonly BlankRecord[];
  /** The user's stock with what its names go by, for its answer, and whether only what is to be bought again is asked for. */
  readonly stock?: {
    readonly records: readonly StockRecord[];
    readonly words: StockWords;
    readonly buying: boolean;
  };
  /** What it mirrors, by name, and how many objects of the plate stay as they are, for its answer. */
  readonly about?: { readonly names: readonly string[]; readonly left: number };
}

/** The input of the tool of a request, with its picture by its id in the drawing. */
export function localInput(
  { tool, input }: LocalRequest,
  id?: string,
): Readonly<Record<string, unknown>> {
  return id === undefined
    ? input
    : { [tool === "add_3d_model" ? "picture" : "id"]: id, ...input };
}

/**
 * How add_picture places a picture that came with the message, before its tool runs: in
 * the middle of the artboard, as large as the message says the drawing gets, else as the
 * button of the slideshow does, under its own name, with a number where that is taken.
 */
export function sentPlace(
  document: Document,
  file: string,
  bytes: Uint8Array,
  { input, picture }: LocalRequest,
): Readonly<Record<string, unknown>> {
  const { artboard } = document;
  const spot = pickedPlace(bytes, artboard);
  if (!spot) {
    throw new Error("The file is no picture that Promptline reads.");
  }
  const { width, height, diameter } = input as {
    width?: number;
    height?: number;
    diameter?: number;
  };
  const across =
    width ??
    diameter ??
    (height === undefined ? spot.width : (spot.width * height) / spot.height);
  const down = (across * spot.height) / spot.width;
  const { name } = picture as { name: string };
  const taken = [
    ...Object.values(document.objects),
    ...Object.values(document.groups ?? {}),
  ].some((each) => each.name === name);
  return {
    file,
    x: (artboard.width - across) / 2,
    y: (artboard.height - down) / 2,
    width: across,
    name: taken ? freeName(document, name) : name,
  };
}

/** The name of a picture sent with a message, from its file. */
export function sentName(file: string): string {
  return file.replace(/^.*[\\/]/, "").replace(/\.[^.]*$/, "") || file;
}

/**
 * Words that ask nothing of their own, which a request may have round it: politeness,
 * articles, pronouns of the picture, and the verbs that only say "do".
 */
const FILLERS = new Set([
  "bitte",
  "mal",
  "doch",
  "jetzt",
  "kannst",
  "könntest",
  "du",
  "mir",
  "das",
  "es",
  "den",
  "die",
  "der",
  "dem",
  "des",
  "ein",
  "eine",
  "einer",
  "einem",
  "einen",
  "dieses",
  "diesem",
  "diesen",
  "ihn",
  "sie",
  "daraus",
  "davon",
  "von",
  "vom",
  "aus",
  "in",
  "zu",
  "zur",
  "als",
  "hier",
  "bild",
  "bildes",
  "foto",
  "mach",
  "mache",
  "machen",
  "erstelle",
  "erstellen",
  "erzeuge",
  "erzeugen",
  "zeichne",
  "zeichnen",
  "wandle",
  "umwandeln",
  "verwandle",
  "um",
  "umformen",
  "forme",
  "mit",
  "bilder",
  "please",
  "can",
  "could",
  "you",
  "me",
  "now",
  "the",
  "a",
  "an",
  "it",
  "this",
  "that",
  "of",
  "from",
  "into",
  "as",
  "picture",
  "photo",
  "image",
  "make",
  "create",
  "draw",
  "turn",
  "convert",
  "to",
  "with",
  "at",
]);

/** What a drawing made of a picture is for, by the words that say so. */
const WORKS: Readonly<Record<string, "cut" | "engrave">> = {
  schneiden: "cut",
  ausschneiden: "cut",
  zuschneiden: "cut",
  cutting: "cut",
  gravieren: "engrave",
  gravur: "engrave",
  engraving: "engrave",
};

/** The words round what a drawing is for. */
const FOR = new Set(["zum", "für", "for"]);

/** A size in a message, such as "290 mm breit", "Breite 290 mm" or "29 cm in diameter". */
const SIZE =
  /(?:(breite|höhe|durchmesser|width|height|diameter)\s+(?:von\s+|of\s+)?)?(\d+(?:[.,]\d+)?)\s*(mm|cm)(?![\p{L}])(?:\s+(?:in\s+)?(breit|breite|wide|width|hoch|höhe|high|tall|height|durchmesser|diameter)(?![\p{L}]))?/giu;

/** What a size is of, by its word; across, where it has none. */
const SIZED: Readonly<Record<string, "height" | "diameter">> = {
  hoch: "height",
  höhe: "height",
  high: "height",
  tall: "height",
  height: "height",
  durchmesser: "diameter",
  diameter: "diameter",
};

/** The one size in a message, in mm, and the message without it; none where it has none, or several. */
function sizeIn(prompt: string): {
  rest: string;
  size: Readonly<Record<string, number>>;
} {
  const [found, second] = [...prompt.matchAll(SIZE)];
  if (!found || second) {
    return { rest: prompt, size: {} };
  }
  const [whole, before, amount, unit, after] = found;
  const mm =
    Number((amount as string).replace(",", ".")) *
    ((unit as string).toLowerCase() === "cm" ? 10 : 1);
  const of = SIZED[(before ?? after ?? "").toLowerCase()] ?? "width";
  return { rest: prompt.replace(whole, " "), size: { [of]: mm } };
}

/**
 * Requests that mean the picture only after one of these words: "draw it as lines"
 * asks for the picture as lines, "draw lines" for lines beside it.
 */
const ONLY_AFTER: Readonly<Record<string, readonly string[]>> = {
  lines: ["as", "in", "into"],
};

/** The requests, each as sets of the words that ask for it, in any order. */
const REQUESTS: readonly {
  readonly tool: LocalRequest["tool"];
  readonly input: Readonly<Record<string, unknown>>;
  readonly words: readonly (readonly string[])[];
}[] = [
  {
    tool: "remove_background",
    input: {},
    words: [
      ["hintergrund", "entfernen"],
      ["hintergrund", "entferne"],
      ["hintergrund", "weg"],
      ["hintergrund", "löschen"],
      ["hintergrund", "lösche"],
      ["hintergrund", "raus"],
      ["freistellen"],
      ["stell", "frei"],
      ["stelle", "frei"],
      ["remove", "background"],
      ["background", "away"],
      ["cut", "out"],
    ],
  },
  {
    tool: "draw_as_lines",
    input: {},
    words: [
      ["strichzeichnung"],
      ["linienzeichnung"],
      ["line", "drawing"],
      ["lines"],
    ],
  },
  {
    tool: "make_depth_map",
    input: {},
    words: [["tiefenkarte"], ["depth", "map"]],
  },
  {
    tool: "vectorize_picture",
    input: {},
    words: [
      ["vektorisieren"],
      ["vektorisiere"],
      ["vektor"],
      ["vektoren"],
      ["vektorgrafik"],
      ["vektorform"],
      ["svg"],
      ["nachzeichnen"],
      ["vectorize"],
      ["vectorise"],
      ["vector"],
      ["vectors"],
      ["trace"],
    ],
  },
  {
    tool: "open_in_xtool",
    input: {},
    words: [
      ["xtool", "studio", "öffnen"],
      ["xtool", "studio", "öffne"],
      ["xtool-studio", "öffnen"],
      ["xtool-studio", "öffne"],
      ["xtool", "öffnen"],
      ["xtool", "öffne"],
      ["xtool", "studio", "open"],
      ["xtool", "open"],
    ],
  },
  {
    tool: "add_3d_model",
    input: { method: "local" },
    words: [["3d"], ["3d", "modell"], ["3d", "model"], ["3d-modell"]],
  },
  {
    tool: "read_text",
    input: {},
    words: [
      ["text", "erkennen"],
      ["erkenne", "text"],
      ["text", "lesen"],
      ["lies", "text"],
      ["texterkennung"],
      ["was", "steht", "drauf"],
      ["was", "steht", "auf"],
      ["ocr"],
      ["read", "text"],
      ["recognize", "text"],
      ["what", "does", "say"],
    ],
  },
];

/** What the chat says of a picture that was made into a drawing here: its shapes, its size and what is exact. */
function vectorAnswer(locale: Locale, name: string, result: unknown): string {
  const text = textOf(locale);
  const mm = (value: number) =>
    formatNumber(locale, Math.round(value * 10) / 10);
  const { shapes, points, box, exact } = result as {
    shapes: number;
    points: number;
    box: { width: number; height: number };
    exact?: { circles: { diameter: number }[]; ring?: number };
  };
  const across = Math.max(
    0,
    ...(exact?.circles ?? []).map(({ diameter }) => diameter),
  );
  return [
    text("chat.localVector", { name }),
    `${text("vectorize.size", { shapes, points })} ${text("chat.localSize", {
      width: mm(box.width),
      height: mm(box.height),
    })}`,
    ...(exact
      ? [
          exact.ring !== undefined
            ? text("chat.localRing", {
                diameter: mm(across),
                ring: mm(exact.ring),
              })
            : text("chat.localExact"),
        ]
      : []),
    ...(shapes > MANY_SHAPES ? [text("chat.localManyShapes")] : []),
  ].join("\n\n");
}

/** What the chat says of a drawing that opened in xTool Studio, with what the check found before the start. */
function openedAnswer(locale: Locale, result: unknown): string {
  const text = textOf(locale);
  const { opened, tab, beforeStart, marks } = result as {
    opened: boolean;
    tab: string;
    beforeStart?: { errors: { objects: string }[] };
    marks?: string;
  };
  if (!opened) {
    return text("chat.localNotOpened");
  }
  const errors = beforeStart?.errors ?? [];
  return [
    text("chat.localOpened", { tab }),
    ...(marks ? [text("chat.localMarks")] : []),
    ...(errors.length > 0
      ? [
          text("chat.localBeforeStart", {
            count: errors.length,
            objects: [...new Set(errors.map((each) => each.objects))].join(
              ", ",
            ),
          }),
        ]
      : []),
  ].join("\n\n");
}

/**
 * What the chat says of a request that ran here: the text that Tesseract read, where it
 * read one, what became of a picture made into a drawing, and otherwise what was made,
 * with a word that more goes to the agent.
 */
export function localAnswer(
  locale: Locale,
  local: LocalRequest,
  result: unknown,
): string {
  if (local.tool === "open_in_xtool") {
    return openedAnswer(locale, result);
  }
  if (local.tool === "change_name" || local.tool === "insert_template") {
    return nameAnswer(locale, result);
  }
  if (local.tool === "draw_names") {
    return namesAnswer(locale, result as DrawnAnswer);
  }
  if (local.tool === "use_blank" || local.tool === "list_blanks") {
    return blankAnswer(locale, local);
  }
  if (local.tool === "list_stock" || local.tool === "find_offcut") {
    return stockAnswer(locale, local, result);
  }
  if (local.tool === "transform_objects") {
    return mirrorAnswer(
      locale,
      local.about as NonNullable<LocalRequest["about"]>,
    );
  }
  if (local.tool === "list_orders" || local.tool === "mark_run") {
    return ordersAnswer(locale, local, result);
  }
  if (local.tool === "add_result" || local.tool === "keep_values") {
    return resultAnswer(locale, result);
  }
  if (local.tool === "render_product" || local.tool === "make_approval_sheet") {
    return productAnswer(locale, local.tool, result);
  }
  const text = textOf(locale);
  const { name } = local.picture as { name: string };
  if (local.tool === "vectorize_picture") {
    return vectorAnswer(locale, name, result);
  }
  if (local.tool === "read_text") {
    const read = ((result ?? {}) as { text?: unknown }).text;
    return typeof read === "string" && read.trim() !== ""
      ? text("chat.localText", { name, text: read })
      : text("chat.localNoText", { name });
  }
  return text("chat.localDone", {
    what: text(`local.${local.tool}`, { name }),
  });
}

/** What the chat says of another name in a design: that it is drawn now, or that a draft of it is in the design. */
function nameAnswer(locale: Locale, result: unknown): string {
  const text = textOf(locale);
  const { names, job, name, drafts, pieces } = result as {
    names?: { name: string; drafts: number }[];
    job?: string;
    name: string;
    drafts: number;
    text: string;
    pieces: number;
  };
  const [drawn] = names ?? (job ? [{ name, drafts }] : []);
  return drawn
    ? text("chat.localNameStarts", { name: drawn.name, count: drawn.drafts })
    : [
        text("chat.nameDone", { name: (result as { text: string }).text }),
        ...(pieces > 1 ? [text("chat.namePieces", { count: pieces })] : []),
      ].join("\n\n");
}

/** What a tool here gives, or a refusal as soon as the signal ends it, however long it takes. */
export async function untilStopped<Result>(
  work: Promise<Result>,
  signal: AbortSignal,
): Promise<Result> {
  return Promise.race([
    work,
    new Promise<never>((_resolve, reject) => {
      const stop = () => reject(signal.reason);
      if (signal.aborted) {
        stop();
      }
      signal.addEventListener("abort", stop, { once: true });
    }),
  ]);
}

/**
 * What a message asks of the tools here, where it asks one thing of one picture: the
 * one that came with the message, by its name, else the picture that it names, else the
 * one picture that it points to, else the one picture of the drawing; or to open the
 * drawing in xTool Studio. Null where it asks for more, or for no picture, or the
 * picture is unclear, so that the agent answers it. A model of 3D only in a crystal.
 */
export function localRequestOf(
  prompt: string,
  document: Document,
  references: readonly ObjectReference[],
  sent: string | null = null,
): LocalRequest | null {
  const { rest, size } = sizeIn(prompt);
  const words = wordsOf(rest);
  if (words.length === 0 || words.length > MOST_WORDS) {
    return null;
  }
  const pictures = Object.values(document.objects).flatMap((object) =>
    object.kind === "image" ? [{ id: object.id, name: object.name }] : [],
  );
  // The words that ask, without those round them and the name of a picture.
  const named = pictures.filter((picture) => {
    const name = wordsOf(picture.name);
    return (
      name.length > 0 &&
      words.some((_, at) => name.every((word, of) => words[at + of] === word))
    );
  });
  const nameWords = new Set(named.flatMap((picture) => wordsOf(picture.name)));
  const asking = words.filter(
    (word) => !FILLERS.has(word) && !nameWords.has(word),
  );
  const keyOf = (asked: readonly string[]) =>
    [...new Set(asked)].sort().join(" ");
  // A drawing of a picture may say how large it gets, and what it is for.
  const works = [...new Set(asking.flatMap((word) => WORKS[word] ?? []))];
  const key = keyOf(
    works.length > 0
      ? asking.filter((word) => !(WORKS[word] || FOR.has(word)))
      : asking,
  );
  const request = REQUESTS.find((each) =>
    each.words.some((set) => keyOf(set) === key),
  );
  const after = ONLY_AFTER[key];
  if (!request || (after && !words.some((word) => after.includes(word)))) {
    return null;
  }
  const more = works.length + Object.keys(size).length;
  if (
    works.length > 1 ||
    (more > 0 && request.tool !== "vectorize_picture") ||
    (request.tool === "add_3d_model" && !document.artboard.crystal)
  ) {
    return null;
  }
  if (request.tool === "open_in_xtool") {
    // The plate that the window shows, or what the user points to alone.
    return sent === null
      ? {
          tool: request.tool,
          input:
            references.length > 0
              ? { ids: references.map(({ id }) => id) }
              : {},
          picture: null,
        }
      : null;
  }
  const input = {
    ...request.input,
    ...size,
    ...(works[0] ? { work: works[0] } : {}),
  };
  if (sent !== null) {
    // The text of a picture that isn't in the drawing the agent reads, which sees it.
    return named.length === 0 &&
      references.length === 0 &&
      request.tool !== "read_text"
      ? { tool: request.tool, input, picture: { name: sent } }
      : null;
  }
  const pointed = references.filter((reference) => reference.kind === "image");
  const picture =
    named.length === 1
      ? named[0]
      : named.length === 0 && pointed.length === 1
        ? pictures.find((each) => each.id === pointed[0]?.id)
        : named.length === 0 && pointed.length === 0 && pictures.length === 1
          ? pictures[0]
          : undefined;
  return picture ? { tool: request.tool, input, picture } : null;
}

/** A template of the user's as a message may name it: whether another name is all that it asks for. */
export interface NamedTemplate {
  readonly name: string;
  /** The one field that it has, a name within its outline; null for a template with others or none. */
  readonly field: string | null;
}

/** A template of the user's, by its fields: one with a name within an outline alone asks for that. */
export function namedTemplate(template: Template): NamedTemplate {
  const { texts, names, parameters } = templateFields(template.document);
  const [only = null, ...more] = names;
  return {
    name: template.name,
    field:
      only && texts.length + parameters.length + more.length === 0
        ? only.name
        : null,
  };
}

/** The name in a design, as a message calls it. */
const THE_NAME = String.raw`(?:(?:den|der|die|das|the)\s+)?(?:family\s+|last\s+|first\s+)?(?:familien|nach|vor)?namen?`;

/** Messages that ask for another name in the design of the drawing, such as "ändere den Namen in Muster". */
const NAME_ASKS: readonly RegExp[] = [
  new RegExp(
    String.raw`^${POLITE}(?:ändere?|aendere?|tausche?|ersetze?|wechs(?:le|el)|change|swap|replace|set)\s+${POLITE}${THE_NAME}\s+(?:in|zu|auf|durch|gegen|mit|to|into|for|with|by)\s+(?<name>.+)$`,
    "iu",
  ),
  new RegExp(
    String.raw`^${POLITE}(?:mit|with)\s+(?:dem\s+|the\s+)?(?:familien|nach|vor)?namen?\s+(?<name>.+)$`,
    "iu",
  ),
];

/** What a message says of the name it already has: "ändere den Namen in Großbuchstaben", "… in Rot". */
const NO_OTHER_NAME = new Set(
  "groß klein größer kleiner bild picture arial helvetica großbuchstaben kleinbuchstaben großschrift kleinschrift versalien schreibschrift druckschrift fettschrift kursiv fett kursivschrift rot blau grün gelb schwarz weiß gold silber braun grau orange uppercase lowercase capitals caps script bold italic italics red blue green yellow black white silver brown grey gray".split(
    " ",
  ),
);

/** What a template can have or be cut with, which no name is: "nimm die Vorlage Türschild mit Loch". */
const NO_PART = new Set(
  "loch löchern bohrung bohrungen rahmen rand sockel stab stiel öse magnet magneten schrauben kette herz stern blume blumen herzen sternen hole holes frame border base stick magnet magnets screws chain heart hearts star stars flower flowers".split(
    " ",
  ),
);

/** A message that asks for a template with another name, such as "nimm die Vorlage Türschild mit dem Namen Muster". */
const TEMPLATE_ASK = new RegExp(
  String.raw`^${POLITE}(?:nimm|nehme|füge|setze?|hole?|lade|insert|take|use|add)\s+${POLITE}(?:(?:meine|die|my|the)\s+)?(?:vorlage|template)\s+(?<template>.+?)\s+(?:mit|für|with|for)\s+(?:dem\s+|den\s+|the\s+)?(?<named>(?:familien|nach|vor)?namen?\s+)?(?<name>.+?)(?:\s+ein)?$`,
  "iu",
);

/**
 * What a message asks where it asks for another name alone, in the one design of the
 * drawing, or of those that it points to, whose name can change, or in a template of the
 * user's; null for any other, which the agent answers.
 */
export function nameRequestOf(
  prompt: string,
  document: Document,
  references: readonly ObjectReference[],
  templates: () => readonly NamedTemplate[],
): LocalRequest | null {
  const said = prompt.trim().replace(/\s+/g, " ");
  const asked = TEMPLATE_ASK.exec(said)?.groups;
  if (asked) {
    const wanted = (asked.template as string)
      .replace(/^["„“”'‚‘’«»]+|["„“”'‚‘’«»]+$/gu, "")
      .toLowerCase();
    const template = templates().find(
      (each) => each.name.toLowerCase() === wanted,
    );
    const name = writtenName(asked.name as string);
    // After "mit" alone may stand a part of the design as well as a name.
    const sure = asked.named || !name || !NO_PART.has(name.toLowerCase());
    return template?.field && name && sure
      ? {
          tool: "insert_template",
          input: { name: template.name, values: { [template.field]: name } },
          picture: null,
        }
      : null;
  }
  const found = NAME_ASKS.map((ask) => ask.exec(said)?.groups?.name).find(
    Boolean,
  );
  const name =
    found && !NO_OTHER_NAME.has(found.toLowerCase())
      ? writtenName(found)
      : null;
  const designs = letterings(
    document,
    references.length > 0 ? references.map(({ id }) => id) : undefined,
  );
  const [design] = designs;
  return name && design && designs.length === 1
    ? { tool: "change_name", input: { id: design.id, name }, picture: null }
    : null;
}
