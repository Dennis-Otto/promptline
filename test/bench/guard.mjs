// The guard of the speed of Promptline with a large project: the project of size M of
// the benchmark (projects.ts), with 20 pictures at 500 pixels per inch, 2000 paths, 4
// plates and a chat of 500 entries, made up here and opened as a user opens one. Each
// operation that the user waits for most has a budget; a change that makes one about
// three times slower fails. docs/performance.md says how the budgets were measured.
//
//   npm run build
//   npm run bench:guard [-- --mcp-port 47998 --phone-port 47999 --out <folder>]
//                          [--report <file>]
//
// It takes a minute or two, longer than the step App of the check has left, so it runs
// as a step of its own, the workflow Performance (.github/workflows/performance.yml).
// --report writes the numbers against their budgets as Markdown, for the summary of its
// job and the part of the PR coach. performanceGuardSteps runs it in an app already
// started, such as that of test/e2e.mjs.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fetchElectron } from "../../scripts/fetch-electron.mjs";
import { benchMcpClient, callBenchTool, launchBenchApp } from "./app.mjs";
import {
  calibrate,
  cdpOf,
  drawnAfter,
  drawsNow,
  idleCpu,
  installProbes,
  measure,
  pageNow,
  projectShown,
  removeProbes,
  settled,
  startFrames,
  stopFrames,
  typingLatency,
} from "./measure.mjs";
import { drawBenchPictures } from "./pictures.mjs";
import {
  BENCH_SHAPES,
  benchDocument,
  benchPictures,
  benchProject,
  pictureLooks,
} from "./projects.ts";

/**
 * The budgets: about three times what each took on the machine that measured them
 * after the fixes up to #576, in ms, and at least two and a half times what a runner
 * of GitHub took, whose drawing without a graphics card makes what waits for frames
 * slower there; the idle CPU in cores of the main process, the page and the GPU
 * together; the bytes that one edit sends the page in KB. A slower machine gets more
 * time, as calibrate() measures it; never less. docs/performance.md has the numbers
 * that they come from.
 */
export const GUARD_BUDGETS = {
  /** From asking to open the project until the canvas drew the first of its objects. */
  openFirstMs: 1_500,
  /** From asking to open the project until the canvas drew all of it. */
  openMs: 2_000,
  /** The longest that the page was busy at once until the panels showed the project too. */
  openTaskMs: 750,
  /** From asking to open the project until its chat of 500 entries showed. */
  openChatMs: 2_000,
  /** One part moved by the window, until the canvas drew it, the middle of three. */
  editMs: 500,
  /** What the main process sends the page for that edit: a patch, never the document. */
  editIpcKb: 64,
  /** Everything selected with the keys, until the canvas and the panels showed it. */
  selectAllMs: 500,
  /** A part dragged over the canvas with its group, a move each frame: the 95th percentile of its frames. */
  dragFrameMs: 300,
  /** run_tools with ten changes, until the agent has its answer. */
  runTools10Ms: 1_500,
  /** run_tools with ten changes, until the window shows the last of them. */
  runTools10ShownMs: 2_000,
  /** render_preview of the drawing, the better of two. */
  renderPreviewMs: 250,
  /** The chat shown again when its tab is clicked, the middle of three. */
  chatOpenMs: 200,
  /** The longest key typed in the chat's field, until the frame after it. */
  keyMaxMs: 100,
  /** The main process, the page and the GPU together, while nothing happens. */
  idleCores: 0.15,
  /** One part added by the window beside the one moved, until the canvas drew it, the middle of three. */
  addMs: 500,
  /** A path of a megabyte of data added while the chat shows, as a traced photo brings, until the canvas drew it, the middle of three. */
  tracedMs: 2_000,
};

/** What calibrate() took on the machine that measured the budgets, in ms. */
export const REFERENCE_MS = 190;

/** The budgets that are no time, which a slower machine doesn't change. */
const FIXED = new Set(["editIpcKb", "idleCores"]);

