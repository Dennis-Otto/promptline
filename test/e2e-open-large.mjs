// A project of thousands of paths opened as a user opens one: the canvas draws it in
// parts, and the window answers between them, a click, the wheel, a step and Select All on
// the way, before the panels show it, once and whole. test/e2e.mjs runs these steps with
// its own helpers. The project is synthetic, made from numbers here.
import { rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { packProject } from "../src/shared/document/file.ts";
import { createDocument } from "../src/shared/document/model.ts";
import { decodePng } from "../src/shared/png.ts";

/** How many parts lie on each of the plates, and how many plates. */
const [ACROSS, DOWN, PLATES] = [50, 40, 3];
const PARTS = ACROSS * DOWN * PLATES;

/**
 * Where the first part lies, below all others, and where a step moves it: so far from them
 * that a click finds it alone in a small window too, as that of the CI, where the rows of
 * the others lie two pixels apart.
 */
const ALONE = [20, 400];
const MOVED = [300, 400];

/** Generous limits in ms, for a machine that runs other tests at the same time. */
const LIMIT = 60_000;

/**
 * A project of parts with rounded corners in rows on three plates, each with path data of
 * its own and of `seed`, as CanvasKit keeps a path that it read once.
 */
function project(seed) {
  const base = createDocument({ width: 600, height: 440 });
  const parts = Array.from({ length: PARTS }, (_, at) => {
    const plate = Math.floor(at / (ACROSS * DOWN));
    const own = at % (ACROSS * DOWN);
    const wide = 6 + ((at * 7 + seed * 13) % 300) / 100;
    return {
      id: `part-${at + 1}`,
      kind: "path",
      name: `Part ${at + 1}`,
      transform: [
        1,
        0,
        0,
        1,
        ...(at === 0
          ? ALONE
          : [
              plate * 660 + 20 + (own % ACROSS) * 11,
              15 + Math.floor(own / ACROSS) * 6.8,
            ]),
      ],
      style: { fill: null, stroke: "#e03131", strokeWidth: 0.1 },
      process: null,
      d: `M1 0 L${wide} 0 A1 1 0 0 1 ${wide + 1} 1 L${wide + 1} 4.${at % 10} A1 1 0 0 1 ${wide} 5.${at % 10} L1 5.${at % 10} A1 1 0 0 1 0 4.${at % 10} L0 1 A1 1 0 0 1 1 0 Z`,
    };
  });
  return packProject(
    {
      ...base,
      plates: PLATES,
      layers: [
        {
          ...base.layers[0],
          process: "cut",
          objects: parts.map(({ id }) => id),
        },
      ],
      objects: Object.fromEntries(parts.map((part) => [part.id, part])),
    },
    "0.0.0",
  );
}

/** What the canvas says of its drawing at each part, from now on, with what the bar of the plates showed. */
const watch = (page) =>
  page.evaluate(() => {
    const canvas = document.querySelector("#canvas");
    const seen = [];
    globalThis.openWatch?.disconnect();
    globalThis.openSeen = seen;
    globalThis.openWatch = new MutationObserver(() => {
      seen.push({
        objects: Number(canvas.dataset.objects),
        coming: "coming" in canvas.dataset,
        plates: document.querySelectorAll("#plate-bar .plate").length,
      });
    });
    globalThis.openWatch.observe(canvas, {
      attributes: true,
      attributeFilter: ["data-objects", "data-coming"],
    });
  });

/** Waits until the canvas drew some of the project, but not all. */
const drawnInPart = (page) =>
  page.waitForFunction(
    (all) => {
      const { objects, coming } = globalThis.openSeen.at(-1) ?? {};
      return coming && objects > 0 && objects < all;
    },
    PARTS,
    { timeout: LIMIT, polling: 5 },
  );

/** Waits until the window shows all of a project, its panels too. */
const settled = (page, count) =>
  page
    .waitForFunction(
      (count) => {
        const { dataset } = document.querySelector("#canvas");
        return Number(dataset.objects) === count && !("coming" in dataset);
      },
      count,
      { timeout: LIMIT, polling: 20 },
    )
    .catch(async (error) => {
      const { objects, coming, picture } = await page.$eval(
        "#canvas",
        ({ dataset }) => ({ ...dataset }),
      );
      throw new Error(
        `The canvas shows ${objects} of ${count} objects${coming === undefined ? "" : ", and more to come"} (${picture}).`,
        { cause: error },
      );
    });

/** Where a part lies on the screen now, in the middle of its left edge, by its place on the artboard. */
const placeOf = (page, x, y) =>
  page.evaluate(
    ([x, y]) => {
      const canvas = document.querySelector("#canvas");
      const [scale, left, top] = canvas.dataset.view.split(",").map(Number);
      const box = canvas.getBoundingClientRect();
      return [box.left + x * scale + left, box.top + y * scale + top];
    },
    [x, y],
  );

export async function openLargeSteps(
  page,
  app,
  { expect, mcpClient, callTool },
) {
  const folder = await app.evaluate(() =>
    process.getBuiltinModule("node:os").tmpdir(),
  );
  const files = [];
  const open = async (seed) => {
    const file = path.join(folder, `Large ${seed}.promptline`);
    writeFileSync(file, project(seed));
    files.push(file);
    await app.evaluate(({ dialog }, chosen) => {
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [chosen],
      });
    }, file);
    await watch(page);
    const opened = page.evaluate(() => window.app.project("open"));
    return async () => {
      expect(await opened, `Large ${seed} didn't open.`);
    };
  };
  const before = await page.evaluate(() => window.app.tabs());
  await page.click('[data-panel="chat"]');
  // The page at a sixth of its speed, so that the steps on the way find a project that
  // still comes on a fast machine too.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 6 });
  try {
    // Untouched: more with each part, the plates and the check once all is there.
    let opened = await open(1);
    await settled(page, PARTS);
    await opened();
    const seen = await page.evaluate(() => globalThis.openSeen);
    const parts = seen.filter(({ objects }) => objects > 0);
    expect(
      parts[0].objects < PARTS && parts[0].coming,
      `The large project showed first with ${JSON.stringify(parts[0])}.`,
    );
    expect(
      parts.every(
        ({ objects }, at) => at === 0 || objects >= parts[at - 1].objects,
      ),
      `The parts of the large project counted ${JSON.stringify(parts.map(({ objects }) => objects))}.`,
    );
    expect(
      parts.every(({ coming, plates }) => plates === (coming ? 0 : PLATES)),
      `The plates of the large project came with ${JSON.stringify(parts)}.`,
    );
    const words = await page.$$eval("#plate-bar .plate span", (spans) =>
      spans.map((span) => span.textContent),
    );
    expect(
      words.length === PLATES &&
        words.every((each) => each.startsWith(`${ACROSS * DOWN} parts`)),
      `The plates of the large project say ${JSON.stringify(words)}.`,
    );
    await page.waitForFunction(
      () => !("checking" in document.querySelector("#check").dataset),
      null,
      { timeout: LIMIT },
    );
    // The parts together are the drawing: drawn anew as a whole, as after the grid went
    // and came back, the canvas shows the same.
    const box = await page.$eval("#canvas", (canvas) => {
      const { left, top, width, height } = canvas.getBoundingClientRect();
      return {
        x: left + 120,
        y: top + 120,
        width: width - 520,
        height: height - 240,
      };
    });
    const looks = () => page.screenshot({ clip: box });
    const inParts = await looks();
    await page.click("#toggle-grid");
    await page.click("#toggle-grid");
    await page.mouse.move(0, 0);
    const [one, another] = [inParts, await looks()].map((png) =>
      decodePng(png),
    );
    let other = 0;
    for (let at = 0; at < one.rgba.length; at += 4) {
      const apart = [0, 1, 2].some(
        (part) => Math.abs(one.rgba[at + part] - another.rgba[at + part]) > 16,
      );
      other += apart ? 4 / one.rgba.length : 0;
    }
    expect(
      other < 0.001,
      `${other * 100} % of the pixels of the large project differ drawn in parts.`,
    );

    // On the way: a click selects a part, the wheel moves the view, a step moves the part,
    // and Select All takes every one, while the drawing goes on.
    opened = await open(2);
    await drawnInPart(page);
    const [x, y] = [ALONE[0], ALONE[1] + 2];
    await page.mouse.click(...(await placeOf(page, x, y)));
    await page.waitForFunction(
      () => document.querySelector("#canvas").dataset.selected !== "",
      null,
      { timeout: LIMIT, polling: 5 },
    );
    const clicked = await page.$eval("#canvas", ({ dataset }) => ({
      selected: dataset.selected,
      objects: Number(dataset.objects),
    }));
    expect(
      clicked.selected === "part-1",
      `A click on the project that opens selected ${JSON.stringify(clicked)}.`,
    );
    // Up, as the lower edge of a small window lies below the status bar.
    await page.mouse.wheel(0, 120);
    const refused = await page.evaluate(
      ([id, x, y]) =>
        window.app.edit("Move a part", [
          {
            type: "update-object",
            id,
            patch: { transform: [1, 0, 0, 1, x, y] },
          },
        ]),
      [clicked.selected, ...MOVED],
    );
    expect(!refused, `The step on the way was refused: ${refused}`);
    await page.locator("#canvas").focus();
    await page.keyboard.press("ControlOrMeta+A");
    await page.waitForFunction(
      (all) =>
        document.querySelector("#canvas").dataset.selected.split(" ").length ===
        all,
      PARTS,
      { timeout: LIMIT },
    );
    await settled(page, PARTS);
    await opened();
    await page.keyboard.press("Escape");
    // The part lies where the step put it, on the canvas too.
    await page.mouse.click(...(await placeOf(page, MOVED[0], MOVED[1] + 2)));
    await page.waitForFunction(
      (id) => document.querySelector("#canvas").dataset.selected === id,
      clicked.selected,
      { timeout: LIMIT },
    );

    // Another tab chosen on the way, and the project again: whole at once.
    opened = await open(3);
    await drawnInPart(page);
    await opened();
    const tabs = await page.evaluate(() => window.app.tabs());
    await page.evaluate((id) => window.app.selectTab(id), before.active);
    await page.waitForFunction(
      (all) => {
        const { dataset } = document.querySelector("#canvas");
        return Number(dataset.objects) !== all && !("coming" in dataset);
      },
      PARTS,
      { timeout: LIMIT },
    );
    await page.evaluate((id) => window.app.selectTab(id), tabs.active);
    await settled(page, PARTS);
    expect(
      (await page.locator("#plate-bar .plate").count()) === PLATES,
      "The plates of the project chosen again are missing.",
    );

    // An agent that asks for the project right as it opens gets all of it.
    const client = await mcpClient(page, "Large project");
    try {
      opened = await open(4);
      await drawnInPart(page);
      const check = await callTool(client, "check_document", {});
      expect(check, "The check on the way answered nothing.");
      const preview = await callTool(client, "render_preview", {});
      expect(
        preview.content.some((each) => each.type === "image"),
        "The preview on the way shows no picture.",
      );
      await settled(page, PARTS);
      await opened();
    } finally {
      await client.close();
    }
  } finally {
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
    await cdp.detach();
    await page.evaluate(() => globalThis.openWatch?.disconnect());
    // The tabs go again, one with the step of above without saving it.
    for (const tab of (await page.evaluate(() => window.app.tabs())).tabs) {
      if (!before.tabs.some(({ id }) => id === tab.id)) {
        const closed = page.evaluate((id) => window.app.closeTab(id), tab.id);
        if (tab.dirty) {
          await page.waitForSelector("#alert[open]", { timeout: LIMIT });
          await page.click('#alert button[data-answer="1"]');
        }
        await closed;
      }
    }
    await page.evaluate((id) => window.app.selectTab(id), before.active);
    for (const file of files) {
      rmSync(file, { force: true });
    }
  }
}
