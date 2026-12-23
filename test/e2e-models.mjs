// The models that run in the window in the walk, each a tiny stand-in: depth maps and
// sharper pictures. test/e2e.mjs walks them.

import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { crc32, deflateSync } from "node:zlib";
import {
  callTool,
  expect,
  mcpClient,
  menuCommand,
  protoField,
  rgbaAt,
  until,
} from "./e2e-help.mjs";

/**
 * A model of pictures made sharp in ONNX, of a few hundred bytes, which stands in for
 * Real-ESRGAN, so that no test downloads it: each pixel four times as wide and high,
 * as Resize makes it. Written here, as the checks keep binary files out of the
 * repository.
 */
function tinyUpscaleModel() {
  const message = (...fields) => Buffer.concat(fields);
  const valueInfo = (name, dims) =>
    message(
      protoField(1, name),
      protoField(
        2,
        protoField(
          1,
          message(
            protoField(1, 1),
            protoField(
              2,
              message(
                ...dims.map((dim) =>
                  protoField(
                    1,
                    typeof dim === "number"
                      ? protoField(1, dim)
                      : protoField(2, dim),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  const scales = Buffer.alloc(16);
  [1, 1, 4, 4].forEach((scale, at) => {
    scales.writeFloatLE(scale, at * 4);
  });
  const resize = message(
    protoField(1, "input"),
    protoField(1, ""),
    protoField(1, "scales"),
    protoField(2, "output"),
    protoField(3, "resize"),
    protoField(4, "Resize"),
  );
  const graph = message(
    protoField(1, resize),
    protoField(2, "upscale"),
    // The scales, a tensor of four floats.
    protoField(
      5,
      message(
        protoField(1, 4),
        protoField(2, 1),
        protoField(8, "scales"),
        protoField(9, scales),
      ),
    ),
    protoField(11, valueInfo("input", [1, 3, "height", "width"])),
    protoField(12, valueInfo("output", [1, 3, "height4", "width4"])),
  );
  return message(
    protoField(1, 8),
    protoField(2, "promptline-e2e"),
    protoField(7, graph),
    protoField(8, message(protoField(1, ""), protoField(2, 13))),
  );
}

/**
 * Where the model that makes pictures sharp comes from in this test unless a step
 * gives one: nowhere, so that a picture brought to 500 PPI is made by Lanczos alone and
 * the test never downloads the real model.
 */
export const NO_UPSCALE_MODEL = {
  PROMPTLINE_UPSCALE_MODEL_URL: "http://127.0.0.1:9/no-upscale-model.onnx",
  PROMPTLINE_UPSCALE_MODEL_SHA256: "0".repeat(64),
};

/**
 * Where the settings ask whether a provider takes a key in this test: nowhere, so that
 * the key of the test never reaches the provider, and is saved as one that can't be
 * checked.
 */
export const NO_KEY_CHECK = { PROMPTLINE_KEY_CHECK_URL: "http://127.0.0.1:9" };

/**
 * A picture too coarse for its size, as a user finds it: placed far larger than its
 * pixels allow and engraved, check_document names it with its dpi, and the inspector
 * warns of it with how many it has and the laser needs. Make Sharp downloads the model
 * once, a tiny one of this test from a server of its own, never the real one, while
 * the bar above the canvas says how far it came and how many parts are done; the
 * picture is four times as large in pixels at the same size in mm, one step, and the
 * warning is gone. Where the model can't come, upscale_picture makes it larger here by
 * Lanczos and says why.
 */
export async function upscaleSteps(page, app) {
  const model = tinyUpscaleModel();
  const server = createServer((request, response) => {
    if (request.url !== "/upscale.onnx") {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, {
      "content-type": "application/octet-stream",
      "content-length": model.length,
    });
    response.end(model);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = `http://127.0.0.1:${server.address().port}`;
  const useModel = (set) =>
    app.evaluate((_electron, set) => {
      Object.assign(process.env, set);
    }, set);
  await useModel({
    PROMPTLINE_UPSCALE_MODEL_URL: `${address}/upscale.onnx`,
    PROMPTLINE_UPSCALE_MODEL_SHA256: createHash("sha256")
      .update(model)
      .digest("hex"),
  });
  const client = await mcpClient(page, "e2e-upscale");
  const textOf = (answer) =>
    answer.content.find((each) => each.type === "text")?.text ?? "";
  try {
    const src = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 96;
      canvas.height = 64;
      const context = canvas.getContext("2d");
      context.fillStyle = "#f0f0f0";
      context.fillRect(0, 0, 96, 64);
      context.fillStyle = "#202020";
      context.fillRect(12, 16, 28, 28);
      context.beginPath();
      context.arc(68, 32, 16, 0, 2 * Math.PI);
      context.fill();
      return canvas.toDataURL("image/png");
    });
    const placed = (id, name, x) => ({
      id,
      kind: "image",
      name,
      transform: [1, 0, 0, 1, x, 20],
      style: { fill: null, stroke: null, strokeWidth: 0 },
      process: "engrave-raster",
      width: 30,
      height: 20,
      src,
    });
    const put = (objects, clear) =>
      page.evaluate(
        async ({ objects, clear }) => {
          const shown = await window.app.document();
          const layer =
            shown.layers.find((each) => each.visible && !each.locked) ??
            shown.layers[0];
          return window.app.edit("Coarse photos", [
            ...(clear
              ? Object.keys(shown.objects).map((id) => ({
                  type: "remove-object",
                  id,
                }))
              : []),
            ...objects.map((object, index) => ({
              type: "add-object",
              layer: layer.id,
              index,
              object,
            })),
          ]);
        },
        { objects, clear },
      );
    await put([placed("coarse-photo", "Grob", 20)], true);
    // check_document names it, with its dpi: 96 pixels over 30 mm.
    const checked = textOf(
      await client.callTool({ name: "check_document", arguments: {} }),
    );
    const finding = (JSON.parse(checked).findings ?? []).find(
      (each) => each.kind === "coarse",
    );
    expect(
      finding?.ids?.includes("coarse-photo") && finding.size === 81,
      `check_document found ${checked.slice(0, 600)}.`,
    );
    // What the bar above the canvas shows, each time it changes; the window makes the
    // bar the first time that it shows it.
    await page.evaluate(() => {
      globalThis.upscaleLooks = [];
      const note = () => {
        const bar = document.querySelector("#depth-look");
        if (!bar) {
          return;
        }
        const look = {
          shown: bar.hidden === false,
          title: bar.querySelector(".title")?.textContent ?? "",
          detail: bar.querySelector(".depth-detail")?.textContent ?? "",
          meter: bar.querySelector("progress")?.hidden === false,
        };
        const last = globalThis.upscaleLooks.at(-1);
        if (JSON.stringify(last) !== JSON.stringify(look)) {
          globalThis.upscaleLooks.push(look);
        }
      };
      globalThis.upscaleWatch = new MutationObserver(note);
      globalThis.upscaleWatch.observe(document.body, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
        attributeFilter: ["hidden", "value"],
      });
    });
    await menuCommand(app, "select-all");
    await page.waitForFunction(
      () =>
        document.querySelector("#canvas")?.dataset.selected === "coarse-photo",
    );
    await page.click('[data-panel="inspector"]');
    await page.waitForSelector("#panel-inspector .inspector-warning");
    const warned = await page.evaluate(() => {
      const warning = document.querySelector(
        "#panel-inspector .inspector-warning",
      );
      return {
        text: warning.querySelector(".inspector-warning-text")?.textContent,
        button: warning.querySelector("button")?.textContent,
        ppi: document.querySelector("#panel-inspector .inspector-ppi")
          ?.textContent,
      };
    });
    expect(
      /\b81 dpi\b/.test(warned.text ?? "") &&
        warned.button === "Bring to 500 PPI" &&
        warned.ppi === "81 PPI",
      `The inspector warned ${JSON.stringify(warned)}.`,
    );
    // Bring to 500 PPI: one step of the user, then Lanczos at once and the model after,
    // each part of that step.
    await page.click("#panel-inspector .inspector-warning-button");
    const sizeOf = async () => {
      const photo = await page.evaluate(
        async () => (await window.app.document()).objects["coarse-photo"],
      );
      const { width, height } = await rgbaAt(page, photo.src, [[0.5, 0.5]]);
      return { width, height, photo };
    };
    await until(
      async () =>
        /made sharp by the model|vom Modell geschärft/.test(
          (await page.evaluate(() => globalThis.upscaleLooks.at(-1)?.title)) ??
            "",
        ),
      60_000,
      "the picture made sharp at 500 PPI",
    );
    const made = await page.evaluate(async () => {
      const photo = (await window.app.document()).objects["coarse-photo"];
      return {
        src: photo.src,
        unscaled: photo.unscaled,
        width: photo.width,
        height: photo.height,
        steps: (await window.app.history()).done.map((step) => step.label),
      };
    });
    // 30 × 20 mm at 500 pixels per inch: 591 × 394.
    const larger = await rgbaAt(page, made.src, [
      [0.25, 0.47],
      [0.02, 0.02],
    ]);
    await page.waitForFunction(
      () =>
        !document.querySelector("#panel-inspector .inspector-warning") &&
        /^500 PPI\b/.test(
          document.querySelector("#panel-inspector .inspector-ppi")
            ?.textContent ?? "",
        ),
    );
    const looks = await page.evaluate(() => {
      globalThis.upscaleWatch.disconnect();
      return globalThis.upscaleLooks;
    });
    expect(
      larger.width === 591 &&
        larger.height === 394 &&
        larger.pixels[0][0] < 60 &&
        larger.pixels[1][0] > 200 &&
        made.src.startsWith("data:image/jpeg;") &&
        made.unscaled === src &&
        made.width === 30 &&
        made.height === 20 &&
        made.steps.at(-1) === "Bring Grob to 500 PPI" &&
        made.steps.at(-2) === "Coarse photos" &&
        looks.some(
          (look) =>
            look.shown &&
            /^(Downloading the model that makes pictures sharp|Lade das Modell zum Schärfen)/.test(
              look.title,
            ),
        ) &&
        looks.some(
          (look) =>
            look.shown && /^1 (of|von) 1 (parts|Teilen)$/.test(look.detail),
        ),
      `Bring to 500 PPI made ${JSON.stringify({ ...made, src: made.src.slice(0, 30), unscaled: undefined, larger, looks })}.`,
    );
    // Twice as large: made again from the picture as it came, with what the model made
    // of it before, at once; the export writes those pixels.
    await page.evaluate(() =>
      window.app.edit("Scale Grob", [
        {
          type: "update-object",
          id: "coarse-photo",
          patch: { transform: [2, 0, 0, 2, 20, 20] },
        },
      ]),
    );
    await until(
      async () => (await sizeOf()).width === 1181,
      60_000,
      "the picture made again at its new size",
    );
    const scaled = await sizeOf();
    // The SVG names the picture by its key, with its pixels as its file holds them.
    const { svg, pictures } = JSON.parse(
      textOf(
        await client.callTool({
          name: "export_svg",
          arguments: { ids: ["coarse-photo"] },
        }),
      ),
    );
    const listed = pictures?.[0];
    const exported =
      listed?.type === "jpeg" &&
      listed.ids.includes("coarse-photo") &&
      svg.includes(`href="${listed.key}"`) &&
      !svg.includes("base64")
        ? { width: listed.pixels[0], height: listed.pixels[1] }
        : { width: 0, height: 0 };
    const refused = await client.callTool({
      name: "upscale_picture",
      arguments: { id: "Grob" },
    });
    expect(
      scaled.height === 787 &&
        scaled.photo.unscaled === src &&
        exported.width === 1181 &&
        exported.height === 787 &&
        refused.isError &&
        /keeps 500 pixels per inch/.test(textOf(refused)),
      `Twice as large, the picture is ${scaled.width} × ${scaled.height}, exported ${exported.width} × ${exported.height}, and upscale_picture answered ${textOf(refused).slice(0, 200)}.`,
    );
    // Undo takes the size and its pixels back as one.
    await page.evaluate(() => window.app.undo());
    const undone = await sizeOf();
    expect(
      undone.width === 591 && undone.height === 394,
      `Undo left the picture at ${undone.width} × ${undone.height}.`,
    );
    // Without the model, here by Lanczos, which the answer says.
    await useModel(NO_UPSCALE_MODEL);
    await put([placed("coarse-other", "Klein", 70)], false);
    const local = JSON.parse(
      textOf(
        await client.callTool({
          name: "upscale_picture",
          arguments: { id: "Klein", factor: 2 },
        }),
      ),
    );
    const other = await page.evaluate(
      async () => (await window.app.document()).objects["coarse-other"].src,
    );
    const otherSize = await rgbaAt(page, other, [[0.5, 0.5]]);
    expect(
      local.id === "coarse-other" &&
        local.factor === 2 &&
        local.method === "local" &&
        typeof local.why === "string" &&
        otherSize.width === 192 &&
        otherSize.height === 128,
      `upscale_picture without the model answered ${JSON.stringify(local)} and made ${otherSize.width} × ${otherSize.height}.`,
    );
    // Off the page: a photo of 900 × 600 made four times larger by Lanczos, engraved
    // again, while the window keeps drawing. On the page it stood still for seconds.
    const big = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 900;
      canvas.height = 600;
      const context = canvas.getContext("2d");
      const shade = context.createLinearGradient(0, 0, 900, 600);
      shade.addColorStop(0, "#202020");
      shade.addColorStop(1, "#e0e0e0");
      context.fillStyle = shade;
      context.fillRect(0, 0, 900, 600);
      return canvas.toDataURL("image/jpeg", 0.9);
    });
    await put([{ ...placed("coarse-big", "Gross", 70), src: big }], false);
    await page.evaluate(() => {
      // The longest that a timer of 5 ms waited: how long the window stood still.
      globalThis.e2eStill = { worst: 0, last: performance.now() };
      globalThis.e2eStillTimer = setInterval(() => {
        const now = performance.now();
        globalThis.e2eStill.worst = Math.max(
          globalThis.e2eStill.worst,
          now - globalThis.e2eStill.last,
        );
        globalThis.e2eStill.last = now;
      }, 5);
    });
    const bigStarted = Date.now();
    const bigMade = JSON.parse(
      textOf(
        await client.callTool({
          name: "upscale_picture",
          arguments: { id: "Gross", factor: 4 },
        }),
      ),
    );
    const bigTook = Date.now() - bigStarted;
    const still = await page.evaluate(() => {
      clearInterval(globalThis.e2eStillTimer);
      return Math.round(globalThis.e2eStill.worst);
    });
    const bigSize = await rgbaAt(
      page,
      await page.evaluate(
        async () => (await window.app.document()).objects["coarse-big"].src,
      ),
      [[0.5, 0.5]],
    );
    // A shared runner is slower, and its page waits for the main process at times.
    expect(
      bigMade.factor === 4 &&
        bigSize.width === 3600 &&
        bigSize.height === 2400 &&
        still < 1_000,
      `Four times larger, the photo is ${bigSize.width} × ${bigSize.height} (${JSON.stringify(bigMade)}), and the window stood still for ${still} ms.`,
    );
    console.log(
      `A photo of 900 × 600 made four times larger in ${bigTook} ms; the window stood still ${still} ms at most.`,
    );
    // A photo sharp enough keeps its own pixels, its pixels per inch beside the button
    // that keeps it at 500: smaller then, by Lanczos alone.
    const sharp = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 720;
      canvas.height = 480;
      const context = canvas.getContext("2d");
      context.fillStyle = "#e0e0e0";
      context.fillRect(0, 0, 720, 480);
      context.fillStyle = "#101010";
      context.fillRect(60, 60, 300, 300);
      return canvas.toDataURL("image/png");
    });
    await put([{ ...placed("sharp-photo", "Scharf", 120), src: sharp }], true);
    await menuCommand(app, "select-all");
    await page.waitForFunction(
      () =>
        document.querySelector("#canvas")?.dataset.selected === "sharp-photo",
    );
    // 720 pixels over 30 mm: 610 PPI, sharp enough to warn of nothing.
    const row = await page.evaluate(() => ({
      text: document.querySelector("#panel-inspector .inspector-ppi-text")
        ?.textContent,
      button: document.querySelector("#panel-inspector .inspector-ppi-button")
        ?.textContent,
      warned: Boolean(
        document.querySelector("#panel-inspector .inspector-warning"),
      ),
    }));
    await page.click("#panel-inspector .inspector-ppi-button");
    await until(
      async () =>
        (
          await rgbaAt(
            page,
            await page.evaluate(
              async () =>
                (await window.app.document()).objects["sharp-photo"].src,
            ),
            [[0.5, 0.5]],
          )
        ).width === 591,
      60_000,
      "the photo brought to 500 PPI",
    );
    const brought = await page.evaluate(async () => ({
      photo: (await window.app.document()).objects["sharp-photo"],
      step: (await window.app.history()).done.at(-1)?.label,
    }));
    expect(
      row.text === "610 PPI" &&
        row.button === "Bring to 500 PPI" &&
        !row.warned &&
        brought.photo.unscaled === sharp &&
        brought.step === "Bring Scharf to 500 PPI",
      `Bring to 500 PPI on a photo showed ${JSON.stringify(row)}, the step ${brought.step}.`,
    );
    await page.evaluate(() =>
      window.app.edit("Without the photo", [
        { type: "remove-object", id: "sharp-photo" },
      ]),
    );
  } finally {
    await client.close();
    server.close();
    await useModel(NO_UPSCALE_MODEL);
  }
}

/**
 * A model of depth maps of a few hundred bytes in ONNX, which stands in for Depth
 * Anything, so that no test downloads it: the mean of the three colours as it gets
 * them, which makes the light parts of a picture near. Written here, as the checks
 * keep binary files out of the repository.
 */
function tinyDepthModel() {
  const message = (...fields) => Buffer.concat(fields);
  const valueInfo = (name, dims) =>
    message(
      protoField(1, name),
      // A tensor of floats of its dimensions, named where they vary.
      protoField(
        2,
        protoField(
          1,
          message(
            protoField(1, 1),
            protoField(
              2,
              message(
                ...dims.map((dim) =>
                  protoField(
                    1,
                    typeof dim === "number"
                      ? protoField(1, dim)
                      : protoField(2, dim),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  const mean = message(
    protoField(1, "pixel_values"),
    protoField(2, "predicted_depth"),
    protoField(3, "mean"),
    protoField(4, "ReduceMean"),
    protoField(
      5,
      message(protoField(1, "axes"), protoField(8, 1), protoField(20, 7)),
    ),
    protoField(
      5,
      message(protoField(1, "keepdims"), protoField(3, 0), protoField(20, 2)),
    ),
  );
  const graph = message(
    protoField(1, mean),
    protoField(2, "depth"),
    protoField(11, valueInfo("pixel_values", ["batch", 3, "height", "width"])),
    protoField(12, valueInfo("predicted_depth", ["batch", "height", "width"])),
  );
  return message(
    protoField(1, 8),
    protoField(2, "promptline-e2e"),
    protoField(7, graph),
    protoField(8, message(protoField(1, ""), protoField(2, 13))),
  );
}

/** A PNG in grey that runs from black on the left to white on the right. */
function rampPng(width, height) {
  const row = width * 3 + 1;
  const raw = Buffer.alloc(row * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      raw.fill(
        Math.round((255 * x) / (width - 1)),
        y * row + 1 + x * 3,
        y * row + 4 + x * 3,
      );
    }
  }
  const chunk = (type, data) => {
    const head = Buffer.alloc(8);
    head.writeUInt32BE(data.length, 0);
    head.write(type, 4, "ascii");
    const tail = Buffer.alloc(4);
    tail.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
    return Buffer.concat([head, data, tail]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** The size of a picture and the grey at points given as parts of its width and height. */
function greysAt(page, src, points) {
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
        height: image.height,
        greys: points.map(
          ([x, y]) =>
            context.getImageData(
              Math.floor(x * image.width),
              Math.floor(y * image.height),
              1,
              1,
            ).data[0],
        ),
      };
    },
    { src, points },
  );
}

/**
 * Depth maps, as a user makes them for relief engraving: a photo of a ball in front of
 * a box selected, the button of the inspector downloads the model once, while the bar
 * above the canvas says how far it came, here a tiny one of this test from a server
 * of its own, never the real one; the depth map lies right above the photo, as large,
 * in grey, engraved and selected, one step that undo takes back. The menu makes
 * another, make_depth_map makes it again inverted in its place, and the button of the
 * bar makes it again with the picture model, which a file stands in for here, so that
 * no test asks a real one. With the picture model off, the tool says so.
 */
export async function depthSteps(page, app) {
  const started = Date.now();
  const model = tinyDepthModel();
  const server = createServer((request, response) => {
    if (request.url !== "/depth.onnx") {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, {
      "content-type": "application/octet-stream",
      "content-length": model.length,
    });
    response.end(model);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const folder = mkdtempSync(path.join(tmpdir(), "promptline-e2e-depth-"));
  const drawn = path.join(folder, "drawn.png");
  writeFileSync(drawn, rampPng(32, 24));
  const environment = {
    PROMPTLINE_DEPTH_MODEL_URL: `http://127.0.0.1:${server.address().port}/depth.onnx`,
    PROMPTLINE_DEPTH_MODEL_SHA256: createHash("sha256")
      .update(model)
      .digest("hex"),
    PROMPTLINE_PICTURE_STAND_IN: drawn,
  };
  // The main process reads them at each depth map, so that they count from now on.
  await app.evaluate((_electron, set) => {
    Object.assign(process.env, set);
  }, environment);
  const { pictureModel } = await page.evaluate(() => window.app.settings());
  const client = await mcpClient(page, "e2e-depth");
  try {
    const src = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 64;
      canvas.height = 48;
      const context = canvas.getContext("2d");
      context.fillStyle = "#202020";
      context.fillRect(0, 0, 64, 48);
      // A box behind, then a shaded ball in front of it.
      context.fillStyle = "#808080";
      context.fillRect(32, 6, 28, 30);
      const ball = context.createRadialGradient(22, 22, 2, 24, 26, 16);
      ball.addColorStop(0, "#ffffff");
      ball.addColorStop(1, "#606060");
      context.fillStyle = ball;
      context.beginPath();
      context.arc(24, 26, 16, 0, 2 * Math.PI);
      context.fill();
      return canvas.toDataURL("image/png");
    });
    const refused = await page.evaluate(async (src) => {
      const shown = await window.app.document();
      const layer =
        shown.layers.find((each) => each.visible && !each.locked) ??
        shown.layers[0];
      return window.app.edit("A photo", [
        ...Object.keys(shown.objects).map((id) => ({
          type: "remove-object",
          id,
        })),
        {
          type: "add-object",
          layer: layer.id,
          index: 0,
          object: {
            id: "depth-photo",
            kind: "image",
            name: "Muster",
            transform: [1, 0, 0, 1, 20, 20],
            style: { fill: null, stroke: null, strokeWidth: 0 },
            process: null,
            width: 64,
            height: 48,
            src,
          },
        },
      ]);
    }, src);
    expect(!refused, `The photo was refused: ${refused}.`);
    await page.evaluate(() => {
      globalThis.depthLooks = [];
      // What the bar shows at each stage, read after the window's own listener.
      window.app.onDepthProgress((look) => {
        const bar = document.querySelector("#depth-look");
        const remake = bar?.querySelector(".depth-remake");
        globalThis.depthLooks.push({
          kind: look.kind,
          id: look.id ?? null,
          method: look.method ?? null,
          reason: look.reason ?? null,
          shown: bar?.hidden === false,
          title: bar?.querySelector(".title")?.textContent ?? "",
          detail: bar?.querySelector(".depth-detail")?.textContent ?? "",
          meter: bar?.querySelector("progress")?.hidden === false,
          remake: remake && !remake.hidden ? remake.textContent : null,
        });
      });
    });
    const selectAll = () => menuCommand(app, "select-all");
    await selectAll();
    await page.waitForFunction(
      () =>
        document.querySelector("#canvas")?.dataset.selected === "depth-photo",
    );
    await page.click('[data-panel="inspector"]');
    await page.click('#panel-inspector [data-act="depth"]');
    /** Once the bar says the depth map is there, made one way, and it is selected; or why not. */
    const mapMade = async (method) => {
      await page.waitForFunction(
        () => {
          const last = globalThis.depthLooks.at(-1);
          return (
            last?.kind === "failed" ||
            (last?.kind === "done" &&
              document.querySelector("#canvas")?.dataset.selected === last.id)
          );
        },
        null,
        { timeout: 60_000 },
      );
      const last = await page.evaluate(() => globalThis.depthLooks.at(-1));
      expect(
        last.kind === "done" && last.method === method,
        `No depth map came ${method === "local" ? "here on the computer" : "from the picture model"}: ${JSON.stringify(last)}.`,
      );
    };
    await mapMade("local");
    const mapOf = () =>
      page.evaluate(async () => {
        const shown = await window.app.document();
        const map = Object.values(shown.objects).find(
          (each) => each.depth?.from === "depth-photo",
        );
        const photo = shown.objects["depth-photo"];
        const layer = shown.layers.find((each) =>
          each.objects.includes(map.id),
        );
        return {
          id: map.id,
          name: map.name,
          mode: map.raster?.mode,
          process: map.process,
          original: map.original,
          depth: map.depth,
          inPlace:
            map.width === photo.width &&
            map.height === photo.height &&
            map.transform.join() === photo.transform.join(),
          above:
            layer.objects.indexOf(map.id) ===
            layer.objects.indexOf("depth-photo") + 1,
          photo: photo.src,
          objects: Object.keys(shown.objects).length,
          steps: (await window.app.history()).done
            .slice(-2)
            .map((step) => step.label),
        };
      });
    const first = await mapOf();
    // The middle of the ball, the corner of the background and the box.
    const points = [
      [22 / 64, 22 / 48],
      [0.02, 0.02],
      [52 / 64, 10 / 48],
    ];
    const greys = await greysAt(page, first.original, points);
    expect(
      /^(Depth map of|Tiefenkarte von) Muster$/.test(first.name) &&
        first.mode === "grey" &&
        first.process === "engrave-raster" &&
        first.inPlace &&
        first.above &&
        first.photo === src &&
        first.steps.join() === "A photo,Make a depth map of Muster" &&
        greys.width === 64 &&
        greys.height === 48 &&
        greys.greys[0] > 200 &&
        greys.greys[1] < 40 &&
        greys.greys[2] > greys.greys[1] &&
        greys.greys[2] < greys.greys[0],
      `The depth map came as ${JSON.stringify({ ...first, original: undefined, photo: undefined, greys })}.`,
    );
    const looks = await page.evaluate(() => globalThis.depthLooks);
    const downloads = looks.filter((look) => look.kind === "download");
    const done = looks.at(-1);
    expect(
      downloads.length > 0 &&
        downloads.every(
          (look) =>
            look.shown &&
            look.meter &&
            /^(Loading the depth model…|Tiefenmodell wird geladen …)$/.test(
              look.title,
            ) &&
            /^\d+[.,]\d (of|von) \d+[.,]\d MB$/.test(look.detail),
        ) &&
        looks.some(
          (look) =>
            look.kind === "estimating" &&
            /^(Computing the depth map…|Tiefenkarte wird berechnet …)$/.test(
              look.title,
            ),
        ) &&
        done.shown &&
        /^(Remake with Picture Model|Mit Bildmodell neu erstellen)$/.test(
          done.remake ?? "",
        ),
      `The bar above the canvas showed ${JSON.stringify(looks)}.`,
    );
    // One step: undo takes the depth map away, and the photo is as it was.
    await page.evaluate(() => window.app.undo());
    const undone = await page.evaluate(async () => {
      const shown = await window.app.document();
      return Object.values(shown.objects)
        .map((each) => each.id)
        .join();
    });
    expect(undone === "depth-photo", `Undo left ${undone}.`);
    // From the menu of the picture, with the model there already.
    await page.evaluate(() => {
      globalThis.depthLooks = [];
    });
    await selectAll();
    await page.waitForFunction(
      () =>
        document.querySelector("#canvas")?.dataset.selected === "depth-photo",
    );
    await menuCommand(app, "depth-map");
    await mapMade("local");
    const second = await mapOf();
    const again = await page.evaluate(() => globalThis.depthLooks);
    expect(
      again.every((look) => look.kind !== "download"),
      `The menu downloaded the model again: ${JSON.stringify(again)}.`,
    );
    if (client) {
      // make_depth_map makes it again, inverted, in its place.
      const made = await callTool(client, "make_depth_map", {
        id: second.id,
        invert: true,
      });
      const inverted = await mapOf();
      const turned = await greysAt(page, inverted.original, points);
      expect(
        made.id === second.id &&
          inverted.objects === second.objects &&
          inverted.depth.invert === true &&
          turned.greys[0] < 55 &&
          turned.greys[1] > 215,
        `make_depth_map made ${JSON.stringify({ made, depth: inverted.depth, greys: turned.greys })}.`,
      );
    }
    // The button of the bar, with the picture model, which the file stands in for.
    await page.evaluate(() =>
      window.app.setSettings({ pictureModel: "chatgpt" }),
    );
    await page.evaluate(() => {
      globalThis.depthLooks = [];
    });
    await page.click("#depth-look .depth-remake");
    await mapMade("picture-model");
    const remade = await mapOf();
    const ramp = await greysAt(page, remade.original, [
      [0.05, 0.5],
      [0.95, 0.5],
    ]);
    const drawing = await page.evaluate(() => globalThis.depthLooks);
    const offered = await page.$eval(
      '#panel-inspector [data-act="depth:local"]',
      (button) => button.textContent,
    );
    expect(
      remade.id === second.id &&
        remade.depth.method === "picture-model" &&
        ramp.width === 64 &&
        ramp.height === 48 &&
        // Inverted as the depth map was: the light right of the drawing far.
        ramp.greys[0] > ramp.greys[1] &&
        drawing.some(
          (look) =>
            look.kind === "drawing" &&
            /^(The picture model draws the depth map…|Das Bildmodell zeichnet die Tiefenkarte …)$/.test(
              look.title,
            ),
        ) &&
        /^(Remake on This Computer|Lokal neu erstellen)$/.test(offered),
      `The picture model made ${JSON.stringify({ depth: remade.depth, greys: ramp, drawing, offered })}.`,
    );
    if (client) {
      // The picture model off: the tool says so, and points to the local way.
      await page.evaluate(() =>
        window.app.setSettings({ pictureModel: "off" }),
      );
      const off = await client.callTool({
        name: "make_depth_map",
        arguments: { id: "depth-photo", method: "picture-model" },
      });
      const why = off.content.find((each) => each.type === "text")?.text ?? "";
      expect(
        off.isError && /picture model is off.*method local/.test(why),
        `make_depth_map with the picture model off said ${why}.`,
      );
    }
    await page.evaluate(async () => {
      const shown = await window.app.document();
      await window.app.edit("Clear the depth maps", [
        ...Object.keys(shown.objects).map((id) => ({
          type: "remove-object",
          id,
        })),
      ]);
    });
    console.log(`Depth maps checked in ${Date.now() - started} ms.`);
  } finally {
    await client?.close();
    await app.evaluate((_electron, names) => {
      for (const name of names) {
        delete process.env[name];
      }
    }, Object.keys(environment));
    await page.evaluate(
      (pictureModel) => window.app.setSettings({ pictureModel }),
      pictureModel,
    );
    server.close();
    rmSync(folder, { recursive: true, force: true });
  }
}
