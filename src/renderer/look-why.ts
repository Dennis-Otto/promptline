/**
 * Why a model here on the computer, or fal.ai, made nothing of a picture, as the bar
 * above the canvas says it. The reasons come as words for the agent, in English and with
 * what it can do; the window knows them again and says each in its own language, with what
 * a system or a service said beside it. One that it doesn't know stays as it came.
 */
import type { MessageKey, Text } from "../shared/i18n.ts";
import {
  NEEDS_CUTTING,
  NO_CUTTER,
  NO_SAM,
  NO_SUBJECT,
  NOTHING_AT_POINT,
  NOTHING_CUT,
  NOTHING_SEEN,
} from "./image3d.ts";
import { NO_LINER, NOT_PLACED } from "./line-drawing.ts";
import { NO_READER } from "./read-text.ts";
import { NOTHING_LEFT } from "./segment.ts";
import { NOTHING_FOUND } from "./subject.ts";

/** The models as the reasons name them. */
const MODEL =
  "(?<model>TripoSR|ISNet|SAM|Tesseract|Whisper|model of line drawings)";

/** A reason by its words, alone or with what was said of it after a colon. */
function words(said: string): RegExp {
  const plain = said.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`${plain}(?:: (?<why>.+?))?\\.?$`, "s");
}

/** The reasons and their texts, those that say more first, as one may hold another. */
const REASONS: readonly (readonly [RegExp, MessageKey])[] = [
  [
    new RegExp(
      `${MODEL}[^(]* didn't download from (?<host>\\S+) \\((?<why>.+?)\\)\\.`,
      "s",
    ),
    "look.why.offline",
  ],
  [
    new RegExp(`${MODEL} that downloaded isn't the one Promptline expects`),
    "look.why.damaged",
  ],
  [
    new RegExp(
      `the worker of (?:the )?${MODEL} stopped: (?<why>.+?)\\.?$`,
      "s",
    ),
    "look.why.stopped",
  ],
  [/(?:didn't answer in time|when its time ran out)/, "look.why.late"],
  [words(NO_SUBJECT), "look.why.subject"],
  [words(NEEDS_CUTTING), "look.why.cutting"],
  [words(NOTHING_CUT), "look.why.nothingCut"],
  [words(NOTHING_FOUND), "look.why.nothingCut"],
  [words(NOTHING_SEEN), "look.why.nothingSeen"],
  [words(NOTHING_AT_POINT), "look.why.nothingAtPoint"],
  [words(NOTHING_LEFT), "look.why.nothingLeft"],
  [words(NOT_PLACED), "look.why.notPlaced"],
  [words(NO_CUTTER), "look.why.noModel"],
  [words(NO_SAM), "look.why.noModel"],
  [words(NO_READER), "look.why.noModel"],
  [words(NO_LINER), "look.why.noModel"],
  [words("Tesseract couldn't read the picture"), "look.why.unread"],
  [/fal\.ai couldn't be reached \((?<why>.+?)\)/s, "look.why.falOffline"],
  [/fal\.ai didn't take the key/, "look.why.falKey"],
  [/the user's own key of fal\.ai/, "look.why.falNoKey"],
  [/fal\.ai asks for credit/, "look.why.falCredit"],
  [/fal\.ai answered HTTP (?<why>.+?)\.?$/s, "look.why.falStatus"],
  [/fal\.ai made no model: (?<why>.+?)\.?$/s, "look.why.falNone"],
  [/fal\.ai made no model within/, "look.why.late"],
  [/model of fal\.ai didn't download \((?<why>.+?)\)/s, "look.why.falDownload"],
  [
    /answer of fal\.ai can't be read|fal\.ai (?:answered with addresses|gave no model|gave a file)/,
    "look.why.falWrong",
  ],
];

/** Why nothing was made, in the language of the texts; the words as they came where the window doesn't know them. */
export function lookWhy(why: string, text: Text): string {
  for (const [reason, key] of REASONS) {
    const found = reason.exec(why);
    if (found) {
      const { model = "", ...said } = found.groups ?? {};
      return text(key, {
        ...said,
        model:
          model === "model of line drawings" ? text("look.why.liner") : model,
        why:
          said.why === undefined || said.why === "it said not why"
            ? text("look.why.unsaid")
            : said.why,
      });
    }
  }
  return why;
}
