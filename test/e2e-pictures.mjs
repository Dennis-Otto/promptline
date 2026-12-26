// The pictures in the walk: their background, their contour, one on a part, and a
// photo engraved. test/e2e.mjs walks them.

import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { unzipSync } from "fflate";
import { documentXs } from "../src/shared/document/xs.ts";
import {
  agentSays,
  callTool,
  documentWhen,
  expect,
  mcpClient,
  menuCommand,
  rgbaAt,
  until,
  useEchoAgent,
} from "./e2e-help.mjs";
import { removeFolder } from "./remove-folder.mjs";

/** The alpha of a picture of PNG at points given as parts of its width and height, and its size in pixels. */
function alphasAt(page, src, points) {
  return page.evaluate(
    async ({ src, points }) => {
      const image = new Image();
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = () => reject(new Error("The picture didn't load."));
        image.src = src;
      });
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext("2d");
      context.drawImage(image, 0, 0);
      return {
        width: image.width,
        alphas: points.map(
          ([x, y]) =>
            context.getImageData(
              Math.floor(x * image.width),
              Math.floor(y * image.height),
              1,
              1,
            ).data[3],
        ),
      };
    },
    { src, points },
  );
}

/**
 * A picture of a black ring on white, as a sticker from the web: *Remove Background*
 * from its context menu makes the white around it clear in one step, here on the
 * computer, while the ring and the white inside it stay, and the picture is as large as
 * the ring then, where the ring lay; undo brings the white back, and remove_background in
 * the chat does it again, made twice as large. crop_picture then covers an area whose
 * shape is another, cut at its bottom alone.
 */
