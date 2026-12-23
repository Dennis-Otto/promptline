// The C1 in the walk: its mat and its tools, and the scans that it and the O1 start.
// Stand-ins answer for them. test/e2e.mjs walks them.

import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { unzipSync } from "fflate";
import { callTool, connected, expect, mcpClient } from "./e2e-help.mjs";
import { sayYes } from "./e2e-question.mjs";
import { removeFolder } from "./remove-folder.mjs";

/**
 * The scan of the C1 under the drawing: a zone of what is free, a cut around the print, and a sticker sheet on the mat.
 */
export async function matSteps(page, app) {
  const { url } = await page.evaluate(() => window.app.mcpClients());
  // With a scan of the C1 under the drawing and the C1 paired, as the main process
  // says it, Find free area makes the zone what of the card on the mat is still blank:
  // without the hole of an earlier cut and a word printed on it, a margin taken off.
  // The C1 has no part in it; undo takes the steps back.
  const c1Unpaired = await page.evaluate(() => window.app.cutter.status());
  const cutterStatus = (status) =>
    app.evaluate(({ ipcMain }, status) => {
      ipcMain.removeHandler("cutter-status");
      ipcMain.handle("cutter-status", () => status);
    }, status);
  await cutterStatus({
    paired: true,
    ip: "192.0.2.30",
    name: "xTool C1",
    serial: null,
    busy: false,
  });
  const bedBefore = await page.evaluate(
    async () => (await window.app.document()).bed ?? null,
  );
  // A scan of 200 × 160 mm at 2 pixels per mm: the lavender mat with its grid each
  // inch, a card from 20 to 180 mm across and 20 to 140 mm down, a hole from 30 to
  // 60 mm, and a word printed dark from 100 to 120 mm across, 40 to 50 mm down.
  const scanSrc = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 400;
    canvas.height = 320;
    const context = canvas.getContext("2d");
    const fill = (colour, x, y, width, height) => {
      context.fillStyle = colour;
      context.fillRect(x, y, width, height);
    };
    fill("rgb(140,140,170)", 0, 0, 400, 320);
    for (let mm = 25.4; mm < 200; mm += 25.4) {
      fill("rgb(200,200,215)", Math.round(mm * 2), 0, 1, 320);
      fill("rgb(200,200,215)", 0, Math.round(mm * 2), 400, 1);
    }
    fill("rgb(220,215,195)", 40, 40, 320, 240);
    fill("rgb(140,140,170)", 60, 60, 60, 60);
    fill("rgb(30,30,30)", 200, 80, 40, 20);
    return canvas.toDataURL("image/png");
  });
  await page.evaluate(
    (src) =>
      window.app.edit("Probe scan", [
        {
          type: "set-bed",
          bed: {
            shown: true,
            kept: false,
            photo: {
              src,
              x: 0,
              y: 0,
              width: 200,
              height: 160,
              taken: "2026-12-06T08:00:00.000Z",
              camera: "scan",
              thickness: 0,
            },
          },
        },
      ]),
    scanSrc,
  );
  await page.click('[data-command="laser"]');
  await page.waitForSelector(
    '#laser-sheet[open] [data-laser="use:c1"]:not([disabled])',
    { timeout: 15_000 },
  );
  await page.click('#laser-sheet [data-laser="use:c1"]');
  await page.waitForSelector(
    '#laser-sheet [data-laser="free"]:not([disabled])',
    { timeout: 15_000 },
  );
  await page.click('#laser-sheet [data-laser="free"]');
  await page.waitForFunction(
    () =>
      document
        .querySelector('#laser-sheet [role="status"]')
        ?.textContent.includes("cm² of the sheet are free"),
    null,
    { timeout: 15_000 },
  );
  // Whether a point lies in the zone, by the rule of even and odd.
  const inZone = (zone, [x, y]) =>
    zone.filter((loop) => {
      let crossed = false;
      for (let i = 0, j = loop.length - 1; i < loop.length; j = i, i += 1) {
        const [[xi, yi], [xj, yj]] = [loop[i], loop[j]];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
          crossed = !crossed;
        }
      }
      return crossed;
    }).length %
      2 ===
    1;
  const freeZone = await page.evaluate(
    async () => (await window.app.document()).bed?.zone ?? [],
  );
  expect(
    inZone(freeZone, [100, 120]) &&
      !inZone(freeZone, [110, 45]) &&
      !inZone(freeZone, [45, 45]) &&
      !inZone(freeZone, [10, 10]),
    `Find free area made the zone ${JSON.stringify(freeZone)}.`,
  );
  await page.click('#laser-sheet [data-laser="close"]');
  for (let step = 0; step < 3; step += 1) {
    await page.evaluate(() => window.app.undo());
  }
  const bedAfter = await page.evaluate(
    async () => (await window.app.document()).bed ?? null,
  );
  expect(
    JSON.stringify(bedAfter) === JSON.stringify(bedBefore),
    `Undo left the bed ${JSON.stringify(bedAfter)?.slice(0, 200)}.`,
  );

  // Cut around print: with a sheet printed with two squares under the drawing, cut_scan
  // without fetching draws a line around each on a layer that cuts, as one step. The
  // button of the sheet of the C1 says what its call drew; there the main process
  // answers for the C1, which the test never reaches.
  const printedBefore = await page.evaluate(() => window.app.document());
  // A scan of 120 × 100 mm at 4 pixels per mm: the mat with its grid, white paper from
  // 10 to 110 mm across and 10 to 90 mm down, a black square at 25 mm and a red one at
  // 60 mm across, both 10 mm wide.
  const printSrc = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 480;
    canvas.height = 400;
    const context = canvas.getContext("2d");
    const fill = (colour, x, y, width, height) => {
      context.fillStyle = colour;
      context.fillRect(x * 4, y * 4, width * 4, height * 4);
    };
    fill("rgb(140,140,170)", 0, 0, 120, 100);
    for (let mm = 25.4; mm < 120; mm += 25.4) {
      fill("rgb(200,200,215)", mm - 0.25, 0, 0.5, 100);
      fill("rgb(200,200,215)", 0, mm - 0.25, 120, 0.5);
    }
    fill("rgb(245,245,240)", 10, 10, 100, 80);
    fill("rgb(20,20,20)", 25, 25, 10, 10);
    fill("rgb(220,40,40)", 60, 40, 10, 10);
    return canvas.toDataURL("image/png");
  });
  await page.evaluate(
    (src) =>
      window.app.edit("Probe print", [
        {
          type: "set-bed",
          bed: {
            shown: true,
            kept: false,
            photo: {
              src,
              x: 0,
              y: 0,
              width: 120,
              height: 100,
              taken: "2026-12-06T09:00:00.000Z",
              camera: "scan",
              thickness: 0,
            },
          },
        },
      ]),
    printSrc,
  );
  if (url !== null) {
    const printer = await page.evaluate(() =>
      window.app.allowMcpClient("Probe print"),
    );
    const cutClient = await connected(url, printer.token, "e2e-cut");
    const cutResult = await cutClient.callTool({
      name: "cut_scan",
      arguments: { fetch: false },
    });
    await cutClient.close();
    await page.evaluate(
      (id) => window.app.revokeMcpClient(id),
      printer.client.id,
    );
    expect(!cutResult.isError, `cut_scan failed: ${JSON.stringify(cutResult)}`);
    const made = JSON.parse(
      cutResult.content.find((each) => each.type === "text")?.text ?? "{}",
    );
    const cutDocument = await page.evaluate(() => window.app.document());
    const cutLayer = cutDocument.layers.find((layer) =>
      layer.objects.includes(made.lines?.[0]),
    );
    expect(
      made.lines?.length === 2 &&
        cutLayer?.process === "cut" &&
        cutDocument.groups?.[made.group]?.name === "Scan cut 1",
      `cut_scan drew ${JSON.stringify(made)} on ${JSON.stringify(cutLayer)}.`,
    );
    await page.evaluate(() => window.app.undo());
  }
  await app.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler("cutter-cut");
    ipcMain.handle("cutter-cut", () => ({
      ok: true,
      value: {
        width: 120,
        height: 100,
        taken: "2026-12-06T09:00:00.000Z",
        shapes: 2,
      },
    }));
  });
  await page.click('[data-command="laser"]');
  await page.waitForSelector(
    '#laser-sheet[open] [data-laser="use:c1"]:not([disabled])',
    { timeout: 15_000 },
  );
  await page.click('#laser-sheet [data-laser="use:c1"]');
  await page.waitForSelector(
    '#laser-sheet [data-laser="cut-scan"]:not([disabled])',
    { timeout: 15_000 },
  );
  await page.click('#laser-sheet [data-laser="cut-scan"]');
  await page.waitForFunction(
    () =>
      document
        .querySelector('#laser-sheet [role="status"]')
        ?.textContent.includes("2 cut lines around the print"),
    null,
    { timeout: 15_000 },
  );
  await page.click('#laser-sheet [data-laser="close"]');
  // What the steps changed: the bed, the layers, the objects and the artboard.
  const changedOf = (document) =>
    JSON.stringify({
      bed: document.bed ?? null,
      layers: document.layers.map((layer) => [layer.id, layer.process]),
      objects: Object.keys(document.objects).sort(),
      artboard: document.artboard,
    });
  const printedState = changedOf(printedBefore);
  for (let step = 0; step < 5; step += 1) {
    if (
      changedOf(await page.evaluate(() => window.app.document())) ===
      printedState
    ) {
      break;
    }
    await page.evaluate(() => window.app.undo());
  }
  const printedAfter = changedOf(
    await page.evaluate(() => window.app.document()),
  );
  expect(
    printedAfter === printedState,
    `Undo didn't take the print and its cut back: ${printedAfter.slice(0, 300)} is not ${printedState.slice(0, 300)}.`,
  );
  await cutterStatus(c1Unpaired);

  // A sticker sheet on the mat of the C1: its sheet starts cut through with a peel tab
  // and holds each German label on one line, the peel help closed for a kiss-cut
  // sheet. Filled, each sticker is a group, the kiss cuts lie on a layer below the cuts
  // through, and the sheet starts with that choice the next time. Undo takes it back.
  // Add peel tabs, and the chat's sheet with a peel border that the window computes,
  // do the same.
  const stickerBefore = await page.evaluate(() => window.app.document());
  const stickerPanel = await page.$eval(
    '.segmented [aria-selected="true"]',
    (tab) => tab.dataset.panel,
  );
  await page.evaluate(() => window.app.setSettings({ language: "de" }));
  await page.waitForFunction(() => document.documentElement.lang === "de");
  await page.evaluate(
    (index) =>
      window.app.edit("Probe sticker", [
        {
          type: "set-artboard",
          artboard: { width: 304.8, height: 304.8, machine: "c1" },
        },
        {
          type: "add-object",
          layer: "layer-1",
          index,
          object: {
            id: "Probe",
            kind: "ellipse",
            name: "Probe",
            transform: [1, 0, 0, 1, 60, 60],
            style: { fill: null, stroke: "#e03131", strokeWidth: 0.1 },
            process: null,
            radiusX: 12,
            radiusY: 12,
          },
        },
      ]),
    stickerBefore.layers.find((layer) => layer.id === "layer-1").objects.length,
  );
  await page.click('[data-panel="layers"]');
  await page.click('#layers .node[data-object="Probe"]');
  await page.click('[data-panel="inspector"]');
  await page.click('#panel-inspector [data-act="sticker-sheet"]');
  await page.waitForSelector("#sticker-sheet[open]");
  const stickerForm = await page.evaluate(() => {
    const form = document.querySelector("#sticker-sheet-form");
    const sheet = form.getBoundingClientRect();
    const peel = form.querySelector('select[name="peel"]');
    return {
      cut: form.querySelector('select[name="cut"]').value,
      peel: peel.value,
      open: !peel.disabled,
      custom: form.querySelector('[data-part="custom"]').hidden,
      crowded: [
        ...document.querySelectorAll(
          "#sticker-sheet button, #sticker-sheet label > span:first-child, #sticker-sheet select",
        ),
      ]
        .filter(
          (element) =>
            (element.tagName !== "SELECT" &&
              element.getClientRects().length > 1) ||
            element.scrollWidth > element.clientWidth + 1 ||
            element.getBoundingClientRect().right > sheet.right + 1,
        )
        .map((element) => element.textContent),
    };
  });
  expect(
    stickerForm.cut === "through" &&
      stickerForm.peel === "tab" &&
      stickerForm.open &&
      stickerForm.custom &&
      stickerForm.crowded.length === 0,
    `The sheet of a sticker sheet starts as ${JSON.stringify(stickerForm)}.`,
  );
  await page.selectOption('#sticker-sheet-form select[name="cut"]', "kiss");
  expect(
    await page.$eval(
      '#sticker-sheet-form select[name="peel"]',
      (select) => select.disabled,
    ),
    "The peel help stays open for a sheet that is kiss cut.",
  );
  await page.selectOption('#sticker-sheet-form select[name="cut"]', "through");
  await page.selectOption('#sticker-sheet-form select[name="size"]', "a5");
  await page.click('#sticker-sheet-form button[type="submit"]');
  await page.waitForSelector("#sticker-sheet[open]", { state: "detached" });
  const sheetDocument = await page.evaluate(() => window.app.document());
  const kissAt = sheetDocument.layers.findIndex(
    (layer) => layer.cutMode === "kiss",
  );
  const throughAt = sheetDocument.layers.findIndex(
    (layer) => layer.cutMode === "through",
  );
  const stickerCount = Object.values(sheetDocument.groups ?? {}).filter(
    (group) => /^Sticker \d+$/.test(group.name),
  ).length;
  expect(
    kissAt >= 0 &&
      kissAt < throughAt &&
      sheetDocument.layers[kissAt].name === "Halbschnitt" &&
      sheetDocument.layers[kissAt].objects.length === stickerCount &&
      stickerCount > 10 &&
      sheetDocument.objects.Probe === undefined,
    `The sticker sheet made ${stickerCount} stickers on ${JSON.stringify(sheetDocument.layers.map((layer) => [layer.name, layer.cutMode, layer.objects.length]))}.`,
  );
  // The next sheet starts with A5.
  await page.click('#panel-inspector [data-act="sticker-sheet"]');
  await page.waitForSelector("#sticker-sheet[open]");
  expect(
    (await page.inputValue('#sticker-sheet-form select[name="size"]')) === "a5",
    "The sticker sheet forgot the size chosen last.",
  );
  await page.click('#sticker-sheet-form [data-sticker-sheet="cancel"]');
  await page.waitForSelector("#sticker-sheet[open]", { state: "detached" });
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    async () => Boolean((await window.app.document()).objects.Probe),
    null,
    { timeout: 5_000 },
  );
  await page.click('[data-panel="layers"]');
  await page.click('#layers .node[data-object="Probe"]');
  await page.click('[data-panel="inspector"]');
  await page.click('#panel-inspector [data-act="peel-tabs"]');
  await page.waitForFunction(
    async () =>
      (await window.app.document()).layers.some(
        (layer) => layer.cutMode === "kiss" && layer.objects.length === 1,
      ),
    null,
    { timeout: 5_000 },
  );
  await page.evaluate(() => window.app.undo());
  if (url !== null) {
    const stickerAgent = await page.evaluate(() =>
      window.app.allowMcpClient("Probe sticker"),
    );
    const stickerClient = await connected(
      url,
      stickerAgent.token,
      "e2e-sticker",
    );
    const sheetResult = await stickerClient.callTool({
      name: "add_sticker_sheet",
      arguments: { ids: ["Probe"], size: "a5", peel: "border", marks: false },
    });
    await stickerClient.close();
    await page.evaluate(
      (id) => window.app.revokeMcpClient(id),
      stickerAgent.client.id,
    );
    const bordered = await page.evaluate(() => window.app.document());
    const borders = Object.values(bordered.objects).filter((object) =>
      object.name.endsWith("peel border"),
    );
    expect(
      !sheetResult.isError && borders.length > 10,
      `add_sticker_sheet with a peel border made ${borders.length}: ${JSON.stringify(sheetResult).slice(0, 300)}.`,
    );
    await page.evaluate(() => window.app.undo());
  }
  await page.evaluate(() => window.app.undo());
  await page.click(`[data-panel="${stickerPanel}"]`);
  await page.evaluate(() => window.app.setSettings({ language: "en" }));
  await page.waitForFunction(() => document.documentElement.lang === "en");
  const stickerAfter = changedOf(
    await page.evaluate(() => window.app.document()),
  );
  expect(
    stickerAfter === changedOf(stickerBefore),
    `Undo didn't take the sticker sheet back: ${stickerAfter.slice(0, 300)}.`,
  );
}

