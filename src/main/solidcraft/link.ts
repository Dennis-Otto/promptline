/**
 * The link to SolidCraft, the open CAD app that builds the parts of a design in 3D, as
 * decision 0000 says. Promptline finds the app where its installer puts it and starts
 * its window with the port that agents control it by, unless it runs with that port
 * already. Then it talks to it through SolidCraft's own MCP server, which its command
 * line program serves, so that the user watches each part arrive in the window.
 *
 * The program, the port and the MCP client come from outside, so that the tests drive
 * the link without SolidCraft.
 */
import path from "node:path";

/** The port that SolidCraft's window is controlled by, as its own setup of agents uses it. */
export const SOLIDCRAFT_PORT = 27878;

/** How long SolidCraft may take to start its window, in ms. */
export const START_TIME = 60_000;

/**
 * Why SolidCraft can't build: it isn't installed, didn't start, refused, or was closed
 * or stopped answering in the middle of its work.
 */
export type SolidcraftProblem = "missing" | "start" | "failed" | "closed";

/** A problem of SolidCraft, with its kind and the words of SolidCraft where it gave some. */
export class SolidcraftError extends Error {
  readonly problem: SolidcraftProblem;

  constructor(problem: SolidcraftProblem, detail: string) {
    super(detail);
    this.name = "SolidcraftError";
    this.problem = problem;
  }
}

/** The two programs of SolidCraft: its window and its command line. */
export interface SolidcraftPrograms {
  readonly app: string;
  readonly cli: string;
}

/**
 * Where SolidCraft's programs are on this computer, as its installers put them: in the
 * programs of Windows, for all users or for one, in the applications of macOS, or on
 * Linux in /opt or the path. Null where it isn't installed.
 */
export function solidcraftPrograms(
  platform: NodeJS.Platform,
  env: Readonly<Record<string, string | undefined>>,
  exists: (file: string) => boolean,
): SolidcraftPrograms | null {
  const candidates: SolidcraftPrograms[] =
    platform === "win32"
      ? [
          env.ProgramFiles,
          env.LOCALAPPDATA && path.win32.join(env.LOCALAPPDATA, "Programs"),
        ]
          .filter((folder): folder is string => Boolean(folder))
          .map((folder) => ({
            app: path.win32.join(folder, "SolidCraft", "solidcraft.exe"),
            cli: path.win32.join(folder, "SolidCraft", "solidcraft-cli.exe"),
          }))
      : platform === "darwin"
        ? [
            "/Applications/SolidCraft.app/Contents/MacOS",
            env.HOME &&
              path.posix.join(
                env.HOME,
                "Applications/SolidCraft.app/Contents/MacOS",
              ),
          ]
            .filter((folder): folder is string => Boolean(folder))
            .map((folder) => ({
              app: path.posix.join(folder, "solidcraft"),
              cli: path.posix.join(folder, "solidcraft-cli"),
            }))
        : ["/opt/SolidCraft", "/opt/solidcraft", ...(env.PATH ?? "").split(":")]
            .filter(Boolean)
            .map((folder) => ({
              app: path.posix.join(folder, "solidcraft"),
              cli: path.posix.join(folder, "solidcraft-cli"),
            }));
  return (
    candidates.find(
      (programs) => exists(programs.app) && exists(programs.cli),
    ) ?? null
  );
}

/** A reply of a tool of SolidCraft: its words, what it says as data, and its pictures. */
export interface SolidcraftReply {
  readonly text: string;
  readonly data: unknown;
  /** The pictures, such as a screenshot of the window, as PNG. */
  readonly pictures: readonly Uint8Array[];
}

/** A talk with SolidCraft's MCP server: a tool by its name with its arguments. */
export interface SolidcraftSession {
  call(
    tool: string,
    args: Readonly<Record<string, unknown>>,
  ): Promise<SolidcraftReply>;
  close(): Promise<void>;
}

/** What the link needs of the computer. */
export interface SolidcraftDeps {
  /** SolidCraft's programs, or null where it isn't installed. */
  programs(): SolidcraftPrograms | null;
  /** Whether something listens on a port of this computer. */
  listening(port: number): Promise<boolean>;
  /** Starts a program by itself, so that it stays open when Promptline closes. */
  launch(program: string, args: readonly string[]): void;
  /** Opens a talk with SolidCraft's MCP server, which the command line serves. */
  open(cli: string, args: readonly string[]): Promise<SolidcraftSession>;
  /** Waits a while, in ms. */
  wait(ms: number): Promise<void>;
}

