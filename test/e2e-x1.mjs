// The X1 in the walk: its sheet, the photo of its bed, the height, and what lies
// there. A stand-in answers for it. test/e2e.mjs walks them.

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  callTool,
  coloursAt,
  expect,
  mcpClient,
  menuCommand,
  pointOnPage,
  recordMenus,
  viewRests,
} from "./e2e-help.mjs";
import { sayYes } from "./e2e-question.mjs";

/**
 * The sheet of the devices with an X1: its search, the photo of the bed, the height by the red dot, a detail photo, and what is found on the bed.
 */
export async function deviceSheetSteps(page, app) {
  // The title bar names the device that the drawing is set up for, and opens the sheet
  // of the xTool devices: with no device paired, it searches the network for the X1
  // and the C1 at once.
  const deviceButton = (...names) =>
    page.waitForFunction(
      (names) =>
        names.includes(
          document.querySelector(".device-button-name")?.textContent,
        ),
      names,
      { timeout: 5_000 },
    );
  await deviceButton("xTool X1");
  await page.click('[data-command="laser"]');
  await page.waitForSelector(
    '#laser-sheet[open] [data-laser="back"]:not([disabled])',
    { timeout: 15_000 },
  );
  await page.click('#laser-sheet [data-laser="back"]');
  // That search took its three seconds and found nothing, as no test asks the network;
  // each one after it gets its answer at once.
  const discovered = (devices) =>
    app.evaluate(({ ipcMain }, devices) => {
      for (const channel of [
        "laser-discover",
        "cutter-discover",
        "printer-discover",
      ]) {
        ipcMain.removeHandler(channel);
      }
      ipcMain.handle("laser-discover", () => ({
        ok: true,
        value: devices.filter((each) => each.code === "JS001"),
      }));
      ipcMain.handle("cutter-discover", () => ({
        ok: true,
        value: devices.filter((each) => each.code === "DQ003"),
      }));
      ipcMain.handle("printer-discover", () => ({
        ok: true,
        value: devices.filter((each) => each.code === "DT002"),
      }));
    }, devices);
  await discovered([]);
  // The C1 chosen in the list sets the artboard to its mat as one step, which undo
  // takes back.
  const artboard = await page.evaluate(
    async () => (await window.app.document()).artboard,
  );
  await page.click('#laser-sheet [data-laser="use:c1"]');
  await page.waitForSelector(
    '#laser-sheet [data-laser="use:c1"][aria-current="true"] .device-used',
    { timeout: 15_000 },
  );
  const used = await page.evaluate(
    async () => (await window.app.document()).artboard,
  );
  expect(
    used.machine === "c1" && used.width === 304.8 && used.height === 304.8,
    `Choosing the C1 made the artboard ${JSON.stringify(used)}.`,
  );
  await deviceButton("xTool C1");
  await page.evaluate(() => window.app.undo());
  await deviceButton("xTool X1");
  const undone = await page.evaluate(
    async () => (await window.app.document()).artboard,
  );
  expect(
    JSON.stringify(undone) === JSON.stringify(artboard),
    `Undo left the artboard ${JSON.stringify(undone)}, not ${JSON.stringify(artboard)}.`,
  );
  // The O1 chosen in the list sets the artboard to its large board. Unpaired, it fetches
  // the last scan of its board that xTool Studio keeps, here a small board drawn for the
  // test with a white card on it: the artboard becomes the small board, the scan lies
  // under the drawing and the card is found, as one step that undo takes back.
  const printerCalls = await page.evaluate(() =>
    Object.keys(globalThis.app.printer).sort().join(),
  );
  expect(
    printerCalls ===
      "blanks,board,cut,discover,forget,jig,jigFill,pair,parts,scan,startScan,status,trace",
    `The page reaches more of the O1 than its calls: ${printerCalls}`,
  );
  await page.click('#laser-sheet [data-laser="use:o1"]');
  await page.waitForSelector(
    '#laser-sheet [data-laser="use:o1"][aria-current="true"] .device-used',
    { timeout: 15_000 },
  );
  // The O1 only prints: the cuts of the drawing go to the X1, and the button names both
  // devices of the steps.
  await deviceButton("xTool O1", "O1 → X1");
  const onO1 = await page.evaluate(
    async () => (await window.app.document()).artboard,
  );
  expect(
    onO1.machine === "o1" && onO1.width === 330 && onO1.height === 420,
    `Choosing the O1 made the artboard ${JSON.stringify(onO1)}.`,
  );
  const studio = mkdtempSync(path.join(tmpdir(), "promptline-studio-"));
  const shownBoard = path.join(
    studio,
    "DT002/diagnostic/O1/backup/board-background/small-board/UV_PRINT/02_UV_PRINT_getACBSImage/output",
  );
  mkdirSync(shownBoard, { recursive: true });
  // At 2 pixels per mm, 5 mm beyond the board's edges, the card 50 × 70 mm at 132, 26.
  const boardJpeg = await app.evaluate(({ nativeImage }) => {
    const [width, height] = [680, 264];
    const bitmap = Buffer.alloc(width * height * 4);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const [u, v] = [x / 2 - 5, y / 2 - 5];
        const board = u >= 0 && v >= 0 && u < 330 && v < 122;
        const card = u >= 132 && v >= 26 && u < 182 && v < 96;
        const grey = card ? 235 : board ? 84 : 20;
        bitmap.writeUInt32LE(
          ((255 << 24) | (grey << 16) | (grey << 8) | grey) >>> 0,
          (y * width + x) * 4,
        );
      }
    }
    return nativeImage
      .createFromBitmap(bitmap, { width, height })
      .toJPEG(95)
      .toString("base64");
  });
  writeFileSync(
    path.join(shownBoard, "1.jpeg"),
    Buffer.from(boardJpeg, "base64"),
  );
  await app.evaluate((_, folder) => {
    process.env.PROMPTLINE_STUDIO_STAND_IN = folder;
  }, studio);
  await page.click('#laser-sheet [data-laser="board-scan"]:not([disabled])');
  await page.waitForFunction(
    () =>
      document
        .querySelector('#laser-sheet [role="status"]')
        ?.textContent.includes("small board lies under the drawing"),
    null,
    { timeout: 15_000 },
  );
  const scannedBoard = await page.evaluate(async () => {
    const { artboard, bed } = await window.app.document();
    return {
      artboard,
      camera: bed?.photo?.camera,
      pieces: bed?.pieces?.length,
      said: document.querySelector('#laser-sheet [role="status"]').textContent,
    };
  });
  expect(
    scannedBoard.artboard.machine === "o1-small" &&
      scannedBoard.artboard.height === 122 &&
      scannedBoard.camera === "board" &&
      scannedBoard.pieces === 1 &&
      scannedBoard.said.includes("Found 1 piece of material"),
    `The scan of the O1's board gave ${JSON.stringify(scannedBoard)}.`,
  );
  await bedLayerSteps(app, page);
  await page.evaluate(() => window.app.undo());
  await page.evaluate(() => window.app.undo());
  await deviceButton("xTool X1");
  const beforeO1 = await page.evaluate(
    async () => (await window.app.document()).artboard,
  );
  expect(
    JSON.stringify(beforeO1) === JSON.stringify(artboard),
    `Undo left the artboard ${JSON.stringify(beforeO1)} after the O1's scan.`,
  );
  await app.evaluate(() => {
    delete process.env.PROMPTLINE_STUDIO_STAND_IN;
  });
  rmSync(studio, { recursive: true, force: true });
  await page.waitForSelector(
    '#laser-sheet[open] [data-laser="close"]:not([disabled])',
    { timeout: 15_000 },
  );
  await page.click('#laser-sheet [data-laser="close"]');
  expect(
    !(await page.evaluate(() => document.querySelector("#laser-sheet").open)),
    "The sheet of the xTool devices didn't close.",
  );
  // The menu File opens it too, as xTool Devices…, and the toolbar shows a laser.
  await menuCommand(app, "devices");
  await page.waitForSelector(
    '#laser-sheet[open] [data-laser="back"]:not([disabled])',
    { timeout: 15_000 },
  );
  await page.click('#laser-sheet [data-laser="back"]');
  await page.click('#laser-sheet [data-laser="close"]');
  // With an X1 paired, as the main process says it, the sheet shows its controls; in
  // German, whose labels are the longest, no button breaks its label onto a second
  // line or reaches past the sheet.
  const unpaired = await page.evaluate(() => window.app.laser.status());
  const laserStatus = (status) =>
    app.evaluate(({ ipcMain }, status) => {
      ipcMain.removeHandler("laser-status");
      ipcMain.handle("laser-status", () => status);
    }, status);
  await laserStatus({
    paired: true,
    ip: "192.0.2.10",
    name: "xTool X1",
    serial: null,
    busy: false,
  });
  await page.evaluate(() => window.app.setSettings({ language: "de" }));
  await page.waitForFunction(() => document.documentElement.lang === "de");
  await page.click('[data-command="laser"]');
  await page.waitForSelector(
    '#laser-sheet[open] [data-laser="capture"]:not([disabled])',
    { timeout: 15_000 },
  );
  const crowded = await page.evaluate(() => {
    const sheet = document.querySelector("#laser-form").getBoundingClientRect();
    return [...document.querySelectorAll("#laser-sheet button")]
      .filter(
        (button) =>
          button.scrollHeight > button.clientHeight + 1 ||
          button.getBoundingClientRect().right > sheet.right + 1,
      )
      .map((button) => button.textContent);
  });
  expect(
    crowded.length === 0,
    `Buttons of the sheet of the X1 break or overflow: ${crowded.join(", ")}`,
  );
  // The question before the head moves comes in a window of Promptline's own, over
  // the main one, which only that window answers (0306): it looks like the app's
  // alerts, gives its page nothing but the question, and Escape cancels; its default
  // button measures, which fails here, as no X1 is there.
  const askedToMeasure = async (answer) => {
    const opened = app.waitForEvent("window", { timeout: 15_000 });
    const measured = page.evaluate(() =>
      window.app.laser.measure([[150, 100]]),
    );
    const question = await opened;
    await question.waitForFunction(
      () => document.activeElement?.matches("#confirm button.default"),
      null,
      { timeout: 15_000 },
    );
    await app.evaluate(
      ({ BrowserWindow }) =>
        new Promise((resolve) => {
          const shown = () =>
            BrowserWindow.getAllWindows().find(
              (each) =>
                each.webContents.getURL().endsWith("/confirm.html") &&
                each.isVisible(),
            );
          const until = Date.now() + 10_000;
          const look = () =>
            shown() || Date.now() > until ? resolve() : setTimeout(look, 50);
          look();
        }),
    );
    const shape = await app.evaluate(({ BrowserWindow }) => {
      const window = BrowserWindow.getAllWindows().find((each) =>
        each.webContents.getURL().endsWith("/confirm.html"),
      );
      return {
        visible: window?.isVisible(),
        modal: window?.isModal(),
        parent: Boolean(window?.getParentWindow()),
      };
    });
    // The window takes the height of its question, which on macOS may come a moment
    // after it shows.
    const fits = await question
      .waitForFunction(
        () => document.body.scrollHeight <= innerHeight + 1,
        null,
        { timeout: 5_000 },
      )
      .then(
        () => true,
        () => false,
      );
    const look = await question.evaluate(() => ({
      title: document.querySelector("#alert-title")?.textContent,
      buttons: [...document.querySelectorAll("#confirm button")].map(
        (button) => button.textContent,
      ),
      page: typeof window.app,
      calls: Object.keys(window.confirmation).sort().join(),
      sizes: [
        document.body.scrollHeight,
        innerHeight,
        document.querySelector("#confirm")?.getBoundingClientRect().height,
      ],
    }));
    look.fits = fits;
    // The answer closes the window, which may come before the key or the click ends.
    await answer(question).catch((error) => {
      if (!question.isClosed()) {
        throw error;
      }
    });
    return { shape, look, measured: await measured };
  };
  const declinedMove = await askedToMeasure((question) =>
    question.keyboard.press("Escape"),
  );
  expect(
    declinedMove.shape.visible &&
      declinedMove.shape.modal &&
      declinedMove.shape.parent &&
      declinedMove.look.title === "Mit dem roten Punkt messen?" &&
      declinedMove.look.buttons.length === 2 &&
      declinedMove.look.buttons[1] === "Messen" &&
      declinedMove.look.page === "undefined" &&
      declinedMove.look.calls === "answer,fit,request" &&
      declinedMove.look.fits &&
      declinedMove.measured.ok === true &&
      declinedMove.measured.value === null,
    `The question before the head moves came as ${JSON.stringify(declinedMove)}`,
  );
  const allowedMove = await askedToMeasure(sayYes);
  const questionsLeft = await app.evaluate(
    ({ BrowserWindow }) =>
      new Promise((resolve) => {
        const left = () =>
          BrowserWindow.getAllWindows().filter(
            (each) =>
              !each.isDestroyed() &&
              each.webContents.getURL().endsWith("/confirm.html"),
          ).length;
        const until = Date.now() + 5_000;
        const look = () =>
          left() === 0 || Date.now() > until
            ? resolve(left())
            : setTimeout(look, 50);
        look();
      }),
  );
  expect(
    allowedMove.measured.ok === false && questionsLeft === 0,
    `Measuring after the yes gave ${JSON.stringify(allowedMove.measured)}, ${questionsLeft} questions left open`,
  );
  // The height, measured as in xTool Studio: the button, then a click on the
  // material in the picture. The main process stands in for the X1 here, with 49.31 mm
  // at the first point and a tenth more at each next one; its question before the
  // head moves is its own (0306). The thickness of the field stays the material's.
  await app.evaluate(({ ipcMain }) => {
    globalThis.measuredAt = [];
    ipcMain.removeHandler("laser-measure");
    ipcMain.handle("laser-measure", (_event, points) => {
      globalThis.measuredAt.push(points);
      const heights = points.map(([x, y], index) => ({
        x,
        y,
        height: Math.round((49.31 + index / 10) * 100) / 100,
      }));
      const sum = heights.reduce((total, { height }) => total + height, 0);
      return {
        ok: true,
        value: {
          heights,
          height: Math.round((sum / heights.length) * 100) / 100,
          straightened: false,
        },
      };
    });
  });
  const thicknessField = '#laser-sheet[open] input[name="thickness"]';
  const thicknessBefore = await page.inputValue(thicknessField);
  const measureButton = '#laser-sheet [data-laser="measure"]:not([disabled])';
  const picking = () =>
    page.evaluate(() => ({
      sheet: document.querySelector("#laser-sheet").open,
      hint: !document.querySelector("#pick-hint")?.hidden,
      canvas: document.querySelector("#canvas").dataset.measuring === "true",
    }));
  await page.click(measureButton);
  await page.waitForSelector("#pick-hint:not([hidden])");
  const choosing = await picking();
  expect(
    !choosing.sheet && choosing.hint && choosing.canvas,
    `Measure Height doesn't hand the click to the picture: ${JSON.stringify(choosing)}`,
  );
  // Escape gives the choice up; the sheet comes back as it was.
  await page.keyboard.press("Escape");
  await page.waitForSelector("#laser-sheet[open]");
  const given = await picking();
  expect(
    given.sheet && !given.hint && !given.canvas,
    `Escape doesn't give up the choice of the point: ${JSON.stringify(given)}`,
  );
  await page.click(measureButton);
  await page.waitForSelector("#pick-hint:not([hidden])");
  const picture = await page.locator("#canvas").boundingBox();
  const pictureMiddle = [
    picture.x + picture.width / 2,
    picture.y + picture.height / 2,
  ];
  await page.mouse.click(pictureMiddle[0], pictureMiddle[1]);
  const statusOf = (start) =>
    page.waitForFunction(
      (start) =>
        document
          .querySelector('#laser-sheet[open] [role="status"]')
          ?.textContent?.startsWith(start),
      start,
      { timeout: 15_000 },
    );
  await statusOf("Höhe 49,3 mm");
  const told = await page.textContent('#laser-sheet [role="status"]');
  const points = await app.evaluate(() => globalThis.measuredAt);
  const thicknessKept = await page.inputValue(thicknessField);
  expect(
    told ===
      "Höhe 49,3 mm gemessen, wie xTool Studio sie zeigt. Das nächste Foto liegt auf dieser Höhe." &&
      thicknessKept === thicknessBefore &&
      points.length === 1 &&
      points[0].length === 1 &&
      points[0][0].every(Number.isFinite),
    `Measuring at a point says ${told} for ${JSON.stringify(points)}, the thickness ${thicknessKept}, not ${thicknessBefore}`,
  );
  // Several points: each click marks its point with its number, and Enter measures
  // them all at once; the hint counts them and has its own button for it.
  await page.click(
    '#laser-sheet [data-laser="measure-points"]:not([disabled])',
  );
  await page.waitForSelector("#pick-hint:not([hidden])");
  await page.mouse.click(pictureMiddle[0] - 40, pictureMiddle[1]);
  await page.mouse.click(pictureMiddle[0] + 40, pictureMiddle[1]);
  await page.waitForSelector('#marks[data-heights="2"]');
  const chosen = await page.evaluate(() => ({
    hint: document.querySelector("#pick-hint span")?.textContent,
    go: document.querySelector("#pick-hint .pick-go")?.textContent,
    marks: [...document.querySelectorAll("#marks .height-mark.pending")].map(
      (mark) => mark.textContent,
    ),
  }));
  expect(
    chosen.hint === "2 von 9 Punkten: Klicke weitere an oder auf „Messen“." &&
      chosen.go === "Messen" &&
      chosen.marks.join() === "1,2",
    `Choosing two points shows ${JSON.stringify(chosen)}`,
  );
  await page.keyboard.press("Enter");
  await statusOf("2 Punkte gemessen");
  const toldPoints = await page.textContent('#laser-sheet [role="status"]');
  const pointsMeasured = await app.evaluate(() => globalThis.measuredAt);
  const unmarked = await page.getAttribute("#marks", "data-heights");
  expect(
    toldPoints ===
      "2 Punkte gemessen: 49,3 bis 49,4 mm, im Mittel 49,4 mm. Das nächste Foto liegt auf dieser Höhe." &&
      pointsMeasured.length === 2 &&
      pointsMeasured[1].length === 2 &&
      pointsMeasured[1][0][0] < pointsMeasured[1][1][0] &&
      unmarked === "0",
    `Measuring two points says ${toldPoints} for ${JSON.stringify(pointsMeasured)}, ${unmarked} marks left`,
  );
  // A measurement in the document, as the main process makes it a step: the sheet
  // says what photos lie at, and the canvas leaves the heights off, where they would
  // stand in the way of the drawing. The step of the measurement, chosen in the
  // history, marks each point with its height until the history goes elsewhere or
  // its panel closes. Forget drops the height as a step of its own.
  await page.evaluate(() =>
    window.app.edit("Measure the height", [
      {
        type: "set-bed",
        bed: {
          shown: true,
          kept: false,
          heights: [
            { x: 120, y: 90, height: 49.31 },
            { x: 300, y: 160, height: 49.52 },
          ],
        },
      },
    ]),
  );
  await page.waitForSelector("#laser-sheet[open] .laser-height");
  const measuredNow = await page.evaluate(() => ({
    kept: document.querySelector("#laser-sheet .laser-height span")
      ?.textContent,
    marks: document.querySelector("#marks")?.dataset.heights,
  }));
  expect(
    measuredNow.kept === "Fotos liegen auf der gemessenen Höhe von 49,4 mm." &&
      measuredNow.marks === "0",
    `A measurement of two points shows ${JSON.stringify(measuredNow)}`,
  );
  await page.click('#laser-sheet [data-laser="close"]');
  const panelBefore = await page.getAttribute(
    '[data-panel][aria-selected="true"]',
    "data-panel",
  );
  await page.click('[data-panel="history"]');
  const measuredStep = await page.evaluate(() => {
    const steps = [...document.querySelectorAll("#history .step button")];
    const button = steps.find(
      (each) => each.querySelector(".label")?.textContent === "Höhe messen",
    );
    return button ? Number(button.dataset.step) : null;
  });
  expect(
    measuredStep !== null,
    "The history shows no step that measured the height.",
  );
  await page.click(`#history [data-step="${measuredStep}"]`);
  await page.waitForSelector('#marks[data-heights="2"]');
  const marked = await page.evaluate(() =>
    [...document.querySelectorAll("#marks .height-mark")].map(
      (mark) => mark.textContent,
    ),
  );
  expect(
    marked.join("|") === "1 · 49,3 mm|2 · 49,5 mm",
    `The step of the measurement marks ${JSON.stringify(marked)}`,
  );
  // Another step chosen takes them off, and so does another panel.
  await page.click(`#history [data-step="${measuredStep - 1}"]`);
  await page.waitForSelector('#marks[data-heights="0"]');
  await page.click(`#history [data-step="${measuredStep}"]`);
  await page.waitForSelector('#marks[data-heights="2"]');
  await page.click(`[data-panel="${panelBefore}"]`);
  await page.waitForSelector('#marks[data-heights="0"]');
  await page.click('[data-command="laser"]');
  await page.click('#laser-sheet [data-laser="forget-height"]:not([disabled])');
  await page.waitForFunction(
    () => !document.querySelector("#laser-sheet .laser-height"),
  );
  const forgotten = await page.evaluate(async () => ({
    heights: (await window.app.document()).bed?.heights,
    step: (await window.app.history()).done.at(-1)?.label,
    marks: document.querySelector("#marks")?.dataset.heights,
  }));
  expect(
    forgotten.heights === undefined &&
      forgotten.step === "Forget the measured height" &&
      forgotten.marks === "0",
    `Forget left ${JSON.stringify(forgotten)}`,
  );
  await page.waitForSelector(
    '#laser-sheet[open] [data-laser="capture"]:not([disabled])',
    { timeout: 15_000 },
  );
  // A photo suggests the material that its largest piece looks like, and one click
  // takes it for the layers, as one step. The main process stands in for the X1.
  await app.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler("laser-capture");
    ipcMain.handle("laser-capture", () => ({
      ok: true,
      value: {
        pieces: [
          {
            box: { x: 10, y: 10, width: 200, height: 150 },
            area: 30_000,
            grey: 180,
            holes: 0,
          },
        ],
        loops: 1,
        area: 28_000,
        material: {
          kind: "poplar",
          material: "poplar-3",
          certainty: 0.8,
          surface: { hue: 42, chroma: 0.2, lightness: 0.72, texture: 4 },
        },
      },
    }));
  });
  await page.click('#laser-sheet [data-laser="capture"]:not([disabled])');
  await page.waitForSelector(
    '#laser-sheet .laser-suggestion [data-laser="take"]:not([disabled])',
    { timeout: 15_000 },
  );
  const suggested = await page.evaluate(() => {
    const row = document.querySelector("#laser-sheet .laser-suggestion");
    const take = row.querySelector("button");
    return {
      text: row.querySelector("span").textContent,
      wraps: take.scrollHeight > take.clientHeight + 1,
    };
  });
  expect(
    suggested.text === "Sieht aus wie Pappelsperrholz" && !suggested.wraps,
    `The photo suggests ${JSON.stringify(suggested)}`,
  );
  await page.click('#laser-sheet [data-laser="take"]');
  await page.waitForFunction(
    () =>
      !document.querySelector("#laser-sheet .laser-suggestion") &&
      document.querySelector('#laser-sheet select[name="material"]')?.value ===
        "poplar-3",
    null,
    { timeout: 15_000 },
  );
  const takenLayers = await page.evaluate(async () =>
    (await window.app.document()).layers.map((layer) => layer.laser),
  );
  expect(
    takenLayers.some((laser) => laser?.power === 55 && laser?.speed === 15),
    `Taking poplar left the layers at ${JSON.stringify(takenLayers)}`,
  );
  await page.evaluate(() => window.app.undo());
  // The photo with its height in one go: the main process stands in for the X1, as
  // if the user let the head move and the red dot found 49.31 mm on the largest piece.
  await app.evaluate(({ ipcMain }) => {
    globalThis.measuredGiven = [];
    ipcMain.removeHandler("laser-capture-measured");
    ipcMain.handle("laser-capture-measured", (_event, thickness) => {
      globalThis.measuredGiven.push(thickness);
      return {
        ok: true,
        value: {
          pieces: [
            {
              box: { x: 10, y: 10, width: 200, height: 150 },
              area: 30_000,
              grey: 180,
              holes: 0,
            },
          ],
          loops: 1,
          area: 28_000,
          material: null,
          measured: { result: "measured", at: [110, 85], height: 49.31 },
          height: 49.31,
        },
      };
    });
  });
  await page.click(
    '#laser-sheet [data-laser="capture-measured"]:not([disabled])',
  );
  await statusOf("1 Materialstück gefunden");
  const withHeight = await page.textContent('#laser-sheet [role="status"]');
  const givenThickness = await app.evaluate(() => globalThis.measuredGiven);
  const thicknessAfter = await page.inputValue(thicknessField);
  expect(
    withHeight ===
      "1 Materialstück gefunden: 280 cm² zum Platzieren. Höhe 49,3 mm gemessen, wie xTool Studio sie zeigt. Das Foto liegt jetzt auf dieser Höhe." &&
      givenThickness.length === 1 &&
      thicknessAfter === thicknessBefore,
    `The photo with its height says ${withHeight} for ${JSON.stringify(givenThickness)}, the thickness ${thicknessAfter}`,
  );
  // The detail photo of the close camera: the main process stands in for the X1, says
  // how far it is, and waits for the cancel, which ends it after the photo of the
  // moment; the sheet shows the bar and then what became of it.
  await app.evaluate(({ ipcMain }) => {
    globalThis.mosaicAsked = [];
    ipcMain.removeHandler("laser-capture-mosaic");
    ipcMain.handle("laser-capture-mosaic", async (event, thickness, area) => {
      globalThis.mosaicAsked.push([thickness, area]);
      event.sender.send("laser-mosaic-progress", 0, 2);
      event.sender.send("laser-mosaic-progress", 1, 2);
      await new Promise((resolve) => {
        globalThis.mosaicCancel = resolve;
      });
      return { ok: true, value: { result: "cancelled", done: 1, of: 2 } };
    });
    ipcMain.removeHandler("laser-cancel-mosaic");
    ipcMain.handle("laser-cancel-mosaic", () => globalThis.mosaicCancel?.());
  });
  await page.click(
    '#laser-sheet [data-laser="capture-mosaic"]:not([disabled])',
  );
  await page.waitForSelector(
    '#laser-sheet .laser-progress progress[value="1"]',
    { timeout: 15_000 },
  );
  const progressed = await page.textContent(
    "#laser-sheet .laser-progress span",
  );
  await page.click('#laser-sheet [data-laser="cancel-mosaic"]');
  await page.waitForFunction(
    () =>
      document
        .querySelector('#laser-sheet [role="status"]')
        ?.textContent?.startsWith("Nach 1 von 2 Fotos abgebrochen"),
    null,
    { timeout: 15_000 },
  );
  const mosaicAsked = await app.evaluate(() => globalThis.mosaicAsked);
  expect(
    progressed === "Detailfoto: 1 von 2 Fotos …" &&
      mosaicAsked.length === 1 &&
      mosaicAsked[0][0] === givenThickness[0],
    `The detail photo said ${progressed} for ${JSON.stringify(mosaicAsked)}`,
  );
  // Each photo lands on the canvas as it is taken: the main process sends the detail
  // photo so far as the bed's photo under the drawing. The sheet steps out of the way,
  // the bar above the canvas counts the photos, and Escape ends it after the photo of
  // the moment, when the sheet comes back and says what became of it.
  const beforeLook = await page.evaluate(() => window.app.document());
  await app.evaluate(({ ipcMain, nativeImage }, shown) => {
    globalThis.mosaicLooked = [];
    ipcMain.removeHandler("laser-capture-mosaic");
    ipcMain.handle("laser-capture-mosaic", async (event, thickness) => {
      // The first photo, 20 × 10 mm at 2 px/mm, clear where no photo lies yet.
      const pixels = Buffer.alloc(40 * 20 * 4);
      for (let at = 0; at < 40 * 20; at += 1) {
        pixels.set(at % 40 < 20 ? [40, 160, 220, 255] : [0, 0, 0, 0], at * 4);
      }
      const src = `data:image/png;base64,${nativeImage
        .createFromBitmap(pixels, { width: 40, height: 20 })
        .toPNG()
        .toString("base64")}`;
      const photo = {
        src,
        x: 100,
        y: 100,
        width: 20,
        height: 10,
        taken: new Date().toISOString(),
        camera: "near",
        thickness,
      };
      event.sender.send("laser-mosaic-progress", 0, 9);
      event.sender.send("nest-progress", {
        kind: "mosaic",
        document: { ...shown, bed: { ...shown.bed, photo } },
        done: 1,
        of: 9,
        window: true,
      });
      event.sender.send("laser-mosaic-progress", 1, 9);
      await new Promise((resolve) => {
        globalThis.mosaicCancel = resolve;
      });
      event.sender.send("nest-progress", null);
      return { ok: true, value: { result: "cancelled", done: 1, of: 9 } };
    });
    ipcMain.removeHandler("laser-cancel-mosaic");
    ipcMain.handle("laser-cancel-mosaic", () => {
      globalThis.mosaicLooked.push("cancelled");
      globalThis.mosaicCancel?.();
    });
  }, beforeLook);
  await page.click(
    '#laser-sheet [data-laser="capture-mosaic"]:not([disabled])',
  );
  await page.waitForFunction(
    () =>
      document.querySelector("#nest-look")?.hidden === false &&
      document.querySelector("#nest-look .try")?.textContent ===
        "1 von 9 Fotos",
    null,
    { timeout: 15_000 },
  );
  const growing = await page.evaluate(() => ({
    title: document.querySelector("#nest-look .title")?.textContent,
    stop: document.querySelector("#nest-look .nest-stop")?.hidden === false,
    tip: document.querySelector("#nest-look .nest-stop")?.dataset.tip,
    sheet: document.querySelector("#laser-sheet")?.open,
    photo: document.querySelector("#canvas")?.dataset.bedPhoto,
  }));
  await page.keyboard.press("Escape");
  await page.waitForFunction(
    () =>
      document.querySelector("#laser-sheet")?.open &&
      document
        .querySelector('#laser-sheet [role="status"]')
        ?.textContent?.startsWith("Nach 1 von 9 Fotos abgebrochen"),
    null,
    { timeout: 15_000 },
  );
  const afterLook = await page.evaluate(() => ({
    bar: document.querySelector("#nest-look")?.hidden,
    photo: document.querySelector("#canvas")?.dataset.bedPhoto,
  }));
  const looked = await app.evaluate(() => globalThis.mosaicLooked);
  const stillShown = await page.evaluate(() => window.app.document());
  expect(
    growing.title === "Detailfoto" &&
      growing.stop &&
      growing.tip === "Detailfoto abbrechen (Esc)" &&
      growing.sheet === false &&
      growing.photo === "true" &&
      afterLook.bar === true &&
      String(afterLook.photo) === String(beforeLook.bed?.photo !== undefined) &&
      JSON.stringify(looked) === '["cancelled"]' &&
      JSON.stringify(stillShown.bed ?? null) ===
        JSON.stringify(beforeLook.bed ?? null),
    `The detail photo grew on the canvas as ${JSON.stringify(growing)}, then ${JSON.stringify(afterLook)} after ${JSON.stringify(looked)}`,
  );
  // Pairing another device: the search leaves out the X1 that is paired already, and
  // says so where it finds nothing else.
  const pairedX1 = {
    ip: "192.0.2.10",
    name: "xTool X1",
    serial: "X",
    firmware: "",
    code: "JS001",
  };
  const newC1 = {
    ip: "192.0.2.11",
    name: "xTool C1",
    serial: "C",
    firmware: "",
    code: "DQ003",
  };
  const newO1 = {
    ip: "192.0.2.12",
    name: "xTool O1",
    serial: "O",
    firmware: "",
    code: "DT002",
  };
  await discovered([pairedX1, newC1, newO1]);
  await page.click('#laser-sheet [data-laser="add"]:not([disabled])');
  await page.waitForSelector("#laser-sheet .laser-found li", {
    timeout: 15_000,
  });
  const offered = await page.$$eval(
    "#laser-sheet .laser-found li span",
    (rows) => rows.map((row) => row.textContent),
  );
  expect(
    offered.length === 2 &&
      offered[0].includes("192.0.2.11") &&
      offered[1] === "xTool O1 · 192.0.2.12",
    `The search offers ${JSON.stringify(offered)} to pair, with the X1 paired already.`,
  );
  await discovered([pairedX1]);
  await page.click('#laser-sheet [data-laser="search"]:not([disabled])');
  await page.waitForFunction(
    () =>
      document
        .querySelector('#laser-sheet [role="status"]')
        ?.textContent.includes("schon gekoppelt"),
    null,
    { timeout: 15_000 },
  );
  expect(
    (await page.$$("#laser-sheet .laser-found li")).length === 0,
    "The search offers the paired X1 to pair again.",
  );
  // An address typed while the search runs stays as it ends, with the cursor behind it.
  await app.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler("laser-discover");
    ipcMain.handle(
      "laser-discover",
      () =>
        new Promise((resolve) => {
          globalThis.endSearch = () => resolve({ ok: true, value: [] });
        }),
    );
  });
  await page.click('#laser-sheet [data-laser="search"]:not([disabled])');
  await page.waitForSelector('#laser-sheet [data-laser="search"][disabled]');
  await page.click('#laser-sheet [name="address"]');
  await page.keyboard.type("192.0.2.");
  await app.evaluate(() => globalThis.endSearch());
  // Every search after it answers at once again.
  await discovered([]);
  await page.waitForSelector(
    '#laser-sheet [data-laser="search"]:not([disabled])',
  );
  await page.keyboard.type("20");
  const address = await page.inputValue('#laser-sheet [name="address"]');
  expect(
    address === "192.0.2.20",
    `The address typed while the search ran is "${address}".`,
  );
  await page.click('#laser-sheet [data-laser="back"]:not([disabled])');
  await page.click('#laser-sheet [data-laser="close"]');
  await laserStatus(unpaired);
  await page.evaluate(() => window.app.setSettings({ language: "en" }));
  await page.waitForFunction(() => document.documentElement.lang === "en");
}

