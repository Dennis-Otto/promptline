// A list of names for a design with a marked name, walked as the user does: a table with
// quantities pasted into its sheet, what it takes, each name drawn into the design in the
// background, one of them again, one left out, the pieces laid onto the plates and taken
// to an order; then the same names once more, for a template and by a message of the
// chat, where nothing has to be drawn. test/e2e.mjs runs these steps with its own
// helpers; letters of Inter stand in for the picture model, and one name fails at first.
// With PROMPTLINE_E2E_STILLS set to a folder, they leave pictures there, light and dark.

import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import opentype from "opentype.js";
import {
  letteringPath,
  letteringPicture,
} from "../src/shared/document/lettering-picture.ts";
import { encodePng } from "../src/shared/png.ts";

const box = (x, y, width, height) =>
  `M${x} ${y} L${x + width} ${y} L${x + width} ${y + height} L${x} ${y + height} Z`;

/** The sign without its name, and the room that the name takes, standing on the bar at 44 mm. */
const FRAME_PATH = `${box(0, 0, 100, 60)} ${box(5, 5, 90, 39)} ${box(5, 48, 90, 7)}`;
const AREA = { x: 0.08, y: 0.12, width: 0.84, height: 0.62 };

const interFile = createRequire(import.meta.url).resolve(
  "@fontsource/inter/files/inter-latin-700-normal.woff",
);

/** The sign with a name as a picture model draws it: letters that stand on its bar. */
function signPicture(font, name) {
  const words = font.getPath(name, 0, 0, 40);
  const { x1, x2, y1 } = words.getBoundingBox();
  const scale = Math.min(78 / (x2 - x1), 28 / -y1);
  const letters = font.getPath(
    name,
    50 - (scale * (x1 + x2)) / 2,
    44.6,
    40 * scale,
  );
  const marked = { text: name, area: AREA };
  const sign = letteringPicture(FRAME_PATH, marked);
  // Letters within a black sheet are holes, so that their white is the ink of the name;
  // the font leaves its outlines open.
  const outlines = `${letters.toPathData(3).replaceAll("M", "ZM").slice(1)}Z`;
  const holes = letteringPicture(`${box(0, 0, 100, 60)} ${outlines}`, marked);
  const rgba = new Uint8Array(sign.original.rgba);
  const { width } = sign.original;
  const pitch = sign.frame.width / width;
  for (let at = 0; at < rgba.length; at += 4) {
    const x = sign.frame.x + ((at / 4) % width) * pitch;
    const y = sign.frame.y + Math.floor(at / 4 / width) * pitch;
    if (x > 1 && x < 99 && y > 1 && y < 59) {
      const ink = 255 - holes.original.rgba[at];
      rgba.fill(Math.min(rgba[at], ink), at, at + 3);
    }
  }
  return {
    bytes: encodePng({ ...sign.original, rgba }),
    outline: letteringPath({ ...sign.original, rgba }, sign.frame),
  };
}

