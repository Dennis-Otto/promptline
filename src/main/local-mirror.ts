/**
 * "Mirror it" in the chat, which needs no agent: what the user points to, names, or else
 * all that shows on the plate, turned over side to side about its common middle, as for
 * an engraving on the back of clear acrylic. Plain functions, so that the tests run them
 * without the chat.
 */
import type { ObjectReference } from "../shared/attachments.ts";
import { ironsMirrored } from "../shared/document/c1-tools.ts";
import {
  type Document,
  type DrawObject,
  type Id,
  layerHolding,
} from "../shared/document/model.ts";
import { plateObjects } from "../shared/document/plates.ts";
import { REGISTRATION_LAYERS } from "../shared/document/print-cut.ts";
import { membersOf } from "../shared/document/refs.ts";
import { type Locale, textOf } from "../shared/i18n.ts";
import type { LocalRequest } from "./local-turn.ts";
import { asksOnly, MOST_WORDS, wordsOf } from "./local-words.ts";

/** What asks for it, in a word. */
const MIRRORED = new Set([
  "spiegeln",
  "spiegle",
  "gespiegelt",
  "spiegelverkehrt",
  "spiegelbildlich",
  "seitenverkehrt",
  "mirrored",
]);

/** What asks for it as a verb, and names a mirror after an article: "spiegel das", not "mach einen Spiegel". */
const VERBS = new Set(["spiegel", "mirror"]);

/** What stands before such a verb. */
const BEFORE_VERB = new Set(["bitte", "mal", "please", "you", "now", "just"]);

/** Side to side, which a flip has to say, as it could mean upside down too. */
const ACROSS = new Set([
  "horizontal",
  "waagerecht",
  "waagrecht",
  "horizontally",
]);

/** The picture, as a message may call it. */
const PICTURE = new Set(["bild", "foto", "picture", "photo", "image"]);

/**
 * What a message may have round it: politeness, pronouns, how the user needs it, and
 * what it is for. Any other word, such as not, upside down or a size, asks for more,
 * which the agent answers.
 */
const ROUND = new Set(
  "bitte mal doch jetzt noch nun einmal kannst könntest du mir das es den die der dieses diesen diese sie ihn alles alle ganze ganzes ich wir brauche brauchen möchte will hätte gern gerne muss soll sollte sein werden wird machen mach mache für von hinten rückseite graviert gravieren gravur please can could you me just now the it this that these them all everything whole thing i we need want is to be make for from behind back engraved engraving side".split(
    " ",
  ),
);

/** Whether the words of a message ask to mirror something side to side, and for nothing else. */
function asksToMirror(prompt: string, words: readonly string[]): boolean {
  const verb = (word: string, at: number) =>
    VERBS.has(word) &&
    (at === 0 ? words.length > 1 : BEFORE_VERB.has(words[at - 1] as string));
  const asks = words.some(
    (word, at) =>
      MIRRORED.has(word) ||
      verb(word, at) ||
      (word === "flip" && words.some((each) => ACROSS.has(each))),
  );
  // "Do I need it mirrored?" asks something else than "Can you mirror it?".
  const question =
    asksOnly(prompt) &&
    !words.some((word) => /^(?:kannst|könntest|can|could)$/.test(word));
  return (
    asks &&
    !question &&
    words.every(
      (word, at) =>
        ROUND.has(word) ||
        MIRRORED.has(word) ||
        ACROSS.has(word) ||
        PICTURE.has(word) ||
        word === "flip" ||
        verb(word, at),
    )
  );
}

/** Something to mirror: an object or a whole group, by its id and its name. */
interface Unit {
  readonly id: Id;
  readonly name: string;
}

/**
 * What shows on a plate and may turn over, whole groups as one, and how many objects
 * stay: what is locked, and what lies where something real lies, as the area of a clamp,
 * the outline of a blank traced on a photo, or the marks that the machine looks for.
 */