/**
 * Cut around print where the material lies, the way the user and the chat go: on a
 * photo of the X1's bed, whose red print is the material's own, so a part over it lies
 * on the material, cut_scan draws a line around each printed shape, print at the edge
 * of the board too, and the button of the X1's sheet does the same; told of white
 * print and burns, by light and burns or the two boxes under the button, both cut
 * around the white square and leave the black print; on the O1's board that xTool Studio scanned, the
 * button of the O1's sheet fetches the scan and cuts in one step, and cut_scan from o1
 * too. The O1 and the X1 answer by stand-ins: the folder of xTool Studio's scans and
 * the X1's status. Undo takes all of it back.
 */
export async function printCutSteps(page, app) {
  const client = await mcpClient(page, "e2e-print-cut");
  if (!client) {
    return;
  }
  const call = (name, input = {}) => callTool(client, name, input);
  const before = await page.evaluate(async () => {
    const shown = await window.app.document();
    const { groups, ...rest } = shown;
    const json = JSON.stringify(
      Object.keys(groups ?? {}).length > 0 ? { ...rest, groups } : rest,
    );
    const steps = (await window.app.history()).done.length;
    await window.app.edit(
      "Empty for the print cut",
      Object.keys(shown.objects).map((id) => ({ type: "remove-object", id })),
    );
    return { json, steps };
  });
  const german =
    (await page.evaluate(() => document.documentElement.lang)) === "de";
  const status = () =>
    page.evaluate(
      () =>
        document.querySelector('#laser-sheet [role="status"]')?.textContent ??
        "",
    );
  const groups = async () =>
    Object.values(
      (await page.evaluate(() => window.app.document())).groups ?? {},
    )
      .map((group) => group.name)
      .sort();
  const unpaired = await page.evaluate(() => window.app.laser.status());
  const laserStatus = (status) =>
    app.evaluate(({ ipcMain }, status) => {
      ipcMain.removeHandler("laser-status");
      ipcMain.handle("laser-status", () => status);
    }, status);
  const studio = mkdtempSync(path.join(tmpdir(), "promptline-print-cut-"));
  try {
    // A photo of the overview camera, 200 × 150 mm at 4 pixels per mm: the honeycomb,
    // dark cells of 5 mm in light walls of 1 mm, and on it a board of poplar from 20,
    // 20, 160 × 110 mm, printed with a black square of 20 mm at 50, 50, a red bar of
    // 30 × 10 mm at 100, 50, black print over its left edge at 20, 85 and a white
    // square of 15 mm at 130, 90.
    const photoSrc = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 800;
      canvas.height = 600;
      const context = canvas.getContext("2d");
      const fill = (colour, x, y, width, height) => {
        context.fillStyle = colour;
        context.fillRect(x * 4, y * 4, width * 4, height * 4);
      };
      fill("rgb(225,225,225)", 0, 0, 200, 150);
      for (let x = 1; x < 200; x += 6) {
        for (let y = 1; y < 150; y += 6) {
          fill("rgb(35,35,35)", x, y, 5, 5);
        }
      }
      fill("rgb(200,172,128)", 20, 20, 160, 110);
      fill("rgb(25,22,20)", 50, 50, 20, 20);
      fill("rgb(200,40,40)", 100, 50, 30, 10);
      fill("rgb(25,22,20)", 20, 85, 12, 15);
      fill("rgb(246,246,243)", 130, 90, 15, 15);
      return canvas.toDataURL("image/png");
    });
    await page.evaluate(
      (src) =>
        window.app.edit("Probe photo", [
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
                height: 150,
                taken: "2026-12-14T08:00:00.000Z",
                camera: "far",
                thickness: 3,
              },
            },
          },
        ]),
      photoSrc,
    );
    // The material found again on the photo: the red print is the board's, so a
    // part over it lies on the material, and the check says nothing of it.
    await call("set_material_zone", { find: true });
    const layer = await call("add_layer", {
      name: "Print cut",
      process: "cut",
    });
    await call("add_shape", {
      kind: "rect",
      x: 98,
      y: 48,
      width: 34,
      height: 14,
      name: "Over the print",
      layer: layer.id,
    });
    const off = (await call("check_document")).findings.filter(
      (finding) => finding.kind === "off-material",
    );
    expect(
      off.length === 0,
      `A part over the red print lies off the material: ${JSON.stringify(off)}.`,
    );
    // The chat: cut_scan takes the X1's photo under the drawing unless told, the print
    // at the edge too, the white square taken for a magnet.
    const cut = await call("cut_scan");
    expect(
      cut.lines?.length === 3 && (await groups()).includes("Photo cut 1"),
      `cut_scan on the X1's photo drew ${JSON.stringify(cut)}.`,
    );
    await call("undo");
    // Told that white print is print and black marks are burns: the red bar and the
    // white square.
    const told = await call("cut_scan", { light: true, burns: true });
    expect(
      told.lines?.length === 2,
      `cut_scan with light and burns drew ${JSON.stringify(told)}.`,
    );
    await call("undo");
    // The window: with an X1 paired, its sheet cuts on the photo under the drawing.
    await laserStatus({
      paired: true,
      ip: "192.0.2.10",
      name: "xTool X1",
      serial: null,
      busy: false,
    });
    await page.click('[data-command="laser"]');
    await page.waitForSelector(
      '#laser-sheet[open] [data-laser="use:x1"]:not([disabled])',
      { timeout: 15_000 },
    );
    await page.click('#laser-sheet [data-laser="use:x1"]');
    await page.waitForSelector(
      '#laser-sheet [data-laser="cut-print"]:not([disabled])',
      { timeout: 15_000 },
    );
    const drawnLines = (count) =>
      german
        ? `${count} ${count === 1 ? "Schnittlinie" : "Schnittlinien"} um den Druck, auf der Ebene, die schneidet. Lass das Material so auf dem Bett`
        : `${count} cut ${count === 1 ? "line" : "lines"} around the print, on the layer that cuts. Leave the material on the bed`;
    const cutPrint = async (count) => {
      await page.click('#laser-sheet [data-laser="cut-print"]');
      await page
        .waitForFunction(
          (drawn) =>
            document
              .querySelector('#laser-sheet [role="status"]')
              ?.textContent.includes(drawn),
          drawnLines(count),
          { timeout: 30_000 },
        )
        .catch(() => {});
      const said = await status();
      expect(
        said.includes(drawnLines(count)) &&
          (await groups()).includes(german ? "Foto-Schnitt 1" : "Photo cut 1"),
        `The X1's button to cut around the print said "${said}", not ${count} lines.`,
      );
      await page.evaluate(() => window.app.undo());
    };
    await cutPrint(3);
    // The two boxes under the button, for white print and burns.
    await page.check('#laser-sheet input[name="printLight"]');
    await page.check('#laser-sheet input[name="printBurns"]');
    await cutPrint(2);
    await page.click('#laser-sheet [data-laser="close"]');
    await laserStatus(unpaired);

    // The O1: xTool Studio's last scan of the small board, at 2 pixels per mm and 5 mm
    // beyond its edges, a white sheet from 50, 20 to 200, 100 on it, printed with a
    // black square at 70, 40 and a blue bar at 120, 40.
    const board = path.join(
      studio,
      "DT002/diagnostic/O1/backup/board-background/small-board/UV_PRINT/02_UV_PRINT_getACBSImage/output",
    );
    mkdirSync(board, { recursive: true });
    const boardJpeg = await app.evaluate(({ nativeImage }) => {
      const [width, height] = [680, 264];
      const bitmap = Buffer.alloc(width * height * 4);
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          const [u, v] = [x / 2 - 5, y / 2 - 5];
          const within = (left, top, right, bottom) =>
            u >= left && v >= top && u < right && v < bottom;
          const [red, green, blue] = within(70, 40, 90, 60)
            ? [20, 20, 20]
            : within(120, 40, 150, 55)
              ? [40, 60, 200]
              : within(50, 20, 200, 100)
                ? [235, 235, 232]
                : within(0, 0, 330, 122)
                  ? [84, 84, 84]
                  : [20, 20, 20];
          bitmap.writeUInt32LE(
            ((255 << 24) | (red << 16) | (green << 8) | blue) >>> 0,
            (y * width + x) * 4,
          );
        }
      }
      return nativeImage
        .createFromBitmap(bitmap, { width, height })
        .toJPEG(95)
        .toString("base64");
    });
    writeFileSync(path.join(board, "1.jpeg"), Buffer.from(boardJpeg, "base64"));
    await app.evaluate((_, folder) => {
      process.env.PROMPTLINE_STUDIO_STAND_IN = folder;
    }, studio);
    await page.click('[data-command="laser"]');
    await page.waitForSelector(
      '#laser-sheet[open] [data-laser="use:o1"]:not([disabled])',
      { timeout: 15_000 },
    );
    await page.click('#laser-sheet [data-laser="use:o1"]');
    await page.waitForSelector(
      '#laser-sheet [data-laser="board-cut"]:not([disabled])',
      { timeout: 15_000 },
    );
    await page.click('#laser-sheet [data-laser="board-cut"]');
    const onBoard = german
      ? "2 Schnittlinien um den Druck, auf der Ebene, die schneidet, dort, wo der Scan"
      : "2 cut lines around the print, on the layer that cuts, where the scan shows it on the board";
    await page
      .waitForFunction(
        (onBoard) =>
          document
            .querySelector('#laser-sheet [role="status"]')
            ?.textContent.includes(onBoard),
        onBoard,
        { timeout: 30_000 },
      )
      .catch(() => {});
    const boardSaid = await status();
    const scanned = await page.evaluate(() => window.app.document());
    expect(
      boardSaid.includes(onBoard) &&
        scanned.artboard.machine === "o1-small" &&
        scanned.bed?.photo?.camera === "board" &&
        (await groups()).includes(german ? "Scan-Schnitt 1" : "Scan cut 1"),
      `The O1's button to cut around the print said "${boardSaid}" on ${JSON.stringify(scanned.artboard)}.`,
    );
    await page.evaluate(() => window.app.undo());
    await page.click('#laser-sheet [data-laser="close"]');
    // The chat: cut_scan from o1 fetches the same scan and cuts, and says that the O1
    // cuts nothing itself.
    const fromO1 = await call("cut_scan", { from: "o1" });
    expect(
      fromO1.lines?.length === 2 && /The O1 cuts nothing/.test(fromO1.note),
      `cut_scan from o1 drew ${JSON.stringify(fromO1)}.`,
    );
  } finally {
    await app.evaluate(() => {
      delete process.env.PROMPTLINE_STUDIO_STAND_IN;
    });
    rmSync(studio, { recursive: true, force: true });
    await laserStatus(unpaired);
    // Undo, step by step, to before the drawing was emptied.
    const done = async () =>
      (await page.evaluate(() => window.app.history())).done.length;
    for (let left = 30; left > 0 && (await done()) > before.steps; left -= 1) {
      await page.evaluate(() => window.app.undo());
    }
    await client.close();
  }
  // The group of the cut lines, undone, may leave an empty list of groups.
  const after = await page.evaluate(async () => {
    const { groups, ...rest } = await window.app.document();
    return JSON.stringify(
      Object.keys(groups ?? {}).length > 0 ? { ...rest, groups } : rest,
    );
  });
  expect(
    after === before.json,
    "Undo didn't bring the drawing back from the print cut.",
  );
}

