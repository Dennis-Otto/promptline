// Papercraft from 3D, walked as the user does in the window and as the chat agent
// calls it: test/e2e.mjs runs these steps with its own helpers.

import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

/** A binary STL of a box of the given size, two triangles a side, turned outward. */
function boxStl(width, depth, height) {
  const p = (x, y, z) => [x * width, y * depth, z * height];
  const quads = [
    [p(0, 0, 0), p(0, 1, 0), p(1, 1, 0), p(1, 0, 0)],
    [p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1)],
    [p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1)],
    [p(0, 1, 0), p(0, 1, 1), p(1, 1, 1), p(1, 1, 0)],
    [p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), p(0, 1, 0)],
    [p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), p(1, 0, 1)],
  ];
  const triangles = quads.flatMap(([a, b, c, d]) => [
    [a, b, c],
    [a, c, d],
  ]);
  const bytes = new Uint8Array(84 + 50 * triangles.length);
  const view = new DataView(bytes.buffer);
  view.setUint32(80, triangles.length, true);
  triangles.forEach((corners, at) => {
    corners.forEach((point, corner) => {
      point.forEach((value, axis) => {
        view.setFloat32(
          84 + at * 50 + 12 + corner * 12 + axis * 4,
          value,
          true,
        );
      });
    });
  });
  return bytes;
}

/**
 * A low-poly ball unfolded from the + of the tools onto the C1's mat, its pieces shown
 * on the canvas as they are laid, cut, scored and numbered, all one step; a box of an
 * STL file chosen in the same sheet; and a box by the chat's unfold_model, each glued
 * edge numbered on both sides.
 */
