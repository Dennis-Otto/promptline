/**
 * A message of the chat that Promptline answers here on the computer, without the agent
 * and its quota: one short, clear request about one picture, such as "stell das frei",
 * "als Strichzeichnung", "make a depth map" or "lies den Text", which runs the tool that the agent would
 * call, at once. A message that asks for more, names something else or is unclear goes
 * to the agent, as does one whose local tool fails, with why.
 */
import type { ObjectReference } from "../shared/attachments.ts";
import type { Document } from "../shared/document/model.ts";
import type { Text } from "../shared/i18n.ts";

/** What a message asks of the tools here: the tool, its input, and the picture. */
export interface LocalRequest {
  readonly tool:
    | "remove_background"
    | "draw_as_lines"
    | "make_depth_map"
    | "vectorize_picture"
    | "add_3d_model"
    | "read_text";
  readonly input: Readonly<Record<string, unknown>>;
  readonly picture: { readonly id: string; readonly name: string };
}

/** The most words that a message here has, so that a longer one goes to the agent. */
const MOST_WORDS = 9;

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
]);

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
    words: [["vektorisieren"], ["vektorisiere"], ["vectorize"], ["vectorise"]],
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

/**
 * What the chat says of a request that ran here: the text that Tesseract read, where it
 * read one, and otherwise what was made, with a word that more goes to the agent.
 */
export function localAnswer(
  text: Text,
  local: LocalRequest,
  result: unknown,
): string {
  const name = local.picture.name;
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

/** The words of a message, in small letters, without its punctuation. */
function wordsOf(prompt: string): string[] {
  return prompt
    .toLowerCase()
    .replace(/[.,!?;:"„“”'’()]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

/**
 * What a message asks of the tools here, where it asks one thing of one picture: the
 * picture that it names, else the one picture that it points to, else the one picture
 * of the drawing; null where it asks for more, or for no picture, or the picture is
 * unclear, so that the agent answers it. A model of 3D only in a crystal.
 */
export function localRequestOf(
  prompt: string,
  document: Document,
  references: readonly ObjectReference[],
): LocalRequest | null {
  const words = wordsOf(prompt);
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
  const key = [...new Set(asking)].sort().join(" ");
  const request = REQUESTS.find((each) =>
    each.words.some((set) => [...set].sort().join(" ") === key),
  );
  const after = ONLY_AFTER[key];
  if (!request || (after && !words.some((word) => after.includes(word)))) {
    return null;
  }
  if (request.tool === "add_3d_model" && !document.artboard.crystal) {
    return null;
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
  if (!picture) {
    return null;
  }
  const input =
    request.tool === "add_3d_model"
      ? { picture: picture.id, ...request.input }
      : { id: picture.id, ...request.input };
  return { tool: request.tool, input, picture };
}