/**
 * A made-up photo of the X1's bed under the drawing: two coasters, a board held by two
 * white clamps, and a band of the frame along its top. The chat finds each piece and
 * each holder on it, never the frame; Keep holders free in the sheet of the X1, in
 * German, puts an area kept free on each clamp as one step, which undo takes back; a
 * right click on a coaster draws its outline as a path; the check finds a part on a
 * clamp, and the nesting lays the parts beside the clamps.
 */
export async function bedSteps(page, app) {
  const started = Date.now();
  // The photo at 4 pixels per mm, as the overview camera's: the honeycomb, dark cells
  // in bright walls, and on it what lies there, with a little noise of the camera.
  const src = await page.evaluate(() => {
    const [width, height, scale] = [400, 250, 4];
    const canvas = document.createElement("canvas");
    canvas.width = width * scale;
    canvas.height = height * scale;
    const context = canvas.getContext("2d");
    const image = context.createImageData(canvas.width, canvas.height);
    const rect = (left, top, across, down) => (x, y) =>
      x >= left && y >= top && x < left + across && y < top + down;
    const disc = (cx, cy, r) => (x, y) => (x - cx) ** 2 + (y - cy) ** 2 < r * r;
    const [poplar, clamp, frame] = [
      [200, 172, 128],
      [238, 238, 236],
      [128, 130, 134],
    ];
    const things = [
      [rect(0, 0, 400, 14), frame],
      [disc(80, 75, 35), poplar],
      [disc(165, 75, 35), poplar],
      [rect(220, 40, 150, 180), poplar],
      [rect(280, 30, 20, 25), clamp],
      [rect(360, 120, 25, 20), clamp],
    ];
    let state = 7;
    const random = () => {
      state = (state * 16_807) % 2_147_483_647;
      return state / 2_147_483_647 - 0.5;
    };
    for (let row = 0; row < canvas.height; row += 1) {
      for (let column = 0; column < canvas.width; column += 1) {
        const [x, y] = [(column + 0.5) / scale, (row + 0.5) / scale];
        let colour = x % 6 < 1 || y % 6 < 1 ? [225, 225, 225] : [35, 35, 35];
        for (const [shape, own] of things) {
          if (shape(x, y)) {
            colour = own;
          }
        }
        const noise = random() * 6;
        image.data.set(
          [colour[0] + noise, colour[1] + noise, colour[2] + noise, 255],
          (row * canvas.width + column) * 4,
        );
      }
    }
    context.putImageData(image, 0, 0);
    return canvas.toDataURL("image/jpeg", 0.92);
  });
  const refused = await page.evaluate(async (src) => {
    const shown = await window.app.document();
    return window.app.edit("A photo of the bed", [
      ...Object.keys(shown.objects).map((id) => ({
        type: "remove-object",
        id,
      })),
      {
        type: "add-layer",
        layer: {
          id: "bed-cut",
          name: "Cut",
          visible: true,
          locked: false,
          process: "cut",
          objects: [],
        },
        index: shown.layers.length,
      },
      {
        type: "set-bed",
        bed: {
          shown: true,
          kept: false,
          photo: {
            src,
            x: 0,
            y: 0,
            width: 400,
            height: 250,
            taken: "2026-12-09T09:00:00.000Z",
            camera: "far",
            thickness: 3,
          },
        },
      },
    ]);
  }, src);
  expect(!refused, `The photo of the bed was refused: ${refused}.`);
  const client = await mcpClient(page, "Bed walk");
  if (!client) {
    return;
  }
  // The chat finds it all again on the photo: two coasters and the board, numbered
  // as a reader goes, and the two clamps; the frame is no piece.
  const before = Date.now();
  const found = await callTool(client, "set_material_zone", { find: true });
  const took = Date.now() - before;
  const boxes = (list) =>
    list.map(({ box }) =>
      [box.x, box.y, box.width, box.height].map(Math.round),
    );
  const near = (box, expected) =>
    box.every((value, at) => Math.abs(value - expected[at]) <= 2);
  const pieces = boxes(found.pieces);
  const holders = boxes(found.holders);
  expect(
    pieces.length === 3 &&
      near(pieces[0], [45, 40, 70, 70]) &&
      near(pieces[1], [130, 40, 70, 70]) &&
      near(pieces[2], [220, 40, 150, 180]),
    `The photo found the pieces ${JSON.stringify(pieces)}.`,
  );
  expect(
    holders.length === 2 &&
      near(holders[0], [280, 30, 20, 25]) &&
      near(holders[1], [360, 120, 25, 20]) &&
      found.holders.every(({ keptFree }) => keptFree === false),
    `The photo found the holders ${JSON.stringify(found.holders)}.`,
  );
  // The sheet of the X1, in German: the holders with their button, which keeps them
  // free as one step.
  const unpaired = await page.evaluate(() => window.app.laser.status());
  const laserStatus = (status) =>
    app.evaluate(({ ipcMain }, status) => {
      ipcMain.removeHandler("laser-status");
      ipcMain.handle("laser-status", () => status);
    }, status);
  await laserStatus({
    paired: true,
    ip: "192.0.2.10",
    name: "xTool X1",
    serial: null,
    busy: false,
  });
  await page.evaluate(() => window.app.setSettings({ language: "de" }));
  await page.waitForFunction(() => document.documentElement.lang === "de");
  await page.click('[data-command="laser"]');
  await page.waitForSelector(
    '#laser-sheet[open] [data-laser="keep-holders"]:not([disabled])',
    { timeout: 15_000 },
  );
  const line = await page.evaluate(() => {
    const row = document.querySelector("#laser-sheet .laser-holders");
    const button = row.querySelector("button");
    const sheet = document.querySelector("#laser-form").getBoundingClientRect();
    return {
      text: row.querySelector("span").textContent,
      label: button.textContent,
      fits:
        button.scrollHeight <= button.clientHeight + 1 &&
        button.getBoundingClientRect().right <= sheet.right + 1,
    };
  });
  expect(
    line.text.startsWith("2 Halter auf dem Foto") &&
      line.label === "Halter freihalten" &&
      line.fits,
    `The sheet shows the holders as ${JSON.stringify(line)}.`,
  );
  const reserved = () =>
    page.evaluate(async () =>
      Object.values((await window.app.document()).objects).filter(
        (object) => object.reserved,
      ),
    );
  await page.click('#laser-sheet [data-laser="keep-holders"]');
  await page.waitForFunction(async () => {
    const shown = await window.app.document();
    return (
      Object.values(shown.objects).filter((object) => object.reserved)
        .length === 2
    );
  });
  const kept = await reserved();
  expect(
    kept.map(({ name }) => name).join() === "Halter 1,Halter 2" &&
      kept.every((each) => each.helper),
    `Keep holders free made ${JSON.stringify(kept.map(({ name }) => name))}.`,
  );
  await page.waitForFunction(() =>
    document
      .querySelector("#laser-sheet .laser-holders")
      ?.textContent.includes("werden freigehalten"),
  );
  // One undo takes both areas back, and redo brings them again.
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(async () =>
    Object.values((await window.app.document()).objects).every(
      (object) => !object.reserved,
    ),
  );
  await page.evaluate(() => window.app.redo());
  await page.waitForFunction(
    async () =>
      Object.values((await window.app.document()).objects).filter(
        (object) => object.reserved,
      ).length === 2,
  );
  await page.click('#laser-sheet [data-laser="close"]');
  await laserStatus(unpaired);
  await page.evaluate(() => window.app.setSettings({ language: "en" }));
  await page.waitForFunction(() => document.documentElement.lang === "en");
  const read = await callTool(client, "read_bed");
  expect(
    read.holders.every(({ keptFree }) => keptFree),
    `read_bed says of the holders ${JSON.stringify(read.holders)}.`,
  );
  // A right click on the first coaster: its outline as a path, selected.
  const onPage = (x, y) => pointOnPage(page, x, y);
  await recordMenus(app);
  await menuCommand(app, "zoom-fit");
  await viewRests(page);
  const [x, y] = await onPage(80, 75);
  await page.mouse.click(x, y, { button: "right" });
  let labels = [];
  for (let tries = 0; tries < 50 && labels.length === 0; tries += 1) {
    await page.waitForTimeout(100);
    labels = await app.evaluate(() =>
      (globalThis.recordedMenus.at(-1) ?? []).map((item) => item.label ?? "—"),
    );
  }
  expect(
    labels.includes("Outline as Path") &&
      labels.includes("All Outlines as Paths") &&
      !labels.includes("Keep Holders Free"),
    `The menu on a coaster shows ${labels.join(", ")}.`,
  );
  await app.evaluate(() =>
    globalThis.recordedMenus
      .at(-1)
      .find((item) => item.label === "Outline as Path")
      .click(),
  );
  await page.waitForFunction(async () =>
    Object.values((await window.app.document()).objects).some(
      (object) => object.name === "Outline of piece 1",
    ),
  );
  const outline = await page.evaluate(async () => {
    const path = Object.values((await window.app.document()).objects).find(
      (object) => object.name === "Outline of piece 1",
    );
    const numbers = path.d.match(/-?\d+(\.\d+)?/g).map(Number);
    const xs = numbers.filter((_, at) => at % 2 === 0);
    const ys = numbers.filter((_, at) => at % 2 === 1);
    return [
      Math.min(...xs),
      Math.min(...ys),
      Math.max(...xs) - Math.min(...xs),
      Math.max(...ys) - Math.min(...ys),
    ].map(Math.round);
  });
  expect(
    near(outline, [45, 40, 70, 70]),
    `The outline of the coaster lies at ${JSON.stringify(outline)}.`,
  );
  // A part laid on a clamp is what the check finds; nested, the parts lie on the
  // material and off the clamps.
  const parts = await page.evaluate(async () => {
    const shown = await window.app.document();
    const ids = Object.keys(shown.objects).filter(
      (id) => shown.objects[id].kind === "path",
    );
    const made = Array.from({ length: 8 }, (_, at) => `bed-part-${at}`);
    await window.app.edit("Parts for the bed", [
      ...ids.map((id) => ({ type: "remove-object", id })),
      ...made.map((id, at) => ({
        type: "add-object",
        layer: "bed-cut",
        index: at,
        object: {
          id,
          kind: "rect",
          name: `Muster ${at + 1}`,
          transform: [1, 0, 0, 1, 282, 32],
          style: { fill: null, stroke: "#ff0000", strokeWidth: 0.1 },
          process: null,
          width: 30,
          height: 30,
          cornerRadius: 0,
        },
      })),
    ]);
    return made;
  });
  const checked = await callTool(client, "check_document");
  expect(
    checked.findings.some((finding) => finding.kind === "reserved"),
    `The check found ${JSON.stringify(checked.findings.map(({ kind }) => kind))}.`,
  );
  const nested = await callTool(client, "nest_objects", {
    ids: parts,
    plates: false,
  });
  const laid = await page.evaluate(async () => {
    const shown = await window.app.document();
    const boxOf = (object) => {
      const [a, b, c, d, e, f] = object.transform;
      const corners = [
        [0, 0],
        [object.width, 0],
        [object.width, object.height],
        [0, object.height],
      ].map(([x, y]) => [a * x + c * y + e, b * x + d * y + f]);
      const xs = corners.map(([x]) => x);
      const ys = corners.map(([, y]) => y);
      return [
        Math.min(...xs),
        Math.min(...ys),
        Math.max(...xs),
        Math.max(...ys),
      ];
    };
    const objects = Object.values(shown.objects);
    const areas = objects.filter((object) => object.reserved).map(boxOf);
    return objects
      .filter((object) => object.name.startsWith("Muster"))
      .map(boxOf)
      .filter((box) =>
        areas.some(
          (area) =>
            box[0] < area[2] &&
            area[0] < box[2] &&
            box[1] < area[3] &&
            area[1] < box[3],
        ),
      ).length;
  });
  expect(
    laid === 0,
    `${laid} nested parts lie on a clamp: ${JSON.stringify(nested).slice(0, 400)}.`,
  );
  // Clean up: the drawing as the next walk expects it, without the bed.
  await page.evaluate(async () => {
    const shown = await window.app.document();
    await window.app.edit("Clear the bed walk", [
      ...Object.keys(shown.objects).map((id) => ({
        type: "remove-object",
        id,
      })),
      { type: "remove-layer", id: "bed-cut" },
      { type: "set-bed", bed: null },
    ]);
  });
  await client.close();
  console.log(
    `Bed: found 3 pieces and 2 holders in ${took} ms; the walk took ${Date.now() - started} ms.`,
  );
}

