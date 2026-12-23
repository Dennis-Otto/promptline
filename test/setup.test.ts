import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { AgentProcess } from "../src/main/agents/claude.ts";
import {
  claudeSignedIn,
  finished,
  readiness,
} from "../src/main/agents/readiness.ts";
import {
  type AgentSetups,
  setupSheetHtml,
} from "../src/renderer/setup-sheet.ts";
import { MACHINES } from "../src/shared/document/machines.ts";
import { startDocument } from "../src/shared/document/start.ts";
import {
  checkSettings,
  DEFAULT_SETTINGS,
  startMachineOf,
} from "../src/shared/settings.ts";

async function* chunks(text: string) {
  if (text) {
    yield Buffer.from(text);
  }
}

/** A process that writes the text and ends with the code, or fails to start, or never ends. */
function fakeProcess(
  output: string,
  code: number | null | "error" | "hang" = 0,
): { child: AgentProcess; run: { killed: boolean; input: string | null } } {
  const run = { killed: false, input: null as string | null };
  const child = {
    stdin: { end: (text: string) => (run.input = text) },
    stdout: chunks(output),
    stderr: chunks("noise"),
    on: (event: string, listener: (value: unknown) => void) => {
      if (event === "close" && typeof code !== "string") {
        setImmediate(() => listener(code));
      }
      if (event === "error" && code === "error") {
        setImmediate(() => listener(new Error("ENOENT")));
      }
    },
    kill: () => {
      run.killed = true;
    },
  } as unknown as AgentProcess;
  return { child, run };
}

describe("whether the agents of the chat are ready", () => {
  it("reads what a process wrote and how it ended, and gives up on one that hangs", async () => {
    const done = fakeProcess("out", 3);
    assert.deepEqual(await finished(done.child), { code: 3, out: "out" });
    assert.equal(done.run.input, "");
    assert.equal(await finished(fakeProcess("", "error").child), null);
    const hanging = fakeProcess("", "hang");
    assert.equal(
      await finished(hanging.child, 5, (go) => setImmediate(go)),
      null,
    );
    assert.equal(hanging.run.killed, true);
    // One that ended before the time is up isn't killed when it is.
    const quick = fakeProcess("quick", 0);
    let late: () => void = () => {};
    assert.deepEqual(
      await finished(quick.child, 5, (go) => {
        late = go;
      }),
      { code: 0, out: "quick" },
    );
    late();
    assert.equal(quick.run.killed, false);
    // A stream that breaks still ends the reading.
    const broken = {
      ...fakeProcess("", 0).child,
      stdout: (async function* () {
        yield* [];
        throw new Error("broken");
      })(),
      stderr: (async function* () {
        yield* [];
        throw new Error("broken");
      })(),
      on: (event: string, listener: (value: unknown) => void) => {
        if (event === "close") setImmediate(() => listener(0));
      },
    } as unknown as AgentProcess;
    assert.deepEqual(await finished(broken), { code: 0, out: "" });
  });

  it("reads only whether Claude Code is signed in", () => {
    assert.equal(claudeSignedIn('{"loggedIn":true,"email":"x"}'), true);
    assert.equal(claudeSignedIn('{"loggedIn":false}'), false);
    assert.equal(claudeSignedIn('{"loggedIn":"yes"}'), null);
    assert.equal(claudeSignedIn("null"), null);
    assert.equal(claudeSignedIn("error: unknown command"), null);
  });

  it("asks Claude Code and Codex, each by its own command", async () => {
    const asked: string[] = [];
    const answers: Record<string, [string, number | "error"]> = {
      "claude auth status": ['{"loggedIn":true}', 0],
      "codex login status": ["Logged in using ChatGPT", 0],
    };
    const run = (args: readonly string[], program: string) => {
      const command = [program, ...args].join(" ");
      asked.push(command);
      const [output, code] = answers[command] ?? ["", 1];
      return fakeProcess(output, code).child;
    };
    assert.deepEqual(await readiness(run, "claude", "codex"), {
      claude: "ready",
      codex: "ready",
    });
    assert.deepEqual(asked, ["claude auth status", "codex login status"]);
    // Signed out, both; an older Claude Code that knows no auth status but its version.
    answers["claude auth status"] = ['{"loggedIn":false}', 0];
    answers["codex login status"] = ["Not logged in", 1];
    assert.deepEqual(await readiness(run, "claude", "codex"), {
      claude: "signed-out",
      codex: "signed-out",
    });
    answers["claude auth status"] = ["error: unknown command 'auth'", 1];
    answers["claude --version"] = ["1.0.3 (Claude Code)", 0];
    assert.deepEqual(await readiness(run, "claude", null), {
      claude: "outdated",
      codex: "missing",
    });
    // Not there: the command fails, or it doesn't start at all.
    answers["claude --version"] = ["not recognized", 1];
    assert.equal((await readiness(run, "claude", null)).claude, "missing");
    answers["claude auth status"] = ["", "error"];
    answers["claude --version"] = ["", "error"];
    assert.equal((await readiness(run, "claude", null)).claude, "missing");
  });
});

