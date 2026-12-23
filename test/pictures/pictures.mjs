// Photographs Promptline for the README and the website, as test/pictures/run.sh
// starts it in its container: the app itself, built from this repository, in a window
// of 1280 × 800 on a virtual screen, once in the light appearance and once in the
// dark one. The chat runs test/pictures/demo-agent.mjs in place of Claude Code, which
// draws with the real tools of Promptline, so that its pictures show what an agent
// does without a model. Each picture lands in /tmp/pictures as <name>.png or
// <name>.gif, and as <name>.dark.png or <name>.dark.gif in the dark. Beside each GIF,
// which GitHub shows, lie <name>.mp4, the same film for the website at a tenth of the
// size, and <name>.webp, its first frame, which shows there until it plays.
//
// README.de.md shows some of them in a German window, as <name>.de.png or <name>.de.gif:
// those whose scene has its German words too, `<scene>.de` in scenes.mjs. The website is
// in English, so these GIFs have no film.
//
// A GIF has a frame for each step that the chat shows, each as long as one needs to
// see it, and never the time that a step took: the agent waits for the photo of each
// step, so that the same code makes the same frames, which the screenshot bot keeps.
//
//   node test/pictures/pictures.mjs             every picture
//   node test/pictures/pictures.mjs clock box   only those whose names begin so
//   node test/pictures/pictures.mjs box --light only in the light, or --dark
//   node test/pictures/pictures.mjs --shard=1-of-3
//                                              a third of them, for runs side by side

import { execFileSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { _electron as electron } from "playwright-core";
import { tokens } from "../e2e-small-parts.mjs";
import { shadowedBed } from "../e2e-sure-photo.mjs";
import {
  bedPicture,
  birdhouseFile,
  boardScan,
  lampshadeFiles,
  mountains,
} from "./files.mjs";
import { SCENES } from "./scenes.mjs";

const OUT = "/tmp/pictures";
const SIZE = { width: 1280, height: 800 };
/** The width of the GIFs. */
const GIF_WIDTH = 1024;
/** How long a frame of a GIF lasts, in seconds, by what it shows. */
const LASTS = { typing: 0.06, sent: 0.6, tool: 0.12, end: 2, after: 3 };
/** How long a message of the agent shows: long enough to read it, a table longer. */
const reading = (text) =>
  text.includes("| --- |")
    ? 5
    : Math.min(5, Math.max(1.6, text.split(/\s+/).length * 0.25));

const options = process.argv.slice(2).filter((each) => each.startsWith("--"));
const wanted = process.argv.slice(2).filter((each) => !each.startsWith("--"));
const want = (name) =>
  wanted.length === 0 || wanted.some((each) => name.startsWith(each));
const THEMES = options.includes("--light")
  ? ["light"]
  : options.includes("--dark")
    ? ["dark"]
    : ["light", "dark"];
/** The share of the scenes that this run takes: the first of one, unless told. */
const [SHARD, SHARDS] = (
  options.find((each) => each.startsWith("--shard="))?.slice(8) ?? "1-of-1"
)
  .split("-of-")
  .map(Number);

mkdirSync(OUT, { recursive: true });
const here = path.dirname(fileURLToPath(import.meta.url));
// The command that the chat starts in place of `claude`.
const agent = path.join(mkdtempSync(path.join(tmpdir(), "demo-")), "claude");
writeFileSync(
  agent,
  `#!/bin/sh\nexec "${process.execPath}" "${path.join(here, "demo-agent.mjs")}" "$@"\n`,
);
chmodSync(agent, 0o755);

/**
 * Starts the app with its own settings in a folder of this run, with one new document
 * and, with `sample`, the sample project beside it.
 */
async function launch(
  theme,
  sync,
  { env = {}, size = SIZE, sample = false, settings = {}, language = "en" },
) {
  const data = mkdtempSync(path.join(tmpdir(), "promptline-data-"));
  writeFileSync(
    path.join(data, "settings.json"),
    JSON.stringify({
      theme,
      language,
      checkForUpdates: false,
      selfCheck: false,
      claudeCommand: agent,
      chatEffort: "medium",
      // Without the setup of the first start, whose sheet would cover the window.
      welcomed: true,
      ...settings,
    }),
  );
  const app = await electron.launch({
    // SwiftShader from the start: the virtual screen has no GPU, and a GPU process that
    // gives up later leaves the window with pictures that no longer change.
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "."],
    env: {
      ...process.env,
      PROMPTLINE_USER_DATA: data,
      PROMPTLINE_NO_DEVICE_SEARCH: "1",
      PROMPTLINE_DEMO_SYNC: sync,
      // The time under each answer, which the pictures would otherwise measure anew.
      PROMPTLINE_TASK_MS: "38000",
      ...env,
    },
  });
  const page = await app.firstWindow();
  // Without the spell checker, whose dictionary Electron downloads on Linux: its red
  // lines under the words of the field came a frame earlier or later in each run.
  await app.evaluate(({ session }) =>
    session.defaultSession.setSpellCheckerEnabled(false),
  );

  // The appearance of the system, which the virtual screen has none of.
  await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
  await app.evaluate(({ BrowserWindow }, size) => {
    const window = BrowserWindow.getAllWindows()[0];
    window.setContentSize(size.width, size.height);
    window.setPosition(0, 0);
  }, size);
  if (sample) {
    // A second tab opens the sample from its start page in its place, and the first
    // keeps its start page for the chat.
    await page.locator("#doc-tabs [data-new-tab]").click({ timeout: 60_000 });
    await page.waitForFunction(
      () => document.querySelectorAll("#doc-tabs [data-tab]").length === 2,
      null,
      { timeout: 60_000 },
    );
    await page.locator('[data-start="sample"]').click({ timeout: 60_000 });
    await page.waitForFunction(
      () =>
        Number(document.querySelector("#canvas")?.dataset.objects) > 20 &&
        document.querySelectorAll("#doc-tabs [data-tab]").length === 2,
      null,
      { timeout: 60_000 },
    );
    await page.locator("#doc-tabs [data-tab]").first().click();
  }
  await page.locator('[data-start="chat"]').waitFor({ timeout: 60_000 });
  await page.waitForTimeout(1500);
  return { app, page };
}

/**
 * Waits until the page has drawn what it was given, the count of the check for the
 * machine included, which its worker answers a moment after each change: without the
 * wait, a frame showed the count of the change before or of this one, by the run.
 */
const settled = async (page) => {
  await page.waitForFunction(
    () => !document.querySelector("#check")?.hasAttribute("data-checking"),
  );
  await page.evaluate(
    () =>
      new Promise((done) =>
        requestAnimationFrame(() => requestAnimationFrame(done)),
      ),
  );
};

const shot = { caret: "hide", animations: "disabled" };

/** Takes a picture of the window, or of a part of it. */
async function still({ page, suffix }, name, clip) {
  await page.waitForTimeout(700);
  await settled(page);
  await page.screenshot({
    path: `${OUT}/${name}${suffix}.png`,
    ...shot,
    ...(clip && { clip }),
  });
  console.log(`Took ${name}${suffix}.png`);
}

/**
 * Makes the film of the website beside a GIF, `<stem>.mp4`, of the same frames in all of
 * their colours, and `<stem>.webp`, its first frame. H.264 in yuv420p, with even sides,
 * plays in every browser. It has no frames that lean on a later one (`-bf 0`): these
 * shorten a film whose frames last for seconds, so that it ended before its last picture
 * had shown. One thread and no version of the encoder in the file make the same bytes of
 * the same frames.
 */
