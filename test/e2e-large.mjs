// Large work in the walk: a project, a chat, a picture and a drawing of thousands of
// paths, none of which may stand the window still. test/e2e.mjs walks them.

import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { packProject } from "../src/shared/document/file.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import {
  coloursAt,
  documentWhen,
  expect,
  mcpClient,
  menuCommand,
  noisePng,
  pairPhone,
  unpairPhone,
} from "./e2e-help.mjs";
import { longChatEntries } from "./long-chat.ts";

/**
 * A command right after a step acts on the drawing of that step, also where the window
 * shows the step only with its next frame: as it does for a step that comes right after
 * one that took long to show, in a window behind others that draws no frames for a
 * while (the installer of 1.34.5 on macOS). Select All from the menu, sent as the step
 * comes, and ⌘A / Ctrl+A, pressed as it comes, each select the objects of that step,
 * not those of the step before it.
 */
export async function newestDocumentSteps(page, app) {
  const mac =
    (await page.evaluate(() => document.body.dataset.platform)) === "darwin";
  // Each show of the drawing takes 60 ms, as one of a large drawing does, and the frames
  // come late: a step that comes right after another waits for its frame.
  await page.evaluate(() => {
    const query = Document.prototype.querySelector;
    const frame = window.requestAnimationFrame;
    globalThis.newestHooks = { query, frame };
    Document.prototype.querySelector = function (selectors) {
      if (selectors === "#panel-history") {
        const until = performance.now() + 60;
        let spins = 0;
        while (performance.now() < until) {
          spins += 1;
        }
        globalThis.newestSpins = spins;
      }
      return query.call(this, selectors);
    };
    window.requestAnimationFrame = (run) =>
      setTimeout(() => run(performance.now()), 250);
    if (!globalThis.newestListens) {
      globalThis.newestListens = true;
      window.app.onDocumentChanged((message) =>
        globalThis.newestProbe?.(message),
      );
    }
  });
  // Select All from the menu of the main process, sent right after the second step.
  const menuAfterStep = () =>
    app.evaluate(({ BrowserWindow }) => {
      const contents = BrowserWindow.getAllWindows()[0].webContents;
      const send = contents.send;
      let left = 2;
      contents.send = (channel, ...args) => {
        send.call(contents, channel, ...args);
        left -= channel === "document-changed" ? 1 : 0;
        if (left === 0) {
          delete contents.send;
          send.call(contents, "menu-command", "select-all");
        }
      };
    });
  const tries = [];
  try {
    for (const [at, way] of ["menu", "key", "menu", "key"].entries()) {
      if (way === "menu") {
        await menuAfterStep();
      }
      const made = await page.evaluate(
        async ({ way, mac, at }) => {
          const canvas = document.querySelector("#canvas");
          const shown = await window.app.document();
          const layer = shown.layers[0].id;
          const rect = (id, x) => ({
            type: "add-object",
            layer,
            index: 0,
            object: {
              id,
              kind: "rect",
              name: id,
              transform: [1, 0, 0, 1, 20 + 3 * x, 20],
              style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
              process: null,
              width: 2,
              height: 2,
              cornerRadius: 0,
            },
          });
          // Each try makes one more than the one before, so that its count is its own.
          const count = at + 2;
          let seen = 0;
          let held = null;
          let probed;
          const second = new Promise((resolve) => {
            probed = resolve;
          });
          globalThis.newestProbe = () => {
            seen += 1;
            if (seen < 2) {
              return;
            }
            globalThis.newestProbe = null;
            probed();
            // Shown at once, the canvas would have drawn the objects of the step by now.
            held =
              Number(canvas.dataset.objects) +
                Number(canvas.dataset.skipped) !==
              count;
            if (way === "key") {
              canvas.dispatchEvent(
                new KeyboardEvent("keydown", {
                  key: "a",
                  code: "KeyA",
                  ctrlKey: !mac,
                  metaKey: mac,
                  bubbles: true,
                  cancelable: true,
                }),
              );
            }
          };
          // Both steps at once, as two of a run come: the second right after the first.
          const refused = await Promise.all([
            window.app.edit("Newest, before", [
              ...Object.keys(shown.objects).map((id) => ({
                type: "remove-object",
                id,
              })),
              rect(`newest-before-${at}`, 0),
            ]),
            window.app.edit("Newest, after", [
              { type: "remove-object", id: `newest-before-${at}` },
              ...Array.from({ length: count }, (_, k) =>
                rect(`newest-after-${at}-${k}`, k + 1),
              ),
            ]),
          ]);
          // The answers to the steps may come before their documents.
          await Promise.race([
            second,
            new Promise((resolve) => setTimeout(resolve, 5_000)),
          ]);
          return { held, seen, refused: refused.filter(Boolean) };
        },
        { way, mac, at },
      );
      expect(
        made.refused.length === 0 && made.held !== null,
        `The steps for Select All by ${way} went as ${JSON.stringify(made)}.`,
      );
      const wanted = Array.from(
        { length: at + 2 },
        (_, k) => `newest-after-${at}-${k}`,
      )
        .sort()
        .join(" ");
      const chosen = () =>
        page.$eval("#canvas", (canvas) =>
          canvas.dataset.selected.split(" ").sort().join(" "),
        );
      await page
        .waitForFunction(
          (wanted) =>
            document
              .querySelector("#canvas")
              .dataset.selected.split(" ")
              .sort()
              .join(" ") === wanted,
          wanted,
          { timeout: 5_000 },
        )
        .catch(() => undefined);
      const selected = await chosen();
      expect(
        selected === wanted,
        `Select All by ${way} right after a step selected "${selected}", not its objects ${wanted}; the step ${made.held ? "waited for its frame" : "showed at once"}.`,
      );
      tries.push({ way, held: made.held });
    }
  } finally {
    await app.evaluate(({ BrowserWindow }) => {
      delete BrowserWindow.getAllWindows()[0].webContents.send;
    });
    await page.evaluate(async () => {
      Document.prototype.querySelector = globalThis.newestHooks.query;
      window.requestAnimationFrame = globalThis.newestHooks.frame;
      globalThis.newestProbe = null;
      const shown = await window.app.document();
      await window.app.edit(
        "Clear the newest",
        Object.keys(shown.objects).map((id) => ({ type: "remove-object", id })),
      );
    });
  }
  // A step that waited proves that the command showed it first.
  const waited = tries.filter((each) => each.held);
  expect(
    waited.some((each) => each.way === "menu") &&
      waited.some((each) => each.way === "key"),
    `No step waited for its frame for Select All by both ways: ${JSON.stringify(tries)}; the slow shows of the step no longer make it wait.`,
  );
  console.log(
    `Newest document: Select All right after a step chose its objects in ${tries.length} tries by the menu and by the key, the step waiting for its frame in ${waited.length}.`,
  );
}

