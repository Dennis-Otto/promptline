import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  claudeProgram,
  installFolders,
  type ProgramSystem,
  pathBeside,
  programFile,
} from "../src/main/agents/programs.ts";
import type { AgentState } from "../src/main/agents/readiness.ts";
import {
  sessionLost,
  setupNeed,
  setupScript,
  terminalStart,
} from "../src/main/agents/setup.ts";
import { chatEventHtml } from "../src/renderer/page.ts";
import { entryFrom } from "../src/shared/chat-log.ts";
import { textOf } from "../src/shared/i18n.ts";
import { tempFolder } from "./temp.ts";

/** A system with these files. */
function system(
  platform: NodeJS.Platform,
  files: readonly string[],
  env: NodeJS.ProcessEnv = {},
): ProgramSystem {
  return {
    platform,
    env,
    home: platform === "win32" ? "C:\\Users\\Ada" : "/Users/ada",
    exists: (file) => files.includes(file),
  };
}

describe("where the programs of the agents are", () => {
  it("finds Claude Code where its installer put it, though the PATH of an app of the Finder lacks it", () => {
    const finder = { PATH: "/usr/bin:/bin:/usr/sbin:/sbin" };
    assert.equal(
      claudeProgram(
        "claude",
        system("darwin", ["/Users/ada/.local/bin/claude"], finder),
      ),
      "/Users/ada/.local/bin/claude",
    );
    assert.equal(
      claudeProgram(
        "claude",
        system("darwin", ["/opt/homebrew/bin/claude"], finder),
      ),
      "/opt/homebrew/bin/claude",
    );
    // Just installed on Windows, whose app that runs has the PATH of before.
    assert.equal(
      claudeProgram(
        "claude",
        system("win32", ["C:\\Users\\Ada\\.local\\bin\\claude.exe"], {
          Path: "C:\\Windows",
        }),
      ),
      "C:\\Users\\Ada\\.local\\bin\\claude.exe",
    );
  });

  it("takes the Claude Code that it finds where the file that the settings name is gone", () => {
    const gone = "/Users/ada/old/claude";
    const found = "/Users/ada/.local/bin/claude";
    assert.equal(
      claudeProgram(gone, system("darwin", [found], { PATH: "/usr/bin" })),
      found,
    );
    assert.equal(
      claudeProgram(
        gone,
        system("darwin", ["/usr/bin/claude"], { PATH: "/usr/bin" }),
      ),
      "claude",
    );
    // With none found, the settings keep what they say, which the error then names.
    assert.equal(claudeProgram(gone, system("darwin", [], {})), gone);
    assert.equal(
      claudeProgram(gone, system("darwin", [gone, found], {})),
      gone,
    );
  });

  it("keeps the command that the PATH has, that the user chose, or that is nowhere", () => {
    const both = ["/usr/bin/claude", "/Users/ada/.local/bin/claude"];
    assert.equal(
      claudeProgram("claude", system("darwin", both, { PATH: "/usr/bin" })),
      "claude",
    );
    assert.equal(
      claudeProgram(
        "claude",
        system("win32", ["C:\\npm\\claude.cmd"], { PATH: "C:\\npm;C:\\x" }),
      ),
      "claude",
    );
    assert.equal(
      claudeProgram("my-claude", system("darwin", both)),
      "my-claude",
    );
    assert.equal(claudeProgram("claude", system("darwin", [])), "claude");
  });

  it("finds a program of npm under the newest Node of nvm, and Codex on the PATH first", () => {
    const folder = "/Users/ada/.nvm/versions/node";
    const nodes = (asked: string) =>
      asked === folder ? ["v9.0.0", "v24.1.0", "v22.3.0"] : [];
    const files = ["v9.0.0", "v22.3.0"].map(
      (node) => `${folder}/${node}/bin/codex`,
    );
    assert.equal(
      programFile("codex", system("linux", files), nodes),
      `${folder}/v22.3.0/bin/codex`,
    );
    assert.equal(
      programFile(
        "codex",
        system("linux", [...files, "/opt/bin/codex"], { PATH: "/opt/bin" }),
        nodes,
      ),
      "/opt/bin/codex",
    );
    assert.equal(programFile("codex", system("linux", []), nodes), null);
    // The folder of nvm as it is on the disk, where the user keeps it.
    const home = tempFolder("promptline-nvm-");
    mkdirSync(path.join(home, "versions", "node", "v24.0.0"), {
      recursive: true,
    });
    const own = { ...system("linux", []), env: { NVM_DIR: home } };
    assert.ok(
      installFolders(own).some((each) => each.endsWith("/node/v24.0.0/bin")),
    );
    assert.ok(
      !installFolders(system("linux", [])).some((each) => each.includes("nvm")),
    );
  });

  it("looks where npm, WinGet and Volta put it on Windows, by the folders that the system names", () => {
    assert.deepEqual(
      installFolders(
        system("win32", [], { APPDATA: "D:\\R", LOCALAPPDATA: "D:\\L" }),
      ),
      [
        "C:\\Users\\Ada\\.local\\bin",
        "D:\\R\\npm",
        "D:\\L\\Microsoft\\WinGet\\Links",
        "D:\\L\\Volta\\bin",
        "C:\\Users\\Ada\\.bun\\bin",
      ],
    );
    assert.equal(
      installFolders(system("win32", []))[1],
      "C:\\Users\\Ada\\AppData\\Roaming\\npm",
    );
  });

  it("puts the folder of a program found in front of the PATH, for the Node beside it", () => {
    const linux = { platform: "linux" as const, env: { PATH: "/usr/bin" } };
    assert.deepEqual(pathBeside("/opt/node/bin/codex", linux), {
      PATH: "/opt/node/bin:/usr/bin",
    });
    assert.deepEqual(pathBeside("/usr/bin/codex", linux), {});
    assert.deepEqual(pathBeside("claude", linux), {});
    assert.deepEqual(pathBeside("/opt/x/codex", { ...linux, env: {} }), {
      PATH: "/opt/x",
    });
    assert.deepEqual(
      pathBeside("C:\\x\\codex.cmd", { platform: "win32", env: {} }),
      {},
    );
  });
});

