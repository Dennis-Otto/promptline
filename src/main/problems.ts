/**
 * The errors of the app, kept on this computer only, for a report that the user reads
 * before it goes anywhere: the last ones of the main process, of the page and of a
 * window that went away, with what they said and where in the code, and nothing of
 * the user's — no paths, names of files, addresses or numbers of devices.
 */
import { readFileSync, writeFileSync } from "node:fs";

/** The page of a new issue, which opens empty: the user pastes the report there. */
export const ISSUES = "https://github.com/Dennis-Otto/promptline/issues/new";

/** Where an error came from: the main process, the page, or a window that went away. */
export type ProblemSource = "app" | "page" | "window";

/** An error, scrubbed of the user's data, with when and where it came. */
export interface Problem {
  readonly at: string;
  readonly where: ProblemSource;
  readonly message: string;
  readonly stack?: string;
}

/** The most errors that are kept, the newest. */
export const MAX_PROBLEMS = 20;
/** The most characters of a message, and of a stack. */
const MAX_MESSAGE = 500;
const MAX_STACK = 2000;
const SOURCES: readonly ProblemSource[] = ["app", "page", "window"];

/**
 * A path or a URL in quotes, which may hold spaces, and one without: each starts with
 * a scheme, a drive, a share, the home or a root.
 */
const QUOTED_PATH =
  /(['"`])((?:[a-z][a-z0-9+.-]*:\/\/\/?|[a-z]:[\\/]|\\\\|~[\\/]|(?<![\w.~])\/)[^'"`\n]*)\1/gi;
const BARE_PATH =
  /(?:[a-z][a-z0-9+.-]*:\/\/\/?|[a-z]:[\\/]|\\\\|~[\\/]|(?<![\w.~])\/)[^\s()'"<>,;]*/gi;
/** The files of the code, which a stack names and which say nothing of the user. */
const CODE_FILE = /\.(?:[cm]?js|ts|node|html|asar)(?::\d+)*$/;

/** A path as the name of its file where that is code, else as <path>. */
function shownPath(path: string): string {
  const file = path.split(/[\\/]/).pop() as string;
  return CODE_FILE.test(file) ? `…/${file}` : "<path>";
}

/**
 * The text without the user's data: a path or a URL only by the name of its file
 * where that is code, as a stack names it, else as <path>; an email address, an IP
 * address and a long run of letters and digits, such as the serial number of a device
 * or a key, not at all.
 */
export function scrubbed(text: string): string {
  return text
    .replace(
      QUOTED_PATH,
      (_whole, quote: string, path: string) =>
        `${quote}${shownPath(path)}${quote}`,
    )
    .replace(BARE_PATH, (path) => shownPath(path))
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "<email>")
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, "<ip>")
    .replace(
      /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi,
      "<id>",
    )
    .replace(/\b(?=[\w-]*\d)(?=[\w-]*[A-Za-z])[\w-]{12,}\b/g, "<id>");
}

/** An error of any kind as its message and stack, scrubbed and cut to their length. */
export function problemOf(
  where: ProblemSource,
  reason: unknown,
  at: Date,
): Problem {
  const error =
    reason instanceof Error
      ? reason
      : typeof reason === "object" && reason !== null
        ? (reason as { message?: unknown; stack?: unknown })
        : { message: reason };
  const message = scrubbed(String(error.message ?? reason)).slice(
    0,
    MAX_MESSAGE,
  );
  const stack =
    typeof error.stack === "string"
      ? scrubbed(error.stack).slice(0, MAX_STACK)
      : undefined;
  return {
    at: at.toISOString(),
    where,
    message,
    ...(stack ? { stack } : {}),
  };
}

/** Whether data read from the file is a problem as this app writes them. */
function isProblem(value: unknown): value is Problem {
  const problem = value as Partial<Problem> | null;
  return (
    typeof problem?.at === "string" &&
    SOURCES.includes(problem.where as ProblemSource) &&
    typeof problem.message === "string" &&
    (problem.stack === undefined || typeof problem.stack === "string")
  );
}

/** What the report says of the app and the system. */
export interface ReportAbout {
  readonly version: string;
  readonly platform: string;
  readonly arch: string;
  readonly electron: string;
  readonly locale: string;
}

/**
 * The report as Markdown for an issue: the version and the system, then the errors,
 * the newest first, each with its stack folded in.
 */
export function problemReport(
  about: ReportAbout,
  problems: readonly Problem[],
): string {
  const head = [
    `**Promptline ${about.version}** · ${about.platform} ${about.arch} · Electron ${about.electron} · ${about.locale}`,
    "",
  ];
  if (problems.length === 0) {
    return [...head, "No errors were recorded."].join("\n");
  }
  const lines = [...problems]
    .reverse()
    .flatMap((problem) => [
      `- ${problem.at.slice(0, 19).replace("T", " ")} · ${problem.where} · ${problem.message}`,
      ...(problem.stack
        ? [
            "  <details><summary>Stack</summary>",
            "",
            "  ```",
            ...problem.stack.split("\n").map((line) => `  ${line}`),
            "  ```",
            "  </details>",
          ]
        : []),
    ]);
  return [
    ...head,
    `${problems.length} recent error${problems.length === 1 ? "" : "s"}, the newest first:`,
    "",
    ...lines,
  ].join("\n");
}

/** The errors kept: in the file where one is named, the newest MAX_PROBLEMS. */
export class Problems {
  #problems: Problem[] = [];
  readonly #file: string | null;
  readonly #now: () => Date;

  constructor(file: string | null, now: () => Date = () => new Date()) {
    this.#file = file;
    this.#now = now;
    if (file) {
      try {
        const read: unknown = JSON.parse(readFileSync(file, "utf8"));
        if (Array.isArray(read)) {
          this.#problems = read.filter(isProblem).slice(-MAX_PROBLEMS);
        }
      } catch {
        // No file yet, or one that isn't JSON: no errors kept.
      }
    }
  }

  /** Keeps an error, scrubbed, and writes the file again. */
  record(where: ProblemSource, reason: unknown): Problem {
    const problem = problemOf(where, reason, this.#now());
    this.#problems = [...this.#problems, problem].slice(-MAX_PROBLEMS);
    if (this.#file) {
      try {
        writeFileSync(this.#file, `${JSON.stringify(this.#problems)}\n`);
      } catch {
        // An error kept in memory only is still in the report.
      }
    }
    return problem;
  }

  /** The errors kept, the oldest first. */
  list(): readonly Problem[] {
    return this.#problems;
  }
}
