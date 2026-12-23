// The 3D pictures of render_3d, which the window draws itself with three.js, lit with
// shadows, for the steps of an assembly guide: test/e2e.mjs runs these steps with its
// own helpers, on the five boxes of its 3D view. With PROMPTLINE_E2E_STILLS set to a
// folder, the pictures go there as well, to look at.

import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";

/**
 * What a JPEG shows, as shares of its pixels: the blue of the new parts, the grey of
 * the shadows on the white floor, and anything other than white; with its size.
 */
function looked(page, bytes, type = "image/jpeg") {
  return page.evaluate(
    async ([base64, type]) => {
      const image = new Image();
      image.src = `data:${type};base64,${base64}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext("2d");
      context.drawImage(image, 0, 0);
      const { data } = context.getImageData(0, 0, image.width, image.height);
      let [accent, shadow, drawn, clear] = [0, 0, 0, 0];
      for (let at = 0; at < data.length; at += 4) {
        const [r, g, b] = [data[at], data[at + 1], data[at + 2]];
        if (data[at + 3] === 0) {
          clear += 1;
          continue;
        }
        // The muted blue of a new part, lit or in shade: bluer than any wood or shadow.
        if (b > 110 && b - r > 40 && b >= g) {
          accent += 1;
        }
        // A shadow is grey on white: as light in red, green and blue, darker than white.
        if (Math.max(r, g, b) - Math.min(r, g, b) < 10 && r > 120 && r < 236) {
          shadow += 1;
        }
        if (r + g + b < 735) {
          drawn += 1;
        }
      }
      const pixels = data.length / 4;
      return {
        width: image.width,
        height: image.height,
        accent: accent / pixels,
        shadow: shadow / pixels,
        drawn: drawn / pixels,
        clear: clear / pixels,
      };
    },
    [Buffer.from(bytes).toString("base64"), type],
  );
}

/** How many frames a GIF has, by its blocks of graphic control, one before each. */
function gifFrames(bytes) {
  let count = 0;
  for (let at = 0; at + 2 < bytes.length; at += 1) {
    if (bytes[at] === 0x21 && bytes[at + 1] === 0xf9 && bytes[at + 2] === 4) {
      count += 1;
    }
  }
  return count;
}

/**
 * Counts the canvases that the page writes as files on its own thread from now on, where
 * Chromium waits with each until the page rests; the function that it gives stops and
 * says how many.
 */
async function countWritten(page) {
  await page.evaluate(() => {
    const { toBlob } = HTMLCanvasElement.prototype;
    let count = 0;
    HTMLCanvasElement.prototype.toBlob = function (...asked) {
      count += 1;
      toBlob.apply(this, asked);
    };
    globalThis.stopCounting = () => {
      HTMLCanvasElement.prototype.toBlob = toBlob;
      return count;
    };
  });
  return () => page.evaluate(() => globalThis.stopCounting());
}

/** Calls a tool and reads its answer: the text as JSON where it is, and whether it failed. */
async function called(client, name, args) {
  const answer = await client.callTool({ name, arguments: args });
  const text = answer.content.find((each) => each.type === "text")?.text ?? "";
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { failed: Boolean(answer.isError), text, json, answer };
}

/**
 * Product pictures of the five boxes, as render_product makes them for a shop: a
 * picture on light grey in the colour of the wood, without the blue of a guide; a clear
 * PNG in portrait; a short GIF of a turn and of the parts coming in; and the command of
 * the 3D view, which puts its picture on a card of the chat.
 */
async function productSteps(page, { client, expect }, out) {
  const keep = (file, name) => {
    if (out) {
      copyFileSync(file, path.join(out, name));
    }
  };
  let started = Date.now();
  const picture = await called(client, "render_product", {
    title: "Five boxes",
    background: "grey",
    pixels: 1200,
  });
  expect(!picture.failed, `render_product failed: ${picture.text}`);
  const pictureMs = Date.now() - started;
  const shot = picture.json;
  expect(
    shot.format === "jpeg" &&
      shot.width === 1200 &&
      shot.height === 1200 &&
      shot.name === "Five boxes.jpg" &&
      picture.answer.content.some((each) => each.type === "image"),
    `render_product answered ${picture.text.slice(0, 400)}.`,
  );
  const photo = await looked(page, readFileSync(shot.file));
  keep(shot.file, "product-grey.jpg");
  expect(
    photo.width === 1200 &&
      photo.height === 1200 &&
      photo.drawn > 0.9 &&
      photo.accent < 0.0005,
    `The product picture shows the blue of a guide or nothing: ${JSON.stringify(photo)}.`,
  );
  started = Date.now();
  const clear = await called(client, "render_product", {
    title: "Five boxes clear",
    background: "transparent",
    shape: "portrait",
    pixels: 800,
  });
  expect(!clear.failed, `render_product as a PNG failed: ${clear.text}`);
  const png = await looked(page, readFileSync(clear.json.file), "image/png");
  keep(clear.json.file, "product-clear.png");
  expect(
    clear.json.format === "png" &&
      png.width === 640 &&
      png.height === 800 &&
      png.clear > 0.3 &&
      png.clear < 0.98 &&
      png.accent < 0.0005,
    `The clear product picture is ${JSON.stringify(png)}.`,
  );
  started = Date.now();
  const turn = await called(client, "render_product", {
    title: "Five boxes turning",
    motion: "turntable",
    frames: 8,
    seconds: 2,
    pixels: 480,
  });
  expect(!turn.failed, `render_product as a GIF failed: ${turn.text}`);
  const gifMs = Date.now() - started;
  const gif = readFileSync(turn.json.file);
  keep(turn.json.file, "product-turntable.gif");
  const first = await looked(page, gif, "image/gif");
  expect(
    turn.json.format === "gif" &&
      turn.json.frames === 8 &&
      gifFrames(gif) === 8 &&
      first.width === 480 &&
      first.height === 480 &&
      first.drawn > 0.05 &&
      first.accent < 0.0005,
    `The GIF of the turn is ${JSON.stringify({ ...turn.json, ...first, frames: gifFrames(gif) })}.`,
  );
  const coming = await called(client, "render_product", {
    title: "Two boxes coming together",
    motion: "assembly",
    parts: 12,
    frames: 24,
    seconds: 3,
    pixels: 480,
    background: "grey",
  });
  expect(
    !coming.failed,
    `render_product of an assembly failed: ${coming.text}`,
  );
  const assembly = readFileSync(coming.json.file);
  keep(coming.json.file, "product-assembly.gif");
  expect(
    gifFrames(assembly) === coming.json.frames && coming.json.frames >= 20,
    `The GIF of the assembly is ${coming.text.slice(0, 300)}.`,
  );
  // A video, where this window records one.
  const video = await called(client, "render_product", {
    title: "Five boxes turning",
    motion: "turntable",
    format: "webm",
    seconds: 1,
    pixels: 480,
  });
  const webm = video.failed ? null : readFileSync(video.json.file);
  expect(
    (webm !== null && webm[0] === 0x1a && webm[1] === 0x45) ||
      /records no WEBM/.test(video.text),
    `render_product as a WebM answered ${video.text.slice(0, 300)}.`,
  );
  if (webm) {
    // The page may play no video of a blob, by its policy, so the file shows what it
    // holds: its frames in clusters, each 480 pixels wide and high, and more than the
    // header that a recorder without frames leaves.
    const has = (...bytes) =>
      webm.some((_, at) =>
        bytes.every((byte, step) => webm[at + step] === byte),
      );
    expect(
      webm.length > 8000 &&
        has(0x1f, 0x43, 0xb6, 0x75) &&
        has(0xb0, 0x82, 0x01, 0xe0) &&
        has(0xba, 0x82, 0x01, 0xe0),
      `The WebM of ${webm.length} bytes holds no frames of 480 × 480.`,
    );
  }
  if (webm) {
    keep(video.json.file, "product-turntable.webm");
  }
  console.log(
    `Product pictures: 1200 × 1200 on grey in ${pictureMs} ms, a GIF of 8 frames of 480 × 480 in ${gifMs} ms, an assembly of ${coming.json.frames} frames in ${coming.json.ms} ms, ${webm ? `a WebM of 1 s in ${video.json.ms} ms` : "no WebM in this window"}.`,
  );

  await burntOnSlate(page, { client, expect }, keep);

  // The command of the 3D view: from where it looks, on a card of the chat.
  const cards = await page.locator("#messages .message.download").count();
  await page.click("#model-sheet .model3d-product-open");
  await page.selectOption('#model-sheet select[name="background"]', "white");
  await page.click("#model-sheet .model3d-product-make");
  await page.waitForFunction(
    () =>
      /\.jpg|WebGL|can't/.test(
        document.querySelector("#model-sheet .model3d-product-status")
          ?.textContent ?? "",
      ),
    null,
    { timeout: 60_000 },
  );
  const status = await page.textContent("#model-sheet .model3d-product-status");
  expect(
    /\.jpg/.test(status ?? "") &&
      (await page.locator("#messages .message.download").count()) === cards + 1,
    `The command of the 3D view made no product picture: ${status}.`,
  );
  // Closed again, so that the view has its room as before.
  await page.click("#model-sheet .model3d-product-open");
}

/**
 * The picture on the second lid, black on its left and white on its right, engraved into
 * slate: the laser lightens the black half alone, and the white one stays slate. The
 * whole picture was one light rectangle before. The drawing is then as it was.
 */
async function burntOnSlate(page, { client, expect }, keep) {
  const refused = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 64;
    const context = canvas.getContext("2d");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, 64, 64);
    context.fillStyle = "#000000";
    context.fillRect(0, 0, 32, 64);
    return window.app.edit("A picture half black", [
      {
        type: "update-object",
        id: "lid-picture",
        patch: { src: canvas.toDataURL("image/png") },
      },
    ]);
  });
  expect(!refused, `The picture half black was refused: ${refused}.`);
  await called(client, "set_material", { material: "slate" });
  const shown = await called(client, "render_product", {
    title: "Slate",
    look: "top",
    parts: 12,
    pixels: 800,
  });
  expect(!shown.failed, `render_product on slate failed: ${shown.text}`);
  keep(shown.json.file, "product-slate.jpg");
  // The second of the two boxes from above: its lid from 0.62 to 0.85 of the picture.
  const [black, white] = await page.evaluate(async (base64) => {
    const image = new Image();
    image.src = `data:image/jpeg;base64,${base64}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext("2d");
    context.drawImage(image, 0, 0);
    return [0.69, 0.78].map((x) => [
      ...context
        .getImageData(x * image.width, image.height / 2, 1, 1)
        .data.slice(0, 3),
    ]);
  }, readFileSync(shown.json.file).toString("base64"));
  const light = ([r, g, b]) => r + g + b;
  expect(
    light(black) > 480 && light(white) < 300,
    `Engraved into slate, black shows as ${black} and white as ${white}.`,
  );
  await page.evaluate(async () => {
    await window.app.undo();
    await window.app.undo();
  });
}

