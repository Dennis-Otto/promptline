// Photographs Promptline for the README and the website, as test/pictures/run.sh
// starts it in its container: the app itself, built from this repository, in a window
// of 1280 × 800 on a virtual screen, once in the light appearance and once in the
// dark one. The chat runs test/pictures/demo-agent.mjs in place of Claude Code, which
// draws with the real tools of Promptline, so that its pictures show what an agent
// does without a model. Each picture lands in /tmp/pictures as <name>.png or
// <name>.gif, and as <name>.dark.png or <name>.dark.gif in the dark.
//
// A GIF has a frame for each step that the chat shows, each as long as its kind
// lasts, and never the time that a step took: the agent waits for the photo of each
// step, so that the same code makes the same frames, which the screenshot bot keeps.
//
//   node test/pictures/pictures.mjs            every picture
//   node test/pictures/pictures.mjs clock box  only those whose names begin so

import { execFileSync } from "node:child_process";
import {
  chmodSync,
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

const OUT = "/tmp/pictures";
const SIZE = { width: 1280, height: 800 };
/** The width of the GIFs. */
const GIF_WIDTH = 1024;
/** How long a frame of a GIF lasts, in seconds, by what it shows. */
const LASTS = {
  typing: 0.06,
  sent: 0.6,
  tool: 0.14,
  text: 1.4,
  end: 2.5,
  after: 4,
};
const wanted = process.argv.slice(2);
const want = (name) =>
  wanted.length === 0 || wanted.some((each) => name.startsWith(each));

mkdirSync(OUT, { recursive: true });
const here = path.dirname(fileURLToPath(import.meta.url));
// The command that the chat starts in place of `claude`.
const agent = path.join(mkdtempSync(path.join(tmpdir(), "demo-")), "claude");
writeFileSync(
  agent,
  `#!/bin/sh\nexec "${process.execPath}" "${path.join(here, "demo-agent.mjs")}" "$@"\n`,
);
chmodSync(agent, 0o755);

const PROMPTS = {
  clock:
    "The kit of an astronomical clock for the X1, from 3 mm birch plywood: a dial of 300 mm with the plate of an astrolabe for 50° north, day and night engraved in greys and twice twelve Roman hours, a train of involute wheels that mesh, whose module a parameter drives, a Graham escape wheel, the pendulum, the hands of the sun and the moon, a disc of the phases of the moon and a comb that tests the kerf.",
  box: "A box of 160 × 100 × 70 mm with finger joints and a lid, from 4 mm poplar, with a compass rose engraved on the lid.",
  thicker: "Make it for 6 mm poplar.",
  series:
    "Key rings of 3 mm acrylic for the 18 people of our makerspace, each with their name, nested on the X1. What does the sheet cost?",
};

/** Starts the app with its own settings in a folder of this run. */
async function launch(theme, sync) {
  const data = mkdtempSync(path.join(tmpdir(), "promptline-data-"));
  writeFileSync(
    path.join(data, "settings.json"),
    JSON.stringify({
      theme,
      language: "en",
      checkForUpdates: false,
      selfCheck: false,
      claudeCommand: agent,
      chatEffort: "medium",
      // Without the setup of the first start, whose sheet would cover the window.
      welcomed: true,
    }),
  );
  const app = await electron.launch({
    // SwiftShader from the start: the virtual screen has no GPU, and a GPU process that
    // gives up later leaves the window with pictures that no longer change.
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "."],
    env: {
      ...process.env,
      PROMPTLINE_USER_DATA: data,
      PROMPTLINE_DEMO_SYNC: sync,
      // The time under each answer, which the pictures would otherwise measure anew.
      PROMPTLINE_TASK_MS: "38000",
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
  }, SIZE);
  // The app starts with one new document. A second tab opens the sample from its start
  // page in its place, and the first keeps its start page for the chat.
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

/** Takes a picture of the window. */
async function still(page, name, suffix) {
  await page.waitForTimeout(700);
  await settled(page);
  await page.screenshot({ path: `${OUT}/${name}${suffix}.png`, ...shot });
  console.log(`Took ${name}${suffix}.png`);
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

/**
 * Records a GIF: `act` gets a function that takes a frame of a kind, and sends a
 * message; then a frame of each step of the agent, until `turns` more turns of the
 * chat have ended, a frame of the end, and of what `after` shows, if given.
 */
async function record(page, sync, name, suffix, act, turns, after) {
  // The chat of each tab is a process of its own, which counts its steps from one.
  rmSync(sync, { recursive: true, force: true });
  mkdirSync(sync);
  const folder = mkdtempSync(path.join(tmpdir(), `frames-${name}-`));
  const frames = [];
  const frame = async (kind) => {
    await settled(page);
    const file = path.join(
      folder,
      `${String(frames.length).padStart(5, "0")}.png`,
    );
    await page.screenshot({ path: file, ...shot });
    frames.push({ file, seconds: LASTS[kind] });
  };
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
        await frame(step.kind);
        taken = step.step;
        writeFileSync(path.join(sync, `ack-${taken}`), "");
        continue;
      }
      if (!acting && (await turnsDone(page)) >= before + turns) {
        return;
      }
      if (Date.now() - started > 300_000) {
        throw new Error(`${name} didn't end within five minutes.`);
      }
      await page.waitForTimeout(15);
    }
  })();
  await act(frame);

  acting = false;
  await steps;
  await page.waitForTimeout(400);
  await frame("end");
  if (after) {
    await after();
    await page.waitForTimeout(600);
    await frame("after");
  }
  // Each frame as long as its kind lasts.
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
  const scale = `scale=${GIF_WIDTH}:-1:flags=lanczos`;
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
      `[0:v]${scale}[x];[x][1:v]paletteuse=dither=sierra2_4a:diff_mode=rectangle`,
      ...["-fps_mode", "passthrough", "-loop", "0"],
      `${OUT}/${name}${suffix}.gif`,
    ],
    { stdio: "inherit" },
  );
  rmSync(folder, { recursive: true, force: true });
  console.log(`Recorded ${name}${suffix}.gif from ${frames.length} frames.`);
}

