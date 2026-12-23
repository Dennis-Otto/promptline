/**
 * The projects that the system gives the app to open, as a double click on a file of
 * Promptline does. On Windows and Linux they come on the command line of the app, or
 * of a second start that hands its command line to the app that runs; on macOS by the
 * event open-file. They wait until the window can open them, then open one after the
 * other, each in a tab.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";

/** A project of Promptline, or one of xTool Studio or xTool Creative Space, which Open opens too. */
const PROJECT = /\.(promptline|xc?s)$/i;

/** The path of a file that a desktop of Linux may give as its address, file:///…; else as it is. */
function pathOf(arg: string): string {
  if (!/^file:/i.test(arg)) {
    return arg;
  }
  try {
    return fileURLToPath(arg);
  } catch {
    // The address of another computer has no path here.
    return arg;
  }
}

/**
 * The projects that a command line names, absolute from the folder that it started
 * in. Its program, the folder of the app and the switches of Chromium are none.
 */
export function projectArgs(args: readonly string[], folder: string): string[] {
  return args
    .filter((arg) => !arg.startsWith("-"))
    .map(pathOf)
    .filter((arg) => PROJECT.test(arg))
    .map((arg) => path.resolve(folder, arg));
}

/**
 * The projects given to the app: those that come before the window can open them wait
 * for it; afterwards each opens as it comes, one after the other.
 */
export class GivenFiles {
  #waiting: string[] = [];
  #open: ((file: string) => Promise<unknown>) | null = null;
  #last: Promise<unknown> = Promise.resolve();

  /** Opens these projects, or keeps them until the window can. */
  give(files: readonly string[]): void {
    const open = this.#open;
    if (!open) {
      this.#waiting.push(...files);
      return;
    }
    for (const file of files) {
      this.#last = this.#last
        .then(() => open(file))
        .catch((error: unknown) => {
          console.warn(`${file} couldn't be opened:`, error);
        });
    }
  }

  /** The window opens projects from now on: those given meanwhile first. */
  ready(open: (file: string) => Promise<unknown>): void {
    this.#open = open;
    const waiting = this.#waiting;
    this.#waiting = [];
    this.give(waiting);
  }

  /** Settles once every project given so far has opened, or failed to. */
  settled(): Promise<unknown> {
    return this.#last;
  }
}
