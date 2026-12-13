import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import type { AgentProcess } from "../src/main/agents/claude.ts";
import {
  codexArgs,
  codexHome,
  codexProgram,
  generatePictures,
  keptProgram,
  namedFirst,
  outputOf,
  picturePrompt,
  picturesIn,
  windowsCodexPackage,
} from "../src/main/agents/codex.ts";
import { chatPictures, pickedPlace, pictureUrl } from "../src/main/pictures.ts";

/** A PNG of the size at 10 pixels a mm. */
function png(width: number, height: number): Uint8Array {
  const u32 = (value: number) => [
    (value >>> 24) & 255,
    (value >>> 16) & 255,
    (value >>> 8) & 255,
    value & 255,
  ];
  const chunk = (type: string, data: number[]) => [
    ...u32(data.length),
    ...type.split("").map((character) => character.charCodeAt(0)),
    ...data,
    0,
    0,
    0,
    0,
  ];
  return new Uint8Array([
    0x89,
    0x50,
    0x4e,
    0x47,
    0x0d,
    0x0a,
    0x1a,
    0x0a,
    ...chunk("IHDR", [...u32(width), ...u32(height), 8, 6, 0, 0, 0]),
    ...chunk("pHYs", [...u32(10_000), ...u32(10_000), 1]),
    ...chunk("IDAT", [0]),
    ...chunk("IEND", []),
  ]);
}

/** A process of Codex that prints the lines, and ends as given. */
function codex(
  out: string[],
  end: { code?: number | null; error?: string } = { code: 0 },
  err: string[] = [],
) {
  const seen = { args: [] as readonly string[], prompt: "", killed: false };
  const spawn = (args: readonly string[]): AgentProcess => {
    seen.args = args;
    const listeners: Record<string, (value: never) => void> = {};
    const stream = async function* (lines: string[]) {
      for (const line of lines) {
        yield `${line}\n`;
      }
      // The process ends once its output did.
      queueMicrotask(() =>
        end.error === undefined
          ? listeners.close?.((end.code ?? null) as never)
          : listeners.error?.(new Error(end.error) as never),
      );
    };
    return {
      stdin: { end: (text: string) => (seen.prompt = text) },
      stdout: stream(out),
      stderr: (async function* () {
        yield* err.map((line) => `${line}\n`);
      })(),
      on: (event: string, listener: (value: never) => void) => {
        listeners[event] = listener;
      },
      kill: () => (seen.killed = true),
    } as unknown as AgentProcess;
  };
  return { spawn, seen };
}

const started = JSON.stringify({ type: "thread.started", thread_id: "t-1" });
const said = (text: string) =>
  JSON.stringify({
    type: "item.completed",
    item: { type: "agent_message", text },
  });

