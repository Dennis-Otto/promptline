// The performance benchmark of Promptline: starts the build in dist/ in Electron, as
// the step App does, opens a large project made up of numbers (projects.ts) and
// measures every operation a user or the chat's agent makes, in the main process and
// in the page: time, CPU, memory, the longest stall, the bytes of IPC and the frames.
// docs/performance.md says what it found and what to make faster.
//
//   npm run build
//   node test/bench/run.mjs --size M --out <folder> [--size L ...]
//        [--ops open,edit,...] [--profile edit,run_tools_10,...] [--recovery]
//        [--mcp-port 47998] [--phone-port 47999]
//
// Its results go into <folder>: results.json, and a table in results.md. It keeps the
// app's data and its temp files in <folder> too, and the app's window closes as it
// ends. Nothing in it is the user's: the projects and their pictures are made here.
import {
  mkdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fetchElectron } from "../../scripts/fetch-electron.mjs";
import { benchMcpClient, callBenchTool, launchBenchApp, root } from "./app.mjs";
import {
  calibrate,
  cdpOf,
  countIpc,
  drawnAfter,
  drawsNow,
  idleCpu,
  installProbes,
  ipcCounted,
  mainStall,
  measure,
  pageNow,
  profileTop,
  profileTotal,
  projectShown,
  settled,
  startFrames,
  startMainProfile,
  startPageProfile,
  stopFrames,
  stopMainProfile,
  stopPageProfile,
  typingLatency,
} from "./measure.mjs";
import { drawBenchPictures } from "./pictures.mjs";
import {
  BENCH_SHAPES,
  BENCH_SIZES,
  benchChat,
  benchDocument,
  benchPictures,
  benchProject,
  pictureBytes,
  pictureLooks,
} from "./projects.ts";

/** The operations, in the order they run; --ops picks some. */
export const OPERATIONS = [
  "open",
  "idle",
  "edit",
  "undo",
  "redo",
  "run_tools_1",
  "run_tools_10",
  "run_tools_50",
  "render_preview",
  "check",
  "many",
  "count_fits",
  "import",
  "select_all",
  "drag_selection",
  "drag",
  "zoom",
  "pan",
  "plates",
  "layers",
  "chat_open",
  "typing",
  "chat_stream",
  "xs",
  "svg",
  "png",
  "add_picture",
  "ppi",
  "print_masks",
  "phone",
  "save",
  "tabs",
  "recovery",
  "close",
];

function argsOf(argv) {
  const all = (name) =>
    argv.flatMap((arg, at) => (arg === name ? [argv[at + 1]] : []));
  const one = (name, fallback) => all(name).at(-1) ?? fallback;
  const sizes = all("--size");
  const ops = one("--ops", "");
  return {
    sizes: sizes.length > 0 ? sizes : ["M"],
    out: path.resolve(one("--out", path.join(root, "bench-results"))),
    // Every operation but the opening works on the project that it opened.
    ops: ops
      ? ["open", ...ops.split(",").filter((op) => op !== "open")]
      : OPERATIONS,
    profile: one("--profile", "").split(",").filter(Boolean),
    recovery: argv.includes("--recovery"),
    mcpPort: one("--mcp-port", "47998"),
    phonePort: one("--phone-port", "47999"),
    tokens: Number(one("--tokens", "2000")),
  };
}

const log = (...words) =>
  console.log(new Date().toISOString().slice(11, 19), ...words);

/**
 * The pictures of a size: their looks drawn in the page once and kept in the folder of
 * the results, each picture a copy of its look with bytes of its own.
 */
async function picturesOf(page, size, out) {
  const file = path.join(out, "picture-looks.json");
  let looks;
  try {
    looks = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") {
      throw error;
    }
    const started = Date.now();
    looks = await page.evaluate(drawBenchPictures, pictureLooks());
    writeFileSync(file, JSON.stringify(looks), { flag: "wx" });
    log(
      `drew ${looks.length} looks of the pictures in ${Date.now() - started} ms`,
    );
  }
  return benchPictures(size, looks);
}

/**
 * Where the middles of the pictures of a drawing lie on the screen, those alone that the
 * canvas shows, in their order: on a large drawing the first lies under the bar of the
 * tools, and a drag from there moved nothing.
 */
