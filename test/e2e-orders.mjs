// The orders, walked as a workshop does: an order of the drawing that is open, its file
// opened in xTool Studio and marked as the one that ran, the same once more, a file that
// was changed since, a long list to search, and what the agent gets. A stand-in gets the
// files in place of xTool Studio. With PROMPTLINE_E2E_STILLS set to a folder, the steps
// leave pictures there, light and dark. test/e2e.mjs runs them.

import {
  appendFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { callTool, expect, mcpClient, menuCommand } from "./e2e-help.mjs";
import { giveValues } from "./e2e-values.mjs";
import { removeFolder } from "./remove-folder.mjs";

const day = (after) => {
  const at = new Date(Date.now() + after * 86_400_000);
  const two = (value) => String(value).padStart(2, "0");
  return `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`;
};

export async function ordersSteps(page, app) {
  const folder = mkdtempSync(path.join(tmpdir(), "promptline-orders-"));
  const standIn = path.join(folder, "opened.txt");
  const project = path.join(folder, "Schild.promptline");
  const xs = path.join(folder, "Schild.xs");
  const csv = path.join(folder, "Orders.csv");
  const opened = () =>
    existsSync(standIn)
      ? readFileSync(standIn, "utf8").split("\n").filter(Boolean)
      : [];
  const got = async (count) => {
    const until = Date.now() + 15_000;
    while (opened().length < count && Date.now() < until) {
      await page.waitForTimeout(50);
    }
    expect(
      opened().length === count && opened().at(-1) === xs,
      `xTool Studio got ${JSON.stringify(opened())}, not ${count} time(s) the sign.`,
    );
  };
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
        path: path.join(out, `orders-${name}-${theme}.png`),
      });
    }
  };
  const dark = await page.evaluate(
    () => matchMedia("(prefers-color-scheme: dark)").matches,
  );
  const field = (name) => `#orders-form .orders-detail [name="${name}"]`;
  const type = async (name, value) => {
    await page.fill(field(name), value);
    await page.dispatchEvent(field(name), "change");
  };
  const orders = async () =>
    (await page.evaluate(() => window.app.orders.list())).orders;
  /** The first order as its sheet has it, once it is so. */
  const orderIs = async (what, is) => {
    const until = Date.now() + 10_000;
    for (;;) {
      const [first] = await orders();
      const open =
        first &&
        (await page.evaluate((id) => window.app.orders.open(id), first.id));
      if (open && is(open)) {
        return;
      }
      if (Date.now() > until) {
        throw new Error(`${what}: ${JSON.stringify(open)?.slice(0, 900)}`);
      }
      await page.waitForTimeout(100);
    }
  };

  await page.evaluate(() => window.app.project("new-tab"));
  const { active: tab } = await page.evaluate(() => window.app.tabs());
  const before = await app.evaluate(
    ({ dialog }, { standIn, project, csv }) => {
      globalThis.ordersSave = dialog.showSaveDialog;
      dialog.showSaveDialog = async (...given) => ({
        canceled: false,
        filePath: /\.csv$/.test(given.at(-1).defaultPath ?? "") ? csv : project,
      });
      const was = process.env.PROMPTLINE_XTOOL_STAND_IN ?? null;
      process.env.PROMPTLINE_XTOOL_STAND_IN = standIn;
      return was;
    },
    { standIn, project, csv },
  );
  const client = await mcpClient(page, "e2e-orders");
  try {
    const refused = await page.evaluate(async () => {
      const shown = await window.app.document();
      const cut = shown.layers.find((layer) => layer.process === "cut").id;
      return window.app.edit("A sign", [
        {
          type: "add-object",
          layer: cut,
          index: 0,
          object: {
            id: "order-sign",
            kind: "rect",
            name: "Schild",
            transform: [1, 0, 0, 1, 30, 30],
            style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
            process: null,
            width: 120,
            height: 60,
            cornerRadius: 12,
          },
        },
        {
          type: "add-object",
          layer: cut,
          index: 1,
          object: {
            id: "order-hole",
            kind: "ellipse",
            name: "Loch",
            transform: [1, 0, 0, 1, 90, 40],
            style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
            process: null,
            radiusX: 4,
            radiusY: 4,
          },
        },
      ]);
    });
    expect(!refused, `The sign was refused: ${refused}.`);
    await giveValues(page);

    // 1. The sheet, without an order, and a new one of the drawing that is open, which
    // is saved first.
    await menuCommand(app, "orders");
    await page.waitForSelector("#orders-sheet[open] .orders-none");
    await shoot("empty");
    await page.click('#orders-form [data-orders-act="new"]');
    await page.waitForSelector(field("name"));
    await type("name", "Türschild Muster");
    await type("customer", "Muster");
    await type("contact", "Musterweg 1, Musterstadt");
    await type("due", day(1));
    await type("quantity", "2");
    await type("price", "45.50");
    await shoot("new");
    await page.click('#orders-form [data-orders-act="add"]');
    await orderIs(
      "The new order isn't kept",
      ({ number, order, project }) =>
        number === "1" &&
        order.price === 4550 &&
        order.quantity === 2 &&
        project === "open" &&
        order.picture?.startsWith("data:image/jpeg"),
    );
    expect(existsSync(project), "The new order didn't save its project first.");
    await page.waitForSelector('#orders-form [data-orders-act="delete"]');
    // Its number stands in the status bar, whose button opens it again.
    await page.click('#orders-form [data-orders-act="close"]');
    await page.waitForSelector("#order-here .order-chip");
    expect(
      (await page.textContent("#order-here"))?.trim() === "No. 1",
      `The status bar says ${await page.textContent("#order-here")} of the order.`,
    );

    // 2. The file for xTool Studio is noted with it, and one click says that it ran.
    await page.click('[data-command="open-in-xtool"]');
    await got(1);
    await page.waitForSelector('#order-bar [data-order-asked="ran"]');
    await shoot("asked");
    await page.click('#order-bar [data-order-asked="ran"]');
    await orderIs(
      "The file isn't marked as the one that ran",
      ({ order }) =>
        order.runs.length === 1 &&
        order.runs[0].ran &&
        order.runs[0].name === "Schild" &&
        order.state === "making",
    );
    // It is asked how it came out as well, which can wait (test/e2e-results.mjs).
    await page.waitForSelector("#result-sheet[open]");
    await page.click('#result-form [data-result-act="later"]');
    await page.waitForSelector("#order-bar", { state: "hidden" });
    await page.click("#order-here .order-chip");
    await page.waitForSelector("#orders-sheet[open] .order-run.ran");
    const values = await page.textContent(".order-run-values");
    expect(
      /60 %, 12 mm\/s, 1×/.test(values ?? ""),
      `The order says the values ${values}.`,
    );
    await shoot("ran");

    // 3. The same once more: exactly that file, and the note says that it is the same.
    await page.click('#orders-form [data-run-act="again"]');
    await got(2);
    await page.waitForSelector("#orders-sheet", { state: "hidden" });
    await page.waitForFunction(() =>
      /exactly as it ran/.test(
        document.querySelector("#canvas-note")?.textContent ?? "",
      ),
    );
    await shoot("again");
    // Changed since, as by a save in xTool Studio, it opens only where the user says so.
    appendFileSync(xs, " ");
    await page.click("#order-here .order-chip");
    await page.click('#orders-form [data-run-act="again"]');
    await page.waitForSelector("#alert[open]");
    await shoot("changed");
    await page.click("#alert .alert-buttons button >> text=Cancel");
    await page.waitForSelector("#alert[open]", { state: "detached" });
    expect(opened().length === 2, "A changed file opened without the user.");

    // 4. A field changed keeps the order, and one that is wrong says why.
    await page.selectOption(field("state"), "done");
    await orderIs(
      "The state isn't kept",
      ({ order }) => order.state === "done",
    );
    await type("quantity", "0");
    await page.waitForFunction(
      () => !document.querySelector("#orders-form .refusal").hidden,
    );
    await type("quantity", "3");
    await orderIs(
      "The pieces aren't kept",
      ({ order }) => order.quantity === 3,
    );

    // 5. The agent reads it without the contact data, and with them where it asks.
    if (client) {
      const listed = await callTool(client, "list_orders", {});
      expect(
        listed.orders?.length === 1 &&
          listed.orders[0].order === "1" &&
          listed.orders[0].hasContact === true &&
          !JSON.stringify(listed).includes("Musterweg"),
        `The agent lists ${JSON.stringify(listed)}.`,
      );
      const read = await callTool(client, "get_order", {
        order: "1",
        contact: true,
      });
      expect(
        read.contact === "Musterweg 1, Musterstadt" && read.runs.length === 2,
        `The agent reads ${JSON.stringify(read)}.`,
      );
    } else {
      console.log(
        "The tools of the orders go untested here: another Promptline holds the port of MCP.",
      );
    }

    // 6. A long list: what is late first, and a search finds one.
    await page.evaluate(
      async (days) => {
        const things = [
          "Untersetzer",
          "Schlüsselanhänger mit Namen",
          "Etiketten",
          "Weihnachtskugel",
          "Vogelhaus aus Pappelsperrholz, wetterfest",
        ];
        for (const [at, due] of days.entries()) {
          await window.app.orders.add({
            name: `${things[at % things.length]} ${at + 2}`,
            customer: ["Sommer", "Winter", "Probe"][at % 3],
            quantity: String(at + 1),
            price: at % 2 ? "" : "19.90",
            ...(due ? { due } : {}),
            state: ["offer", "approved", "making", "delivered"][at % 4],
          });
        }
      },
      Array.from({ length: 24 }, (_, at) => (at % 5 ? day(at - 4) : "")),
    );
    await page.waitForFunction(
      () => document.querySelectorAll("#orders-form .order-row").length > 15,
    );
    const first = await page.textContent("#orders-form .order-row");
    expect(/late/.test(first ?? ""), `The list starts with ${first}.`);
    await shoot("list");
    await page.fill("#orders-form .orders-search", "vogelhaus winter");
    const found = await page.$$eval("#orders-form .order-name", (all) =>
      all.map((each) => each.textContent),
    );
    expect(
      found.length > 0 && found.every((name) => name.startsWith("Vogelhaus")),
      `The search finds ${JSON.stringify(found)}.`,
    );
    await page.fill("#orders-form .orders-search", "");
    await page.click('#orders-form [data-orders-act="csv"]');
    await page.waitForFunction(
      () => !document.querySelector("#orders-form .orders-said").hidden,
    );
    expect(
      readFileSync(csv, "utf8").split("\r\n").length > 25,
      "The table lacks orders.",
    );
    if (out) {
      await page.evaluate(() => window.app.setSettings({ language: "de" }));
      await page.waitForFunction(() => document.documentElement.lang === "de");
      await page.click('#orders-form [data-orders-act="close"]');
      await page.click("#order-here .order-chip");
      await page.fill("#orders-form .orders-search", "Türschild");
      await page.click("#orders-form .order-item");
      await page.waitForSelector("#orders-sheet[open] .order-run");
      await page.fill("#orders-form .orders-search", "");
      await shoot("german");
      await page.evaluate(() => window.app.setSettings({ language: "en" }));
      await page.waitForFunction(() => document.documentElement.lang === "en");
    }
    await page.click('#orders-form [data-orders-act="close"]');
  } finally {
    await page.emulateMedia({ colorScheme: dark ? "dark" : "light" });
    await page.evaluate(async () => {
      document.querySelector("#orders-sheet").close();
      for (const { id } of (await window.app.orders.list()).orders) {
        await window.app.orders.remove(id);
      }
    });
    await client?.close();
    await app.evaluate(({ dialog }, was) => {
      dialog.showSaveDialog = globalThis.ordersSave;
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
  expect((await orders()).length === 0, "The orders of the walk are left.");
}
