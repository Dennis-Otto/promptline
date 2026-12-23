// Small parts that fall through the honeycomb, as the user keeps them: test/e2e.mjs runs
// these steps with its own helpers. With PROMPTLINE_E2E_STILLS set to a folder, they
// leave a picture there.

import { mkdirSync } from "node:fs";
import path from "node:path";

/** Tokens to cut: a plate with a hole, and beside it five discs, two of them small. */
export function tokens(layer) {
  const base = (id, x, y) => ({
    id,
    name: id,
    transform: [1, 0, 0, 1, x, y],
    style: { fill: null, stroke: "#e03131", strokeWidth: 0.3 },
    process: "cut",
  });
  const disc = (id, x, y, radius) => ({
    ...base(id, x, y),
    kind: "ellipse",
    radiusX: radius,
    radiusY: radius,
  });
  return [
    {
      ...base("token-plate", 10, 10),
      kind: "rect",
      width: 60,
      height: 40,
      cornerRadius: 4,
    },
    disc("token-hole", 40, 30, 3),
    disc("token-large", 95, 30, 12),
    disc("token-small-1", 120, 22, 3.5),
    disc("token-small-2", 120, 38, 3.5),
  ].map((object, index) => ({ type: "add-object", layer, index, object }));
}

/**
 * Until the user says how wide a cell of the bed is, the check is quiet; typed into the
 * settings, it names the two small discs, not the plate, the large disc nor the waste of
 * the hole, and its button gives each two tabs, which undo takes back.
 */
export async function smallPartsSteps(page, { expect }) {
  const started = Date.now();
  await page.evaluate(async () => {
    const shown = await window.app.document();
    await window.app.edit("Empty for the tokens", [
      ...Object.keys(shown.objects).map((id) => ({
        type: "remove-object",
        id,
      })),
      { type: "set-assembly", assembly: null },
      {
        type: "add-layer",
        index: shown.layers.length,
        layer: {
          id: "tokens",
          name: "Tokens",
          visible: true,
          locked: false,
          process: "cut",
          objects: [],
        },
      },
    ]);
  });
  await page.evaluate(
    (operations) => window.app.edit("Tokens", operations),
    tokens("tokens"),
  );
  await page.waitForFunction(
    () =>
      document.querySelector("#canvas").dataset.objects === "5" &&
      !document.querySelector("#check").hasAttribute("data-checking"),
    null,
    { timeout: 10_000 },
  );
  await page.click("#check");
  await page.waitForSelector("#check-list:not([hidden])");
  const quiet = await page.textContent("#check-list");
  expect(
    !/fall/.test(quiet),
    `Without a cell of the bed the check says ${quiet}.`,
  );
  await page.keyboard.press("Escape");
  await page.click('[data-command="settings"]');
  const field = "#setting-bedCell";
  await page.waitForSelector(field, { state: "attached", timeout: 10_000 });
  await page.fill(field, "8");
  await page.press(field, "Tab");
  await page.waitForFunction(
    async () => (await window.app.settings()).bedCell === 8,
    null,
    { timeout: 5_000 },
  );
  await page.click("#settings [data-close]");
  await page.waitForFunction(
    () => document.querySelector("#check").className === "warning",
    null,
    { timeout: 10_000 },
  );
  await page.click("#check");
  const fix = '#check-list .fix:has-text("Hold with Tabs")';
  await page.waitForSelector(fix, { timeout: 10_000 });
  const said = await page.textContent("#check-list");
  expect(
    said.includes("2 parts to cut fall through the cells of your bed of 8 mm"),
    `The check says ${said}.`,
  );
  const out = process.env.PROMPTLINE_E2E_STILLS;
  if (out) {
    mkdirSync(out, { recursive: true });
    await page.screenshot({ path: path.join(out, "small-parts.png") });
  }
  await page.click(fix);
  await page.waitForFunction(
    async () => {
      const { objects } = await window.app.document();
      return (
        ["token-small-1", "token-small-2"].every(
          (id) => objects[id].tabs?.count === 2,
        ) && !objects["token-large"].tabs
      );
    },
    null,
    { timeout: 10_000 },
  );
  const undone = await page.evaluate(() => window.app.undo());
  expect(
    undone === "Hold 2 small part(s) with tabs",
    `The tabs were the step "${undone}".`,
  );
  await page.keyboard.press("Escape");
  await page.evaluate(() => window.app.setSettings({ bedCell: null }));
  console.log(`The small parts walked in ${Date.now() - started} ms.`);
}