/**
 * The steps of a guide of the first two of the five boxes drawn in one call: the first
 * box, the lid of the second lifted in blue with its arrows, and the first box apart;
 * each a JPEG of its own in the chat, each with shadows on the floor. Without WebGL,
 * as on a server of the CI without a graphics card, the tool says why.
 */
export async function stillsSteps(page, { client, expect, webgl }) {
  const written = await countWritten(page);
  const started = Date.now();
  const answer = await client.callTool({
    name: "render_3d",
    arguments: {
      title: "Five boxes, step by step",
      pictures: [
        { parts: 6 },
        { parts: 12, focus: [12] },
        { parts: 6, apart: true },
      ],
      pixels: 960,
    },
  });
  const text = answer.content.find((each) => each.type === "text")?.text ?? "";
  if (!webgl) {
    expect(
      answer.isError && /WebGL/.test(text),
      `render_3d without WebGL answered ${text.slice(0, 300)}.`,
    );
    console.log("3D pictures: this system has no WebGL, and the tool says so.");
    return;
  }
  expect(!answer.isError, `render_3d failed: ${text}`);
  const took = Date.now() - started;
  const onPage = await written();
  expect(
    onPage === 0,
    `The page wrote ${onPage} pictures itself, each of which waits until it rests.`,
  );
  const sheet = answer.content.find((each) => each.type === "image");
  expect(
    sheet?.mimeType === "image/jpeg",
    "render_3d showed no sheet of its pictures.",
  );
  const drawn = JSON.parse(text);
  expect(
    drawn.pictures.length === 3 &&
      drawn.pictures[1].new?.length === 1 &&
      drawn.pictures.every((picture) => typeof picture.file === "string"),
    `render_3d answered ${text.slice(0, 400)}.`,
  );
  const out = process.env.PROMPTLINE_E2E_STILLS;
  if (out) {
    mkdirSync(out, { recursive: true });
  }
  const looks = [];
  for (const [at, picture] of drawn.pictures.entries()) {
    const bytes = readFileSync(picture.file);
    looks.push(await looked(page, bytes));
    if (out) {
      copyFileSync(picture.file, path.join(out, `still-${at + 1}.jpg`));
    }
  }
  const [first, lifted, apart] = looks;
  expect(
    looks.every(
      (look) =>
        look.width === 960 &&
        look.height === 720 &&
        look.drawn > 0.1 &&
        look.shadow > 0.01,
    ),
    `The pictures show too little or no shadow: ${JSON.stringify(looks)}.`,
  );
  // Only the step that adds a part shows it in blue.
  expect(
    lifted.accent > 0.003 && first.accent < 0.0005 && apart.accent < 0.0005,
    `The new lid shows no blue: ${JSON.stringify(looks)}.`,
  );
  // The parts fill the picture, as a guide shows each step large.
  expect(
    first.drawn > 0.2,
    `The first box fills too little of its picture: ${JSON.stringify(first)}.`,
  );
  console.log(
    `3D pictures: 3 of 960 × 720 in ${took} ms, shadows on ${Math.round(first.shadow * 100)} % of the first.`,
  );

  // A guide draws the views of its steps itself, in the same call, each the first
  // picture of its step, and makes its PDF of them, each part put on by one step.
  const guideStarted = Date.now();
  const places = (from, to) =>
    Array.from({ length: to - from + 1 }, (_, at) => from + at);
  const guided = await client.callTool({
    name: "make_assembly_guide",
    arguments: {
      title: "Five boxes",
      steps: [
        { text: "Put the first box together.", view: { focus: places(1, 6) } },
        {
          text: "Put the walls of the second on its bottom.",
          view: { focus: places(7, 11) },
        },
        { text: "Put the lid of the second on.", view: { focus: [12] } },
        ...[13, 19, 25].map((from, at) => ({
          text: `Put box ${at + 3} together.`,
          view: { focus: places(from, from + 5) },
        })),
      ],
    },
  });
  const guideText =
    guided.content.find((each) => each.type === "text")?.text ?? "";
  expect(
    !guided.isError,
    `make_assembly_guide with views failed: ${guideText}`,
  );
  const guide = JSON.parse(guideText);
  expect(
    typeof guide.file === "string" &&
      guide.file.endsWith(".pdf") &&
      guide.pictures?.length === 7 &&
      guide.pictures[2].new?.length === 1 &&
      guide.pictures[6].cover === true,
    `make_assembly_guide with views answered ${guideText.slice(0, 400)}.`,
  );
  console.log(
    `A guide with 6 views of its own and the piece on its cover: its PDF in ${Date.now() - guideStarted} ms.`,
  );
  await updateSteps(page, { expect }, guide.file);
  await productSteps(page, { client, expect }, out);
}