/**
 * The scan of the board and the card found on it, each behind a toggle of the status
 * bar beside the grid's: off, the scan or the outline of the card leaves the canvas,
 * which the settings keep, and on again it comes back, the drawing as it was. The
 * context menu of the canvas removes the scan with all found on it as one step, and
 * its toggles with it; undo brings it back. The sheet of the devices opens again, on
 * its list.
 */
async function bedLayerSteps(app, page) {
  await page.waitForSelector(
    '#laser-sheet[open] [data-laser="close"]:not([disabled])',
    { timeout: 15_000 },
  );
  await page.click('#laser-sheet [data-laser="close"]');
  await page.waitForSelector("#toggle-photo:not([hidden])", { timeout: 5_000 });
  await page.waitForSelector("#toggle-found:not([hidden])", { timeout: 5_000 });
  const drawing = async () =>
    JSON.stringify((await page.evaluate(() => window.app.document())).objects);
  const before = await drawing();
  // The grey of the card against the board's, and the green of the zone's outline at
  // the middles of its edges, as the canvas shows them now.
  const layers = async () => {
    const box = await page.locator("#canvas").boundingBox();
    const { card, board, edges } = await page.evaluate(async () => {
      const canvas = document.querySelector("#canvas");
      const frame = canvas.getBoundingClientRect();
      const [scale, offsetX, offsetY] = canvas.dataset.view
        .split(",")
        .map(Number);
      const at = ([x, y], dx = 0, dy = 0) => [
        (offsetX + x * scale + dx) / frame.width,
        (offsetY + y * scale + dy) / frame.height,
      ];
      const grid = (left, top, right, bottom) => {
        const points = [];
        for (let u = 0; u < 5; u += 1) {
          for (let v = 0; v < 5; v += 1) {
            points.push(
              at([
                left + ((right - left) * (u + 0.5)) / 5,
                top + ((bottom - top) * (v + 0.5)) / 5,
              ]),
            );
          }
        }
        return points;
      };
      const loop = (await window.app.document()).bed.zone[0];
      const edges = [];
      for (let index = 0; index < loop.length; index += 1) {
        const [a, b] = [loop[index], loop[(index + 1) % loop.length]];
        const middle = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        for (let dx = -3; dx <= 3; dx += 1) {
          for (let dy = -3; dy <= 3; dy += 1) {
            edges.push(at(middle, dx, dy));
          }
        }
      }
      // The card lies at 132 to 182 by 26 to 96 mm, the board around it.
      return {
        card: grid(140, 34, 174, 88),
        board: grid(20, 20, 110, 100),
        edges,
      };
    });
    const png = (await page.screenshot({ clip: box })).toString("base64");
    const colours = await coloursAt(page, png, [...card, ...board, ...edges]);
    const median = (list) => {
      const sorted = list
        .map(([r, g, b]) => (r + g + b) / 3)
        .sort((a, b) => a - b);
      return sorted[Math.floor(sorted.length / 2)];
    };
    const flags = await page.$eval("#canvas", (canvas) => ({
      photo: canvas.dataset.bedPhoto,
      found: canvas.dataset.bedFound,
    }));
    return {
      ...flags,
      contrast: Math.round(
        median(colours.slice(0, card.length)) -
          median(colours.slice(card.length, card.length + board.length)),
      ),
      green: colours
        .slice(card.length + board.length)
        .filter(([r, g, b]) => g - r > 50 && g - b > 20).length,
    };
  };
  const shown = await layers();
  expect(
    shown.photo === "true" &&
      shown.found === "true" &&
      shown.contrast > 60 &&
      shown.green > 0,
    `The scan and the card found on it didn't show: ${JSON.stringify(shown)}`,
  );
  const pressed = (id) =>
    page.$eval(id, (button) => button.getAttribute("aria-pressed"));
  const kept = () => page.evaluate(() => window.app.settings());
  // Off, each leaves the canvas alone, the other staying.
  await page.click("#toggle-photo");
  await page.waitForFunction(
    () => document.querySelector("#canvas").dataset.bedPhoto === "false",
    null,
    { timeout: 5_000 },
  );
  const noPhoto = await layers();
  expect(
    (await pressed("#toggle-photo")) === "false" &&
      !(await kept()).bedPhotoShown &&
      noPhoto.found === "true" &&
      Math.abs(noPhoto.contrast) < 15 &&
      noPhoto.green > 0,
    `The toggle Photo/Scan didn't hide the scan alone: ${JSON.stringify(noPhoto)}`,
  );
  await page.click("#toggle-found");
  await page.waitForFunction(
    () => document.querySelector("#canvas").dataset.bedFound === "false",
    null,
    { timeout: 5_000 },
  );
  const nothing = await layers();
  expect(
    (await pressed("#toggle-found")) === "false" &&
      !(await kept()).bedFoundShown &&
      nothing.photo === "false" &&
      nothing.green === 0,
    `The toggle Material Detection didn't hide the outline: ${JSON.stringify(nothing)}`,
  );
  // On again, both come back.
  await page.click("#toggle-photo");
  await page.click("#toggle-found");
  await page.waitForFunction(
    () => {
      const { bedPhoto, bedFound } = document.querySelector("#canvas").dataset;
      return bedPhoto === "true" && bedFound === "true";
    },
    null,
    { timeout: 5_000 },
  );
  const again = await layers();
  const settings = await kept();
  expect(
    again.contrast > 60 &&
      again.green > 0 &&
      settings.bedPhotoShown &&
      settings.bedFoundShown &&
      (await drawing()) === before,
    `The toggles didn't bring the scan and the card back: ${JSON.stringify(again)}`,
  );
  // The chat's toggle answers in a few lines, with how much was found, not with the
  // outlines, which read_bed gives.
  const agent = await mcpClient(page, "e2e-bed-toggle");
  if (agent) {
    try {
      const hidden = await agent.callTool({
        name: "set_bed_photo",
        arguments: { found: false },
      });
      const text = hidden.content.find((each) => each.type === "text")?.text;
      const brief = JSON.parse(text ?? "{}");
      await page.waitForFunction(
        () => document.querySelector("#canvas").dataset.bedFound === "false",
        null,
        { timeout: 5_000 },
      );
      await callTool(agent, "set_bed_photo", { found: true });
      await page.waitForFunction(
        () => document.querySelector("#canvas").dataset.bedFound === "true",
        null,
        { timeout: 5_000 },
      );
      expect(
        !hidden.isError &&
          text.length < 1_000 &&
          brief.found === false &&
          brief.pieces === 1 &&
          brief.zone?.area > 0 &&
          /read_bed/.test(brief.outlines),
        `set_bed_photo answered ${text?.length} characters: ${text?.slice(0, 300)}.`,
      );
    } finally {
      await agent.close();
    }
  }
  // The context menu of the canvas, where no object lies, removes the scan.
  await recordMenus(app);
  const box = await page.locator("#canvas").boundingBox();
  let offered = false;
  for (const [x, y] of [
    [box.x + box.width / 2, box.y + 20],
    [box.x + 20, box.y + box.height / 2],
    [box.x + box.width - 20, box.y + box.height - 20],
    [box.x + box.width / 2, box.y + box.height - 20],
  ]) {
    await page.mouse.click(x, y, { button: "right" });
    for (let tries = 0; tries < 10 && !offered; tries += 1) {
      await page.waitForTimeout(100);
      offered = await app.evaluate(() =>
        (globalThis.recordedMenus.at(-1) ?? []).some(
          (each) => each.label === "Remove the Photo/Scan",
        ),
      );
    }
    if (offered) {
      break;
    }
    await page.keyboard.press("Escape");
  }
  const offers = await app.evaluate(() =>
    (globalThis.recordedMenus.at(-1) ?? []).map((each) => ({
      label: each.label,
      checked: each.checked,
    })),
  );
  expect(
    offered &&
      offers.some(
        (each) => each.label === "Show the Photo/Scan" && each.checked,
      ) &&
      offers.some(
        (each) => each.label === "Show the Material Detection" && each.checked,
      ),
    `The context menu of the canvas offers ${JSON.stringify(offers)}.`,
  );
  await app.evaluate(() =>
    globalThis.recordedMenus
      .at(-1)
      .find((each) => each.label === "Remove the Photo/Scan")
      .click(),
  );
  await page.waitForSelector("#toggle-photo", {
    state: "hidden",
    timeout: 5_000,
  });
  const removed = await page.evaluate(async () => ({
    bed: (await window.app.document()).bed ?? null,
    found: document.querySelector("#toggle-found").hidden,
  }));
  expect(
    removed.bed === null && removed.found && (await drawing()) === before,
    `Removing the scan left ${JSON.stringify(removed)}.`,
  );
  // Undo brings the scan back with the card found on it, and the toggles.
  const undone = await page.evaluate(() => window.app.undo());
  await page.waitForSelector("#toggle-photo:not([hidden])", { timeout: 5_000 });
  const back = await page.evaluate(async () => {
    const { bed } = await window.app.document();
    return {
      camera: bed?.photo?.camera,
      pieces: bed?.pieces?.length,
      zone: bed?.zone?.length,
    };
  });
  expect(
    undone === "Remove the scan" &&
      back.camera === "board" &&
      back.pieces === 1 &&
      back.zone > 0,
    `Undo of "${undone}" brought back ${JSON.stringify(back)}.`,
  );
  const restored = await layers();
  expect(
    restored.contrast > 60 && restored.green > 0,
    `After undo the scan and the card didn't show: ${JSON.stringify(restored)}`,
  );
  await app.evaluate(({ Menu }) => {
    Menu.buildFromTemplate = globalThis.buildMenu;
  });
  await menuCommand(app, "devices");
  await page.waitForSelector(
    '#laser-sheet[open] [data-laser="back"]:not([disabled])',
    { timeout: 15_000 },
  );
  await page.click('#laser-sheet [data-laser="back"]');
}
