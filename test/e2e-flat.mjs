// Models of 3D in flat parts, walked as the user does in the window and as the chat agent
// calls it: test/e2e.mjs runs these steps with its own helpers.

import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { writeModel } from "../src/shared/crystal/mesh.ts";
import { hollowed, modelOf, VASE } from "./flat-models.ts";

/** Drops a file of the disk onto the window, as one dragged from the Explorer or the Finder. */
async function dropFile(page, file) {
  await page.evaluate(() => {
    const input = document.createElement("input");
    input.type = "file";
    input.id = "flat-drop";
    input.hidden = true;
    document.body.append(input);
  });
  await page.setInputFiles("#flat-drop", file);
  await page.evaluate(() => {
    const input = document.querySelector("#flat-drop");
    const transfer = new DataTransfer();
    transfer.items.add(input.files[0]);
    input.remove();
    document.querySelector("#canvas").dispatchEvent(
      new DragEvent("drop", {
        dataTransfer: transfer,
        bubbles: true,
        cancelable: true,
      }),
    );
  });
}

/**
 * A box with a divider in one piece, dropped onto the window as an STL: its sheet opens
 * with the file, one click takes it apart into six boards with fingers on the plate, and
 * the 3D view shows them come together; a vase chosen in the same sheet comes apart into
 * rings with letters; and the chat's make_flat_parts names what came of a model. Each is
 * one step.
 */