export async function namesSteps(page, app, { expect, menuCommand }) {
  const out = process.env.PROMPTLINE_E2E_STILLS;
  const shoot = async (name) => {
    if (!out) {
      return;
    }
    mkdirSync(out, { recursive: true });
    for (const colorScheme of ["light", "dark"]) {
      await page.emulateMedia({ colorScheme });
      await page.screenshot({
        path: path.join(out, `names-${name}-${colorScheme}.png`),
      });
    }
    await page.emulateMedia({ colorScheme: null });
  };
  const read = () => page.evaluate(() => window.app.document());
  const steps = () =>
    page.evaluate(async () => (await window.app.history()).done.length);
  const names = async () =>
    Object.values((await read()).objects)
      .flatMap((object) => object.lettering?.text ?? [])
      .sort()
      .join();
  const open = "#names-sheet[open]";
  const tile = (name) =>
    page.locator(`${open} .names-tile`, {
      has: page.locator("strong", { hasText: name }),
    });
  const stands = (name, state) =>
    page.waitForFunction(
      ([name, state]) =>
        [...document.querySelectorAll("#names-sheet .names-tile")].some(
          (each) =>
            each.querySelector("strong").textContent === name &&
            each.dataset.state === state,
        ),
      [name, state],
      { timeout: 60_000 },
    );
  const press = (what) => page.click(`${open} [data-names="${what}"]`);
  const plan = () => page.textContent(`${open} .names-plan`);

  // The pictures that stand in for the picture model, each for the name that it is asked
  // for; Clara comes only once it is asked for a second time.
  const folder = mkdtempSync(path.join(tmpdir(), "promptline-e2e-names-"));
  const buffer = readFileSync(interFile);
  const font = opentype.parse(
    buffer.buffer.slice(
      buffer.byteOffset,
      buffer.byteOffset + buffer.byteLength,
    ),
  );
  for (const name of ["Anna", "Ben", "Clara", "Emil"]) {
    writeFileSync(
      path.join(folder, `${name}.png`),
      signPicture(font, name).bytes,
    );
  }
  const base = signPicture(font, "Muster").outline;
  const was = await app.evaluate((_electron, folder) => {
    const fs = process.getBuiltinModule("node:fs");
    const { join, dirname } = process.getBuiltinModule("node:path");
    const copy = fs.copyFileSync;
    const before = process.env.PROMPTLINE_PICTURE_STAND_IN ?? null;
    const failed = new Set();
    process.env.PROMPTLINE_PICTURE_STAND_IN = join(folder, "name.png");
    fs.copyFileSync = (from, to, ...more) => {
      if (from !== join(folder, "name.png")) {
        return copy(from, to, ...more);
      }
      const { prompt } = JSON.parse(
        fs.readFileSync(join(dirname(to), "request.json"), "utf8"),
      );
      const name = /spelled exactly "([^"]+)"/.exec(prompt)[1];
      if (name === "Clara" && failed.size < 2) {
        failed.add(to);
        throw new Error("The stand-in draws it the next time.");
      }
      return copy(join(folder, `${name}.png`), to, ...more);
    };
    process.getBuiltinModule("node:module").syncBuiltinESMExports();
    globalThis.copyBefore = copy;
    return before;
  }, folder);
  const before = await steps();
  await page.evaluate(
    async ({ d, area }) => {
      const shown = await window.app.document();
      await window.app.edit("A sign with a name alone", [
        ...Object.keys(shown.objects).map((id) => ({
          type: "remove-object",
          id,
        })),
        {
          type: "set-artboard",
          artboard: { ...shown.artboard, width: 260, height: 150 },
        },
        {
          type: "add-object",
          layer: shown.layers.find((layer) => !layer.locked).id,
          index: 0,
          object: {
            id: "sign",
            kind: "path",
            name: "Schild Muster",
            transform: [1, 0, 0, 1, 20, 30],
            style: { fill: null, stroke: "#ff0000", strokeWidth: 0.2 },
            process: null,
            d,
            lettering: { text: "Muster", area },
          },
        },
      ]);
    },
    { d: base.d, area: AREA },
  );
  let kept;
  try {
    // 1. The table of the orders, and what its names take before anything starts.
    await page.evaluate(() => document.activeElement?.blur());
    await menuCommand(app, "names-list");
    await page.waitForSelector(`${open} textarea`);
    await page.fill(
      `${open} textarea`,
      "Name\tQuantity\nAnna\t2\nBen\t1\nClara\t1\nEmil\t1\nAnna\t1",
    );
    await page.waitForSelector(`${open} .names-tile:nth-child(4)`);
    const takes = await plan();
    expect(
      /^6 pieces, 4 different names\. 4 names are new: 8 pictures of your ChatGPT plan, about 4 minutes\./.test(
        takes,
      ),
      `The plan doesn't say what the names take: ${takes}`,
    );
    await shoot("plan");

    // 2. One click draws them one after the other, also with the sheet closed; the one
    // that failed doesn't stop the others, and one whose letter has no hold needs a look.
    await press("draw");
    await page.waitForSelector(`${open} [data-names="stop"]`);
    await stands("Anna", "done");
    await shoot("running");
    await press("close");
    await page.evaluate(() => document.activeElement?.blur());
    await menuCommand(app, "names-list");
    await stands("Emil", "look");
    await stands("Clara", "failed");
    await page.waitForSelector(`${open} [data-names="stop"]`, {
      state: "detached",
    });
    await shoot("review");
    expect(
      (await tile("Anna").locator("path").getAttribute("d")) !==
        (await tile("Ben").locator("path").getAttribute("d")),
      "Two names have the same outline.",
    );
    expect(
      (await names()) === "Muster",
      "A name went into the drawing already.",
    );

    // 3. The one that failed again, another draft of one, and one left out.
    await press("draw");
    await stands("Clara", "done");
    expect(
      (await plan()).includes("Every name is drawn"),
      `A list that is drawn still takes something: ${await plan()}`,
    );
    const drafts = tile("Anna").locator('[data-name-act="next"]');
    expect(
      (await drafts.textContent()) === "Draft 1 of 2",
      `Anna has other drafts: ${await drafts.textContent()}`,
    );
    await drafts.click();
    await tile("Anna").locator("button", { hasText: "Draft 2 of 2" }).waitFor();
    await tile("Ben").locator('[data-name-act="out"]').click();
    await stands("Ben", "out");
    await tile("Emil").locator('[data-name-act="large"]').click();
    await page.waitForSelector(`${open} .names-tile.large`);
    await shoot("large");
    await tile("Emil").locator('[data-name-act="large"]').click();
    if (out) {
      // The same in German, whose words are longer.
      const speak = async (language) => {
        await press("close");
        await page.evaluate(
          (language) => window.app.setSettings({ language }),
          language,
        );
        await menuCommand(app, "names-list");
        await page.waitForSelector(`${open} .names-tile`);
      };
      await speak("de");
      await shoot("german");
      await speak("en");
    }

    // 4. The order: the names of the list, with how many of each.
    await press("order");
    await page.waitForSelector("#order-sheet[open] .order-plates");
    const rows = await page.inputValue('#order-form textarea[name="rows"]');
    expect(
      rows === "Name\tQuantity\nAnna\t3\nClara\t1\nEmil\t1",
      `The order has other rows: ${JSON.stringify(rows)}`,
    );
    const copies = await page.textContent("#order-summary dd");
    expect(copies === "5", `The order makes ${copies} pieces.`);
    await shoot("order");
    await page.click('#order-form [value="cancel"]');

    // 5. The pieces on the plates as one step, each with its name, which undo takes back.
    await menuCommand(app, "names-list");
    await page.waitForSelector(`${open} [data-names="lay"]`);
    const drawnBefore = await steps();
    await press("lay");
    await page.waitForFunction(
      async () =>
        Object.values((await window.app.document()).objects).length === 5,
      null,
      { timeout: 60_000 },
    );
    expect(
      (await names()) === "Anna,Anna,Anna,Clara,Emil",
      `The pieces have other names: ${await names()}`,
    );
    const laid = await read();
    expect(
      Object.values(laid.objects).some((each) => each.name.includes("Clara")) &&
        (await steps()) === drawnBefore + 1,
      "The pieces aren't named after their names, or took more than one step.",
    );
    await shoot("laid");
    await page.evaluate(() => window.app.undo());
    expect((await names()) === "Muster", "Undo left a piece.");

    // 6. The design as a template: its names are there already.
    await page.evaluate(() =>
      window.app.saveTemplate("Kuchenstecker", ["sign"]),
    );
    kept = (await page.evaluate(() => window.app.templates())).find(
      (each) => each.name === "Kuchenstecker",
    );
    await page.click('#tools [data-command="add"]');
    await page.click('#add-menu [data-add="template"]');
    await page.click(`#template-form [data-template="${kept.id}"]`);
    await shoot("template");
    await page.click('#template-form [data-template-act="names"]');
    await page.waitForSelector(`${open} .names-tile`);
    expect(
      (await plan()).includes("Every name is drawn"),
      `The template forgot the names of its design: ${await plan()}`,
    );
    await press("close");

    // 7. And by a message of the chat, here on the computer, which draws only Ben, whom
    // the list left out: nothing, as Ben is drawn as well.
    await page.click('[data-panel="chat"]');
    const prompt = '.composer textarea[name="prompt"]';
    await page.fill(prompt, "Make this for the names Anna, Ben and Clara");
    await page.press(prompt, "Enter");
    await page.waitForFunction(
      () =>
        document
          .querySelector("#messages")
          .textContent.includes("All 3 names are drawn already"),
      null,
      { timeout: 20_000 },
    );
    await shoot("chat");
  } finally {
    await app.evaluate((_electron, was) => {
      process.getBuiltinModule("node:fs").copyFileSync = globalThis.copyBefore;
      process.getBuiltinModule("node:module").syncBuiltinESMExports();
      if (was === null) {
        delete process.env.PROMPTLINE_PICTURE_STAND_IN;
      } else {
        process.env.PROMPTLINE_PICTURE_STAND_IN = was;
      }
    }, was);
  }
  await page.evaluate(
    async ({ id, before }) => {
      await window.app.deleteTemplate(id);
      while ((await window.app.history()).done.length > before) {
        await window.app.undo();
      }
    },
    { id: kept.id, before },
  );
  console.log(
    "A list of names was drawn into a design, laid onto its plates and taken to an order.",
  );
}