export async function backgroundSteps(page, app) {
  const src = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 40;
    canvas.height = 30;
    const context = canvas.getContext("2d");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, 40, 30);
    context.fillStyle = "#000000";
    context.beginPath();
    context.arc(20, 15, 12, 0, 2 * Math.PI);
    context.arc(20, 15, 6, 0, 2 * Math.PI, true);
    context.fill();
    return canvas.toDataURL("image/png");
  });
  const refused = await page.evaluate(async (src) => {
    const shown = await window.app.document();
    return window.app.edit("A sticker", [
      {
        type: "add-object",
        layer: shown.layers[0].id,
        index: 0,
        object: {
          id: "sticker",
          kind: "image",
          name: "Muster",
          transform: [1, 0, 0, 1, 20, 20],
          style: { fill: null, stroke: null, strokeWidth: 0 },
          process: null,
          width: 40,
          height: 30,
          src,
        },
      },
    ]);
  }, src);
  expect(!refused, `The sticker was refused: ${refused}.`);
  await menuCommand(app, "select-all");
  await page.waitForFunction(
    () => document.querySelector("#canvas")?.dataset.selected === "sticker",
  );
  await menuCommand(app, "remove-background");
  // The worker of the pictures clears it off the page; the test waits, as the page doesn't.
  const sticker = (
    await documentWhen(
      page,
      (shown) => shown.objects.sticker?.src !== src,
      5_000,
      "the background of the sticker to go",
    )
  ).objects.sticker;
  const cleared = sticker?.src;
  /** Whether numbers are the ones expected, within a pixel of the sticker. */
  const near = (values, expected) =>
    values.every((value, at) => Math.abs(value - expected[at]) <= 1);
  // The ring of 24 mm in the middle of the sticker of 40 × 30 mm at 20, 20.
  const ring = [
    sticker.transform[4],
    sticker.transform[5],
    sticker.width,
    sticker.height,
  ];
  expect(
    near(ring, [28, 23, 24, 24]),
    `Remove Background left the sticker at ${ring.join(", ")}, not as large as its ring.`,
  );
  // A corner, the ring, and the white inside the ring.
  const points = [
    [0.02, 0.03],
    [0.5, 0.15],
    [0.5, 0.5],
  ];
  const seen = await alphasAt(page, cleared, points);
  expect(
    seen.alphas[0] === 0 && seen.alphas[1] === 255 && seen.alphas[2] === 255,
    `Remove Background left the alphas ${seen.alphas.join(", ")} at the corner, the ring and its inside.`,
  );
  await page.evaluate(() => window.app.undo());
  const back = await page.evaluate(
    async () => (await window.app.document()).objects.sticker?.src,
  );
  expect(back === src, "Undo didn't bring the white back.");
  const client = await mcpClient(page, "e2e-background");
  if (client) {
    await callTool(client, "remove_background", { id: "Muster", upscale: 2 });
    const larger = await page.evaluate(
      async () => (await window.app.document()).objects.sticker?.src,
    );
    const twice = await alphasAt(page, larger, points);
    expect(
      // The ring of 24 pixels, or 25 with its soft edge, made twice as large.
      near([twice.width], [49]) &&
        twice.alphas[0] === 0 &&
        twice.alphas[1] === 255,
      `remove_background made the sticker ${twice.width} pixels wide, with the alphas ${twice.alphas.join(", ")}.`,
    );
    const covered = await callTool(client, "crop_picture", {
      id: "Muster",
      fill: { x: 10, y: 10, width: 60, height: 30 },
      keep: "top",
    });
    await client.close();
    // Half of the ring's height is left, its top: the ring at the top edge, not its bottom.
    const banner = await page.evaluate(
      async () => (await window.app.document()).objects.sticker,
    );
    const half = await alphasAt(page, banner?.src, [
      [0.5, 0.1],
      [0.02, 0.03],
    ]);
    expect(
      near(
        [
          banner.transform[4],
          banner.transform[5],
          banner.width * banner.transform[0],
          banner.height * banner.transform[3],
        ],
        [10, 10, 60, 30],
      ) &&
        half.alphas[0] === 255 &&
        half.alphas[1] === 0,
      `crop_picture covered ${JSON.stringify(covered)}, the picture ${banner.width} × ${banner.height} mm with the alphas ${half.alphas.join(", ")}.`,
    );
    await page.evaluate(() => window.app.undo());
  }
  await contourHolesSteps(page, app);
  const clearRefused = await page.evaluate(async () => {
    const shown = await window.app.document();
    return window.app.edit("Clear the sticker", [
      ...Object.keys(shown.objects).map((id) => ({
        type: "remove-object",
        id,
      })),
    ]);
  });
  expect(!clearRefused, `Clearing the sticker was refused: ${clearRefused}.`);
}

/**
 * The inside of the ring cut out too, as a user asks "the inside of the a should come
 * out as well" of a sticker whose background went and whose inside stayed white: the
 * chat's add_contour goes around the ring alone, and with holes true around its inside
 * too, one contour of two loops that says it has one hole; in the window, the box
 * Inside too beside the contour of the picture does the same. Undo takes each back.
 */
