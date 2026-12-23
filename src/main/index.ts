// The entry of the main process, which only Electron runs: the E2E test covers it,
// the unit tests cover startApp with fakes of Electron.
import { execFile, spawn } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Worker } from "node:worker_threads";
import {
  app,
  BrowserWindow,
  ClipboardItem,
  clipboard,
  dialog,
  ipcMain,
  Menu,
  nativeImage,
  nativeTheme,
  net,
  protocol,
  safeStorage,
  screen,
  session,
  shell,
  systemPreferences,
} from "electron";
import { type AgentProcess, withTreeKill } from "./agents/claude.ts";
import { notStarted, throughCmd } from "./agents/command-line.ts";
import {
  claudeProgram,
  type ProgramSystem,
  pathBeside,
  programFile,
} from "./agents/programs.ts";
import { setupScript, terminalStart } from "./agents/setup.ts";
import { ProcessWatch } from "./agents/watch.ts";
import type { AgentHost } from "./app/host.ts";
import { startApp } from "./app.ts";
import { c1Cutter } from "./c1/index.ts";
import { chatFolders } from "./chat-files.ts";
import { dataPaths } from "./data-paths.ts";
import { marksCutter, marksLaser, type StandInHost } from "./marks-stand-in.ts";
import { MaterialStore } from "./material-store.ts";
import { o1Printer } from "./o1/index.ts";
import { Problems } from "./problems.ts";
import { ProviderKeys } from "./provider-keys.ts";
import { solidcraftHost } from "./solidcraft/build.ts";
import type { Solidcraft } from "./solidcraft/link.ts";
import type { Updater } from "./updates.ts";
import { WorkPool } from "./work/thread.ts";
import { writtenFiles } from "./written-files.ts";
import { codec, keychain, x1Laser, x1Live } from "./x1/index.ts";

const here = path.dirname(fileURLToPath(import.meta.url));

// The data of the app in a folder of its own where PROMPTLINE_USER_DATA names one, as
// the end-to-end test does, so that a test leaves the settings, the window and the
// copy after a crash of the user's own Promptline alone.
if (process.env.PROMPTLINE_USER_DATA) {
  app.setPath("userData", process.env.PROMPTLINE_USER_DATA);
}

// One Promptline a profile. A second start, as a double click on a project makes while
// the app runs, hands its command line to the app that runs, which opens the project
// in a tab of its window; it ends here, before it touches the processes of the agents
// or the files of the first, which the lock of the profile's folder belongs to.
if (!app.requestSingleInstanceLock()) {
  process.exit(0);
}

/** A folder of its own for the agents, so that they read no CLAUDE.md of another project. */
function agentFolder(): string {
  const folder = path.join(app.getPath("userData"), "agent");
  mkdirSync(folder, { recursive: true });
  return folder;
}

/** Runs a program and gives what it wrote, or nothing where it failed. */
function output(program: string, args: readonly string[]): Promise<string> {
  return new Promise((resolve) => {
    execFile(program, [...args], { windowsHide: true }, (error, stdout) =>
      resolve(error ? "" : String(stdout)),
    );
  });
}

/**
 * The processes of Claude Code that wait for the next message, in a file of the
 * profile: a start after a crash ends those that outlived the app, by their number
 * where their command line still names the configuration of MCP of this profile.
 */
const watchFile = path.join(app.getPath("userData"), "claude-processes.json");
const watch = new ProcessWatch(
  {
    read: () => {
      try {
        return readFileSync(watchFile, "utf8");
      } catch {
        return null;
      }
    },
    write: (text) => writeFileSync(watchFile, text, { mode: 0o600 }),
    alive: (pid) => {
      try {
        process.kill(pid, 0);
        return true;
      } catch (error) {
        return (error as NodeJS.ErrnoException).code === "EPERM";
      }
    },
    commandLine: async (pid) =>
      (process.platform === "win32"
        ? await output("powershell.exe", [
            "-NoProfile",
            "-NonInteractive",
            "-Command",
            `(Get-CimInstance Win32_Process -Filter 'ProcessId=${pid}').CommandLine`,
          ])
        : await output("ps", ["-o", "command=", "-p", String(pid)])
      ).trim() || null,
    end: async (pid) => {
      if (process.platform === "win32") {
        await output("taskkill", ["/pid", String(pid), "/T", "/F"]);
      } else {
        try {
          process.kill(pid);
        } catch {
          // It ended meanwhile.
        }
      }
    },
  },
  process.pid,
);
void watch.sweep();