export async function flatSteps(page, { expect, mcpClient, callTool }) {
  const started = Date.now();
  const read = () => page.evaluate(() => window.app.document());
  const last = () =>
    page.evaluate(async () => (await window.app.history()).done.at(-1)?.label);
  const german =
    (await page.evaluate(() => document.documentElement.lang)) === "de";
  const folder = mkdtempSync(path.join(tmpdir(), "promptline-flat-"));
  const save = (name, solids) => {
    const file = path.join(folder, name);
    writeFileSync(file, writeModel(modelOf(solids), "stl"));
    return file;
  };
  // A drawing without objects, so that the parts lie on the plate that shows.
  await page.evaluate(async () => {
    const shown = await window.app.document();
    await window.app.edit("Clear for flat parts", [
      ...Object.keys(shown.objects).map((id) => ({
        type: "remove-object",
        id,
      })),
      { type: "set-assembly", assembly: null },
    ]);
  });
  try {
    const box = save("Tea box.stl", [
      hollowed("Box", [120, 80, 50], 3, [
        [3, 3, 55.5, 74],
        [61.5, 3, 55.5, 74],
      ]),
    ]);
    await dropFile(page, box);
    await page.waitForSelector("#flat-sheet[open]");
    expect(
      (await page.textContent("#flat-form .papercraft-file")) === "Tea box.stl",
      "The sheet doesn't show the file that was dropped.",
    );
    await page.click('#flat-form button[type="submit"]');
    await page.waitForSelector("#flat-sheet[open]", { state: "detached" });
    // The 3D view opens by itself, the boards coming together. A system without WebGL, as
    // a server of the CI without a graphics card, says why it shows none.
    await page.waitForSelector("#model-sheet[open]", { timeout: 60_000 });
    const webgl = await page.evaluate(() =>
      Boolean(document.createElement("canvas").getContext("webgl2")),
    );
    await page.waitForFunction(
      (drawn) => {
        const sheet = document.querySelector("#model-sheet");
        return drawn
          ? sheet.querySelector(".model3d-stage")?.model3d?.state().drawn
          : /WebGL/.test(sheet.querySelector(".model3d-note")?.textContent);
      },
      webgl,
      { timeout: 60_000 },
    );
    const label = await last();
    expect(
      label ===
        (german
          ? "Tea box in flache Teile zerlegen"
          : "Take Tea box apart into flat parts"),
      `The boards of the box aren't one step: ${label}.`,
    );
    const shown = await read();
    const names = Object.values(shown.objects).map((object) => object.name);
    expect(
      names.sort().join() ===
        [1, 2, 3, 4, 5, 6].map((at) => `Tea box ${at}`).join() &&
        Object.keys(shown.assembly?.parts ?? {}).length === 6 &&
        shown.assembly.thickness === 3,
      `The box gives ${JSON.stringify({ names, assembly: shown.assembly })}.`,
    );
    await page.click('#model-sheet .sheet-buttons [type="submit"]');
    await page.waitForSelector("#model-sheet", { state: "hidden" });
    const said = await page.$eval("#messages", (list) => list.textContent);
    expect(
      said.includes(german ? "haben Zinken bekommen" : "got fingers"),
      "The window doesn't say that the edges of the box got fingers.",
    );

    // The same box out of 5 mm: as large as before, its joints made anew.
    await dropFile(page, box);
    await page.waitForSelector("#flat-sheet[open]");
    expect(
      await page.isChecked('#flat-form input[name="adapt"]'),
      "The sheet doesn't fit the joints to the material.",
    );
    await page.fill('#flat-form input[name="sheet"]', "5");
    await page.click('#flat-form button[type="submit"]');
    await page.waitForSelector("#model-sheet[open]", { timeout: 60_000 });
    await page.click('#model-sheet .sheet-buttons [type="submit"]');
    await page.waitForSelector("#model-sheet", { state: "hidden" });
    const thick = await page.$eval("#messages", (list) => list.textContent);
    expect(
      thick.includes(
        german ? "Sie sind jetzt 5 mm dick" : "They are 5 mm thick now",
      ),
      "The window doesn't say that the boards of the box became as thick as the sheet.",
    );
    await page.evaluate(() => window.app.undo());

    // A vase in rings of 4 mm, with the letter of each where the next one hides it.
    await dropFile(page, save("Vase.stl", [VASE]));
    await page.waitForSelector("#flat-sheet[open]");
    await page.selectOption('#flat-form select[name="way"]', "layers");
    await page.fill('#flat-form input[name="sheet"]', "4");
    await page.click('#flat-form button[type="submit"]');
    await page.waitForSelector("#model-sheet[open]", { timeout: 60_000 });
    await page.click('#model-sheet .sheet-buttons [type="submit"]');
    await page.waitForSelector("#model-sheet", { state: "hidden" });
    const rings = Object.values((await read()).objects).filter((object) =>
      /^Vase (layer|Schicht) \d+$/.test(object.name),
    );
    expect(rings.length === 23, `The vase gives ${rings.length} rings.`);
    for (let at = 0; at < 2; at += 1) {
      await page.evaluate(() => window.app.undo());
    }

    // The chat names what came of each body, and why a model stays whole.
    const client = await mcpClient(page, "e2e-flat");
    if (client) {
      try {
        const refused = await client.callTool({
          name: "make_flat_parts",
          arguments: {},
        });
        expect(
          refused.isError &&
            refused.content[0]?.text.includes("Give one model to take apart"),
          `make_flat_parts took no model: ${JSON.stringify(refused)}.`,
        );
        // A piece that the chat describes, then as another in its place.
        const boards = (height) => [
          { name: "Floor", seen: "top", rect: [0, 0, 120, 80], at: [0] },
          { name: "Wall", seen: "front", rect: [0, 0, 120, height], at: [77] },
          {
            name: "Side",
            seen: "side",
            rect: [0, 0, 80, height],
            at: [0, 117],
          },
        ];
        const stand = await callTool(client, "make_board_kit", {
          name: "Stand",
          boards: boards(60),
        });
        const higher = await callTool(client, "make_board_kit", {
          name: "Stand",
          boards: boards(90),
          replaces: stand.parts.map(({ id }) => id),
        });
        const made = await callTool(client, "list_parts", {});
        expect(
          stand.placed === 4 &&
            higher.size[2] === 90 &&
            made.parts.length === 4 &&
            higher.notes.some((note) => note.includes("got fingers")),
          `make_board_kit gives ${JSON.stringify({ stand, higher })}.`,
        );
        for (let at = 0; at < 2; at += 1) {
          await page.evaluate(() => window.app.undo());
        }
        const listed = await callTool(client, "list_parts", {});
        expect(
          listed.parts.length === 0,
          `Undo leaves ${listed.parts.length} parts of the models.`,
        );
      } finally {
        await client.close();
      }
    }
    await page.evaluate(() => window.app.undo());
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
  console.log(`flat parts: ${Date.now() - started} ms`);
}
