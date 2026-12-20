// The exact outline of a blank on the O1's board, walked as the user does in the
// window and as the chat agent calls it: test/e2e.mjs runs these steps with its own
// helpers. The scan is synthetic (blank-scenes.ts), made up here as xTool Studio keeps
// it (PROMPTLINE_STUDIO_STAND_IN); no device is reached.

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { arch, outlineError, renderScene } from "./blank-scenes.ts";

/** The small board of the O1, in mm, and the dark rim of Studio's scan round it. */
const [BOARD_WIDTH, BOARD_HEIGHT, BORDER] = [330, 122, 5];

/**
 * A night light of clear acrylic on the O1's small board, found by fetching the scan
 * and by one click with Trace blank, the canvas showing it grow exact each time; a
 * picture fitted onto it by the window's Place on blanks and by the chat's
 * put_picture_on_part on the outline that trace_blank traced; and the chat's refusal
 * of an outline drawn by hand on the scan. All of it undone at the end.
 */
export async function traceBlankSteps(
  page,
  app,
  { expect, mcpClient, callTool },
) {
  const client = await mcpClient(page, "e2e-trace-blank");
  if (!client) {
    return;
  }
  const started = Date.now();
  const textOf = (answer) =>
    answer.content.find((each) => each.type === "text")?.text ?? "";
  const read = () => page.evaluate(() => window.app.document());
  const steps = async () =>
    (await page.evaluate(() => window.app.history())).done.length;
  const before = await page.evaluate(async () => {
    const { groups, ...rest } = await window.app.document();
    return {
      json: JSON.stringify(
        Object.keys(groups ?? {}).length > 0 ? { ...rest, groups } : rest,
      ),
      steps: (await window.app.history()).done.length,
    };
  });
  // The night light's arch, 44 mm wide and 56 high on a narrower foot, on the board.
  const truth = arch(140, 30, 44, 56, { width: 26, height: 5 });
  const studio = mkdtempSync(path.join(tmpdir(), "promptline-trace-blank-"));
  const scanFolder = path.join(
    studio,
    "DT002/diagnostic/O1/backup/board-background/small-board/UV_PRINT/02_UV_PRINT_getACBSImage/output",
  );
  mkdirSync(scanFolder, { recursive: true });
  // The board at 10 pixels per mm as its scanner shows it, the clear arch's rim, its
  // shadow, the stripes, the noise and the JPEG with it; Studio's scan reaches 5 mm
  // beyond the board, where it is dark.
  const board = renderScene({
    width: BOARD_WIDTH,
    height: BOARD_HEIGHT,
    blanks: [{ shape: { outline: truth, holes: [] }, material: "clear" }],
    seed: 11,
  });
  const [width, height] = [
    (BOARD_WIDTH + 2 * BORDER) * 10,
    (BOARD_HEIGHT + 2 * BORDER) * 10,
  ];
  const bgra = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [bx, by] = [x - BORDER * 10, y - BORDER * 10];
      const inside =
        bx >= 0 && by >= 0 && bx < board.width && by < board.height;
      const from = (by * board.width + bx) * 4;
      const [red, green, blue] = inside
        ? [board.data[from], board.data[from + 1], board.data[from + 2]]
        : [20, 20, 20];
      bgra.writeUInt32LE(
        ((255 << 24) | (red << 16) | (green << 8) | blue) >>> 0,
        (y * width + x) * 4,
      );
    }
  }
  const raw = path.join(studio, "scan.bgra");
  writeFileSync(raw, bgra);
  const jpeg = await app.evaluate(
    ({ nativeImage }, { raw, width, height }) =>
      nativeImage
        .createFromBitmap(
          process.getBuiltinModule("node:fs").readFileSync(raw),
          {
            width,
            height,
          },
        )
        .toJPEG(92)
        .toString("base64"),
    { raw, width, height },
  );
  writeFileSync(path.join(scanFolder, "1.jpeg"), Buffer.from(jpeg, "base64"));
  rmSync(raw);

  // The looks of the search as the canvas shows them, with whether the sheet gave way.
  await page.evaluate(() => {
    globalThis.traceLooks = [];
    window.app.onNestProgress(async (look) => {
      if (look?.kind === "trace") {
        const seen = {
          stage: look.stage,
          window: look.window === true,
          sheet: document.querySelector("#laser-sheet")?.open === true,
          paths: 0,
        };
        globalThis.traceLooks.push(seen);
        // A look comes as what it changes in the document that the window has: its
        // layers whole, or each by its place before, by runs of the ids before or whole.
        const layers = look.document?.layers ?? look.patch.fields.layers;
        const last = look.patch?.layers?.at(-1);
        const count = (objects) =>
          objects.reduce(
            (sum, each) => sum + (typeof each === "string" ? 1 : each[1]),
            0,
          );
        seen.paths = layers
          ? (layers.at(-1)?.objects.length ?? 0)
          : typeof last === "object"
            ? count(last.layer.objects)
            : ((await window.app.document()).layers.at(last ?? -1)?.objects
                .length ?? 0);
      }
    });
  });
  const looks = () =>
    page.evaluate(() => {
      const seen = globalThis.traceLooks;
      globalThis.traceLooks = [];
      return seen;
    });
  const grownExact = (seen) =>
    ["rough", "rim", "fitted"].every((stage) =>
      seen.some((look) => look.stage === stage && look.paths === 1),
    );
  const status = () =>
    page.evaluate(
      () =>
        document.querySelector('#laser-sheet [role="status"]')?.textContent ??
        "",
    );
  const german =
    (await page.evaluate(() => document.documentElement.lang)) === "de";
  /** How far an outline on the canvas lies from the arch, the scan's corner given. */
  const offBy = (loops, [x0, y0]) =>
    outlineError(
      [truth],
      loops.map((loop) => loop.map(([x, y]) => [x - x0, y - y0])),
    );
  try {
    await app.evaluate((_, folder) => {
      process.env.PROMPTLINE_STUDIO_STAND_IN = folder;
    }, studio);
    // A drawing of its own: a layer that the O1 prints, and a picture on it.
    const refused = await page.evaluate(async () => {
      const shown = await window.app.document();
      const canvas = document.createElement("canvas");
      [canvas.width, canvas.height] = [200, 100];
      const context = canvas.getContext("2d");
      const gradient = context.createLinearGradient(0, 0, 200, 100);
      gradient.addColorStop(0, "#1c7ed6");
      gradient.addColorStop(1, "#f59f00");
      context.fillStyle = gradient;
      context.fillRect(0, 0, 200, 100);
      return window.app.edit("A picture for the night light", [
        ...Object.keys(shown.objects).map((id) => ({
          type: "remove-object",
          id,
        })),
        ...(shown.bed ? [{ type: "set-bed", bed: null }] : []),
        ...(shown.plates ? [{ type: "set-plates", plates: 1 }] : []),
        {
          type: "add-layer",
          layer: {
            id: "trace-print",
            name: "Print",
            visible: true,
            locked: false,
            process: "print-and-cut",
            objects: [],
          },
          index: 0,
        },
        {
          type: "add-object",
          layer: "trace-print",
          index: 0,
          object: {
            id: "trace-picture",
            kind: "image",
            name: "Night sky",
            transform: [1, 0, 0, 1, 20, 20],
            style: { fill: null, stroke: null, strokeWidth: 0 },
            process: null,
            width: 40,
            height: 20,
            src: canvas.toDataURL("image/png"),
          },
        },
      ]);
    });
    expect(!refused, `The night light's picture was refused: ${refused}.`);

    // 1. Fetch last scan in the O1's sheet: the arch is found by its rim, the canvas
    // showing it grow exact while the sheet gives way.
    await page.click('[data-command="laser"]');
    await page.waitForSelector(
      '#laser-sheet[open] [data-laser="use:o1"]:not([disabled])',
      { timeout: 15_000 },
    );
    await page.click('#laser-sheet [data-laser="use:o1"]');
    await page.waitForSelector(
      '#laser-sheet [data-laser="board-scan"]:not([disabled])',
      { timeout: 15_000 },
    );
    await page.click('#laser-sheet [data-laser="board-scan"]');
    const scannedSaid = german
      ? /1 Materialst/
      : /Found 1 piece\(s\) of material/;
    await page
      .waitForFunction(
        (said) =>
          new RegExp(said).test(
            document.querySelector('#laser-sheet [role="status"]')
              ?.textContent ?? "",
          ) && document.querySelector("#laser-sheet")?.open,
        scannedSaid.source,
        { timeout: 60_000 },
      )
      .catch(() => {});
    const scanned = await read();
    const fetchLooks = await looks();
    const photo = scanned.bed?.photo;
    const piece = scanned.bed?.pieces?.[0];
    const fetched =
      photo && piece ? offBy(piece, [photo.x, photo.y]) : { rms: 9, max: 9 };
    expect(
      scannedSaid.test(await status()) &&
        photo?.camera === "board" &&
        scanned.bed?.pieces?.length === 1 &&
        fetched.rms <= 0.2 &&
        grownExact(fetchLooks) &&
        fetchLooks.every((look) => look.window && !look.sheet),
      `Fetch last scan found the clear arch ${JSON.stringify({ status: await status(), fetched, pieces: scanned.bed?.pieces?.length, fetchLooks })}.`,
    );

    // 2. Trace blank, and one click on the arch: its outline as a traced helper.
    const clickAt = async ([x, y]) => {
      const box = await page.locator("#canvas").boundingBox();
      const [scale, offsetX, offsetY] = (
        await page.$eval("#canvas", (canvas) => canvas.dataset.view)
      )
        .split(",")
        .map(Number);
      await page.mouse.click(
        box.x + offsetX + x * scale,
        box.y + offsetY + y * scale,
      );
    };
    const corner = await page.evaluate(async () => {
      const shown = await window.app.document();
      return [shown.bed.photo.x, shown.bed.photo.y];
    });
    const stepsBefore = await steps();
    await page.click('#laser-sheet [data-laser="board-trace"]');
    await page.waitForFunction(
      () => !document.querySelector("#laser-sheet")?.open,
      undefined,
      { timeout: 10_000 },
    );
    await clickAt([corner[0] + 162, corner[1] + 60]);
    const tracedSaid = german
      ? /Rohling erfasst: \d+ Linie/
      : /Blank traced: \d+ line/;
    await page
      .waitForFunction(
        (said) =>
          new RegExp(said).test(
            document.querySelector('#laser-sheet [role="status"]')
              ?.textContent ?? "",
          ) && document.querySelector("#laser-sheet")?.open,
        tracedSaid.source,
        { timeout: 60_000 },
      )
      .catch(() => {});
    const clicked = await read();
    const clickLooks = await looks();
    const outline = Object.values(clicked.objects).find(
      (object) => object.traced === true,
    );
    const tracedPieces = clicked.bed?.pieces ?? [];
    const onBed = tracedPieces[0]
      ? offBy(tracedPieces[0], corner)
      : { rms: 9, max: 9 };
    expect(
      tracedSaid.test(await status()) &&
        outline?.kind === "path" &&
        outline.helper === true &&
        tracedPieces.length === 1 &&
        onBed.rms <= 0.2 &&
        (await steps()) === stepsBefore + 1 &&
        grownExact(clickLooks),
      `Trace blank and a click traced ${JSON.stringify({ status: await status(), outline: outline?.name, onBed, clickLooks })}.`,
    );

    // 3. The window fits the picture onto the traced blank: Place on blanks.
    await callTool(client, "select_objects", { ids: ["trace-picture"] });
    await page.click('#laser-sheet [data-laser="board-blanks"]');
    const blanksSaid = german
      ? /Das Design liegt auf 1 Rohling\(en\)/
      : /The design lies on 1 blank\(s\)/;
    await page
      .waitForFunction(
        (said) =>
          new RegExp(said).test(
            document.querySelector('#laser-sheet [role="status"]')
              ?.textContent ?? "",
          ),
        blanksSaid.source,
        { timeout: 60_000 },
      )
      .catch(() => {});
    expect(
      blanksSaid.test(await status()),
      `Place on blanks on the traced arch said "${await status()}".`,
    );
    await page.evaluate(() => window.app.undo());
    await page.click('#laser-sheet [data-laser="close"]');

    // 4. The chat: trace_blank at the same point, then the picture onto its outline.
    const chatTraced = await callTool(client, "trace_blank", {
      x: corner[0] + 162,
      y: corner[1] + 60,
    });
    const blank = chatTraced.blanks?.[0];
    expect(
      chatTraced.blanks?.length === 1 &&
        blank.rms <= 0.15 &&
        blank.lines + blank.arcs + blank.curves > 0 &&
        typeof chatTraced.time === "number",
      `trace_blank answered ${JSON.stringify(chatTraced)}.`,
    );
    const put = await callTool(client, "put_picture_on_part", {
      picture: "trace-picture",
      part: blank.id,
      engrave: false,
    });
    expect(
      put.id === "trace-picture" &&
        Math.abs(put.x + put.width / 2 - (corner[0] + 162)) < 5,
      `put_picture_on_part on the traced arch answered ${JSON.stringify(put)}.`,
    );

    // 5. An outline drawn by hand on the scan is refused, naming trace_blank.
    await page.evaluate(
      ([x0, y0]) =>
        window.app.edit("An outline drawn by hand", [
          {
            type: "add-object",
            layer: "trace-print",
            index: 0,
            object: {
              id: "trace-by-hand",
              kind: "rect",
              name: "Arch by hand",
              transform: [1, 0, 0, 1, x0 + 139, y0 + 29],
              style: { fill: null, stroke: "#ff0000", strokeWidth: 0.2 },
              process: null,
              helper: true,
              width: 46,
              height: 58,
              cornerRadius: 20,
            },
          },
        ]),
      corner,
    );
    const byHand = await client.callTool({
      name: "put_picture_on_part",
      arguments: { picture: "trace-picture", part: "trace-by-hand" },
    });
    expect(
      byHand.isError && /trace_blank/.test(textOf(byHand)),
      `put_picture_on_part on an outline drawn by hand answered ${textOf(byHand)}.`,
    );
  } finally {
    await app.evaluate(() => {
      delete process.env.PROMPTLINE_STUDIO_STAND_IN;
    });
    rmSync(studio, { recursive: true, force: true });
    await page.evaluate(() => {
      document.querySelector("#laser-sheet")?.close();
    });
    for (let left = 20; left > 0 && (await steps()) > before.steps; left -= 1) {
      await page.evaluate(() => window.app.undo());
    }
    await client.close();
  }
  const after = await page.evaluate(async () => {
    const { groups, ...rest } = await window.app.document();
    return JSON.stringify(
      Object.keys(groups ?? {}).length > 0 ? { ...rest, groups } : rest,
    );
  });
  expect(
    after === before.json,
    "Undo didn't bring the drawing back from tracing the blank.",
  );
  console.log(
    `The exact outline of a clear blank checked in ${Date.now() - started} ms.`,
  );
}
