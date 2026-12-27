// The user's blanks, walked as the user does: one kept from the sheet, one made of what the
// drawing is set to, both taken with a click, for this drawing and for a new one, and what
// lies over the rim found by the check. test/e2e.mjs runs these steps with its own helpers.
// With PROMPTLINE_E2E_STILLS set to a folder, they leave pictures there, in light and dark.
import { mkdirSync } from "node:fs";
import path from "node:path";
import { sayYes } from "./e2e-question.mjs";

export async function blankSteps(
  page,
  app,
  { expect, menuCommand, mcpClient, callTool, useFakeClaude },
) {
  const read = () => page.evaluate(() => window.app.document());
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
        path: path.join(out, `blanks-${name}-${colorScheme}.png`),
      });
    }
    await page.emulateMedia({ colorScheme: wasDark ? "dark" : "light" });
  };
  const language = await page.evaluate(
    async () => (await window.app.settings()).language,
  );
  await page.evaluate(() => window.app.setSettings({ language: "de" }));
  await page.waitForFunction(() => document.documentElement.lang === "de");
  const form = "#blank-form";
  const fill = async (values) => {
    for (const [name, value] of Object.entries(values)) {
      await page.fill(`${form} [name="${name}"]`, value);
    }
  };
  const act = (what) => page.click(`${form} [data-blank-act="${what}"]`);
  const names = () =>
    page.evaluate(async () =>
      (await window.app.blanks()).map(({ name }) => name).sort(),
    );

  // 1. An empty shelf says what it is for; a glass, filled in and kept.
  await menuCommand(app, "blanks");
  await page.waitForSelector("#blank-sheet[open] .blank-note");
  await shoot("empty");
  await act("new");
  await page.selectOption(`${form} [name="kind"]`, "cup");
  await act("save");
  expect(
    (await page.textContent(`${form} .refusal`)).includes("Namen"),
    "A blank without a name isn't refused in words.",
  );
  await fill({
    name: "Weinglas 350 ml",
    "cup-top": "64",
    "cup-bottom": "80,5",
    height: "95",
    "margin-top": "12",
    "margin-bottom": "6",
    price: "3,40",
  });
  await page.click(`${form} .blank-more summary`);
  await fill({ supplier: "Glas Muster", article: "WG-350", note: "Rand kalt" });
  await shoot("form-cup");
  await act("save");
  await page.waitForSelector(`${form} .blank-tile`);
  const [glass] = await page.evaluate(() => window.app.blanks());
  expect(
    glass.cup.bottom === 80.5 &&
      glass.margins.top === 12 &&
      glass.price === 3.4 &&
      glass.supplier === "Glas Muster" &&
      glass.machines.join() === "o1-rotary,x1-rotary",
    `The glass isn't kept as it was filled in: ${JSON.stringify(glass)}`,
  );

  // 2. A block of crystal by its usual size, and a round slate by its corner radius.
  await act("new");
  await page.selectOption(`${form} [name="kind"]`, "crystal");
  await page.click(`${form} [data-blank-usual]`);
  await fill({ name: "Kristall Probe" });
  await shoot("form-crystal");
  await act("save");
  await page.waitForSelector(`${form} .blank-tile:nth-child(2)`);
  await act("new");
  await fill({
    name: "Schiefer rund 100",
    width: "100",
    height: "100",
    corner: "50",
    thickness: "5",
    price: "1,20",
    "margin-top": "6",
    "margin-right": "6",
    "margin-bottom": "6",
    "margin-left": "6",
  });
  await shoot("form-flat");
  await act("save");
  await page.waitForSelector(`${form} .blank-tile:nth-child(3)`);
  await act("new");
  await page.selectOption(`${form} [name="kind"]`, "light");
  await fill({
    name: "Nachtlicht mit sehr langem Namen für den Sockel aus Buche",
    width: "120",
    height: "160",
    corner: "8",
    "margin-bottom": "15",
  });
  await act("save");
  await page.waitForSelector(`${form} .blank-tile:nth-child(4)`);
  await shoot("list");
  expect(
    (await names()).length === 4,
    `Not every blank is kept: ${await names()}`,
  );

  // 3. One click lays this drawing onto the slate, and one undo takes it back.
  const before = (await read()).artboard;
  await page.click(`${form} [data-blank][title^="Schiefer"]`);
  await page.waitForSelector("#blank-sheet", { state: "hidden" });
  const on = await read();
  expect(
    on.artboard.width === 100 && on.blank?.name === "Schiefer rund 100",
    `The drawing isn't on the slate: ${JSON.stringify([on.artboard, on.blank?.name])}`,
  );
  await page.evaluate(() => document.activeElement?.blur());
  await menuCommand(app, "zoom-fit");
  await shoot("taken");
  await menuCommand(app, "undo");
  await page.waitForFunction(async () => !(await window.app.document()).blank);
  expect(
    JSON.stringify((await read()).artboard) === JSON.stringify(before),
    "One undo doesn't give the artboard back.",
  );

  // 4. For a new drawing, in a tab of its own; the inspector says which one it is.
  const tabs = () => page.evaluate(() => window.app.tabs());
  const { active: first } = await tabs();
  await menuCommand(app, "blanks");
  await page.waitForSelector("#blank-sheet[open]");
  await page.check(`${form} [name="blank-into"][value="new"]`);
  await page.click(`${form} [data-blank][title^="Weinglas"]`);
  await page.waitForFunction(
    async () => (await window.app.document()).blank?.kind === "cup",
  );
  const { active: second } = await tabs();
  expect(second !== first, "The new drawing has no tab of its own.");
  await page.waitForSelector("#blank-sheet", { state: "hidden" });
  await page.click('[data-panel="inspector"]');
  const group = '[aria-label="Rohling: Weinglas 350 ml"]';
  await page.waitForSelector(group);
  await page.locator(group).scrollIntoViewIfNeeded();
  await shoot("inspector");

  // 5. What reaches onto the rim is a finding of the check, with its place, and the tools
  // of the agent say where to stay.
  const client = await mcpClient(page, "e2e-blanks");
  if (client) {
    const listed = await callTool(client, "list_blanks");
    expect(
      listed.blanks.length === 4 && listed.drawing.name === "Weinglas 350 ml",
      `The agent doesn't see the blanks: ${JSON.stringify(listed)}`,
    );
    const { y, height } = listed.drawing.area;
    expect(y === 12 && height === 77, "The rim isn't kept free.");
    const { id: layer } = await callTool(client, "add_layer", {
      name: "Druck",
      process: "engrave-raster",
    });
    const add = (name, top) =>
      callTool(client, "add_shape", {
        kind: "rect",
        name,
        x: 40,
        y: top,
        width: 30,
        height: 20,
        layer,
        fill: "#204060",
      });
    await add("Zu hoch", 4);
    await add("Darunter", 40);
    const { findings } = await callTool(client, "check_document");
    const beyond = findings.filter(({ kind }) => kind === "blank-area");
    expect(
      beyond.length === 1 && beyond[0].ids?.length === 1,
      `The check doesn't find what lies on the rim: ${JSON.stringify(findings)}`,
    );
    await shoot("rim");

    // 6. The agent keeps one from a row of a table, takes it and deletes it.
    const kept = await callTool(client, "save_blank", {
      name: "Untersetzer Probe",
      width: 90,
      height: 90,
      thickness: 4,
      corner: 8,
      price: 0.8,
    });
    expect(
      kept.missing.some((each) => each.startsWith("material")),
      `The agent isn't told what is missing: ${JSON.stringify(kept)}`,
    );
    const used = await callTool(client, "use_blank", {
      blank: "Untersetzer Probe",
    });
    expect(used.artboard.width === 90, "The agent doesn't take the blank.");
    await callTool(client, "use_blank", { blank: null });
    expect(!(await read()).blank, "The agent doesn't leave the blank.");
    // Which asks the user first, in a window of the app's own, with Cancel as its default.
    const opened = app.waitForEvent("window", { timeout: 30_000 });
    const gone = callTool(client, "delete_blank", {
      blank: "Untersetzer Probe",
    });
    const question = await opened;
    await question.waitForSelector("#confirm button.default");
    expect(
      (await question.evaluate(() => document.body.textContent)).includes(
        "Untersetzer Probe",
      ),
      "The question doesn't say what goes.",
    );
    await sayYes(question, "#confirm button:not(.default)");
    await gone;
    expect((await names()).length === 4, "The agent doesn't delete the blank.");
  }

  // 7. A short request in the chat takes one here, without the agent.
  const done = await useFakeClaude(page);
  try {
    await page.click('[data-panel="chat"]');
    const prompt = '.composer textarea[name="prompt"]';
    await page.fill(prompt, "Nimm den Rohling Schiefer rund 100");
    await page.press(prompt, "Enter");
    await page.waitForFunction(
      async () => (await window.app.document()).blank?.width === 100,
    );
    await page.waitForFunction(() =>
      document
        .querySelector("#panel-chat")
        ?.textContent?.includes("ist jetzt für Schiefer rund 100"),
    );
    await shoot("chat");
  } finally {
    await done?.();
  }

  // 8. One made of the drawing with the outline of what is selected, then edited, copied
  // and deleted.
  await page.evaluate(() => document.activeElement?.blur());
  await menuCommand(app, "select-all");
  await menuCommand(app, "blanks");
  await page.waitForSelector("#blank-sheet[open]");
  await act("save-current");
  await fill({ name: "Aus der Auswahl" });
  await act("take-outline");
  await page.waitForSelector(`${form} [data-blank-act="drop-outline"]`);
  await page.setInputFiles("#blank-photo", {
    name: "foto.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      "base64",
    ),
  });
  await page.waitForSelector(`${form} .blank-shown img`);
  await act("save");
  await page.waitForSelector(`${form} .blank-tile:nth-child(5)`);
  await page.click(`${form} [data-blank-copy][title^="Aus der Auswahl"]`);
  await act("save");
  await page.waitForSelector(`${form} .blank-tile:nth-child(6)`);
  expect(
    (await names()).includes("Aus der Auswahl, Kopie"),
    `The copy isn't kept: ${await names()}`,
  );
  await page.click(
    `${form} [data-blank-delete][title^="Aus der Auswahl, Kopie"]`,
  );
  await page.waitForSelector("#alert[open]");
  await page.click('#alert button[data-answer="0"]');
  await page.waitForSelector(`${form} .blank-tile:nth-child(6)`, {
    state: "detached",
  });
  await page.click(`${form} [data-blank-edit][title^="Aus der Auswahl"]`);
  await fill({ name: "Etikett" });
  await act("save");
  await page.waitForSelector(`${form} [data-blank][title^="Etikett"]`);
  // With many, the search finds them by their words.
  await page.evaluate(async () => {
    for (const at of [1, 2, 3]) {
      await window.app.saveBlank({
        name: `Probe ${at}`,
        kind: "picture",
        width: 200,
        height: 100 * at,
      });
    }
  });
  await page.waitForSelector(`${form} .blank-find:not([hidden])`);
  await page.fill(`${form} .blank-find`, "leinwand 300");
  await page.waitForFunction(
    () => document.querySelectorAll("#blank-form .blank-tile").length === 1,
  );
  await shoot("search");
  await act("close");
  await page.waitForSelector("#blank-sheet", { state: "hidden" });

  // 9. A new drawing begins on one from the start page.
  await page.evaluate(() => window.app.project("new-tab"));
  await page.waitForSelector("[data-start-blank]");
  await shoot("start");
  await page.click('[data-start-blank][title^="Etikett"]');
  await page.waitForFunction(
    async () => (await window.app.document()).blank?.name === "Etikett",
  );
  // The page gives way to the blank, and comes back with an undo.
  await page.waitForSelector("[data-start-blank]", { state: "hidden" });
  await shoot("started");
  await menuCommand(app, "undo");
  await page.waitForSelector("[data-start-blank]");

  // Everything as it was before: the tabs of these steps closed and the shelf empty.
  await page.evaluate(async () => {
    for (const { id } of await window.app.blanks()) {
      await window.app.deleteBlank(id);
    }
  });
  const { active: third } = await tabs();
  for (const id of [third, second]) {
    if (id === first) {
      continue;
    }
    await page.evaluate((id) => {
      void window.app.closeTab(id);
    }, id);
    await page.waitForFunction(
      (id) =>
        document.querySelector("#alert")?.open ||
        !document.querySelector(`#doc-tabs [data-tab="${id}"]`),
      id,
    );
    if (await page.evaluate(() => document.querySelector("#alert")?.open)) {
      await page.click('#alert button[data-answer="1"]');
    }
    await page.waitForFunction(
      (id) => !document.querySelector(`#doc-tabs [data-tab="${id}"]`),
      id,
    );
  }
  await page.evaluate(
    (language) => window.app.setSettings({ language }),
    language,
  );
}
