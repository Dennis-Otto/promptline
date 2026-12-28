// The parts of the workshop together, as one job goes through them: an order whose project
// opens for the page that the customer approves, which is filled in from it, for its picture,
// and for what it took out of the stock once it is done, which nobody is asked twice.
// test/e2e.mjs runs these steps with its own helpers. With PROMPTLINE_E2E_STILLS set to a
// folder, they leave pictures there, in light and dark.
import { existsSync, mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { removeFolder } from "./remove-folder.mjs";
import { hasWebgl } from "./webgl.mjs";

export async function workshopSteps(page, app, { expect, menuCommand }) {
  const folder = mkdtempSync(path.join(tmpdir(), "promptline-workshop-"));
  const project = path.join(folder, "Untersetzer.promptline");
  const out = process.env.PROMPTLINE_E2E_STILLS;
  const { dark, language } = await page.evaluate(async () => ({
    dark: matchMedia("(prefers-color-scheme: dark)").matches,
    language: (await window.app.settings()).language,
  }));
  const shoot = async (name) => {
    if (!out) {
      return;
    }
    mkdirSync(out, { recursive: true });
    for (const theme of ["light", "dark"]) {
      await page.emulateMedia({ colorScheme: theme });
      await page.waitForTimeout(250);
      await page.screenshot({
        path: path.join(out, `workshop-${name}-${theme}.png`),
      });
    }
    await page.emulateMedia({ colorScheme: dark ? "dark" : "light" });
  };
  const tabs = () => page.evaluate(() => window.app.tabs());
  const stock = () => page.evaluate(() => window.app.stock());
  const closed = (sheet) =>
    page.waitForSelector(`${sheet}[open]`, { state: "detached" });
  const { active: first } = await tabs();
  // Without WebGL, as on a server of the CI without a graphics card, both sheets say so in
  // place of their picture and their page; what the order fills in stays the same.
  const webgl = await hasWebgl(page);
  const saysWhy = (form) =>
    page.waitForFunction(
      (form) =>
        /WebGL/.test(
          document.querySelector(`${form} .product-wait`).textContent,
        ),
      form,
    );
  /** The tab that shows, by its name; its drawing is the one of main then. */
  const shows = (name) =>
    page.waitForFunction(
      (name) =>
        document
          .querySelector('#doc-tabs [aria-selected="true"]')
          ?.textContent.includes(name),
      name,
    );
  /** The sheet of the orders on the one order, by the status bar or the menu. */
  const openOrder = async () => {
    await page.evaluate(() => document.activeElement?.blur());
    await menuCommand(app, "orders");
    await page.waitForSelector("#orders-sheet[open] .order-item");
    await page.click("#orders-form .order-item");
    await page.waitForSelector('#orders-form [data-order-action="approval"]');
  };
  const state = async (value) => {
    await openOrder();
    await page.selectOption('#orders-form [name="state"]', value);
  };

  await app.evaluate(({ dialog }, project) => {
    globalThis.workshopSave = dialog.showSaveDialog;
    dialog.showSaveDialog = async () => ({
      canceled: false,
      filePath: project,
    });
  }, project);
  await page.evaluate(() => window.app.setSettings({ language: "de" }));
  await page.waitForFunction(() => document.documentElement.lang === "de");
  await page.evaluate(() => window.app.project("new-tab"));
  await page.waitForFunction(
    async (first) => (await window.app.tabs()).active !== first,
    first,
  );
  const { active: tab } = await tabs();
  try {
    // 1. Four coasters on a sheet of the stock, and their order, which saves the project.
    const refused = await page.evaluate(async () => {
      const { layers } = await window.app.document();
      const cut = layers.find(({ process }) => process === "cut").id;
      const mark = layers.find(({ process }) => process !== "cut").id;
      const round = (id, x, y, radius, process) => ({
        id,
        kind: "ellipse",
        name: id,
        transform: [1, 0, 0, 1, x, y],
        style:
          process === "cut"
            ? { fill: null, stroke: "#000000", strokeWidth: 0.1 }
            : { fill: "#000000", stroke: null, strokeWidth: 0 },
        process,
        radiusX: radius,
        radiusY: radius,
      });
      return window.app.edit("Coasters", [
        { type: "set-artboard", artboard: { width: 600, height: 300 } },
        {
          type: "set-material",
          material: { id: "poplar-3", name: "Pappelsperrholz 3 mm" },
        },
        ...[60, 160, 260, 360].flatMap((x, at) => [
          {
            type: "add-object",
            layer: cut,
            index: at,
            object: round(`coaster-${at}`, x, 60, 45, "cut"),
          },
          {
            type: "add-object",
            layer: mark,
            index: at,
            object: round(`dot-${at}`, x, 60, 18, "engrave-raster"),
          },
        ]),
      ]);
    });
    expect(!refused, `The coasters were refused: ${refused}.`);
    await page.evaluate(() =>
      window.app.saveStock({
        kind: "sheet",
        material: { id: "poplar-3", name: "Pappelsperrholz 3 mm" },
        width: 600,
        height: 300,
        thickness: 3,
        count: 6,
      }),
    );
    const added = await page.evaluate(() =>
      window.app.orders.add({
        name: "Vier Untersetzer",
        customer: "Muster",
        quantity: "4",
        price: "32,00",
        due: "2027-01-15",
        state: "offer",
      }),
    );
    expect(
      added.order?.number === 1 && existsSync(project),
      `The order wasn't made: ${JSON.stringify(added).slice(0, 300)}.`,
    );

    // 2. From another drawing, the order opens its project for the page to approve, which
    // says what the order says.
    await page.evaluate((id) => window.app.selectTab(id), first);
    await page.waitForFunction(
      async (first) => (await window.app.tabs()).active === first,
      first,
    );
    await openOrder();
    await shoot("order");
    await page.click('#orders-form [data-order-action="approval"]');
    await page.waitForSelector("#approval-sheet[open]");
    await closed("#orders-sheet");
    await shows("Untersetzer");
    const fields = await page.$$eval(
      "#approval-form :is(input, select)[name]",
      (all) => Object.fromEntries(all.map((each) => [each.name, each.value])),
    );
    expect(
      fields.title === "Vier Untersetzer" &&
        fields.customer === "Muster" &&
        fields.quantity === "4" &&
        fields.price === "own" &&
        fields.own === "32,00" &&
        fields.due === "2027-01-15",
      `The page starts from ${JSON.stringify(fields)}, not from its order.`,
    );
    if (webgl) {
      await page.waitForFunction(() => {
        const paper = document.querySelector("#approval-form .approval-page");
        return (
          !document
            .querySelector("#approval-form")
            .hasAttribute("data-waiting") &&
          /Muster/.test(paper.shadowRoot?.textContent ?? "") &&
          /32,00/.test(paper.shadowRoot?.textContent ?? "")
        );
      });
    } else {
      await saysWhy("#approval-form");
    }
    await shoot("approval");
    // What the user changes stays while they look at the picture.
    await page.fill('#approval-form [name="note"]', "Mit Kork");
    await page.click('#approval-form [data-approval="picture"]');
    await page.waitForSelector("#product-sheet[open]");
    await page.click('#product-form [value="cancel"]');
    await page.waitForSelector("#approval-sheet[open]");
    expect(
      (await page.inputValue('#approval-form [name="note"]')) === "Mit Kork" &&
        (await page.inputValue('#approval-form [name="customer"]')) ===
          "Muster",
      "The page forgot its order while its picture was chosen.",
    );
    await page.click('#approval-form [value="cancel"]');
    await closed("#approval-sheet");

    // 3. Its picture, from the order as well.
    await openOrder();
    await page.click('#orders-form [data-order-action="product"]');
    await page.waitForSelector("#product-sheet[open]");
    if (webgl) {
      await page.waitForFunction(
        () =>
          !document.querySelector("#product-form .product-stage img").hidden,
      );
    } else {
      await saysWhy("#product-form");
    }
    await page.click('#product-form [value="cancel"]');
    await closed("#product-sheet");

    // 4. Done: what it took from the stock, to look at first, in the name of the order.
    await state("done");
    await page.waitForSelector('#stock-sheet[open] [name="take-0"]');
    const said = await page.evaluate(() => ({
      why: document.querySelector('#stock-form [name="why"]').value,
      count: document.querySelector('#stock-form [name="take-0"]').value,
    }));
    expect(
      said.why === "Nr. 1 · Vier Untersetzer" && said.count === "1",
      `The booking of the order says ${JSON.stringify(said)}.`,
    );
    await shoot("book");
    await page.click('#stock-form [data-stock-act="book-now"]');
    await page.waitForFunction(async () =>
      (await window.app.stock()).some(({ count }) => count === 5),
    );
    await page.click('#stock-form [data-stock-act="close"]');
    await closed("#stock-sheet");

    // 5. Done once more, by mistake: nobody is asked again, and nothing goes twice.
    await state("making");
    await page.selectOption('#orders-form [name="state"]', "done");
    await page.waitForFunction(
      async () => (await window.app.orders.list()).orders[0].state === "done",
    );
    await page.waitForTimeout(400);
    expect(
      !(await page.$("#stock-sheet[open]")) &&
        (await stock()).find(({ kind }) => kind === "sheet").count === 5,
      "An order that was booked out already is booked out again.",
    );
    await page.click('#orders-form [data-orders-act="close"]');
    await closed("#orders-sheet");
  } finally {
    await page.evaluate(async (language) => {
      for (const sheet of document.querySelectorAll("dialog[open]")) {
        sheet.close();
      }
      for (const { id } of (await window.app.orders.list()).orders) {
        await window.app.orders.remove(id);
      }
      for (const { id } of await window.app.stock()) {
        await window.app.deleteStock(id);
      }
      await window.app.setSettings({ language });
    }, language);
    await app.evaluate(({ dialog }) => {
      dialog.showSaveDialog = globalThis.workshopSave;
    });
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
    await removeFolder(folder);
  }
}
