// The text of a picture read here, walked as the chat agent calls it and as the user
// asks for it in the menu: test/e2e.mjs runs these steps with its own helpers.

import { barTitles } from "./e2e-bar.mjs";

/**
 * The text of a picture read by Tesseract in the window: a sign drawn on a canvas,
 * placed as a picture, is read by read_text, its language data downloaded first from
 * the pinned version on jsDelivr, the real ones, as no stand-in can read; the bar above
 * the canvas says that Tesseract read it, and the menu's *Recognize Text* writes the
 * line as a text in its place, as a step of the user.
 */
export async function textSteps(page, _app, { expect, mcpClient, callTool }) {
  const client = await mcpClient(page, "e2e-text");
  // The objects that were there before, which the steps leave as they are.
  const before = Object.keys(
    (await page.evaluate(() => window.app.document())).objects,
  );
  try {
    if (!client) {
      return;
    }
    const call = (name, input) => callTool(client, name, input);
    await page.evaluate(async () => {
      const shown = await window.app.document();
      const layer =
        shown.layers.find((each) => each.visible && !each.locked) ??
        shown.layers[0];
      const canvas = document.createElement("canvas");
      // As wide as the words with a margin, so that none of them is cut off.
      const font = "bold 96px sans-serif";
      const measure = canvas.getContext("2d");
      measure.font = font;
      canvas.width =
        Math.ceil(measure.measureText("PROMPTLINE 2026").width) + 60;
      canvas.height = 200;
      const context = canvas.getContext("2d");
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.fillStyle = "#111111";
      context.font = font;
      context.textBaseline = "middle";
      context.fillText("PROMPTLINE 2026", 30, 100);
      return window.app.edit("A photo of a sign", [
        {
          type: "add-object",
          layer: layer.id,
          index: layer.objects.length,
          object: {
            id: "sign-photo",
            kind: "image",
            name: "Sign",
            transform: [1, 0, 0, 1, 10, 10],
            style: { fill: null, stroke: null, strokeWidth: 0 },
            process: null,
            width: (canvas.width / canvas.height) * 20,
            height: 20,
            src: canvas.toDataURL("image/png"),
          },
        },
      ]);
    });
    const bar = await barTitles(page);
    const reading = Date.now();
    const read = await call("read_text", { id: "Sign" });
    const byTesseract = Date.now() - reading;
    const title = (await bar.since()).at(-1);
    await bar.stop();
    const words = (read.text ?? "").replace(/\s+/g, " ").toUpperCase();
    expect(
      words.includes("PROMPTLINE") &&
        words.includes("2026") &&
        read.lines?.[0]?.confidence >= 50 &&
        read.lines[0].box.x >= 10 &&
        read.lines[0].box.y >= 10 &&
        read.lines[0].box.y + read.lines[0].box.height <= 30 &&
        ["Text read by Tesseract", "Text von Tesseract gelesen"].includes(
          title,
        ),
      `read_text answered ${JSON.stringify(read)}, the bar ${title}.`,
    );
    const steps = (await page.evaluate(() => window.app.history())).done.length;
    const written = await page.evaluate(() =>
      window.app.readTextHere("sign-photo"),
    );
    const after = await page.evaluate(async () => ({
      document: await window.app.document(),
      history: await window.app.history(),
    }));
    const texts = Object.values(after.document.objects).filter(
      (object) => object.kind === "text" && !before.includes(object.id),
    );
    expect(
      written?.texts === 1 &&
        texts.length === 1 &&
        texts[0].text.toUpperCase().includes("PROMPTLINE") &&
        after.document.objects["sign-photo"]?.kind === "image" &&
        after.history.done.length === steps + 1 &&
        after.history.done.at(-1)?.agent === null,
      `Recognize Text answered ${JSON.stringify(written)}, the texts ${JSON.stringify(texts.map((text) => text.text))}.`,
    );
    console.log(
      `Tesseract read "${words.trim()}" in ${byTesseract} ms, its language data downloaded first, and the menu wrote it in its place.`,
    );
  } finally {
    await page.evaluate(async (before) => {
      const shown = await window.app.document();
      const made = Object.keys(shown.objects).filter(
        (id) => !before.includes(id),
      );
      return made.length === 0
        ? null
        : window.app.edit(
            "Back from the text",
            made.map((id) => ({ type: "remove-object", id })),
          );
    }, before);
    await client?.close();
  }
}