/**
 * Path data as a trace of a photo writes it, of about a megabyte: 6,000 small outlines
 * of lines and a few curves in tenths of a mm, within 120 × 80 mm of a corner, the same
 * for a seed at each run.
 */
export function tracedData(seed, left, top) {
  let state = seed;
  const next = () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
  const parts = [];
  for (let part = 0; part < 6000; part += 1) {
    const [x, y] = [left + next() * 120, top + next() * 80];
    const near = () =>
      `${(x + next() * 2).toFixed(1)} ${(y + next() * 2).toFixed(1)}`;
    let d = `M${near()}`;
    for (let step = 0; step < 14; step += 1) {
      d += next() < 0.95 ? ` L${near()}` : ` C${near()} ${near()} ${near()}`;
    }
    parts.push(`${d} Z`);
  }
  return parts.join(" ");
}

/** The middle value of a list of numbers. */
const median = (values) =>
  [...values].sort((one, other) => one - other)[Math.floor(values.length / 2)];

/** The unit of each number of the guard other than a time in ms, for its report. */
const UNITS = { editIpcKb: "KB", idleCores: "cores" };

/** How the canvas drew, by the name that it gives its renderer, for the report. */
const drewBy = (renderer) =>
  renderer === "webgl"
    ? "The canvas drew by WebGL."
    : "The canvas drew in software.";

/** A budget on a machine whose budgets of time count factor times. */
const budgetOf = (name, factor) =>
  FIXED.has(name)
    ? GUARD_BUDGETS[name]
    : Math.round(GUARD_BUDGETS[name] * factor);

/** The budgets that the numbers seen went over, each with its budget on this machine. */
export function overBudgets(seen, factor) {
  return Object.entries(seen).flatMap(([name, value]) => {
    if (!(name in GUARD_BUDGETS)) {
      return [];
    }
    const budget = budgetOf(name, factor);
    return value > budget ? [{ name, value, budget }] : [];
  });
}

/**
 * The numbers of a run against their budgets on its machine, as Markdown: for the
 * summary of the job of the workflow Performance and its part of the report of the
 * PR coach, which shows each cell as code. Its first line keeps the part quiet while
 * every number stays within its budget, as that is no news.
 */
export function guardReport(result, seconds) {
  const shape = BENCH_SHAPES.M;
  const over = new Set(result.over.map(({ name }) => name));
  const rows = Object.entries(result.budgets).map(([name, budget]) => {
    const value = result.seen[name];
    const unit = UNITS[name] ?? "ms";
    const share = `${Math.round((value / budget) * 100)} %`;
    const used = over.has(name) ? `${share}, over` : share;
    return `| ${name} | ${value} ${unit} | ${budget} ${unit} | ${used} |`;
  });
  const verdict =
    result.over.length === 0
      ? "Every number stays within its budget."
      : `Over its budget: ${result.over.map(({ name }) => name).join(", ")}; docs/performance.md says what each measures.`;
  return [
    ...(result.over.length === 0 ? ["<!-- quiet -->"] : []),
    `The guard opened the project of size M, with ${shape.pictures} pictures at 500 pixels per inch, ${shape.paths} paths, ${shape.plates} plates and a chat of ${shape.chat} entries, and measured it in ${seconds} s. The fixed piece of work took ${result.calibrateMs} ms here and ${REFERENCE_MS} ms on the machine of the budgets, so each budget of time counts ${result.factor} times here. ${drewBy(result.renderer)} ${verdict}`,
    "",
    "| What | Measured | Budget here | Of the budget |",
    "| --- | ---: | ---: | ---: |",
    ...rows,
    "",
  ].join("\n");
}

/**
 * Selecting everything of the drawing, until the canvas drew it, in ms; and a drag of
 * a part that the canvas shows over 20 frames, the 95th percentile of the time between
 * its frames, in ms. Nothing stays selected.
 */