function film(stem, concat, width, first) {
  const scale = `scale=${width}:-2:flags=lanczos`;
  const exact = "-fflags +bitexact -flags:v +bitexact -map_metadata -1";
  execFileSync(
    "ffmpeg",
    [
      ...["-loglevel", "error", "-y", ...concat, "-vf", scale],
      ...["-c:v", "libx264", "-bf", "0", "-preset", "veryslow", "-crf", "27"],
      ...["-pix_fmt", "yuv420p", "-threads", "1", "-an"],
      ...["-movflags", "+faststart", ...exact.split(" ")],
      ...["-fps_mode", "passthrough", `${stem}.mp4`],
    ],
    { stdio: "inherit" },
  );
  execFileSync(
    "ffmpeg",
    [
      ...["-loglevel", "error", "-y", "-i", first, "-vf", scale],
      ...["-frames:v", "1", "-c:v", "libwebp", "-quality", "80"],
      ...[...exact.split(" "), `${stem}.webp`],
    ],
    { stdio: "inherit" },
  );
}

/**
 * Makes a GIF, and the film of the website beside it, of the frames that `shoot` takes
 * with the function that it gets, each for so many seconds, of the window or a part of
 * it. With `poster`, the last frame comes first as well, for so many seconds: what the
 * GIF shows before it moves.
 */
async function gif(
  { page, suffix, language },
  name,
  { clip, width = GIF_WIDTH, poster, dither = "sierra2_4a" },
  shoot,
) {
  const folder = mkdtempSync(path.join(tmpdir(), `frames-${name}-`));
  const frames = [];
  await shoot(async (seconds) => {
    await settled(page);
    const file = path.join(
      folder,
      `${String(frames.length).padStart(5, "0")}.png`,
    );
    await page.screenshot({ path: file, ...shot, ...(clip && { clip }) });
    frames.push({ file, seconds });
  });
  if (poster) {
    frames.unshift({ file: frames.at(-1).file, seconds: poster });
  }
  const list = frames
    .map((each) => `file '${each.file}'\nduration ${each.seconds}`)
    .join("\n");
  writeFileSync(
    path.join(folder, "list.txt"),
    `${list}\nfile '${frames.at(-1).file}'\n`,
  );
  const concat = [
    "-f",
    "concat",
    "-safe",
    "0",
    "-i",
    path.join(folder, "list.txt"),
  ];
  const scale = `scale=${width}:-1:flags=lanczos`;
  const palette = path.join(folder, "palette.png");
  // One palette for all frames, weighed by how long each shows, so that the colours
  // of a frame at the end, such as the wood of the material preview, have their place.
  execFileSync(
    "ffmpeg",
    [
      ...["-loglevel", "error", "-y", ...concat],
      ...["-vf", `fps=25,${scale},palettegen=stats_mode=full`, palette],
    ],
    { stdio: "inherit" },
  );
  // A frame of the GIF for each picture, which lasts as long as its kind.
  execFileSync(
    "ffmpeg",
    [
      ...["-loglevel", "error", "-y", ...concat, "-i", palette],
      "-lavfi",
      `[0:v]${scale}[x];[x][1:v]paletteuse=dither=${dither}:diff_mode=rectangle`,
      ...["-fps_mode", "passthrough", "-loop", "0"],
      `${OUT}/${name}${suffix}.gif`,
    ],
    { stdio: "inherit" },
  );
  if (language === "en") {
    film(`${OUT}/${name}${suffix}`, concat, width, frames[0].file);
  }
  rmSync(folder, { recursive: true, force: true });
  const lasts = frames.reduce((sum, each) => sum + each.seconds, 0);
  console.log(
    `Recorded ${name}${suffix}.gif: ${frames.length} frames, ${lasts.toFixed(1)} s.`,
  );
}

/** How many turns of the chat have ended, by the rows that keep or take back their steps. */
const turnsDone = (page) =>
  page.evaluate(
    () =>
      document.querySelectorAll(
        "#messages .turn-row, #messages .message.failure",
      ).length,
  );

const agentTexts = (page) =>
  page.evaluate(
    () => document.querySelectorAll("#messages .message.agent").length,
  );

/** Fails where the last turn of the chat ended with an error, and says which. */
async function unfailed(page) {
  const failure = page.locator("#messages .message.failure").last();
  if (await failure.count()) {
    throw new Error(`The chat failed: ${await failure.textContent()}`);
  }
}

/**
 * Takes a frame of each step of the agent, while `act` types and sends a message, until
 * `turns` more turns of the chat have ended.
 */
async function chatFrames({ page, sync }, frame, act, turns = 1) {
  // The chat of each tab is a process of its own, which counts its steps from one.
  rmSync(sync, { recursive: true, force: true });
  mkdirSync(sync);
  const before = await turnsDone(page);
  let texts = await agentTexts(page);
  let taken = 0;
  const started = Date.now();
  let acting = true;
  const steps = (async () => {
    for (;;) {
      const file = path.join(sync, "step.json");
      const step = existsSync(file)
        ? JSON.parse(readFileSync(file, "utf8"))
        : { step: 0 };
      if (step.step > taken) {
        // The step as the chat shows it: a message of the agent, or the row of a tool
        // with its answer, and the drawing that the tool changed.
        if (step.kind === "text") {
          texts += 1;
          await page.waitForFunction(
            (count) =>
              document.querySelectorAll("#messages .message.agent").length >=
              count,
            texts,
          );
        } else {
          await page.waitForFunction(
            (id) =>
              document
                .querySelector(`#messages [data-call="${id}"]`)
                ?.hasAttribute("data-ok"),
            step.id,
          );
        }
        await page.waitForTimeout(60);
        await frame(step.kind === "text" ? reading(step.text) : LASTS.tool);
        taken = step.step;
        writeFileSync(path.join(sync, `ack-${taken}`), "");
        continue;
      }
      if (!acting && (await turnsDone(page)) >= before + turns) {
        return;
      }
      if (Date.now() - started > 300_000) {
        throw new Error("The chat didn't end within five minutes.");
      }
      await page.waitForTimeout(15);
    }
  })();
  await Promise.all([
    steps,
    act().then(() => {
      acting = false;
    }),
  ]);
  await unfailed(page);
  await page.waitForTimeout(400);
}

/** What the user writes in a scene, in the language of the window. */
const promptOf = ({ language }, scene) =>
  SCENES[language === "en" ? scene : `${scene}.${language}`].prompt;

const chatField = (page) => page.locator('textarea[name="prompt"]');

/** The chat's field, as the button of the start page shows it where that is open. */
async function openChat(page) {
  const start = page.locator('[data-start="chat"]');
  if (await start.isVisible()) {
    await start.click();
  }
  return chatField(page);
}

/** Types the message of a scene, a frame every few words, and sends it. */
async function type(stage, frame, scene) {
  const { page } = stage;
  const field = await openChat(page);
  await field.click();
  await field.fill("");
  const words = promptOf(stage, scene).split(" ");
  for (let i = 0; i < words.length; i += 4) {
    await field.pressSequentially(
      `${i === 0 ? "" : " "}${words.slice(i, i + 4).join(" ")}`,
    );
    await frame(LASTS.typing);
  }
  await frame(LASTS.sent);
  await page.keyboard.press("Enter");
}

/** Adds the files of the user to the message in the chat. */
const attach = (page, files) =>
  page.setInputFiles(
    '.composer input[name="files"]',
    Object.entries(files).map(([name, content]) => ({
      name,
      mimeType: "application/octet-stream",
      buffer: Buffer.from(content),
    })),
  );