/**
 * Promptline starts a scan of the O1's board and of the C1's mat itself, on stand-ins
 * that answer as the devices answered xTool Studio in its logs (PROMPTLINE_O1_STAND_IN
 * and PROMPTLINE_C1_STAND_IN): from the window, by Start scan in each device's sheet,
 * and from the chat, by fetch_o1_scan and fetch_c1_scan with start. A window of the
 * app's own asks first, the canvas shows each step, and the scan lies under the drawing
 * with the card found, one step that undo takes back. An open lid, a board for
 * textiles, a busy device and no mat say why, and nothing starts. No device is reached.
 */
export async function startScanSteps(page, app) {
  const client = await mcpClient(page, "e2e-start-scans");
  if (!client) {
    return;
  }
  const done = async () =>
    (await page.evaluate(() => window.app.history())).done.length;
  const before = await done();
  const beforeJson = JSON.stringify(
    await page.evaluate(() => window.app.document()),
  );
  const standIns = (o1, c1) =>
    app.evaluate(
      (_, [o1, c1]) => {
        process.env.PROMPTLINE_O1_STAND_IN = o1;
        process.env.PROMPTLINE_C1_STAND_IN = c1;
      },
      [o1, c1],
    );
  // The steps of the C1 before answer its status for the window themselves; here it
  // is the stand-in's, paired, until the steps after get the earlier answer back.
  const c1Before = await page.evaluate(() => window.app.cutter.status());
  const cutterStatus = (status) =>
    app.evaluate(({ ipcMain }, status) => {
      ipcMain.removeHandler("cutter-status");
      ipcMain.handle("cutter-status", () => status);
    }, status);
  await cutterStatus({
    paired: true,
    ip: "192.0.2.30",
    name: "xTool C1",
    serial: "STAND-IN-C1",
    busy: false,
  });
  const status = () =>
    page.evaluate(
      () =>
        document.querySelector('#laser-sheet [role="status"]')?.textContent ??
        "",
    );
  const said = (pattern) =>
    page
      .waitForFunction(
        (source) =>
          new RegExp(source).test(
            document.querySelector('#laser-sheet [role="status"]')
              ?.textContent ?? "",
          ),
        pattern.source,
        { timeout: 90_000 },
      )
      .catch(() => {});
  // Each step that the canvas shows of a scan, as it shows it.
  await page.evaluate(() => {
    window.scanStepsShown = [];
    new MutationObserver(() => {
      const shown = document.querySelector(
        "#scan-look:not([hidden]) .title",
      )?.textContent;
      if (shown && window.scanStepsShown.at(-1) !== shown) {
        window.scanStepsShown.push(shown);
      }
    }).observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
    });
  });
  const stepsShown = () =>
    page.evaluate(() => window.scanStepsShown.splice(0).join(" | "));
  const scanLookHidden = () =>
    page.evaluate(() => document.querySelector("#scan-look")?.hidden ?? true);
  // The question in the app's own window, answered by its default button or Escape.
  const answered = async (start, yes) => {
    const opened = app.waitForEvent("window", { timeout: 30_000 });
    const started = start();
    const question = await opened;
    await question.waitForFunction(
      () => document.activeElement?.matches("#confirm button.default"),
      null,
      { timeout: 15_000 },
    );
    const asked = await question.evaluate(() => document.body.textContent);
    await (yes ? sayYes(question) : question.keyboard.press("Escape")).catch(
      (error) => {
        if (!question.isClosed()) {
          throw error;
        }
      },
    );
    return { asked, result: await started };
  };
  const textOf = (answer) =>
    answer.content?.find((each) => each.type === "text")?.text ?? "";
  const scanned = () =>
    page.evaluate(async () => {
      const { artboard, bed } = await window.app.document();
      const { done } = await window.app.history();
      return {
        machine: artboard.machine,
        camera: bed?.photo?.camera,
        pieces: bed?.pieces?.length,
        label: done.at(-1)?.label,
      };
    });
  try {
    // The window, the O1: its sheet's Start scan asks with the small board that lies in
    // it, and the canvas shows the steps of the scan as they come.
    await standIns("small,slow", "ready");
    await page.click('[data-command="laser"]');
    await page.waitForSelector(
      '#laser-sheet[open] [data-laser="use:o1"]:not([disabled])',
      { timeout: 15_000 },
    );
    await page.click('#laser-sheet [data-laser="use:o1"]');
    await page.waitForSelector(
      '#laser-sheet [data-laser="board-start-scan"]:not([disabled])',
      { timeout: 15_000 },
    );
    const o1Window = await answered(
      () => page.click('#laser-sheet [data-laser="board-start-scan"]'),
      true,
    );
    await said(/small board lies under|kleinen Platte liegt unter/);
    const o1Scanned = await scanned();
    const o1Steps = await stepsShown();
    expect(
      /Scan the board in the O1\?|Die Platte im O1 scannen\?/.test(
        o1Window.asked,
      ) &&
        /small board|kleine Platte/.test(o1Window.asked) &&
        o1Scanned.machine === "o1-small" &&
        o1Scanned.camera === "board" &&
        o1Scanned.pieces === 1 &&
        o1Scanned.label === "Scan the O1's board" &&
        /goes home|Ausgangsposition/.test(o1Steps) &&
        /measures how high|misst, wie hoch/.test(o1Steps) &&
        /O1 scans|O1 scannt/.test(o1Steps) &&
        (await scanLookHidden()),
      `Start scan of the O1 asked "${o1Window.asked}", showed "${o1Steps}" and gave ${JSON.stringify(o1Scanned)}; the sheet said "${await status()}".`,
    );
    await page.evaluate(() => window.app.undo());
    expect(
      (await scanned()).machine === "o1",
      "Undo didn't take back the O1's scan.",
    );
    // An open lid says so before anything is asked or moves.
    await standIns("small,lid-open", "ready");
    await page.click(
      '#laser-sheet [data-laser="board-start-scan"]:not([disabled])',
    );
    await said(/lid of the O1 is open|Deckel des O1 ist offen/);
    expect(
      /lid of the O1 is open|Deckel des O1 ist offen/.test(await status()),
      `Start scan with the O1's lid open said "${await status()}".`,
    );
    await page.click('#laser-sheet [data-laser="close"]');

    // The chat, the O1: fetch_o1_scan with start asks in the same window, here with
    // the large board, whose two strips it stitches; the canvas shows its steps too.
    await standIns("large,slow", "ready");
    const o1Agent = await answered(
      () =>
        client.callTool({
          name: "fetch_o1_scan",
          arguments: { start: true },
        }),
      true,
    );
    const o1AgentText = textOf(o1Agent.result);
    const o1AgentScanned = await scanned();
    const o1AgentSteps = await stepsShown();
    expect(
      !o1Agent.result.isError &&
        /large board|große Platte/.test(o1Agent.asked) &&
        /^The large board of the O1 \(machine o1\), 330 × 420 mm from 0, 0, scanned at/.test(
          o1AgentText,
        ) &&
        /Material found/.test(o1AgentText) &&
        o1AgentScanned.machine === "o1" &&
        o1AgentScanned.camera === "board" &&
        o1AgentScanned.label === "Scan the O1's board" &&
        /goes home|Ausgangsposition/.test(o1AgentSteps) &&
        (await scanLookHidden()),
      `fetch_o1_scan with start asked "${o1Agent.asked}", showed "${o1AgentSteps}" and answered "${o1AgentText.slice(0, 300)}" on ${JSON.stringify(o1AgentScanned)}.`,
    );
    await page.evaluate(() => window.app.undo());
    // Declined, nothing changes; refused, it says why and asks nothing.
    const steps = await done();
    const o1Declined = await answered(
      () =>
        client.callTool({
          name: "fetch_o1_scan",
          arguments: { start: true },
        }),
      false,
    );
    expect(
      JSON.parse(textOf(o1Declined.result)).scanned === false &&
        (await done()) === steps,
      `fetch_o1_scan declined answered ${textOf(o1Declined.result)}.`,
    );
    for (const [words, why] of [
      ["textile", /No board lies in the O1/],
      ["busy", /The O1 is busy/],
      ["lid-open", /lid of the O1 is open/],
    ]) {
      await standIns(words, "ready");
      const refused = await client.callTool({
        name: "fetch_o1_scan",
        arguments: { start: true },
      });
      expect(
        refused.isError && why.test(textOf(refused)),
        `fetch_o1_scan with start on an O1 "${words}" answered ${textOf(refused)}.`,
      );
    }
    // Without start, the last scan stays the O1's own, newer than Studio's none.
    await standIns("small", "ready");
    const last = await client.callTool({ name: "fetch_o1_scan" });
    expect(
      !last.isError &&
        /^The large board of the O1 \(machine o1\)/.test(textOf(last)),
      `fetch_o1_scan after the scan answered ${textOf(last).slice(0, 200)}.`,
    );
    await page.evaluate(() => window.app.undo());

    // The window, the C1: its sheet's Start scan asks, the C1 pulls the mat through,
    // and Promptline waits for the new scan.
    await page.click('[data-command="laser"]');
    await page.waitForSelector(
      '#laser-sheet[open] [data-laser="use:c1"]:not([disabled])',
      { timeout: 15_000 },
    );
    await page.click('#laser-sheet [data-laser="use:c1"]');
    await page.waitForSelector(
      '#laser-sheet [data-laser="start-scan"]:not([disabled])',
      { timeout: 15_000 },
    );
    const c1Window = await answered(
      () => page.click('#laser-sheet [data-laser="start-scan"]'),
      true,
    );
    await said(/mat lies under the drawing|Matte liegt unter der Zeichnung/);
    const c1Scanned = await scanned();
    const c1Steps = await stepsShown();
    expect(
      /Scan the mat in the C1\?|Die Matte im C1 scannen\?/.test(
        c1Window.asked,
      ) &&
        c1Scanned.camera === "scan" &&
        c1Scanned.pieces === 1 &&
        c1Scanned.label === "Scan the mat of the C1" &&
        /C1 scans|C1 scannt/.test(c1Steps) &&
        (await scanLookHidden()),
      `Start scan of the C1 asked "${c1Window.asked}", showed "${c1Steps}" and gave ${JSON.stringify(c1Scanned)}; the sheet said "${await status()}".`,
    );
    await page.evaluate(() => window.app.undo());
    await page.click('#laser-sheet [data-laser="close"]');

    // The chat, the C1: no mat and a busy C1 say why; then fetch_c1_scan with start
    // asks in the same window and lays the new scan under the drawing.
    for (const [words, why] of [
      ["unloaded", /No mat is loaded in the C1/],
      ["busy", /The C1 is busy/],
    ]) {
      await standIns("small", words);
      const refused = await client.callTool({
        name: "fetch_c1_scan",
        arguments: { start: true },
      });
      expect(
        refused.isError && why.test(textOf(refused)),
        `fetch_c1_scan with start on a C1 "${words}" answered ${textOf(refused)}.`,
      );
    }
    await standIns("small", "ready");
    const c1Agent = await answered(
      () =>
        client.callTool({
          name: "fetch_c1_scan",
          arguments: { start: true },
        }),
      true,
    );
    const c1AgentText = textOf(c1Agent.result);
    expect(
      !c1Agent.result.isError &&
        /^The mat of the C1, 304\.8 × [\d.]+ mm from 0, 0, scanned just now/.test(
          c1AgentText,
        ) &&
        (await scanned()).label === "Scan the mat of the C1",
      `fetch_c1_scan with start answered "${c1AgentText.slice(0, 300)}".`,
    );
  } finally {
    await app.evaluate(() => {
      delete process.env.PROMPTLINE_O1_STAND_IN;
      delete process.env.PROMPTLINE_C1_STAND_IN;
    });
    await cutterStatus(c1Before);
    if (
      await page.evaluate(() => document.querySelector("#laser-sheet").open)
    ) {
      await page.click('#laser-sheet [data-laser="close"]');
    }
    for (let left = 20; left > 0 && (await done()) > before; left -= 1) {
      await page.evaluate(() => window.app.undo());
    }
    await client.close();
  }
  expect(
    JSON.stringify(await page.evaluate(() => window.app.document())) ===
      beforeJson,
    "Undo didn't bring the drawing back from the scans.",
  );
}