async function canvasSteps(page, drawing) {
  const result = {};
  await page.locator("#canvas").focus();
  await page.keyboard.press("Escape");
  await settled(page);
  let draws = await drawsNow(page);
  const asked = performance.now();
  await page.keyboard.press("ControlOrMeta+A");
  await drawnAfter(page, draws, 120_000);
  await settled(page);
  result.selectAllMs = Math.round(performance.now() - asked);
  await page.keyboard.press("Escape");
  await settled(page);
  // The middle of the first part that the canvas shows, where no panel covers it and
  // the drag stays on the canvas.
  const middles = Object.values(drawing.objects)
    .filter((object) => object.id.startsWith("part-"))
    .slice(0, 400)
    .map((object) => [
      object.transform[4] + (object.width ?? 10) / 2,
      object.transform[5] + (object.height ?? 10) / 2,
    ]);
  const from = await page.evaluate((places) => {
    const canvas = document.querySelector("#canvas");
    const [scale, offsetX, offsetY] = canvas.dataset.view
      .split(",")
      .map(Number);
    const box = canvas.getBoundingClientRect();
    for (const [x, y] of places) {
      const point = [
        box.left + x * scale + offsetX,
        box.top + y * scale + offsetY,
      ];
      if (
        document.elementFromPoint(...point) === canvas &&
        document.elementFromPoint(point[0] + 80, point[1] + 40) === canvas
      ) {
        return point;
      }
    }
    return null;
  }, middles);
  await page.mouse.click(...(from ?? [0, 0]));
  await settled(page);
  if (
    !from ||
    (await page.$eval("#canvas", (canvas) => canvas.dataset.selected)) === ""
  ) {
    throw new Error("No part of the drawing lies free on the canvas to drag.");
  }
  await page.mouse.down();
  await startFrames(page);
  for (let step = 1; step <= 20; step += 1) {
    await page.mouse.move(from[0] + step * 4, from[1] + step * 2);
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(resolve)),
    );
  }
  result.dragFrameMs = (await stopFrames(page)).frameP95Ms;
  draws = await drawsNow(page);
  await page.mouse.up();
  await drawnAfter(page, draws, 120_000);
  await page.keyboard.press("Escape");
  await settled(page);
  return result;
}

/**
 * The project of size M opened in a new tab of an app already started, its operations
 * measured, then its tab closed without saving; the app is as it was before. Returns
 * the numbers and the budgets they went over.
 */
