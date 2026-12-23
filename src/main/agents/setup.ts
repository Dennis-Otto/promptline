/**
 * What the setup does for an agent that isn't there, isn't signed in or is too old: it
 * opens a window of the terminal that runs the agent's own installer, update or sign-in,
 * so that the user sees each command and what it says, and answers the agent itself.
 * Promptline sees nothing of the sign-in, and asks the agent afterwards whether it is
 * ready. Plain functions, which src/main/index.ts runs.
 */
import type { MessageKey, Text } from "../../shared/i18n.ts";
import { throughCmd } from "./command-line.ts";
import type { AgentState } from "./readiness.ts";

/** What the setup may do: install the agent and sign in, bring it up to date, or sign in. */
export const SETUP_STEPS = ["install", "update", "sign-in"] as const;
export type SetupStep = (typeof SETUP_STEPS)[number];

/** The agents that the setup knows, by the names of the settings. */
export type SetupAgent = "claude" | "codex";

/** The installers of Claude Code as Anthropic documents them, at code.claude.com/docs/en/setup. */
export const CLAUDE_INSTALLERS = {
  windows: "irm https://claude.ai/install.ps1 | iex",
  posix: "curl -fsSL https://claude.ai/install.sh | bash",
} as const;

/** The page that says how Codex is installed, which has more ways than one. */
export const CODEX_PAGE = "https://github.com/openai/codex";

/** A script for the terminal, by the name of its file. */
export interface SetupScript {
  readonly name: string;
  readonly content: string;
}

/** The arguments by which an agent does a step itself, once it is there. */
function stepArgs(agent: SetupAgent, step: SetupStep): readonly string[] {
  if (step === "update") {
    return ["update"];
  }
  return agent === "claude" ? ["auth", "login"] : ["login"];
}

/** What the window of the terminal says before a step. */
const INTRO: Readonly<Record<SetupStep, MessageKey>> = {
  install: "setup.terminal.install",
  update: "setup.terminal.update",
  "sign-in": "setup.terminal.signIn",
};

/**
 * The script of a step for the terminal of the system: PowerShell on Windows, else the
 * shell. An installation goes on with the sign-in. `program` is the file or the command of
 * the agent; an installation takes the one that the installer of Anthropic puts there.
 */
export function setupScript(
  step: SetupStep,
  agent: SetupAgent,
  program: string,
  platform: NodeJS.Platform,
  text: Text,
): SetupScript {
  const args = stepArgs(agent, step).join(" ");
  const name = agent === "claude" ? "Claude Code" : "Codex";
  const intro = text(INTRO[step], { agent: name });
  const failed = text("setup.terminal.failed", { agent: name });
  const close = text("setup.terminal.close");
  if (platform === "win32") {
    // PowerShell ends a text at each of these marks, unless it stands twice.
    const quoted = (words: string) => `'${words.replace(/['‘’‚‛]/g, "$&$&")}'`;
    const say = (words: string) => `Write-Host ${quoted(words)}`;
    const install = CLAUDE_INSTALLERS.windows;
    const lines =
      step === "install"
        ? [
            say(`> ${install}`),
            `powershell.exe -NoProfile -ExecutionPolicy Bypass -Command ${quoted(install)}`,
            "$program = Join-Path $HOME '.local\\bin\\claude.exe'",
          ]
        : [`$program = ${quoted(program)}`];
    return {
      name: "setup.ps1",
      // With the mark that has Windows PowerShell read its letters as UTF-8.
      content: `\uFEFF${[
        say(intro),
        "Write-Host ''",
        ...lines,
        "if (Get-Command $program -ErrorAction SilentlyContinue) {",
        `  & $program ${args}`,
        "} else {",
        `  ${say(failed)}`,
        "}",
        "Write-Host ''",
        `Read-Host ${quoted(close)}`,
        "",
      ].join("\r\n")}`,
    };
  }
  const quoted = (words: string) => `'${words.replaceAll("'", "'\\''")}'`;
  const say = (words: string) => `echo ${quoted(words)}`;
  const install = CLAUDE_INSTALLERS.posix;
  const lines =
    step === "install"
      ? [say(`$ ${install}`), install, 'program="$HOME/.local/bin/claude"']
      : [`program=${quoted(program)}`];
  return {
    // The name by which macOS opens it in its terminal.
    name: "setup.command",
    content: [
      "#!/usr/bin/env bash",
      say(intro),
      "echo",
      ...lines,
      'if command -v "$program" >/dev/null; then',
      // A program of npm finds its Node beside it.
      '  case "$program" in /*) PATH="$(dirname "$program"):$PATH" ;; esac',
      `  "$program" ${args}`,
      "else",
      `  ${say(failed)}`,
      "fi",
      "echo",
      `read -r -p ${quoted(`${close} `)} _`,
      "",
    ].join("\n"),
  };
}

/** The terminals of Linux with how each takes a program to run, those that the user chose first. */
const TERMINALS: readonly (readonly [program: string, ...string[]])[] = [
  ["x-terminal-emulator", "-e"],
  ["ptyxis", "--"],
  ["gnome-terminal", "--"],
  ["kgx", "-e"],
  ["konsole", "-e"],
  ["xfce4-terminal", "-x"],
  ["kitty"],
  ["alacritty", "-e"],
  ["xterm", "-e"],
];

/** A program with its arguments; `verbatim` where Windows gets them as they are, with `env` beside its environment. */
export interface TerminalStart {
  readonly program: string;
  readonly args: readonly string[];
  readonly env?: Readonly<Record<string, string>>;
  readonly verbatim?: true;
}

/** How the terminal of the system runs a script; null where Linux has none that is known. */
export function terminalStart(
  script: string,
  platform: NodeJS.Platform,
  find: (program: string) => string | null,
): TerminalStart | null {
  if (platform === "win32") {
    // "start" opens a window of its own, whose keys and words are the script's.
    return {
      ...throughCmd(
        (word) =>
          `start "Promptline" powershell.exe -NoProfile -ExecutionPolicy Bypass -File ${word(script)}`,
      ),
      verbatim: true,
    };
  }
  if (platform === "darwin") {
    return { program: "/usr/bin/open", args: [script] };
  }
  for (const [name, ...args] of TERMINALS) {
    const program = find(name);
    if (program) {
      return { program, args: [...args, script] };
    }
  }
  return null;
}

/** What says that the agent isn't signed in, or no longer: words for its own terminal, which the chat has none of. */
const SIGN_IN = /please run \/login|\bcodex login\b/i;

/** What a program says of an option of the chat that it is too old for. */
const UNKNOWN_OPTION = /\bunknown option\b|\bunexpected argument\b/i;

/**
 * Why a turn failed where the setup helps, by what the agent said and by whether it is
 * ready, as `ask` finds out; null where it is, whose own words then say more.
 */
export async function setupNeed(
  said: string,
  ask: () => Promise<AgentState>,
): Promise<Exclude<AgentState, "ready"> | null> {
  if (SIGN_IN.test(said)) {
    return "signed-out";
  }
  if (UNKNOWN_OPTION.test(said)) {
    return "outdated";
  }
  const state = await ask();
  return state === "missing" || state === "signed-out" ? state : null;
}

/** What Claude Code and Codex say of a session that they no longer have. */
const LOST =
  /no conversation found with session id|no rollout found for thread/i;

/**
 * Whether an agent failed as it no longer has the session of the chat: Claude Code keeps
 * one for 30 days, and each has only those of its own computer.
 */
export function sessionLost(said: string): boolean {
  return LOST.test(said);
}