/** Where the programs of the agents are looked for: on the PATH, and where their installers put them. */
const system: ProgramSystem = {
  platform: process.platform,
  env: process.env,
  home: app.getPath("home"),
  exists: existsSync,
};

/**
 * Starts Claude Code by the command that the settings name, `claude` unless the user
 * changed it, which is looked for beyond the PATH too. On Windows it may be a .cmd, which
 * only cmd.exe runs: throughCmd() holds each argument together there, or the start fails
 * as that of a program that isn't there. The prompt goes in on stdin.
 */
function spawnClaude(
  args: readonly string[],
  named: string,
  environment: Readonly<Record<string, string>> = {},
): AgentProcess {
  const command = claudeProgram(named, system);
  // A tool of Promptline may take minutes, such as the pictures that Codex makes or a
  // view of a large model in SolidCraft, which sends nothing until it is done: Claude
  // Code would give up on a tool that is quiet for 5 minutes. Codex in the chat gets the
  // token of the server here, not on the command line.
  let start: { program: string; args: readonly string[]; env?: object };
  try {
    start =
      process.platform === "win32"
        ? throughCmd((word) => [command, ...args].map(word).join(" "))
        : { program: command, args };
  } catch (error) {
    return notStarted(error as Error);
  }
  const child = spawn(start.program, [...start.args], {
    cwd: agentFolder(),
    stdio: "pipe" as const,
    env: {
      ...process.env,
      ...pathBeside(command, system),
      MCP_TOOL_TIMEOUT: "900000",
      CLAUDE_CODE_MCP_TOOL_IDLE_TIMEOUT: "900000",
      ...environment,
      ...start.env,
    },
    // On Windows, cmd.exe gets its line as it is.
    windowsVerbatimArguments: true,
  });
  // A line written to a process that has just ended fails there, not in the app.
  child.stdin.on("error", () => {});
  // The process of the chat that waits for the next message ends as its input ends,
  // which a crash of the app ends too; the watch ends it at the next start where not.
  const mark = path.join(agentFolder(), "mcp.json");
  if (
    args.includes("--input-format") &&
    args.includes(mark) &&
    child.pid !== undefined
  ) {
    const pid = child.pid;
    watch.started(pid, mark);
    child.on("close", () => watch.ended(pid));
  }
  // On Windows, cmd.exe started claude, whose own processes go with it only by taskkill.
  return withTreeKill(child, process.platform, (pid) => {
    spawn("taskkill", ["/pid", String(pid), "/T", "/F"], { stdio: "ignore" });
  }) as unknown as AgentProcess;
}

/**
 * Opens the terminal of the system with a script that installs an agent, updates it or
 * signs in to it, which the user sees and answers; false where none opens. With
 * PROMPTLINE_NO_TERMINAL, as in the end-to-end test, the script is only written.
 */
function setUp(
  ...[step, agent, program, text]: Parameters<NonNullable<AgentHost["setUp"]>>
): Promise<boolean> {
  const script = setupScript(
    step,
    agent,
    claudeProgram(program, system),
    process.platform,
    text,
  );
  const file = path.join(agentFolder(), script.name);
  writeFileSync(file, script.content, { mode: 0o700 });
  if (process.env.PROMPTLINE_NO_TERMINAL) {
    return Promise.resolve(true);
  }
  const start = terminalStart(file, process.platform, (name) =>
    programFile(name, system),
  );
  if (!start) {
    return Promise.resolve(false);
  }
  return new Promise((resolve) => {
    const child = spawn(start.program, [...start.args], {
      cwd: app.getPath("home"),
      // On Windows, only the window of the terminal shows, not that of the command that opens it.
      windowsHide: true,
      windowsVerbatimArguments: start.verbatim === true,
      env: { ...process.env, ...start.env },
      detached: process.platform !== "win32",
      stdio: "ignore",
    });
    child.on("spawn", () => resolve(true));
    child.on("error", () => resolve(false));
    child.unref();
  });
}