/** Lets the agent draw a scene without a frame of its steps, and waits for its end. */
async function draw(stage, scene, files = {}) {
  const { page, sync } = stage;
  rmSync(sync, { recursive: true, force: true });
  mkdirSync(sync);
  writeFileSync(path.join(sync, "fast"), "");
  const field = await openChat(page);
  await field.click();
  await attach(page, files);
  await field.fill(promptOf(stage, scene));
  // A turn that only looks at the drawing, such as for a product picture, has no row. The
  // wait begins before the message goes, as a short turn may end before one begun after it.
  await Promise.all([
    page.waitForSelector("body.thinking"),
    page.keyboard.press("Enter"),
  ]);
  await page.waitForSelector("body:not(.thinking)", { timeout: 300_000 });
  await unfailed(page);
  await page.waitForTimeout(400);
}

let sessions = 0;
/**
 * Runs `scene` in an app of its own, in each theme, where one of its pictures is wanted
 * and it falls to this share of the scenes, which go round them: each chat is the first
 * one of its app, on its first tab. (In the virtual screen, a chat on a tab opened later
 * stops the pictures of the window.) The names of a session with a `language` are without
 * its ending, `.de`, which each of its pictures gets; `wants` says which of them to take.
 */
async function session(names, scene, options = {}) {
  sessions += 1;
  const { language = "en" } = options;
  const ending = language === "en" ? "" : `.${language}`;
  const wants = (name) => names.includes(name) && want(`${name}${ending}`);
  if (!names.some(wants) || (sessions - 1) % SHARDS !== SHARD - 1) {
    return;
  }
  for (const theme of THEMES) {
    const suffix = `${ending}${theme === "dark" ? ".dark" : ""}`;
    const sync = mkdtempSync(path.join(tmpdir(), "sync-"));
    const { app, page } = await launch(theme, sync, options);
    // A first picture before the first frame of a recording, as the window settles.
    await page.waitForTimeout(1500);
    await settled(page);
    await page.screenshot(shot);
    try {
      await scene({ app, page, sync, suffix, theme, language, wants });
    } finally {
      // At once, without the question whether to save the drawings of the chat.
      await app
        .evaluate(({ app: electronApp }) => electronApp.exit(0))
        .catch(() => {});
      app.process().kill("SIGKILL");
    }
  }
}

/** The chat draws the kit of a clock, then the pictures of the sample project. */
async function clockAndSample(stage) {
  const { page, language, wants } = stage;
  // The start page of a new tab.
  if (wants("start")) {
    await still(stage, "start");
  }
  // The chat draws the kit of a clock on the empty tab, from the start page, and the
  // material preview shows it as the laser makes it, which the GIF begins with too.
  if (wants("clock")) {
    await gif(stage, "clock", { poster: 1.5 }, async (frame) => {
      await chatFrames(stage, frame, () => type(stage, frame, "clock"));
      await frame(LASTS.end);
      await page.locator("#toggle-look").click();
      await page.waitForTimeout(600);
      await frame(LASTS.after);
    });
    if (language === "en") {
      await still(stage, "clock-look");
    }
    await page.locator("#toggle-look").click();
  }
  // The sample project, as the laser makes it: the material preview, with the layers
  // and their processes beside it.
  await page.locator("#doc-tabs [data-tab]").nth(1).click();
  await page.waitForFunction(
    () => Number(document.querySelector("#canvas").dataset.objects) > 20,
  );
  if (wants("look")) {
    await page.click('[data-panel="layers"]');
    await page.locator("#toggle-look").click();
    await still(stage, "look");
    await page.locator("#toggle-look").click();
  }
  // Its features: the parameters and what follows them.
  if (wants("features")) {
    await page.click('[data-panel="features"]');
    await still(stage, "features");
  }
  // The inspector with nothing selected: how long the laser runs, and the price.
  if (wants("price")) {
    await page.click('[data-panel="inspector"]');
    await still(stage, "price");
  }
  // The search of the commands with one wheel selected: a word finds what it means in
  // each group of commands.
  if (wants("palette")) {
    await page.mouse.click(556, 296);
    await page.keyboard.press("Control+K");
    await page.keyboard.type("material");
    await still(stage, "palette");
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
  }
}

/** The figures of a small workshop, which a quote reckons with. */
const RATES = {
  machineRate: 18,
  labourRate: 36,
  jobMinutes: 30,
  quoteMargin: 25,
  vatRate: 19,
};
/** What to charge for ten chests: the answer of the chat, and the sheet of the quote. */
async function quote(stage) {
  const { page } = stage;
  await draw(stage, "box");
  await draw(stage, "quote");
  await page.keyboard.press("Control+K");
  await page.keyboard.type("quote");
  await page.keyboard.press("Enter");
  await page.locator(".quote-field input").first().fill("10");
  await page.locator(".quote-field input").nth(1).fill("20");
  await still(stage, "quote");
}

/** The three devices of xTool, paired: stand-ins that answer as the real ones do. */
const DEVICES = {
  PROMPTLINE_C1_STAND_IN: "ready",
  PROMPTLINE_O1_STAND_IN: "large",
};
/** The X1 paired, which has no stand-in of its own: at an address for documentation. */
const pairedX1 = ({ app }) =>
  app.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler("laser-status");
    ipcMain.handle("laser-status", () => ({
      paired: true,
      ip: "192.0.2.10",
      name: "xTool X1",
      serial: "STAND-IN-X1",
      busy: false,
    }));
  });

/** The sheet of the devices, all three of them paired. */
async function devices(stage) {
  const { page } = stage;
  await pairedX1(stage);
  await page.locator("#doc-tabs [data-tab]").nth(1).click();
  await page.waitForFunction(
    () => Number(document.querySelector("#canvas").dataset.objects) > 20,
  );
  await page.locator(".device-button").click();
  await page.waitForTimeout(3000);
  await still(stage, "devices");
}

/** Turns the wheel with Ctrl at a point of the canvas, which stays where it is. */
async function wheel(page, [x, y], steps) {
  await page.mouse.move(x, y);
  await page.keyboard.down("Control");
  for (let step = 0; step < Math.abs(steps); step += 1) {
    await page.mouse.wheel(0, steps < 0 ? -100 : 100);
    await page.waitForTimeout(60);
  }
  await page.keyboard.up("Control");
  // Off the canvas, so that nothing of the drawing is lit under the pointer.
  await page.mouse.move(2, 2);
}

/** The material test: its sheet, the grid, and its best cell kept as a preset. */
async function materialTest(stage) {
  const { page } = stage;
  await page.locator('[data-start="blank"]').click();
  await page.locator('[data-panel="layers"]').click();
  await page.selectOption("#material", "plywood-3");
  await wheel(page, [112, 192], -11);
  await page.locator('#tools [data-command="add"]').click();
  await page.locator('#add-menu [data-add="test-grid"]').click();
  await page.locator("#grid-sheet[open]").waitFor();
  await page.fill('#grid-form [name="powerSteps"]', "7");
  await page.fill('#grid-form [name="speedSteps"]', "9");
  await page.waitForFunction(
    () => document.querySelector("#canvas").dataset.previewing === "true",
  );
  await gif(stage, "material-test", {}, async (frame) => {
    await page.waitForTimeout(700);
    await frame(3);
    await page.locator('#grid-form button[type="submit"]').click();
    await page.locator("#grid-sheet").waitFor({ state: "hidden" });
    await page.locator('[data-panel="inspector"]').click();
    await page.waitForTimeout(700);
    await frame(2.5);
    // The cell of one power and speed, by its layer.
    const [x, y] = await page.evaluate(async () => {
      const { layers, objects } = await window.app.document();
      const cell =
        objects[
          layers.find(
            ({ laser }) => laser?.power === 27 && laser?.speed === 225,
          ).objects[0]
        ];
      const canvas = document.querySelector("#canvas");
      const [scale, left, top] = canvas.dataset.view.split(",").map(Number);
      const box = canvas.getBoundingClientRect();
      return [
        box.x + left + (cell.transform[4] + cell.width / 2) * scale,
        box.y + top + (cell.transform[5] + cell.height / 2) * scale,
      ];
    });
    await page.mouse.click(x, y);
    await page.waitForTimeout(700);
    await frame(3.5);
    await page.getByRole("button", { name: "Save as Preset…" }).click();
    await page.locator('#preset-form [name="preset-name"]').fill("Dark");
    await page.waitForTimeout(400);
    await frame(3);
  });
}