/**
 * The tools of the C1, as the user and the chat agent go, each design opened in xTool
 * Studio by a stand-in that notes each file it would get, no save dialog shown and no
 * xTool Studio started: a card with a name in gold foil from the sheet of the window
 * and an envelope with an address in ink from the chat; a sticker whose picture bleeds;
 * a design of two colours of vinyl, each colour on a plate of its own; the same as heat
 * transfer vinyl, mirrored; and the iron-on templates of a kids' T-shirt for it, each
 * on the mat of the C1, with the guide that the chat offers as a PDF.
 */
export async function c1ToolsSteps(page, app) {
  const client = await mcpClient(page, "e2e-c1-tools");
  if (!client) {
    console.log(
      "The tools of the C1 go untested here: another Promptline holds the port of MCP.",
    );
    return;
  }
  const call = (name, input = {}) => callTool(client, name, input);
  const folder = mkdtempSync(path.join(tmpdir(), "promptline-c1-tools-"));
  const standIn = path.join(folder, "opened.txt");
  /** The files that xTool Studio got, in order. */
  const opened = () =>
    existsSync(standIn)
      ? readFileSync(standIn, "utf8").split("\n").filter(Boolean)
      : [];
  /** The next file that xTool Studio gets, unpacked: its JSON read, the rest as bytes. */
  const nextXs = async (open) => {
    const count = opened().length;
    await open();
    const until = Date.now() + 15_000;
    while (opened().length <= count && Date.now() < until) {
      await page.waitForTimeout(50);
    }
    const file = opened().at(-1);
    expect(
      opened().length === count + 1 && file?.endsWith(".xs"),
      `xTool Studio got ${JSON.stringify(opened())}.`,
    );
    const files = Object.fromEntries(
      Object.entries(unzipSync(readFileSync(file))).map(([name, data]) => [
        name,
        name.endsWith(".json")
          ? JSON.parse(Buffer.from(data).toString("utf8"))
          : data,
      ]),
    );
    const project = files["project.json"];
    const device = files[`devices/device-${project.activeDeviceId}.json`];
    const { displays } =
      files[`canvases/${project.activeCanvasId}/displays-0.json`];
    return {
      file,
      files,
      extId: device.extId,
      displays,
      types: [
        ...new Set(
          displays
            .map((display) => display.customData?.processingType)
            .filter(Boolean),
        ),
      ].sort(),
    };
  };
  const open = () => page.click('[data-command="open-in-xtool"]');
  const shown = () => page.evaluate(() => window.app.document());
  const tabs = [];
  let projects = 0;
  /** A new tab on the C1, whose project the stubbed save dialog names. */
  const newTab = async () => {
    await page.evaluate(() => window.app.project("new-tab"));
    tabs.push((await page.evaluate(() => window.app.tabs())).active);
    projects += 1;
    await app.evaluate(
      ({ dialog }, project) => {
        dialog.showSaveDialog = async () => ({
          canceled: false,
          filePath: project,
        });
      },
      path.join(folder, `C1 ${projects}.promptline`),
    );
    await call("set_artboard", { machine: "c1" });
  };
  const before = await app.evaluate(({ dialog }, standIn) => {
    globalThis.c1ToolsSave = dialog.showSaveDialog;
    const was = process.env.PROMPTLINE_XTOOL_STAND_IN ?? null;
    process.env.PROMPTLINE_XTOOL_STAND_IN = standIn;
    return was;
  }, standIn);
  try {
    // (a) A card from the + of the tools with a name in gold foil, and an envelope
    // from the chat with the address in black ink; the folds embossed on their own.
    await newTab();
    await page.click('[data-command="add"]');
    await page.click('#add-menu [data-add="card"]');
    await page.waitForSelector("#folding-sheet[open]");
    await page.fill('#folding-form input[name="width"]', "90");
    await page.fill('#folding-form input[name="height"]', "60");
    await page.fill('#folding-form input[name="text"]', "Anna");
    expect(
      (await page.inputValue('#folding-form select[name="foil"]')) === "gold" &&
        (await page.inputValue('#folding-form select[name="font"]')) ===
          "Hershey Script",
      "The sheet of a card doesn't offer the name in gold foil in Hershey Script.",
    );
    await page.click('#folding-form button[type="submit"]');
    await page.waitForSelector("#folding-sheet[open]", { state: "detached" });
    const envelope = await call("add_folding", {
      kind: "envelope",
      width: 100,
      height: 70,
      x: 10,
      y: 90,
      text: "Anna Muster\nGartenweg 1\n12345 Musterstadt",
    });
    const folded = await shown();
    const toolOf = (id) =>
      folded.layers.find((layer) => layer.objects.includes(id))?.c1;
    const name = Object.values(folded.objects).find(
      (object) => object.kind === "text" && object.text === "Anna",
    );
    expect(
      name &&
        toolOf(name.id)?.tool === "foil-line" &&
        toolOf(name.id)?.foil === "gold" &&
        toolOf(envelope.text)?.tool === "pen-line" &&
        toolOf(envelope.text)?.pen === "black",
      `The words went onto ${JSON.stringify(folded.layers.map((layer) => [layer.name, layer.c1]))}.`,
    );
    const card = await nextXs(open);
    expect(
      card.extId === "DQ003" &&
        [
          "DQ_BRUSH_LINE",
          "DQ_FINE_CUT",
          "DQ_HOT_PRESS_LINE",
          "DQ_PRESS_LINE",
        ].every((type) => card.types.includes(type)),
      `The card and the envelope opened in xTool Studio for ${card.extId} with ${JSON.stringify(card.types)}.`,
    );
    // (b) A sticker of a picture, which bleeds 1 mm beyond its cut, printed and cut.
    await newTab();
    const picture = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 240;
      canvas.height = 240;
      const context = canvas.getContext("2d");
      context.fillStyle = "#2f9e44";
      context.beginPath();
      context.arc(120, 120, 100, 0, 2 * Math.PI);
      context.fill();
      context.fillStyle = "#fab005";
      context.fillRect(80, 80, 80, 80);
      return canvas.toDataURL("image/png");
    });
    await page.evaluate(
      (src) =>
        window.app.edit("A picture for a sticker", [
          {
            type: "add-layer",
            layer: {
              id: "c1-picture",
              name: "Picture",
              visible: true,
              locked: false,
              process: "print-and-cut",
              objects: [],
            },
            index: 1,
          },
          {
            type: "add-object",
            layer: "c1-picture",
            index: 0,
            object: {
              id: "c1-badge",
              kind: "image",
              name: "Badge",
              transform: [1, 0, 0, 1, 40, 40],
              style: { fill: null, stroke: null, strokeWidth: 0 },
              process: null,
              width: 40,
              height: 40,
              src,
            },
          },
        ]),
      picture,
    );
    const sticker = await call("make_sticker", { ids: ["c1-badge"] });
    const bled = (await shown()).objects["c1-badge"];
    expect(
      JSON.stringify(sticker.bled) === '["c1-badge"]' &&
        bled.bleed > 0.9 &&
        bled.width > 41.8 &&
        bled.src !== picture,
      `The sticker's picture bled to ${JSON.stringify({ bled: sticker.bled, bleed: bled.bleed, width: bled.width })}.`,
    );
    const printed = await nextXs(() => call("open_in_xtool"));
    const bitmap = printed.displays.find((display) => display.name === "Badge");
    expect(
      printed.types.includes("INK_PRINT") &&
        printed.types.includes("DQ_FINE_CUT") &&
        bitmap?.type === "BITMAP" &&
        bitmap.width > 41.8,
      `The sticker opened with ${JSON.stringify(printed.types)}, its picture ${JSON.stringify(bitmap && { type: bitmap.type, width: bitmap.width })}.`,
    );
    // (c) A design of two colours cut in vinyl from the sheet of the window: a layer and
    // a plate for each colour, with the same marks, each a job of its own.
    await newTab();
    const shape = (id, x, fill, extra) => ({
      id,
      name: id,
      transform: [1, 0, 0, 1, x, 60],
      style: { fill, stroke: null, strokeWidth: 0 },
      process: null,
      ...extra,
    });
    await page.evaluate(
      (objects) =>
        window.app.edit(
          "A design of two colours",
          objects.map((object, index) => ({
            type: "add-object",
            layer: "layer-1",
            index,
            object,
          })),
        ),
      [
        // An L, which reads otherwise mirrored.
        shape("c1-star", 60, "#e03131", {
          kind: "path",
          d: "M 0 0 L 30 0 L 30 8 L 10 8 L 10 40 L 0 40 Z",
        }),
        shape("c1-dot", 79, "#1971c2", {
          kind: "ellipse",
          radiusX: 6,
          radiusY: 6,
          transform: [1, 0, 0, 1, 85, 85],
        }),
      ],
    );
    await page.click('[data-panel="layers"]');
    await page.click('#layers .node[data-object="c1-star"]');
    await page.click('#layers .node[data-object="c1-dot"]', {
      modifiers: ["Shift"],
    });
    await page.click('[data-panel="inspector"]');
    await page.click('#panel-inspector [data-act="vinyl"]');
    await page.waitForSelector("#vinyl-sheet[open]");
    await page.click('#vinyl-form button[type="submit"]');
    await page.waitForSelector("#vinyl-sheet[open]", { state: "detached" });
    const cut = await shown();
    const vinylLayers = cut.layers.filter((layer) =>
      layer.objects.some((id) => id === "c1-star" || id === "c1-dot"),
    );
    expect(
      cut.plates === 2 && vinylLayers.length === 2,
      `The vinyl made ${cut.plates} plate(s) and the layers ${JSON.stringify(cut.layers.map((layer) => layer.name))}.`,
    );
    const red = await nextXs(() => call("open_in_xtool", { plate: 1 }));
    const blue = await nextXs(() => call("open_in_xtool", { plate: 2 }));
    expect(
      red.displays.some((display) => display.name === "c1-star") &&
        blue.displays.some((display) => display.name === "c1-dot") &&
        !red.displays.some((display) => display.name === "c1-dot") &&
        red.types.includes("DQ_FINE_CUT"),
      `The plates of vinyl opened with ${JSON.stringify([red.displays.map((each) => each.name), blue.displays.map((each) => each.name)])}.`,
    );
    // (d) The same as heat transfer vinyl: the red layer by the select of its row, the
    // blue one by the chat, which says how it irons; each cut mirrored.
    const [redLayer, blueLayer] = vinylLayers;
    await page.click('[data-panel="layers"]');
    await page.selectOption(
      `#layers li.layer[data-layer="${redLayer.id}"] select[data-act="iron-on"]`,
      "vinyl",
    );
    const ironed = await call("update_layer", {
      id: blueLayer.id,
      ironOn: "vinyl",
    });
    expect(
      /glue side/.test(ironed.note ?? "") &&
        (await shown()).layers.filter((layer) => layer.ironOn === "vinyl")
          .length === 2,
      `The layers of vinyl iron on as ${JSON.stringify((await shown()).layers.map((layer) => [layer.name, layer.ironOn]))}, the chat noting ${ironed.note}.`,
    );
    const mirrored = await nextXs(() => call("open_in_xtool", { plate: 1 }));
    const starOf = (xs) =>
      JSON.stringify(
        xs.displays.find((display) => display.name === "c1-star")?.dPath ??
          xs.displays.find((display) => display.name === "c1-star"),
      );
    expect(
      starOf(mirrored) !== starOf(red),
      "The star of heat transfer vinyl opened in xTool Studio as drawn, not mirrored.",
    );
    // (e) The iron-on templates for a kids' T-shirt from the sheet of the window: one
    // for each colour, in the order of ironing, each on a plate of its own after the
    // design, cut on the C1 from baking paper; then the chat's, with its guide.
    await page.click('#layers .node[data-object="c1-star"]');
    await page.click('[data-panel="inspector"]');
    await page.click('#panel-inspector [data-act="iron-template"]');
    await page.waitForSelector("#iron-template-sheet[open]");
    expect(
      (await page.inputValue('#iron-template-form select[name="garment"]')) ===
        "tshirt-kids" &&
        (await page.inputValue('#iron-template-form select[name="size"]')) ===
          "122-128",
      "The sheet of the template doesn't start at a kids' T-shirt of 122-128.",
    );
    await page.selectOption(
      '#iron-template-form select[name="garment"]',
      "tote",
    );
    await page.waitForFunction(
      () =>
        !document.querySelector('#iron-template-form select[name="placement"]'),
    );
    await page.selectOption(
      '#iron-template-form select[name="garment"]',
      "tshirt-kids",
    );
    await page.waitForSelector('#iron-template-form select[name="placement"]');
    await page.click('#iron-template-form button[type="submit"]');
    await page.waitForSelector("#iron-template-sheet[open]", {
      state: "detached",
    });
    const templated = await shown();
    const templateLayer = templated.layers.at(-1);
    expect(
      templated.plates === 4 &&
        templateLayer.cutMode === "through" &&
        templateLayer.objects.length >= 6 &&
        JSON.stringify(templated.plateNames?.slice(2)) ===
          JSON.stringify(
            /^de/.test(await page.evaluate(() => document.documentElement.lang))
              ? ["Schablone 1: Rot", "Schablone 2: Blau"]
              : ["Template 1: Red", "Template 2: Blue"],
          ),
      `The templates came onto ${templated.plates} plates named ${JSON.stringify(templated.plateNames)}, ${templateLayer.objects.length} objects on ${templateLayer.name}.`,
    );
    const first = await nextXs(() => call("open_in_xtool", { plate: 3 }));
    expect(
      first.extId === "DQ003" &&
        first.types.length === 1 &&
        first.types[0] === "DQ_FINE_CUT" &&
        first.displays.length >= 3,
      `The first template opened for ${first.extId} with ${JSON.stringify(first.types)} and ${first.displays.length} object(s).`,
    );
    await page.evaluate(() => window.app.undo());
    const made = await call("add_iron_on_template", {
      garment: "tshirt-kids",
      size: "122-128",
      language: "de",
    });
    expect(
      made.machine === "c1" &&
        made.templates.length === 2 &&
        made.templates.every((template) => template.windows === 1) &&
        typeof made.guide === "string" &&
        made.guide.endsWith(".pdf") &&
        readFileSync(made.guide).subarray(0, 5).toString() === "%PDF-",
      `add_iron_on_template made ${JSON.stringify(made)}.`,
    );
    await page.click('[data-panel="chat"]');
    await page
      .locator("#messages .download", { hasText: ".pdf" })
      .last()
      .waitFor({ timeout: 10_000 });
  } finally {
    await app.evaluate(({ dialog }, was) => {
      dialog.showSaveDialog = globalThis.c1ToolsSave;
      if (was === null) {
        delete process.env.PROMPTLINE_XTOOL_STAND_IN;
      } else {
        process.env.PROMPTLINE_XTOOL_STAND_IN = was;
      }
    }, before);
    await client.close();
    for (const tab of tabs) {
      await page.evaluate((id) => {
        void window.app.closeTab(id);
      }, tab);
      await page.waitForFunction(
        (id) =>
          !document.querySelector(`#doc-tabs [data-tab="${id}"]`) ||
          document.querySelector("#alert")?.open,
        tab,
        { timeout: 15_000 },
      );
      if (await page.evaluate(() => document.querySelector("#alert")?.open)) {
        await page.click('#alert button[data-answer="1"]');
      }
      await page.waitForFunction(
        (id) => !document.querySelector(`#doc-tabs [data-tab="${id}"]`),
        tab,
        { timeout: 15_000 },
      );
    }
    await removeFolder(folder);
  }
}
