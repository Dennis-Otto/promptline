// The sketch of the chat in the walk, on paper, over a picture and on the phone.
// test/e2e.mjs walks them.

import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { probeGif } from "./e2e-chat-pictures.mjs";
import {
  agentSays,
  expect,
  inkIn,
  lastHeard,
  pairPhone,
  sketchStroke,
  unpairPhone,
  useEchoAgent,
} from "./e2e-help.mjs";
import { removeFolder } from "./remove-folder.mjs";

/**
 * A text and a dimension on the pad of the window, as a user writes them: the text
 * tool and a click put a field where the text begins, Enter puts it on the paper and
 * the sheet stays; the dimension's field offers its length in mm, which the user types
 * over. The eraser takes the text away whole, and Undo brings it back.
 */
async function sketchMarkSteps(page, paper) {
  const field = "#sketch-sheet .sketch-type";
  const box = await page.locator(paper).boundingBox();
  await page.click('#sketch-sheet [data-sketch-tool="text"]');
  await page.mouse.click(box.x + box.width * 0.1, box.y + box.height * 0.8);
  await page.waitForSelector(`${field}:not([hidden])`);
  await page.keyboard.type("Lid");
  await page.keyboard.press("Enter");
  const typed = await page.evaluate(
    (field) => ({
      open: document.querySelector("#sketch-sheet").open,
      hidden: document.querySelector(field).hidden,
    }),
    field,
  );
  expect(
    typed.open && typed.hidden,
    `Enter in the field of a text left ${JSON.stringify(typed)}.`,
  );
  const words = [0.09, 0.76, 0.12, 0.08];
  const before = await inkIn(page, paper, words);
  await page.click('#sketch-sheet [data-sketch-tool="dimension"]');
  await sketchStroke(page, paper, [
    [0.2, 0.92],
    [0.8, 0.92],
  ]);
  await page.waitForSelector(`${field}:not([hidden])`);
  const offered = await page.$eval(field, (input) => input.value);
  expect(
    /^\d+(\.\d)? mm$/.test(offered),
    `The field of the dimension offered "${offered}".`,
  );
  await page.keyboard.type("30 mm");
  await page.keyboard.press("Enter");
  // The eraser over the text takes it away whole; Undo brings it back.
  await page.click('#sketch-sheet [data-sketch-tool="eraser"]');
  await sketchStroke(page, paper, [
    [0.1, 0.8],
    [0.11, 0.8],
  ]);
  const erased = await inkIn(page, paper, words);
  await page.click('#sketch-sheet [data-sketch="undo"]');
  const back = await inkIn(page, paper, words);
  expect(
    before > 20 && erased === 0 && back === before,
    `The text had ${before} pixels, ${erased} after the eraser and ${back} after Undo.`,
  );
}

/**
 * Draw on It in the window, as a user goes: a picture of a slideshow large in the
 * sheet of the pictures, then the pad over it, whole, the picture chosen in its list;
 * a text and a dimension on it, in pixels, and the agent hears which picture the
 * sketch marks up. Then an animation of the chat from the list of the pad, whose
 * frame the agent hears.
 */