export async function papercraftSteps(
  page,
  app,
  { expect, mcpClient, callTool },
) {
  const started = Date.now();
  const read = () => page.evaluate(() => window.app.document());
  const until = async (check, what, ms = 60_000) => {
    const end = Date.now() + ms;
    for (;;) {
      const shown = await read();
      if (check(shown)) {
        return shown;
      }
      if (Date.now() > end) {
        throw new Error(`Timed out: ${what}`);
      }
      await page.waitForTimeout(200);
    }
  };
  const groupNamed = (shown, name) =>
    Object.values(shown.groups ?? {}).find((group) => group.name === name);
  /** The processes of the layers of a group's objects, and how its objects lie on the sheet. */
  const paperOf = (shown, name) => {
    const group = groupNamed(shown, name);
    const objects = Object.values(shown.objects).filter(
      (object) => group && object.group === group.id,
    );
    return {
      processes: [
        ...new Set(
          objects.map(
            (object) =>
              shown.layers.find((layer) => layer.objects.includes(object.id))
                ?.process,
          ),
        ),
      ].sort(),
      names: objects.map((object) => object.name).sort(),
      strokes: Object.fromEntries(
        objects.map((object) => [object.name, object.style.stroke]),
      ),
    };
  };
  // A drawing without objects, so that the paper nests onto an empty mat.
  const cleared = await page.evaluate(async () => {
    const shown = await window.app.document();
    const ids = Object.keys(shown.objects);
    if (ids.length > 0) {
      await window.app.edit(
        "Clear for papercraft",
        ids.map((id) => ({ type: "remove-object", id })),
      );
    }
    return ids.length > 0;
  });
  // What the bar over the canvas says while the paper comes.
  await page.evaluate(() => {
    window.papercraftTitles = [];
    window.papercraftWatch = new MutationObserver(() => {
      const title = document.querySelector("#nest-look .title")?.textContent;
      const bar = document.querySelector("#nest-look");
      if (title && bar && !bar.hidden) {
        window.papercraftTitles.push(title);
      }
    });
    window.papercraftWatch.observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
    });
  });

  // The window names the paper in its language: English, or German where the system speaks it.
  const german =
    (await page.evaluate(() => document.documentElement.lang)) === "de";
  const say = german
    ? {
        ball: "Kugel",
        outline: "Umriss",
        numbers: "Nummern",
        mountain: "Bergfalze",
        step: "Papercraft von Kugel hinzufügen",
        made: /Kugel: \d+ Teile? mit \d+ Klebekanten/,
      }
    : {
        ball: "Ball",
        outline: "outline",
        numbers: "numbers",
        mountain: "mountain folds",
        step: "Add papercraft of Ball",
        made: /Ball: \d+ pieces? with \d+ glued edges/,
      };

  // The ball: the sheet opens with it, as large as the C1's mat takes it.
  await page.click('[data-command="add"]');
  await page.click('#add-menu [data-add="papercraft"]');
  await page.waitForSelector("#papercraft-sheet[open]");
  expect(
    (await page.inputValue('#papercraft-form select[name="shape"]')) ===
      "ball" &&
      (await page.inputValue('#papercraft-form select[name="sheet"]')) ===
        "mat",
    "The papercraft sheet doesn't start with a ball on the C1's mat.",
  );
  await page.click('#papercraft-form button[type="submit"]');
  await page.waitForSelector("#papercraft-sheet[open]", { state: "detached" });
  let shown = await until(
    (document) => groupNamed(document, say.ball) !== undefined,
    "the ball's paper",
  );
  const ball = paperOf(shown, say.ball);
  // The groups of the papers, which undo takes back at the end.
  const papers = [groupNamed(shown, say.ball).id];
  expect(
    shown.artboard.width === 304.8 &&
      shown.artboard.machine === "c1" &&
      ball.processes.join() === "cut,engrave-vector,score" &&
      ball.names.includes(`${say.ball} ${say.outline}`) &&
      ball.names.includes(`${say.ball} ${say.numbers}`) &&
      ball.strokes[`${say.ball} ${say.mountain}`] === "#e8590c",
    `The ball's paper is ${JSON.stringify({ artboard: shown.artboard, ball })}.`,
  );
  // The C1 embosses the folds (DQ_PRESS_LINE) and prints the numbers in ink: the
  // tool of their layers, or none, which is the first tool of the layer's process.
  const toolOf = (name) => {
    const layer = shown.layers.find((each) =>
      each.objects.some((id) => shown.objects[id]?.name === name),
    );
    return layer?.c1?.tool ?? (layer ? `${layer.process} first` : "none");
  };
  const tools = [
    toolOf(`${say.ball} ${say.mountain}`),
    toolOf(`${say.ball} ${say.numbers}`),
  ];
  expect(
    ["emboss-line", "score first"].includes(tools[0]) &&
      ["print", "engrave-vector first"].includes(tools[1]),
    `The C1 runs the ball's folds and numbers with ${tools.join(" and ")}.`,
  );
  // Every object of it on the mat.
  const outside = await page.evaluate(async () => {
    const document = await window.app.document();
    return Object.values(document.objects).filter(
      (object) =>
        object.transform[4] < 0 ||
        object.transform[5] < 0 ||
        object.transform[4] > document.artboard.width ||
        object.transform[5] > document.artboard.height,
    ).length;
  });
  expect(outside === 0, `${outside} objects of the paper lie off the mat.`);
  const titles = await page.evaluate(() => {
    window.papercraftWatch.disconnect();
    return window.papercraftTitles;
  });
  expect(
    titles.includes(german ? "Auffalten" : "Unfolding"),
    `The canvas didn't show the pieces come: ${JSON.stringify(titles)}.`,
  );
  await page.waitForFunction(
    (made) =>
      new RegExp(made).test(
        document.querySelector("#messages")?.textContent ?? "",
      ),
    say.made.source,
    { timeout: 10_000 },
  );
  const step = await page.evaluate(
    async () => (await window.app.history()).done.at(-1)?.label,
  );
  expect(step === say.step, `The ball's paper isn't one step: ${step}.`);

  // A box of an STL file, chosen in the same sheet.
  const folder = mkdtempSync(path.join(tmpdir(), "promptline-papercraft-"));
  try {
    const file = path.join(folder, "Crate.stl");
    writeFileSync(file, boxStl(50, 40, 30));
    await app.evaluate(({ dialog }, chosen) => {
      globalThis.openDialogBeforePapercraft = dialog.showOpenDialog;
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [chosen],
      });
    }, file);
    await page.click('[data-command="add"]');
    await page.click('#add-menu [data-add="papercraft"]');
    await page.waitForSelector("#papercraft-sheet[open]");
    await page.selectOption('#papercraft-form select[name="source"]', "file");
    await page.click('#papercraft-form [data-papercraft="file"]');
    await page.waitForFunction(
      () =>
        document.querySelector("#papercraft-form .papercraft-file")
          ?.textContent === "Crate.stl",
      null,
      { timeout: 5_000 },
    );
    await page.click('#papercraft-form button[type="submit"]');
    await page.waitForSelector("#papercraft-sheet[open]", {
      state: "detached",
    });
    shown = await until(
      (document) => groupNamed(document, "Crate") !== undefined,
      "the crate's paper",
    );
    const crate = paperOf(shown, "Crate");
    papers.push(groupNamed(shown, "Crate").id);
    expect(
      crate.processes.join() === "cut,engrave-vector,score",
      `The crate's paper is ${JSON.stringify(crate)}.`,
    );
  } finally {
    await app.evaluate(({ dialog }) => {
      dialog.showOpenDialog = globalThis.openDialogBeforePapercraft;
    });
    rmSync(folder, { recursive: true, force: true });
  }

  // The chat: a box onto the mat by one call, its seams numbered on both sides.
  const client = await mcpClient(page, "e2e-papercraft");
  if (client) {
    try {
      const made = await callTool(client, "unfold_model", {
        shape: "box",
        width: 60,
        depth: 40,
        height: 30,
        machine: "c1",
        sheet: "mat",
        print: "colors",
      });
      // Named Box, or Box 2 where an earlier step left a group of that name.
      expect(
        /^Box( \d+)?$/.test(made.name) &&
          made.report.pieces >= 1 &&
          made.report.crowded === 0 &&
          made.sheets >= 1,
        `unfold_model made ${JSON.stringify(made)}.`,
      );
      shown = await read();
      const box = paperOf(shown, made.name);
      papers.push(...made.groups);
      expect(
        box.processes.join() === "cut,engrave-vector,print-and-cut,score",
        `The chat's box is ${JSON.stringify(box)}.`,
      );
      const refused = await client.callTool({
        name: "unfold_model",
        arguments: { shape: "box", machine: "x1", sheet: "mat" },
      });
      expect(
        refused.isError &&
          refused.content[0]?.text.includes("The mat is the C1's"),
        `unfold_model didn't refuse the mat on the X1: ${JSON.stringify(refused)}.`,
      );
    } finally {
      await client.close();
    }
  }
  // Each paper one step: undo takes them back.
  for (let at = 0; at < (client ? 3 : 2); at += 1) {
    await page.evaluate(() => window.app.undo());
  }
  shown = await until(
    (document) => papers.every((id) => !(id in (document.groups ?? {}))),
    "undo of the paper",
    10_000,
  );
  if (cleared) {
    await page.evaluate(() => window.app.undo());
  }
  console.log(`papercraft: ${Date.now() - started} ms`);
}
