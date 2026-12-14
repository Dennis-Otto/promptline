/**
 * xTool Studio, which the button "Open in xTool Studio" hands a project to: found where
 * its installer puts it, and started with the path of the file, which it opens in a
 * tab of its own, or in the running one.
 *
 * xTool Studio keeps a tab for each file by its path: a path that a tab has open
 * already only brings that tab to the front, as it was, and xTool Studio never reads
 * the file again, nor watches it. So a new state of a design goes into a file of its
 * own, which opens in a new tab (Project.openInXtool).
 */
import { spawn } from "node:child_process";
import { appendFileSync } from "node:fs";
import path from "node:path";

/** What starts a program, as `child_process.spawn` does, detached from Promptline. */
export type Launch = (program: string, args: readonly string[]) => void;

/** Starts a program on its own, which goes on when Promptline quits. */
export const launchDetached: Launch = (program, args) => {
  spawn(program, [...args], { detached: true, stdio: "ignore" }).unref();
};

/**
 * The program of xTool Studio on this system, as its installer puts it for the user or
 * for all; on macOS the app in Applications; null where it isn't, or on Linux.
 */
export function xtoolProgram(
  platform: NodeJS.Platform,
  env: NodeJS.ProcessEnv,
  exists: (file: string) => boolean,
): string | null {
  const candidates =
    platform === "win32"
      ? [env.LOCALAPPDATA, env.ProgramFiles, env["ProgramFiles(x86)"]]
          .filter((folder): folder is string => Boolean(folder))
          .map((folder) =>
            path.win32.join(
              folder,
              folder === env.LOCALAPPDATA ? "Programs" : "",
              "xTool Studio",
              "xTool Studio.exe",
            ),
          )
      : platform === "darwin"
        ? ["/Applications/xTool Studio.app"]
        : [];
  return candidates.find(exists) ?? null;
}

/**
 * Opens a file in xTool Studio; why not, where it isn't installed. On macOS the app
 * opens it, as a double click would. A test names a file in
 * PROMPTLINE_XTOOL_STAND_IN, which gets the path of each file in place of xTool
 * Studio, a line each, so that no test starts a real one.
 */
export function openInXtool(
  file: string,
  platform: NodeJS.Platform,
  env: NodeJS.ProcessEnv,
  exists: (file: string) => boolean,
  launch: Launch,
): string | null {
  const standIn = env.PROMPTLINE_XTOOL_STAND_IN;
  if (standIn) {
    appendFileSync(standIn, `${file}\n`);
    return null;
  }
  const program = xtoolProgram(platform, env, exists);
  if (!program) {
    return "xTool Studio isn't installed where its installer puts it.";
  }
  if (platform === "darwin") {
    launch("open", ["-a", program, file]);
  } else {
    launch(program, [file]);
  }
  return null;
}