/** A file of the folder that the agents run in, which only the user may read: the configuration of MCP unless named. */
function configFile(content: string, name = "mcp.json"): string {
  const file = path.join(agentFolder(), name);
  writeFileSync(file, content, { mode: 0o600 });
  return file;
}
// The files of the messages of an older Promptline, which emptied them at each start.
rmSync(path.join(agentFolder(), "attachments"), {
  recursive: true,
  force: true,
});

// The errors of the main process, kept for the report of problems: watched only,
// so that one that is thrown still ends the app as it did; a promise refused and
// left is kept and said, as before.
const problems = new Problems(
  path.join(app.getPath("userData"), "problems.json"),
);
process.on("uncaughtExceptionMonitor", (error) =>
  problems.record("app", error),
);
process.on("unhandledRejection", (reason) => {
  problems.record("app", reason);
  console.error(reason);
});

// The user's library of materials, whose example photos the photos of the X1 are
// compared with.
const materials = new MaterialStore(
  path.join(app.getPath("userData"), "materials.json"),
  codec,
);

// The user's X1, and the live video of its cameras.
// While the end-to-end test names photos in PROMPTLINE_MARKS_STAND_IN, they stand in
// for the X1's cameras and the C1's scan when aligning to marks (marks-stand-in.ts).
const marksStandIn: StandInHost = {
  named: () => process.env.PROMPTLINE_MARKS_STAND_IN || undefined,
  read: (file) => readFileSync(file, "utf8"),
  decode: (src) =>
    codec.decode(
      new Uint8Array(Buffer.from(src.slice(src.indexOf(",") + 1), "base64")),
    ),
};
// electron-updater, which reads many files of its own, loads only once the app looks
// for an update or gets one, not before the window opens; what the app sets and
// listens for meanwhile it takes on then. The look at the start waits until the window
// has loaded: loading it holds the main process most of a second, which the first
// requests of the window would wait for.
const UPDATER_AFTER = 8000;
const lateUpdater = (): Updater => {
  const set: Partial<Pick<Updater, "autoDownload" | "autoInstallOnAppQuit">> =
    {};
  const heard: [string, (...args: never[]) => void][] = [];
  let loaded: Promise<Updater> | null = null;
  const real = () => {
    loaded ??= new Promise((settled) =>
      setTimeout(settled, Math.max(0, UPDATER_AFTER - performance.now())),
    )
      .then(() => import("electron-updater"))
      .then(({ default: updater }) => {
        const found = updater.autoUpdater as unknown as Updater;
        Object.assign(found, set);
        for (const [event, listener] of heard) {
          found.on(event, listener);
        }
        return found;
      });
    return loaded;
  };
  return {
    set autoDownload(value: boolean) {
      set.autoDownload = value;
      void loaded?.then((found) => {
        found.autoDownload = value;
      });
    },
    get autoDownload() {
      return set.autoDownload ?? true;
    },
    set autoInstallOnAppQuit(value: boolean) {
      set.autoInstallOnAppQuit = value;
      void loaded?.then((found) => {
        found.autoInstallOnAppQuit = value;
      });
    },
    get autoInstallOnAppQuit() {
      return set.autoInstallOnAppQuit ?? true;
    },
    on(event, listener) {
      if (loaded) {
        void loaded.then((found) => found.on(event, listener));
      } else {
        heard.push([event, listener]);
      }
      return this;
    },
    checkForUpdates: () => real().then((found) => found.checkForUpdates()),
    downloadUpdate: () => real().then((found) => found.downloadUpdate()),
    quitAndInstall: () => {
      void real().then((found) => found.quitAndInstall());
    },
  };
};