/**
 * A picture of 300 × 300 mm at 500 PPI, 5906² pixels, placed on the drawing: a worker
 * decodes it off the page, the canvas shows its box faintly meanwhile and then the
 * picture, and the window never stands still for long. Then two dozen pictures, more
 * than the window kept decoded before by their number: render_preview decodes each
 * once, so the previews after the first come quickly.
 */
export async function largePictureSteps(page) {
  // Black on the left half, white on the right, as a JPEG, as a generated picture comes.
  const src = await page.evaluate(() => {
    const side = 5906;
    const paper = document.createElement("canvas");
    paper.width = side;
    paper.height = side;
    const pen = paper.getContext("2d");
    pen.fillStyle = "#ffffff";
    pen.fillRect(0, 0, side, side);
    pen.fillStyle = "#000000";
    pen.fillRect(0, 0, side / 2, side);
    return paper.toDataURL("image/jpeg", 0.92);
  });
  await page.evaluate(() => {
    globalThis.e2eLong = [];
    globalThis.e2eLongTasks = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        globalThis.e2eLong.push(Math.round(entry.duration));
      }
    });
    globalThis.e2eLongTasks.observe({ type: "longtask" });
  });
  const image = (id, x, y, size, source) => ({
    id,
    kind: "image",
    name: id,
    transform: [1, 0, 0, 1, x, y],
    style: { fill: null, stroke: null, strokeWidth: 0 },
    process: "engrave-raster",
    width: size,
    height: size,
    src: source,
  });
  const place = (label, objects) =>
    page.evaluate(
      async ({ label, objects }) => {
        const shown = await window.app.document();
        const layer =
          shown.layers.find((each) => each.visible && !each.locked) ??
          shown.layers[0];
        return window.app.edit(
          label,
          objects.map((object, index) => ({
            type: "add-object",
            layer: layer.id,
            index,
            object,
          })),
        );
      },
      { label, objects },
    );
  const refused = await place("Place a large picture", [
    image("e2e-large", 20, 20, 100, src),
  ]);
  expect(!refused, `Placing the large picture was refused: ${refused}`);
  await page.waitForFunction(
    () => document.querySelector("#canvas").dataset.decoding === "1",
    null,
    { timeout: 10_000 },
  );
  await page.waitForFunction(
    () => document.querySelector("#canvas").dataset.decoding === "0",
    null,
    { timeout: 30_000 },
  );
  const stall = await page.evaluate(() => {
    globalThis.e2eLongTasks.disconnect();
    return Math.max(0, ...globalThis.e2eLong);
  });
  // Its left half black and its right half white on the canvas now.
  const box = await page.locator("#canvas").boundingBox();
  const points = await page.evaluate(() => {
    const canvas = document.querySelector("#canvas");
    const frame = canvas.getBoundingClientRect();
    const [scale, offsetX, offsetY] = canvas.dataset.view
      .split(",")
      .map(Number);
    return [
      [45, 70],
      [95, 70],
    ].map(([x, y]) => [
      (offsetX + x * scale) / frame.width,
      (offsetY + y * scale) / frame.height,
    ]);
  });
  const png = (await page.screenshot({ clip: box })).toString("base64");
  const [left, right] = (await coloursAt(page, png, points)).map(
    ([r, g, b]) => (r + g + b) / 3,
  );
  expect(
    left < 60 && right > 200,
    `The large picture shows ${left} and ${right} on the canvas, after the window stood still for ${stall} ms at most.`,
  );
  console.log(
    `A picture of 5906² pixels stalled the window ${stall} ms at most.`,
  );
  await page.evaluate(() => window.app.undo());
  // Two dozen pictures of their own, more than sixteen.
  const client = await mcpClient(page, "e2e-pictures-many");
  if (!client) {
    return;
  }
  try {
    // Encoded at once, by toDataURL: convertToBlob waits until Chromium calls the page
    // idle, which took it a second for each of them here, on every system.
    const sources = await page.evaluate(() =>
      Array.from({ length: 24 }, (_, at) => {
        const paper = document.createElement("canvas");
        paper.width = 512;
        paper.height = 512;
        const pen = paper.getContext("2d");
        pen.fillStyle = `hsl(${at * 15} 60% 50%)`;
        pen.fillRect(0, 0, 512, 512);
        return paper.toDataURL("image/png");
      }),
    );
    const many = await place(
      "Place two dozen pictures",
      sources.map((source, at) =>
        image(
          `e2e-many-${at}`,
          10 + (at % 6) * 30,
          10 + Math.floor(at / 6) * 30,
          25,
          source,
        ),
      ),
    );
    expect(!many, `Placing two dozen pictures was refused: ${many}`);
    const times = [];
    for (let again = 0; again < 3; again += 1) {
      const started = performance.now();
      const preview = await client.callTool({
        name: "render_preview",
        arguments: {},
      });
      times.push(Math.round(performance.now() - started));
      expect(
        !preview.isError &&
          preview.content.some((each) => each.type === "image"),
        `render_preview of two dozen pictures answered ${JSON.stringify(preview).slice(0, 300)}`,
      );
    }
    console.log(
      `render_preview of two dozen pictures took ${times.join(", ")} ms.`,
    );
    await page.evaluate(() => window.app.undo());
  } finally {
    await client.close();
  }
}

/**
 * A very large combined path, as combine_shapes makes of a traced picture: 3000 rings
 * of curves in one path. Selected, the inspector counts how many more fit in a worker,
 * so that the window answers at once rather than standing still for seconds, as it
 * did; Place lays the copies that the worker counted as one step.
 */
