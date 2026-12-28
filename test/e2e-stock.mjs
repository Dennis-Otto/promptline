// The user's stock, walked as the user does: a sheet, a count of a blank and an offcut kept
// from the sheet of the stock, one offcut found that takes the drawing and laid under it, the
// job booked out after a look at what changes, and the same by the agent's tools and by the
// chat. test/e2e.mjs runs these steps with its own helpers. With PROMPTLINE_E2E_STILLS set to
// a folder, they leave pictures there, in light and dark.
import { mkdirSync } from "node:fs";
import path from "node:path";

export async function stockSteps(
  page,
  app,
  { expect, menuCommand, mcpClient, callTool, useFakeClaude },
) {
  const read = () => page.evaluate(() => window.app.document());
  const stock = () => page.evaluate(() => window.app.stock());
  const out = process.env.PROMPTLINE_E2E_STILLS;
  const wasDark = await page.evaluate(
    () => matchMedia("(prefers-color-scheme: dark)").matches,
  );
  const shoot = async (name) => {
    if (!out) {
      return;
    }
    mkdirSync(out, { recursive: true });
    for (const colorScheme of ["light", "dark"]) {
      await page.emulateMedia({ colorScheme });
      await page.waitForTimeout(150);
      await page.screenshot({
        path: path.join(out, `stock-${name}-${colorScheme}.png`),
      });
    }
    await page.emulateMedia({ colorScheme: wasDark ? "dark" : "light" });
  };
  const language = await page.evaluate(
    async () => (await window.app.settings()).language,
  );
  await page.evaluate(() => window.app.setSettings({ language: "de" }));
  await page.waitForFunction(() => document.documentElement.lang === "de");
  const form = "#stock-form";
  const fill = async (values) => {
    for (const [name, value] of Object.entries(values)) {
      await page.fill(`${form} [name="${name}"]`, value);
    }
  };
  const act = (what) => page.click(`${form} [data-stock-act="${what}"]`);
  const rows = (count) =>
    page.waitForFunction(
      (count) =>
        document.querySelectorAll("#stock-form .stock-row").length === count,
      count,
    );
  const open = async (command) => {
    await page.evaluate(() => document.activeElement?.blur());
    await menuCommand(app, command);
    await page.waitForSelector("#stock-sheet[open]");
  };
  const tabs = () => page.evaluate(() => window.app.tabs());
  const { active: first } = await tabs();
  await page.evaluate(() => window.app.project("new-tab"));
  await page.waitForFunction(
    async (first) => (await window.app.tabs()).active !== first,
    first,
  );
  const { active: second } = await tabs();

  // 1. An empty stock says what it is for, and with nothing drawn it finds no offcut.
  await open("stock-fit");
  await page.waitForSelector(`${form} .blank-note`);
  expect(
    (await page.textContent(`${form} .refusal`)).includes("noch nichts"),
    "The search for an offcut doesn't say that nothing is drawn.",
  );
  await shoot("empty");

  // 2. A sheet with its material, whose thickness fills itself in, and its lowest number.
  await act("new-sheet");
  await act("save");
  expect(
    (await page.textContent(`${form} .refusal`)).includes("Material"),
    "A sheet without its material isn't refused in words.",
  );
  await page.selectOption(`${form} [name="material"]`, "poplar-3");
  await page.waitForFunction(
    () =>
      document.querySelector('#stock-form [name="thickness"]')?.value === "3",
  );
  await fill({
    width: "600",
    height: "300",
    count: "5",
    least: "4",
    price: "4,50",
    place: "Regal 2",
  });
  await shoot("form-sheet");
  await act("save");
  await rows(1);
  const [sheet] = await stock();
  expect(
    sheet.kind === "sheet" &&
      sheet.material.id === "poplar-3" &&
      sheet.thickness === 3 &&
      sheet.price === 4.5 &&
      sheet.count === 5 &&
      sheet.place === "Regal 2",
    `The sheet isn't kept as it was filled in: ${JSON.stringify(sheet)}`,
  );

  // 3. A count of a blank, and two offcuts as rectangles.
  const glass = await page.evaluate(() =>
    window.app.saveBlank({
      name: "Weinglas 350 ml",
      kind: "cup",
      cup: { top: 64, bottom: 80 },
      height: 95,
      supplier: "Glas Muster",
      article: "WG-350",
    }),
  );
  await act("new-blank");
  await page.selectOption(`${form} [name="blank"]`, glass.id);
  await fill({ count: "2", least: "6" });
  await shoot("form-blank");
  await act("save");
  await rows(2);
  for (const [width, height] of [
    ["100", "60"],
    ["180", "120"],
  ]) {
    await act("new-offcut");
    await page.selectOption(`${form} [name="material"]`, "poplar-3");
    await fill({ width, height, place: "Kiste mit den kleinen Resten" });
    await act("save");
    await page.waitForSelector(`${form} .stock-list`);
  }
  await rows(4);
  // What is below its lowest number stands above the list, and one click copies it.
  await page.waitForSelector(`${form} .stock-buy`);
  await shoot("list");
  await act("copy-buy");
  await page.waitForFunction(
    () =>
      document.querySelector('[data-stock-act="copy-buy"]')?.textContent ===
      "Kopiert",
  );
  // One more by hand, which the bookings of the record keep.
  await page.click(`${form} [data-stock-more="${sheet.id}"]`);
  await page.waitForFunction(
    async (id) =>
      (await window.app.stock()).find((each) => each.id === id)?.count === 6,
    sheet.id,
  );
  await act("close");
  await page.waitForSelector("#stock-sheet", { state: "hidden" });

  // 4. A drawing of its material: which offcut takes it, and the drawing laid onto that.
  const client = await mcpClient(page, "e2e-stock");
  if (client) {
    await callTool(client, "set_material", { material: "poplar-3" });
    const { id: layer } = await callTool(client, "add_layer", {
      name: "Schnitt",
      process: "cut",
    });
    for (const at of [0, 1, 2]) {
      await callTool(client, "add_shape", {
        kind: "rect",
        name: `Teil ${at + 1}`,
        x: 10 + at * 70,
        y: 10,
        width: 60,
        height: 40,
        layer,
      });
    }
    await open("stock-fit");
    await page.waitForSelector(`${form} .stock-fit`);
    await page.waitForSelector(`${form} .stock-said .ring`, {
      state: "detached",
    });
    await shoot("fit");
    const fitting = await page.$$eval(
      `${form} .stock-fit [data-stock]`,
      (buttons) => buttons.map((button) => button.dataset.stock),
    );
    const large = (await stock()).find(({ width }) => width === 180);
    expect(
      fitting.join() === large.id,
      `Not only the large offcut takes the drawing: ${fitting}`,
    );
    const before = await read();
    await page.click(`${form} .stock-fit [data-stock]`);
    await page.waitForFunction(
      async () => (await window.app.document()).stock?.kind === "offcut",
    );
    const on = await read();
    expect(
      on.stock.id === large.id && on.bed.pieces.length === 1,
      `The offcut isn't under the drawing: ${JSON.stringify(on.stock)}`,
    );
    await page.evaluate(() => document.activeElement?.blur());
    await menuCommand(app, "zoom-fit");
    await page.click('[data-panel="inspector"]');
    const group = page.locator('#panel-inspector [data-act="leave-stock"]');
    await group.scrollIntoViewIfNeeded();
    await shoot("taken");
    // One undo takes back the offcut with the places of the parts.
    await menuCommand(app, "undo");
    await page.waitForFunction(
      async () => !(await window.app.document()).stock,
    );
    expect(
      JSON.stringify((await read()).objects) === JSON.stringify(before.objects),
      "One undo doesn't give the parts their places back.",
    );
    await menuCommand(app, "redo");
    await page.waitForFunction(
      async () => (await window.app.document()).stock?.kind === "offcut",
    );

    // 5. Booked out: first a look at what changes, which nothing does before the user says so.
    await open("stock-book");
    await page.waitForSelector(`${form} .stock-large svg`);
    await shoot("book-offcut");
    expect(
      (await stock()).some(({ id }) => id === large.id),
      "The look at a booking changed the stock.",
    );
    await fill({ place: "Regal 3", why: "Auftrag Sommer" });
    await act("book-now");
    await page.waitForFunction(
      async (id) => !(await window.app.stock()).some((each) => each.id === id),
      large.id,
    );
    await rows(4);
    const rest = (await stock()).find(({ place }) => place === "Regal 3");
    expect(
      rest?.kind === "offcut" &&
        rest.outline?.length > 1 &&
        rest.bookings[0].why === "Auftrag Sommer",
      `What is left isn't an offcut with its holes: ${JSON.stringify(rest)}`,
    );
    await page.click(`${form} [data-stock-edit="${rest.id}"]`);
    await page.click(`${form} .blank-more summary`);
    await shoot("form-offcut");
    await act("back");
    await shoot("list-booked");
    await act("close");

    // 6. The agent sees the stock, lays the drawing onto a sheet and books it out, which
    // takes two calls: the look first, then the user's yes.
    const listed = await callTool(client, "list_stock");
    expect(
      listed.stock.length === 4 && listed.buyList.includes("4 × Weinglas"),
      `The agent doesn't see the stock: ${JSON.stringify(listed)}`,
    );
    const found = await callTool(client, "find_offcut");
    expect(
      found.tried >= 1 && Array.isArray(found.fits),
      `The agent finds no offcut: ${JSON.stringify(found)}`,
    );
    const used = await callTool(client, "use_stock", { stock: sheet.id });
    expect(
      used.left === 0 && used.artboard.width === 600 && !(await read()).bed,
      `The agent doesn't lay the drawing onto the sheet: ${JSON.stringify(used)}`,
    );
    const look = await callTool(client, "book_out", {});
    expect(
      look.booked === false &&
        look.take[0].now === 6 &&
        look.take[0].after === 5 &&
        (await stock()).find(({ id }) => id === sheet.id).count === 6,
      `The first call books already, or doesn't say what changes: ${JSON.stringify(look)}`,
    );
    await open("stock-book");
    await page.waitForSelector(`${form} [data-stock-after="0"]`);
    await shoot("book-sheet");
    await act("back");
    await act("close");
    const done = await callTool(client, "book_out", {
      look: look.look,
      why: "Auftrag Winter",
      keep: [{ plate: 1, square: true, place: "Regal 1" }],
    });
    expect(
      done.booked === true &&
        done.offcuts.length === 1 &&
        !done.offcuts[0].outlined &&
        (await stock()).find(({ id }) => id === sheet.id).count === 5,
      `The second call doesn't book: ${JSON.stringify(done)}`,
    );
  }

  // 7. Short questions in the chat are answered here, without the agent.
  const away = await useFakeClaude(page);
  try {
    await page.click('[data-panel="chat"]');
    const prompt = '.composer textarea[name="prompt"]';
    const ask = async (question, answer) => {
      await page.fill(prompt, question);
      await page.press(prompt, "Enter");
      await page.waitForFunction(
        (answer) =>
          document.querySelector("#panel-chat")?.textContent?.includes(answer),
        answer,
      );
    };
    await ask("Was ist noch da?", "5 da, Regal 2");
    await shoot("chat");
    if (client) {
      await ask("Passt das auf einen Rest?", "passen alle Teile");
      await shoot("chat-fit");
    }
  } finally {
    await away?.();
  }

  // 8. A record is deleted once the user agrees; Escape leads from a form to the list.
  await open("stock");
  await page.click(`${form} [data-stock-edit="${sheet.id}"]`);
  await page.keyboard.press("Escape");
  await page.waitForSelector(`${form} .stock-list`);
  const many = (await stock()).length;
  await page.click(`${form} [data-stock-delete="${sheet.id}"]`);
  await page.waitForSelector("#alert[open]");
  await page.click('#alert button[data-answer="0"]');
  await rows(many - 1);
  await page.keyboard.press("Escape");
  await page.waitForSelector("#stock-sheet", { state: "hidden" });

  // Everything as it was before: the tab of these steps closed, the shelves empty.
  await page.evaluate(async () => {
    for (const { id } of await window.app.stock()) {
      await window.app.deleteStock(id);
    }
    for (const { id } of await window.app.blanks()) {
      await window.app.deleteBlank(id);
    }
  });
  await page.evaluate((id) => {
    void window.app.closeTab(id);
  }, second);
  await page.waitForFunction(
    (id) =>
      document.querySelector("#alert")?.open ||
      !document.querySelector(`#doc-tabs [data-tab="${id}"]`),
    second,
  );
  if (await page.evaluate(() => document.querySelector("#alert")?.open)) {
    await page.click('#alert button[data-answer="1"]');
  }
  await page.waitForFunction(
    (id) => !document.querySelector(`#doc-tabs [data-tab="${id}"]`),
    second,
  );
  await page.evaluate(
    (language) => window.app.setSettings({ language }),
    language,
  );
}
