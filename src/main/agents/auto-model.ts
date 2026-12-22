/**
 * The model that the choice "Automatic" of the chat takes for a message: the strongest
 * for what starts something, the fast one for a small change to what is there; and a
 * click on an answer that the agent offered, which only goes on with what is there,
 * goes fast from any model that the chat chose. A plain rule of the message, which
 * docs/mcp.md describes, so that the user can tell which model answers.
 */
import type { ChatLog } from "../../shared/chat-log.ts";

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
  /\b(draw|drawing|create|design|generate|build|new|picture|photo|box|series|zeichn\w*|erstell\w*|entw[eiuü]rf\w*|gestalt\w*|generier\w*|bau(?:en?|t)?|neue?[mnrs]?|bild\w*|foto\w*|box\w*|schachtel\w*|serie\w*)\b/i;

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

/**
 * The answers that the agent offered with its last message, as buttons; none where the
 * user wrote a message since.
 */
export function offeredReplies(log: ChatLog): readonly string[] {
  for (const entry of [...log.entries].reverse()) {
    if (entry.type === "user") {
      return [];
    }
    if (entry.type === "text") {
      return entry.replies ?? [];
    }
  }
  return [];
}

/**
 * Whether a message is a click on an answer that the agent offered, such as "Open it
 * in xTool Studio", that is a small step on what is there by the rule of autoModel: it
 * goes to the fast model from any model that the chat chose, or with Codex at low
 * effort.
 */
export function quickReply(
  message: AutoMessage,
  offered: readonly string[],
): boolean {
  const said = message.prompt.trim();
  return (
    offered.some((reply) => reply.trim() === said) &&
    autoModel(message) === FAST_MODEL
  );
}