/** The link to SolidCraft's window. */
export class Solidcraft {
  readonly #deps: SolidcraftDeps;
  readonly #port: number;
  #session: Promise<SolidcraftSession> | null = null;

  constructor(deps: SolidcraftDeps, port = SOLIDCRAFT_PORT) {
    this.#deps = deps;
    this.#port = port;
  }

  /** Whether SolidCraft is installed, and whether its window runs with its port. */
  async status(): Promise<{ installed: boolean; running: boolean }> {
    const installed = this.#deps.programs() !== null;
    return {
      installed,
      running: installed && (await this.#deps.listening(this.#port)),
    };
  }

  /** The talk with SolidCraft, its window started first where it doesn't run. */
  session(): Promise<SolidcraftSession> {
    this.#session ??= this.#start().catch((error: unknown) => {
      this.#session = null;
      throw error;
    });
    return this.#session;
  }

  async #start(): Promise<SolidcraftSession> {
    const programs = this.#deps.programs();
    if (!programs) {
      throw new SolidcraftError(
        "missing",
        "SolidCraft isn't installed on this computer.",
      );
    }
    if (!(await this.#deps.listening(this.#port))) {
      this.#deps.launch(programs.app, ["--control", String(this.#port)]);
      let waited = 0;
      while (!(await this.#deps.listening(this.#port))) {
        if (waited >= START_TIME) {
          throw new SolidcraftError(
            "start",
            `SolidCraft didn't open its window within ${START_TIME / 1000} seconds.`,
          );
        }
        await this.#deps.wait(500);
        waited += 500;
      }
    }
    return this.#deps.open(programs.cli, [
      "mcp",
      "--connect",
      `127.0.0.1:${this.#port}`,
      "--structured",
      "--all-tools",
      "--allow-any-path",
    ]);
  }

  /**
   * A tool of SolidCraft by its name; a SolidcraftError with SolidCraft's words where it
   * fails. A talk that broke, as when the user closed the window, starts again once,
   * unless `again` is false, as in the middle of a work (oneWork).
   */
  async call(
    tool: string,
    args: Readonly<Record<string, unknown>> = {},
    again = true,
  ): Promise<SolidcraftReply> {
    for (let attempt = 0; ; attempt += 1) {
      const session = await this.session();
      try {
        return await session.call(tool, args);
      } catch (error) {
        if (error instanceof SolidcraftError) {
          throw error;
        }
        const words = String((error as Error).message ?? error);
        if (attempt > 0) {
          throw new SolidcraftError("failed", words);
        }
        // The talk broke: a new one, with the window started again where it closed.
        this.#session = null;
        await session.close().catch(() => undefined);
        if (!again) {
          throw new SolidcraftError(
            "closed",
            `SolidCraft was closed or stopped answering in the middle of its work (${words}): what it had made so far isn't whole, so ask for it again.`,
          );
        }
      }
    }
  }

  /** A command of SolidCraft by its id with its parameters. */
  command(
    id: string,
    params: Readonly<Record<string, unknown>> = {},
    again = true,
  ): Promise<SolidcraftReply> {
    return this.call("call_command", { id, params }, again);
  }

  /** Ends the talk; the window stays open. */
  async close(): Promise<void> {
    const session = this.#session;
    this.#session = null;
    if (session) {
      await (await session.catch(() => null))?.close();
    }
  }
}

/**
 * The link for one work of several steps, such as a build: SolidCraft starts again only
 * for the first of them. A window that closes later takes along what the steps before
 * made in it, and the steps after would go into the empty design of a new window: the
 * work fails then, and so does each step after it, at once.
 */
export function oneWork(
  link: Pick<Solidcraft, "call" | "command">,
): Pick<Solidcraft, "call" | "command"> {
  let begun = false;
  let closed: SolidcraftError | null = null;
  const step = async (
    take: (again: boolean) => Promise<SolidcraftReply>,
  ): Promise<SolidcraftReply> => {
    if (closed) {
      throw closed;
    }
    const first = !begun;
    begun = true;
    try {
      return await take(first);
    } catch (error) {
      if (error instanceof SolidcraftError && error.problem === "closed") {
        closed = error;
      }
      throw error;
    }
  };
  return {
    call: (tool, args) => step((again) => link.call(tool, args, again)),
    command: (id, params) => step((again) => link.command(id, params, again)),
  };
}
