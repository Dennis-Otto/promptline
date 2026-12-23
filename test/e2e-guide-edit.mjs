// An assembly guide edited by hand in its sheet and by the agent: test/e2e.mjs runs these
// steps with its own helpers, on the guide of a sphere that it made before.

/**
 * The user edits a guide by hand in the window: a step without a picture of its own
 * is refused with why, and the sheet stays; then the words of a step, a picture of the
 * chat added to it and the steps dragged into another order, saved as a new version.
 * The agent edits one too, with edit_assembly_guide.
 */
export async function guideEditSteps(page, { expect, call }, guide) {
  const versions = () =>
    page.evaluate(
      () =>
        [...document.querySelectorAll("#messages > .message.download")].filter(
          (card) =>
            card.querySelector(".download-name")?.textContent === "Kugel.pdf",
        ).length,
    );
  const before = await versions();
  const edited = await call("edit_assembly_guide", {
    guide: guide.file,
    steps: [
      { op: "change", step: 2, tip: "Langsam ziehen." },
      { op: "move", step: 2, to: 1 },
    ],
  });
  expect(
    edited.from === guide.file &&
      edited.steps === 2 &&
      edited.file.endsWith("Kugel.pdf") &&
      edited.file !== guide.file,
    `edit_assembly_guide made ${JSON.stringify(edited)}.`,
  );
  await page.waitForFunction(
    (count) =>
      [...document.querySelectorAll("#messages > .message.download")].filter(
        (card) =>
          card.querySelector(".download-name")?.textContent === "Kugel.pdf",
      ).length > count,
    before,
    { timeout: 10_000 },
  );
  const byAgent = await page.evaluate(
    (file) => window.app.guideRead(file),
    edited.file,
  );
  expect(
    byAgent?.source.steps[0]?.text === "Fädle den Faden ein." &&
      byAgent.source.steps[0].tip === "Langsam ziehen." &&
      byAgent.source.steps[1]?.text === "Leg Teil A vor dich.",
    `The guide that the agent edited holds ${JSON.stringify(byAgent?.source.steps)}.`,
  );
  const openEditor = async (file) => {
    await page.evaluate((file) => {
      for (const button of document.querySelectorAll(
        "#messages .download-edit",
      )) {
        button.toggleAttribute("data-e2e-edit", button.dataset.file === file);
      }
    }, file);
    await page.click("#messages .download-edit[data-e2e-edit]");
    await page.waitForSelector('#guide-editor[open][data-steps="2"]', {
      timeout: 10_000,
    });
  };
  const step = (n) => `#guide-editor .guide-edit-step:nth-child(${n})`;
  // The second step with the photo of the first in place of its own is refused.
  await openEditor(guide.file);
  await page.click(`${step(2)} .guide-edit-swap`);
  const choices = await page.evaluate(() => window.app.guidePictures());
  const at = (name) =>
    choices.findIndex((choice) => choice.file.endsWith(name));
  expect(
    at("Kugel-Foto.png") >= 0 && at("Kugel-Haken.png") >= 0,
    `The editor offers ${JSON.stringify(choices.map((choice) => choice.file))}.`,
  );
  await page.click(
    `#guide-editor .guide-picker:not([hidden]) .guide-pick[data-pick="${at("Kugel-Foto.png")}"]`,
  );
  await page.waitForSelector("#guide-editor .guide-picker[hidden]", {
    state: "attached",
  });
  await page.click("#guide-editor .guide-edit-save");
  await page.waitForSelector("#guide-editor .guide-edit-refused:not([hidden])");
  const refusal = {
    said: await page.textContent("#guide-editor .guide-edit-refused"),
    open: await page.evaluate(
      () => document.querySelector("#guide-editor").open,
    ),
    versions: await versions(),
  };
  expect(
    /\b1, 2\b/.test(refusal.said ?? "") &&
      refusal.open &&
      refusal.versions === before + 1,
    `A step without a picture of its own was answered with ${JSON.stringify(refusal)}.`,
  );
  // Escape asks before the change is lost: kept, the editor stays as it was; Cancel asks
  // too, and the change discarded closes it.
  await page.focus(`${step(1)} textarea[name="text"]`);
  await page.keyboard.press("Escape");
  await page.waitForSelector("#alert[open]");
  await page.click('#alert button[data-answer="1"]');
  await page.waitForSelector("#alert", { state: "hidden" });
  expect(
    await page.evaluate(() => document.querySelector("#guide-editor").open),
    "The editor of the guide closed though its changes were kept.",
  );
  await page.click("#guide-editor .guide-edit-cancel");
  await page.click('#alert button[data-answer="0"]');
  await page.waitForSelector("#guide-editor", { state: "hidden" });
  // The words, a new picture of the chat, the order; saved as a new version.
  await openEditor(guide.file);
  await page.fill(
    `${step(1)} textarea[name="text"]`,
    "Leg Teil A flach vor dich.",
  );
  await page.click(`${step(1)} .guide-edit-add-picture`);
  await page.click(
    `#guide-editor .guide-picker:not([hidden]) .guide-pick[data-pick="${at("Kugel-Haken.png")}"]`,
  );
  await page.waitForSelector(`${step(1)} .guide-edit-picture:nth-child(2)`);
  const handle = await page
    .locator(`${step(2)} .guide-edit-handle`)
    .boundingBox();
  const top = await page.locator(step(1)).boundingBox();
  await page.mouse.move(
    handle.x + handle.width / 2,
    handle.y + handle.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(handle.x + handle.width / 2, top.y + 4, { steps: 8 });
  await page.mouse.up();
  const order = await page.$$eval(
    '#guide-editor textarea[name="text"]',
    (fields) => fields.map((field) => field.value),
  );
  expect(
    order.join("|") === "Fädle den Faden ein.|Leg Teil A flach vor dich.",
    `Dragged, the steps of the editor read ${JSON.stringify(order)}.`,
  );
  await page.click("#guide-editor .guide-edit-save");
  await page.waitForSelector("#guide-editor", {
    state: "hidden",
    timeout: 10_000,
  });
  await page.waitForFunction(
    (count) =>
      [...document.querySelectorAll("#messages > .message.download")].filter(
        (card) =>
          card.querySelector(".download-name")?.textContent === "Kugel.pdf",
      ).length > count,
    before + 1,
    { timeout: 10_000 },
  );
  const newest = await page.evaluate(
    () =>
      [...document.querySelectorAll("#messages .download-edit")].at(-1)?.dataset
        .file,
  );
  const saved = await page.evaluate(
    (file) => window.app.guideRead(file),
    newest,
  );
  expect(
    newest !== guide.file &&
      newest !== edited.file &&
      saved?.source.title === "Kugel" &&
      saved.source.steps.map((each) => each.text).join("|") ===
        "Fädle den Faden ein.|Leg Teil A flach vor dich." &&
      saved.source.steps[1]?.pictures.length === 2 &&
      saved.source.steps[1]?.tip === "Glatte Seite oben.",
    `The guide edited by hand holds ${JSON.stringify(saved?.source.steps)}.`,
  );
}