async function picturesOnScreen(page, drawing) {
  const middles = Object.values(drawing.objects)
    .filter((object) => object.kind === "image")
    .map(({ transform: [, , , , x, y], width, height }) => [
      x + width / 2,
      y + height / 2,
    ]);
  return page.evaluate((middles) => {
    const canvas = document.querySelector("#canvas");
    const [scale, offsetX, offsetY] = canvas.dataset.view
      .split(",")
      .map(Number);
    const ratio = window.devicePixelRatio;
    const box = canvas.getBoundingClientRect();
    return middles
      .map(([x, y]) => [
        box.left + (x * scale + offsetX) / ratio,
        box.top + (y * scale + offsetY) / ratio,
      ])
      .filter((spot) => document.elementFromPoint(...spot) === canvas);
  }, middles);
}

/** Drags with the mouse from a point to another in steps, noting the frames. */
async function dragFrames(page, from, by, steps) {
  await page.mouse.move(...from);
  await page.mouse.down();
  await startFrames(page);
  const started = performance.now();
  for (let step = 1; step <= steps; step += 1) {
    await page.mouse.move(
      from[0] + (by[0] * step) / steps,
      from[1] + (by[1] * step) / steps,
    );
  }
  const draws = await drawsNow(page);
  await page.mouse.up();
  await drawnAfter(page, draws);
  const frames = await stopFrames(page);
  return { dragMs: Math.round(performance.now() - started), ...frames };
}

/** Waits for the next frame of the page, after all it does now. */
const frame = (page) =>
  page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => resolve())),
  );

