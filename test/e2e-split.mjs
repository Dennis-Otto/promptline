// A sign larger than the X1, split into pieces that join: test/e2e.mjs runs these steps.
// With PROMPTLINE_E2E_STILLS set to a folder, they leave pictures there.

import { mkdirSync } from "node:fs";
import path from "node:path";
import {
  callTool,
  expect,
  mcpClient,
  menuCommand,
  noisePng,
} from "./e2e-help.mjs";

const LINE = { fill: null, stroke: "#e03131", strokeWidth: 0.1 };
const FILLED = { fill: "#4a2c13", stroke: null, strokeWidth: 0 };

/** A sign of 900 × 200 mm with two holes, seven letters, a frame to score and a photo that lies across its middle. */
function sign() {
  const png = noisePng(120, 40, 7).toString("base64");
  const letters = [0, 1, 2, 3, 4, 5, 6].map((at) => ({
    id: `split-letter-${at}`,
    kind: "path",
    name: `Letter ${at + 1}`,
    transform: [1, 0, 0, 1, 90 + at * 110, 50],
    style: FILLED,
    process: "engrave-vector",
    d: "M 0 0 H 60 V 80 H 0 Z M 15 65 H 45 V 45 H 15 Z",
  }));
  const hole = (at) => ({
    id: `split-hole-${at}`,
    kind: "ellipse",
    name: `Hole ${at}`,
    transform: [1, 0, 0, 1, at === 1 ? 30 : 890, 30],
    style: LINE,
    process: "cut",
    radiusX: 4,
    radiusY: 4,
  });
  return [
    {
      id: "split-sign",
      kind: "rect",
      name: "Sign",
      transform: [1, 0, 0, 1, 10, 10],
      style: LINE,
      process: "cut",
      width: 900,
      height: 200,
      cornerRadius: 10,
    },
    hole(1),
    hole(2),
    {
      id: "split-frame",
      kind: "rect",
      name: "Frame",
      transform: [1, 0, 0, 1, 20, 20],
      style: LINE,
      process: "score",
      width: 880,
      height: 180,
      cornerRadius: 6,
    },
    ...letters,
    {
      id: "split-photo",
      kind: "image",
      name: "Photo",
      transform: [1, 0, 0, 1, 300, 145],
      style: { fill: null, stroke: null, strokeWidth: 0 },
      process: "engrave-raster",
      width: 300,
      height: 45,
      src: `data:image/png;base64,${png}`,
    },
  ];
}

/** Waits for the sheet and its seam: a line straight up and down has no width that would count as seen. */
const sheetOpen = (page) =>
  page.waitForSelector("#split-sheet[open] [data-seam]", { state: "attached" });

/** The pieces that a drawing has, by their groups, and how many plates it takes. */
const pieces = (page) =>
  page.evaluate(async () => {
    const shown = await window.app.document();
    return {
      plates: shown.plates ?? 1,
      groups: Object.values(shown.groups ?? {})
        .filter((group) => group.piece)
        .map((group) => ({ name: group.name, ...group.piece })),
      names: Object.values(shown.objects).map((object) => object.name),
      photos: Object.values(shown.objects)
        .filter((object) => object.kind === "image")
        .map((object) => ({ clip: object.clip, src: object.src.length })),
    };
  });

/**
 * The window says at once that a sign is larger than the X1, on the canvas, in the check
 * and in the inspector. Its sheet shows the seam between two letters, which the arrows
 * and the pointer move, and another joint; Split makes two numbered pieces on two plates,
 * the photo cut along the seam, which one undo takes back whole. The button of the check
 * does it at a click, and the chat with split_part.
 */