export async function largePathSteps(page) {
  const rings = 3000;
  const refused = await page.evaluate(async (rings) => {
    const parts = [];
    const columns = Math.ceil(Math.sqrt(rings * 1.5));
    for (let at = 0; at < rings; at += 1) {
      const cx = 10 + (at % columns) * (110 / columns);
      const cy = 10 + Math.floor(at / columns) * (110 / columns);
      const r = 40 / columns;
      const k = r * 0.5523;
      parts.push(
        `M${cx + r} ${cy} C${cx + r} ${cy + k} ${cx + k} ${cy + r} ${cx} ${cy + r} C${cx - k} ${cy + r} ${cx - r} ${cy + k} ${cx - r} ${cy} C${cx - r} ${cy - k} ${cx - k} ${cy - r} ${cx} ${cy - r} C${cx + k} ${cy - r} ${cx + r} ${cy - k} ${cx + r} ${cy} Z`,
      );
    }
    const shown = await window.app.document();
    const layer =
      shown.layers.find((each) => each.visible && !each.locked) ??
      shown.layers[0];
    return window.app.edit("Add a large combined path", [
      {
        type: "add-object",
        layer: layer.id,
        index: 0,
        object: {
          id: "e2e-large-path",
          kind: "path",
          name: "Combined rings",
          transform: [1, 0, 0, 1, 0, 0],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: null,
          d: parts.join(" "),
        },
      },
    ]);
  }, rings);
  expect(!refused, `Adding the large path was refused: ${refused}`);
  await page.click('[data-panel="layers"]');
  await page.evaluate(() => {
    globalThis.e2eLong = [];
    globalThis.e2eLongTasks = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        globalThis.e2eLong.push(Math.round(entry.duration));
      }
    });
    globalThis.e2eLongTasks.observe({ type: "longtask" });
  });
  const started = Date.now();
  await page.click('#layers .node[data-object="e2e-large-path"]');
  await page.click('[data-panel="inspector"]');
  await page.waitForSelector(
    '#panel-inspector [data-act="fits:place"]:not([disabled])',
    { timeout: 60_000 },
  );
  const counted = Date.now() - started;
  const stall = await page.evaluate(() => {
    globalThis.e2eLongTasks.disconnect();
    return Math.max(0, ...globalThis.e2eLong);
  });
  const words = await page.textContent("#panel-inspector .fits-count");
  const count = Number(/^(\d+)× more fit$/.exec(words)?.[1]);
  expect(count > 0, `For the large path the inspector says "${words}".`);
  expect(
    stall < 1000,
    `Selecting a path of ${rings} rings stood the window still for ${stall} ms.`,
  );
  console.log(
    `Selecting a path of ${rings} rings stood the window still ${stall} ms at most; the count took ${counted} ms.`,
  );
  const before = Number(
    await page.evaluate(
      () => document.querySelector("#canvas").dataset.objects,
    ),
  );
  await page.click('#panel-inspector [data-act="fits:place"]');
  await page.waitForFunction(
    (n) => Number(document.querySelector("#canvas").dataset.objects) === n,
    before + count,
    { timeout: 10_000 },
  );
  await page.evaluate(() => window.app.undo());
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    () =>
      window.app
        .document()
        .then((shown) => shown.objects["e2e-large-path"] === undefined),
    null,
    { timeout: 10_000 },
  );
  await page.keyboard.press("Escape");
  // The check of the machine, in its worker, ends its round of the large path before
  // the next steps count on its answers.
  const settling = Date.now();
  await page.waitForFunction(
    () => document.querySelector("#check")?.dataset.checking === undefined,
    null,
    { timeout: 120_000 },
  );
  console.log(
    `The check of the machine answered ${Date.now() - settling} ms after the large path went.`,
  );
}

/**
 * A project as a user's grows over weeks: many parts, pictures and a long chat with
 * the agent, of a few MB; its parts, its pictures and its chat named after it.
 */
function largeProject(name, parts, seed) {
  const start = welcomeDocument();
  const objects = { ...start.objects };
  const layers = start.layers.map((layer) => ({
    ...layer,
    objects: [...layer.objects],
  }));
  for (let at = 0; at < parts; at += 1) {
    const id = `part-${at + 1}`;
    objects[id] = {
      id,
      kind: "rect",
      name: `${name} ${at + 1}`,
      width: 12,
      height: 8,
      cornerRadius: 0,
      transform: [
        1,
        0,
        0,
        1,
        10 + (at % 10) * 15,
        10 + Math.floor(at / 10) * 12,
      ],
      style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
      process: null,
    };
    layers[0].objects.push(id);
  }
  const pictures = {
    id: "layer-pictures",
    name: "Pictures",
    visible: true,
    locked: false,
    process: "engrave-raster",
    objects: [],
  };
  for (let at = 0; at < 5; at += 1) {
    const id = `picture-${at + 1}`;
    objects[id] = {
      id,
      kind: "image",
      name: `Sample ${at + 1}`,
      transform: [
        1,
        0,
        0,
        1,
        20 + (at % 3) * 110,
        160 + Math.floor(at / 3) * 85,
      ],
      style: { fill: null, stroke: null, strokeWidth: 0 },
      process: null,
      width: 100,
      height: 75,
      src: `data:image/png;base64,${noisePng(640, 480, seed + at).toString("base64")}`,
    };
    pictures.objects.push(id);
  }
  layers.push(pictures);
  const entries = [];
  for (let turn = 1; turn <= 100; turn += 1) {
    entries.push({
      type: "user",
      prompt: `${name}, step ${turn}: make the frame wider and centre the text.`,
      chips: [],
    });
    for (let call = 0; call < 3; call += 1) {
      const id = `call-${turn}-${call}`;
      entries.push({
        type: "tool",
        id,
        name: "mcp__promptline__update_object",
        input: { id: "part-1", width: 12 + call },
      });
      entries.push({ type: "tool-result", id, ok: true });
    }
    entries.push({
      type: "text",
      text: `Done: step ${turn} is finished. `.repeat(6),
    });
    entries.push({ type: "done", ok: true, text: "" });
  }
  return packProject({ ...start, objects, layers }, "0.0.0", {
    session: null,
    entries,
  });
}

/**
 * Two large projects in two tabs, as the user works with them: each opens while the
 * window keeps answering; a click on the other tab shows it chosen at once, its
 * drawing a moment later and then the newest part of its long chat, whose older parts
 * come as it is read up; saving one packs its pictures beside
 * the window, which keeps answering all the while. Windows calls a window frozen that
 * doesn't answer for a few seconds; the bounds here are generous for slow runners.
 */