async function sketchOnPictureSteps(page, app, home) {
  const paper = "#sketch-sheet .sketch-ink";
  await page.click(".chat-media-open");
  await page.waitForSelector("#media-sheet[open] .media-tile img");
  const at = await page.evaluate(() => {
    const urls = new Set(
      [
        ...document.querySelectorAll(
          "#messages .slideshow .slide-files [data-path]",
        ),
      ].map((file) => file.dataset.url),
    );
    return [...document.querySelectorAll("#media-sheet .media-tile")].findIndex(
      (tile) => urls.has(tile.querySelector("img")?.getAttribute("src")),
    );
  });
  if (at < 0) {
    console.log(
      "Draw on It goes untested in the window: the chat has no slideshow.",
    );
    await page.keyboard.press("Escape");
    return;
  }
  await page.locator("#media-sheet .media-tile .media-view").nth(at).click();
  // The pad takes the shape of the picture shown large, whole.
  const large = await page.waitForFunction(
    () => {
      const big = document.querySelector("#media-sheet .media-big");
      return big?.complete && big.naturalWidth > 0
        ? big.naturalWidth / big.naturalHeight
        : null;
    },
    null,
    { timeout: 10_000 },
  );
  const shape = await large.jsonValue();
  await page.click('#media-sheet [data-media-act="draw"]');
  await page.waitForSelector("#sketch-sheet[open] .sketch-ink");
  const opened = await page.evaluate(() => {
    const ink = document.querySelector("#sketch-sheet .sketch-ink");
    const list = document.querySelector("#sketch-sheet [data-sketch-place]");
    return {
      media: document.querySelector("#media-sheet").open,
      place: list?.value,
      ground: document.querySelector('#sketch-sheet [data-ground="drawing"]')
        ?.textContent,
      shape: ink.width / ink.height,
      choices: [...(list?.options ?? [])].map((option) => option.value),
    };
  });
  expect(
    !opened.media &&
      /^picture:\d+$/.test(opened.place ?? "") &&
      opened.ground === "Picture" &&
      Math.abs(opened.shape - shape) < 0.02 &&
      opened.choices.includes("view"),
    `Draw on It opened the pad over a picture of the shape ${shape} as ${JSON.stringify(opened)}.`,
  );
  const box = await page.locator(paper).boundingBox();
  await page.click('#sketch-sheet [data-sketch-tool="text"]');
  await page.mouse.click(box.x + box.width * 0.4, box.y + box.height * 0.4);
  await page.waitForSelector("#sketch-sheet .sketch-type:not([hidden])");
  await page.keyboard.type("thicker");
  await page.keyboard.press("Enter");
  await page.click('#sketch-sheet [data-sketch-tool="dimension"]');
  await sketchStroke(page, paper, [
    [0.2, 0.8],
    [0.8, 0.8],
  ]);
  await page.waitForSelector("#sketch-sheet .sketch-type:not([hidden])");
  // Over a picture of the chat, no length in mm to offer.
  const offered = await page.$eval(
    "#sketch-sheet .sketch-type",
    (input) => input.value,
  );
  await page.keyboard.type("12 mm");
  await page.keyboard.press("Enter");
  await page.click('#sketch-sheet [data-sketch="send"]');
  await page.waitForSelector(".pending-files .pending-file .file-thumb");
  await page.fill('.composer textarea[name="prompt"]', "Make this thicker");
  await page.press('.composer textarea[name="prompt"]', "Enter");
  await agentSays(page, "a mark-up of");
  const heard = await lastHeard(page);
  expect(
    offered === "" &&
      /- \S+Sketch\.png: a mark-up of picture \d+ of \d+ that generate_pictures made, \S+ \(its key in the chat: [\w-]+\): drawn over that picture/.test(
        heard,
      ) &&
      /in pixels of the sketch from its top left:\n {2}- text "thicker" in \w+, beginning at pixel \d+, \d+ \(\d+ % from the left, \d+ % from the top\)\n {2}- dimension "12 mm" in \w+, from pixel/.test(
        heard,
      ) &&
      /A mark-up of a picture of the chat asks for a change/.test(heard),
    `For a mark-up the agent heard ${heard.slice(0, 1600)} (offered "${offered}").`,
  );
  // An animation from the list of the pad: the frame that the chat shows. It comes to
  // the chat here, as a view of a build does: those of the steps before went with it as
  // another tab showed, and this was never walked.
  const animation = path.join(home, "Probe.gif");
  writeFileSync(animation, probeGif());
  await app.evaluate(
    ({ BrowserWindow }, picture) =>
      BrowserWindow.getAllWindows()[0]?.webContents.send("chat-event", {
        type: "views",
        title: "The bar goes round",
        pictures: [picture],
      }),
    {
      path: animation,
      key: "e2e-sketch-frame",
      url: `data:image/gif;base64,${readFileSync(animation).toString("base64")}`,
    },
  );
  await page.waitForSelector("#messages img.view[data-path$='Probe.gif']", {
    state: "attached",
    timeout: 10_000,
  });
  await page.click(".composer .sketch");
  await page.waitForSelector("#sketch-sheet[open] [data-sketch-place]");
  // The list offers the pictures of the chat as the sheet of the pictures does, the
  // newest row first; the place of the newest animation among them.
  const gif = await page.evaluate(() => {
    const rows = [
      ...document.querySelectorAll(
        "#messages > .slideshow, #messages > .message.download, #messages > .message.views",
      ),
    ].reverse();
    const kinds = rows.flatMap((row) =>
      row.classList.contains("views")
        ? [...row.querySelectorAll("img.view")].map((view) =>
            /\.gif$/i.test(view.dataset.path ?? "") ? "gif" : "view",
          )
        : row.classList.contains("slideshow")
          ? [...row.querySelectorAll(".slide-files [data-path]")].map(
              () => "slide",
            )
          : [],
    );
    const at = kinds.indexOf("gif");
    return at >= 0 && at < 8 ? `picture:${at}` : null;
  });
  expect(gif, "The pad doesn't offer the newest animation of the chat.");
  await page.selectOption("#sketch-sheet [data-sketch-place]", gif);
  await page.waitForFunction(
    () =>
      document.querySelector('#sketch-sheet [data-ground="drawing"]')
        ?.textContent === "Picture",
    null,
    { timeout: 10_000 },
  );
  await sketchStroke(page, paper, [
    [0.3, 0.3],
    [0.6, 0.5],
  ]);
  await page.click('#sketch-sheet [data-sketch="send"]');
  await page.waitForSelector(".pending-files .pending-file");
  await page.fill('.composer textarea[name="prompt"]', "This frame");
  await page.press('.composer textarea[name="prompt"]', "Enter");
  await agentSays(page, "This frame");
  const frame = await lastHeard(page);
  expect(
    /: a mark-up of [^\n]*: drawn over that picture, whole and as wide and high as it, as frame \d+ of the \d+ of the animation showed\./.test(
      frame,
    ),
    `For an animation the agent heard ${frame.slice(0, 1200)}.`,
  );
}

