/**
 * Messages that ask for a list of names in a design, such as "Mach das für diese Namen:
 * Anna, Ben, Clara" or "Nimm die Vorlage Kuchenstecker für die Namen …", which run
 * draw_names here at once, without the agent, as local-turn.ts does for one name. Only
 * what says that it lists names, as each picture of one takes the user's quota: "Mach das
 * für Birke, Buche und Eiche" reads the same as "für Anna, Ben und Clara", which the agent
 * tells apart.
 */
import type { ObjectReference } from "../shared/attachments.ts";
import { namedDesign } from "../shared/document/drawn-series.ts";
import { LETTERING_FIELD } from "../shared/document/lettering-edit.ts";
import type { Document } from "../shared/document/model.ts";
import { namesInLine } from "../shared/document/name-list.ts";
import { placeholders } from "../shared/document/series.ts";
import { type Locale, textOf } from "../shared/i18n.ts";
import { type NameTakes, nameTakesText } from "../shared/name-look.ts";
import type { LocalRequest, NamedTemplate } from "./local-turn.ts";
import { POLITE, writtenName } from "./local-words.ts";

/** The most names that a message starts at once; with more, the agent says first what they take. */
export const MOST_NAMES = 10;

/** "für diese Namen:" or "mit den Namen": what stands before the names. */
const FOR_NAMES = String.raw`(?:für|mit|for|with)\s+(?:(?:die|den|diese|diesen|folgende|folgenden|the|these|following)\s+)*(?:vor)?(?:namen|names)\s*:?\s*`;

/** A message that asks for the design of the drawing for several names. */
const DESIGN_ASK = new RegExp(
  String.raw`^${POLITE}(?:(?:mache?|erstelle?|zeichne?|make|create|draw|do)\s+)?(?:mir\s+)?(?:das\s+gleiche|dasselbe|the\s+same|das|dies|this|it)(?:\s+(?:motiv|design|schild|sign|auch|noch|also|bitte|please))*\s+${FOR_NAMES}(?<names>.+)$`,
  "iu",
);

/** A message that asks for a template for several names. */
const TEMPLATE_ASK = new RegExp(
  String.raw`^${POLITE}(?:nimm|nehme|mache?|erstelle?|zeichne?|take|use|make|draw)\s+${POLITE}(?:(?:meine|die|my|the)\s+)?(?:vorlage|template)\s+(?<template>.+?)\s+${FOR_NAMES}(?<names>.+)$`,
  "iu",
);

/** The small words that a name may have between its own: "Anna von Muster". */
const IN_NAMES = new Set(
  "von van vom zu zur de der den di da la le &".split(" "),
);

/**
 * Whether what a message lists is a name alone, written in any way: no number, as in
 * "Größe 20", and no small word beside it, as in "Clara in Rot".
 */
function isName(name: string): boolean {
  const words = name.split(" ");
  return (
    !/\p{N}/u.test(name) &&
    (words.length === 1 ||
      words.every((word) => /^\p{Lu}/u.test(word) || IN_NAMES.has(word)))
  );
}

/** The names that a message lists, at least two of them; null where one of them is none for sure. */
function listed(raw: string): string[] | null {
  const names = namesInLine(
    raw.replace(/[,\s]*(?:\s(?:bitte|please))?[\s.!?]*$/iu, ""),
  ).map(writtenName);
  const sure = names.every(
    (name): name is string => name !== null && isName(name),
  );
  return sure && names.length > 1 && names.length <= MOST_NAMES ? names : null;
}

/** What draw_names is asked where a message asks for a list of names alone; null for any other. */
export function nameListRequestOf(
  prompt: string,
  document: Document,
  references: readonly ObjectReference[],
  templates: () => readonly NamedTemplate[],
): LocalRequest | null {
  // Names that stand one below the other are a list as those with commas are.
  const asked = prompt
    .trim()
    .replace(/:\s*\n\s*/g, ": ")
    .replace(/\s*[,;]?\s*\n\s*/g, ", ")
    .replace(/\s+/g, " ");
  const drawn = (input: object): LocalRequest => ({
    tool: "draw_names",
    input: { ...input },
    picture: null,
  });
  const of = TEMPLATE_ASK.exec(asked)?.groups;
  if (of) {
    const wanted = (of.template as string)
      .replace(/^["„“”'‚‘’«»]+|["„“”'‚‘’«»]+$/gu, "")
      .toLowerCase();
    const template = templates().find(
      (each) => each.name.toLowerCase() === wanted,
    );
    const names = listed(of.names as string);
    return template?.field && names
      ? drawn({ template: template.name, names })
      : null;
  }
  const found = DESIGN_ASK.exec(asked)?.groups;
  const names = found && listed(found.names as string);
  if (!names) {
    return null;
  }
  const ids = references.map(({ id }) => id);
  try {
    const { design } = namedDesign(document, ids);
    // A text that says {Datum} asks for more than the names, which the agent asks for.
    return placeholders(document, design).every(
      (field) => field === LETTERING_FIELD,
    )
      ? drawn({ ...(ids.length > 0 ? { ids } : {}), names })
      : null;
  } catch {
    // No name to change here, or several: the agent answers.
    return null;
  }
}

/** What draw_names answers, as far as the chat says it. */
export interface DrawnAnswer {
  readonly names: readonly unknown[];
  readonly toDraw?: NameTakes;
}

/** What the chat says once such a list started: what it takes and where the names show, or that all are there. */
export function namesAnswer(
  locale: Locale,
  { names, toDraw }: DrawnAnswer,
): string {
  const text = textOf(locale);
  return toDraw
    ? `${nameTakesText(names.length, toDraw, text)}\n\n${text("names.chatLocal")}`
    : text("names.chatThere", { count: names.length });
}
