// A kit of parts of three sheets, put together by the chat and changed in the window as
// the user does it: test/e2e.mjs runs these steps with its own helpers. With
// PROMPTLINE_E2E_STILLS set to a folder, it leaves its pictures there.

import { mkdirSync } from "node:fs";
import path from "node:path";
import { BASE, FRONT, thickOperations } from "./thick-kit.ts";

/**
 * A base of 5 mm, walls of 3 mm and a front of 2 mm: assemble_parts joins them by slots as
 * wide as each is thick, the 3D view draws each so, the check names those that the laser
 * would cut by the values for another, and the inspector changes the thickness of the
 * front as one step.
 */
export async function thicknessSteps(
  page,
  app,
  { expect, mcpClient, callTool },
) {
  const started = Date.now();
  const read = () => page.evaluate(() => window.app.document());
  const thicknesses = async () =>
    Object.fromEntries(
      Object.entries((await read()).assembly?.parts ?? {}).map(([id, part]) => [
        id,
        part.thickness ?? null,
      ]),
    );
  const out = process.env.PROMPTLINE_E2E_STILLS;
  const shoot = async (name) => {
    if (out) {
      mkdirSync(out, { recursive: true });
      await page.screenshot({ path: path.join(out, `thickness-${name}.png`) });
    }
  };
  const shown = await read();
  const cleared = {
    ...shown,
    artboard: { width: 300, height: 200 },
    objects: {},
  };
  const layer = shown.layers.find(
    (each) => each.visible && !each.locked && each.process === "cut",
  );
  await page.evaluate(
    async ({ operations, layer }) => {
      const now = await window.app.document();
      await window.app.edit("A kit of three sheets", [
        ...Object.keys(now.objects).map((id) => ({
          type: "remove-object",
          id,
        })),
        { type: "set-assembly", assembly: null },
        { type: "set-artboard", artboard: { width: 300, height: 200 } },
        ...(layer
          ? []
          : [
              {
                type: "add-layer",
                index: now.layers.length,
                layer: {
                  id: "thick-cut",
                  name: "Cut",
                  visible: true,
                  locked: false,
                  process: "cut",
                  objects: [],
                },
              },
            ]),
        ...operations,
      ]);
    },
    {
      layer: layer?.id ?? null,
      operations: thickOperations(cleared, layer?.id ?? "thick-cut"),
    },
  );
  const client = await mcpClient(page, "e2e-thickness");
  if (!client) {
    return;
  }
  try {
    const plain = await callTool(client, "assemble_parts", {});
    expect(
      plain.loose.length === 5,
      `As thick as the material, the parts go together: ${JSON.stringify(plain.groups)}.`,
    );
    const made = await callTool(client, "assemble_parts", {
      sheets: [
        { thickness: BASE, plate: 2 },
        { thickness: FRONT, parts: ["front"] },
      ],
    });
    expect(
      made.loose.length === 0 &&
        made.wrong.length === 0 &&
        JSON.stringify(made.model.sheets) ===
          JSON.stringify([
            { mm: FRONT, parts: 1 },
            { mm: 3, parts: 3 },
            { mm: BASE, parts: 1 },
          ]),
      `The kit of three sheets goes together as ${JSON.stringify(made)}.`,
    );
    const checked = await callTool(client, "check_document", {});
    expect(
      checked.findings.filter(({ kind }) => kind === "other-sheet").length ===
        2,
      `The check says ${JSON.stringify(checked.findings)}.`,
    );
  } finally {
    await client.close();
  }

  // The 3D view draws all five, the base 5 mm high under the walls.
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.webContents.send(
      "menu-command",
      "model3d",
    ),
  );
  await page.waitForSelector("#model-sheet[open]");
  const webgl = await page.evaluate(() =>
    Boolean(document.createElement("canvas").getContext("webgl2")),
  );
  if (webgl) {
    await page.waitForFunction(
      () =>
        document.querySelector("#model-sheet .model3d-stage")?.model3d?.state()
          .shown === 5,
      null,
      { timeout: 20_000 },
    );
    await shoot("3d");
  }
  await page.click('#model-sheet .sheet-buttons [type="submit"]');
  await page.waitForSelector("#model-sheet", { state: "hidden" });

  // The front, chosen in the layers: its thickness in the inspector, typed anew.
  const field = '#panel-inspector input[name="partThickness"]';
  await page.click('[data-panel="layers"]');
  await page.click('#layers .node[data-object="front"]');
  await page.click('[data-panel="inspector"]');
  await page.waitForSelector(field);
  expect(
    (await page.inputValue(field)) === String(FRONT),
    `The inspector gives the front ${await page.inputValue(field)} mm.`,
  );
  await shoot("inspector");
  await page.fill(field, "4");
  await page.press(field, "Enter");
  await page.waitForFunction(
    async () =>
      (await window.app.document()).assembly?.parts.front?.thickness === 4,
  );
  await page.fill(field, "");
  await page.press(field, "Enter");
  await page.waitForFunction(
    async () =>
      (await window.app.document()).assembly?.parts.front?.thickness ===
      undefined,
  );
  await page.waitForFunction(
    (field) => document.querySelector(field)?.placeholder,
    field,
  );
  await page.evaluate(() => window.app.undo());
  await page.evaluate(() => window.app.undo());
  const back = await thicknesses();
  expect(
    back.front === FRONT && back.base === BASE && back.back === null,
    `Undo leaves the thicknesses ${JSON.stringify(back)}.`,
  );
  // The drawing as it was: the two assemblies and the kit are a step each.
  for (let at = 0; at < 3; at += 1) {
    await page.evaluate(() => window.app.undo());
  }
  console.log(`parts of three sheets: ${Date.now() - started} ms`);
}