/**
 * Draw on It on the phone, as a user goes with a finger: a picture of the chat whole in
 * the viewer, then the pad over it with a text; and a dimension over the plate, whose
 * field offers its length in mm. Both go with one message, and the agent hears which
 * picture the first marks up and where the dimension lies in mm.
 */
async function phoneMarkUpSteps(page, phone) {
  await phone.click(".media-open");
  const pictures = await phone
    .waitForFunction(
      () => {
        const tile = document.querySelector("#media[open] .media-grid img");
        return tile?.complete && tile.naturalWidth > 0;
      },
      null,
      { timeout: 10_000 },
    )
    .then(
      () => true,
      () => false,
    );
  if (!pictures) {
    console.log(
      "Draw on It goes untested on the phone: its chat has no picture.",
    );
    await phone.click(".media-close");
    return;
  }
  await phone.locator("#media .media-grid .chat-picture").first().click();
  await phone.waitForFunction(
    () => {
      const whole = document.querySelector("#viewer[open] .viewer-picture");
      return whole?.complete && whole.naturalWidth > 0;
    },
    null,
    { timeout: 10_000 },
  );
  await phone.click("#viewer .viewer-draw");
  await phone.waitForSelector("#sketch[open] .sketch-ink");
  const opened = await phone.evaluate(() => ({
    viewer: document.querySelector("#viewer").open,
    media: document.querySelector("#media").open,
    place: document.querySelector("#sketch [data-sketch-place]")?.value,
    ground: document.querySelector('#sketch [data-ground="drawing"]')
      ?.textContent,
  }));
  expect(
    !opened.viewer &&
      !opened.media &&
      /^picture:\d+$/.test(opened.place ?? "") &&
      opened.ground === "Picture",
    `Draw on It opened the pad of the phone as ${JSON.stringify(opened)}.`,
  );
  const pad = await phone.locator("#sketch .sketch-ink").boundingBox();
  await phone.click('#sketch [data-sketch-tool="text"]');
  await phone.mouse.click(pad.x + pad.width * 0.3, pad.y + pad.height * 0.4);
  await phone.waitForSelector("#sketch .sketch-type:not([hidden])");
  await phone.keyboard.type("here");
  await phone.keyboard.press("Enter");
  await phone.click('#sketch [data-sketch="send"]');
  await phone.waitForFunction(
    () => document.querySelectorAll("#photos .photo-chip").length === 1,
  );
  await phone.click("#composer .sketch-open");
  await phone.waitForSelector("#sketch[open] .sketch-ink");
  await phone.click('#sketch [data-sketch-tool="dimension"]');
  await sketchStroke(phone, "#sketch .sketch-ink", [
    [0.2, 0.5],
    [0.7, 0.5],
  ]);
  await phone.waitForSelector("#sketch .sketch-type:not([hidden])");
  const offered = await phone.$eval(
    "#sketch .sketch-type",
    (input) => input.value,
  );
  await phone.keyboard.type("40 mm");
  // Add to Chat takes the dimension still in its field, with no Enter first.
  await phone.click('#sketch [data-sketch="send"]');
  await phone.waitForFunction(
    () => document.querySelectorAll("#photos .photo-chip").length === 2,
  );
  await phone.fill('#composer textarea[name="prompt"]', "Marked by finger");
  await phone.click("#composer .send");
  await agentSays(page, "Marked by finger");
  const heard = await lastHeard(page);
  expect(
    /^\d+(\.\d)? mm$/.test(offered) &&
      /: a mark-up of [^\n]*\(its key in the chat: [\w-]+\): drawn over that picture/.test(
        heard,
      ) &&
      /- text "here" in black, beginning at pixel/.test(heard) &&
      /- dimension "40 mm" in black, from x = -?[\d.]+ mm, y = -?[\d.]+ mm to x = -?[\d.]+ mm, y = -?[\d.]+ mm/.test(
        heard,
      ),
    `From the phone's mark-up the agent heard ${heard.slice(0, 1600)} (offered "${offered}").`,
  );
}

