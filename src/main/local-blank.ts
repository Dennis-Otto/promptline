/**
 * "Take my blank Wine glass" and "What blanks do I have?" in the chat, which need no agent:
 * the shelf of the user's blanks knows both. Plain functions, so that the tests run them
 * without the chat.
 */
import {
  type BlankRecord,
  blankSize,
  byName,
  namedOne,
} from "../shared/blanks/blank-record.ts";
import { type Locale, textOf } from "../shared/i18n.ts";
import type { LocalRequest } from "./local-turn.ts";
import { MOST_WORDS, wordsOf } from "./local-words.ts";

/** A message that takes a blank by its name: the word blank before it, or a name after "my". */
const TAKES =
  /^(?:(?:bitte|jetzt|nun|please|now)\s+)*(?:nimm|nehme|verwende|benutze|nutze|take|use)\s+(?:(?:bitte|mal|doch|jetzt|nun|now)\s+)*(?:(?<blank>(?:(?:den|meinen|the|my)\s+)?(?:rohling|blank))|(?<my>meine?n?|my))\s+(?<name>.+?)(?:\s+(?:bitte|please))?\s*[.!]*$/iu;

/** What asks for all of them, beside the words round it. */
const ALL = new Set(["rohlinge", "blanks"]);
const ROUND = new Set(
  "welche was für gibt es habe hab ich zeig zeige mir alle meine liste auf bitte what which do i have are there show me list all of my the please".split(
    " ",
  ),
);

/**
 * What a message asks of the user's blanks and nothing more: to take the one that it
 * names, or to say which there are; null for any other, and where the name could mean
 * several or none, which the agent answers.
 */
export function blankRequestOf(
  prompt: string,
  blanks: () => readonly BlankRecord[],
): LocalRequest | null {
  const words = wordsOf(prompt);
  if (words.length > MOST_WORDS) {
    return null;
  }
  if (
    words.some((word) => ALL.has(word)) &&
    words.every((word) => ALL.has(word) || ROUND.has(word))
  ) {
    return {
      tool: "list_blanks",
      input: {},
      picture: null,
      blanks: byName(blanks()),
    };
  }
  const asked = TAKES.exec(prompt.trim().replace(/\s+/g, " "))?.groups;
  if (!asked) {
    return null;
  }
  const name = (asked.name as string).replace(
    /^["„“”'‚‘’«»]+|["„“”'‚‘’«»]+$/gu,
    "",
  );
  const blank = namedOne(blanks(), name);
  // After "my" alone, a word may mean anything, so that only the whole name counts.
  return blank &&
    (asked.blank || blank.name.toLowerCase() === name.toLowerCase())
    ? {
        tool: "use_blank",
        input: { blank: blank.id },
        picture: null,
        blanks: [blank],
      }
    : null;
}

/** The most blanks that an answer lists. */
const LISTED = 20;

/** What the chat says of a blank that it took, with where it takes print and its note, or of those that there are. */
export function blankAnswer(
  locale: Locale,
  { tool, blanks = [] }: LocalRequest,
): string {
  const text = textOf(locale);
  if (tool === "list_blanks") {
    return blanks.length === 0
      ? text("chat.localNoBlanks")
      : [
          text("chat.localBlanks"),
          [
            ...blanks
              .slice(0, LISTED)
              .map((blank) => `- ${blank.name}: ${blankSize(blank, locale)}`),
            ...(blanks.length > LISTED
              ? [
                  `- ${text("chat.localMore", { count: blanks.length - LISTED })}`,
                ]
              : []),
          ].join("\n"),
        ].join("\n\n");
  }
  const blank = blanks[0] as BlankRecord;
  return [
    text("chat.localBlank", {
      name: blank.name,
      size: blankSize(blank, locale),
    }),
    ...(blank.margins || blank.area ? [text("chat.localBlankArea")] : []),
    ...(blank.note ? [blank.note] : []),
  ].join("\n\n");
}