async function contourHolesSteps(page, app) {
  const loops = (shown, id) =>
    (shown.objects[id]?.d?.match(/M/gi) ?? []).length;
  const client = await mcpClient(page, "e2e-contour-holes");
  if (client) {
    const outer = await callTool(client, "add_contour", {
      ids: ["Muster"],
      distance: 1,
    });
    const cut = await callTool(client, "add_contour", {
      ids: ["Muster"],
      distance: 1,
      holes: true,
    });
    await client.close();
    const shown = await page.evaluate(() => window.app.document());
    const [around] = outer.added;
    const [inside] = cut.added;
    expect(
      loops(shown, around) === 1 &&
        cut.holes === 1 &&
        loops(shown, inside) === 2,
      `add_contour gave ${loops(shown, around)} loop(s) around the ring, and with holes ${loops(shown, inside)} loop(s) and ${cut.holes} hole(s).`,
    );
    await page.evaluate(() => window.app.undo());
    await page.evaluate(() => window.app.undo());
    await page.waitForFunction(
      async (ids) => {
        const objects = (await window.app.document()).objects;
        return ids.every((id) => objects[id] === undefined);
      },
      [around, inside],
      { timeout: 5_000 },
    );
  }
  // The window: the picture selected, its box Inside too ticked, then Outside.
  await menuCommand(app, "select-all");
  await page.waitForFunction(
    () => document.querySelector("#canvas")?.dataset.selected === "sticker",
  );
  await page.click('[data-panel="inspector"]');
  const box = '#panel-inspector input[data-act="contour:holes"]';
  if (!(await page.isVisible(box))) {
    await page.click("#panel-inspector [data-more]");
  }
  await page.fill('input[name="offset"]', "1");
  await page.press('input[name="offset"]', "Tab");
  await page.check(box);
  const before = Object.keys(
    (await page.evaluate(() => window.app.document())).objects,
  );
  await page.click('#panel-inspector [data-act="contour:out"]');
  // The picture is traced off the page first; the test waits, as the page doesn't.
  const shown = await documentWhen(
    page,
    (shown) => Object.keys(shown.objects).length > before.length,
    10_000,
    "the contour of the picture",
  );
  const added = Object.keys(shown.objects).filter((id) => !before.includes(id));
  // The box stays ticked while the inspector draws anew, as the next contour reads it.
  const ticked = await page.evaluate(
    (box) => document.querySelector(box)?.checked === true,
    box,
  );
  expect(
    added.length === 1 && loops(shown, added[0]) === 2 && ticked,
    `Inside too gave ${added.length} contour(s) of ${loops(shown, added[0])} loop(s), its box ${ticked ? "ticked" : "cleared"}.`,
  );
  await page.uncheck(box);
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    async (id) => (await window.app.document()).objects[id] === undefined,
    added[0],
    { timeout: 5_000 },
  );
}

/**
 * A texture for a part, as a user asks the chat for one: generate_pictures draws the
 * part, a plate with a round hole, framed with a margin, as the picture to start from,
 * which a stand-in for the picture model answers with a texture; put_picture_on_part
 * lays it exactly over the frame in one step and cuts it to the outline, clear round
 * the plate and in its hole, in the window and in the file for xTool Studio, its
 * engraving too. A picture of a part is refused by add_picture.
 */