/** Shows the whole drawing again, by its button. */
async function fit(page) {
  await page.locator('[data-command="zoom-fit"]').click();
  // Off the button, which is lit under the pointer.
  await page.mouse.move(2, 2);
  await page.waitForTimeout(400);
}

/** A chest with finger joints, then the same for thicker plywood, in one chat. */
async function box(stage) {
  const { page } = stage;
  await gif(stage, "box", { poster: 1.5 }, async (frame) => {
    await chatFrames(stage, frame, () => type(stage, frame, "box"));
    await frame(LASTS.end);
    // The panels in poplar, then the lid near, where the fingers show, before they grow.
    await page.locator("#toggle-look").click();
    await page.waitForTimeout(600);
    await frame(LASTS.end);
    await chatFrames(stage, frame, () => type(stage, frame, "thicker"));
    await frame(LASTS.end);
    await fit(page);
    await frame(LASTS.after);
  });
}

/** Key rings for a makerspace, a copy for each name, and what they cost. */
async function series(stage) {
  await gif(stage, "series", {}, async (frame) => {
    await chatFrames(stage, frame, () => type(stage, frame, "series"));
    await frame(LASTS.end);
  });
}

/** No dither for what turns in 3D: its dots would change with every frame. */
const SOLID = "none";
/** The window for the sheets of 3D, which come out at 3:2 in it. */
const SHEET_SIZE = { width: 1280, height: 770 };
/** The box of a sheet, without its round corners, for a picture of the sheet alone. */
async function sheetBox(page, selector) {
  const box = await page.locator(selector).boundingBox();
  const edge = 6;
  return {
    x: Math.round(box.x) + edge,
    y: Math.round(box.y) + edge,
    width: Math.round(box.width) - 2 * edge,
    height: Math.round(box.height) - 2 * edge,
  };
}

/** From 0 to 1 in so many steps, slowly at both ends, without the 0. */
const eased = (steps) =>
  Array.from({ length: steps }, (_, i) => {
    const t = (i + 1) / steps;
    return t * t * (3 - 2 * t);
  });