describe("the pictures of Codex", () => {
  it("finds Codex where it is named, in its app on Windows or macOS", async () => {
    const exists = (file: string) => file.includes("codex");
    const none = async () => null;
    assert.equal(
      await codexProgram(
        "linux",
        { PROMPTLINE_CODEX: "/opt/codex" },
        exists,
        none,
      ),
      "/opt/codex",
    );
    assert.equal(
      await codexProgram(
        "win32",
        {},
        exists,
        async () => "C:\\Apps\\OpenAI.Codex_1",
      ),
      "C:\\Apps\\OpenAI.Codex_1\\app\\resources\\codex.exe",
    );
    assert.equal(await codexProgram("win32", {}, exists, none), null);
    assert.equal(
      await codexProgram("darwin", { PROMPTLINE_CODEX: "/gone" }, exists, none),
      "/Applications/Codex.app/Contents/Resources/codex",
    );
    assert.equal(await codexProgram("linux", {}, exists, none), null);
    assert.equal(await codexProgram("darwin", {}, () => false, none), null);
  });

  it("asks Windows for the folder of the app, and lives without it", async () => {
    assert.equal(
      await windowsCodexPackage(async () => "C:\\Apps\\Codex\r\n"),
      "C:\\Apps\\Codex",
    );
    assert.equal(await windowsCodexPackage(async () => "  "), null);
    assert.equal(
      await windowsCodexPackage(async () => {
        throw new Error("no powershell");
      }),
      null,
    );
    // What a program writes, on every system.
    assert.equal(
      await outputOf(process.execPath, ["-e", "process.stdout.write('codex')"]),
      "codex",
    );
    assert.equal(codexHome({ CODEX_HOME: "/data/codex" }), "/data/codex");
    assert.equal(codexHome({}, "/home/me"), path.join("/home/me", ".codex"));
  });

  it("keeps the program found, and looks again once it is gone or wasn't there", async () => {
    const there = new Set(["C:\\Codex_1\\codex.exe"]);
    const answers: (string | null)[] = [
      null,
      "C:\\Codex_1\\codex.exe",
      "C:\\Codex_2\\codex.exe",
    ];
    let asked = 0;
    const program = keptProgram(
      async () => {
        asked += 1;
        return answers.shift() ?? null;
      },
      (file) => there.has(file),
    );
    // Not installed yet: asked again the next time.
    assert.equal(await program(), null);
    // Those who ask at once wait for the same lookup.
    const [first, second] = await Promise.all([program(), program()]);
    assert.equal(first, "C:\\Codex_1\\codex.exe");
    assert.equal(second, first);
    assert.equal(asked, 2);
    // Kept while it is there.
    assert.equal(await program(), "C:\\Codex_1\\codex.exe");
    assert.equal(asked, 2);
    // An update moved it: looked up again.
    there.clear();
    there.add("C:\\Codex_2\\codex.exe");
    assert.equal(await program(), "C:\\Codex_2\\codex.exe");
    assert.equal(asked, 3);
  });

  it("takes the program that PROMPTLINE_CODEX names at once, even one named later", async () => {
    const there = new Set([
      "C:\\Codex_1\\codex.exe",
      "C:\\Stand-in\\codex.cmd",
    ]);
    let asked = 0;
    const env: NodeJS.ProcessEnv = {};
    const program = namedFirst(
      env,
      (file) => there.has(file),
      async () => {
        asked += 1;
        return "C:\\Codex_1\\codex.exe";
      },
    );
    // None named: the kept one.
    assert.equal(await program(), "C:\\Codex_1\\codex.exe");
    // Named while the app runs: that one, without a lookup.
    env.PROMPTLINE_CODEX = "C:\\Stand-in\\codex.cmd";
    assert.equal(await program(), "C:\\Stand-in\\codex.cmd");
    assert.equal(asked, 1);
    // Named but gone: the kept one again.
    env.PROMPTLINE_CODEX = "C:\\Gone\\codex.cmd";
    assert.equal(await program(), "C:\\Codex_1\\codex.exe");
    assert.equal(asked, 2);
  });

  it("runs Codex with the pictures to start from, and tells it to make only pictures", () => {
    assert.deepEqual(codexArgs("/tmp/p", ["/tmp/p/from-1.png"]), [
      "exec",
      "--json",
      "--skip-git-repo-check",
      "-C",
      "/tmp/p",
      "-i",
      "/tmp/p/from-1.png",
      "-",
    ]);
    const one = picturePrompt({ prompt: "a fox", count: 1, references: [] });
    assert.match(one, /make one picture\./);
    assert.match(one, /Request: a fox$/);
    assert.doesNotMatch(one, /attached picture/);
    const many = picturePrompt({
      prompt: "cartoon",
      count: 9,
      references: ["a"],
    });
    assert.match(many, /4 different pictures, one image_gen call each/);
    assert.match(many, /Start from the attached picture/);
  });

  it("lists the pictures of a run, and none of a folder that isn't there", () => {
    const folder = mkdtempSync(path.join(tmpdir(), "promptline-codex-"));
    for (const name of ["b.png", "a.jpg", "notes.txt", "c.webp"]) {
      writeFileSync(path.join(folder, name), "x");
    }
    assert.deepEqual(
      picturesIn(folder).map((file) => path.basename(file)),
      ["a.jpg", "b.png", "c.webp"],
    );
    assert.deepEqual(picturesIn(path.join(folder, "gone")), []);
  });

  it("takes the pictures that the run saved, or says why there are none", async () => {
    const made = codex([started, "no json", said("Done.")]);
    const list = (folder: string) =>
      folder.endsWith("t-1") ? [path.join(folder, "a.png")] : [];
    assert.deepEqual(
      await generatePictures(
        made.spawn,
        { prompt: "a fox", count: 1, references: [] },
        "/tmp/p",
        "/home/.codex",
        list,
      ),
      {
        files: [path.join("/home/.codex", "generated_images", "t-1", "a.png")],
      },
    );
    assert.match(made.seen.prompt, /Request: a fox/);
    // Without pictures: in Codex's words, its error, or how it ended.
    const job = { prompt: "x", count: 1, references: [] };
    assert.deepEqual(
      await generatePictures(
        codex([started, said("I can't.")]).spawn,
        job,
        "/t",
        "/h",
        () => [],
      ),
      { why: "I can't." },
    );
    assert.deepEqual(
      await generatePictures(
        codex([], { code: 1 }, ["not signed in"]).spawn,
        job,
        "/t",
        "/h",
      ),
      { why: "not signed in" },
    );
    assert.deepEqual(
      await generatePictures(
        codex([], { error: "spawn codex ENOENT" }).spawn,
        job,
        "/t",
        "/h",
      ),
      { why: "spawn codex ENOENT" },
    );
    assert.deepEqual(
      await generatePictures(codex([], { code: null }).spawn, job, "/t", "/h"),
      { why: "Codex made no picture (-1)." },
    );
    // The stop of the chat ends it.
    const stopped = codex([started]);
    const signal = new AbortController();
    const running = generatePictures(
      stopped.spawn,
      job,
      "/t",
      "/h",
      () => [],
      signal.signal,
    );
    signal.abort();
    await running;
    assert.equal(stopped.seen.killed, true);
  });

  it("gives the pictures to the chat as its files, from the pictures to start from", async () => {
    const home = mkdtempSync(path.join(tmpdir(), "promptline-codex-home-"));
    const run = path.join(home, "generated_images", "t-1");
    mkdirSync(run, { recursive: true });
    writeFileSync(path.join(run, "a.png"), png(20, 10));
    const folder = mkdtempSync(path.join(tmpdir(), "promptline-codex-from-"));
    const added: string[] = [];
    const shown: { path: string; url: string }[][] = [];
    const made = codex([started]);
    const host = {
      program: async () => "codex",
      spawn: (args: readonly string[]) => made.spawn(args),
      home,
      attached: {
        add: (file: string) => added.push(file),
        read: (file: string) => new Uint8Array(readFileSync(file)),
      },
      show: (pictures: readonly { path: string; url: string }[]) =>
        shown.push([...pictures]),
      folder: () => folder,
    };
    const result = await chatPictures(host, "fill it", 1, [
      "data:image/png;base64,AAAA",
      "data:image/jpeg;base64,AAAA",
    ]);
    assert.deepEqual(result, { files: [path.join(run, "a.png")] });
    assert.deepEqual(added, [path.join(run, "a.png")]);
    assert.match(shown[0]?.[0]?.url ?? "", /^data:image\/png;base64,/);
    assert.deepEqual(
      made.seen.args.filter((arg) =>
        /^from-[0-9].(png|jpg)$/.test(path.basename(arg)),
      ),
      [path.join(folder, "from-1.png"), path.join(folder, "from-2.jpg")],
    );
    // Drawn from a picture of a part, the new ones keep where they lie over it.
    const frame = {
      part: "frame",
      x: -2,
      y: -2,
      width: 24,
      height: 24,
      box: { width: 20, height: 20 },
    };
    const origins: unknown[] = [];
    const framedRun = codex([started]);
    await chatPictures(
      {
        ...host,
        spawn: (args) => framedRun.spawn(args),
        attached: {
          ...host.attached,
          add: (_file: string, origin?: unknown) => origins.push(origin),
        },
      },
      "metal",
      1,
      [],
      { frame, shape: "square" },
    );
    assert.deepEqual(origins, [
      { prompt: "metal", provider: "chatgpt", frame },
    ]);
    // Without Codex, or a way to start it, the chat says so.
    assert.match(
      (
        (await chatPictures(
          { ...host, program: async () => null },
          "x",
          1,
          [],
        )) as {
          why: string;
        }
      ).why,
      /Codex isn't installed/,
    );
    assert.match(
      (
        (await chatPictures({ ...host, spawn: undefined }, "x", 1, [])) as {
          why: string;
        }
      ).why,
      /Codex isn't installed/,
    );
    // Without a folder of its own, a new one.
    const fresh = codex([started]);
    const { folder: _own, ...without } = host;
    await chatPictures(
      { ...without, spawn: (args) => fresh.spawn(args) },
      "x",
      1,
      [],
    );
  });

  it("puts a chosen picture in the middle of the artboard, no larger than six tenths of it", () => {
    assert.deepEqual(pickedPlace(png(200, 100), { width: 300, height: 200 }), {
      x: 140,
      y: 95,
      width: 20,
      height: 10,
    });
    const large = pickedPlace(png(6000, 3000), { width: 300, height: 200 });
    assert.deepEqual(large, { x: 60, y: 55, width: 180, height: 90 });
    assert.equal(
      pickedPlace(new Uint8Array([1, 2]), { width: 1, height: 1 }),
      null,
    );
    assert.match(pictureUrl(png(1, 1)), /^data:image\/png;base64,/);
    assert.match(pictureUrl(new Uint8Array([1])), /^data:image\/png;base64,/);
  });
});
