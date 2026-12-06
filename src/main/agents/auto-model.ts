/**
 * The model that the choice "Automatic" of the chat takes for a message: the strongest
 * for what starts something, the fast one for a small change to what is there. A plain
 * rule of the message, which docs/mcp.md describes, so that the user can tell which
 * model answers.
 */

/** The model of a new design, a long or complex task, and of files and links. */
export const STRONG_MODEL = "opus";
/** The model of a small change in a chat that goes on. */
export const FAST_MODEL = "haiku";

/** Messages longer than this are no small change. */
export const SHORT_MESSAGE = 160;

/**
 * Words that start something new or large, in English and German: a drawing, a design,
 * a picture, a box or a series. A message with one of them goes to the strongest model.
 */
const NEW_WORK =
  /\b(draw|drawing|create|design|generate|build|new|picture|photo|box|series|zeichne\w*|erstell\w*|entw[iuü]rf\w*|gestalt\w*|generier\w*|baue?|neue?[nrs]?|bild\w*|foto\w*|box\w*|schachtel\w*|serie\w*)\b/i;

/** What the rule reads of a message. */
export interface AutoMessage {
  readonly prompt: string;
  /** Whether the chat goes on with a session, so that the message changes what is there. */
  readonly followUp: boolean;
  /** How many files and loaded addresses go with it. */
  readonly files: number;
}

/** The model for a message: fast for a short change in a chat that goes on, else strong. */
export function autoModel(message: AutoMessage): string {
  const small =
    message.followUp &&
    message.files === 0 &&
    message.prompt.trim().length <= SHORT_MESSAGE &&
    !NEW_WORK.test(message.prompt);
  return small ? FAST_MODEL : STRONG_MODEL;
}