/** Sets a slider as a hand does. */
const slide = (page, selector, value) =>
  page.evaluate(
    ({ selector, value }) => {
      const input = document.querySelector(selector);
      input.value = String(value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    },
    { selector, value },
  );

const MODEL = "#model-sheet .model3d-stage";

/** Opens the 3D view that the chat offers, and waits until all of the model shows. */
async function open3d({ page }) {
  await page.locator("#messages .model3d-open").last().click();
  await page.waitForFunction(
    (selector) => {
      const state = document.querySelector(selector)?.model3d?.state();
      return state?.loading === 0 && state.meshing === 0 && state.frames > 0;
    },
    MODEL,
    { timeout: 60_000 },
  );
  await page.waitForTimeout(500);
}

/** The chest of clear acrylic in the 3D view: one sees through its front into it. */
async function acrylic(stage) {
  const { page } = stage;
  await draw(stage, "box");
  await draw(stage, "assembled");
  await page.locator('[data-panel="layers"]').click();
  await page.selectOption("#material", "acrylic-3");
  await page.locator('[data-panel="chat"]').click();
  await open3d(stage);
  await still(stage, "acrylic", await sheetBox(page, "#model-sheet"));
}

/**
 * A hand on the 3D view: `turn` drags the model so many pixels to the right and down
 * from where the hand took it, which moves it with the right button, and `letGo`
 * leaves it.
 */
async function hand(page, button = "left") {
  const box = await page.locator(MODEL).boundingBox();
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down({ button });
  return {
    turn: (dx, dy = 0) => page.mouse.move(x + dx, y + dy),
    letGo: () => page.mouse.up({ button }),
  };
}

/** How far the slider goes, so that every part stays in sight. */
const APART = 40;
/** The chest together in 3D, taken apart, turned and put together again. */
async function apart(stage) {
  const { page } = stage;
  await draw(stage, "box");
  await draw(stage, "assembled");
  await open3d(stage);
  const clip = await sheetBox(page, "#model-sheet");
  await gif(
    stage,
    "apart",
    { clip, width: 830, dither: SOLID },
    async (frame) => {
      const drag = await hand(page);
      await frame(1.4);
      for (const t of eased(14)) {
        await slide(page, "#model-sheet [data-apart]", t * APART);
        await drag.turn(t * 70, t * -10);
        await frame(0.08);
      }
      await frame(1.2);
      for (const t of eased(16)) {
        await drag.turn(70 - t * 150, t * 14 - 10);
        await frame(0.08);
      }
      await frame(1.2);
      for (const t of eased(14)) {
        await slide(page, "#model-sheet [data-apart]", (1 - t) * APART);
        await drag.turn(t * 80 - 80, 4 - t * 4);
        await frame(0.08);
      }
      await drag.letGo();
    },
  );
}

/**
 * The picture that the chat makes of a lantern for a shop, as the app renders it: on
 * light grey, and for the dark on a clear background, so that it stands on the page.
 */
async function product(stage) {
  await draw(stage, "lantern");
  const name = `product${stage.suffix === "" ? ".jpg" : ".dark.png"}`;
  copyFileSync(path.join(stage.sync, name), `${OUT}/${name}`);
  console.log(`Kept ${name}`);
}

/** How far a drag turns a view, in degrees for each pixel (TURN_RATE of orbit.ts). */
const DEGREES = (0.008 * 180) / Math.PI;

/** The crystal turning once in its view, so that the GIF goes on without a jump. */
async function crystal(stage) {
  const { page } = stage;
  await draw(stage, "crystal");
  await page.waitForSelector("#crystal-sheet[open] .crystal3d-facts", {
    timeout: 60_000,
  });
  const box = await page
    .locator("#crystal-sheet .crystal3d-stage")
    .boundingBox();
  const [x, y] = [box.x + 40, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.wheel(0, -100);
  await page.waitForTimeout(500);
  const clip = await sheetBox(page, "#crystal-sheet");
  await gif(stage, "crystal", { clip, width: 830 }, async (frame) => {
    // A drag turns the block about the axes of the screen, so each step levels it, turns
    // it and tilts it again, and it stands upright all the way round.
    const steps = 36;
    const tilt = 13 / DEGREES;
    await page.mouse.down();
    for (let step = 0; step < steps; step += 1) {
      const across = x + ((step / steps) * 360) / DEGREES;
      await page.mouse.move(across, y);
      await page.mouse.move(across, y + tilt);
      await frame(0.12);
      await page.mouse.move(across, y);
    }
    await page.mouse.up();
  });
}

/** The window for pictures of the canvas alone, and the part of it that they show. */
const CANVAS_SIZE = { width: 1280, height: 880 };
const CANVAS = { x: 100, y: 72, width: 1140, height: 760 };

/**
 * The canvas without the panel beside it, the drawing whole, then `nearer` by some steps
 * of the wheel at a point of the picture, which stays where it is.
 */
async function onlyCanvas({ page }, nearer = 0, at = [0.5, 0.5]) {
  await page.locator('[data-command="sidebar"]').click();
  await fit(page);
  await wheel(
    page,
    [CANVAS.x + CANVAS.width * at[0], CANVAS.y + CANVAS.height * at[1]],
    -nearer,
  );
}

/** A sheet of stickers, near enough to see the badge, the cuts and the tabs. */
async function stickers(stage) {
  await draw(stage, "stickers");
  await onlyCanvas(stage, 5, [0.36, 0.01]);
  await still(stage, "stickers", CANVAS);
}

/** A model of 3D that the user sends, unfolded into paper, then one corner of it near. */
async function papercraft(stage) {
  const { page } = stage;
  await gif(stage, "papercraft", { poster: 1.5 }, async (frame) => {
    await openChat(page);
    await attach(page, lampshadeFiles());
    await chatFrames(stage, frame, () => type(stage, frame, "papercraft"));
    await frame(LASTS.after);
    await fit(page);
    await frame(LASTS.after);
  });
}

/** The boards of a piece on the plate, as the chat makes them of an order, which then come together in the 3D view. */
async function boards(stage, name, files) {
  const { page } = stage;
  await gif(stage, name, { poster: 1.5 }, async (frame) => {
    await openChat(page);
    if (files) {
      await attach(page, files);
    }
    await chatFrames(stage, frame, () => type(stage, frame, name));
    await fit(page);
    await frame(LASTS.after);
    await open3d(stage);
    const drag = await hand(page);
    await slide(page, "#model-sheet [data-apart]", APART);
    await frame(1);
    for (const t of eased(20)) {
      await slide(page, "#model-sheet [data-apart]", (1 - t) * APART);
      await drag.turn(t * 60, t * -8);
      await frame(0.08);
    }
    await drag.letGo();
    await frame(LASTS.after);
  });
}

/** A model of 3D that the user sends, taken apart into boards. */
const flatParts = (stage) => boards(stage, "flat-parts", birdhouseFile());

/** A spice rack that the user describes. */
const boardKit = (stage) => boards(stage, "board-kit");

/**
 * Pictures side by side on a plain ground, such as two pages or two phones: each a PNG
 * at so many pixels across, in a window of its own, as Chromium lays them out.
 */
async function sideBySide({ app, theme, suffix }, name, size, pictures, look) {
  const opened = app.waitForEvent("window");
  await app.evaluate(({ BrowserWindow }, size) => {
    const window = new BrowserWindow({
      ...size,
      useContentSize: true,
      frame: false,
      webPreferences: { sandbox: true },
    });
    window.loadURL("about:blank");
  }, size);
  const page = await opened;
  const [ground, shadow] =
    theme === "dark"
      ? ["#1d1f24", "0 10px 34px rgb(0 0 0 / 55%)"]
      : ["#e6e8ec", "0 10px 34px rgb(20 24 36 / 22%)"];
  await page.setContent(`<!doctype html><style>
    body { display: flex; justify-content: center; align-items: center; margin: 0;
      height: 100vh; overflow: hidden; background: ${ground}; gap: ${look.gap}px; }
    img { width: ${look.width}px; border-radius: ${look.radius}px; box-shadow: ${shadow}; }
  </style>${pictures
    .map(
      (each) =>
        `<img alt="" src="data:image/png;base64,${each.toString("base64")}">`,
    )
    .join("")}`);
  await page.waitForFunction(() =>
    [...document.images].every((image) => image.complete),
  );
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/${name}${suffix}.png`, ...shot });
  await page.close();
  console.log(`Took ${name}${suffix}.png`);
}

/** The cover and a page of steps of an assembly guide, from its PDF. */
async function guide(stage) {
  await draw(stage, "lock");
  await draw(stage, "guide");
  const pages = [1, 5].map((number) =>
    execFileSync("pdftoppm", [
      ...["-png", "-r", "150", "-f", String(number), "-l", String(number)],
      path.join(stage.sync, "guide.pdf"),
    ]),
  );
  await sideBySide(stage, "guide", { width: 1200, height: 800 }, pages, {
    gap: 28,
    width: 530,
    radius: 3,
  });
}

/** The editor of a guide whose design changed since, which says so and has the button that updates it. */
async function guideUpdate(stage) {
  const { page } = stage;
  await draw(stage, "lock");
  await draw(stage, "guide");
  const card = page.locator("#messages .download-edit").last();
  await page.evaluate(
    async (file) => {
      const { source } = await window.app.guideRead(file);
      const [id] = source.parts[0].objects;
      const { objects } = await window.app.document();
      const [a, b, c, d, e, f] = objects[id].transform;
      await window.app.edit("A larger part", [
        {
          type: "update-object",
          id,
          patch: { transform: [a * 1.05, b, c, d, e, f] },
        },
      ]);
    },
    await card.getAttribute("data-file"),
  );
  await card.click();
  await page.locator("#guide-editor .guide-edit-outdated").waitFor();
  await page.evaluate(() => document.activeElement.blur());
  await still(stage, "guide-update");
}

/** The list of what the check found in a gearbox, with the ring round one place. */
async function check(stage) {
  const { page } = stage;
  await draw(stage, "gearbox");
  await draw(stage, "ready");
  await page.locator("#check").click();
  await page.locator("#check-list .finding").first().click();
  await page.waitForTimeout(1500);
  // Back from the place that it shows, for more of both wheels.
  await wheel(page, [516, 330], 4);
  await still(stage, "check");
}

/** A crate of four boards drawn for a thicker one: the check names its slots, with the button that brings them to it. */
async function slots(stage) {
  const { page } = stage;
  await page.locator('[data-start="blank"]').click();
  await page.locator('[data-panel="layers"]').click();
  await page.selectOption("#material", "plywood-3");
  await page.evaluate(async () => {
    const { layers } = await window.app.document();
    const cuts = layers.find((layer) => layer.process === "cut");
    // Two slots of 3.7 mm in each board of 160 × 60 mm, half as deep as it is high.
    const boards = [
      ["Board A", 30, 30, false],
      ["Board B", 30, 110, false],
      ["Board C", 220, 30, true],
      ["Board D", 220, 110, true],
    ];
    const notch = (x, open, bottom) =>
      `H${x - 1.85} V${bottom} H${x + 1.85} V${open}`;
    await window.app.edit("A crate for a thicker board", [
      { type: "set-artboard", artboard: { width: 420, height: 210 } },
      ...boards.map(([name, x, y, below], at) => ({
        type: "add-object",
        layer: cuts.id,
        index: at,
        object: {
          id: `board-${at}`,
          kind: "path",
          name,
          transform: below ? [1, 0, 0, -1, x, y + 60] : [1, 0, 0, 1, x, y],
          style: { fill: null, stroke: "#e03131", strokeWidth: 0.4 },
          process: null,
          d: `M0 0 ${notch(40, 0, 30)} ${notch(120, 0, 30)} H160 V60 H0 Z`,
        },
      })),
    ]);
    await window.app.assemble();
  });
  await fit(page);
  await page.waitForFunction(
    () => document.querySelector("#check")?.className === "warning",
  );
  await page.locator("#check").click();
  await page.locator("#check-list .fix").waitFor();
  await page.mouse.move(2, 2);
  await still(stage, "slots");
}

/** A sign longer than the bed: the sheet that splits it, its seam between two letters, then its two pieces as the chat makes them. */
async function split(stage) {
  const { page } = stage;
  await draw(stage, "garden-sign");
  await page.locator("#canvas-note .canvas-note-action").click();
  await page.locator("#split-sheet[open] .split-picture").waitFor();
  await page.mouse.move(2, 2);
  await still(stage, "split");
  await page.locator('#split-sheet [data-split="cancel"]').click();
  await page.locator("#split-sheet").waitFor({ state: "hidden" });
  await draw(stage, "garden-pieces");
  await fit(page);
  await still(stage, "split-pieces");
}

/** The sheet of a kerf test cut by the diode, its comb and its tab on the canvas before they are added. */
async function kerfTest(stage) {
  const { page } = stage;
  await page.locator('[data-start="blank"]').click();
  await page.locator('[data-panel="layers"]').click();
  await page.selectOption("#material", "plywood-3");
  // A sheet little larger than the test, so that its numbers can be read.
  await page.evaluate(() =>
    window.app.edit("A rest of plywood", [
      {
        type: "set-artboard",
        artboard: { width: 140, height: 80, machine: "x1" },
      },
    ]),
  );
  await fit(page);
  await page.locator('#tools [data-command="add"]').click();
  await page.locator('#add-menu [data-add="kerf-test"]').click();
  await page.locator("#kerf-sheet[open]").waitFor();
  await page.selectOption('#kerf-form [name="module"]', "20@blue");
  await page.waitForFunction(
    () => document.querySelector("#canvas").dataset.previewing === "true",
  );
  await page.waitForTimeout(700);
  await still(stage, "kerf-test");
}

/** Tokens to cut, two of which fall through the honeycomb: the check names them, with its button that holds them. */
async function smallParts(stage) {
  const { page } = stage;
  await page.locator('[data-start="blank"]').click();
  await page.evaluate(() => window.app.setSettings({ bedCell: 8 }));
  const layer = await page.evaluate(async () => {
    await window.app.edit("The plate", [
      {
        type: "set-artboard",
        artboard: { width: 135, height: 70, machine: "x1" },
      },
    ]);
    const { layers } = await window.app.document();
    return layers.find((each) => each.process === "cut").id;
  });
  await page.evaluate(
    (operations) => window.app.edit("Tokens", operations),
    tokens(layer),
  );
  await fit(page);
  await page.waitForFunction(
    () => document.querySelector("#check")?.className === "warning",
  );
  await page.locator("#check").click();
  await page.locator("#check-list .fix").waitFor();
  await page.mouse.move(2, 2);
  await still(stage, "small-parts");
}

/** A picture traced in colours: the sheet with each colour over it before anything is drawn. */
async function traceColours(stage) {
  const { page } = stage;
  await page.locator('[data-start="blank"]').click();
  // A badge drawn by the page: a sun behind two ridges, on paper.
  const src = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [900, 600];
    const context = canvas.getContext("2d");
    const shape = (colour, points) => {
      context.fillStyle = colour;
      context.beginPath();
      for (const [x, y] of points) {
        context.lineTo(x, y);
      }
      context.fill();
    };
    context.fillStyle = "#fbfaf7";
    context.fillRect(0, 0, 900, 600);
    context.fillStyle = "#f2a541";
    context.beginPath();
    context.arc(470, 210, 110, 0, 2 * Math.PI);
    context.fill();
    shape("#6c8ebf", [
      [90, 470],
      [300, 150],
      [420, 330],
      [560, 190],
      [810, 470],
    ]);
    shape("#ffffff", [
      [300, 150],
      [350, 225],
      [318, 212],
      [296, 238],
      [262, 208],
    ]);
    shape("#2f4b7c", [
      [90, 500],
      [250, 330],
      [400, 450],
      [600, 300],
      [810, 500],
    ]);
    shape("#2d6a4f", [
      [90, 540],
      [90, 480],
      [330, 440],
      [560, 480],
      [810, 450],
      [810, 540],
    ]);
    return canvas.toDataURL("image/png");
  });
  await page.evaluate(async (src) => {
    const { layers } = await window.app.document();
    await window.app.edit("A badge", [
      {
        type: "add-object",
        layer: layers[0].id,
        index: 0,
        object: {
          id: "badge",
          kind: "image",
          name: "Badge",
          transform: [1, 0, 0, 1, 40, 40],
          style: { fill: null, stroke: null, strokeWidth: 0 },
          process: null,
          width: 90,
          height: 60,
          src,
        },
      },
    ]);
  }, src);
  await fit(page);
  await page.locator('[data-panel="layers"]').click();
  await page.locator('#layers .node[data-object="badge"]').click();
  await page.locator('[data-panel="inspector"]').click();
  await page.$eval('#panel-inspector [data-act="trace:colors"]', (button) =>
    button.click(),
  );
  await page.locator("#vector-sheet .vector-swatches li").nth(3).waitFor();
  await page.evaluate(() => document.activeElement.blur());
  await still(stage, "trace-colours");
}

/** A side of a lamp shade as Illustrator would save it: red outlines, folds in dashes, a blue ring and a star. */
const LAMP_SHADE = `<svg xmlns="http://www.w3.org/2000/svg" width="340mm" height="150mm" viewBox="0 0 340 150" fill="none" stroke-width="0.1">
  <path d="M10 10 H330 V140 H10 Z" stroke="#ff0000"/>
  ${[25, 315].map((x) => [30, 75, 120].map((y) => `<circle cx="${x}" cy="${y}" r="3" stroke="#ff0000"/>`).join("")).join("")}
  <path d="M90 10 V140 M170 10 V140 M250 10 V140" stroke="#000000" stroke-dasharray="4 2"/>
  ${[130, 210].map((x) => `<circle cx="${x}" cy="75" r="31" stroke="#0000ff"/><path transform="translate(${x} 77)" d="M0 -25 L6 -8 L24 -8 L9.5 3 L15 20 L0 9.5 L-15 20 L-9.5 3 L-24 -8 L-6 -8 Z" fill="#222222"/>`).join("")}
</svg>`;

/** A lamp shade that came in as an SVG: the card says what is cut, scored and engraved. */
async function imported(stage) {
  const { page, app } = stage;
  await page.locator('[data-start="blank"]').click();
  await page.evaluate(() =>
    window.app.edit("The sheet", [
      {
        type: "set-artboard",
        artboard: { width: 400, height: 260, machine: "x1" },
      },
    ]),
  );
  const file = path.join(
    mkdtempSync(path.join(tmpdir(), "import-")),
    "Lamp shade.svg",
  );
  writeFileSync(file, LAMP_SHADE);
  await app.evaluate(({ dialog }, chosen) => {
    dialog.showOpenDialog = async () => ({
      canceled: false,
      filePaths: [chosen],
    });
  }, file);
  await page.evaluate(() => window.app.project("import"));
  await page.locator("#import-card .import-row").nth(3).waitFor();
  await page.locator('[data-panel="layers"]').click();
  await fit(page);
  await still(stage, "import");
}

/** A photo in every raster method on birch, side by side. */
async function compare(stage) {
  const { page } = stage;
  const photo = await mountains(page);
  // The sheet says the name of the photo.
  const name = stage.language === "de" ? "Berge.png" : "mountains.png";
  await draw(stage, "compare", { [name]: photo });
  await page.locator("#compare-sheet[open]").waitFor();
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll("#compare-sheet .compare-tile")].every(
        (tile) => tile.hasAttribute("data-ready"),
      ),
    null,
    { timeout: 120_000 },
  );
  await page.evaluate(() => document.activeElement.blur());
  // Down to the names of the last row, without the button below them.
  const sheet = await sheetBox(page, "#compare-sheet");
  await still(stage, "compare", { ...sheet, height: 540 });
}

/** A design in vinyl of three colours, a mat for each. */
async function vinyl(stage) {
  await draw(stage, "vinyl");
  await onlyCanvas(stage);
  await still(stage, "vinyl", { x: 96, y: 204, width: 1172, height: 404 });
}

/** Three drafts of a sign side by side, each with the button that takes it. */
async function variants(stage) {
  await draw(stage, "variants");
  await onlyCanvas(stage);
  // The whole drawing is the first draft: out to all three, then as large as they fit
  // side by side, and the middle one into the middle, by the buttons that take them.
  const { page } = stage;
  const picks = () =>
    page.$$eval(".variant-pick", (buttons) =>
      buttons.map((button) => {
        const { x, y, width } = button.getBoundingClientRect();
        return { x: x + width / 2, y };
      }),
    );
  await wheel(page, [305, 104], 8);
  const apart = async () => {
    const [one, two] = await picks();
    return two.x - one.x;
  };
  for (let step = 0; step < 12 && (await apart()) < 330; step += 1) {
    await wheel(page, [686, 330], -1);
  }
  const middle = (await picks())[1];
  await page.mouse.move(700, 500);
  await page.mouse.wheel(middle.x - 686, middle.y - 236);
  await page.mouse.move(2, 2);
  await settled(page);
  const each = await apart();
  const [first] = await picks();
  await still(stage, "variants", {
    x: Math.round(first.x - each * 0.55),
    y: Math.round(first.y - 24),
    width: Math.round(each * 3.1),
    height: Math.round(each * 0.76 + 84),
  });
}

/** Where the O1's scans lie, as xTool Studio keeps them. */
const STUDIO = mkdtempSync(path.join(tmpdir(), "studio-"));
/** Key fobs on the board of the O1, each with the print where it lies, then the next ones. */
async function blanks(stage) {
  const folder = path.join(
    STUDIO,
    "DT002/diagnostic/O1/backup/board-background/small-board/UV_PRINT/02_UV_PRINT_getACBSImage/output",
  );
  mkdirSync(folder, { recursive: true });
  writeFileSync(path.join(folder, "1.jpeg"), await boardScan(stage.page));
  await draw(stage, "blanks");
  // Without the zones of the material, which lie under the prints.
  await stage.page.locator("#toggle-found").click();
  await stage.page.locator("#toggle-grid").click();
  await onlyCanvas(stage, 6, [0.02, 0.24]);
  await stage.page.mouse.move(700, 500);
  await stage.page.mouse.wheel(0, 158);
  await stage.page.mouse.move(2, 2);
  await still(stage, "blanks", CANVAS);
  // The next round: six in a row, scanned, and the same step again.
  await gif(stage, "next-blanks", { clip: CANVAS }, async (frame) => {
    await frame(2.5);
    writeFileSync(path.join(folder, "1.jpeg"), await boardScan(stage.page, 6));
    const answer = await stage.page.evaluate(() =>
      window.app.printer.blanks([]),
    );
    if (!(answer.ok && answer.value.removed > 0)) {
      throw new Error(`The next round placed ${JSON.stringify(answer)}.`);
    }
    await stage.page.waitForTimeout(700);
    await frame(3.5);
  });
}

/** A board on the X1's bed in the shadow of the lid, whose guessed edges are dashed. */
async function unsureEdge(stage) {
  const { page } = stage;
  await page.locator('[data-start="blank"]').click();
  const bed = await shadowedBed(page);
  await page.evaluate(
    (bed) =>
      window.app.edit("A photo of a board in a shadow", [
        {
          type: "set-artboard",
          artboard: { width: 300, height: 200, machine: "x1" },
        },
        { type: "set-bed", bed },
      ]),
    bed,
  );
  await fit(page);
  await onlyCanvas(stage);
  await still(stage, "unsure-edge", CANVAS);
}

/** The file of the live video that stands in for that of the X1. */
const LIVE = path.join(mkdtempSync(path.join(tmpdir(), "live-")), "live.json");
/** How many pictures of the video come in a second. */
const LIVE_FPS = 20;
/** Writes the film of the bed that stands in for the live video of the X1. */
async function liveFilm(page) {
  const bed = path.join(path.dirname(LIVE), "bed.png");
  writeFileSync(bed, await bedPicture(page));
  // The same picture over and over, each a unit of its own that needs no other.
  const video = execFileSync("ffmpeg", [
    ...["-loglevel", "error", "-loop", "1", "-i", bed, "-frames:v", "8"],
    ...["-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", "-g", "1"],
    ...["-bf", "0", "-profile:v", "baseline", "-threads", "1"],
    ...["-x264-params", "aud=1:slices=1", "-f", "h264", "-"],
  ]);
  const starts = [];
  for (let at = 0; at + 4 < video.length; at += 1) {
    // Each unit begins with its delimiter, NAL 9.
    if (video.readUInt32BE(at) === 1 && (video[at + 4] & 31) === 9) {
      starts.push(at);
    }
  }
  const place = {
    camera: "far",
    ...{ x: -12, y: -20, width: 640, height: 360, columns: 1, rows: 1 },
    points: [0, 0, 640, 0, 0, 360, 640, 360],
    uv: [0, 0, 1, 0, 0, 1, 1, 1],
  };
  const units = starts.map((at, i) =>
    video.subarray(at, starts[i + 1]).toString("base64"),
  );
  writeFileSync(LIVE, JSON.stringify({ fps: LIVE_FPS, far: { units, place } }));
}

/** The live video of the bed under the parts, as one lays them onto a rest of plywood. */
async function live(stage) {
  const { page } = stage;
  await liveFilm(page);
  await pairedX1(stage);
  await draw(stage, "wheels");
  // The window learns of the pairing as the sheet of the devices opens.
  await page.locator(".device-button").click();
  await page.locator('#laser-sheet [data-laser="close"]').click();
  await page.locator("#toggle-live").click();
  await page.waitForFunction(
    () => Number(document.querySelector("#live-bar")?.dataset.frames) > 20,
    null,
    { timeout: 30_000 },
  );
  // The bar counts the pictures that this computer shows in a second: one more or less at
  // times, and far fewer on one that draws without a graphics card, as the runners of the
  // CI do. The picture says how many the stand-in sends, on every computer the same.
  await page.evaluate((sent) => {
    const bar = document.querySelector("#live-bar");
    const say = () => {
      const texts = document.createTreeWalker(bar, NodeFilter.SHOW_TEXT);
      for (let text = texts.nextNode(); text; text = texts.nextNode()) {
        const said = text.data.replace(/\d+(?= fps)/, String(sent));
        if (said !== text.data) {
          text.data = said;
        }
      }
    };
    new MutationObserver(say).observe(bar, {
      characterData: true,
      childList: true,
      subtree: true,
    });
    say();
  }, LIVE_FPS);
  await page.locator("#live-bar", { hasText: `${LIVE_FPS} fps` }).waitFor();
  await still(stage, "live");
}

/** The size of a phone, in CSS pixels. */
const PHONE = { width: 390, height: 844 };

/** A phone paired with the app, as its page in a window of its own. */
async function pairedPhone({ app, page, theme }) {
  await page.locator('#titlebar [data-command="phone"]').click();
  await page.locator('#phone-form input[name="on"]').click();
  await page.locator("#phone-form .phone-qr").waitFor();
  const { port, code } = await page.evaluate(() => window.app.phone.status());
  const opened = app.waitForEvent("window");
  await app.evaluate(
    ({ BrowserWindow }, { address, size }) => {
      const window = new BrowserWindow({
        ...size,
        useContentSize: true,
        frame: false,
        webPreferences: { partition: "phone", backgroundThrottling: false },
      });
      window.loadURL(address);
    },
    { address: `http://127.0.0.1:${port}/#${code}`, size: PHONE },
  );
  const phone = await opened;
  await phone.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
  await phone.locator('.link[data-state="on"]').waitFor();
  // Without the bars of a window on a desktop, which no phone shows.
  await phone.addStyleTag({
    content: "::-webkit-scrollbar { display: none; }",
  });
  return phone;
}

/** The chat, the drawing as lasered and the model in 3D, each on a phone. */
async function phones(stage) {
  await draw(stage, "box");
  await draw(stage, "assembled");
  const phone = await pairedPhone(stage);
  const shots = [];
  const take = async () => {
    await phone.waitForTimeout(1500);
    shots.push(await phone.screenshot(shot));
  };
  await phone.locator("#messages .model3d-open").last().waitFor();
  await phone.evaluate(() => {
    document.querySelector("#messages").scrollTop = 1e6;
  });
  await take();
  await phone.locator('[data-tab="canvas"]').click();
  await phone.locator('[data-act="look"]').click();
  // The lid, a little nearer.
  await phone.mouse.move(232, 430);
  for (let step = 0; step < 4; step += 1) {
    await phone.mouse.wheel(0, -120);
    await phone.waitForTimeout(60);
  }
  await phone.mouse.move(2, 2);
  await take();
  await phone.locator('[data-tab="chat"]').click();
  await phone.locator("#messages .model3d-open").last().click();
  await phone.waitForFunction(() => {
    const state = document
      .querySelector("#model3d .model3d-stage")
      ?.model3d?.state();
    return state?.loading === 0 && state.meshing === 0 && state.frames > 0;
  });
  await take();
  await sideBySide(stage, "phone", { width: 1200, height: 800 }, shots, {
    gap: 40,
    width: 342,
    radius: 26,
  });
}

/** On the phone, the steps of an answer behind one row, and the time left of a job under the live video. */
async function phoneLive(stage) {
  const { page } = stage;
  await liveFilm(page);
  await pairedX1(stage);
  await draw(stage, "wheels");
  await page.locator(".device-button").click();
  await page.locator('#laser-sheet [data-laser="close"]').click();
  await page.locator('[data-panel="layers"]').click();
  await page.selectOption("#material", "plywood-3");
  const phone = await pairedPhone(stage);
  const shots = [];
  await phone.locator("#messages .step-fold").first().waitFor();
  await phone.waitForTimeout(1500);
  shots.push(await phone.screenshot(shot));
  // The clock of the phone stands still, so that the picture is the same each time.
  const noon = Date.UTC(2026, 0, 15, 12, 0);
  await phone.evaluate((now) => {
    window.nowIs = now;
    Date.now = () => window.nowIs;
  }, noon);
  await phone.locator('[data-tab="live"]').click();
  await phone.locator('.live-job [data-job="start"]').click();
  await phone.locator(".live-job .job-bar").waitFor();
  const seconds = await phone.evaluate(
    () => JSON.parse(localStorage.getItem("promptline-job")).seconds,
  );
  await phone.evaluate(
    (now) => {
      window.nowIs = now;
    },
    noon + seconds * 400,
  );
  await phone.waitForFunction(
    () => Number(document.querySelector(".live-job .job-bar").value) > 0.39,
  );
  await phone.locator(".live-badge:not([hidden])").waitFor();
  await phone.evaluate((sent) => {
    const fps = document.querySelector(".live-fps");
    const say = () => {
      const said = fps.textContent.replace(/\d+/, String(sent));
      if (said !== fps.textContent) {
        fps.textContent = said;
      }
    };
    new MutationObserver(say).observe(fps, {
      childList: true,
      characterData: true,
      subtree: true,
    });
    say();
  }, LIVE_FPS);
  await phone.waitForTimeout(1500);
  shots.push(await phone.screenshot(shot));
  await sideBySide(stage, "phone-live", { width: 1200, height: 800 }, shots, {
    gap: 60,
    width: 342,
    radius: 26,
  });
}

/** The code of the keepsake box. */
const CODE = [2, 7, 1, 1];
/** The number lock of a box set to its code, its bar dropped, and the lid opened. */
async function lock(stage) {
  const { page } = stage;
  await draw(stage, "lock");
  await open3d(stage);
  const clip = await sheetBox(page, "#model-sheet");
  // Near the lock first, where its discs and its bar show.
  const aim = await hand(page);
  await aim.turn(50, 10);
  await aim.letGo();
  const near = await hand(page, "right");
  await near.turn(0, 34);
  await near.letGo();
  await page.mouse.wheel(0, -480);
  const joint = (name, value) =>
    slide(page, `#model-sheet [data-joint="${name}"]`, value);
  const lid = (value) => joint("Hinge lid", value);
  const bar = (value) => joint("Number lock bar", value);
  const disc = (at, value) => joint(`Number lock disc ${at + 1}`, value);
  await gif(
    stage,
    "lock",
    { clip, width: 830, dither: SOLID },
    async (frame) => {
      await frame(1.2);
      // Ten digits round a disc, 36° each; the short way round.
      const angles = CODE.map((digit) => (digit > 5 ? digit - 10 : digit) * 36);
      for (const [at, angle] of angles.entries()) {
        for (const t of eased(4)) {
          await disc(at, t * angle);
          await frame(0.09);
        }
      }
      await frame(0.4);
      for (const t of eased(3)) {
        await bar(t * 3);
        await frame(0.1);
      }
      await frame(0.5);
      for (let step = 0; step < 7; step += 1) {
        await page.mouse.wheel(0, 80);
        await frame(0.08);
      }
      const drag = await hand(page);
      for (const t of eased(14)) {
        await lid(t * 105);
        await drag.turn(t * -80, t * 8);
        await frame(0.08);
      }
      await frame(1.6);
      for (const t of eased(12)) {
        await lid((1 - t) * 105);
        await drag.turn((1 - t) * -80, (1 - t) * 8);
        await frame(0.08);
      }
      await drag.letGo();
      for (let step = 0; step < 7; step += 1) {
        await page.mouse.wheel(0, -80);
        await frame(0.08);
      }
      for (const t of eased(3)) {
        await bar((1 - t) * 3);
        for (const [at, angle] of angles.entries()) {
          await disc(at, (1 - t) * angle);
        }
        await frame(0.09);
      }
    },
  );
}

await session(
  ["start", "clock", "look", "features", "price", "palette"],
  clockAndSample,
  { sample: true },
);
await session(["material-test"], materialTest);
await session(["devices"], devices, { sample: true, env: DEVICES });
await session(["box"], box);
await session(["quote"], quote, {
  settings: RATES,
  size: { width: 1280, height: 880 },
});
await session(["series"], series);
await session(["acrylic"], acrylic);
await session(["apart"], apart, { size: SHEET_SIZE });
await session(["product"], product);
await session(["lock"], lock);
await session(["live"], live, { env: { PROMPTLINE_LIVE_STAND_IN: LIVE } });
await session(["vinyl"], vinyl);
await session(["variants"], variants);
await session(["blanks", "next-blanks"], blanks, {
  env: { PROMPTLINE_STUDIO_STAND_IN: STUDIO },
  size: CANVAS_SIZE,
});
await session(["stickers"], stickers, { size: CANVAS_SIZE });
await session(["guide"], guide);
await session(["guide-update"], guideUpdate);
await session(["check"], check);
await session(["compare"], compare);
await session(["phone"], phones, {
  env: { PROMPTLINE_PHONE_HOST: "127.0.0.1" },
});
await session(["phone-live"], phoneLive, {
  env: { PROMPTLINE_LIVE_STAND_IN: LIVE, PROMPTLINE_PHONE_HOST: "127.0.0.1" },
});
await session(["papercraft"], papercraft);
await session(["flat-parts"], flatParts);
await session(["board-kit"], boardKit);
// Its sheet has a row more below the view.
await session(["crystal"], crystal, { size: { width: 1280, height: 740 } });
await session(["slots"], slots);
await session(["split", "split-pieces"], split);
await session(["kerf-test"], kerfTest);
await session(["unsure-edge"], unsureEdge, { size: CANVAS_SIZE });
await session(["small-parts"], smallParts);
await session(["trace-colours"], traceColours);
await session(["import"], imported);
// The pictures of README.de.md, in a German window.
await session(["start", "clock", "look"], clockAndSample, {
  sample: true,
  language: "de",
});
await session(["compare"], compare, { language: "de" });
// The connection to the app that was ended at once would keep Node waiting.
process.exit(0);