/** Types a message into a field, a frame every few words, and sends it with `send`. */
async function type(field, prompt, frame, send) {
  await field.click();
  await field.fill("");
  const words = prompt.split(" ");
  for (let i = 0; i < words.length; i += 4) {
    await field.pressSequentially(
      `${i === 0 ? "" : " "}${words.slice(i, i + 4).join(" ")}`,
    );
    await frame("typing");
  }
  await frame("sent");
  await send();
}

const chatField = (page) => page.locator('textarea[name="prompt"]');
/** The chat's field, as the button of the start page shows it. */
async function startField(page) {
  await page.locator('[data-start="chat"]').click();
  return chatField(page);
}

/**
 * Runs `scene` in an app of its own, which starts with an empty tab that shows its
 * start page and the sample project beside it: each chat that a GIF records is the first one
 * of its app, on that tab. (In the virtual screen, a chat on a tab opened later
 * stops the pictures of the window.)
 */
async function session(theme, scene) {
  const suffix = theme === "dark" ? ".dark" : "";
  const sync = mkdtempSync(path.join(tmpdir(), "sync-"));
  const { app, page } = await launch(theme, sync);
  // A first picture before the first frame of a recording, as the window settles.
  await page.waitForTimeout(3000);
  await settled(page);
  await page.screenshot(shot);
  try {
    await scene(page, sync, suffix);
  } finally {
    // At once, without the question whether to save the drawings of the chat.
    await app
      .evaluate(({ app: electronApp }) => electronApp.exit(0))
      .catch(() => {});
    app.process().kill("SIGKILL");
  }
}

