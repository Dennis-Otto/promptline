// The O1 in the walk: its prints, its passes and its series. A stand-in answers for
// it. test/e2e.mjs walks them.

import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { unzipSync } from "fflate";
import { callTool, expect, mcpClient } from "./e2e-help.mjs";
import { removeFolder } from "./remove-folder.mjs";

/**
 * The series on the O1's board, on xTool Studio's last scan of the small board, made up
 * here (PROMPTLINE_STUDIO_STAND_IN): a design onto four loose blanks, one of them
 * turned and one round; the prints of three parts that the X1 cut onto those that lie
 * on the board, one turned, one turned over, one missing and a disc of offcut beside
 * them; a jig made from a blank selected, kept as a template, brought back and filled;
 * and a nesting within the sheet that the O1 and the X1 share. Each from the window's
 * O1 sheet or inspector and from the chat, the prints gliding onto their places on the
 * canvas, and each one step that undo takes back. No device is reached.
 */
export async function o1SeriesSteps(page, app) {
  const client = await mcpClient(page, "e2e-o1-series");
  if (!client) {
    return;
  }
  const started = Date.now();
  const call = (name, input = {}) => callTool(client, name, input);
  const refusal = async (name, input = {}) => {
    const answer = await client.callTool({ name, arguments: input });
    return answer.isError
      ? (answer.content.find((each) => each.type === "text")?.text ?? "")
      : null;
  };
  const before = await page.evaluate(async () => {
    const shown = await window.app.document();
    const { groups, ...rest } = shown;
    const json = JSON.stringify(
      Object.keys(groups ?? {}).length > 0 ? { ...rest, groups } : rest,
    );
    const steps = (await window.app.history()).done.length;
    return { json, steps };
  });
  const refused = await page.evaluate(async () => {
    const shown = await window.app.document();
    // Two layers, one that the X1 cuts and one that the O1 prints, and a logo on it.
    const square = (id, name, x, y, size) => ({
      type: "add-object",
      layer: "series-print",
      index: 0,
      object: {
        id,
        kind: "rect",
        name,
        transform: [1, 0, 0, 1, x, y],
        style: { fill: "#1c7ed6", stroke: null, strokeWidth: 0 },
        process: null,
        width: size,
        height: size,
        cornerRadius: 0,
      },
    });
    const layer = (id, name, process) => ({
      type: "add-layer",
      layer: { id, name, visible: true, locked: false, process, objects: [] },
      index: 0,
    });
    return window.app.edit("Layers for the O1's series", [
      ...Object.keys(shown.objects).map((id) => ({
        type: "remove-object",
        id,
      })),
      ...(shown.bed ? [{ type: "set-bed", bed: null }] : []),
      ...(shown.plates ? [{ type: "set-plates", plates: 1 }] : []),
      {
        type: "set-artboard",
        artboard: { width: 615, height: 320, machine: "x1" },
      },
      layer("series-cut", "Series cut", "cut"),
      layer("series-print", "Series print", "print-and-cut"),
      // Within the O1's large board too, which the O1 chosen in its sheet makes of it.
      square("series-logo", "Logo", 150, 200, 10),
    ]);
  });
  expect(!refused, `The parts of the O1's series were refused: ${refused}.`);
  const german =
    (await page.evaluate(() => document.documentElement.lang)) === "de";
  const status = () =>
    page.evaluate(
      () =>
        document.querySelector('#laser-sheet [role="status"]')?.textContent ??
        "",
    );
  const undo = () => page.evaluate(() => window.app.undo());
  // The looks of the glides, with whether the O1's sheet gave way to the canvas.
  await page.evaluate(() => {
    globalThis.seriesLooks = [];
    window.app.onNestProgress((look) =>
      globalThis.seriesLooks.push(
        look?.kind === "glide"
          ? {
              what: look.what,
              done: look.done,
              of: look.of,
              window: look.window === true,
              sheet: document.querySelector("#laser-sheet")?.open === true,
              title: document.querySelector("#nest-look")?.textContent ?? "",
            }
          : null,
      ),
    );
  });
  const glides = () => page.evaluate(() => globalThis.seriesLooks);
  /** Three parts that the X1 cuts on the plate shown, a print on each. */
  const drawParts = () =>
    page.evaluate(() => {
      const path = (id, name, d, x, y) => ({
        type: "add-object",
        layer: "series-cut",
        index: 0,
        object: {
          id,
          kind: "path",
          name,
          d,
          transform: [1, 0, 0, 1, x, y],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: null,
        },
      });
      const square = (id, name, x, y, size) => ({
        type: "add-object",
        layer: "series-print",
        index: 0,
        object: {
          id,
          kind: "rect",
          name,
          transform: [1, 0, 0, 1, x, y],
          style: { fill: "#1c7ed6", stroke: null, strokeWidth: 0 },
          process: null,
          width: size,
          height: size,
          cornerRadius: 0,
        },
      });
      return window.app.edit("Parts that the X1 cut", [
        path(
          "series-ell",
          "Ell",
          "M0 0 L80 0 L80 24 L28 24 L28 68 L0 68 Z",
          20,
          20,
        ),
        path("series-flag", "Flag", "M0 0 L72 12 L60 44 L16 60 Z", 120, 20),
        path(
          "series-boot",
          "Boot",
          "M0 0 L36 0 L36 52 L88 52 L88 80 L0 80 Z",
          220,
          20,
        ),
        square("series-ell-print", "Ell print", 24, 24, 8),
        square("series-flag-print", "Flag print", 140, 40, 8),
        square("series-boot-print", "Boot print", 228, 80, 8),
      ]);
    });
  const studio = mkdtempSync(path.join(tmpdir(), "promptline-o1-series-"));
  const scanFolder = path.join(
    studio,
    "DT002/diagnostic/O1/backup/board-background/small-board/UV_PRINT/02_UV_PRINT_getACBSImage/output",
  );
  mkdirSync(scanFolder, { recursive: true });
  /**
   * Writes xTool Studio's last scan of the small board, 2 pixels per mm and 5 mm
   * beyond its edges: its grey, and white shapes on it, each a polygon or a disc in mm.
   */
  const writeScan = async (shapes) => {
    const jpeg = await app.evaluate(({ nativeImage }, shapes) => {
      const [width, height] = [680, 264];
      const inside = (shape, u, v) => {
        if (shape.disc) {
          const [x, y, radius] = shape.disc;
          return (u - x) ** 2 + (v - y) ** 2 <= radius * radius;
        }
        let odd = false;
        const points = shape.polygon;
        for (
          let at = 0, back = points.length - 1;
          at < points.length;
          back = at++
        ) {
          const [x0, y0] = points[at];
          const [x1, y1] = points[back];
          if (
            y0 > v !== y1 > v &&
            u < ((x1 - x0) * (v - y0)) / (y1 - y0) + x0
          ) {
            odd = !odd;
          }
        }
        return odd;
      };
      const bitmap = Buffer.alloc(width * height * 4);
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          const [u, v] = [(x + 0.5) / 2 - 5, (y + 0.5) / 2 - 5];
          const onBoard = u >= 0 && v >= 0 && u < 330 && v < 122;
          const [red, green, blue] = !onBoard
            ? [20, 20, 20]
            : shapes.some((shape) => inside(shape, u, v))
              ? [235, 235, 232]
              : [84, 84, 84];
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
    }, shapes);
    writeFileSync(path.join(scanFolder, "1.jpeg"), Buffer.from(jpeg, "base64"));
  };
  /** Points turned by degrees about the origin, turned over first where flipped, their box's corner at x, y. */
  const laidOut = (points, turn, flip, x, y) => {
    const angle = (turn * Math.PI) / 180;
    const turned = points.map(([px, py]) => {
      const u = flip ? -px : px;
      return [
        Math.cos(angle) * u - Math.sin(angle) * py,
        Math.sin(angle) * u + Math.cos(angle) * py,
      ];
    });
    const left = Math.min(...turned.map(([px]) => px));
    const top = Math.min(...turned.map(([, py]) => py));
    return turned.map(([px, py]) => [px - left + x, py - top + y]);
  };
  const tag = [
    [0, 0],
    [30, 0],
    [30, 50],
    [0, 50],
  ];
  const openO1Sheet = async () => {
    await page.click('[data-command="laser"]');
    await page.waitForSelector(
      '#laser-sheet[open] [data-laser="use:o1"]:not([disabled])',
      { timeout: 15_000 },
    );
    await page.click('#laser-sheet [data-laser="use:o1"]');
    await page.waitForSelector(
      '#laser-sheet [data-laser="board-blanks"]:not([disabled])',
      { timeout: 15_000 },
    );
  };
  /** Clicks a series of the O1's sheet and waits until its sheet says what came of it. */
  const series = async (action, said) => {
    await page.evaluate(() => {
      globalThis.seriesLooks = [];
    });
    const steps = (await page.evaluate(() => window.app.history())).done.length;
    await page.click(`#laser-sheet [data-laser="${action}"]`);
    await page
      .waitForFunction(
        (said) =>
          new RegExp(said).test(
            document.querySelector('#laser-sheet [role="status"]')
              ?.textContent ?? "",
          ) && document.querySelector("#laser-sheet")?.open,
        said.source,
        { timeout: 30_000 },
      )
      .catch(() => {});
    const text = await status();
    const after = (await page.evaluate(() => window.app.history())).done.length;
    expect(
      said.test(text) && after === steps + 1,
      `The O1's ${action} said "${text}", ${after - steps} step(s).`,
    );
  };
  try {
    await app.evaluate((_, folder) => {
      process.env.PROMPTLINE_STUDIO_STAND_IN = folder;
    }, studio);

    // 1. A design onto loose blanks: four on the small board, the second lying across,
    // the third turned by 30°, the fourth round.
    await writeScan([
      { polygon: laidOut(tag, 0, false, 20, 30) },
      { polygon: laidOut(tag, 90, false, 75, 45) },
      { polygon: laidOut(tag, 30, false, 160, 32) },
      { disc: [270, 61, 22] },
    ]);
    // The logo alone on the plate shown is the design, nothing selected.
    await call("select_objects", { none: true });
    await openO1Sheet();
    const blanksSaid = german
      ? /Das Design liegt auf 4 Rohlingen, auf Platte 2\./
      : /The design lies on 4 blanks, on plate 2\./;
    await series("board-blanks", blanksSaid);
    const blanksLooks = await glides();
    const onBlanks = await page.evaluate(async () => {
      const shown = await window.app.document();
      return {
        copies: Object.values(shown.objects).filter((object) =>
          /^Logo \d$/.test(object.name),
        ).length,
        machine: shown.plateMachines?.[1],
        camera: shown.bed?.photo?.camera,
      };
    });
    const frames = blanksLooks.filter((look) => look);
    expect(
      onBlanks.copies === 4 &&
        onBlanks.machine === "o1-small" &&
        onBlanks.camera === "board" &&
        frames.length === 11 &&
        frames.every(
          (look, at) =>
            look.what === "blanks" &&
            look.window &&
            !look.sheet &&
            look.done === at &&
            look.title.length > 0,
        ) &&
        blanksLooks.at(-1) === null,
      `The design didn't glide onto the blanks: ${JSON.stringify({ onBlanks, blanksLooks })}`,
    );
    // The next round of the series: three new blanks laid elsewhere and scanned, the same
    // button again. The design goes onto them, and the prints of the round before are gone.
    await writeScan([
      { polygon: laidOut(tag, 0, false, 40, 40) },
      { polygon: laidOut(tag, 0, false, 110, 30) },
      { polygon: laidOut(tag, 90, false, 200, 45) },
    ]);
    await series(
      "board-blanks",
      german
        ? /Das Design liegt auf 3 Rohlingen, auf Platte 2\..* Die Drucke der letzten Runde sind weg\./
        : /The design lies on 3 blanks, on plate 2\..* The prints of the round before are gone\./,
    );
    const secondRound = await page.evaluate(async () => {
      const { objects, series } = await window.app.document();
      return {
        logos: Object.values(objects).filter((object) =>
          /^Logo( \d)?$/.test(object.name),
        ).length,
        design: series?.design,
      };
    });
    expect(
      // The logo itself on the plate of the X1, and one print on each of the three.
      secondRound.logos === 4 &&
        JSON.stringify(secondRound.design) === '["series-logo"]',
      `After the second round the drawing holds ${JSON.stringify(secondRound)}.`,
    );
    await undo();
    await writeScan([
      { polygon: laidOut(tag, 0, false, 20, 30) },
      { polygon: laidOut(tag, 90, false, 75, 45) },
      { polygon: laidOut(tag, 30, false, 160, 32) },
      { disc: [270, 61, 22] },
    ]);
    await undo();
    await page.click('#laser-sheet [data-laser="close"]');
    // The chat, the same: the newest scan fetched, and one step.
    const placed = await call("place_on_blanks", {
      ids: ["series-logo"],
      fetch: true,
    });
    expect(
      placed.blanks === 4 && placed.plate === 2 && placed.copies.length === 4,
      `place_on_blanks placed ${JSON.stringify(placed)}.`,
    );
    await call("undo");

    // 2. The prints onto the parts that the X1 cut: the ell turned by 33°, the flag
    // turned over, the boot missing, and a disc of offcut beside them, each larger than
    // a coin, below which the scan finds no material.
    await drawParts();
    await writeScan([
      {
        polygon: laidOut(
          [
            [0, 0],
            [80, 0],
            [80, 24],
            [28, 24],
            [28, 68],
            [0, 68],
          ],
          33,
          false,
          12,
          8,
        ),
      },
      {
        polygon: laidOut(
          [
            [0, 0],
            [72, 12],
            [60, 44],
            [16, 60],
          ],
          -70,
          true,
          140,
          20,
        ),
      },
      { disc: [290, 60, 16] },
    ]);
    // Without a scan under the drawing, the chat is told how to get one.
    const noScan = await refusal("print_onto_cut_parts");
    expect(
      /fetch_o1_scan puts the newest under it/.test(noScan ?? ""),
      `print_onto_cut_parts without a scan said ${noScan}.`,
    );
    await openO1Sheet();
    const partsSaid = german
      ? /Drucke liegen auf 1 von 3 Teilen, auf Platte 2\. Nicht auf der Platte: Teil 3\. Umgedreht: Teil 2\./
      : /Prints lie on 1 of 3 parts, on plate 2\. Not on the board: part 3\. Turned over: part 2\./;
    await series("board-parts", partsSaid);
    const partsLooks = (await glides()).filter((look) => look);
    expect(
      partsLooks.length === 11 &&
        partsLooks.every((look) => look.what === "parts" && !look.sheet),
      `The prints didn't glide onto the parts: ${JSON.stringify(partsLooks)}`,
    );
    await undo();
    await page.click('#laser-sheet [data-laser="close"]');
    const printed = await call("print_onto_cut_parts", { fetch: true });
    expect(
      printed.parts === 3 &&
        printed.printed === 1 &&
        JSON.stringify(printed.missing) === "[3]" &&
        JSON.stringify(printed.turned) === "[2]" &&
        printed.strangers === 1,
      `print_onto_cut_parts printed ${JSON.stringify(printed)}.`,
    );
    // The bar of the steps goes on with the board's print: the cut plate's steps are done.
    const states = await page.evaluate(
      async () => (await window.app.document()).workflow?.states ?? {},
    );
    expect(
      states["0:o1"] === "done" && states["0:x1"] === "done",
      `The steps of the cut plate are ${JSON.stringify(states)}.`,
    );
    await call("undo");
    const mirrored = await call("print_onto_cut_parts", {
      fetch: true,
      mirrored: true,
    });
    expect(
      mirrored.printed === 2,
      `print_onto_cut_parts mirrored printed ${JSON.stringify(mirrored)}.`,
    );
    await call("undo");
    await undo();

    // 3. A jig: from the tag selected in the window, then filled with the logo where
    // it lies against its corner stop, the scan not showing it.
    await page.evaluate(() =>
      window.app.edit("The tag", [
        {
          type: "add-object",
          layer: "series-cut",
          index: 0,
          object: {
            id: "series-tag",
            kind: "rect",
            name: "Tag",
            transform: [1, 0, 0, 1, 240, 150],
            style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
            process: null,
            width: 30,
            height: 50,
            cornerRadius: 0,
          },
        },
      ]),
    );
    await call("select_objects", { ids: ["series-tag"] });
    await openO1Sheet();
    const jigSaid = german
      ? /Eine Schablone von [\d,]+ × [\d,]+ mm mit \d+ Aussparung(?:en)?, auf Platte 2/
      : /A jig of [\d.]+ × [\d.]+ mm with \d+ pockets?, on plate 2/;
    await series("board-jig", jigSaid);
    const jigged = await page.evaluate(async () => {
      const shown = await window.app.document();
      const jig = Object.values(shown.groups ?? {}).find((group) => group.jig);
      return {
        pockets: jig?.jig?.pockets.length ?? 0,
        board: jig?.jig?.board,
        name: jig?.name,
      };
    });
    expect(
      jigged.pockets >= 4 &&
        jigged.board === "o1-small" &&
        /^Jig for \d+ blanks$/.test(jigged.name ?? ""),
      `The window's jig is ${JSON.stringify(jigged)}.`,
    );
    await call("select_objects", { ids: ["series-logo"] });
    const fillSaid = german
      ? /Das Design liegt in \d+ Aussparung(?:en)?, auf Platte 3, die Schablone am Eckanschlag\./
      : /The design lies in \d+ pockets?, on plate 3, the jig against its corner stop\./;
    await series("board-jig-fill", fillSaid);
    const jigLooks = (await glides()).filter((look) => look);
    expect(
      jigLooks.length === 11 && jigLooks.every((look) => look.what === "jig"),
      `The logo didn't glide into the pockets: ${JSON.stringify(jigLooks)}`,
    );
    await undo();
    await undo();
    await page.click('#laser-sheet [data-laser="close"]');
    // The chat: a jig of four pockets, kept as a template, brought back and filled.
    const made = await call("make_jig", { ids: ["series-tag"], count: 4 });
    expect(
      made.pockets === 4 && made.board === "o1",
      `make_jig made ${JSON.stringify(made)}.`,
    );
    const jigIds = await page.evaluate(async (group) => {
      const shown = await window.app.document();
      return Object.values(shown.objects)
        .filter((object) => object.group === group)
        .map((object) => object.id);
    }, made.group);
    await call("save_template", { name: "E2E jig", ids: jigIds });
    await call("undo");
    await call("insert_template", { name: "E2E jig" });
    const filled = await call("fill_jig", {
      ids: ["series-logo"],
      by: "stop",
    });
    expect(
      filled.pockets === 4 &&
        filled.by === "stop" &&
        filled.copies.length === 4,
      `fill_jig from the template filled ${JSON.stringify(filled)}.`,
    );
    await page.evaluate(async () => {
      const kept = (await window.app.templates()).find(
        (template) => template.name === "E2E jig",
      );
      if (kept) {
        await window.app.deleteTemplate(kept.id);
      }
    });
    await call("undo");
    await call("undo");

    // 4. Ten parts of 100 mm nested within the sheet that the O1 and the X1 share,
    // a plate of the O1's large board beside the X1's: nine to a plate of 330 × 320
    // mm, its corners marked.
    await page.evaluate(() =>
      window.app.edit("Parts for one sheet", [
        // The first plate on the X1 again, which the O1 chosen in its sheet changed.
        {
          type: "set-artboard",
          artboard: { width: 615, height: 320, machine: "x1" },
        },
        { type: "set-plates", plates: 2, machines: ["", "o1"] },
        ...Array.from({ length: 10 }, (_, at) => ({
          type: "add-object",
          layer: "series-cut",
          index: 0,
          object: {
            id: `series-square-${at}`,
            kind: "rect",
            name: `Square ${at + 1}`,
            transform: [1, 0, 0, 1, 3000 + at * 120, 3000],
            style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
            process: null,
            width: 100,
            height: 100,
            cornerRadius: 0,
          },
        })),
      ]),
    );
    const squares = Array.from(
      { length: 10 },
      (_, at) => `series-square-${at}`,
    );
    const onSheet = async () =>
      page.evaluate(async () => {
        const shown = await window.app.document();
        return {
          plates: shown.plates ?? 1,
          marks: Object.values(shown.groups ?? {}).filter((group) =>
            /^(Sheet|Bogen) 330 × 320/.test(group.name),
          ).length,
        };
      });
    const nested = await call("nest_objects", {
      ids: squares,
      sheet: ["o1", "x1"],
    });
    const chatSheet = await onSheet();
    expect(
      nested.left === 0 &&
        nested.plates === 2 &&
        nested.sheet?.width === 330 &&
        nested.sheet?.height === 320 &&
        chatSheet.marks === 2,
      `nest_objects on the shared sheet: ${JSON.stringify({ nested, chatSheet })}`,
    );
    await call("undo");
    // The window: the squares selected, More, Nest on One Sheet.
    await call("select_objects", { ids: squares });
    await page.click('[data-panel="inspector"]');
    if (
      (await page.$('#panel-inspector [data-more][aria-expanded="false"]')) !==
      null
    ) {
      await page.click("#panel-inspector [data-more]");
    }
    const sheetButton = '#panel-inspector [data-act="nest:sheet"]';
    await page.waitForSelector(sheetButton);
    const buttonLabel = await page.textContent(sheetButton);
    expect(
      /O1 \+ X1 \(330 × 320 mm\)/.test(buttonLabel ?? ""),
      `The button of the sheet says "${buttonLabel}".`,
    );
    await page.click(sheetButton);
    // The nesting runs beside the main process: its step comes once it ends.
    for (let tries = 0; tries < 600; tries += 1) {
      const last = await page.evaluate(
        async () => (await window.app.history()).done.at(-1)?.label ?? "",
      );
      if (/^Nest \d+ part/.test(last)) {
        break;
      }
      await page.waitForTimeout(100);
    }
    const windowSheet = await onSheet();
    const nestedBy = await page.evaluate(async () => {
      const shown = await window.app.document();
      return {
        steps: (await window.app.history()).done
          .slice(-3)
          .map((step) => step.label),
        groups: Object.values(shown.groups ?? {}).map((group) => group.name),
        machines: shown.plateMachines,
        artboard: shown.artboard,
        selected: document.querySelector("#canvas")?.dataset.selected,
      };
    });
    expect(
      windowSheet.marks === 2 && windowSheet.plates === 2,
      `The window's nesting on the shared sheet: ${JSON.stringify({ ...windowSheet, ...nestedBy })}`,
    );
    await undo();
  } finally {
    await app.evaluate(() => {
      delete process.env.PROMPTLINE_STUDIO_STAND_IN;
    });
    rmSync(studio, { recursive: true, force: true });
    await page.evaluate(() => {
      document.querySelector("#laser-sheet")?.close();
    });
    // Undo, step by step, to before the parts were drawn.
    const done = async () =>
      (await page.evaluate(() => window.app.history())).done.length;
    for (let left = 40; left > 0 && (await done()) > before.steps; left -= 1) {
      await undo();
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
    "Undo didn't bring the drawing back from the O1's series.",
  );
  console.log(`The O1's series checked in ${Date.now() - started} ms.`);
}

/**
 * The prints of a picture on the O1, as the user makes a night light of clear acrylic
 * printed from behind: a synthetic night sky over the sea, with stars of a white middle
 * and a boat, on a plate of the O1. In the inspector the preset Acrylic from behind gives
 * it a print of colour and one of white, both mirrored; the colour picker of the mask
 * takes the sky and the sea off the white, whose stars keep their middles as the holes
 * are filled, and the canvas shows the mask as it changes. Open all gives xTool Studio a
 * project for each print, through the stand-in, no dialog and no xTool Studio: the second
 * holds white ink alone, over the picture with the sky and the sea clear. Then the chat
 * does the same on a second picture in three calls, and a shape filled white is refused,
 * naming the passes.
 */
export async function o1PassesSteps(page, app) {
  const folder = mkdtempSync(path.join(tmpdir(), "promptline-o1-passes-"));
  const standIn = path.join(folder, "opened.txt");
  const opened = () =>
    existsSync(standIn)
      ? readFileSync(standIn, "utf8").split("\n").filter(Boolean)
      : [];
  const got = async (count) => {
    const until = Date.now() + 30_000;
    while (opened().length < count && Date.now() < until) {
      await page.waitForTimeout(50);
    }
    expect(
      opened().length === count,
      `xTool Studio got ${JSON.stringify(opened())}, not ${count} file(s).`,
    );
    return opened().slice(-count);
  };
  /** The profiles and the pictures of a project of xTool Studio. */
  const xsOf = (file) => {
    const files = unzipSync(readFileSync(file));
    const json = (name) =>
      JSON.parse(Buffer.from(files[name]).toString("utf8"));
    const canvas = json("project.json").activeCanvasId;
    const { displays } = json(`canvases/${canvas}/displays-0.json`);
    return {
      inks: Object.values(json("profiles.json").profiles).map(
        (profile) => profile.values.inkMode,
      ),
      // The alignment marks that the file prints, each its white and its black.
      marks: displays.filter((display) =>
        /^(Alignment mark|Ausrichtmarke)/.test(display.name),
      ).length,
      pictures: displays
        .filter((display) => display.resourcePath)
        .map(
          (display) =>
            `data:image/png;base64,${Buffer.from(files[display.resourcePath]).toString("base64")}`,
        ),
    };
  };
  /** How clear a picture is at points given as shares of its width and height. */
  const alphasAt = (src, points) =>
    page.evaluate(
      async ({ src, points }) => {
        // The page may fetch no data URL: its bytes, decoded as a PNG.
        const bytes = Uint8Array.from(
          atob(src.slice(src.indexOf(",") + 1)),
          (character) => character.charCodeAt(0),
        );
        const bitmap = await createImageBitmap(
          new Blob([bytes], { type: "image/png" }),
        );
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
        const context = canvas.getContext("2d");
        context.drawImage(bitmap, 0, 0);
        return points.map(([x, y]) => {
          const data = context.getImageData(
            Math.floor(x * bitmap.width),
            Math.floor(y * bitmap.height),
            1,
            1,
          ).data;
          return data[3];
        });
      },
      {
        src: src.startsWith("data:") ? src : `data:image/png;base64,${src}`,
        points,
      },
    );
  await page.evaluate(() => window.app.project("new-tab"));
  const { active: tab } = await page.evaluate(() => window.app.tabs());
  const before = await app.evaluate(
    ({ dialog }, { standIn, project }) => {
      globalThis.o1PassesSave = dialog.showSaveDialog;
      dialog.showSaveDialog = async () => ({
        canceled: false,
        filePath: project,
      });
      const was = process.env.PROMPTLINE_XTOOL_STAND_IN ?? null;
      process.env.PROMPTLINE_XTOOL_STAND_IN = standIn;
      return was;
    },
    { standIn, project: path.join(folder, "Night light.promptline") },
  );
  const client = await mcpClient(page, "e2e-o1-passes");
  try {
    // The night sky, 400 × 200 pixels for 40 × 20 mm, each colour a box of whole
    // pixels: sky, sea, two stars of yellow round a middle of paper white, a boat.
    const refused = await page.evaluate(async () => {
      const night = () => {
        const canvas = document.createElement("canvas");
        canvas.width = 400;
        canvas.height = 200;
        const context = canvas.getContext("2d");
        const box = (colour, x, y, width, height) => {
          context.fillStyle = colour;
          context.fillRect(x, y, width, height);
        };
        box("#0f1446", 0, 0, 400, 100);
        box("#0a3c78", 0, 100, 400, 100);
        box("#f0d25a", 90, 40, 20, 20);
        box("#fafaeb", 96, 46, 8, 8);
        box("#f0d25a", 290, 20, 16, 16);
        box("#fafaeb", 295, 25, 6, 6);
        box("#e6781e", 220, 115, 100, 30);
        return canvas.toDataURL("image/png");
      };
      const shown = await window.app.document();
      const picture = (id, x) => ({
        id,
        kind: "image",
        name: id,
        transform: [1, 0, 0, 1, x, 60],
        style: { fill: null, stroke: null, strokeWidth: 0 },
        process: null,
        width: 40,
        height: 20,
        src: night(),
      });
      return window.app.edit("A night light for the O1", [
        {
          type: "set-artboard",
          artboard: {
            ...shown.artboard,
            machine: "o1",
            width: 330,
            height: 420,
          },
        },
        {
          type: "add-layer",
          layer: {
            ...shown.layers[0],
            id: "night-print",
            name: "Night print",
            process: "print-and-cut",
            objects: [],
            visible: true,
            locked: false,
          },
          index: 0,
        },
        {
          type: "add-object",
          layer: "night-print",
          index: 0,
          object: picture("night-window", 50),
        },
        {
          type: "add-object",
          layer: "night-print",
          index: 1,
          object: picture("night-chat", 150),
        },
      ]);
    });
    expect(!refused, `The night light was refused: ${refused}.`);
    // As the user: the picture chosen, the preset gives it its two prints.
    await page.click('[data-panel="layers"]');
    await page.click('#layers .node[data-object="night-window"]');
    await page.click('[data-panel="inspector"]');
    await page.click('#panel-inspector [data-act="pass:preset:acrylic"]');
    const passesOf = (id) =>
      page.evaluate(
        async (id) => (await window.app.document()).objects[id].passes,
        id,
      );
    // The mask of the white, on the canvas: where the picture isn't paper white, and
    // the small holes of the stars' white middles filled by the preset: all of it.
    await page.waitForFunction(
      () => document.querySelector("#canvas")?.dataset.passShare === "100",
      undefined,
      { timeout: 15_000 },
    );
    const preset = await passesOf("night-window");
    expect(
      preset?.mirror === true &&
        preset.passes.map((pass) => pass.ink).join() === "color,white",
      `The preset gave ${JSON.stringify(preset)}.`,
    );
    // The picker takes the sky and the sea off, a click on each.
    await page.click('#panel-inspector [data-act="pass:tool:pick"]');
    const at = async ([x, y]) => {
      const box = await page.locator("#canvas").boundingBox();
      const [scale, offsetX, offsetY] = (
        await page.$eval("#canvas", (canvas) => canvas.dataset.view)
      )
        .split(",")
        .map(Number);
      return [box.x + offsetX + x * scale, box.y + offsetY + y * scale];
    };
    for (const [count, point] of [
      [1, [70, 62]],
      [2, [60, 77]],
    ]) {
      const [x, y] = await at(point);
      await page.mouse.click(x, y);
      await page.waitForFunction(
        async (count) =>
          (
            (await window.app.document()).objects["night-window"].passes
              .passes[1].mask.picks ?? []
          ).length === count,
        count,
        { timeout: 15_000 },
      );
    }
    // The holes of the stars filled up to 5 mm² rather than 3, in the field of the mask.
    await page.fill('#panel-inspector [data-pass-field="fillHoles"]', "5");
    await page.press('#panel-inspector [data-pass-field="fillHoles"]', "Tab");
    await page.waitForFunction(
      async () =>
        (await window.app.document()).objects["night-window"].passes.passes[1]
          .mask.fillHoles === 5,
      undefined,
      { timeout: 15_000 },
    );
    // The stars, their middles and the boat: 3656 of 80000 pixels.
    await page.waitForFunction(
      () => document.querySelector("#canvas")?.dataset.passShare === "4.6",
      undefined,
      { timeout: 15_000 },
    );
    const mask = (await passesOf("night-window")).passes[1].mask;
    expect(
      mask.picks.length === 2 && mask.picks.every((pick) => !pick.keep),
      `The picks of the white are ${JSON.stringify(mask.picks)}.`,
    );
    await page.click('#panel-inspector [data-act="pass:tool:pick"]');
    // The brush paints the mask, one stroke for each time that the pointer goes down,
    // as a step that undo takes back; its cursor goes with the picture.
    await page.click('#panel-inspector [data-act="pass:tool:brush"]');
    const passTool = (tool) =>
      page.waitForFunction(
        (tool) => document.querySelector("#canvas")?.dataset.passTool === tool,
        tool,
        { timeout: 5_000 },
      );
    const strokes = (count) =>
      page.waitForFunction(
        async (count) =>
          (
            (await window.app.document()).objects["night-window"].passes
              .passes[1].mask.strokes ?? []
          ).length === count,
        count,
        { timeout: 15_000 },
      );
    await passTool("brush");
    const [brushX, brushY] = await at([65, 70]);
    await page.mouse.move(brushX, brushY);
    await page.mouse.down();
    await page.mouse.move(brushX + 30, brushY, { steps: 4 });
    await page.mouse.up();
    await strokes(1);
    await page.evaluate(() => window.app.undo());
    await strokes(0);
    await page.evaluate(() => document.activeElement?.blur());
    await page.keyboard.press("Escape");
    await passTool("");
    await page.click('[data-panel="layers"]');
    await page.click('#layers .node[data-object="night-window"]');
    await page.click('[data-panel="inspector"]');
    await passTool("brush");
    await page.click('#panel-inspector [data-act="pass:tool:brush"]');
    await passTool("");
    // On the material, with the white; then back to the mask.
    await page.click('#panel-inspector [data-act="pass:look:white"]');
    await page.waitForFunction(
      () => document.querySelector("#canvas")?.dataset.passes === "white",
    );
    await page.click('#panel-inspector [data-act="pass:look:white"]');
    // Open all: a project for each print, saved beside the project, no dialog.
    await page.click('#panel-inspector [data-act="pass:open-all"]');
    const [colour, white] = await got(2);
    expect(
      /– (Print|Druck) 1 \((Colour|Farbe)\)\.xs$/.test(colour) &&
        /– (Print|Druck) 2 \((White|Weiß)\)\.xs$/.test(white),
      `xTool Studio got ${JSON.stringify(opened())}.`,
    );
    const colourXs = xsOf(colour);
    const whiteXs = xsOf(white);
    // The first print has both pictures, the one without passes as it always prints;
    // the second the white alone, of the picture with passes.
    expect(
      colourXs.inks.includes("C") &&
        colourXs.pictures.length === 2 &&
        whiteXs.inks.join() === "W",
      `The inks of the prints are ${JSON.stringify([colourXs.inks, whiteXs.inks])}.`,
    );
    // The white's picture, mirrored: clear sky and sea, the boat and a star's middle
    // white ink.
    const [sky, sea, boat, middle] = await alphasAt(whiteXs.pictures[0], [
      [0.5, 0.1],
      [0.75, 0.85],
      [1 - 0.675, 0.65],
      [1 - 0.25, 0.25],
    ]);
    expect(
      whiteXs.pictures.length === 1 &&
        sky === 0 &&
        sea === 0 &&
        boat === 255 &&
        middle === 255,
      `The white print is clear at ${[sky, sea, boat, middle]} (sky, sea, boat, star).`,
    );
    // As the chat agent: the same on the other picture in three calls.
    if (client) {
      const call = (name, input) => callTool(client, name, input);
      const made = await call("add_print_pass", {
        id: "night-chat",
        preset: "acrylic",
      });
      const masked = await call("set_pass_mask", {
        id: "night-chat",
        print: 2,
        take_off: [
          [170, 62],
          [160, 77],
        ],
        fill_holes: 5,
      });
      expect(
        made.passes.length === 2 && masked.passes[1].printsOnPercent === 4.6,
        `The chat's white prints on ${JSON.stringify(masked.passes)}.`,
      );
      const went = await call("open_in_xtool", { print: 2 });
      const again = (await got(3)).at(-1);
      const chatXs = xsOf(again);
      // Both pictures print their white now, each with the sky and the sea clear.
      const clear = await Promise.all(
        chatXs.pictures.map((picture) =>
          alphasAt(picture, [
            [0.5, 0.1],
            [1 - 0.675, 0.65],
          ]),
        ),
      );
      expect(
        went.opened &&
          went.print === 2 &&
          chatXs.inks.join() === "W" &&
          clear.length === 2 &&
          clear.every(([sky, boat]) => sky === 0 && boat === 255),
        `open_in_xtool print 2 answered ${JSON.stringify(went)}, its file ${again} is clear at ${JSON.stringify(clear)} (sky, boat).`,
      );
      // White on the O1 is a print of its own: a shape filled white is refused.
      const whiteShape = await client.callTool({
        name: "add_shape",
        arguments: {
          kind: "rect",
          x: 150,
          y: 60,
          width: 10,
          height: 10,
          fill: "#ffffff",
          layer: "night-print",
        },
      });
      const said = whiteShape.content.find(
        (each) => each.type === "text",
      )?.text;
      expect(
        whiteShape.isError && /add_print_pass/.test(said ?? ""),
        `A shape filled white on the O1 answered ${said}.`,
      );
    } else {
      console.log(
        "The print passes from the chat go untested here: another Promptline holds the port of MCP.",
      );
    }
    // What the white's mask covers, measured a moment after the change for the ink.
    await page.waitForFunction(
      async () => {
        const covers = (await window.app.document()).objects["night-window"]
          .passes.passes[1].covers;
        return covers && Math.round(covers.share * 1000) / 10 === 4.6;
      },
      undefined,
      { timeout: 15_000 },
    );
    // The X1 cuts the night light out after: each print becomes a step of its own.
    const outlined = await page.evaluate(async () => {
      const shown = await window.app.document();
      return window.app.edit("The outline of the night light", [
        {
          type: "add-layer",
          layer: {
            ...shown.layers[0],
            id: "night-cut",
            name: "Night cut",
            process: "cut",
            objects: [],
            visible: true,
            locked: false,
          },
          index: 0,
        },
        {
          type: "add-object",
          layer: "night-cut",
          index: 0,
          object: {
            id: "night-outline",
            kind: "rect",
            name: "Outline",
            transform: [1, 0, 0, 1, 45, 55],
            style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
            process: null,
            width: 150,
            height: 30,
            cornerRadius: 0,
          },
        },
      ]);
    });
    expect(!outlined, `The outline was refused: ${outlined}.`);
    await page.waitForFunction(
      () =>
        !document.querySelector("#step-bar").hidden &&
        document.querySelectorAll("#step-bar .device-step-chip").length === 3,
      undefined,
      { timeout: 15_000 },
    );
    const stepBar = await page.textContent("#step-bar");
    expect(
      /1 · O1 (prints|drucken) (pass|Durchgang) 1/.test(stepBar) &&
        /2 · O1 (prints|drucken) (pass|Durchgang) 2/.test(stepBar) &&
        /3 · X1 (cuts|schneiden)/.test(stepBar),
      `The bar of the steps says "${stepBar}".`,
    );
    // The white's own button opens its step: it asks first, as the colour isn't done.
    const files = opened().length;
    await page.click('#panel-inspector [data-act="pass:open:1"]');
    await page.waitForSelector("#alert[open]");
    await page.click('#alert button[data-answer="0"]');
    const [whiteStep] = await got(files + 1).then((all) => all.slice(-1));
    const whiteStepXs = xsOf(whiteStep);
    expect(
      /– 2 · O1 (prints|drucken) (pass|Durchgang) 2\.xs$/.test(whiteStep) &&
        whiteStepXs.inks.every((ink) => ink === "W") &&
        whiteStepXs.marks === 0,
      `The white's step gave xTool Studio ${whiteStep} with ${JSON.stringify(whiteStepXs.inks)} and ${whiteStepXs.marks} parts of alignment marks.`,
    );
    // Opening it placed the alignment marks for the X1, which print with the first print alone.
    const placedMarks = await page.evaluate(
      async () =>
        Object.values((await window.app.document()).objects).filter((each) =>
          /^(Alignment mark|Ausrichtmarke)/.test(each.name),
        ).length,
    );
    expect(
      placedMarks === 6,
      `The plate holds ${placedMarks} parts of alignment marks.`,
    );
    await page.waitForFunction(
      () =>
        document
          .querySelector('#step-bar [data-step="0:o1:1"]')
          ?.classList.contains("state-opened"),
      undefined,
      { timeout: 15_000 },
    );
    // The colour's step from the bar opens without a question.
    await page.click('#step-bar [data-step-open="0:o1:0"]');
    const [colourStep] = (await got(files + 2)).slice(-1);
    const colourStepXs = xsOf(colourStep);
    expect(
      /– 1 · O1 (prints|drucken) (pass|Durchgang) 1\.xs$/.test(colourStep) &&
        colourStepXs.inks.includes("C") &&
        colourStepXs.marks === 6,
      `The colour's step gave xTool Studio ${colourStep} with ${colourStepXs.marks} parts of alignment marks.`,
    );
    if (client) {
      // The chat names the step of each print, and opens the plate step by step.
      const listed = await callTool(client, "list_print_passes", {
        id: "night-window",
      });
      const whole = await client.callTool({
        name: "open_in_xtool",
        arguments: { print: 2 },
      });
      const refusal = whole.content.find((each) => each.type === "text")?.text;
      expect(
        listed.pictures[0].passes.map((pass) => pass.step).join() === "1,2" &&
          whole.isError &&
          /open_step_in_xtool/.test(refusal ?? ""),
        `list_print_passes says ${JSON.stringify(listed.pictures[0].passes.map((pass) => pass.step))}, open_in_xtool print 2 answered ${refusal}.`,
      );
    }
  } finally {
    await app.evaluate(({ dialog }, was) => {
      dialog.showSaveDialog = globalThis.o1PassesSave;
      if (was === null) {
        delete process.env.PROMPTLINE_XTOOL_STAND_IN;
      } else {
        process.env.PROMPTLINE_XTOOL_STAND_IN = was;
      }
    }, before);
    await client?.close();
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

/**
 * What the O1 prints is a picture, never a part or a cut: on a layer of print and cut,
 * an open line and two shapes printed over each other are no cut gone wrong on the O1,
 * and list_parts finds no part in them; on the C1, which cuts round its prints, the
 * check names them. Everything is put back as it was.
 */
export async function o1PrintSteps(page) {
  const client = await mcpClient(page, "e2e-o1-print");
  if (!client) {
    console.log(
      "What the O1 prints goes unchecked here: another Promptline holds the port.",
    );
    return;
  }
  const before = await page.evaluate(async () => {
    const shown = await window.app.document();
    const template = shown.layers[0];
    const style = { fill: null, stroke: "#000000", strokeWidth: 0.1 };
    const rect = (id, x, y) => ({
      id,
      name: id,
      kind: "rect",
      transform: [1, 0, 0, 1, x, y],
      style,
      process: null,
      width: 40,
      height: 30,
      cornerRadius: 0,
    });
    await window.app.edit("Prints on the O1", [
      {
        type: "set-artboard",
        artboard: { ...shown.artboard, machine: "o1", width: 330, height: 420 },
      },
      {
        type: "add-layer",
        layer: {
          ...template,
          id: "probe-print",
          name: "Probe print",
          process: "print-and-cut",
          objects: [],
          visible: true,
          locked: false,
        },
        index: 0,
      },
      {
        type: "add-object",
        layer: "probe-print",
        index: 0,
        object: rect("print-a", 20, 40),
      },
      {
        type: "add-object",
        layer: "probe-print",
        index: 1,
        object: rect("print-b", 40, 50),
      },
      {
        type: "add-object",
        layer: "probe-print",
        index: 2,
        object: {
          id: "print-line",
          name: "print-line",
          kind: "path",
          d: "M 20 120 L 80 120",
          transform: [1, 0, 0, 1, 0, 0],
          style,
          process: null,
        },
      },
    ]);
    return shown.artboard;
  });
  // The findings of the probe's prints, by their kinds.
  const printed = async () => {
    const checked = await callTool(client, "check_document");
    return [
      ...new Set(
        checked.findings
          .filter((each) =>
            each.places.some((place) => place.key.includes("print-")),
          )
          .map((each) => each.kind),
      ),
    ].sort();
  };
  const onO1 = await printed();
  const parts = await callTool(client, "list_parts");
  const printParts = parts.parts.filter((part) => part.id.startsWith("print-"));
  // On the C1, whose ink prints them too, they are none either; its blade follows the
  // layer that cuts.
  await page.evaluate(
    (artboard) =>
      window.app.edit("Prints on the C1", [
        {
          type: "set-artboard",
          artboard: { ...artboard, machine: "c1", width: 330, height: 420 },
        },
      ]),
    before,
  );
  const onC1 = await printed();
  await page.evaluate(() => window.app.undo());
  await page.evaluate(() => window.app.undo());
  await client.close();
  expect(
    !onO1.includes("open-cut") &&
      !onO1.includes("crossing") &&
      printParts.length === 0 &&
      !onC1.includes("open-cut") &&
      !onC1.includes("crossing"),
    `The prints found ${JSON.stringify({ onO1, onC1, printParts })}.`,
  );
}
