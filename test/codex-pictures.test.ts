import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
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
import {
  type JobEvent,
  type JobRun,
  PictureJobs,
} from "../src/main/picture-jobs.ts";
import {
  chatPictures,
  type PictureHost,
  pickedPlace,
  pictureRequest,
  pictureUrl,
  promptOf,
  type ShownPicture,
  standInPictures,
} from "../src/main/pictures.ts";
import type { Generated } from "../src/shared/document/model.ts";
import { CLEAR_WORDS, shapeWords } from "../src/shared/picture-styles.ts";
import { decodePng, encodePng, type Pixels } from "../src/shared/png.ts";
import {
  composited,
  feathered,
  markedRegion,
  regionBox,
  regionWords,
} from "../src/shared/region-edit.ts";
import { tempFolder } from "./temp.ts";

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
    // The command-line tool, where no app of Codex is, as on Linux.
    const tool = () => "/home/ada/.local/bin/codex";
    assert.equal(
      await codexProgram("linux", {}, () => false, none, tool),
      "/home/ada/.local/bin/codex",
    );
    assert.equal(
      await codexProgram("darwin", {}, exists, none, tool),
      "/Applications/Codex.app/Contents/Resources/codex",
    );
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

  it("tells each draft made side by side to take a way of its own, in the shape and on a clear background as asked", () => {
    const draft = picturePrompt({
      prompt: "a fox",
      count: 1,
      references: [],
      shape: "portrait",
      clear: true,
      draft: { number: 2, of: 3 },
    });
    assert.match(
      draft,
      /This is draft 2 of 3, which are made at the same time: give it a composition, a pose or an angle of its own/,
    );
    assert.ok(draft.includes(shapeWords("portrait")));
    assert.ok(draft.includes(CLEAR_WORDS));
    // A draft alone has nothing to differ from, and nothing is said of shape or background.
    const alone = picturePrompt({
      prompt: "a fox",
      count: 1,
      references: [],
      draft: { number: 1, of: 1 },
    });
    assert.doesNotMatch(alone, /This is draft/);
    assert.doesNotMatch(alone, /Make each picture/);
    assert.equal(alone.includes(CLEAR_WORDS), false);
  });

  it("lists the pictures of a run, and none of a folder that isn't there", () => {
    const folder = tempFolder("promptline-codex-");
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
    // A turn that a limit of the plan ended says so in its events, before its last words.
    const limit = "You've hit your usage limit.";
    const events = (...each: object[]) =>
      codex([
        started,
        said("I'll draw it."),
        ...each.map((event) => JSON.stringify(event)),
      ]).spawn;
    assert.deepEqual(
      await generatePictures(
        events(
          { type: "error", message: "Reconnecting" },
          { type: "error" },
          { type: "turn.failed", error: { message: limit } },
        ),
        job,
        "/t",
        "/h",
        () => [],
      ),
      { why: limit },
    );
    assert.deepEqual(
      await generatePictures(
        events({ type: "turn.failed" }),
        job,
        "/t",
        "/h",
        () => [],
      ),
      { why: "I'll draw it." },
    );
    assert.deepEqual(
      await generatePictures(
        codex([JSON.stringify({ type: "error", message: limit })]).spawn,
        job,
        "/t",
        "/h",
      ),
      { why: limit },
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
    // A job cancelled before its run, as while the program is looked up, runs nothing.
    let spawned = 0;
    assert.deepEqual(
      await generatePictures(
        (args) => {
          spawned += 1;
          return stopped.spawn(args);
        },
        job,
        "/t",
        "/h",
        () => [],
        signal.signal,
      ),
      { files: [] },
    );
    assert.equal(spawned, 0);
    // A run that ends by itself isn't stopped when its job is cancelled later.
    const ended = codex([started]);
    const later = new AbortController();
    await generatePictures(
      ended.spawn,
      job,
      "/t",
      "/h",
      () => [],
      later.signal,
    );
    later.abort();
    assert.equal(ended.seen.killed, false);
  });

  it("gives the pictures to the chat as its files, from the pictures to start from", async () => {
    const home = tempFolder("promptline-codex-home-");
    const run = path.join(home, "generated_images", "t-1");
    mkdirSync(run, { recursive: true });
    writeFileSync(path.join(run, "a.png"), png(20, 10));
    const folder = tempFolder("promptline-codex-from-");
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
    const result = await chatPictures(host, {
      prompt: "fill it",
      count: 1,
      from: ["data:image/png;base64,AAAA", "data:image/jpeg;base64,AAAA"],
    });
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
      {
        prompt: "metal",
        count: 1,
        from: [],
        framed: { frame, shape: "square" },
        shape: "square",
      },
    );
    assert.deepEqual(origins, [
      { prompt: "metal", provider: "chatgpt", frame },
    ]);
    // Without Codex, or a way to start it, the chat says so.
    assert.match(
      (
        (await chatPictures(
          { ...host, program: async () => null },
          { prompt: "x", count: 1, from: [] },
        )) as {
          why: string;
        }
      ).why,
      /Codex isn't installed/,
    );
    assert.match(
      (
        (await chatPictures(
          { ...host, spawn: undefined },
          { prompt: "x", count: 1, from: [] },
        )) as {
          why: string;
        }
      ).why,
      /Codex isn't installed/,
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

/** A PNG of pixels that `colour` gives for each, in RGBA. */
function pixels(
  width: number,
  height: number,
  colour: (x: number, y: number) => readonly number[],
): Pixels {
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      rgba.set(colour(x, y), (y * width + x) * 4);
    }
  }
  return { width, height, rgba };
}

/** A JPEG whose header says its size, which no PNG decoder reads. */
const JPEG = new Uint8Array([
  0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x00, 0x02, 0x00, 0x03,
]);

const startedOf = (thread: string) =>
  JSON.stringify({ type: "thread.started", thread_id: thread });

/** A home of Codex whose runs, by their threads, saved the pictures. */
function codexHome2(saved: Record<string, Record<string, Uint8Array>>) {
  const home = tempFolder("promptline-codex-home-");
  for (const [thread, files] of Object.entries(saved)) {
    const run = path.join(home, "generated_images", thread);
    mkdirSync(run, { recursive: true });
    for (const [name, bytes] of Object.entries(files)) {
      writeFileSync(path.join(run, name), bytes);
    }
  }
  return home;
}

/** The app as a request for pictures needs it, with a run of Codex for each draft in turn. */
function pictureHost(home: string, runs: ReturnType<typeof codex>[]) {
  const folder = tempFolder("promptline-codex-from-");
  const added: { file: string; origin?: Generated | undefined }[] = [];
  const shown: { pictures: ShownPicture[]; job?: string | undefined }[] = [];
  let next = 0;
  const host: PictureHost = {
    program: async () => "codex",
    spawn: (args) => {
      const run = runs[next] ?? assert.fail("one run of Codex too many");
      next += 1;
      return run.spawn(args);
    },
    home,
    attached: {
      add: (file, origin) => added.push({ file, origin }),
      read: (file) => new Uint8Array(readFileSync(file)),
    },
    show: (pictures, job) => shown.push({ pictures: [...pictures], job }),
    folder: () => folder,
  };
  return { host, folder, added, shown };
}

describe("the drafts of a request for pictures", () => {
  it("are made side by side, a run of Codex each, and each shows in the slideshow of its job as it comes", async () => {
    const home = codexHome2({
      "t-1": { "a.png": encodePng(pixels(2, 2, () => [9, 9, 9, 255])) },
      "t-2": { "b.png": encodePng(pixels(2, 2, () => [8, 8, 8, 255])) },
    });
    const runs = [codex([startedOf("t-1")]), codex([startedOf("t-2")])];
    const { host, added, shown } = pictureHost(home, runs);
    const told: JobEvent[] = [];
    const jobs = new PictureJobs((event) => told.push(event));
    const request = pictureRequest("a fox", 2, [], undefined, {});
    const id = jobs.start(2, (run) => chatPictures(host, request, run));
    const made = await jobs.wait(id);
    const a = path.join(home, "generated_images", "t-1", "a.png");
    const b = path.join(home, "generated_images", "t-2", "b.png");
    assert.ok(made && "files" in made);
    assert.deepEqual([...made.files].sort(), [a, b]);
    // Each run made one draft of two, and was told to differ from the other.
    assert.match(runs[0]?.seen.prompt ?? "", /make one picture\./);
    assert.match(runs[0]?.seen.prompt ?? "", /This is draft 1 of 2/);
    assert.match(runs[1]?.seen.prompt ?? "", /This is draft 2 of 2/);
    // Each is a file of the chat, with what it was asked, and shows in the job's slideshow.
    assert.deepEqual(
      added.map((each) => each.origin),
      [
        { prompt: "a fox", provider: "chatgpt" },
        { prompt: "a fox", provider: "chatgpt" },
      ],
    );
    assert.deepEqual(
      shown.map((each) => [each.job, each.pictures.length]),
      [
        [id, 1],
        [id, 1],
      ],
    );
    assert.match(shown[0]?.pictures[0]?.url ?? "", /^data:image\/png;base64,/);
    assert.deepEqual(
      told
        .filter((event) => event.state === "running")
        .map((event) => ("ready" in event ? event.ready : 0)),
      [0, 1, 2],
    );
    assert.deepEqual(told.at(-1), {
      type: "picture-job",
      id,
      state: "done",
      count: 2,
    });
  });

  it("keep the drafts that came where others failed, and say why where none came", async () => {
    const home = codexHome2({
      "t-1": { "a.png": encodePng(pixels(2, 2, () => [9, 9, 9, 255])) },
    });
    const some = pictureHost(home, [
      codex([said("I can't.")]),
      codex([startedOf("t-1")]),
    ]);
    const request = pictureRequest("a fox", 2, [], undefined, {});
    const a = path.join(home, "generated_images", "t-1", "a.png");
    assert.deepEqual(await chatPictures(some.host, request), {
      files: [a],
      missing: { count: 1, why: "I can't." },
    });
    // Without a job, they show together at the end.
    assert.deepEqual(
      some.shown.map((each) => [each.job, each.pictures.length]),
      [[undefined, 1]],
    );
    const none = pictureHost(home, [
      codex([said("I can't.")]),
      codex([said("Nor I.")]),
    ]);
    assert.deepEqual(await chatPictures(none.host, request), {
      why: "I can't.",
    });
    assert.deepEqual(none.shown, []);
    // A job that was cancelled while its drafts were made keeps and shows none.
    const cancelled = pictureHost(home, [codex([startedOf("t-1")])]);
    const landed: string[] = [];
    const run: JobRun = {
      id: "pictures-5",
      signal: AbortSignal.abort(),
      landed: (files) => landed.push(...files),
    };
    assert.deepEqual(
      await chatPictures(
        cancelled.host,
        pictureRequest("a fox", 1, [], undefined, {}),
        run,
      ),
      { why: "No picture came." },
    );
    assert.deepEqual(cancelled.added, []);
    assert.deepEqual(cancelled.shown, []);
    assert.deepEqual(landed, []);
  });

  it("change only the region of a picture, the rest kept pixel for pixel, as Codex sees it marked", async () => {
    const original = pixels(6, 4, () => [100, 100, 100, 255]);
    // The left half of the picture changes.
    const region = new Float32Array(24).map((_, at) => (at % 6 < 3 ? 1 : 0));
    const fresh = pixels(6, 4, () => [255, 0, 0, 255]);
    const home = codexHome2({
      "t-1": { "a.png": encodePng(fresh) },
      "t-2": { "b.jpg": JPEG },
    });
    const runs = [codex([startedOf("t-1")])];
    const { host, folder, added } = pictureHost(home, runs);
    const request = pictureRequest(
      "a hat",
      1,
      ["data:image/png;base64,AAAA"],
      undefined,
      { region: { original, region }, shape: "landscape" },
    );
    const made = await chatPictures(host, request);
    const a = path.join(home, "generated_images", "t-1", "a.png");
    // Laid into the region in the request's own folder, never in that of Codex.
    const laid = path.join(folder, "a-1-region.png");
    assert.deepEqual(made, { files: [laid] });
    // The picture as it came, and the one laid into the region, are both files of the chat.
    assert.deepEqual(
      added.map((each) => each.file),
      [a, laid],
    );
    const result = decodePng(new Uint8Array(readFileSync(laid)));
    assert.ok(result);
    assert.deepEqual(
      result.rgba,
      composited(original, fresh, feathered(region, 6, 4)).rgba,
    );
    for (let pixel = 0; pixel < 24; pixel += 1) {
      const at = pixel * 4;
      const kept: number[] = [...result.rgba.subarray(at, at + 4)];
      if (pixel % 6 >= 3) {
        assert.deepEqual(kept, [100, 100, 100, 255]);
      } else {
        assert.notDeepEqual(kept, [100, 100, 100, 255]);
      }
    }
    // Codex gets the picture and the picture with the region marked, not those of the request.
    const references = runs[0]?.seen.args.filter((arg) =>
      /^from-[0-9]\.png$/.test(path.basename(arg)),
    );
    assert.deepEqual(references, [
      path.join(folder, "from-1.png"),
      path.join(folder, "from-2.png"),
    ]);
    assert.deepEqual(
      decodePng(new Uint8Array(readFileSync(path.join(folder, "from-1.png")))),
      original,
    );
    assert.deepEqual(
      decodePng(new Uint8Array(readFileSync(path.join(folder, "from-2.png")))),
      markedRegion(original, region),
    );
    const box = regionBox(region, 6);
    assert.ok(box);
    assert.ok(
      (runs[0]?.seen.prompt ?? "").includes(regionWords("a hat", box, true)),
    );
    // A step of a longer work takes what came as it is, which the chat doesn't show.
    for (const run of [
      undefined,
      { id: "round", signal: new AbortController().signal, landed: () => {} },
    ]) {
      const step = pictureHost(home, [codex([startedOf("t-1")])]);
      assert.deepEqual(
        await chatPictures(
          step.host,
          pictureRequest("a hat", 1, [], undefined, {
            region: { original, region },
            step: true,
          }),
          run,
        ),
        { files: [a] },
      );
      assert.deepEqual(step.shown, []);
    }
    // A picture that comes as a JPEG can't be laid into the region.
    const jpeg = pictureHost(home, [codex([startedOf("t-2")])]);
    assert.deepEqual(await chatPictures(jpeg.host, request), {
      why: "The new picture couldn't be laid into the region: it is no PNG.",
    });
    assert.deepEqual(jpeg.shown, []);
  });

  it("come as a PNG or a JPEG where the model wrote a WebP, as the window makes it, else as they came", async () => {
    // Two WebPs as far as their frames go: the window reads the fox, not the owl.
    const fox = new Uint8Array(Buffer.from("RIFF\0\0\0\0WEBPVP8L"));
    const owl = new Uint8Array(Buffer.from("RIFF\0\0\0\0WEBPVP8 "));
    const made = encodePng(pixels(2, 2, () => [9, 9, 9, 255]));
    const home = codexHome2({
      "t-1": { "fox.webp": fox },
      "t-2": { "owl.webp": owl },
      "t-3": { "cat.png": made },
    });
    const runs = ["t-1", "t-2", "t-3"].map((thread) =>
      codex([startedOf(thread)]),
    );
    const { host, folder, added, shown } = pictureHost(home, runs);
    const asked: Uint8Array[] = [];
    const converting: PictureHost = {
      ...host,
      convert: async (bytes) => {
        asked.push(bytes);
        return bytes[15] === 0x4c
          ? { bytes: made, ending: "png" }
          : { unavailable: "the window couldn't read the WebP: broken" };
      },
    };
    const result = await chatPictures(
      converting,
      pictureRequest("a fox", 3, [], undefined, {}),
    );
    const file = (thread: string, name: string) =>
      path.join(home, "generated_images", thread, name);
    assert.ok("files" in result);
    // Only the WebPs went to the window; the one it read is a new file of the chat.
    assert.deepEqual(asked.map((bytes) => bytes[15]).sort(), [0x20, 0x4c]);
    const converted = path.join(folder, "fox-1.png");
    assert.deepEqual(
      [...result.files].sort(),
      [converted, file("t-2", "owl.webp"), file("t-3", "cat.png")].sort(),
    );
    assert.deepEqual(new Uint8Array(readFileSync(converted)), made);
    assert.equal(added.length, 4);
    assert.ok(
      added.some(
        (each) =>
          each.file === converted &&
          each.origin?.prompt === "a fox" &&
          each.origin.provider === "chatgpt",
      ),
    );
    // Each shows by its own type: the one that stayed a WebP as a WebP.
    const urls = shown.flatMap((each) => each.pictures.map((one) => one.url));
    assert.equal(urls.length, 3);
    assert.equal(
      urls.filter((url) => url.startsWith("data:image/webp;base64,")).length,
      1,
    );
    // Without a window to ask, a WebP stays as it came.
    const bare = pictureHost(codexHome2({ "t-1": { "fox.webp": fox } }), [
      codex([startedOf("t-1")]),
    ]);
    const kept = await chatPictures(
      bare.host,
      pictureRequest("a fox", 1, [], undefined, {}),
    );
    assert.ok("files" in kept);
    assert.deepEqual(kept.files, [
      path.join(bare.host.home, "generated_images", "t-1", "fox.webp"),
    ]);
  });

  it("clear a plain background that the model left, and keep those that are clear or have none", async () => {
    // A black square on white, which the model left with its background.
    const white = pixels(6, 6, (x, y) =>
      x >= 2 && x < 4 && y >= 2 && y < 4
        ? [0, 0, 0, 255]
        : [255, 255, 255, 255],
    );
    const clear = pixels(6, 6, (x, y) =>
      x >= 2 && x < 4 && y >= 2 && y < 4 ? [0, 0, 0, 255] : [0, 0, 0, 0],
    );
    // An edge of black and white by turns has no one colour of a background.
    const busy = pixels(6, 6, (x, y) =>
      (x + y) % 2 === 0 ? [0, 0, 0, 255] : [255, 255, 255, 255],
    );
    const home = codexHome2({
      "t-1": { "white.png": encodePng(white) },
      "t-2": { "clear.png": encodePng(clear) },
      "t-3": { "busy.png": encodePng(busy) },
      "t-4": { "photo.jpg": JPEG },
    });
    const runs = ["t-1", "t-2", "t-3", "t-4"].map((thread) =>
      codex([startedOf(thread)]),
    );
    const { host, folder, added } = pictureHost(home, runs);
    const request = pictureRequest("a fox", 4, [], undefined, { clear: true });
    const made = await chatPictures(host, request);
    const file = (thread: string, name: string) =>
      path.join(home, "generated_images", thread, name);
    assert.ok("files" in made);
    assert.deepEqual(
      [...made.files].sort(),
      [
        path.join(folder, "white-1-clear.png"),
        file("t-2", "clear.png"),
        file("t-3", "busy.png"),
        file("t-4", "photo.jpg"),
      ].sort(),
    );
    assert.equal(added.length, 5);
    assert.ok(runs.every((run) => run.seen.prompt.includes(CLEAR_WORDS)));
    const cleared = decodePng(
      new Uint8Array(readFileSync(path.join(folder, "white-1-clear.png"))),
    );
    assert.ok(cleared);
    // The white around went, the black square stayed.
    assert.equal(cleared.rgba[3], 0);
    assert.deepEqual(
      [...cleared.rgba.subarray((2 * 6 + 2) * 4, (2 * 6 + 2) * 4 + 4)],
      [0, 0, 0, 255],
    );
  });

  it("are copies of a picture that stands in for the picture model, with what was asked beside them", async () => {
    const where = tempFolder("promptline-stand-in-");
    const stand = path.join(where, "stand-in.png");
    // Clear already, so that a clear background leaves it as it is.
    writeFileSync(stand, encodePng(pixels(2, 2, () => [0, 0, 0, 0])));
    const { host, folder, added, shown } = pictureHost("", []);
    const made = await standInPictures(
      host,
      stand,
      pictureRequest("a fox", 2, ["data:image/jpeg;base64,AAAA"], undefined, {
        shape: "landscape",
        clear: true,
        style: "line",
      }),
    );
    assert.deepEqual(made, {
      files: [
        path.join(folder, "stand-in.png"),
        path.join(folder, "stand-in-2.png"),
      ],
    });
    assert.deepEqual(
      JSON.parse(readFileSync(path.join(folder, "request.json"), "utf8")),
      {
        prompt: "a fox",
        count: 2,
        shape: "landscape",
        clear: true,
        style: "line",
        from: 1,
        region: false,
      },
    );
    assert.deepEqual(
      new Uint8Array(readFileSync(path.join(folder, "from-1.jpg"))),
      new Uint8Array(Buffer.from("AAAA", "base64")),
    );
    assert.deepEqual(added[0]?.origin, {
      prompt: "a fox",
      provider: "stand-in",
      style: "line",
    });
    assert.equal(shown.length, 1);
    // A stand-in that isn't there says so; the request says what it left out.
    const gone = pictureHost("", []);
    const missing = path.join(where, "gone.png");
    assert.deepEqual(
      await standInPictures(
        gone.host,
        missing,
        pictureRequest("a fox", 1, [], undefined, {}),
      ),
      {
        why: `The picture ${missing} that stands in for the picture model isn't there.`,
      },
    );
    assert.deepEqual(
      JSON.parse(readFileSync(path.join(gone.folder, "request.json"), "utf8")),
      {
        prompt: "a fox",
        count: 1,
        shape: null,
        clear: false,
        style: null,
        from: 0,
        region: false,
      },
    );
    // An edit of a region lays the copy into the folder of its request.
    const original = pixels(2, 2, () => [100, 100, 100, 255]);
    const regionMade = await standInPictures(
      pictureHost("", []).host,
      stand,
      pictureRequest("a hat", 1, [], undefined, {
        region: { original, region: new Float32Array([1, 0, 0, 0]) },
      }),
    );
    assert.ok("files" in regionMade);
    assert.match(regionMade.files[0] ?? "", /stand-in-1-region\.png$/);
  });

  it("say what was asked, in which shape, and with a region where one is to change", () => {
    const frame = {
      part: "frame",
      x: -2,
      y: -2,
      width: 24,
      height: 24,
      box: { width: 20, height: 20 },
    };
    const original = pixels(4, 2, () => [1, 2, 3, 255]);
    const region = new Float32Array([0, 1, 1, 0, 0, 1, 1, 0]);
    // The frame of a part decides the shape.
    assert.deepEqual(
      pictureRequest(
        "metal",
        2,
        ["u"],
        { frame, shape: "square" },
        {
          shape: "portrait",
          clear: false,
          style: "grey",
          region: { original, region },
        },
      ),
      {
        prompt: "metal",
        count: 2,
        from: ["u"],
        framed: { frame, shape: "square" },
        shape: "square",
        style: "grey",
        region: { original, region },
      },
    );
    assert.deepEqual(
      pictureRequest("metal", 1, [], undefined, {
        shape: "portrait",
        clear: true,
      }),
      { prompt: "metal", count: 1, from: [], shape: "portrait", clear: true },
    );
    assert.deepEqual(pictureRequest("metal", 1, [], undefined, {}), {
      prompt: "metal",
      count: 1,
      from: [],
    });
    // The words for a region say where it lies, marked for Codex, masked for the API.
    const edit = pictureRequest("a hat", 1, [], undefined, {
      region: { original, region },
    });
    const box = { x: 0.25, y: 0, width: 0.5, height: 1 };
    assert.equal(promptOf(edit, true), regionWords("a hat", box, true));
    assert.equal(promptOf(edit, false), regionWords("a hat", box, false));
    assert.equal(
      promptOf(pictureRequest("a hat", 1, [], undefined, {}), true),
      "a hat",
    );
    // A region with nothing marked changes the words not.
    const empty = pictureRequest("a hat", 1, [], undefined, {
      region: { original, region: new Float32Array(8) },
    });
    assert.equal(promptOf(empty, true), "a hat");
  });

  it("show a GIF and a JPEG as what they are", () => {
    assert.match(
      pictureUrl(new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61])),
      /^data:image\/gif;base64,/,
    );
    assert.match(pictureUrl(JPEG), /^data:image\/jpeg;base64,/);
  });
});