describe("the machine of new documents", () => {
  it("is one of xTool or of the user's own, and the X1 where it is gone", () => {
    const own = {
      id: "own-falcon",
      name: "Falcon",
      width: 400,
      height: 415,
      finest: 0.1,
      linesPerMm: 10,
      processes: ["cut" as const],
    };
    assert.equal(startMachineOf(DEFAULT_SETTINGS).id, "x1");
    const c1 = checkSettings(DEFAULT_SETTINGS, { startMachine: "c1" });
    assert.equal(startMachineOf(c1.settings).id, "c1");
    assert.equal(
      startMachineOf({
        ...DEFAULT_SETTINGS,
        machines: [own],
        startMachine: "own-falcon",
      }),
      own,
    );
    assert.equal(
      startMachineOf({ ...DEFAULT_SETTINGS, startMachine: "own-gone" }).id,
      "x1",
    );
    assert.deepEqual(
      checkSettings(DEFAULT_SETTINGS, { startMachine: "Not An Id" }).refused,
      ["startMachine"],
    );
    assert.equal(
      checkSettings(DEFAULT_SETTINGS, { welcomed: true }).settings.welcomed,
      true,
    );
    // A new document on its working area, by the id of its machine: the tools of the C1 and
    // the modules of the X1 ask for it.
    const onC1 = startDocument("de", MACHINES[1]);
    assert.deepEqual(onC1.artboard, {
      width: 304.8,
      height: 304.8,
      machine: "c1",
    });
    assert.deepEqual(
      onC1.layers.map((layer) => layer.name),
      ["Schnitt", "Gravur"],
    );
    assert.deepEqual(startDocument("en", own).artboard, {
      width: 400,
      height: 415,
      machine: "own-falcon",
    });
    assert.deepEqual(startDocument().artboard, {
      width: 615,
      height: 320,
      machine: "x1",
    });
    // The O1 prints, on a layer of its own; round a cup it names its machine, as the
    // cup gives the size.
    const [, , o1, , rotary] = MACHINES;
    const onO1 = startDocument("de", o1);
    assert.deepEqual(onO1.artboard, {
      width: 330,
      height: 420,
      machine: "o1",
    });
    assert.deepEqual(
      onO1.layers.map((layer) => [layer.name, layer.process]),
      [["Druck", "print-and-cut"]],
    );
    assert.deepEqual(startDocument("en", rotary).artboard, {
      width: 314.16,
      height: 150,
      machine: "o1-rotary",
    });
    assert.equal(startDocument("en", rotary).layers[0]?.name, "Print");
  });
});

