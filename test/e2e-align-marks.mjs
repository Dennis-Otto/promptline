// The alignment marks round a print of the O1 that the X1 cuts: test/e2e.mjs runs these
// steps with its own helpers.
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { unzipSync } from "fflate";
import { sayYes } from "./e2e-question.mjs";
import { giveValues } from "./e2e-values.mjs";
import { removeFolder } from "./remove-folder.mjs";

/**
 * Alignment marks from the O1 to the X1 and the C1, on stand-ins of their photos
 * (PROMPTLINE_MARKS_STAND_IN) and of xTool Studio (PROMPTLINE_XTOOL_STAND_IN): a sticker
 * for the O1, its print and its cut contour, whose print step opened in xTool Studio
 * gets the three marks as one step, which the chat says; on the bar of the steps, Align
 * to marks on the X1's cut finds them on a made-up photo of the print turned and moved,
 * photographs each with the close camera once the app's own window asked, and lays the
 * cut contour onto the print less the offset kept, as one step that the canvas shows as
 * it goes, and the X1's step then cuts only the contour; the chat's align_to_marks does
 * the same, and on the C1, chosen in the sheet of the devices, its scan. Without marks,
 * the chat is refused and pointed to cut_scan. No device is reached.
 */
export async function alignMarksSteps(
  page,
  app,
  { expect, mcpClient, callTool, until },
) {
  const client = await mcpClient(page, "e2e-align-marks");
  if (!client) {
    return;
  }
  const folder = mkdtempSync(path.join(tmpdir(), "promptline-align-marks-"));
  const opened = path.join(folder, "opened.txt");
  await page.evaluate(() => window.app.project("new-tab"));
  const { active: tab } = await page.evaluate(() => window.app.tabs());
  const before = await app.evaluate(
    ({ dialog }, { opened, project }) => {
      globalThis.alignMarksSave = dialog.showSaveDialog;
      dialog.showSaveDialog = async () => ({
        canceled: false,
        filePath: project,
      });
      const was = {
        xtool: process.env.PROMPTLINE_XTOOL_STAND_IN ?? null,
        marks: process.env.PROMPTLINE_MARKS_STAND_IN ?? null,
      };
      process.env.PROMPTLINE_XTOOL_STAND_IN = opened;
      return was;
    },
    { opened, project: path.join(folder, "Marks.promptline") },
  );
  const laserBefore = await page.evaluate(() => window.app.laser.status());
  const cutterBefore = await page.evaluate(() => window.app.cutter.status());
  const statusOf = (channel, status) =>
    app.evaluate(
      ({ ipcMain }, [channel, status]) => {
        ipcMain.removeHandler(channel);
        ipcMain.handle(channel, () => status);
      },
      [channel, status],
    );
  const paired = (name) => ({
    paired: true,
    ip: "192.0.2.31",
    name,
    serial: "STAND-IN",
    busy: false,
  });
  const call = (name, input = {}) => callTool(client, name, input);
  const status = () =>
    page.evaluate(
      () =>
        document.querySelector('#laser-sheet [role="status"]')?.textContent ??
        "",
    );
  // The question in the app's own window, answered by its default button.
  const answered = async (start) => {
    const shown = app.waitForEvent("window", { timeout: 30_000 });
    const started = start();
    const question = await shown;
    await question.waitForFunction(
      () => document.activeElement?.matches("#confirm button.default"),
      null,
      { timeout: 15_000 },
    );
    const asked = await question.evaluate(() => document.body.textContent);
    await sayYes(question);
    return { asked, result: await started };
  };
  // The titles that the canvas shows as the marks are looked for.
  await page.evaluate(() => {
    window.marksLooks = [];
    window.marksWatch = new MutationObserver(() => {
      const shown = document.querySelector(
        "#nest-look:not([hidden]) .title",
      )?.textContent;
      if (shown && window.marksLooks.at(-1) !== shown) {
        window.marksLooks.push(shown);
      }
    });
    window.marksWatch.observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
    });
  });
  const looks = () => page.evaluate(() => window.marksLooks.splice(0));
  const marks = () =>
    page.evaluate(async () => {
      const shown = await window.app.document();
      const group = Object.values(shown.groups ?? {}).find(
        (each) => each.marks,
      );
      return group
        ? {
            frames: group.marks.frames,
            centres: Object.values(shown.objects)
              .filter((each) => each.group === group.id && each.kind === "path")
              .map((each) => [each.transform[4], each.transform[5]]),
          }
        : null;
    });
  const transformOf = (id) =>
    page.evaluate(
      async (id) => (await window.app.document()).objects[id].transform,
      id,
    );
  // How far a transform's corner and its x axis lie from those expected, in mm.
  const off = (got, want) =>
    Math.max(
      Math.hypot(got[4] - want[4], got[5] - want[5]),
      Math.hypot(got[0] - want[0], got[1] - want[1]) * 100,
    );
  try {
    // The sticker for the O1: a picture printed and its contour, cut after the print.
    const refused = await page.evaluate(() =>
      window.app.edit("A sticker for the O1", [
        {
          type: "set-artboard",
          artboard: { width: 330, height: 420, machine: "o1" },
        },
        {
          type: "add-layer",
          layer: {
            id: "marks-print",
            name: "Print",
            visible: true,
            locked: false,
            process: "print-and-cut",
            objects: [],
          },
          index: 0,
        },
        {
          type: "add-layer",
          layer: {
            id: "marks-cut",
            name: "Cut",
            visible: true,
            locked: false,
            process: "cut",
            objects: [],
          },
          index: 1,
        },
        {
          type: "add-object",
          layer: "marks-print",
          index: 0,
          object: {
            id: "marks-sticker",
            kind: "rect",
            name: "Sticker",
            transform: [1, 0, 0, 1, 100, 80],
            style: { fill: "#3366cc", stroke: null, strokeWidth: 0 },
            process: null,
            width: 60,
            height: 40,
            cornerRadius: 0,
          },
        },
        {
          type: "add-object",
          layer: "marks-cut",
          index: 0,
          object: {
            id: "marks-contour",
            kind: "path",
            name: "Contour",
            transform: [1, 0, 0, 1, 98, 78],
            style: { fill: null, stroke: "#ff0000", strokeWidth: 0.1 },
            process: null,
            d: "M0 0 L64 0 L64 44 L0 44 Z",
          },
        },
      ]),
    );
    expect(!refused, `The sticker for the O1 was refused: ${refused}.`);
    await giveValues(page);
    // Without marks, the chat's alignment is refused and names the cut around the print.
    const none = await client.callTool({
      name: "align_to_marks",
      arguments: {},
    });
    const noneText = none.content?.find((each) => each.type === "text")?.text;
    expect(
      none.isError && /cut_scan/.test(noneText ?? ""),
      `align_to_marks without marks said ${noneText}.`,
    );
    // The window opens the O1's plate in xTool Studio: the marks come first, as one
    // step, and the chat says why.
    // The notes of the chat's log, not of its rows: the window draws only the newest
    // block of a chat that it redraws, as one that changed while it waited for a frame,
    // so its rows of notes can be fewer after the click than before.
    const notesBefore = await page.evaluate(
      async () =>
        (await window.app.chatLog()).entries.filter(
          (each) => each.type === "note",
        ).length,
    );
    await page.click('[data-command="open-in-xtool"]');
    await page.waitForFunction(
      async () => {
        const shown = await window.app.document();
        return Object.values(shown.groups ?? {}).some((each) => each.marks);
      },
      null,
      { timeout: 15_000 },
    );
    // The notes that came since the click, by the log, and whether the window's chat
    // shows the newest of them as its last row of a note.
    const noteSince = () =>
      page.evaluate(async (count) => {
        const notes = (await window.app.chatLog()).entries
          .filter((each) => each.type === "note")
          .slice(count)
          .map((each) => each.text);
        const rows = document.querySelectorAll("#messages .message.note");
        const last = rows[rows.length - 1]?.textContent ?? "";
        return notes.some((note) => last.includes(note.slice(0, 60)))
          ? notes.join(" ")
          : "";
      }, notesBefore);
    // Opened once xTool Studio's stand-in has the file and the chat has said why: the
    // main process tells the window only after the file went out, so the note can come
    // after the file. Where either never comes, the check below says what did.
    await until(
      async () => existsSync(opened) && /O1/.test(await noteSince()),
      15_000,
      "the O1's file and the note of its marks",
    ).catch(() => {});
    const placed = await marks();
    const note = await noteSince();
    const xs = existsSync(opened)
      ? readFileSync(opened, "utf8").split("\n").filter(Boolean)
      : [];
    expect(
      placed?.centres.length === 3 &&
        placed.frames.includes("marks-sticker") &&
        placed.frames.includes("marks-contour") &&
        xs.length === 1 &&
        /O1/.test(note),
      `Opening the O1's sticker placed ${JSON.stringify(placed)}, opened ${JSON.stringify(xs)}, said "${note}".`,
    );
    // The O1's file prints the marks with the sticker and leaves the contour out.
    const files = unzipSync(readFileSync(xs[0]));
    const project = JSON.parse(new TextDecoder().decode(files["project.json"]));
    const displays = JSON.parse(
      new TextDecoder().decode(
        files[`canvases/${project.activeCanvasId}/displays-0.json`],
      ),
    ).displays;
    const printed = displays.filter(
      (each) => each.customData?.processingType === "VECTOR_PRINT",
    ).length;
    expect(
      printed === 7,
      `The O1's file prints ${printed} displays, not the sticker and six of its marks.`,
    );
    // The title bar's button opened the print, the first step of the plate; the cut of
    // the X1 after it now aligns to the marks on the bar of the steps.
    await page.waitForSelector('#step-bar [data-step-align="0:x1"]', {
      timeout: 15_000,
    });
    expect(
      /1 · O1/.test(path.basename(xs[0])) &&
        !(await page.$('#step-bar [data-step-align="0:o1"]')),
      `The print opened as ${xs[0]}, and the bar aligns the wrong step.`,
    );
    // The print on the X1's bed, turned 6° and moved, in made-up photos: the overview
    // camera's at 4 px/mm, and one at 16 px/mm that the close camera's are cut from.
    const turn = (6 * Math.PI) / 180;
    const truth = [
      Math.cos(turn),
      Math.sin(turn),
      -Math.sin(turn),
      Math.cos(turn),
      35,
      -10,
    ];
    const moved = ([x, y]) => [
      truth[0] * x + truth[2] * y + truth[4],
      truth[1] * x + truth[3] * y + truth[5],
    ];
    const printedMarks = placed.centres.map(moved);
    const draw = (frame, scale, ground) =>
      page.evaluate(
        ({ frame, scale, ground, marks, truth }) => {
          const canvas = document.createElement("canvas");
          canvas.width = Math.round(frame.width * scale);
          canvas.height = Math.round(frame.height * scale);
          const context = canvas.getContext("2d");
          context.fillStyle = ground;
          context.fillRect(0, 0, canvas.width, canvas.height);
          context.scale(scale, scale);
          context.translate(-frame.x, -frame.y);
          // The sticker printed, where the print lies.
          context.save();
          context.transform(...truth);
          context.fillStyle = "#3366cc";
          context.fillRect(100, 80, 60, 40);
          context.restore();
          const disc = (x, y, r, colour) => {
            context.fillStyle = colour;
            context.beginPath();
            context.arc(x, y, r, 0, 2 * Math.PI);
            context.fill();
          };
          for (const [x, y] of marks) {
            disc(x, y, 5, "#141414");
            disc(x, y, 3.5, "#f4f4f0");
            disc(x, y, 2, "#141414");
          }
          return canvas.toDataURL("image/png");
        },
        { frame, scale, ground, marks: printedMarks, truth },
      );
    const xs0 = printedMarks.map(([x]) => x);
    const ys0 = printedMarks.map(([, y]) => y);
    const far = { x: 0, y: 0, width: 300, height: 220 };
    const near = {
      x: Math.floor(Math.min(...xs0) - 20),
      y: Math.floor(Math.min(...ys0) - 20),
      width: Math.ceil(Math.max(...xs0) - Math.min(...xs0) + 40),
      height: Math.ceil(Math.max(...ys0) - Math.min(...ys0) + 40),
    };
    const standIn = path.join(folder, "photos.json");
    writeFileSync(
      standIn,
      JSON.stringify({
        far: { ...far, src: await draw(far, 4, "rgb(205,170,120)") },
        near: { ...near, src: await draw(near, 16, "rgb(205,170,120)") },
      }),
    );
    await app.evaluate((_, file) => {
      process.env.PROMPTLINE_MARKS_STAND_IN = file;
    }, standIn);
    await statusOf("laser-status", paired("xTool X1"));
    const contour = await transformOf("marks-contour");
    const sticker = await transformOf("marks-sticker");
    const multiplied = (m, n) => [
      m[0] * n[0] + m[2] * n[1],
      m[1] * n[0] + m[3] * n[1],
      m[0] * n[2] + m[2] * n[3],
      m[1] * n[2] + m[3] * n[3],
      m[0] * n[4] + m[2] * n[5] + m[4],
      m[1] * n[4] + m[3] * n[5] + m[5],
    ];
    const lies = async () => ({
      contour: off(
        await transformOf("marks-contour"),
        multiplied(truth, contour),
      ),
      sticker: off(
        await transformOf("marks-sticker"),
        multiplied(truth, sticker),
      ),
    });
    // The print is done, and the offset kept between the O1 and the X1 moves the X1's
    // step: the design comes to lie short of the print by it.
    await page.click('#step-bar [data-step-done="0:o1"]');
    await page.evaluate(() =>
      window.app.setSettings({
        deviceOffsets: { "o1>x1": { x: 0.5, y: -0.25 } },
      }),
    );
    const short = (matrix) => [
      ...matrix.slice(0, 4),
      matrix[4] - 0.5,
      matrix[5] + 0.25,
    ];
    const shortLies = async () => ({
      contour: off(
        await transformOf("marks-contour"),
        short(multiplied(truth, contour)),
      ),
      sticker: off(
        await transformOf("marks-sticker"),
        short(multiplied(truth, sticker)),
      ),
    });
    // The window: the button on the X1's step aligns to the marks, the close camera once
    // the user lets the head move, and the bar says how it went.
    const stepsBefore = (await page.evaluate(() => window.app.history())).done
      .length;
    const barSaid = () =>
      page.evaluate(
        () =>
          document.querySelector("#step-bar .device-step-said")?.textContent ??
          "",
      );
    const windowAsked = await answered(() =>
      page.click('#step-bar [data-step-align="0:x1"]'),
    ).catch(async (error) => {
      throw new Error(`${error.message}; the bar said "${await barSaid()}".`);
    });
    await page
      .waitForFunction(
        () =>
          /°/.test(
            document.querySelector("#step-bar .device-step-said")
              ?.textContent ?? "",
          ),
        null,
        { timeout: 60_000 },
      )
      .catch(() => {});
    const windowSaid = await barSaid();
    const angle = Number(
      (windowSaid.match(/(-?[\d.,]+)\s*°/)?.[1] ?? "").replace(",", "."),
    );
    const windowLies = await shortLies();
    const windowSteps = (await page.evaluate(() => window.app.history())).done
      .slice(stepsBefore)
      .map((each) => each.label);
    const windowLooks = await looks();
    expect(
      windowLies.contour < 0.15 &&
        windowLies.sticker < 0.15 &&
        Math.abs(angle - 6) < 0.1 &&
        /0[.,]5 mm/.test(windowSaid) &&
        /X1/.test(windowAsked.asked) &&
        windowSteps.length === 2 &&
        windowLooks.length > 0,
      `Align to marks on the bar laid the contour ${windowLies.contour} mm and the sticker ${windowLies.sticker} mm off, said "${windowSaid}", asked "${windowAsked.asked}", made ${JSON.stringify(windowSteps)}, showed ${JSON.stringify(windowLooks)}.`,
    );
    // The X1's step opens alone: the contour, moved by the offset onto the print, without
    // the marks or the sticker printed already.
    await page.click('#step-bar [data-step-open="0:x1"]');
    const cutUntil = Date.now() + 15_000;
    let cutFile = "";
    while (!cutFile && Date.now() < cutUntil) {
      const lines = readFileSync(opened, "utf8").split("\n").filter(Boolean);
      cutFile = lines.length > 1 ? (lines.at(-1) ?? "") : "";
      if (!cutFile) {
        await page.waitForTimeout(50);
      }
    }
    const cutFiles = cutFile ? unzipSync(readFileSync(cutFile)) : {};
    const cutProject = cutFile
      ? JSON.parse(new TextDecoder().decode(cutFiles["project.json"]))
      : null;
    const cutDisplays = cutProject
      ? JSON.parse(
          new TextDecoder().decode(
            cutFiles[`canvases/${cutProject.activeCanvasId}/displays-0.json`],
          ),
        ).displays
      : [];
    expect(
      /2 · X1/.test(path.basename(cutFile)) &&
        cutDisplays.length === 1 &&
        cutDisplays[0].customData?.processingType !== "VECTOR_PRINT",
      `The X1's step opened ${cutFile} with ${JSON.stringify(cutDisplays.map((each) => each.customData?.processingType))}.`,
    );
    // Undo takes the step back, then the alignment, then the photo.
    const stepsAfter = (await page.evaluate(() => window.app.history())).done
      .length;
    for (let undo = stepsBefore; undo < stepsAfter; undo += 1) {
      await page.evaluate(() => window.app.undo());
    }
    const undone = await lies();
    expect(
      Math.abs(undone.contour - off(contour, multiplied(truth, contour))) <
        1e-6,
      "Undo didn't take the alignment back.",
    );
    // The chat: align_to_marks the same on the O1's plate, after the app's own window
    // asked.
    const chat = await answered(() => call("align_to_marks"));
    const chatLies = await shortLies();
    expect(
      chat.result.result === "aligned" &&
        chat.result.device === "x1" &&
        chat.result.precision === "near" &&
        chat.result.offset?.[0] === 0.5 &&
        chat.result.error < 0.3 &&
        chatLies.contour < 0.15,
      `align_to_marks laid the contour ${chatLies.contour} mm off and answered ${JSON.stringify(chat.result)}.`,
    );
    await call("undo");
    await call("undo");
    await page.evaluate(() => window.app.setSettings({ deviceOffsets: {} }));
    // The C1: its scan of the mat at 8 px/mm, the print laid on it the same way.
    const scan = { x: 0, y: 0, width: 304.8, height: 304.8 };
    const scanned = path.join(folder, "scan.json");
    writeFileSync(
      scanned,
      JSON.stringify({
        scan: { ...scan, src: await draw(scan, 8, "#ffffff") },
      }),
    );
    await app.evaluate((_, file) => {
      process.env.PROMPTLINE_MARKS_STAND_IN = file;
    }, scanned);
    await statusOf("cutter-status", paired("xTool C1"));
    await page.click('[data-command="laser"]');
    await page.waitForSelector(
      '#laser-sheet[open] [data-laser="use:c1"]:not([disabled])',
      { timeout: 15_000 },
    );
    await page.click('#laser-sheet [data-laser="use:c1"]');
    await page.waitForSelector(
      '#laser-sheet [data-laser="align-marks"]:not([disabled])',
      { timeout: 15_000 },
    );
    await page.click('#laser-sheet [data-laser="align-marks"]');
    await page
      .waitForFunction(
        () =>
          /°/.test(
            document.querySelector('#laser-sheet [role="status"]')
              ?.textContent ?? "",
          ),
        null,
        { timeout: 60_000 },
      )
      .catch(() => {});
    const c1Said = await status();
    const c1Lies = await lies();
    expect(
      c1Lies.contour < 0.15 && /C1/.test(c1Said),
      `Align to marks on the C1 laid the contour ${c1Lies.contour} mm off and said "${c1Said}".`,
    );
    await page.click('#laser-sheet [data-laser="close"]');
    await page.evaluate(() => window.app.undo());
    await page.evaluate(() => window.app.undo());
    const c1Chat = await call("align_to_marks", { under: false });
    expect(
      c1Chat.result === "aligned" &&
        c1Chat.device === "c1" &&
        c1Chat.precision === "scan",
      `align_to_marks on the C1 answered ${JSON.stringify(c1Chat)}.`,
    );
  } finally {
    await page.evaluate(() => window.marksWatch.disconnect());
    await app.evaluate(({ dialog }, was) => {
      dialog.showSaveDialog = globalThis.alignMarksSave;
      for (const [name, value] of [
        ["PROMPTLINE_XTOOL_STAND_IN", was.xtool],
        ["PROMPTLINE_MARKS_STAND_IN", was.marks],
      ]) {
        if (value === null) {
          delete process.env[name];
        } else {
          process.env[name] = value;
        }
      }
    }, before);
    await statusOf("laser-status", laserBefore);
    await statusOf("cutter-status", cutterBefore);
    await page.evaluate(() => window.app.setSettings({ deviceOffsets: {} }));
    await client.close();
    if (
      await page.evaluate(() => document.querySelector("#laser-sheet")?.open)
    ) {
      await page.click('#laser-sheet [data-laser="close"]').catch(() => {});
    }
    // The tab goes again, its changes since the save with it.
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
    await removeFolder(folder);
  }
}
