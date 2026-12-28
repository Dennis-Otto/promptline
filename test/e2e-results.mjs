// How a job came out, walked as a workshop does: a file of an order ran, the cut wasn't
// through and the engraving is good; the material and the drawing take the new values
// where the user says so and only there, the materials show the way to them, and the
// agent reads and keeps the same. With PROMPTLINE_E2E_STILLS set to a folder, the steps
// leave pictures there, light and dark. test/e2e.mjs runs them.

import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { callTool, expect, mcpClient, menuCommand } from "./e2e-help.mjs";
import { removeFolder } from "./remove-folder.mjs";

export async function resultsSteps(page, app) {
  const folder = mkdtempSync(path.join(tmpdir(), "promptline-results-"));
  const project = path.join(folder, "Untersetzer.promptline");
  const photo = path.join(folder, "photo.png");
  const out = process.env.PROMPTLINE_E2E_STILLS;
  /** A picture in light and in dark, where the run leaves any. */
  const shoot = async (name) => {
    if (!out) {
      return;
    }
    mkdirSync(out, { recursive: true });
    for (const theme of ["light", "dark"]) {
      await page.emulateMedia({ colorScheme: theme });
      await page.waitForTimeout(250);
      await page.screenshot({
        path: path.join(out, `results-${name}-${theme}.png`),
      });
    }
  };
  const dark = await page.evaluate(
    () => matchMedia("(prefers-color-scheme: dark)").matches,
  );
  const results = () =>
    page.evaluate(() => window.app.results.list("plywood-3"));
  const plywood = async () =>
    (await page.evaluate(() => window.app.materials())).materials.find(
      ({ id }) => id === "plywood-3",
    ).laser;
  const drawn = async () =>
    Object.fromEntries(
      (await page.evaluate(() => window.app.document())).layers.map((layer) => [
        layer.process,
        layer.laser,
      ]),
    );
  /** Clicks a word of a process of the sheet, by the process's name. */
  const say = (process, name, value) =>
    page
      .locator("#result-form .result-work", { hasText: process })
      .locator(`input[name^="${name}:"]${value ? `[value="${value}"]` : ""}`)
      .click({ force: true });

  await page.evaluate(() => window.app.project("new-tab"));
  const { active: tab } = await page.evaluate(() => window.app.tabs());
  const before = await app.evaluate(
    ({ dialog }, { standIn, project }) => {
      globalThis.resultsSave = dialog.showSaveDialog;
      dialog.showSaveDialog = async () => ({
        canceled: false,
        filePath: project,
      });
      const was = process.env.PROMPTLINE_XTOOL_STAND_IN ?? null;
      process.env.PROMPTLINE_XTOOL_STAND_IN = standIn;
      return was;
    },
    { standIn: path.join(folder, "opened.txt"), project },
  );
  const client = await mcpClient(page, "e2e-results");
  try {
    await page.evaluate(() => window.app.startMaterial("plywood-3"));
    const refused = await page.evaluate(async () => {
      const { layers } = await window.app.document();
      const on = (process) =>
        layers.find((layer) => layer.process === process).id;
      const shape = (id, layer, more) => ({
        type: "add-object",
        layer,
        index: 0,
        object: {
          id,
          transform: [1, 0, 0, 1, 40, 40],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: null,
          ...more,
        },
      });
      return window.app.edit("A coaster", [
        shape("coaster", on("cut"), {
          kind: "rect",
          name: "Untersetzer",
          width: 100,
          height: 100,
          cornerRadius: 14,
        }),
        shape("motif", on("engrave-vector"), {
          kind: "ellipse",
          name: "Motiv",
          transform: [1, 0, 0, 1, 90, 90],
          style: { fill: "#000000", stroke: null, strokeWidth: 0.1 },
          radiusX: 26,
          radiusY: 26,
        }),
      ]);
    });
    expect(!refused, `The coaster was refused: ${refused}.`);
    const added = await page.evaluate(() =>
      window.app.orders.add({ name: "Untersetzer Sommer" }),
    );
    expect(!("refused" in added), `The order was refused: ${added.refused}.`);
    const start = await plywood();
    const old = await drawn();

    // 1. The file ran, and the sheet asks of each process that did.
    await page.click('[data-command="open-in-xtool"]');
    await page.waitForSelector('#order-bar [data-order-asked="ran"]');
    await page.click('#order-bar [data-order-asked="ran"]');
    await page.waitForSelector("#result-sheet[open]");
    expect(
      (await page.locator("#result-form .result-work").count()) === 2,
      "The sheet doesn't ask of the cut and of the engraving.",
    );
    expect(
      await page.locator("#order-bar").isHidden(),
      "The bar asks the same as the sheet.",
    );
    await shoot("asked");
    // Done without a word says what is missing, and *Later* asks again from the order.
    await page.click('#result-form button[type="submit"]');
    await page.waitForSelector("#result-form .refusal:not([hidden])");
    await page.click('#result-form [data-result-act="later"]');
    await page.waitForSelector("#result-sheet", { state: "hidden" });
    expect((await results()).length === 0, "Later kept a result.");
    await page.waitForSelector("#order-bar", { state: "hidden" });
    await page.click("#order-here .order-chip");
    await page.click('#orders-form [data-run-act="result"]');
    await page.waitForSelector("#result-sheet[open]");

    // 2. The cut wasn't through: more power, which stays a suggestion until the click.
    await say("Cut", "verdict", "weak");
    const advice = page
      .locator("#result-form .result-work", { hasText: "Cut" })
      .locator(".result-advice");
    await advice.locator(".result-change").waitFor();
    await shoot("suggested");
    await say("Cut", "way", "next");
    await say("Cut", "here");
    await say("Engrave", "verdict", "good");
    const shown = await page
      .locator("#result-form .result-work", { hasText: "Engrave" })
      .textContent();
    expect(/Proven/.test(shown ?? ""), `The engraving says ${shown}.`);
    await page.fill('#result-form [name="note"]', "Two corners held on");
    writeFileSync(photo, await page.locator("#canvas").screenshot());
    await page.setInputFiles("#result-photo", photo);
    await page.waitForSelector("#result-form .result-photo img");
    expect(
      (await page.inputValue('#result-form [name="note"]')) ===
        "Two corners held on",
      "The photo took the note away.",
    );
    await shoot("told");
    await page.click('#result-form button[type="submit"]');
    await page.waitForSelector("#result-sheet", { state: "hidden" });
    const kept = await plywood();
    const now = await drawn();
    expect(
      kept.cut.power > start.cut.power && now.cut.power === kept.cut.power,
      `The cut starts with ${JSON.stringify(kept.cut)}, the drawing has ${JSON.stringify(now.cut)}.`,
    );
    expect(
      JSON.stringify(kept["engrave-vector"]) ===
        JSON.stringify(start["engrave-vector"]) &&
        JSON.stringify(now["engrave-vector"]) ===
          JSON.stringify(old["engrave-vector"]),
      "The good engraving has other values.",
    );
    // The drawing's own values come back by undo; the material keeps what it learned.
    await page.evaluate(() => window.app.undo());
    expect(
      (await drawn()).cut.power === old.cut.power,
      "Undo left the new values in the drawing.",
    );
    const told = await results();
    expect(
      told.length === 2 &&
        told.every(({ note, photo: small }) => note && small) &&
        told.some(({ kept: took }) => took),
      `The results are ${JSON.stringify(told).slice(0, 600)}.`,
    );

    // 3. The material shows the way to its values, and what is proven.
    await page.evaluate(() => document.querySelector("#orders-sheet").close());
    await menuCommand(app, "materials");
    await page.waitForSelector(
      "#materials-sheet[open] .material-results .result-item",
    );
    await page.click(
      '#materials-sheet .material-item[data-material="plywood-3"]',
    );
    await page.waitForSelector(".material-results .result-proven");
    await page.locator(".material-results").scrollIntoViewIfNeeded();
    await shoot("material");
    // From there, the open drawing is asked about, and a wrong result goes.
    await page.click('.material-results [data-result-act="tell"]');
    await page.waitForSelector("#result-sheet[open]");
    await say("Engrave", "verdict", "strong");
    await page
      .locator("#result-form .result-work", { hasText: "Engrave" })
      .locator(".result-change")
      .waitFor();
    if (out) {
      await page.evaluate(() => window.app.setSettings({ language: "de" }));
      await page.waitForFunction(() => document.documentElement.lang === "de");
      await page.keyboard.press("Escape");
      await page.click('.material-results [data-result-act="tell"]');
      await page.waitForSelector("#result-sheet[open]");
      await say("Schneiden", "verdict", "weak");
      await say("Schneiden", "way", "next");
      await say("Gravieren", "verdict", "strong");
      await shoot("german");
      await page.evaluate(() => window.app.setSettings({ language: "en" }));
      await page.waitForFunction(() => document.documentElement.lang === "en");
      await page.keyboard.press("Escape");
      await page.click('.material-results [data-result-act="tell"]');
      await page.waitForSelector("#result-sheet[open]");
      await say("Engrave", "verdict", "strong");
    }
    await page.click('#result-form button[type="submit"]');
    await page.waitForFunction(
      () =>
        document.querySelectorAll(".material-results .result-item").length ===
        3,
    );
    expect(
      JSON.stringify((await plywood())["engrave-vector"]) ===
        JSON.stringify(start["engrave-vector"]),
      "A suggestion was taken without the click.",
    );
    await page.click(".material-results [data-result-delete]");
    await page.waitForFunction(
      () =>
        document.querySelectorAll(".material-results .result-item").length ===
        2,
    );
    // Where the words contradict each other, only a material test tells: its sheet opens
    // for that process, over nothing else.
    const before = await page.evaluate(async () =>
      (await window.app.results.list("plywood-3")).map(({ id }) => id),
    );
    await page.evaluate(async () => {
      const [good] = (await window.app.results.list("plywood-3")).filter(
        ({ verdict }) => verdict === "good",
      );
      const { work, material, device } = good;
      await window.app.results.add({
        material,
        device,
        note: "",
        answers: [
          {
            work: { ...work, laser: { ...work.laser, power: 30 } },
            verdict: "weak",
            next: false,
          },
        ],
      });
    });
    await page.click('.material-results [data-result-act="tell"]');
    await page.waitForSelector("#result-sheet[open]");
    await say("Engrave", "verdict", "strong");
    await page.click('#result-form [data-result-act="test"]');
    await page.waitForSelector("#materials-sheet", { state: "hidden" });
    await page.waitForFunction(
      () =>
        document.querySelectorAll("dialog[open]").length === 1 &&
        /engrave-vector/.test(
          document.querySelector('dialog[open] [name="process"]')?.value ?? "",
        ),
    );
    await page.keyboard.press("Escape");
    // Both words of the contradiction go again: what follows reads what was there before.
    const after = await page.evaluate(async (kept) => {
      for (const { id } of await window.app.results.list("plywood-3")) {
        if (!kept.includes(id)) {
          await window.app.results.remove(id);
        }
      }
      return (await window.app.results.list("plywood-3")).length;
    }, before);
    expect(after === before.length, `${after} results are left.`);

    // 4. The agent knows what is proven, keeps a word of the user and asks before the
    // material takes what comes of it.
    if (client) {
      const listed = await callTool(client, "list_results", {});
      expect(
        listed.count === 2 && listed.proven[0]?.process === "engrave-vector",
        `The agent lists ${JSON.stringify(listed)}.`,
      );
      const { results: said } = await callTool(client, "add_result", {
        verdict: "strong",
        process: "engrave",
      });
      expect(
        said[0].suggestion?.laser && said[0].suggestion.keepValues,
        `The agent hears ${JSON.stringify(said)}.`,
      );
      const taken = await callTool(client, "keep_values", {
        result: said[0].result,
      });
      expect(
        JSON.stringify((await plywood())["engrave-vector"]) ===
          JSON.stringify(taken.materialTook.laser),
        `The agent kept ${JSON.stringify(taken)}.`,
      );
    } else {
      console.log(
        "The tools of the results go untested here: another Promptline holds the port of MCP.",
      );
    }
  } finally {
    await page.emulateMedia({ colorScheme: dark ? "dark" : "light" });
    await page.evaluate(async () => {
      for (const open of document.querySelectorAll("dialog[open]")) {
        open.close();
      }
      for (const { id } of await window.app.results.list()) {
        await window.app.results.remove(id);
      }
      for (const { id } of (await window.app.orders.list()).orders) {
        await window.app.orders.remove(id);
      }
      await window.app.restoreMaterials("plywood-3");
    });
    await client?.close();
    await app.evaluate(({ dialog }, was) => {
      dialog.showSaveDialog = globalThis.resultsSave;
      if (was === null) {
        delete process.env.PROMPTLINE_XTOOL_STAND_IN;
      } else {
        process.env.PROMPTLINE_XTOOL_STAND_IN = was;
      }
    }, before);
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
    removeFolder(folder);
  }
}