describe("the setup of the first start", () => {
  it("shows the choices of the settings and asks the agents, then shows each state", () => {
    const asking = setupSheetHtml(
      { language: "de", startMachine: "c1" },
      null,
      "de",
    );
    // First how one works here, each step with the icon of its button in the window.
    assert.deepEqual(
      [
        ...asking.matchAll(
          /<li class="setup-step"><svg class="lucide setup-step-icon"[\s\S]*?<\/svg><strong>([^<]+)<\/strong><span class="setup-step-text">[^<]+<\/span><\/li>/g,
        ),
      ].map(([, step]) => step),
      ["Beschreiben", "Prüfen", "Herstellen"],
    );
    assert.match(asking, /<option value="de" selected>Deutsch<\/option>/);
    assert.match(
      asking,
      /<option value="c1" selected>xTool C1 · Schneideplotter<\/option>/,
    );
    assert.match(
      asking,
      /<option value="o1-small">xTool O1 · Drucker, kleine Platte<\/option>/,
    );
    assert.match(
      asking,
      /data-agent="claude" data-state="checking">[\s\S]*?Wird geprüft/,
    );
    assert.match(asking, /data-setup="recheck" disabled>Erneut prüfen/);
    assert.match(
      asking,
      /type="submit" class="default" data-setup="done">Los geht’s/,
    );
    const ready = setupSheetHtml(
      { language: "system", startMachine: "x1" },
      { claude: "signed-out", codex: "missing" },
    );
    assert.match(ready, /<option value="system" selected>/);
    assert.match(ready, /<option value="x1" selected>xTool X1 · laser/);
    assert.match(
      ready,
      /data-agent="claude" data-state="signed-out">[\s\S]*?not signed in with your plan yet<\/span><button type="button" class="setup-step-button" data-setup="agent" data-step="sign-in">Sign In…</,
    );
    assert.match(
      ready,
      /data-agent="codex" data-state="missing">[\s\S]*?optional, for ChatGPT/,
    );
    assert.match(ready, /data-setup="recheck">Check again/);
    assert.match(ready, /data-setup="devices">Pair a device…/);
  });

  it("offers what each agent needs, and says how that stands once the user began it", () => {
    const row = (
      claude: "missing" | "outdated" | "ready",
      setups: AgentSetups = {},
    ) =>
      /<li class="setup-agent" data-agent="claude".*?<\/li>/.exec(
        setupSheetHtml(
          { language: "en", startMachine: "x1" },
          { claude, codex: "missing" },
          "en",
          setups,
        ),
      )?.[0] ?? "";
    assert.match(row("missing"), /needs a paid plan of Claude/);
    assert.match(row("missing"), /data-step="install">Install…</);
    assert.match(row("outdated"), /data-step="update">Update…</);
    assert.doesNotMatch(row("ready"), /<button/);
    assert.match(
      row("missing", { claude: "waiting" }),
      /Go on in the terminal that opened[^<]*<\/span><button/,
    );
    assert.match(
      row("missing", { claude: "refused" }),
      /No terminal opened\. Follow code\.claude\.com/,
    );
    // Done meanwhile, whatever was begun.
    assert.match(row("ready", { claude: "waiting" }), />Ready</);
    assert.match(
      setupSheetHtml(
        { language: "en", startMachine: "x1" },
        { claude: "ready", codex: "missing" },
      ),
      /data-agent="codex"[\s\S]*?data-step="install">How to Install</,
    );
  });

  it("asks what lies in the laser, and nothing where no laser works", () => {
    const sheet = (materials?: string) =>
      setupSheetHtml(
        { language: "en", startMachine: "x1" },
        null,
        "en",
        {},
        materials,
      );
    assert.match(
      sheet('<select name="start-material"></select>'),
      /name="startMachine">.*<\/select><\/label><label class="setting" title="Gives every layer[^"]+"><span>Material in it<\/span><select name="start-material">/,
    );
    assert.doesNotMatch(sheet(), /Material in it/);
  });
});