export async function speedSteps(page, app) {
  const folder = mkdtempSync(path.join(tmpdir(), "promptline-e2e-speed-"));
  const projects = [
    { name: "Muster A", parts: 60, seed: 11 },
    { name: "Muster B", parts: 40, seed: 31 },
  ].map(({ name, parts, seed }) => {
    const file = path.join(folder, `${name}.promptline`);
    writeFileSync(file, largeProject(name, parts, seed));
    return { name, file };
  });
  // The longest that the main process didn't answer, since it was asked last.
  await app.evaluate(() => {
    const probe = { worst: 0, last: performance.now() };
    probe.timer = setInterval(() => {
      const now = performance.now();
      probe.worst = Math.max(probe.worst, now - probe.last - 5);
      probe.last = now;
    }, 5);
    globalThis.speedProbe = probe;
  });
  const stalled = () =>
    app.evaluate(() => {
      const probe = globalThis.speedProbe;
      const worst = Math.round(probe.worst);
      probe.worst = 0;
      return worst;
    });
  try {
    const objects = {};
    for (const { name, file } of projects) {
      await app.evaluate(({ dialog }, chosen) => {
        dialog.showOpenDialog = async () => ({
          canceled: false,
          filePaths: [chosen],
        });
      }, file);
      await stalled();
      await page.evaluate(() => window.app.project("open"));
      await page.waitForFunction(
        (n) => document.querySelector("#title")?.textContent === n,
        name,
        { timeout: 30_000 },
      );
      objects[name] = await page.$eval(
        "#canvas",
        (canvas) => canvas.dataset.objects,
      );
      const opening = await stalled();
      expect(
        opening < 1_000,
        `While ${name} opened, the main process didn't answer for ${opening} ms.`,
      );
    }
    // The longest that a switch of tabs may hold the main process up. A shared runner
    // of macOS wakes the probe's timer late by itself now and then, by up to 150 ms
    // under load (408 ms were seen where Windows and Linux stay under 300), so it gets
    // more room there; a stall that the user notices is longer still.
    const switchStall = process.platform === "darwin" ? 600 : 400;
    for (const round of [0, 1, 2, 3]) {
      const { name } = projects[round % 2];
      await page.waitForTimeout(300);
      await stalled();
      const timing = await page.evaluate(
        async ([n, count]) => {
          const tab = [
            ...document.querySelectorAll("#doc-tabs [data-tab]"),
          ].find((each) => each.querySelector(".doc-name")?.textContent === n);
          const start = performance.now();
          tab.click();
          const pressed = tab.getAttribute("aria-selected") === "true";
          while (
            !(
              document.querySelector("#title")?.textContent === n &&
              document.querySelector("#canvas").dataset.objects === count
            ) &&
            performance.now() - start < 20_000
          ) {
            await new Promise((resolve) => setTimeout(resolve, 2));
          }
          const shown = performance.now() - start;
          // The newest part of the long chat first, the older parts as it is read up.
          const users = () =>
            document.querySelectorAll("#messages .message.user");
          while (
            ![...users()]
              .at(-1)
              ?.dataset.prompt?.startsWith(`${n}, step 100:`) &&
            performance.now() - start < 20_000
          ) {
            await new Promise((resolve) => setTimeout(resolve, 2));
          }
          return {
            pressed,
            shown: Math.round(shown),
            chat: Math.round(performance.now() - start),
            rows: users().length,
          };
        },
        [name, objects[name]],
      );
      const switching = await stalled();
      expect(
        timing.pressed &&
          timing.shown < 2_000 &&
          timing.chat < 5_000 &&
          timing.rows > 0 &&
          timing.rows < 100 &&
          switching < switchStall,
        `Switching to ${name}: ${JSON.stringify({ ...timing, switching })}.`,
      );
    }
    // A change saved: the project with its pictures is packed beside the window.
    await page.evaluate(() =>
      window.app.edit("Rename", [
        {
          type: "update-object",
          id: "part-1",
          patch: { name: "Muster B, renamed" },
        },
      ]),
    );
    await page.waitForSelector("#doc-tabs [aria-selected=true] .doc-dirty");
    await stalled();
    await page.evaluate(() => window.app.project("save"));
    await page.waitForSelector("#doc-tabs [aria-selected=true] .doc-dirty", {
      state: "detached",
      timeout: 30_000,
    });
    const saving = await stalled();
    expect(
      saving < 200,
      `While the project was saved, the main process didn't answer for ${saving} ms.`,
    );
    // The tabs of the two go again, each without changes to ask about.
    const names = projects.map(({ name }) => name);
    await page.evaluate(async (all) => {
      for (const tab of document.querySelectorAll("#doc-tabs [data-tab]")) {
        if (all.includes(tab.querySelector(".doc-name")?.textContent)) {
          await window.app.closeTab(Number(tab.dataset.tab));
        }
      }
    }, names);
    await page.waitForFunction(
      (all) =>
        [...document.querySelectorAll("#doc-tabs .doc-name")].every(
          (each) => !all.includes(each.textContent),
        ),
      names,
      { timeout: 10_000 },
    );
  } finally {
    await app.evaluate(() => clearInterval(globalThis.speedProbe.timer));
    rmSync(folder, { recursive: true, force: true });
  }
}

/** A project of many small stars in rows, each a path of its own. */
function starsProject(count) {
  const start = welcomeDocument();
  const layers = start.layers.map((layer) => ({ ...layer, objects: [] }));
  const objects = {};
  for (let at = 0; at < count; at += 1) {
    const [x, y] = [10 + (at % 60) * 10, 10 + Math.floor(at / 60) * 6];
    const points = Array.from({ length: 24 }, (_, corner) => {
      const angle = (corner * 15 * Math.PI) / 180;
      const radius = corner % 2 ? 1.5 : 3;
      return `${(x + radius * Math.cos(angle)).toFixed(2)} ${(y + radius * Math.sin(angle)).toFixed(2)}`;
    });
    const id = `star-${at}`;
    objects[id] = {
      id,
      kind: "path",
      name: `Star ${at + 1}`,
      transform: [1, 0, 0, 1, 0, 0],
      style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
      process: null,
      d: `M${points.join(" L")} Z`,
    };
    layers[0].objects.push(id);
  }
  // As large as the X1's working area, on which all of the stars lie and show.
  const artboard = { width: 615, height: 320 };
  return packProject({ ...start, artboard, objects, layers }, "0.0.0", {
    session: null,
    entries: [],
  });
}

/**
 * A drawing of 3000 paths, as a user zooms, pans and moves in it: the canvas follows a
 * zoom and a pan with the picture of its last drawing and draws it sharp again once the
 * view rests, exactly as a drawing anew; a change of the selection alone shows the
 * picture as it was, to the pixel; a drag of one star draws it over the picture of the
 * others, and letting go draws all anew with the star moved.
 */