/** Runs the operations on a size, each measured on its own. */
async function bench(args, size) {
  const folder = path.join(args.out, size);
  mkdirSync(folder, { recursive: true });
  const shape = BENCH_SHAPES[size];
  const results = { size, shape, operations: {}, errors: {} };
  const started = await launchBenchApp(args, folder);
  const { app, page } = started;
  try {
    // The machine, and how fast it is at a fixed piece of work, as the guard scales by.
    results.machine = {
      cpu: os.cpus()[0]?.model.trim(),
      cores: os.cpus().length,
      memoryGb: Math.round(os.totalmem() / 1073741824),
      platform: `${process.platform} ${os.release()}`,
      electron: await app.evaluate(() => process.versions.electron),
      calibrateMs: (await calibrate(page)).ms,
    };
    const made = await picturesOf(page, size, args.out);
    const drawing = benchDocument(size, made);
    const chat = benchChat(size, made);
    const name = `Bench ${size}`;
    const file = path.join(folder, `${name}.promptline`);
    const packStarted = performance.now();
    const bytes = benchProject(size, made);
    results.project = {
      fileMb: Math.round((bytes.length / 1048576) * 10) / 10,
      pictureMb: Math.round((pictureBytes(drawing) / 1048576) * 10) / 10,
      objects: Object.keys(drawing.objects).length,
      chat: chat.entries.length,
      packMs: Math.round(performance.now() - packStarted),
    };
    writeFileSync(file, bytes);
    log(size, JSON.stringify(results.project));
    await installProbes(app, page);
    // A note of the app with one button, such as the texts that xTool Studio doesn't
    // get, is read and closed as a user would; a question of more buttons waits.
    await page.evaluate(() => {
      new MutationObserver(() => {
        const sheet = document.querySelector("#alert[open]");
        const buttons = sheet?.querySelectorAll(".alert-buttons button") ?? [];
        if (buttons.length === 1) {
          window.__bench.notes = (window.__bench.notes ?? 0) + 1;
          buttons[0].click();
        }
      }).observe(document.body, {
        subtree: true,
        attributes: true,
        attributeFilter: ["open"],
        childList: true,
      });
    });
    const cdp = await cdpOf(page);
    const probe = { app, page, cdp };
    let client = null;
    const mcp = async () => {
      client ??= await benchMcpClient(page, "Benchmark");
      return client;
    };
    // The positions of the parts as the steps move them, so that each step moves one more.
    const moved = new Map();
    const moveOf = (id, dx) => {
      const [a, b, c, d, x, y] = moved.get(id) ?? drawing.objects[id].transform;
      const next = [a, b, c, d, x + dx, y];
      moved.set(id, next);
      return next;
    };
    let nextPart = 1;
    const parts = (count) =>
      Array.from({ length: count }, () => `part-${nextPart++}`);
    const ops = {
      open: async () => {
        await app.evaluate(({ dialog }, chosen) => {
          dialog.showOpenDialog = async () => ({
            canceled: false,
            filePaths: [chosen],
          });
        }, file);
        await page.click('[data-panel="chat"]');
        const asked = performance.now();
        const askedAt = await pageNow(page);
        const times = {};
        const opening = page.evaluate(() => window.app.project("open"));
        // The first of its objects, and all of them, then its panels.
        const shown = await projectShown(
          page,
          name,
          Object.keys(drawing.objects).length,
        );
        times.firstMs = Math.round(shown.firstAt - askedAt);
        times.drawnMs = Math.round(shown.allAt - askedAt);
        times.openTaskMs = shown.longestTaskMs;
        times.settledMs = Math.round(performance.now() - asked);
        await opening;
        times.answeredMs = Math.round(performance.now() - asked);
        await page.waitForFunction(
          () => document.querySelector("#messages .message.user") !== null,
          null,
          { timeout: 600_000, polling: 20 },
        );
        times.chatMs = Math.round(performance.now() - asked);
        await page.waitForFunction(
          () => document.querySelector("#canvas").dataset.decoding === "0",
          null,
          { timeout: 600_000, polling: 50 },
        );
        times.picturesMs = Math.round(performance.now() - asked);
        return times;
      },
      idle: async () => {
        await new Promise((resolve) => setTimeout(resolve, 3000));
        return idleCpu(probe, 10_000);
      },
      edit: async () => {
        await countIpc(app);
        const draws = await drawsNow(page);
        const transform = moveOf("part-3", 2);
        const asked = performance.now();
        await page.evaluate(
          (patch) =>
            window.app.edit("Move Part 3", [
              { type: "update-object", id: "part-3", patch },
            ]),
          { transform },
        );
        await drawnAfter(page, draws);
        await frame(page);
        const drawn = performance.now();
        const ipc = await ipcCounted(app);
        // The check of the window, which follows a moment after each step.
        await page.waitForFunction(
          () => !("checking" in document.querySelector("#check").dataset),
          null,
          { timeout: 600_000, polling: 20 },
        );
        return {
          shownMs: Math.round(drawn - asked),
          checkedAfterMs: Math.round(performance.now() - drawn),
          ipcToPageKb: Math.round(ipc.toPage / 1024),
          ipcToMainKb: Math.round(ipc.toMain / 1024),
          ipcRepliesKb: Math.round(ipc.replies / 1024),
          ipcChannels: Object.fromEntries(
            Object.entries({ ...ipc.channels.out, ...ipc.channels.in }).map(
              ([channel, row]) => [channel, Math.round(row.bytes / 1024)],
            ),
          ),
        };
      },
      undo: async () => {
        const draws = await drawsNow(page);
        await page.evaluate(() => window.app.undo());
        await drawnAfter(page, draws);
        await frame(page);
      },
      redo: async () => {
        const draws = await drawsNow(page);
        await page.evaluate(() => window.app.redo());
        await drawnAfter(page, draws);
        await frame(page);
      },
      ...Object.fromEntries(
        [1, 10, 50].map((count) => [
          `run_tools_${count}`,
          async () => {
            const tools = await mcp();
            const calls = parts(count).map((id) => ({
              tool: "update_object",
              args: { id, left: moveOf(id, 1.5)[4] },
            }));
            const draws = await drawsNow(page);
            const asked = performance.now();
            await callBenchTool(tools, "run_tools", {
              label: `Move ${count} parts`,
              calls,
            });
            const answeredMs = Math.round(performance.now() - asked);
            // The page may take minutes to draw each change of a large project.
            await drawnAfter(page, draws, 1_800_000);
            await settled(page);
            return {
              answeredMs,
              shownMs: Math.round(performance.now() - asked),
            };
          },
        ]),
      ),
      render_preview: async () => {
        const tools = await mcp();
        const { answer } = await callBenchTool(tools, "render_preview", {});
        const image = answer.content?.find((each) => each.type === "image");
        return { imageKb: Math.round((image?.data.length ?? 0) / 1024) };
      },
      check: async () => {
        const tools = await mcp();
        const { text } = await callBenchTool(tools, "check_document", {});
        return { answerKb: Math.round(text.length / 1024) };
      },
      // Commands of the window on five hundred parts in their groups of twenty, each
      // taken back: an edit that costs the size of the drawing for each part of the
      // selection took seconds here and a minute for all of them.
      many: async () => {
        const tools = await mcp();
        const ids = Array.from(
          { length: Math.min(500, shape.paths) },
          (_, at) => `part-${at + 1}`,
        );
        const steps = () =>
          page.evaluate(async () => (await window.app.history()).done.length);
        const took = { selected: ids.length };
        for (const command of ["duplicate", "group", "delete"]) {
          await callBenchTool(tools, "select_objects", { ids });
          await settled(page);
          const before = await steps();
          const asked = performance.now();
          await app.evaluate(
            ({ BrowserWindow }, chosen) =>
              BrowserWindow.getAllWindows()[0]?.webContents.send(
                "menu-command",
                chosen,
              ),
            command,
          );
          while ((await steps()) === before) {
            if (performance.now() - asked > 900_000) {
              throw new Error(`${command} made no step in 15 minutes.`);
            }
          }
          await settled(page);
          took[`${command}Ms`] = Math.round(performance.now() - asked);
          await page.evaluate(() => window.app.undo());
          await settled(page);
        }
        return took;
      },
      // How many more of a part fit, which shows in the longest stall of the main process
      // whether the window answers meanwhile.
      count_fits: async () => {
        const { text } = await callBenchTool(await mcp(), "count_fits", {
          ids: ["part-1"],
        });
        return { count: JSON.parse(text).count };
      },
      // An SVG with half as many separate paths as the project has, by the menu File.
      import: async () => {
        const count = Math.round(shape.paths / 2);
        const svg = path.join(folder, "Many paths.svg");
        writeFileSync(
          svg,
          `<svg xmlns="http://www.w3.org/2000/svg" width="600mm" height="300mm" viewBox="0 0 600 300">${Array.from(
            { length: count },
            (_, at) =>
              `<path d="M${(at % 130) * 4.5 + 3} ${Math.floor(at / 130) * 3.9 + 3}h2.4v2.4h-2.4z" fill="none" stroke="#f00"/>`,
          ).join("")}</svg>`,
        );
        const choose = (chosen) =>
          app.evaluate(({ dialog }, given) => {
            dialog.showOpenDialog = async () => ({
              canceled: false,
              filePaths: [given],
            });
          }, chosen);
        await choose(svg);
        const asked = performance.now();
        await page.evaluate(() => window.app.project("import"));
        await settled(page);
        const importedMs = Math.round(performance.now() - asked);
        // The operations after it open the project again.
        await choose(file);
        await page.evaluate(() => window.app.undo());
        await settled(page);
        return { paths: count, importedMs };
      },
      select_all: async () => {
        await page.click('[data-panel="layers"]');
        await page.locator("#canvas").focus();
        await page.keyboard.press("Escape");
        const draws = await drawsNow(page);
        await page.keyboard.press("ControlOrMeta+A");
        await drawnAfter(page, draws);
        await frame(page);
        return {
          selected: await page.evaluate(
            () =>
              document.querySelector("#canvas").dataset.selected.split(" ")
                .length,
          ),
        };
      },
      drag_selection: async () => {
        const [from] = await picturesOnScreen(page, drawing);
        return dragFrames(page, from, [60, 40], 30);
      },
      drag: async () => {
        await page.keyboard.press("Escape");
        const [, from] = await picturesOnScreen(page, drawing);
        await page.mouse.click(...from);
        return dragFrames(page, from, [80, 30], 30);
      },
      zoom: async () => {
        const box = await page.locator("#canvas").boundingBox();
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await startFrames(page);
        await page.keyboard.down("Control");
        for (let step = 0; step < 10; step += 1) {
          await page.mouse.wheel(0, step < 5 ? -120 : 120);
          await frame(page);
        }
        await page.keyboard.up("Control");
        await new Promise((resolve) => setTimeout(resolve, 600));
        return stopFrames(page);
      },
      pan: async () => {
        const box = await page.locator("#canvas").boundingBox();
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await startFrames(page);
        const until = performance.now() + 2000;
        let wheel = 0;
        while (performance.now() < until) {
          await page.mouse.wheel(wheel % 60 < 30 ? 12 : -12, 8);
          wheel += 1;
          await new Promise((resolve) => setTimeout(resolve, 16));
        }
        await new Promise((resolve) => setTimeout(resolve, 600));
        return { wheels: wheel, ...(await stopFrames(page)) };
      },
      plates: async () => {
        const shown = [];
        if (shape.plates < 2) {
          return { skipped: "one plate" };
        }
        for (const plate of [1, 0, Math.min(3, shape.plates - 1)]) {
          const draws = await drawsNow(page);
          const asked = performance.now();
          await page.click(`#plate-bar [data-plate="${plate}"]`, {
            timeout: 20_000,
          });
          await drawnAfter(page, draws, 60_000).catch(() => {});
          await frame(page);
          shown.push(Math.round(performance.now() - asked));
        }
        return { switchMs: shown, worstSwitchMs: Math.max(0, ...shown) };
      },
      layers: async () => {
        await page.click('[data-panel="chat"]');
        await frame(page);
        const asked = performance.now();
        await page.click('[data-panel="layers"]');
        await page.waitForFunction(
          () => document.querySelectorAll("#layers [data-object]").length > 0,
          null,
          { polling: 10 },
        );
        await frame(page);
        const shownMs = Math.round(performance.now() - asked);
        const rows = await page.evaluate(
          () => document.querySelectorAll("#layers *").length,
        );
        // A step while the panel shows: the canvas and the panel follow.
        const draws = await drawsNow(page);
        const stepAsked = performance.now();
        await page.evaluate(
          (patch) =>
            window.app.edit("Move Part 4", [
              { type: "update-object", id: "part-4", patch },
            ]),
          { transform: moveOf("part-4", 2) },
        );
        await drawnAfter(page, draws);
        await frame(page);
        const stepMs = Math.round(performance.now() - stepAsked);
        // Scrolled to its end and back.
        await startFrames(page);
        await page.evaluate(async () => {
          const list =
            document.querySelector("#layers").closest(".panel-body") ??
            document.querySelector("#layers");
          for (let at = 0; at < 20; at += 1) {
            list.scrollTop += list.scrollHeight / 20;
            await new Promise((resolve) => requestAnimationFrame(resolve));
          }
        });
        return { shownMs, nodes: rows, stepMs, ...(await stopFrames(page)) };
      },
      chat_open: async () => {
        await page.click('[data-panel="layers"]');
        await frame(page);
        const asked = performance.now();
        await page.click('[data-panel="chat"]');
        await page.waitForFunction(
          () => document.querySelector("#messages .message.user") !== null,
        );
        await frame(page);
        return {
          shownMs: Math.round(performance.now() - asked),
          rows: await page.evaluate(
            () => document.querySelector("#messages").children.length,
          ),
        };
      },
      typing: async () =>
        typingLatency(page, "Make the lid 5 mm wider, please"),
      chat_stream: async () => {
        const script = fileURLToPath(
          new URL("./stream-claude.mjs", import.meta.url),
        );
        const command = path.join(
          folder,
          process.platform === "win32" ? "stream-claude.cmd" : "stream-claude",
        );
        // The app got its environment as it started, so the command says how much to
        // answer.
        const tokens = `BENCH_TOKENS=${args.tokens}`;
        writeFileSync(
          command,
          process.platform === "win32"
            ? `@set ${tokens}\r\n@node "${script}" %*\r\n`
            : `#!/bin/sh\nexec env ${tokens} node "${script}" "$@"\n`,
          { mode: 0o755 },
        );
        await page.evaluate(
          (claude) =>
            window.app.setSettings({
              claudeCommand: claude,
              chatAgent: "claude",
            }),
          command,
        );
        const prompt = '.composer textarea[name="prompt"]';
        await page.click('[data-panel="chat"]');
        await page.fill(prompt, "Tell me all about the lid");
        await startFrames(page);
        const asked = performance.now();
        await page.press(prompt, "Enter");
        await page.waitForFunction(
          () => document.body.classList.contains("thinking"),
          null,
          { polling: 10 },
        );
        await page.waitForFunction(
          () => !document.body.classList.contains("thinking"),
          null,
          { timeout: 600_000, polling: 50 },
        );
        const answeredMs = Math.round(performance.now() - asked);
        return { tokens: args.tokens, answeredMs, ...(await stopFrames(page)) };
      },
      xs: async () => {
        const tools = await mcp();
        // The first plate, which the X1 alone makes, as one job.
        const { text } = await callBenchTool(tools, "open_in_xtool", {
          plate: 1,
        });
        return { answer: text.slice(0, 120) };
      },
      svg: async () => {
        const target = path.join(folder, "export.svg");
        await app.evaluate(({ dialog }, chosen) => {
          dialog.showSaveDialog = async () => ({
            canceled: false,
            filePath: chosen,
          });
        }, target);
        await page.evaluate(() => window.app.project("export"));
        const svgMb =
          Math.round((readFileSync(target).length / 1048576) * 10) / 10;
        rmSync(target, { force: true });
        return { svgMb };
      },
      png: async () => {
        const tools = await mcp();
        const { text } = await callBenchTool(tools, "export_file", {
          format: "png",
          name: "bench",
        });
        return { answer: text.slice(0, 120) };
      },
      add_picture: async () => {
        const picture = made[0];
        const draws = await drawsNow(page);
        await page.evaluate(
          ({ src, unscaled, width, height }) =>
            window.app.edit("Add a picture", [
              {
                type: "add-object",
                layer: "layer-pictures",
                index: 0,
                object: {
                  id: "bench-added",
                  kind: "image",
                  name: "Added picture",
                  transform: [1, 0, 0, 1, 300, 20],
                  style: { fill: null, stroke: null, strokeWidth: 0 },
                  process: null,
                  width,
                  height,
                  src,
                  unscaled,
                },
              },
            ]),
          {
            ...picture,
            width: drawing.objects["picture-1"].width,
            height: drawing.objects["picture-1"].height,
          },
        );
        await drawnAfter(page, draws);
        await page.waitForFunction(
          () => document.querySelector("#canvas").dataset.decoding === "0",
          null,
          { polling: 20 },
        );
        await frame(page);
      },
      ppi: async () => {
        // A picture that came small, brought to 500 pixels per inch of its size.
        const picture = made[1];
        await page.evaluate(
          ({ unscaled }) =>
            window.app.edit("Add a small picture", [
              {
                type: "add-object",
                layer: "layer-pictures",
                index: 0,
                object: {
                  id: "bench-small",
                  kind: "image",
                  name: "Small picture",
                  transform: [1, 0, 0, 1, 380, 20],
                  style: { fill: null, stroke: null, strokeWidth: 0 },
                  process: null,
                  width: 80,
                  height: 80,
                  src: unscaled,
                },
              },
            ]),
          picture,
        );
        // Each change of the bar of the progress above the canvas, as the user sees it.
        await page.evaluate(() => {
          window.__bench.looks = 0;
          window.__bench.lookObserver?.disconnect();
          window.__bench.lookObserver = new MutationObserver((changes) => {
            if (
              changes.some((change) =>
                (change.target.closest
                  ? change.target
                  : change.target.parentElement
                )?.closest("#depth-look"),
              )
            ) {
              window.__bench.looks += 1;
            }
          });
          window.__bench.lookObserver.observe(
            document.querySelector("#canvas").parentElement,
            {
              subtree: true,
              attributes: true,
              characterData: true,
              childList: true,
            },
          );
        });
        const asked = performance.now();
        await page.evaluate(() => window.app.picturePpi("bench-small"));
        await page.waitForSelector("#depth-look[data-busy]", {
          timeout: 120_000,
        });
        const shownMs = Math.round(performance.now() - asked);
        await page.waitForFunction(
          () => {
            const bar = document.querySelector("#depth-look");
            return bar && !bar.hasAttribute("data-busy");
          },
          null,
          { timeout: 600_000, polling: 20 },
        );
        return {
          lookShownMs: shownMs,
          doneMs: Math.round(performance.now() - asked),
          lookUpdates: await page.evaluate(() => window.__bench.looks),
        };
      },
      print_masks: async () => {
        const tools = await mcp();
        const printed = Object.values(drawing.objects).find(
          (object) => object.kind === "image" && object.passes,
        );
        if (!printed) {
          return { skipped: "no printed plate" };
        }
        const masked = performance.now();
        await callBenchTool(tools, "set_pass_mask", {
          id: printed.id,
          print: 3,
          grow: -0.3,
        });
        const maskMs = Math.round(performance.now() - masked);
        const previewed = performance.now();
        await callBenchTool(tools, "preview_print_passes", { id: printed.id });
        return { maskMs, previewMs: Math.round(performance.now() - previewed) };
      },
      phone: async () => {
        await page.click('#titlebar [data-command="phone"]');
        await page.waitForSelector(
          '#phone-sheet[open] #phone-form input[name="on"]',
        );
        if (!(await page.evaluate(() => window.app.phone.status())).on) {
          await page.click('#phone-form input[name="on"]');
        }
        await page.waitForSelector("#phone-form .phone-qr", {
          timeout: 20_000,
        });
        const status = await page.evaluate(() => window.app.phone.status());
        const asked = performance.now();
        const [phone] = await Promise.all([
          app.waitForEvent("window"),
          app.evaluate(({ BrowserWindow }, address) => {
            const window = new BrowserWindow({ width: 390, height: 844 });
            void window.loadURL(address);
          }, `http://127.0.0.1:${status.port}/#${status.code}`),
        ]);
        await phone.waitForSelector('.link[data-state="on"]', {
          timeout: 120_000,
        });
        const linkedMs = Math.round(performance.now() - asked);
        // The chat, which the user sees first; the canvas follows.
        await phone
          .waitForSelector("#messages .message", { timeout: 120_000 })
          .catch(() => {});
        const chatMs = Math.round(performance.now() - asked);
        await phone.close();
        const removes = page.locator("#phone-form .phone-remove");
        for (let left = await removes.count(); left > 0; left -= 1) {
          await removes.first().click();
          await page.waitForFunction(
            (count) =>
              document.querySelectorAll("#phone-form .phone-remove").length <
              count,
            left,
          );
        }
        await page.click('#phone-form input[name="on"]');
        await page.click('#phone-sheet .phone-done [type="submit"]');
        await page.waitForSelector("#phone-sheet", { state: "hidden" });
        return { linkedMs, chatMs };
      },
      save: async () => {
        await page.evaluate(
          (patch) =>
            window.app.edit("Move Part 5", [
              { type: "update-object", id: "part-5", patch },
            ]),
          { transform: moveOf("part-5", 1) },
        );
        await page.waitForSelector("#doc-tabs [aria-selected=true] .doc-dirty");
        await mainStall(app);
        const asked = performance.now();
        await page.evaluate(() => window.app.project("save"));
        await page.waitForSelector(
          "#doc-tabs [aria-selected=true] .doc-dirty",
          { state: "detached" },
        );
        return {
          savedMs: Math.round(performance.now() - asked),
          fileMb: Math.round((readFileSync(file).length / 1048576) * 10) / 10,
        };
      },
      tabs: async () => {
        const other = path.join(folder, `${name} B.promptline`);
        writeFileSync(other, readFileSync(file));
        await app.evaluate(({ dialog }, chosen) => {
          dialog.showOpenDialog = async () => ({
            canceled: false,
            filePaths: [chosen],
          });
        }, other);
        const openAsked = performance.now();
        await page.evaluate(() => window.app.project("open"));
        await page.waitForFunction(
          (n) => document.querySelector("#title")?.textContent === n,
          `${name} B`,
        );
        const secondMs = Math.round(performance.now() - openAsked);
        const switches = [];
        for (const target of [name, `${name} B`, name]) {
          const asked = performance.now();
          await page.evaluate((n) => {
            [...document.querySelectorAll("#doc-tabs [data-tab]")]
              .find((tab) => tab.querySelector(".doc-name")?.textContent === n)
              .click();
          }, target);
          await page.waitForFunction(
            (n) =>
              document.querySelector("#title")?.textContent === n &&
              Number(document.querySelector("#canvas").dataset.objects) > 0,
            target,
            { polling: 10 },
          );
          await frame(page);
          switches.push(Math.round(performance.now() - asked));
        }
        return {
          secondOpenMs: secondMs,
          switchMs: switches,
          worstSwitchMs: Math.max(...switches),
        };
      },
      recovery: async () => {
        if (!args.recovery) {
          return { skipped: "--recovery not given" };
        }
        const copy = path.join(started.data, "recovery.promptline");
        rmSync(copy, { force: true });
        await page.evaluate(
          (patch) =>
            window.app.edit("Move Part 6", [
              { type: "update-object", id: "part-6", patch },
            ]),
          { transform: moveOf("part-6", 1) },
        );
        const asked = performance.now();
        let written = statSync(copy, { throwIfNoEntry: false });
        while (!written && performance.now() - asked < 150_000) {
          await new Promise((resolve) => setTimeout(resolve, 100));
          written = statSync(copy, { throwIfNoEntry: false });
        }
        return {
          writtenAfterMs: Math.round(performance.now() - asked),
          copyMb: written
            ? Math.round((written.size / 1048576) * 10) / 10
            : null,
        };
      },
      close: async () => {
        const tabs = await page.evaluate(() => window.app.tabs());
        const asked = performance.now();
        for (const tab of tabs.tabs) {
          const closed = page.evaluate((id) => window.app.closeTab(id), tab.id);
          // A tab with changes asks first, in the window's own sheet: Don't Save.
          if (tab.dirty) {
            await page.waitForSelector("#alert[open]", { timeout: 60_000 });
            await page.click('#alert button[data-answer="1"]');
          }
          await closed;
        }
        return {
          tabs: tabs.tabs.length,
          closedMs: Math.round(performance.now() - asked),
        };
      },
    };
    for (const op of args.ops) {
      const run = ops[op];
      if (!run) {
        results.errors[op] = "no such operation";
        continue;
      }
      const profiling =
        args.profile.includes(op) || args.profile.includes("all");
      try {
        if (profiling) {
          await startPageProfile(cdp);
          await startMainProfile(app);
        }
        const measured =
          op === "idle" ? await run() : await measure(probe, run);
        results.operations[op] = measured;
        if (profiling) {
          const [pageProfile, mainProfile] = [
            await stopPageProfile(cdp),
            await stopMainProfile(app),
          ];
          writeFileSync(
            path.join(folder, `${op}.page.cpuprofile`),
            JSON.stringify(pageProfile),
          );
          writeFileSync(
            path.join(folder, `${op}.main.cpuprofile`),
            JSON.stringify(mainProfile),
          );
          measured.topPage = profileTop(pageProfile, 12);
          measured.topMain = profileTop(mainProfile, 12);
          measured.totalPage = profileTotal(pageProfile, 25);
          measured.totalMain = profileTotal(mainProfile, 25);
        }
        log(size, op, JSON.stringify(measured).slice(0, 600));
      } catch (error) {
        results.errors[op] = String(error?.message ?? error).slice(0, 500);
        log(size, op, "FAILED", results.errors[op]);
        if (profiling) {
          await stopPageProfile(cdp).catch(() => {});
          await stopMainProfile(app).catch(() => {});
        }
        await page.keyboard.press("Escape").catch(() => {});
      }
      writeFileSync(
        path.join(folder, "results.json"),
        JSON.stringify(results, null, 2),
      );
    }
    await client?.close().catch(() => {});
  } finally {
    await app.close().catch(() => {});
  }
  return results;
}