export async function pictureOnPartSteps(page, app) {
  const client = await mcpClient(page, "e2e-clip");
  if (!client) {
    console.log(
      "A picture put on a part goes untested here: another Promptline holds the port of MCP.",
    );
    return;
  }
  const folder = mkdtempSync(path.join(tmpdir(), "promptline-e2e-clip-"));
  // A texture of 3:2 in squares of grey, as a picture model might draw brushed steel.
  const texture = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 300;
    canvas.height = 200;
    const context = canvas.getContext("2d");
    for (let x = 0; x < 300; x += 10) {
      for (let y = 0; y < 200; y += 10) {
        context.fillStyle = (x + y) % 20 ? "#303030" : "#a0a0a0";
        context.fillRect(x, y, 10, 10);
      }
    }
    return canvas.toDataURL("image/png");
  });
  const file = path.join(folder, "steel.png");
  writeFileSync(
    file,
    Buffer.from(texture.slice(texture.indexOf(",") + 1), "base64"),
  );
  const was = await app.evaluate((_electron, file) => {
    const before = process.env.PROMPTLINE_PICTURE_STAND_IN;
    process.env.PROMPTLINE_PICTURE_STAND_IN = file;
    return before;
  }, file);
  try {
    const shown = await page.evaluate(() => window.app.document());
    const layer =
      shown.layers.find((each) => each.process === "cut" && !each.locked)?.id ??
      (await callTool(client, "add_layer", { name: "Cut", process: "cut" })).id;
    // A plate of 60 × 40 mm with a round hole of 16 mm in its middle.
    await callTool(client, "add_shape", {
      kind: "rect",
      x: 20,
      y: 20,
      width: 60,
      height: 40,
      name: "Plate",
      layer,
    });
    await callTool(client, "add_shape", {
      kind: "ellipse",
      x: 50,
      y: 40,
      radiusX: 8,
      radiusY: 8,
      name: "Hole",
      layer,
    });
    const asked = await callTool(client, "generate_pictures", {
      prompt: "Brushed steel",
      count: 1,
      from: ["Plate"],
    });
    expect(
      asked.part !== undefined && existsSync(asked.reference ?? ""),
      `generate_pictures from the plate answered ${JSON.stringify(asked)}.`,
    );
    const { files } = await callTool(client, "wait_for_pictures", {
      job: asked.job,
    });
    // The picture of the plate that the picture model started from: 3:2, as the plate
    // and its margin fit best, about 1024 pixels wide.
    const from = readFileSync(path.join(path.dirname(files[0]), "from-1.png"));
    const [width, height] = [from.readUInt32BE(16), from.readUInt32BE(20)];
    expect(
      Math.abs(width / height - 1.5) < 0.01 && width > 900 && width <= 1024,
      `The picture of the plate for the picture model is ${width} × ${height} pixels.`,
    );
    const placed = await client.callTool({
      name: "add_picture",
      arguments: { file: files[0], x: 0, y: 0 },
    });
    expect(
      placed.isError &&
        /put_picture_on_part/.test(
          placed.content.find((each) => each.type === "text")?.text ?? "",
        ),
      "add_picture placed a picture drawn for a part.",
    );
    // Nor does the agent put it on the part before the user chose it (K4), nor with
    // words that the user didn't write; the new picture lies with the files of the
    // chat in the app's data, which a restart keeps.
    const textOf = (answer) =>
      answer.content.find((each) => each.type === "text")?.text ?? "";
    const early = await client.callTool({
      name: "put_picture_on_part",
      arguments: { picture: files[0], part: "Plate" },
    });
    const invented = await client.callTool({
      name: "put_picture_on_part",
      arguments: { picture: files[0], part: "Plate", said: "take the steel" },
    });
    const userData = await app.evaluate(({ app }) => app.getPath("userData"));
    const kept = path
      .relative(path.join(userData, "chat-files", "pictures"), files[0])
      .split(path.sep);
    expect(
      early.isError &&
        /hasn't chosen this picture/.test(textOf(early)) &&
        invented.isError &&
        /didn't write "take the steel"/.test(textOf(invented)) &&
        kept.length === 2 &&
        kept[0].startsWith("promptline-pictures-"),
      `put_picture_on_part before the choice answered ${textOf(early)} and ${textOf(invented)}, the picture lies at ${files[0]}.`,
    );
    // The user takes it with Use This One, which the agent hears at once.
    const restore = await useEchoAgent(page, folder);
    try {
      await page.click('[data-panel="chat"]');
      await page.waitForFunction(
        (file) =>
          [...document.querySelectorAll("#messages .slideshow").values()]
            .at(-1)
            ?.querySelector(".slide-files [data-path]")?.dataset.path === file,
        files[0],
        { timeout: 10_000 },
      );
      await page
        .locator("#messages .slideshow")
        .last()
        .locator('[data-pick="choose"]')
        .click();
      await agentSays(page, "The user chose the new picture of the slideshow");
    } finally {
      await page.evaluate((was) => window.app.setSettings(was), restore);
    }
    const put = await callTool(client, "put_picture_on_part", {
      picture: files[0],
      part: "Plate",
    });
    // The frame: the plate and a margin of 2.4 mm, widened to 3:2.
    expect(
      put.framed === true &&
        Math.abs(put.x - 16.4) < 0.01 &&
        Math.abs(put.y - 17.6) < 0.01 &&
        Math.abs(put.width - 67.2) < 0.01 &&
        put.engraved !== undefined,
      `put_picture_on_part answered ${JSON.stringify(put)}.`,
    );
    // Generated, it keeps 500 pixels per inch of its size, made in the background
    // from the picture as it came: 67.2 × 44.8 mm are 1323 × 882 pixels.
    const atPpi = async () => {
      const shown = await page.evaluate(
        async (id) => (await window.app.document()).objects[id],
        put.id,
      );
      return rgbaAt(page, shown.original, [[0.5, 0.5]]);
    };
    await until(
      async () => (await atPpi()).width === 1323,
      60_000,
      "the picture on the plate at 500 PPI",
    );
    const ppi = await atPpi();
    expect(
      ppi.height === 882,
      `The picture on the plate is ${ppi.width} × ${ppi.height} pixels.`,
    );
    const picture = await page.evaluate(
      async (id) => (await window.app.document()).objects[id],
      put.id,
    );
    // Beside the plate, on it, and in its hole, in mm, as parts of the picture.
    const points = [
      [18, 19],
      [30, 30],
      [50, 40],
    ].map(([x, y]) => [(x - put.x) / put.width, (y - put.y) / put.height]);
    const cut = await alphasAt(page, picture.original, points);
    expect(
      picture.clip === put.part &&
        cut.alphas[0] === 0 &&
        cut.alphas[1] === 255 &&
        cut.alphas[2] === 0,
      `The picture cut to the plate has the alphas ${cut.alphas.join(", ")} beside it, on it and in its hole.`,
    );
    const engraved = await alphasAt(page, picture.src, points);
    expect(
      engraved.alphas[0] === 0 && engraved.alphas[2] === 0,
      `The engraving of the picture burns beside the plate or in its hole: ${engraved.alphas.join(", ")}.`,
    );
    // The file for xTool Studio holds the engraving as it is, clear where it is.
    const after = await page.evaluate(() => window.app.document());
    let xsId = 0;
    const zipped = unzipSync(
      documentXs(after, "Clip", 0, () => {
        xsId += 1;
        return `clip-${xsId}`;
      }).bytes,
    );
    const bitmaps = Object.keys(zipped).filter((name) =>
      /^resources\/[^/]+\.png$/.test(name),
    );
    expect(
      bitmaps.length === 1,
      `The file for xTool Studio holds the pictures ${JSON.stringify(bitmaps)}.`,
    );
    const exported = await alphasAt(
      page,
      `data:image/png;base64,${Buffer.from(zipped[bitmaps[0]]).toString("base64")}`,
      points,
    );
    expect(
      exported.alphas[0] === 0 && exported.alphas[2] === 0,
      `The picture in the file for xTool Studio has the alphas ${exported.alphas.join(", ")} beside the plate and in its hole.`,
    );
    // One step, which Undo takes back whole.
    const label = await page.evaluate(
      async () => (await window.app.history()).done.at(-1)?.label,
    );
    expect(
      /^Put .+ on Plate$/.test(label ?? ""),
      `The last step is ${label}, not the picture put on the plate.`,
    );
    await page.evaluate(() => window.app.undo());
    const undone = await page.evaluate(
      async (id) => (await window.app.document()).objects[id],
      put.id,
    );
    expect(!undone, "Undo left the picture on the plate.");
    // The plate exported as an SVG for the user: a card of the chat with Download,
    // its file with the files of the chat in the app's data, which a restart keeps.
    const svgExport = await callTool(client, "export_file", {
      format: "svg",
      ids: ["Plate"],
      name: "Platte",
    });
    const exportedAt = path
      .relative(path.join(userData, "chat-files", "exports"), svgExport.file)
      .split(path.sep);
    const card = page.locator("#messages .message.download").last();
    await card.waitFor({ timeout: 10_000 });
    const cardName = await card.locator(".download-name").textContent();
    expect(
      exportedAt.length === 2 &&
        exportedAt[0].startsWith("promptline-export-") &&
        exportedAt[1] === "Platte.svg" &&
        readFileSync(svgExport.file, "utf8").includes("<svg") &&
        cardName === "Platte.svg",
      `export_file answered ${JSON.stringify(svgExport)}, and the card names ${cardName}.`,
    );
  } finally {
    await client.close();
    await app.evaluate((_electron, was) => {
      if (was === undefined) {
        delete process.env.PROMPTLINE_PICTURE_STAND_IN;
      } else {
        process.env.PROMPTLINE_PICTURE_STAND_IN = was;
      }
    }, was);
    const clearRefused = await page.evaluate(async () => {
      const shown = await window.app.document();
      return window.app.edit("Clear the plate", [
        ...Object.keys(shown.objects).map((id) => ({
          type: "remove-object",
          id,
        })),
      ]);
    });
    expect(!clearRefused, `Clearing the plate was refused: ${clearRefused}.`);
    await removeFolder(folder);
  }
}