// The long work, such as packing a large project, in a thread of its own, which loads
// from the app's archive as the main process does.
// Large pictures of an export are deflated side by side on threads beside it.
const work = new WorkPool(
  () => new Worker(new URL("./work/index.js", import.meta.url)),
);
const laser = marksLaser(
  x1Laser(app.getPath("userData"), () => materials.list(), work),
  marksStandIn,
);
// The link to SolidCraft, whose MCP client (the MCP SDK with zod and ajv) loads only
// once the app first asks SolidCraft something, not before the window opens.
const lateSolidcraft = (
  port: number | undefined,
): Pick<Solidcraft, "status" | "call" | "command"> => {
  let link: Promise<Solidcraft> | null = null;
  const linked = () =>
    (link ??= import("./solidcraft/index.ts").then(({ solidcraft }) =>
      solidcraft(port),
    ));
  return {
    status: () => linked().then((each) => each.status()),
    call: (tool, args, again) =>
      linked().then((each) => each.call(tool, args, again)),
    command: (id, params, again) =>
      linked().then((each) => each.command(id, params, again)),
  };
};

const data = dataPaths(app.getPath("userData"));

startApp(
  {
    app,
    BrowserWindow,
    dialog,
    ipcMain,
    Menu,
    nativeImage,
    nativeTheme,
    net,
    screen,
    protocol,
    session,
    systemPreferences,
    clipboard,
    ClipboardItem,
    shell,
    autoUpdater: lateUpdater(),
  },
  {
    ...data,
    renderer: path.join(here, "..", "renderer"),
    sample: {
      en: path.join(here, "..", "examples", "Promptline.promptline"),
      de: path.join(here, "..", "examples", "Promptline.de.promptline"),
    },
    preload: path.join(here, "..", "preload", "index.cjs"),
    confirmPreload: path.join(here, "..", "preload", "confirm.cjs"),
    nestWorker: path.join(here, "nest-worker.cjs"),
  },
  undefined,
  undefined,
  undefined,
  undefined,
  {
    spawn: spawnClaude,
    programFile: (name) => programFile(name, system),
    setUp,
    configFile,
    attachments: chatFolders(data.chatFiles).sent,
    usage: true,
  },
  undefined,
  laser,
  new ProviderKeys(
    path.join(app.getPath("userData"), "provider-keys.json"),
    safeStorage,
  ),
  // The token of the C1's pairing, sealed by the system's keychain, else kept only while
  // the app runs.
  marksCutter(
    c1Cutter(app.getPath("userData"), codec, keychain, work),
    marksStandIn,
  ),
  problems,
  work,
  materials,
  x1Live(laser),
  // The projects that a double click on their files gives the app to open.
  process.argv,
  process.cwd(),
  // The O1, whose scans have their blanks found in the same thread.
  o1Printer(app.getPath("userData"), codec, work),
  // SolidCraft, which builds the design in 3D; the outlines go through a folder of their own.
  // PROMPTLINE_SOLIDCRAFT_PORT names another port of its window, as for the tests.
  solidcraftHost(
    lateSolidcraft(Number(process.env.PROMPTLINE_SOLIDCRAFT_PORT) || undefined),
    path.join(app.getPath("temp"), "promptline-solidcraft"),
    {
      write: (file, data) => {
        mkdirSync(path.dirname(file), { recursive: true });
        writeFileSync(file, data);
      },
      read: (file) => readFileSync(file),
      codec: nativeImage,
      // What the builds saved, by which a model that the user changed since stays.
      designs: {
        ...writtenFiles(
          path.join(app.getPath("userData"), "solidcraft-files.json"),
        ),
        exists: existsSync,
      },
    },
    // The GIF of an animation, seconds of work, in the thread of the long work.
    (frames, width, height) => work.run("gif", { frames, width, height }),
  ),
);