/**
 * A sketch for the chat, as a user goes: Sketch beside the paperclip opens the pad over
 * the drawing, faint; a stroke of the pen, an ellipse in red; Clear empties it, which
 * Add to Chat then refuses, and Undo brings it back; Add to Chat puts it as a chip into
 * the field, and the message goes to the agent with the sketch and where it lies in mm.
 * A sketch on blank paper is an idea without a place. On a paired phone, the pencil
 * beside the camera does the same with a finger.
 */
export async function sketchSteps(page, app) {
  // The chat needs the server of MCP, which another Promptline may hold.
  if ((await page.evaluate(() => window.app.mcpClients())).url === null) {
    console.log(
      "The sketch of the chat goes untested here: another Promptline holds the port of MCP.",
    );
    return;
  }
  const home = mkdtempSync(path.join(tmpdir(), "promptline-sketch-"));
  const restore = await useEchoAgent(page, home);
  try {
    await page.click('[data-panel="chat"]');
    await page.click(".composer .sketch");
    await page.waitForSelector("#sketch-sheet[open] .sketch-ink");
    const opened = await page.evaluate(() => ({
      ground: document.querySelector(
        '#sketch-sheet [data-ground][aria-pressed="true"]',
      )?.dataset.ground,
      add: document.querySelector('#sketch-sheet [data-sketch="send"]')
        .disabled,
    }));
    expect(
      opened.ground === "drawing" && opened.add,
      `The pad opened as ${JSON.stringify(opened)}.`,
    );
    const paper = "#sketch-sheet .sketch-ink";
    await sketchStroke(page, paper, [
      [0.2, 0.3],
      [0.4, 0.25],
      [0.6, 0.3],
    ]);
    await page.click('#sketch-sheet [data-color="red"]');
    await page.click('#sketch-sheet [data-sketch-tool="ellipse"]');
    await sketchStroke(page, paper, [
      [0.4, 0.5],
      [0.6, 0.7],
    ]);
    const disabled = () =>
      page.evaluate(
        () =>
          document.querySelector('#sketch-sheet [data-sketch="send"]').disabled,
      );
    await page.click('#sketch-sheet [data-sketch="clear"]');
    const cleared = await disabled();
    await page.click('#sketch-sheet [data-sketch="undo"]');
    expect(
      cleared && !(await disabled()),
      "Clear and Undo don't empty the pad and bring it back.",
    );
    // A shortcut of the canvas does nothing behind the pad: R chooses no rectangle.
    await page.keyboard.press("r");
    expect(
      (await page.evaluate(
        () => document.querySelector("#canvas").dataset.activeTool,
      )) !== "rectangle",
      "A key behind the pad of the sketch chose a tool of the canvas.",
    );
    await sketchMarkSteps(page, paper);
    // Escape beside the sketch asks before it is thrown away; Cancel keeps it.
    await page.locator('#sketch-sheet [data-sketch="undo"]').focus();
    await page.keyboard.press("Escape");
    await page.waitForSelector("#alert[open]");
    await page.click('#alert button[data-answer="1"]');
    await page.waitForSelector("#alert:not([open])", { state: "attached" });
    expect(
      (await page.isVisible("#sketch-sheet")) && !(await disabled()),
      "Escape and Cancel didn't keep the sketch.",
    );
    await page.click('#sketch-sheet [data-sketch="send"]');
    await page.waitForSelector("#sketch-sheet:not([open])", {
      state: "attached",
    });
    await page.waitForSelector(".pending-files .pending-file .file-thumb");
    await page.fill('.composer textarea[name="prompt"]', "A lid like this");
    await page.press('.composer textarea[name="prompt"]', "Enter");
    await agentSays(page, "The user drew this sketch by hand");
    const heard = await lastHeard(page);
    const file = heard.match(/- (\S+Sketch\.png): over a faint picture/)?.[1];
    const bytes = file ? readFileSync(file) : null;
    expect(
      /left edge lies at x = -?[\d.]+ mm/.test(heard) &&
        /One pixel of it is [\d.]+ mm/.test(heard) &&
        bytes?.subarray(1, 4).toString() === "PNG",
      `The agent heard ${heard.slice(0, 600)}.`,
    );
    // The text and the dimension as lines of their own, in mm of the drawing.
    const mm = "-?[\\d.]+ mm";
    expect(
      new RegExp(
        `Written on it by the user, in mm of the drawing:\\n  - text "Lid" in red, beginning at x = ${mm}, y = ${mm}\\n  - dimension "30 mm" in red, from x = ${mm}, y = ${mm} to x = ${mm}, y = ${mm}, [\\d.]+ mm long as drawn`,
      ).test(heard) && /A text or a dimension says in words/.test(heard),
      `The agent read the text and the dimension as ${heard.slice(0, 1600)}.`,
    );
    // On blank paper: an idea, which has no place.
    await page.click(".composer .sketch");
    await page.waitForSelector("#sketch-sheet[open] .sketch-ink");
    await page.click('#sketch-sheet [data-ground="blank"]');
    await sketchStroke(page, paper, [
      [0.3, 0.5],
      [0.5, 0.3],
      [0.7, 0.5],
    ]);
    await page.click('#sketch-sheet [data-sketch="send"]');
    await page.waitForSelector(".pending-files .pending-file");
    await page.press('.composer textarea[name="prompt"]', "Enter");
    await agentSays(page, "on blank paper, so an idea alone");
    await sketchOnPictureSteps(page, app, home);
    const phone = await pairPhone(page, app);
    if (!phone) {
      console.log(
        "The sketch on the phone goes untested here: PROMPTLINE_PHONE_HOST=127.0.0.1 tests it.",
      );
      return;
    }
    try {
      await phone.click("#composer .sketch-open");
      await phone.waitForSelector("#sketch[open] .sketch-ink");
      await sketchStroke(phone, "#sketch .sketch-ink", [
        [0.2, 0.4],
        [0.5, 0.2],
        [0.8, 0.4],
      ]);
      await phone.click('#sketch [data-sketch="send"]');
      await phone.waitForSelector("#photos .photo-chip");
      await phone.fill('#composer textarea[name="prompt"]', "A lid by finger");
      await phone.click("#composer .send");
      await agentSays(page, "A lid by finger");
      const fromPhone = await page.evaluate(
        () =>
          [...document.querySelectorAll("#messages .message.agent")].at(-1)
            ?.textContent ?? "",
      );
      expect(
        fromPhone.includes("The user drew this sketch by hand") &&
          /over a faint picture of the drawing/.test(fromPhone),
        `From the phone the agent heard ${fromPhone.slice(0, 600)}.`,
      );
      await phoneMarkUpSteps(page, phone);
    } finally {
      await unpairPhone(page, phone);
    }
  } finally {
    await page.evaluate(
      (restored) => window.app.setSettings(restored),
      restore,
    );
    await removeFolder(home);
  }
}
