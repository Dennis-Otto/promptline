/**
 * How a program starts on Windows by way of cmd.exe, which alone runs the .cmd that npm
 * makes of Claude Code and Codex: each word of the line stands in quotes, in which
 * spaces, &, ^ and brackets are letters like any other. What the quotes can't hold
 * never gets onto the line: the start fails and says so.
 */
import type { AgentProcess } from "./claude.ts";

/** What no quotes of cmd.exe hold: a quote itself, a line break and the other control characters. */
const NOT_HELD = /["\p{Cc}]/u;

/** A start by way of cmd.exe: its arguments as they are, and what its environment needs beside. */
export interface CmdStart {
  readonly program: "cmd.exe";
  readonly args: readonly string[];
  readonly env: Readonly<Record<string, string>>;
}

/**
 * The start of a line that is made of words, each put into quotes by the function that
 * `line` gets. A word with a percent sign comes by a variable of the environment, as
 * cmd.exe would read %NAME% in it even within quotes, but reads a variable only once.
 * Throws where a word has a character that the line can't hold.
 */
export function throughCmd(
  line: (word: (text: string) => string) => string,
): CmdStart {
  const env: Record<string, string> = {};
  const word = (text: string) => {
    if (NOT_HELD.test(text)) {
      throw new Error(
        "an argument has a quote, a line break or another character that the command line of Windows can't hold",
      );
    }
    // A program takes a backslash before the closing quote for one that keeps the quote.
    const whole = text.replace(/\\+$/, "$&$&");
    if (!whole.includes("%")) {
      return `"${whole}"`;
    }
    const name = `PROMPTLINE_WORD_${Object.keys(env).length}`;
    env[name] = whole;
    return `"%${name}%"`;
  };
  return {
    program: "cmd.exe",
    // /s takes the outer pair of quotes away, which keeps those of each word, and with
    // /v:off a ! is a letter as well, whatever the registry says.
    args: ["/d", "/v:off", "/s", "/c", `"${line(word)}"`],
    env,
  };
}

/** A process that never started, as the system tells it of a program that it doesn't find. */
export function notStarted(error: Error): AgentProcess {
  const nothing = async function* (): AsyncGenerator<string> {};
  return {
    stdin: { write: () => false, end: () => undefined },
    stdout: nothing(),
    stderr: nothing(),
    on: (event: string, listener: (value: never) => void) => {
      if (event === "error") {
        setImmediate(() => listener(error as never));
      }
    },
    kill: () => undefined,
  };
}
