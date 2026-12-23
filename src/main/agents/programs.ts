/**
 * Where the programs of the agents are, beyond the PATH that the app got: an app that
 * macOS opens from the Finder or the Dock gets only the folders of the system, and the
 * installer of Claude Code puts it into a folder that the PATH of an app that runs
 * already lacks. The command of the settings stays as it is where the user changed it.
 */
import { readdirSync } from "node:fs";
import path from "node:path";
import { DEFAULT_SETTINGS } from "../../shared/settings.ts";

/** What the search for a program needs of the system. */
export interface ProgramSystem {
  readonly platform: NodeJS.Platform;
  readonly env: NodeJS.ProcessEnv;
  /** The home folder of the user. */
  readonly home: string;
  exists(file: string): boolean;
}

/** The path functions of the system, also in a test on another. */
function pathOf(platform: NodeJS.Platform): typeof path.posix {
  return platform === "win32" ? path.win32 : path.posix;
}

/** The folders of the PATH. */
function pathFolders({ platform, env }: ProgramSystem): string[] {
  return (env.PATH ?? env.Path ?? "")
    .split(pathOf(platform).delimiter)
    .filter(Boolean);
}

/** The names in a folder; none where it can't be read. */
function namesIn(folder: string): string[] {
  try {
    return readdirSync(folder);
  } catch {
    return [];
  }
}

/**
 * The folders that the installers of the agents use: Anthropic's own, Homebrew, npm with
 * its helpers, WinGet, and every Node of nvm, the newest first.
 */
export function installFolders(
  { platform, env, home }: ProgramSystem,
  names: (folder: string) => string[] = namesIn,
): string[] {
  const { join } = pathOf(platform);
  if (platform === "win32") {
    const roaming = env.APPDATA ?? join(home, "AppData", "Roaming");
    const local = env.LOCALAPPDATA ?? join(home, "AppData", "Local");
    return [
      join(home, ".local", "bin"),
      join(roaming, "npm"),
      join(local, "Microsoft", "WinGet", "Links"),
      join(local, "Volta", "bin"),
      join(home, ".bun", "bin"),
    ];
  }
  const nvm = join(env.NVM_DIR ?? join(home, ".nvm"), "versions", "node");
  return [
    join(home, ".local", "bin"),
    join(home, ".claude", "local"),
    "/opt/homebrew/bin",
    "/usr/local/bin",
    "/home/linuxbrew/.linuxbrew/bin",
    join(home, ".npm-global", "bin"),
    join(home, ".volta", "bin"),
    join(home, ".bun", "bin"),
    join(home, ".local", "share", "mise", "shims"),
    join(home, ".asdf", "shims"),
    ...names(nvm)
      .sort((a, b) => b.localeCompare(a, "en", { numeric: true }))
      .map((version) => join(nvm, version, "bin")),
  ];
}

/** The file of a program in one of the folders, the first that has it; null in none. */
function programIn(
  name: string,
  folders: readonly string[],
  { platform, exists }: ProgramSystem,
): string | null {
  const { join } = pathOf(platform);
  const files = platform === "win32" ? [`${name}.exe`, `${name}.cmd`] : [name];
  for (const folder of folders) {
    for (const file of files) {
      const program = join(folder, file);
      if (exists(program)) {
        return program;
      }
    }
  }
  return null;
}

/** The file of a program: on the PATH, else where its installers put it; null for none. */
export function programFile(
  name: string,
  system: ProgramSystem,
  names?: (folder: string) => string[],
): string | null {
  return (
    programIn(name, pathFolders(system), system) ??
    programIn(name, installFolders(system, names), system)
  );
}

/**
 * The command that starts Claude Code: that of the settings where the user chose one that
 * is there, else the one that the PATH has, else its file where an installer put it.
 */
export function claudeProgram(
  command: string,
  system: ProgramSystem,
  names?: (folder: string) => string[],
): string {
  const known = DEFAULT_SETTINGS.claudeCommand;
  // A file of the settings that is gone, as after an update put it elsewhere, leaves the
  // one that is found by itself, such as that which Install… just put there.
  const gone =
    command !== known &&
    pathOf(system.platform).isAbsolute(command) &&
    !system.exists(command);
  if (command !== known && !gone) {
    return command;
  }
  if (programIn(known, pathFolders(system), system)) {
    return known;
  }
  return programIn(known, installFolders(system, names), system) ?? command;
}

/**
 * The PATH for a program named by its file, with its own folder in front: one that npm
 * installed with nvm or Homebrew starts by the Node beside it, which the PATH of an app of
 * the Finder lacks. Empty where the PATH is right already, as on Windows.
 */
export function pathBeside(
  command: string,
  { platform, env }: Pick<ProgramSystem, "platform" | "env">,
): { readonly PATH?: string } {
  if (platform === "win32" || !path.posix.isAbsolute(command)) {
    return {};
  }
  const folder = path.posix.dirname(command);
  const before = env.PATH ?? "";
  return before.split(":").includes(folder)
    ? {}
    : { PATH: [folder, before].filter(Boolean).join(":") };
}