describe("the setup of an agent in a terminal", () => {
  const text = textOf("en");

  it("installs Claude Code by the installer of Anthropic, then signs in", () => {
    const windows = setupScript("install", "claude", "claude", "win32", text);
    assert.equal(windows.name, "setup.ps1");
    // The mark by which Windows PowerShell reads the letters of the file as UTF-8.
    assert.ok(windows.content.startsWith("\uFEFFWrite-Host '"));
    assert.match(
      windows.content,
      /-Command 'irm https:\/\/claude\.ai\/install\.ps1 \| iex'/,
    );
    assert.match(windows.content, /\.local\\bin\\claude\.exe'/);
    assert.match(windows.content, /& \$program auth login\r\n/);
    const mac = setupScript("install", "claude", "claude", "darwin", text);
    assert.equal(mac.name, "setup.command");
    assert.match(
      mac.content,
      /^#!.*\n[\s\S]*\ncurl -fsSL https:\/\/claude\.ai\/install\.sh \| bash\nprogram="\$HOME\/\.local\/bin\/claude"\n/,
    );
    assert.match(mac.content, /"\$program" auth login\n/);
  });

  it("updates and signs in by the program itself, whatever its folder is called", () => {
    const update = setupScript(
      "update",
      "claude",
      "/Users/o'neil/claude",
      "linux",
      text,
    );
    assert.match(update.content, /program='\/Users\/o'\\''neil\/claude'\n/);
    assert.match(update.content, /"\$program" update\n/);
    assert.doesNotMatch(update.content, /claude\.ai\/install/);
    const codex = setupScript(
      "sign-in",
      "codex",
      "C:\\Users\\O'Neil’s\\codex.exe",
      "win32",
      text,
    );
    assert.match(
      codex.content,
      /\$program = 'C:\\Users\\O''Neil’’s\\codex\.exe'/,
    );
    assert.match(codex.content, /& \$program login\r\n/);
    assert.match(codex.content, /sign-in of Codex/);
  });

  it("opens the terminal of each system, and none where Linux has none that it knows", () => {
    const windows = terminalStart("C:\\a b\\setup.ps1", "win32", () => null);
    assert.equal(windows?.program, "cmd.exe");
    assert.equal(windows?.verbatim, true);
    assert.match(
      windows?.args.at(-1) ?? "",
      /^"start "Promptline" powershell\.exe .*-File "C:\\a b\\setup\.ps1""$/,
    );
    assert.deepEqual(
      terminalStart("/x/setup.command", "darwin", () => null),
      {
        program: "/usr/bin/open",
        args: ["/x/setup.command"],
      },
    );
    assert.deepEqual(
      terminalStart("/x/setup.command", "linux", (name) =>
        name === "konsole" ? "/usr/bin/konsole" : null,
      ),
      { program: "/usr/bin/konsole", args: ["-e", "/x/setup.command"] },
    );
    assert.equal(
      terminalStart("/x/setup.command", "linux", () => null),
      null,
    );
  });
});

describe("why a turn failed", () => {
  const never = async (): Promise<AgentState> =>
    assert.fail("the agent is asked");

  it("is a sign-in or an old version by the words of the agent", async () => {
    for (const said of [
      "Not logged in · Please run /login",
      "OAuth token has expired · Please run /login",
      "Codex ended with 1: Error: Not logged in. Run `codex login` or set CODEX_API_KEY..",
    ]) {
      assert.equal(await setupNeed(said, never), "signed-out", said);
    }
    assert.equal(
      await setupNeed(
        "Claude Code ended with 1: error: unknown option '--replay-user-messages'.",
        never,
      ),
      "outdated",
    );
  });

  it("is else what the agent says of itself, and nothing for the setup where it is ready", async () => {
    const asked = (state: AgentState) =>
      setupNeed("Claude Code ended with 1.", async () => state);
    assert.equal(await asked("missing"), "missing");
    assert.equal(await asked("signed-out"), "signed-out");
    assert.equal(await asked("outdated"), null);
    assert.equal(await asked("ready"), null);
  });

  it("is a session that the agent no longer has", () => {
    assert.ok(
      sessionLost(
        "No conversation found with session ID: 5b1c1a6e-1111-4111-8111-111111111111",
      ),
    );
    assert.ok(
      sessionLost(
        "Codex ended with 1: Error: thread/resume: thread/resume failed: no rollout found for thread id 5b1c (code -32600).",
      ),
    );
    assert.ok(!sessionLost("API Error: 500 Internal server error"));
  });
});

describe("the chat of an agent that can't answer yet", () => {
  it("offers the setup under what it lacks, which the file of the project keeps", () => {
    const entry = {
      type: "error",
      message: "Not <there>",
      setup: true,
    } as const;
    assert.equal(
      chatEventHtml(entry, textOf("de")),
      '<li class="message failure">Not &lt;there&gt;<button type="button" class="chat-setup">Chat einrichten …</button></li>',
    );
    assert.deepEqual(entryFrom(entry), entry);
    assert.deepEqual(entryFrom({ ...entry, setup: "yes" }), {
      type: "error",
      message: "Not <there>",
    });
  });

  it("says what it waits for, with a button that stops it", () => {
    assert.equal(
      chatEventHtml({
        type: "status",
        status: "retry",
        agent: "claude",
        attempt: 3,
        most: 10,
      }),
      '<li class="stall-row" role="status"><span>The service of Claude Code doesn&#39;t answer. New try 3 of 10…</span><button type="button" class="stall-stop">Stop</button></li>',
    );
  });
});