function onPlate(
  document: Document,
  plate: number,
): { units: Unit[]; left: number } {
  const { groups = {} } = document;
  const showing = new Set(
    document.layers
      .filter(({ visible }) => visible)
      .flatMap(({ objects }) => objects),
  );
  const fixed = new Set(
    document.layers
      .filter(
        ({ locked, name }) => locked || REGISTRATION_LAYERS.includes(name),
      )
      .flatMap(({ objects }) => objects),
  );
  const stays = (object: DrawObject) =>
    fixed.has(object.id) ||
    object.locked === true ||
    object.helper === true ||
    object.traced === true ||
    (object.group ? groups[object.group]?.marks !== undefined : false);
  const shown = plateObjects(document, plate)
    .filter((id) => showing.has(id))
    .map((id) => document.objects[id] as DrawObject);
  const open = shown.filter((object) => !stays(object));
  const ids = new Set(open.map(({ id }) => id));
  const units = new Map<Id, Unit>();
  for (const { id, name, group } of open) {
    const whole =
      group && membersOf(document, group).every((member) => ids.has(member))
        ? groups[group]
        : undefined;
    const unit = whole ?? { id, name };
    units.set(unit.id, { id: unit.id, name: unit.name });
  }
  return { units: [...units.values()], left: shown.length - open.length };
}

/**
 * Whether something of a unit goes to the machine mirrored already, as a print on the back
 * of acrylic or vinyl ironed on: turned over as well, it would come out the wrong way.
 */
function goesMirrored(document: Document, { id }: Unit): boolean {
  const ids = document.objects[id] ? [id] : membersOf(document, id);
  return ids.some((each) => {
    const object = document.objects[each];
    return (
      (object?.kind === "image" && object.passes?.mirror === true) ||
      ironsMirrored(layerHolding(document, each).ironOn)
    );
  });
}

/** The one object or group whose name a message says; null for several, undefined for none. */
function namedIn(
  document: Document,
  words: readonly string[],
): Unit | null | undefined {
  const named = [
    ...Object.values(document.groups ?? {}),
    ...Object.values(document.objects),
  ].filter(({ name }) => {
    const own = wordsOf(name);
    return (
      own.length > 0 &&
      // A name such as "Bild" or "Das" is a word of the message, not the object's.
      !own.every((word) => ROUND.has(word) || PICTURE.has(word)) &&
      words.some((_, at) => own.every((word, of) => words[at + of] === word))
    );
  });
  return named.length > 1 ? null : named[0];
}

/**
 * What a message asks where it asks to mirror and nothing more: what it names, the
 * picture that it means, what the user points to, or else all that shows on the plate;
 * null for any other, or where what it means isn't clear or goes to the machine mirrored
 * already, which the agent answers.
 */
export function mirrorRequestOf(
  prompt: string,
  document: Document,
  references: readonly ObjectReference[],
  plate: number,
): LocalRequest | null {
  const words = wordsOf(prompt);
  if (words.length > MOST_WORDS) {
    return null;
  }
  const named = namedIn(document, words);
  if (named === null) {
    return null;
  }
  const own = new Set(named ? wordsOf(named.name) : []);
  if (
    !asksToMirror(
      prompt,
      words.filter((word) => !own.has(word)),
    )
  ) {
    return null;
  }
  const mirrored = (units: readonly Unit[], left = 0): LocalRequest | null =>
    units.some((unit) => goesMirrored(document, unit))
      ? null
      : {
          tool: "transform_objects",
          input: { ids: units.map(({ id }) => id), mirror: "horizontal" },
          picture: null,
          about: { names: units.map(({ name }) => name), left },
        };
  if (named) {
    return mirrored([named]);
  }
  if (words.some((word) => PICTURE.has(word))) {
    // The picture pointed to, else the one of the drawing.
    const pointed = references.filter(({ kind }) => kind === "image");
    const pictures =
      pointed.length > 0
        ? pointed
        : Object.values(document.objects).filter(
            ({ kind }) => kind === "image",
          );
    return pictures.length === 1 ? mirrored(pictures) : null;
  }
  if (references.length > 0) {
    return mirrored(references);
  }
  const { units, left } = onPlate(document, plate);
  return units.length > 0 ? mirrored(units, left) : null;
}

/** What a request mirrors, as its answer says it. */
type Mirrored = NonNullable<LocalRequest["about"]>;

/** How many names an answer says at most. */
const NAMES = 3;

/** What the chat says of what it mirrored: what, by name, and what stayed. */
export function mirrorAnswer(
  locale: Locale,
  { names, left }: Mirrored,
): string {
  const text = textOf(locale);
  const said = names.slice(0, NAMES).join(", ");
  const more = names.length - NAMES;
  return [
    text("chat.localMirrored", {
      names:
        more > 0
          ? text("chat.localAndMore", { names: said, count: more })
          : said,
    }),
    ...(left > 0 ? [text("chat.localMirrorLeft", { count: left })] : []),
  ].join(" ");
}