/** The chat draws the kit of a clock, then the pictures of the sample project. */
async function clockAndSample(page, sync, suffix) {
  // The start page of a new tab.
  if (want("start")) {
    await still(page, "start", suffix);
  }
  // The chat draws the kit of a clock on the empty tab, from the start page, and the
  // material preview shows it as the laser makes it.
  if (want("clock")) {
    await record(
      page,
      sync,
      "clock",
      suffix,
      async (frame) =>
        type(await startField(page), PROMPTS.clock, frame, () =>
          page.keyboard.press("Enter"),
        ),
      1,
      () => page.locator("#toggle-look").click(),
    );
    await still(page, "clock-look", suffix);
    await page.locator("#toggle-look").click();
  }
  // The sample project, as the laser makes it: the material preview, with the layers
  // and their processes beside it.
  await page.locator("#doc-tabs [data-tab]").nth(1).click();
  await page.waitForFunction(
    () => Number(document.querySelector("#canvas").dataset.objects) > 20,
  );
  if (want("look")) {
    await page.click('[data-panel="layers"]');
    await page.locator("#toggle-look").click();
    await still(page, "look", suffix);
    await page.locator("#toggle-look").click();
  }
  // Its features: the parameters and what follows them.
  if (want("features")) {
    await page.click('[data-panel="features"]');
    await still(page, "features", suffix);
  }
  // The inspector with nothing selected: how long the laser runs, and the price.
  if (want("price")) {
    await page.click('[data-panel="inspector"]');
    await still(page, "price", suffix);
  }
  // The devices of xTool.
  if (want("devices")) {
    await page.locator(".device-button").click();
    // Once the search of the network has ended, as the sheet starts it.
    await page
      .waitForFunction(
        () =>
          [...document.querySelectorAll("button")].some(
            (button) =>
              button.textContent?.trim() === "Search" &&
              !button.disabled &&
              button.offsetParent !== null,
          ),
        null,
        { timeout: 30_000 },
      )
      .catch(() => {});
    await still(page, "devices", suffix);
    await page.keyboard.press("Escape");
  }
  // The sheet of the material test, from the + menu.
  if (want("material-test")) {
    await page.getByRole("button", { name: /Add a shape/ }).click();
    await page.locator('#add-menu [data-add="test-grid"]').click();
    await still(page, "material-test", suffix);
    await page.keyboard.press("Escape");
  }
  // The command palette over the sample, all of it selected: the search lists only the
  // commands that run on the selection, and with nothing selected none of nesting.
  if (want("palette")) {
    await page.keyboard.press("Control+A");
    await page.keyboard.press("Control+K");
    await page.keyboard.type("nest");
    await still(page, "palette", suffix);
    await page.keyboard.press("Escape");
  }
}

/** A box with finger joints, then the same box for thicker plywood, in one chat. */
async function box(page, sync, suffix) {
  await record(
    page,
    sync,
    "box",
    suffix,
    async (frame) => {
      await type(await startField(page), PROMPTS.box, frame, () =>
        page.keyboard.press("Enter"),
      );
      await page.waitForFunction(
        () => document.querySelectorAll("#messages .turn-row").length > 0,
        null,
        { timeout: 300_000 },
      );
      await page.waitForTimeout(400);
      await frame("end");
      // The panels in poplar, where the fingers show, before they grow.
      await page.locator("#toggle-look").click();
      await page.waitForTimeout(600);
      await frame("end");
      await type(chatField(page), PROMPTS.thicker, frame, () =>
        page.keyboard.press("Enter"),
      );
    },
    2,
  );
}

/** Key rings for a makerspace, a copy for each name, and what they cost. */
async function series(page, sync, suffix) {
  await record(
    page,
    sync,
    "series",
    suffix,
    async (frame) =>
      type(await startField(page), PROMPTS.series, frame, () =>
        page.keyboard.press("Enter"),
      ),
    1,
  );
}

const STILLS = [
  "start",
  "clock",
  "look",
  "features",
  "price",
  "devices",
  "material-test",
  "palette",
];
for (const theme of ["light", "dark"]) {
  if (STILLS.some(want)) {
    await session(theme, clockAndSample);
  }
  if (want("box")) {
    await session(theme, box);
  }
  if (want("series")) {
    await session(theme, series);
  }
}
// The connection to the app that was ended at once would keep Node waiting.
process.exit(0);