export async function canvasSteps(page, app) {
  const folder = mkdtempSync(path.join(tmpdir(), "promptline-e2e-canvas-"));
  const file = path.join(folder, "Sterne.promptline");
  writeFileSync(file, starsProject(3000));
  const command = (name) => menuCommand(app, name);
  /** Notes each picture that the canvas shows from now on, for what follows to look at. */
  const watchPictures = () =>
    page.evaluate(() => {
      const canvas = document.querySelector("#canvas");
      globalThis.pictures = [];
      globalThis.pictureWatch?.disconnect();
      globalThis.pictureWatch = new MutationObserver(() =>
        globalThis.pictures.push(canvas.dataset.picture),
      );
      globalThis.pictureWatch.observe(canvas, {
        attributeFilter: ["data-picture", "data-objects"],
      });
    });
  const pictures = () => page.evaluate(() => globalThis.pictures);
  const viewOf = () => page.$eval("#canvas", (canvas) => canvas.dataset.view);
  /** Waits until the canvas shows its drawing anew, sharp, for two frames. */
  const sharp = async () => {
    await page.waitForFunction(
      () => document.querySelector("#canvas").dataset.picture !== "scaled",
      null,
      { timeout: 5_000 },
    );
    await page.evaluate(
      () =>
        new Promise((done) =>
          requestAnimationFrame(() => requestAnimationFrame(done)),
        ),
    );
  };
  try {
    await app.evaluate(({ dialog }, chosen) => {
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [chosen],
      });
    }, file);
    await page.evaluate(() => window.app.project("open"));
    await page.waitForFunction(
      () =>
        document.querySelector("#title")?.textContent === "Sterne" &&
        Number(document.querySelector("#canvas").dataset.objects) === 3000,
      null,
      { timeout: 30_000 },
    );
    const canvas = page.locator("#canvas");
    const box = await canvas.boundingBox();
    const mod =
      (await page.evaluate(() => document.body.dataset.platform)) === "darwin"
        ? "Meta"
        : "Control";
    /** Where a point of the artboard is on the page, as the canvas shows it now. */
    const onPage = async (x, y) => {
      const [scale, left, top] = (await viewOf()).split(",").map(Number);
      return [box.x + left + x * scale, box.y + top + y * scale];
    };
    /**
     * The middle of the canvas, where nothing floats over it: the tools, the side
     * panel, the rulers and the status bar lie over its edges.
     */
    const free = {
      x: box.x + box.width * 0.25,
      y: box.y + box.height * 0.25,
      width: box.width * 0.35,
      height: box.height * 0.5,
    };
    expect(
      await page.evaluate(({ x, y, width, height }) => {
        const canvas = document.querySelector("#canvas");
        return [0, 0.5, 1].every((across) =>
          [0, 0.5, 1].every(
            (down) =>
              document.elementFromPoint(
                x + across * (width - 1),
                y + down * (height - 1),
              ) === canvas,
          ),
        );
      }, free),
      "Something lies over the middle of the canvas.",
    );
    /**
     * The picture of the stars as the screen shows it, in the middle of the canvas:
     * a zoom shows them larger than the window, whose panels then lie over them.
     */
    const stars = async () => {
      const [left, top] = await onPage(5, 5);
      const [right, bottom] = await onPage(605, 309);
      const x = Math.max(left, free.x);
      const y = Math.max(top, free.y);
      return page.screenshot({
        clip: {
          x,
          y,
          width: Math.min(right, free.x + free.width) - x,
          height: Math.min(bottom, free.y + free.height) - y,
        },
      });
    };
    /**
     * The whole drawing drawn anew at once: the outline view on and off again. Two of
     * the same are alike to the pixel, unlike the one that the canvas made in parts as
     * the project opened, each over the picture of those before: where the tips of two
     * stars meet between two parts, the GPU smooths a pixel a shade otherwise, and how
     * many parts it takes depends on how busy the computer is.
     */
    const drawnAnew = async () => {
      await command("outline-view");
      await page.waitForFunction(
        () => document.querySelector("#canvas").dataset.outline === "true",
      );
      await command("outline-view");
      await page.waitForFunction(
        () =>
          document.querySelector("#canvas").dataset.outline === "false" &&
          document.querySelector("#canvas").dataset.picture === "",
      );
      await sharp();
    };
    // The pointer rests on the canvas below the stars, where nothing lights up.
    const empty = await onPage(300, 312);
    const over = await page.evaluate(([x, y]) => {
      const element = document.elementFromPoint(x, y);
      return element?.id === "canvas"
        ? null
        : `${element?.outerHTML.slice(0, 200)} at ${x}, ${y} of ${innerWidth} × ${innerHeight}`;
    }, empty);
    expect(!over, `Over the canvas below the stars lies ${over}.`);
    await page.mouse.move(...empty);
    await drawnAnew();
    const first = await stars();

    // Select All, then Escape: the picture of the drawing as it was, to the pixel.
    await page.evaluate(() => document.activeElement?.blur());
    await page.keyboard.press(`${mod}+a`);
    await page.waitForFunction(
      () =>
        document.querySelector("#canvas").dataset.selected.split(" ").length ===
        3000,
      null,
      { timeout: 10_000 },
    );
    await watchPictures();
    await page.keyboard.press("Escape");
    await page.waitForFunction(
      () => document.querySelector("#canvas").dataset.selected === "",
    );
    await sharp();
    expect(
      (await pictures()).includes("kept"),
      `The canvas drew 3000 paths anew for a change of the selection: ${JSON.stringify(await pictures())}.`,
    );
    expect(
      (await stars()).equals(first),
      "The picture of the drawing kept for the selection differs from the drawing.",
    );

    // A drag of one star by its right tip: the star over the picture of the others. In a
    // small window, whose stars lie close, the press takes the one below the first.
    const tip = await onPage(13, 10);
    const [pulledX, pulledY] = [40, 30];
    /** The picture of where the star was and is, with the stars around it. */
    const aroundStar = async () => {
      const [x, y] = await onPage(5, 5);
      const clip = {
        x,
        y,
        width: tip[0] + pulledX + 20 - x,
        height: tip[1] + pulledY + 20 - y,
      };
      expect(
        await page.evaluate(({ x, y, width, height }) => {
          const canvas = document.querySelector("#canvas");
          return [0, 0.5, 1].every((across) =>
            [0, 0.5, 1].every(
              (down) =>
                document.elementFromPoint(
                  x + across * (width - 1),
                  y + down * (height - 1),
                ) === canvas,
            ),
          );
        }, clip),
        "Something lies over the canvas where the star was dragged.",
      );
      return page.screenshot({ clip });
    };
    const starBefore = await aroundStar();
    await page.mouse.move(...tip);
    await watchPictures();
    await page.mouse.down();
    const star = await page.$eval("#canvas", (each) => each.dataset.selected);
    expect(
      /^star-\d+$/.test(star),
      `The press on the tip of a star took "${star}".`,
    );
    await page.mouse.move(tip[0] + pulledX, tip[1] + pulledY, { steps: 8 });
    await page.mouse.up();
    await documentWhen(
      page,
      (document) => document.objects[star].transform[4] > 0,
      30_000,
      "the step of the drag of a star",
    );
    await page.waitForFunction(
      () => document.querySelector("#canvas").dataset.picture === "stepped",
      null,
      { timeout: 5_000 },
    );
    await sharp();
    const dragged = await pictures();
    // After the step, a drawing of the same shows its picture as it was.
    const afterDrag = dragged.slice(dragged.indexOf("under"));
    expect(
      dragged.includes("under") &&
        afterDrag.includes("stepped") &&
        !afterDrag.includes(""),
      `The drag of a star showed ${JSON.stringify(dragged)}, not the star over the others and then the step drawn anew where it changed.`,
    );
    // Drawn anew only where the star was and is, and as it was everywhere else, exactly
    // as the whole drawn anew.
    const stepped = { rest: await stars(), star: await aroundStar() };
    await drawnAnew();
    expect(
      (await stars()).equals(stepped.rest),
      "The drag of a star changed the drawing away from the star.",
    );
    // Where the star was and is, the part drawn anew cuts the lines of the stars around
    // it, whose edges are smoothed a shade otherwise there: up to a sixth of the way from
    // black to white, in some thirty pixels along the cut where the canvas draws in
    // software. A star left out or left behind is black on white, so only pixels more
    // than a quarter apart count: none, where the smallest star is 17 of them.
    const otherPixels = (one, other) =>
      page.evaluate(
        async ([a, b]) => {
          // The page may fetch no data URL: the bytes, decoded as a PNG.
          const pixelsOf = async (png) => {
            const bytes = Uint8Array.from(atob(png), (character) =>
              character.charCodeAt(0),
            );
            const image = await createImageBitmap(
              new Blob([bytes], { type: "image/png" }),
            );
            const canvas = new OffscreenCanvas(image.width, image.height);
            const context = canvas.getContext("2d");
            context.drawImage(image, 0, 0);
            return context.getImageData(0, 0, image.width, image.height).data;
          };
          const [one, two] = await Promise.all([pixelsOf(a), pixelsOf(b)]);
          let other = one.length === two.length ? 0 : Number.POSITIVE_INFINITY;
          for (let at = 0; at < one.length && other < 1e9; at += 4) {
            if (
              Math.abs(one[at] - two[at]) > 64 ||
              Math.abs(one[at + 1] - two[at + 1]) > 64 ||
              Math.abs(one[at + 2] - two[at + 2]) > 64
            ) {
              other += 1;
            }
          }
          return other;
        },
        [one.toString("base64"), other.toString("base64")],
      );
    const anew = await aroundStar();
    const left = await otherPixels(stepped.star, anew);
    expect(
      left <= 4,
      `The drawing after the drag of a star differs from the same drawn anew in ${left} pixels around the star.`,
    );
    const pulled = await otherPixels(starBefore, anew);
    expect(
      pulled > 20,
      `The drag of a star changed only ${pulled} pixels around the star.`,
    );
    await page.evaluate(() => window.app.undo());
    await documentWhen(
      page,
      (document) => document.objects[star].transform[4] === 0,
      30_000,
      "the drag of a star taken back",
    );
    await page.mouse.move(...empty);
    await sharp();

    // A zoom with Ctrl and the wheel, and a pan with the middle button.
    await watchPictures();
    const before = await viewOf();
    await page.keyboard.down("Control");
    for (let step = 0; step < 4; step += 1) {
      await page.mouse.wheel(0, -120);
      await page.waitForTimeout(16);
    }
    await page.keyboard.up("Control");
    await page.mouse.down({ button: "middle" });
    await page.mouse.move(empty[0] + 60, empty[1] - 40, { steps: 6 });
    await page.mouse.up({ button: "middle" });
    await page.waitForTimeout(300);
    await sharp();
    const moved = await pictures();
    expect(
      (await viewOf()) !== before &&
        moved.includes("scaled") &&
        moved.at(-1) === "",
      `The zoom and the pan showed ${JSON.stringify(moved)}, not the picture scaled and then drawn sharp.`,
    );
    // Sharp again, exactly as a drawing anew.
    const rested = await stars();
    await drawnAnew();
    expect(
      (await stars()).equals(rested),
      "The drawing after the zoom and the pan differs from the same drawn anew.",
    );
    await page.evaluate(() => globalThis.pictureWatch.disconnect());

    // The tab goes again, saved where it has the undone drag as a change.
    if (await page.isVisible("#doc-tabs [aria-selected=true] .doc-dirty")) {
      await page.evaluate(() => window.app.project("save"));
      await page.waitForSelector("#doc-tabs [aria-selected=true] .doc-dirty", {
        state: "detached",
        timeout: 30_000,
      });
    }
    await page.evaluate(async () => {
      const tab = document.querySelector("#doc-tabs [aria-selected=true]");
      await window.app.closeTab(Number(tab.dataset.tab));
    });
    await page.waitForFunction(
      () =>
        ![...document.querySelectorAll("#doc-tabs .doc-name")].some(
          (each) => each.textContent === "Sterne",
        ),
      null,
      { timeout: 10_000 },
    );
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

