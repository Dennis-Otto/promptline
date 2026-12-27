/**
 * Pictures from Codex, the agent of OpenAI, which the user signed in to with their
 * ChatGPT subscription: its built-in tool image_gen generates a picture, or a new one
 * from pictures it is given, without a key of an API. Promptline runs `codex exec`
 * with the request on stdin and takes the pictures that the run saved under
 * $CODEX_HOME/generated_images/<thread>, as Codex keeps them.
 */
import { execFile } from "node:child_process";
import { readdirSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import {
  CLEAR_WORDS,
  type PictureShape,
  shapeWords,
} from "../../shared/picture-styles.ts";
import { lines, type Spawn } from "./claude.ts";

/** The most pictures that one request makes. */
export const MAX_PICTURES = 4;

/**
 * Where the program of Codex is: the one that PROMPTLINE_CODEX names, the one that
 * the app of Codex brings on Windows, from the Microsoft Store, or on macOS, or the
 * command-line tool that npm, Homebrew or its own installer put there, as `installed`
 * finds it; null where none is.
 */
export async function codexProgram(
  platform: NodeJS.Platform,
  env: NodeJS.ProcessEnv,
  exists: (file: string) => boolean,
  packageDir: () => Promise<string | null>,
  installed: () => string | null = () => null,
): Promise<string | null> {
  const named = env.PROMPTLINE_CODEX;
  if (named && exists(named)) {
    return named;
  }
  const found =
    platform === "win32"
      ? ((dir) =>
          dir ? path.win32.join(dir, "app", "resources", "codex.exe") : null)(
          await packageDir(),
        )
      : platform === "darwin"
        ? "/Applications/Codex.app/Contents/Resources/codex"
        : null;
  return found && exists(found) ? found : installed();
}

/** What a program writes, which the main process doesn't wait for. */
export async function outputOf(
  file: string,
  args: readonly string[],
): Promise<string> {
  const { stdout } = await promisify(execFile)(file, [...args], {
    encoding: "utf8",
    windowsHide: true,
  });
  return stdout;
}

/**
 * The folder of the app of Codex from the Microsoft Store; null without it. PowerShell
 * takes a few seconds to answer.
 */
export async function windowsCodexPackage(
  run: (file: string, args: readonly string[]) => Promise<string> = outputOf,
): Promise<string | null> {
  try {
    const dir = (
      await run("powershell.exe", [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        "(Get-AppxPackage -Name OpenAI.Codex).InstallLocation",
      ])
    ).trim();
    return dir || null;
  } catch {
    return null;
  }
}

/**
 * The program of Codex, looked up once and kept while it is there, as asking Windows
 * for it takes seconds; looked up again where it is gone, as after an update of its
 * app, which moves it, or where it wasn't installed yet. Who asks while it is looked up
 * waits for that lookup.
 */
export function keptProgram(
  find: () => Promise<string | null>,
  exists: (file: string) => boolean,
): () => Promise<string | null> {
  let kept: string | null = null;
  let finding: Promise<string | null> | null = null;
  return async () => {
    if (kept !== null && exists(kept)) {
      return kept;
    }
    finding ??= find().finally(() => {
      finding = null;
    });
    kept = await finding;
    return kept;
  };
}

/**
 * The program that PROMPTLINE_CODEX names, at once and even where it is named while the
 * app runs, as the end-to-end test does with a stand-in for Codex; else the one that
 * `kept` keeps. Naming one costs no lookup, so it needs no keeping.
 */
export function namedFirst(
  env: NodeJS.ProcessEnv,
  exists: (file: string) => boolean,
  kept: () => Promise<string | null>,
): () => Promise<string | null> {
  return async () => {
    const named = env.PROMPTLINE_CODEX;
    return named && exists(named) ? named : kept();
  };
}

/** Where Codex keeps its data, and the pictures that it generates. */
export function codexHome(env: NodeJS.ProcessEnv, home = os.homedir()): string {
  return env.CODEX_HOME || path.join(home, ".codex");
}

/** A request for pictures: what they show, how many, and the pictures to start from. */
export interface PictureJob {
  readonly prompt: string;
  readonly count: number;
  /** Paths of pictures that the new ones start from, such as one to edit. */
  readonly references: readonly string[];
  /** The shape of the pictures, where the request asks for one. */
  readonly shape?: PictureShape | undefined;
  /** Whether the motif stands alone on a clear background. */
  readonly clear?: boolean | undefined;
  /**
   * Which draft of several this run makes, from 1, where the drafts are made side by
   * side, each by a run of its own.
   */
  readonly draft?: { readonly number: number; readonly of: number } | undefined;
}

/** The arguments of `codex exec` for a request, which reads its prompt on stdin. */
export function codexArgs(
  folder: string,
  references: readonly string[],
): string[] {
  return [
    "exec",
    "--json",
    "--skip-git-repo-check",
    "-C",
    folder,
    ...references.flatMap((file) => ["-i", file]),
    "-",
  ];
}

/** What Codex is told: to make the pictures with image_gen, and nothing else. */
export function picturePrompt(job: PictureJob): string {
  const count = Math.max(1, Math.min(MAX_PICTURES, Math.round(job.count)));
  return [
    `Use your built-in image_gen tool to make ${count === 1 ? "one picture" : `${count} different pictures, one image_gen call each`}.`,
    // Drafts made side by side don't see each other: each takes a way of its own.
    ...(job.draft && job.draft.of > 1
      ? [
          `This is draft ${job.draft.number} of ${job.draft.of}, which are made at the same time: give it a composition, a pose or an angle of its own, so that the drafts differ.`,
        ]
      : []),
    ...(job.references.length > 0
      ? [
          "Start from the attached picture: change what the request asks and keep everything else of it as it is.",
        ]
      : []),
    ...(job.shape ? [shapeWords(job.shape)] : []),
    ...(job.clear ? [CLEAR_WORDS] : []),
    "The pictures are for a laser engraver and cutter: clear shapes and good contrast, unless the request says otherwise.",
    "Do not write code, do not run commands and do not save, move or copy files; reply with one short sentence once the pictures are made.",
    "",
    `Request: ${job.prompt}`,
  ].join("\n");
}

/** The pictures in a folder, PNG, JPEG or WebP, in the order of their names; none without it. */
export function picturesIn(folder: string): string[] {
  try {
    return readdirSync(folder)
      .filter((name) => /\.(png|jpe?g|webp)$/i.test(name))
      .sort()
      .map((name) => path.join(folder, name));
  } catch {
    return [];
  }
}

/**
 * Asks Codex for pictures and gives their files, as the run saved them; why not
 * where it made none, in the words of Codex or of its process; none where it was
 * cancelled before it ran.
 */
export async function generatePictures(
  spawn: Spawn,
  job: PictureJob,
  folder: string,
  home: string,
  list: (folder: string) => string[] = picturesIn,
  signal?: AbortSignal,
): Promise<{ files: string[] } | { why: string }> {
  // Cancelled before it runs, as while the program of Codex was looked up: a signal
  // that ended already tells nobody, so it is asked.
  if (signal?.aborted) {
    return { files: [] };
  }
  const child = spawn(codexArgs(folder, job.references));
  const stop = () => child.kill();
  signal?.addEventListener("abort", stop, { once: true });
  const exit = new Promise<number | string>((resolve) => {
    child.on("close", (code) => resolve(code ?? -1));
    child.on("error", (error) => resolve(error.message));
  });
  child.stdin.end(picturePrompt(job));
  const errors: string[] = [];
  const stderr = (async () => {
    for await (const line of lines(child.stderr)) {
      errors.push(line);
    }
  })();
  let thread: string | null = null;
  let said = "";
  // Why the turn ended early, such as at a limit of the plan, which only its events say.
  let failed = "";
  for await (const line of lines(child.stdout)) {
    let event: {
      type?: string;
      thread_id?: string;
      item?: { type?: string; text?: string };
      error?: { message?: string };
      message?: string;
    };
    try {
      event = JSON.parse(line);
    } catch {
      continue;
    }
    if (event.type === "thread.started" && event.thread_id) {
      thread = event.thread_id;
    } else if (
      event.type === "item.completed" &&
      event.item?.type === "agent_message" &&
      event.item.text
    ) {
      said = event.item.text;
    } else if (event.type === "turn.failed" && event.error?.message) {
      failed = event.error.message;
    } else if (event.type === "error" && event.message) {
      errors.push(event.message);
    }
  }
  const ended = await exit;
  await stderr;
  signal?.removeEventListener("abort", stop);
  const files = thread ? list(path.join(home, "generated_images", thread)) : [];
  if (files.length > 0) {
    return { files };
  }
  return {
    why:
      failed ||
      said ||
      errors.at(-1) ||
      (typeof ended === "string" ? ended : `Codex made no picture (${ended}).`),
  };
}
