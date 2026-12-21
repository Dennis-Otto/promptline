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
import { once } from "node:events";
import { appendFileSync } from "node:fs";
import path from "node:path";
import { type Text, textOf } from "../shared/i18n.ts";

/**
 * What starts a program, as `child_process.spawn` does, detached from Promptline: null
 * once it runs, else why the system didn't start it.
 */
export type Launch = (
  program: string,
  args: readonly string[],
) => Promise<string | null>;

/**
 * Starts a program on its own, which goes on when Promptline quits. Windows refuses one
 * that is set to run as an administrator, or that another program blocks: spawn throws
 * for some of these, and tells others by an event, which without a listener would be an
 * error of the whole main process.
 */
export const launchDetached: Launch = async (program, args) => {
  try {
    const child = spawn(program, [...args], {
      detached: true,
      stdio: "ignore",
    });
    await once(child, "spawn");
    child.unref();
    return null;
  } catch (error) {
    return (error as Error).message;
  }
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
 * Opens a file in xTool Studio; why not, where it isn't installed or doesn't start. On
 * macOS the app opens it, as a double click would. A test names a file in
 * PROMPTLINE_XTOOL_STAND_IN, which gets the path of each file in place of xTool
 * Studio, a line each, so that no test starts a real one.
 */
export async function openInXtool(
  file: string,
  platform: NodeJS.Platform,
  env: NodeJS.ProcessEnv,
  exists: (file: string) => boolean,
  launch: Launch,
  text: Text = textOf("en"),
): Promise<string | null> {
  const standIn = env.PROMPTLINE_XTOOL_STAND_IN;
  if (standIn) {
    appendFileSync(standIn, `${file}\n`);
    return null;
  }
  const program = xtoolProgram(platform, env, exists);
  if (!program) {
    return text("xtool.notInstalled");
  }
  const why = await (platform === "darwin"
    ? launch("open", ["-a", program, file])
    : launch(program, [file]));
  return why && text("xtool.notStarted", { why, file });
}