/**
 * A long chat, as a user's grows over weeks: 2000 entries with 376 pictures
 * open in a tab of their own fast, the newest part drawn first and the older parts as
 * the user reads up, the place read staying where it is. Pictures and PDFs lists the
 * pictures of the whole chat and shows the oldest in the chat; the search finds words
 * of the oldest turn and goes there. On the phone, the chat loads older entries as it
 * is scrolled up, Show in Chat loads it back to an old picture, and a new message keeps
 * the place read. The times go to the log; the bounds are generous for slow runners.
 */
export async function longChatSteps(page, app) {
  const folder = mkdtempSync(path.join(tmpdir(), "promptline-e2e-long-"));
  const file = path.join(folder, "Langer Chat.promptline");
  writeFileSync(
    file,
    packProject(welcomeDocument(), "0.0.0", {
      session: null,
      entries: longChatEntries(2000),
    }),
  );
  const { claudeCommand, chatAgent } = await page.evaluate(() =>
    window.app.settings(),
  );
  const tabOf = (name) =>
    page.evaluate(
      (n) =>
        [...document.querySelectorAll("#doc-tabs [data-tab]")].find(
          (tab) => tab.querySelector(".doc-name")?.textContent === n,
        )?.dataset.tab,
      name,
    );
  try {
    await app.evaluate(({ dialog }, chosen) => {
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [chosen],
      });
    }, file);
    await page.click('[data-panel="chat"]');
    const opened = await page.evaluate(async () => {
      const long = [];
      const observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          long.push(entry.duration);
        }
      });
      observer.observe({ type: "longtask" });
      const start = performance.now();
      void window.app.project("open");
      const newest = () =>
        [...document.querySelectorAll("#messages .message.user")]
          .at(-1)
          ?.dataset.prompt?.startsWith("Turn 250:");
      while (!newest() && performance.now() - start < 30_000) {
        await new Promise((resolve) => setTimeout(resolve, 2));
      }
      const shown = performance.now() - start;
      await new Promise((resolve) => setTimeout(resolve, 500));
      observer.disconnect();
      const messages = document.querySelector("#messages");
      return {
        shown: Math.round(shown),
        rows: messages.children.length,
        pictures: messages.querySelectorAll("img").length,
        longest: Math.round(Math.max(0, ...long)),
        atEnd:
          messages.scrollHeight - messages.scrollTop - messages.clientHeight <
          4,
      };
    });
    expect(
      opened.shown < 8_000 &&
        opened.rows > 0 &&
        opened.rows < 300 &&
        opened.pictures < 120 &&
        opened.longest < 2_000 &&
        opened.atEnd,
      `The long chat opened as ${JSON.stringify(opened)}.`,
    );
    // Read up, the older part comes before the row read, which stays where it is.
    const readUp = await page.evaluate(async () => {
      const messages = document.querySelector("#messages");
      const first = () =>
        Number(messages.querySelector(":scope > [data-entry]")?.dataset.entry);
      const from = first();
      messages.scrollTop = 10;
      const top = messages.getBoundingClientRect().top;
      const row = [...messages.querySelectorAll(":scope > [data-entry]")].find(
        (each) => each.getBoundingClientRect().bottom > top,
      );
      const place = row.getBoundingClientRect().top;
      const end = performance.now() + 5_000;
      while (first() === from && performance.now() < end) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      // The pictures of the part before it decode a moment later.
      await new Promise((resolve) => setTimeout(resolve, 300));
      return {
        from,
        now: first(),
        row: row.dataset.entry,
        moved: Math.round(row.getBoundingClientRect().top - place),
        scrolled: Math.round(messages.scrollTop),
      };
    });
    expect(
      readUp.now < readUp.from &&
        Math.abs(readUp.moved) <= 2 &&
        readUp.scrolled >= 10,
      `Reading up the long chat drew ${JSON.stringify(readUp)}.`,
    );
    // Pictures and PDFs: all of them, and the oldest shown in the chat.
    await page.click(".chat-media-open");
    await page.waitForSelector("#media-sheet[open] .media-tile img");
    const sheet = await page.evaluate(() => ({
      tiles: document.querySelectorAll("#media-sheet .media-tile").length,
      files: document.querySelectorAll("#media-sheet .media-file").length,
    }));
    expect(
      sheet.tiles === 376 && sheet.files === 62,
      `The sheet of the long chat lists ${JSON.stringify(sheet)}, not 376 pictures and 62 guides.`,
    );
    await page.locator("#media-sheet .media-tile .media-view").last().click();
    // The mark lasts a moment only, which a busy machine may miss: the page notes it.
    const marking = page.evaluate(
      () =>
        new Promise((resolve) => {
          const messages = document.querySelector("#messages");
          const observer = new MutationObserver(() => {
            if (
              messages.querySelector(':scope > [data-entry="6"].media-found')
            ) {
              observer.disconnect();
              resolve(true);
            }
          });
          observer.observe(messages, {
            subtree: true,
            childList: true,
            attributeFilter: ["class"],
          });
          setTimeout(() => {
            observer.disconnect();
            resolve(false);
          }, 15_000);
        }),
    );
    await page.click('#media-sheet [data-media-act="find"]');
    await page.waitForSelector("#media-sheet:not([open])", {
      state: "attached",
    });
    const marked = await marking;
    const oldest = await page.evaluate(() => {
      const row = document.querySelector('#messages > [data-entry="6"]');
      const box = row?.getBoundingClientRect();
      const frame = document.querySelector("#messages").getBoundingClientRect();
      return {
        inView: !!box && box.bottom > frame.top && box.top < frame.bottom,
      };
    });
    oldest.marked = marked;
    expect(
      oldest.marked && oldest.inView,
      `Show in Chat of the oldest picture of the long chat showed ${JSON.stringify(oldest)}.`,
    );
    // To another tab and back: the newest part again, at once.
    const here = await tabOf("Langer Chat");
    const otherTab = () =>
      page.evaluate(
        (id) =>
          [...document.querySelectorAll("#doc-tabs [data-tab]")]
            .map((tab) => tab.dataset.tab)
            .find((tab) => tab !== id),
        here,
      );
    // Where the long chat took the place of the untouched drawing, a new tab stands in
    // for it, and stays after the long chat closes.
    let other = await otherTab();
    if (other === undefined) {
      await page.evaluate(() => window.app.project("new-tab"));
      await page.waitForFunction(
        () => document.querySelectorAll("#doc-tabs [data-tab]").length > 1,
      );
      other = await otherTab();
      await page.click(`#doc-tabs [data-tab="${here}"]`);
      await page.waitForFunction(
        () => document.querySelector("#title")?.textContent === "Langer Chat",
      );
    }
    const back = await page.evaluate(
      async ([away, here]) => {
        const click = (id) =>
          document.querySelector(`#doc-tabs [data-tab="${id}"]`).click();
        click(away);
        while (
          document.querySelector("#title")?.textContent === "Langer Chat"
        ) {
          await new Promise((resolve) => setTimeout(resolve, 5));
        }
        await new Promise((resolve) => setTimeout(resolve, 300));
        const start = performance.now();
        click(here);
        while (
          ![...document.querySelectorAll("#messages .message.user")]
            .at(-1)
            ?.dataset.prompt?.startsWith("Turn 250:") &&
          performance.now() - start < 20_000
        ) {
          await new Promise((resolve) => setTimeout(resolve, 2));
        }
        return {
          shown: Math.round(performance.now() - start),
          rows: document.querySelector("#messages").children.length,
        };
      },
      [other, here],
    );
    expect(
      back.shown < 5_000 && back.rows < 300,
      `Back to the long chat: ${JSON.stringify(back)}.`,
    );
    // The search finds the words of the oldest turn, draws its part and goes there.
    const mod =
      (await page.evaluate(() => document.body.dataset.platform)) === "darwin"
        ? "Meta"
        : "Control";
    await page.evaluate(() => document.activeElement?.blur());
    await page.keyboard.press(`${mod}+F`);
    await page.keyboard.type("Turn 1: make");
    await page.waitForFunction(
      () =>
        document.querySelector(".chat-find-count")?.textContent === "1 of 1",
      null,
      { timeout: 10_000 },
    );
    const found = await page.evaluate(() => {
      const now = CSS.highlights.get("chat-find-now");
      const range = now ? [...now][0] : null;
      const box = range?.getBoundingClientRect();
      const frame = document.querySelector("#messages").getBoundingClientRect();
      return {
        words: range?.toString(),
        inView:
          !!box && box.top >= frame.top - 1 && box.bottom <= frame.bottom + 1,
        drawn: Boolean(document.querySelector('#messages > [data-entry="0"]')),
      };
    });
    await page.focus(".chat-find-input");
    await page.keyboard.press("Escape");
    expect(
      found.words === "Turn 1: make" && found.inView && found.drawn,
      `The search of the long chat found ${JSON.stringify(found)}.`,
    );
    // The phone: the newest 200 entries, then the older ones as it is scrolled up.
    const phone = await pairPhone(page, app);
    if (!phone) {
      console.log(
        "The older chat on the phone goes untested here: PROMPTLINE_PHONE_HOST=127.0.0.1 tests it.",
      );
    } else {
      try {
        // At once, as the phone asks for less motion: a window of the test behind
        // another scrolls smoothly only when it is in front.
        await phone.emulateMedia({ reducedMotion: "reduce" });
        await phone.click('[data-tab="chat"]');
        await phone.waitForFunction(
          () =>
            document.querySelector("#messages > [data-entry]")?.dataset
              .entry === "1800" &&
            document.querySelector("#messages .older-row .older"),
          null,
          { timeout: 10_000 },
        );
        const olderStarted = Date.now();
        const loaded = await phone.evaluate(async () => {
          const messages = document.querySelector("#messages");
          const first = () =>
            messages.querySelector(":scope > [data-entry]")?.dataset.entry;
          messages.scrollTop = 0;
          await new Promise((resolve) => setTimeout(resolve, 50));
          const row = messages.querySelector(':scope > [data-entry="1800"]');
          const place = row.getBoundingClientRect().top;
          const end = performance.now() + 10_000;
          while (first() === "1800" && performance.now() < end) {
            await new Promise((resolve) => setTimeout(resolve, 10));
          }
          const again = messages.querySelector(':scope > [data-entry="1800"]');
          return {
            first: first(),
            moved: Math.round(again.getBoundingClientRect().top - place),
            older: Boolean(messages.querySelector(".older-row .older")),
          };
        });
        expect(
          loaded.first === "1600" &&
            Math.abs(loaded.moved) <= 2 &&
            loaded.older,
          `Scrolled up, the phone loaded ${JSON.stringify(loaded)}.`,
        );
        const olderTime = Date.now() - olderStarted;
        // Show in Chat of the oldest picture loads the chat back to it.
        await phone.click(".media-open");
        await phone.waitForSelector("#media[open] .media-grid [data-picture]", {
          timeout: 10_000,
        });
        const listed = await phone.$$eval(
          "#media .media-grid [data-picture]",
          (tiles) => tiles.length,
        );
        await phone.locator("#media .media-grid .chat-picture").last().click();
        await phone.waitForSelector(
          "#viewer[open] .viewer-find:not([hidden])",
          {
            timeout: 10_000,
          },
        );
        const findStarted = Date.now();
        await phone.click("#viewer .viewer-find");
        await phone.waitForFunction(
          () =>
            !document.querySelector("#viewer").open &&
            document.querySelector("#messages .chat-picture.found"),
          null,
          { timeout: 20_000 },
        );
        const findTime = Date.now() - findStarted;
        const shown = await phone.evaluate(() => {
          const tile = document.querySelector("#messages .chat-picture.found");
          const box = tile.getBoundingClientRect();
          const frame = document
            .querySelector("#messages")
            .getBoundingClientRect();
          return {
            entry: tile.closest("[data-entry]")?.dataset.entry,
            key: tile.dataset.picture,
            inView: box.bottom > frame.top && box.top < frame.bottom,
            top: box.top,
            older: Boolean(document.querySelector("#messages .older-row")),
          };
        });
        expect(
          listed === 376 && shown.entry === "6" && shown.inView && !shown.older,
          `Show in Chat of the oldest picture on the phone showed ${JSON.stringify({ listed, ...shown })}.`,
        );
        // A new message while the phone is read so far up: the place read stays. The
        // sheet of the phone closes first, which leaves the phone paired.
        await page.click('#phone-sheet .phone-done [type="submit"]');
        await page.waitForSelector("#phone-sheet", { state: "hidden" });
        await page.evaluate(() =>
          window.app.setSettings({
            claudeCommand: "promptline-no-such-agent",
            chatAgent: "claude",
          }),
        );
        await page.fill('.composer textarea[name="prompt"]', "Noch eine Frage");
        await page.press('.composer textarea[name="prompt"]', "Enter");
        await page.waitForSelector("#messages .retry-row .retry", {
          timeout: 20_000,
        });
        await phone.waitForFunction(
          () =>
            [...document.querySelectorAll("#messages .message.user")].some(
              (message) => message.textContent.includes("Noch eine Frage"),
            ),
          null,
          { timeout: 10_000 },
        );
        const kept = await phone.evaluate((key) => {
          const tile = [
            ...document.querySelectorAll(
              '#messages > [data-entry="6"] .chat-picture[data-picture]',
            ),
          ].find((picture) => picture.dataset.picture === key);
          return { top: tile?.getBoundingClientRect().top ?? null };
        }, shown.key);
        expect(
          kept.top !== null && Math.abs(kept.top - shown.top) <= 2,
          `A new message moved the place read on the phone from ${shown.top} to ${kept.top}.`,
        );
        console.log(
          `Older chat on the phone: a block of 200 loaded in ${olderTime} ms; Show in Chat loaded back to the oldest picture in ${findTime} ms.`,
        );
      } finally {
        if (!(await page.$("#phone-sheet[open]"))) {
          await page.click('#titlebar [data-command="phone"]');
          await page.waitForSelector(
            '#phone-sheet[open] #phone-form input[name="on"]',
          );
        }
        await unpairPhone(page, phone);
      }
    }
    console.log(
      `Long chat of 2000 entries: shown in ${opened.shown} ms with ${opened.rows} rows and ${opened.pictures} pictures drawn, the longest task ${opened.longest} ms; back from another tab in ${back.shown} ms.`,
    );
  } finally {
    await page.evaluate((settings) => window.app.setSettings(settings), {
      claudeCommand,
      chatAgent,
    });
    const id = await tabOf("Langer Chat");
    if (id !== undefined) {
      // The chat that the phone went on with asks before it goes; one only read doesn't.
      await page.evaluate((tab) => {
        void window.app.closeTab(Number(tab));
      }, id);
      const gone = () =>
        ![...document.querySelectorAll("#doc-tabs .doc-name")].some(
          (name) => name.textContent === "Langer Chat",
        );
      await page.waitForFunction(
        () =>
          document.querySelector("#alert[open]") ||
          ![...document.querySelectorAll("#doc-tabs .doc-name")].some(
            (name) => name.textContent === "Langer Chat",
          ),
        null,
        { timeout: 10_000 },
      );
      if (await page.$("#alert[open]")) {
        await page.click('#alert button[data-answer="1"]');
      }
      await page.waitForFunction(gone, null, { timeout: 10_000 });
    }
    rmSync(folder, { recursive: true, force: true });
  }
}