/**
 * A photo prepared for engraving, as a user goes: a synthetic portrait in the dots of
 * Floyd and Steinberg; the slider of the brightness shows it live on the canvas and
 * makes one step when it is let go, its steps in a row by the keys one step too;
 * Reset takes the adjustments back; a number typed beside a slider takes; Compare
 * engraves it in each method by the worker, the tiles coming one by one in their
 * order, shows them whole, at their size and zoomed, a drag looks at another part
 * and takes none, and a click on the halftone takes it; the chat's compare_engraving
 * gets a preview of each method as a picture, and engrave_picture keeps the
 * adjustments with another method.
 */
export async function photoSteps(page) {
  const src = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 240;
    canvas.height = 180;
    const context = canvas.getContext("2d");
    const ground = context.createLinearGradient(0, 0, 240, 180);
    ground.addColorStop(0, "#e8eef2");
    ground.addColorStop(1, "#505860");
    context.fillStyle = ground;
    context.fillRect(0, 0, 240, 180);
    const face = context.createRadialGradient(110, 80, 8, 120, 92, 70);
    face.addColorStop(0, "#f4d6bf");
    face.addColorStop(1, "#3a2a22");
    context.fillStyle = face;
    context.beginPath();
    context.ellipse(120, 92, 52, 68, 0, 0, 2 * Math.PI);
    context.fill();
    return canvas.toDataURL("image/png");
  });
  const refused = await page.evaluate(async (src) => {
    const shown = await window.app.document();
    return window.app.edit("A portrait", [
      {
        type: "add-object",
        layer: shown.layers[0].id,
        index: 0,
        object: {
          id: "portrait",
          kind: "image",
          name: "Muster",
          transform: [1, 0, 0, 1, 20, 20],
          style: { fill: null, stroke: null, strokeWidth: 0 },
          process: null,
          width: 60,
          height: 45,
          src,
        },
      },
    ]);
  }, src);
  expect(!refused, `The portrait was refused: ${refused}.`);
  const raster = () =>
    page.evaluate(
      async () => (await window.app.document()).objects.portrait?.raster,
    );
  const steps = () =>
    page.evaluate(async () => (await window.app.history()).done.length);
  /** Waits until the raster of the portrait is as told, or says what it is. */
  const rasterBecomes = async (wanted, what) => {
    let seen;
    for (let tries = 0; tries < 100; tries += 1) {
      seen = await raster();
      if (wanted(seen)) {
        return seen;
      }
      await page.waitForTimeout(50);
    }
    throw new Error(`${what}: the raster is ${JSON.stringify(seen)}.`);
  };
  await page.click('[data-panel="layers"]');
  await page.click('#layers .node[data-object="portrait"] .name');
  await page.click('[data-panel="inspector"]');
  await page.selectOption(
    '#panel-inspector select[name="raster-mode"]',
    "floyd-steinberg",
  );
  await page.waitForSelector(
    '#panel-inspector [data-act="raster:floyd-steinberg"][selected]',
    { state: "attached", timeout: 5_000 },
  );
  const sliders = await page.evaluate(() => ({
    names: [
      ...document.querySelectorAll(
        '#panel-inspector .adjust input[type="range"]',
      ),
    ].map((input) => input.name),
    reset: document.querySelector('#panel-inspector [data-act="raster:reset"]')
      ?.disabled,
  }));
  expect(
    sliders.names.join() ===
      "adjust-brightness,adjust-contrast,adjust-gamma,adjust-sharpen" &&
      sliders.reset === true,
    `The inspector showed the sliders ${JSON.stringify(sliders)}.`,
  );
  // Moving, the slider shows on the canvas and beside it, without a step.
  const before = await steps();
  const engraved = await page.evaluate(
    async () => (await window.app.document()).objects.portrait?.src,
  );
  await page.evaluate(() => {
    const slider = document.querySelector(
      '#panel-inspector input[name="adjust-brightness"]',
    );
    slider.value = "40";
    slider.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.waitForFunction(
    () =>
      document.querySelector('#panel-inspector input[name="brightness"]')
        ?.value === "40",
    null,
    { timeout: 5_000 },
  );
  await page.waitForTimeout(300);
  expect(
    (await steps()) === before && (await raster())?.brightness === undefined,
    "The moving slider made a step.",
  );
  // Let go, it is one step; the next of the same slider in a moment joins it, as
  // the arrow keys make them.
  await page.evaluate(() => {
    const slider = document.querySelector(
      '#panel-inspector input[name="adjust-brightness"]',
    );
    slider.dispatchEvent(new Event("change", { bubbles: true }));
    slider.value = "45";
    slider.dispatchEvent(new Event("input", { bubbles: true }));
    slider.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await rasterBecomes(
    (seen) => seen?.brightness === 45,
    "The slider let go didn't take",
  );
  const adjusted = await page.evaluate(
    async () => (await window.app.document()).objects.portrait?.src,
  );
  expect(
    (await steps()) === before + 1 && adjusted !== engraved,
    `The slider made ${(await steps()) - before} steps.`,
  );
  await page.waitForSelector(
    '#panel-inspector [data-act="raster:reset"]:not([disabled])',
    { timeout: 5_000 },
  );
  // Reset takes the adjustments back, the method staying.
  await page.click('#panel-inspector [data-act="raster:reset"]');
  await rasterBecomes(
    (seen) => seen?.mode === "floyd-steinberg" && seen.brightness === undefined,
    "Reset didn't take the brightness back",
  );
  // A number typed beside a slider takes too.
  await page.fill('#panel-inspector input[name="contrast"]', "25");
  await page.press('#panel-inspector input[name="contrast"]', "Enter");
  await rasterBecomes(
    (seen) => seen?.contrast === 25,
    "The contrast typed didn't take",
  );
  // Compare: each method by the worker, one by one, in its order.
  await page.click('#panel-inspector [data-act="raster:compare"]');
  await page.waitForSelector("#compare-sheet[open]", { timeout: 5_000 });
  await page.waitForFunction(
    () =>
      document.querySelectorAll("#compare-sheet .compare-tile[data-ready]")
        .length === 8,
    null,
    { timeout: 30_000 },
  );
  const tiles = await page.evaluate(() =>
    [...document.querySelectorAll("#compare-sheet .compare-tile")].map(
      (tile) => ({
        mode: tile.dataset.mode,
        ready: tile.dataset.ready,
        pressed: tile.getAttribute("aria-pressed"),
        drawn: tile.querySelector("canvas")?.width ?? 0,
      }),
    ),
  );
  expect(
    tiles.map((tile) => tile.mode).join() ===
      "grey,floyd-steinberg,jarvis,stucki,atkinson,threshold,halftone,ordered" &&
      tiles.every(
        (tile, at) => tile.ready === String(at + 1) && tile.drawn > 0,
      ) &&
      tiles
        .filter((tile) => tile.pressed === "true")
        .map((tile) => tile.mode)
        .join() === "floyd-steinberg",
    `The sheet showed the methods ${JSON.stringify(tiles)}.`,
  );
  expect(
    page.workers().some((worker) => worker.url().endsWith("/dither.js")),
    "The methods came from no worker.",
  );
  // At their size and zoomed, a method shows larger; a drag looks at another part.
  const width = () =>
    page.evaluate(() =>
      Number.parseFloat(
        document.querySelector(
          '#compare-sheet .compare-tile[data-mode="stucki"] canvas',
        ).style.width,
      ),
    );
  const whole = await width();
  await page.click('#compare-sheet [data-view="real"]');
  const real = await width();
  await page.click('#compare-sheet [data-view="zoom"]');
  const zoomed = await width();
  expect(
    whole < real &&
      real < zoomed &&
      !(await page.isHidden("#compare-sheet .compare-pan")),
    `The method showed ${whole}, ${real} and ${zoomed} pixels wide.`,
  );
  const left = () =>
    page.evaluate(
      () =>
        document.querySelector(
          '#compare-sheet .compare-tile[data-mode="stucki"] canvas',
        ).style.left,
    );
  const from = await left();
  const box = await page
    .locator('#compare-sheet .compare-tile[data-mode="stucki"] .compare-view')
    .boundingBox();
  await page.mouse.move(box.x + 90, box.y + 90);
  await page.mouse.down();
  await page.mouse.move(box.x + 120, box.y + 110, { steps: 5 });
  await page.mouse.up();
  expect(
    (await left()) !== from &&
      (await page.isVisible("#compare-sheet[open]")) &&
      (await raster())?.mode === "floyd-steinberg",
    "The drag over the methods took one, or moved nothing.",
  );
  // The arrows look at another part too, from the method that has the keyboard.
  const dragged = await left();
  await page.focus('#compare-sheet .compare-tile[data-mode="stucki"]');
  await page.keyboard.press("Shift+ArrowRight");
  expect(
    (await left()) !== dragged &&
      (await page.isVisible("#compare-sheet[open]")),
    "The arrow over the methods moved nothing.",
  );
  // A click takes the halftone, the contrast kept.
  await page.click('#compare-sheet [data-view="fit"]');
  await page.click('#compare-sheet .compare-tile[data-mode="halftone"]');
  await page.waitForSelector("#compare-sheet", { state: "hidden" });
  await rasterBecomes(
    (seen) => seen?.mode === "halftone" && seen.contrast === 25,
    "The click on the halftone didn't take it",
  );
  await page.waitForSelector('#panel-inspector input[name="cell"]', {
    timeout: 5_000,
  });
  // The chat: a preview of each method as a picture, and engrave_picture keeps the
  // adjustments with another method.
  const client = await mcpClient(page, "e2e-photo");
  if (client) {
    try {
      const compared = await client.callTool({
        name: "compare_engraving",
        arguments: { id: "Muster" },
      });
      const images = compared.content.filter((each) => each.type === "image");
      const said = compared.content.find((each) => each.type === "text")?.text;
      expect(
        !compared.isError &&
          images.length === 8 &&
          images.every(
            (each) =>
              each.mimeType === "image/png" && each.data.startsWith("iVBOR"),
          ) &&
          /1 grey, 2 floyd-steinberg/.test(said) &&
          /"contrast":25/.test(said),
        `compare_engraving answered ${JSON.stringify(compared).slice(0, 600)}.`,
      );
      await page.waitForSelector("#compare-sheet[open]", { timeout: 5_000 });
      await page.keyboard.press("Escape");
      await page.waitForSelector("#compare-sheet", { state: "hidden" });
      const answer = await callTool(client, "engrave_picture", {
        id: "Muster",
        mode: "stucki",
        brightness: 10,
      });
      expect(
        answer.raster?.mode === "stucki" &&
          answer.raster.contrast === 25 &&
          answer.raster.brightness === 10,
        `engrave_picture answered ${JSON.stringify(answer)}.`,
      );
    } finally {
      await client.close();
    }
  } else {
    console.log(
      "compare_engraving goes untested here: another Promptline holds the port of MCP.",
    );
  }
  await page.evaluate(() =>
    window.app.edit("Clear the portrait", [
      { type: "remove-object", id: "portrait" },
    ]),
  );
}