/**
 * The editor of a guide brings it to the design of now by its button: a new version whose
 * pictures show the second lid without its picture, the words and the other pictures as
 * they were.
 */
async function updateSteps(page, { expect }, file) {
  const read = (file) =>
    page.evaluate((file) => window.app.guideRead(file), file);
  const before = await read(file);
  await page.evaluate(() =>
    window.app.edit("The second lid without its picture", [
      { type: "remove-object", id: "lid-picture" },
    ]),
  );
  await page.evaluate((file) => {
    [...document.querySelectorAll("#messages .download-edit")]
      .find((button) => button.dataset.file === file)
      .click();
  }, file);
  await page.waitForSelector("#guide-editor[open]");
  await page.click("#guide-editor .guide-edit-update");
  await page.waitForSelector(
    "#guide-editor .guide-edit-updated:not([hidden])",
    {
      timeout: 60_000,
    },
  );
  const newest = await page.evaluate(
    () =>
      [...document.querySelectorAll("#messages .download-edit")].at(-1).dataset
        .file,
  );
  const after = await read(newest);
  const pictures = ({ source }) => source.steps.map((step) => step.pictures[0]);
  const same = pictures(after).map((name, at) => name === pictures(before)[at]);
  expect(
    newest !== file &&
      JSON.stringify(after.source.steps.map((step) => step.text)) ===
        JSON.stringify(before.source.steps.map((step) => step.text)) &&
      same[0] === true &&
      same[2] === false &&
      after.source.piece !== before.source.piece,
    `The update of the guide kept the pictures ${JSON.stringify(same)}.`,
  );
  await page.click("#guide-editor .guide-edit-cancel");
  await page.waitForSelector("#guide-editor", { state: "hidden" });
  await page.evaluate(() => window.app.undo());
}