export async function performanceGuardSteps(page, app, { folder }) {
  const speed = await calibrate(page);
  const factor = Math.min(4, Math.max(1, speed.ms / REFERENCE_MS));
  const made = benchPictures(
    "M",
    await page.evaluate(drawBenchPictures, pictureLooks()),
  );
  const drawing = benchDocument("M", made);
  const file = path.join(folder, "Guard M.promptline");
  writeFileSync(file, benchProject("M", made));
  await installProbes(app, page);
  const cdp = await cdpOf(page);
  const probe = { app, page, cdp };
  const seen = {};
  let client = null;
  try {
    // Opened as a user opens it, from the dialog of the system, which answers here.
    await app.evaluate(({ dialog }, chosen) => {
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [chosen],
      });
    }, file);
    await page.click('[data-panel="chat"]');
    const asked = await pageNow(page);
    void page.evaluate(() => window.app.project("open"));
    // The chat comes while the canvas still draws, so both are waited for at once.
    const [opened, chat] = await Promise.all([
      projectShown(
        page,
        "Guard M",
        Object.keys(drawing.objects).length,
        120_000,
      ),
      page
        .waitForFunction(
          () =>
            document.querySelector("#messages .message.user") !== null &&
            performance.now(),
          null,
          { timeout: 120_000, polling: "raf" },
        )
        .then((at) => at.jsonValue()),
    ]);
    seen.openFirstMs = Math.round(opened.firstAt - asked);
    seen.openMs = Math.round(opened.allAt - asked);
    seen.openTaskMs = opened.longestTaskMs;
    seen.openChatMs = Math.round(chat - asked);
    await page.waitForFunction(
      () => document.querySelector("#canvas").dataset.decoding === "0",
      null,
      { timeout: 120_000, polling: 50 },
    );
    await settled(page);
    // Nothing to do while nothing happens, once the pictures are drawn and the window
    // worked out what follows an opening, a second or so on a busy machine.
    await new Promise((resolve) => setTimeout(resolve, 2_000));
    const idle = await idleCpu(probe, 4_000);
    seen.idleCores =
      Math.round((idle.mainCores + idle.pageCores + idle.gpuCores) * 100) / 100;
    // A part moved three times, each step until the canvas drew it; the first counts
    // the bytes that the main process sends the page.
    const [a, b, c, d, x, y] = drawing.objects["part-3"].transform;
    const edits = [];
    for (let step = 1; step <= 3; step += 1) {
      const draws = await drawsNow(page);
      const measured = await measure(probe, async () => {
        await page.evaluate(
          (patch) =>
            window.app.edit("Move Part 3", [
              { type: "update-object", id: "part-3", patch },
            ]),
          { transform: [a, b, c, d, x + step, y] },
        );
        await drawnAfter(page, draws, 120_000);
        await settled(page);
      });
      if (step === 1) {
        seen.editIpcKb = measured.ipcToPageKb;
      }
      edits.push(measured.wallMs);
    }
    seen.editMs = median(edits);
    // A part added three times beside it, as an agent's step adds one, each until the
    // canvas drew it: the canvas draws anew only where it comes.
    const layer = drawing.layers.find((one) => one.objects.includes("part-3"));
    const adds = [];
    for (let step = 1; step <= 3; step += 1) {
      const draws = await drawsNow(page);
      const measured = await measure(probe, async () => {
        await page.evaluate(
          (operation) => window.app.edit("Add a part", [operation]),
          {
            type: "add-object",
            object: {
              ...drawing.objects["part-3"],
              id: `guard-part-${step}`,
              name: `Guard part ${step}`,
              transform: [a, b, c, d, x + 8 * step, y + 6],
            },
            layer: layer.id,
            index: layer.objects.length + step - 1,
          },
        );
        await drawnAfter(page, draws, 120_000);
        await settled(page);
      });
      adds.push(measured.wallMs);
    }
    seen.addMs = median(adds);
    // Everything selected, until the canvas and the panels showed it; then a part
    // dragged over the canvas, a pointer move each frame, the slowest frames of it.
    Object.assign(seen, await canvasSteps(page, drawing));
    // The agent's ten steps at once, and its look at the drawing, the better of two.
    client = await benchMcpClient(page, "Performance guard");
    const calls = Array.from({ length: 10 }, (_, at) => {
      const id = `part-${10 + at}`;
      return {
        tool: "update_object",
        args: { id, left: drawing.objects[id].transform[4] + 2 },
      };
    });
    const draws = await drawsNow(page);
    let at = performance.now();
    await callBenchTool(client, "run_tools", { label: "Ten moves", calls });
    seen.runTools10Ms = Math.round(performance.now() - at);
    await drawnAfter(page, draws, 120_000);
    await settled(page);
    seen.runTools10ShownMs = Math.round(performance.now() - at);
    const previews = [];
    for (let round = 0; round < 2; round += 1) {
      at = performance.now();
      await callBenchTool(client, "render_preview", {});
      previews.push(Math.round(performance.now() - at));
    }
    seen.renderPreviewMs = Math.min(...previews);
    // The chat shown again, the middle of three, and typing in its field.
    const shown = [];
    for (let round = 0; round < 3; round += 1) {
      await page.click('[data-panel="layers"]');
      await settled(page);
      at = performance.now();
      await page.click('[data-panel="chat"]');
      await page.waitForFunction(
        () => !document.querySelector("#messages")?.closest("[hidden]"),
        null,
        { polling: "raf" },
      );
      await settled(page);
      shown.push(Math.round(performance.now() - at));
    }
    seen.chatOpenMs = median(shown);
    seen.keyMaxMs = (await typingLatency(page, "Make the lid wider")).keyMaxMs;
    // A traced photo added three times while the chat shows, each a megabyte of path
    // data of its own, until the canvas drew it: the canvas reads it once, fast, and
    // the price waits for the inspector. Last, as the drag would draw them all.
    const traced = [];
    for (let step = 1; step <= 3; step += 1) {
      const draws = await drawsNow(page);
      const measured = await measure(probe, async () => {
        await page.evaluate(
          (operation) => window.app.edit("Trace a photo", [operation]),
          {
            type: "add-object",
            object: {
              id: `guard-traced-${step}`,
              kind: "path",
              name: `Guard traced ${step}`,
              transform: [1, 0, 0, 1, 0, 0],
              style: { fill: "#5b3a1e", stroke: null, strokeWidth: 0 },
              process: null,
              d: tracedData(step, x, y),
            },
            layer: layer.id,
            index: layer.objects.length + 3 + step - 1,
          },
        );
        await drawnAfter(page, draws, 120_000);
        await settled(page);
      });
      traced.push(measured.wallMs);
    }
    seen.tracedMs = median(traced);
  } finally {
    await client?.close();
    await cdp.detach().catch(() => {});
    await removeProbes(app);
    // The tab goes without its changes, as Don't Save leaves them.
    const tabs = await page.evaluate(() => window.app.tabs());
    const guard = tabs.tabs.find((tab) => tab.name === "Guard M");
    if (guard) {
      const closed = page.evaluate((id) => window.app.closeTab(id), guard.id);
      if (guard.dirty) {
        await page.waitForSelector("#alert[open]", { timeout: 60_000 });
        await page.click('#alert button[data-answer="1"]');
      }
      await closed;
    }
    rmSync(file, { force: true });
  }
  return {
    seen,
    // By a GPU or in software: the two take other times, so the report names it.
    renderer: await page.$eval("#canvas", (canvas) => canvas.dataset.renderer),
    calibrateMs: speed.ms,
    factor: Math.round(factor * 100) / 100,
    budgets: Object.fromEntries(
      Object.keys(seen)
        .filter((name) => name in GUARD_BUDGETS)
        .map((name) => [name, budgetOf(name, factor)]),
    ),
    over: overBudgets(seen, factor),
  };
}

