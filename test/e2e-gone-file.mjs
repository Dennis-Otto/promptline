// A message whose file is gone since it was attached: it comes back into the field with
// its other file, and a note says which one it was, rather than go nowhere. test/e2e.mjs
// calls it.
import { rmSync, writeFileSync } from "node:fs";
import path from "node:path";

export async function goneFileSteps(page, { expect, folder }) {
  const [gone, stays] = ["gone-plan.txt", "kept-plan.txt"].map((name) => {
    const file = path.join(folder, name);
    writeFileSync(file, name);
    return file;
  });
  const field = '.composer textarea[name="prompt"]';
  await page.click('[data-panel="chat"]');
  const messages = () => page.locator("#messages > .message.user").count();
  const before = await messages();
  await page.setInputFiles('.composer input[name="files"]', [gone, stays]);
  await page.waitForFunction(
    () =>
      document.querySelectorAll(".pending-files .pending-file").length === 2,
  );
  rmSync(gone);
  await page.fill(field, "Cut both plans");
  await page.press(field, "Enter");
  await page.waitForFunction(() =>
    document
      .querySelector("#canvas-note:not([hidden])")
      ?.textContent.startsWith("gone-plan.txt"),
  );
  const left = await page.evaluate(
    (field) => ({
      words: document.querySelector(field).value,
      files: [...document.querySelectorAll(".pending-files .pending-file")].map(
        (chip) => chip.textContent.trim(),
      ),
      thinking: document.body.classList.contains("thinking"),
    }),
    field,
  );
  expect(
    left.words === "Cut both plans" &&
      left.files.length === 1 &&
      left.files[0].includes("kept-plan.txt") &&
      !left.thinking &&
      (await messages()) === before,
    `The message with a file that is gone left ${JSON.stringify(left)}.`,
  );
  await page.click("#canvas-note .canvas-note-close");
  await page.click(".pending-files .remove-file");
  await page.fill(field, "");
}