export async function splitSteps(page, app) {
  const started = Date.now();
  await page.evaluate(async () => {
    const shown = await window.app.document();
    await window.app.edit("Empty for the sign", [
      ...Object.keys(shown.objects).map((id) => ({
        type: "remove-object",
        id,
      })),
      { type: "set-assembly", assembly: null },
      { type: "set-plates", plates: 1 },
      {
        type: "set-artboard",
        artboard: { width: 615, height: 320, machine: "x1" },
      },
      { type: "set-material", material: null },
      {
        type: "add-layer",
        index: shown.layers.length,
        layer: {
          id: "split-layer",
          name: "Sign",
          visible: true,
          locked: false,
          process: "cut",
          objects: [],
        },
      },
    ]);
  });
  const refused = await page.evaluate(
    (objects) =>
      window.app.edit(
        "Sign",
        objects.map((object, index) => ({
          type: "add-object",
          layer: "split-layer",
          index,
          object,
        })),
      ),
    sign(),
  );
  expect(!refused, `The sign was refused: ${refused}.`);
  const steps = async () =>
    (await page.evaluate(() => window.app.history())).done.length;
  const before = await steps();
  // On the canvas, as soon as it is drawn: what is wrong, and the button that helps.
  await page.waitForFunction(
    () =>
      document
        .querySelector("#canvas-note:not([hidden]) .canvas-note-action")
        ?.textContent.startsWith("Split into Pieces"),
    null,
    { timeout: 10_000 },
  );
  await page.click("#canvas-note .canvas-note-action");
  await sheetOpen(page);
  const stills = process.env.PROMPTLINE_E2E_STILLS;
  const still = async (name) => {
    if (stills) {
      mkdirSync(stills, { recursive: true });
      await page.screenshot({ path: path.join(stills, `${name}.png`) });
    }
  };
  await still("split-sheet");
  const seam = () =>
    page.evaluate(() => {
      const slider = document.querySelector('#split-sheet [data-seam="1"]');
      return {
        at: Number(slider?.getAttribute("aria-valuenow")),
        from: Number(slider?.getAttribute("aria-valuemin")),
        to: Number(slider?.getAttribute("aria-valuemax")),
        focused: document.activeElement === slider,
        summary: document.querySelector("#split-sheet .split-summary")
          .textContent,
      };
    });
  const shown = await seam();
  // Between two letters: each is 60 mm wide and starts 80 mm from the left edge, then
  // each 110 mm further.
  const within = (shown.at - 80 + 1100) % 110;
  expect(
    shown.from < shown.at &&
      shown.at < shown.to &&
      within > 60 &&
      /^2 pieces of at most .*, 1 seam\.$/.test(shown.summary),
    `The sheet shows ${JSON.stringify(shown)}.`,
  );
  await page.focus('#split-sheet [data-seam="1"]');
  await page.keyboard.press("ArrowRight");
  const nudged = await seam();
  expect(
    Math.abs(nudged.at - shown.at - 1) < 0.11 && nudged.focused,
    `An arrow moved the seam from ${JSON.stringify(shown)} to ${JSON.stringify(nudged)}.`,
  );
  // The pointer takes it by its line and leaves it where it lets go.
  const line = await page
    .locator('#split-sheet [data-seam="1"] .line')
    .boundingBox();
  await page.mouse.move(line.x + line.width / 2, line.y + line.height / 3);
  await page.mouse.down();
  await page.mouse.move(line.x + 30, line.y + line.height / 3, { steps: 4 });
  await page.mouse.up();
  await page.waitForFunction(
    (at) =>
      Number(
        document
          .querySelector('#split-sheet [data-seam="1"]')
          ?.getAttribute("aria-valuenow"),
      ) >
      at + 5,
    nudged.at,
    { timeout: 5_000 },
  );
  // Back where Promptline puts it, then dovetails, and a piece too small to be one.
  await page.click('#split-sheet [data-split="reset"]');
  expect((await seam()).at === shown.at, "The seam didn't go back.");
  await page.fill('#split-sheet input[name="width"]', "10");
  await page.press('#split-sheet input[name="width"]', "Tab");
  await page.waitForSelector("#split-sheet .refusal:not([hidden])");
  await page.fill('#split-sheet input[name="width"]', "609");
  await page.selectOption('#split-sheet select[name="joint"]', "dovetail");
  await page.waitForSelector("#split-sheet .refusal", { state: "hidden" });
  await page.click('#split-sheet button[type="submit"]');
  await page.waitForFunction(
    async () => ((await window.app.document()).plates ?? 1) === 2,
  );
  const made = await pieces(page);
  expect(
    made.groups.length === 2 &&
      made.groups[0].name === "Sign 1/2" &&
      made.groups[1].name === "Sign 2/2" &&
      made.groups.every(({ joint }) => joint === "dovetail") &&
      made.photos.length === 2 &&
      made.photos.every(({ clip }) => Boolean(clip)) &&
      ["Hole 1", "Hole 2", "Letter 7", "Frame 1", "Frame 2"].every((name) =>
        made.names.includes(name),
      ),
    `Split made ${JSON.stringify(made)}.`,
  );
  await page.waitForFunction(
    () => !document.querySelector("#check").hasAttribute("data-checking"),
  );
  await still("split-made");
  // Every piece lies on its plate, with the part of the photo that it shows.
  await page.click("#check");
  const found = await page.textContent("#check-list");
  await page.click("#check");
  expect(
    !/beyond|overlap|too close|working area/.test(found),
    `After the split the check says ${found}.`,
  );
  expect(
    (await steps()) === before + 1,
    `The split took ${(await steps()) - before} steps.`,
  );
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    async () => ((await window.app.document()).plates ?? 1) === 1,
  );
  expect(
    (await pieces(page)).names.includes("Sign"),
    "Undo didn't bring the sign back.",
  );
  // In the check, at a click; its note opens the sheet of the sign again.
  await page.waitForFunction(
    () =>
      !document.querySelector("#check").hasAttribute("data-checking") &&
      document.querySelector("#check").className === "error",
  );
  await page.click("#check");
  await page.click("#check-list:not([hidden]) [data-fix]");
  await page.waitForFunction(
    async () => ((await window.app.document()).plates ?? 1) === 2,
  );
  await page.waitForFunction(() =>
    document
      .querySelector("#canvas-note:not([hidden]) .canvas-note-action")
      ?.textContent.startsWith("Other Seams"),
  );
  await page.click("#canvas-note .canvas-note-action");
  await sheetOpen(page);
  await page.click('#split-sheet [data-split="cancel"]');
  await page.waitForSelector("#split-sheet", { state: "hidden" });
  // The inspector warns of it, and the command of the menus opens the same sheet.
  await page.click('[data-panel="inspector"]');
  await menuCommand(app, "select-all");
  await page.waitForSelector(
    '#panel-inspector .inspector-warning-button[data-act="menu:split"]',
  );
  await menuCommand(app, "split");
  await sheetOpen(page);
  await page.keyboard.press("Escape");
  await page.waitForSelector("#split-sheet", { state: "hidden" });
  const client = await mcpClient(page, "e2e-split");
  if (client) {
    const planned = await callTool(client, "split_part", {
      part: "Sign",
      plan: true,
    });
    const at = Math.min(planned.seams[0].to, planned.seams[0].at + 5);
    const answer = await callTool(client, "split_part", {
      part: "Sign",
      joint: "straight",
      seams: [{ seam: "1", at }],
    });
    expect(
      planned.planned === true &&
        planned.pieces.length === 2 &&
        answer.pieces.length === 2 &&
        answer.seams[0].at === at &&
        answer.pieces[1].plate === 2 &&
        /glues them/.test(answer.notes.join(" ")),
      `split_part answered ${JSON.stringify(answer)} after ${JSON.stringify(planned)}.`,
    );
    await client.close();
    await page.evaluate(() => window.app.undo());
  }
  await page.evaluate(async () => {
    const drawn = await window.app.document();
    await window.app.edit("Without the sign", [
      ...Object.keys(drawn.objects).map((id) => ({
        type: "remove-object",
        id,
      })),
      { type: "remove-layer", id: "split-layer" },
    ]);
  });
  console.log(`Split checked in ${Date.now() - started} ms.`);
}