/** Runs the guard in an app of its own, and fails where a budget is gone over. */
async function main(argv) {
  const one = (name, fallback) => {
    const at = argv.indexOf(name);
    return at >= 0 ? argv[at + 1] : fallback;
  };
  const out = one("--out", null);
  const folder = out
    ? path.resolve(out)
    : mkdtempSync(path.join(os.tmpdir(), "promptline-guard-"));
  mkdirSync(folder, { recursive: true });
  fetchElectron();
  const started = Date.now();
  const { app, page } = await launchBenchApp(
    {
      mcpPort: one("--mcp-port", "47998"),
      phonePort: one("--phone-port", "47999"),
    },
    folder,
  );
  let result;
  try {
    result = await performanceGuardSteps(page, app, { folder });
  } finally {
    await app.close();
    if (!out) {
      rmSync(folder, { recursive: true, force: true });
    }
  }
  const shape = BENCH_SHAPES.M;
  const seconds = Math.round((Date.now() - started) / 1000);
  console.log(
    `The guard of the speed with a project of size M (${shape.pictures} pictures, ${shape.paths} paths) took ${seconds} s; the fixed piece of work took ${result.calibrateMs} ms, so the budgets of time count ${result.factor} times. ${drewBy(result.renderer)}`,
  );
  for (const [name, value] of Object.entries(result.seen)) {
    console.log(`  ${name}: ${value}`);
  }
  const report = one("--report", null);
  if (report) {
    mkdirSync(path.dirname(path.resolve(report)), { recursive: true });
    writeFileSync(report, guardReport(result, seconds));
  }
  if (result.over.length > 0) {
    console.error(
      `Promptline got slower with a large project: ${result.over
        .map(({ name, value, budget }) => `${name} ${value}, budget ${budget}`)
        .join("; ")}. docs/performance.md says what each measures.`,
    );
    process.exitCode = 1;
  }
}

if (path.resolve(process.argv[1] ?? "") === fileURLToPath(import.meta.url)) {
  await main(process.argv.slice(2));
}