/** The table of the results, an operation a row and a size a column. */
export function tableOf(all) {
  const sizes = all.map((each) => each.size);
  const lines = [
    `| Operation | ${sizes.join(" | ")} |`,
    `|---|${sizes.map(() => "---").join("|")}|`,
  ];
  const ops = [...new Set(all.flatMap((each) => Object.keys(each.operations)))];
  for (const op of ops) {
    const cells = all.map((each) => {
      const row = each.operations[op];
      if (!row) {
        return each.errors[op] ? "failed" : "–";
      }
      if (op === "idle") {
        return `${row.pageCores}/${row.mainCores}/${row.gpuCores} cores`;
      }
      return `${row.wallMs} ms (main ${row.mainCpuMs}, page ${row.pageBusyMs}, stall ${row.mainStallMs}/${row.longestTaskMs})`;
    });
    lines.push(`| ${op} | ${cells.join(" | ")} |`);
  }
  return lines.join("\n");
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const args = argsOf(process.argv.slice(2));
  for (const size of args.sizes) {
    if (!BENCH_SIZES.includes(size)) {
      throw new Error(`No size ${size}: ${BENCH_SIZES.join(", ")}.`);
    }
  }
  mkdirSync(args.out, { recursive: true });
  fetchElectron();
  const all = [];
  for (const size of args.sizes) {
    all.push(await bench(args, size));
    writeFileSync(
      path.join(args.out, "results.json"),
      JSON.stringify(all, null, 2),
    );
    writeFileSync(path.join(args.out, "results.md"), `${tableOf(all)}\n`);
  }
  console.log(tableOf(all));
}
