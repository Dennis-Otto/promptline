// The project in the walk: saved, opened again, exported, and what the menus of the
// canvas add to it. test/e2e.mjs walks them.

import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { unzipSync } from "fflate";
import { packProject } from "../src/shared/document/file.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import { documentXs } from "../src/shared/document/xs.ts";
import { XCS_LAYERS, xcsProject } from "./e2e-files.mjs";
import {
  controlKey,
  expect,
  layersList,
  menuCommand,
  recordMenus,
  runTemp,
  until,
} from "./e2e-help.mjs";

/** The file that the steps of the project save it in, in the temp folder of the run. */
function projectFile(app) {
  return app.evaluate(() =>
    process
      .getBuiltinModule("node:path")
      .join(
        process.getBuiltinModule("node:os").tmpdir(),
        `promptline-e2e-${process.pid}.promptline`,
      ),
  );
}

/** The name that the project of a file goes by. */
function projectName(file) {
  return file.split(/[\\/]/).pop().replace(".promptline", "");
}

/**
 * The project: saved, closed and opened again, and exported as SVG, DXF, PNG and imported back.
 */
export async function projectSteps(page, app) {
  // The project: saved where the dialog says, with its name in the title, then a new
  // document, and the saved one opened again. The dialogs answer in the main process.
  const file = await projectFile(app);
  await app.evaluate(({ dialog }, chosen) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: chosen });
    dialog.showOpenDialog = async () => ({
      canceled: false,
      filePaths: [chosen],
    });
  }, file);
  const title = () => page.textContent("#title");
  expect(
    (await title()) === "Untitled — Edited",
    `The title of the changed project is "${await title()}".`,
  );
  // Closing the tab asks first what to do with the changes, as a sheet of the page,
  // not as a message box of the system; Cancel keeps them.
  await page.evaluate(() => {
    void window.app.project("close-tab");
  });
  await page.waitForSelector("#alert[open]");
  const asked = await page.textContent("#alert-title");
  expect(
    asked === "Do you want to save the changes to Untitled?",
    `The sheet asks "${asked}".`,
  );
  const order = await page.$$eval("#alert .alert-buttons button", (buttons) =>
    buttons.map((button) => button.textContent).join(),
  );
  expect(order === "Don't Save,Cancel,Save", `The sheet offers ${order}.`);
  // A note of the page, as that a drawing without a measured kerf takes none,
  // waits for the answer rather than taking the place of the question.
  await menuCommand(app, "apply-kerf");
  await page.waitForTimeout(200);
  expect(
    (await page.textContent("#alert-title")) === asked,
    "A note of the page took the place of the question about the changes.",
  );
  await page.click('#alert button[data-answer="2"]');
  await page.waitForFunction(
    () =>
      document.querySelector("#alert")?.open &&
      document.querySelector("#alert-title")?.textContent ===
        "Nothing to bring to the kerf",
    null,
    { timeout: 5_000 },
  );
  await page.click('#alert button[data-answer="0"]');
  await page.waitForSelector("#alert[open]", { state: "detached" });
  expect(
    (await title()) === "Untitled — Edited",
    `Cancel didn't keep the changes: the title is "${await title()}".`,
  );
  await page.evaluate(() => window.app.project("save"));
  const name = projectName(file);
  await page.waitForFunction(
    (n) => document.querySelector("#title")?.textContent === n,
    name,
    { timeout: 5_000 },
  );
  const tabNames = () =>
    page.evaluate(async () =>
      (await window.app.tabs()).tabs.map((tab) => tab.name).join(),
    );
  const openTabsFirst = await tabNames();
  await page.evaluate(() => window.app.project("new"));
  await page.waitForFunction(
    () => document.querySelector("#title")?.textContent === "Untitled",
    null,
    { timeout: 5_000 },
  );
  // A new document comes in a tab of its own, with a layer to cut and one to
  // engrave; the project opened shows in the tab that has it, and the new one goes.
  const fresh = await page.$$eval("#layers .layer", (rows) => rows.length);
  expect(fresh === 2, `A new document has ${fresh} layers, not 2.`);
  await page.evaluate(() => window.app.project("open"));
  await page.waitForFunction(
    (n) =>
      document.querySelector("#title")?.textContent === n &&
      document.querySelectorAll("#layers .layer").length === 2,
    name,
    { timeout: 5_000 },
  );
  const openTabsThen = await tabNames();
  expect(
    openTabsThen === openTabsFirst,
    `The project opened again changed the tabs from ${openTabsFirst} to ${openTabsThen}.`,
  );

  // A picture of the project goes into the file as an entry of its own, its bytes
  // under their SHA-256, and comes back as the same picture when the file opens again
  // (the format 3). The opened project closes again, back to the one before.
  {
    const pictured = file.replace(/\.promptline$/, " picture.promptline");
    await app.evaluate(({ dialog }, chosen) => {
      dialog.showSaveDialog = async () => ({
        canceled: false,
        filePath: chosen,
      });
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [chosen],
      });
    }, pictured);
    await page.evaluate(() => window.app.project("new"));
    await page.waitForFunction(
      () => document.querySelector("#title")?.textContent === "Untitled",
      null,
      { timeout: 5_000 },
    );
    const src = await page.evaluate(async () => {
      // Noise, which no zip packs smaller, so that its data URL is long enough to
      // be an entry of its own.
      const canvas = document.createElement("canvas");
      canvas.width = 64;
      canvas.height = 64;
      const context = canvas.getContext("2d");
      const noise = context.createImageData(64, 64);
      let state = 12345;
      for (let at = 0; at < noise.data.length; at += 1) {
        state = (Math.imul(state, 1103515245) + 12345) >>> 0;
        noise.data[at] = at % 4 === 3 ? 255 : state >>> 24;
      }
      context.putImageData(noise, 0, 0);
      const url = canvas.toDataURL("image/png");
      const shown = await window.app.document();
      await window.app.edit("Picture", [
        {
          type: "add-object",
          layer: shown.layers[0].id,
          index: 0,
          object: {
            id: "saved-picture",
            kind: "image",
            name: "Noise",
            transform: [1, 0, 0, 1, 10, 10],
            style: { fill: null, stroke: null, strokeWidth: 0 },
            process: null,
            width: 20,
            height: 20,
            src: url,
          },
        },
      ]);
      return (await window.app.document()).objects["saved-picture"]?.src;
    });
    expect(
      typeof src === "string" && src.length > 4096,
      `The new tab took no picture long enough to be an entry: ${String(src).length} characters.`,
    );
    const pictureName = pictured
      .split(/[\\/]/)
      .pop()
      .replace(".promptline", "");
    await page.evaluate(() => window.app.project("save"));
    await page.waitForFunction(
      (n) => document.querySelector("#title")?.textContent === n,
      pictureName,
      { timeout: 10_000 },
    );
    const entries = unzipSync(new Uint8Array(readFileSync(pictured)));
    const savedManifest = JSON.parse(
      new TextDecoder().decode(entries["manifest.json"]),
    );
    const bytes = Buffer.from(src.slice(src.indexOf(",") + 1), "base64");
    const hash = createHash("sha256").update(bytes).digest("hex");
    expect(
      savedManifest.version === 3 &&
        savedManifest.blobs?.[hash] === "image/png" &&
        Buffer.from(entries[`blobs/${hash}`] ?? []).equals(bytes) &&
        !new TextDecoder()
          .decode(entries["document.json"])
          .includes("data:image/png"),
      `The saved project keeps its picture as ${JSON.stringify(Object.keys(entries))} with ${JSON.stringify(savedManifest)}.`,
    );
    await page.evaluate(() => window.app.project("close-tab"));
    await page.waitForFunction(
      (n) => document.querySelector("#title")?.textContent === n,
      name,
      { timeout: 5_000 },
    );
    await page.evaluate(() => window.app.project("open"));
    const opened = await page.waitForFunction(
      async (n) =>
        document.querySelector("#title")?.textContent === n &&
        (await window.app.document()).objects["saved-picture"]?.src,
      pictureName,
      { timeout: 10_000 },
    );
    expect(
      (await opened.jsonValue()) === src,
      "The picture of the saved project came back changed.",
    );
    await page.evaluate(() => window.app.project("close-tab"));
    await page.waitForFunction(
      (n) => document.querySelector("#title")?.textContent === n,
      name,
      { timeout: 5_000 },
    );
    rmSync(pictured, { force: true });
    await app.evaluate(({ dialog }, chosen) => {
      dialog.showSaveDialog = async () => ({
        canceled: false,
        filePath: chosen,
      });
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [chosen],
      });
    }, file);
  }

  // A project of xTool Studio dropped onto the window opens in a tab of its own,
  // named after its file, with a layer for each process; closing the tab goes back.
  const xsFile = file.replace(/\.promptline$/, ".xs");
  const xsName = xsFile.split(/[\\/]/).pop().replace(".xs", "");
  let xsId = 0;
  writeFileSync(
    xsFile,
    documentXs(welcomeDocument(), "Probe", 0, () => {
      xsId += 1;
      return `probe-${xsId}`;
    }).bytes,
  );
  const xsTabs = await page.$$eval(
    "#doc-tabs [data-tab]",
    (tabs) => tabs.length,
  );
  // The chat of the project, which shows again as its tab does, from the entries that
  // the window kept of it and those that came since.
  const chatShown = () =>
    page.$eval("#messages", (list) =>
      [...list.children].map((row) => row.textContent).join("\n"),
    );
  const chatBefore = await chatShown();
  /** Drops a file of the disk onto the canvas, as one dragged from the Explorer. */
  const dropFile = async (chosen) => {
    await page.evaluate(() => {
      const input = document.createElement("input");
      input.type = "file";
      input.id = "xs-drop";
      input.hidden = true;
      document.body.append(input);
    });
    // A file chosen by Playwright lies on the disk, as one dragged from the Explorer.
    await page.setInputFiles("#xs-drop", chosen);
    await page.evaluate(() => {
      const input = document.querySelector("#xs-drop");
      const transfer = new DataTransfer();
      transfer.items.add(input.files[0]);
      input.remove();
      document.querySelector("#canvas").dispatchEvent(
        new DragEvent("drop", {
          dataTransfer: transfer,
          bubbles: true,
          cancelable: true,
        }),
      );
    });
  };
  await dropFile(xsFile);
  await page.waitForFunction(
    ([n, count]) =>
      document.querySelector("#title")?.textContent === n &&
      document.querySelectorAll("#doc-tabs [data-tab]").length === count + 1,
    [xsName, xsTabs],
    { timeout: 5_000 },
  );
  const xsLayers = await page.$$eval("#layers .layer .name", (names) =>
    names.map((each) => each.textContent).join(),
  );
  expect(
    xsLayers.length > 0 &&
      Number(await page.$eval("#canvas", (canvas) => canvas.dataset.objects)) >
        0,
    `The project of xTool Studio opened with the layers "${xsLayers}".`,
  );
  await page.evaluate(() => window.app.project("close-tab"));
  await page.waitForFunction(
    ([n, count]) =>
      document.querySelector("#title")?.textContent === n &&
      document.querySelectorAll("#doc-tabs [data-tab]").length === count &&
      document.querySelectorAll("#layers .layer").length === 2,
    [name, xsTabs],
    { timeout: 5_000 },
  );
  await page
    .waitForFunction(
      (before) =>
        [...document.querySelector("#messages").children]
          .map((row) => row.textContent)
          .join("\n") === before,
      chatBefore,
      { timeout: 5_000 },
    )
    .catch(() => {});
  const chatAfter = await chatShown();
  expect(
    chatBefore.length > 0 && chatAfter === chatBefore,
    `The chat of the project showed again with its tab: ${chatAfter.length} characters, ${chatBefore.length} before.`,
  );
  // A project of xTool Creative Space, the older app of xTool, opens the same way,
  // with a layer for each process and the values of the laser of each object.
  const xcsFile = file.replace(/\.promptline$/, " alt.xcs");
  const xcsName = xcsFile.split(/[\\/]/).pop().replace(".xcs", "");
  writeFileSync(xcsFile, xcsProject());
  await dropFile(xcsFile);
  await page.waitForFunction(
    ([n, count]) =>
      document.querySelector("#title")?.textContent === n &&
      document.querySelectorAll("#doc-tabs [data-tab]").length === count + 1,
    [xcsName, xsTabs],
    { timeout: 5_000 },
  );
  const xcsOpened = await page.evaluate(() => window.app.document());
  const xcsLayers = xcsOpened.layers.map((layer) => [
    layer.process,
    layer.laser?.power,
    layer.laser?.speed,
    layer.objects.length,
  ]);
  expect(
    JSON.stringify(xcsLayers) === JSON.stringify(XCS_LAYERS) &&
      Object.keys(xcsOpened.objects).length === 3,
    `The project of xTool Creative Space opened with the layers ${JSON.stringify(xcsLayers)}.`,
  );
  await page.evaluate(() => window.app.project("close-tab"));
  await page.waitForFunction(
    ([n, count]) =>
      document.querySelector("#title")?.textContent === n &&
      document.querySelectorAll("#doc-tabs [data-tab]").length === count &&
      document.querySelectorAll("#layers .layer").length === 2,
    [name, xsTabs],
    { timeout: 5_000 },
  );

  // Export as SVG writes the file for xTool Studio in mm, text as paths; the project
  // keeps its own file.
  const svgFile = file.replace(/\.promptline$/, ".svg");
  await app.evaluate(({ dialog }, chosen) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: chosen });
  }, svgFile);
  await page.evaluate(() => window.app.project("export"));
  const svg = await app.evaluate(
    (_electron, path) =>
      process.getBuiltinModule("node:fs").readFileSync(path, "utf8"),
    svgFile,
  );
  expect(
    svg.includes('width="615mm" height="320mm"') &&
      svg.includes('data-process="cut"'),
    "The exported SVG lacks its size in mm or its layers.",
  );
  expect(
    (await title()) === name,
    `The export changed the title to "${await title()}".`,
  );
  // The same export with a name that ends in .dxf writes DXF for laser software.
  const dxfFile = file.replace(/\.promptline$/, ".dxf");
  await app.evaluate(({ dialog }, chosen) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: chosen });
  }, dxfFile);
  await page.evaluate(() => window.app.project("export"));
  const dxf = await app.evaluate(
    (_electron, path) =>
      process.getBuiltinModule("node:fs").readFileSync(path, "utf8"),
    dxfFile,
  );
  expect(
    dxf.includes("AC1009") && dxf.includes("POLYLINE"),
    "The exported DXF lacks its version or its polylines.",
  );
  // A kerf on the layer that cuts, typed in its row: the export asks the window to
  // move the cut outlines outwards, so that the SVG differs, and undo takes it back. A
  // wheel of many points, whose outline a worker makes, keeps its hole, though it runs
  // the same way round, and its tabs, and the bore that is a shape of its own shrinks.
  await page.evaluate(() => {
    const round = (radius) =>
      `M${Array.from({ length: 400 }, (_, at) => {
        const angle = (at * Math.PI) / 200;
        return `${(radius * Math.cos(angle)).toFixed(3)} ${(radius * Math.sin(angle)).toFixed(3)}`;
      }).join("L")}Z`;
    const shape = {
      style: { fill: null, stroke: "#ff0000", strokeWidth: 0.1 },
      process: "cut",
    };
    return window.app.edit("Add a wheel", [
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: {
          ...shape,
          id: "kerf-wheel",
          name: "Wheel",
          kind: "path",
          transform: [1, 0, 0, 1, 590, 295],
          d: `${round(20)}${round(6)}`,
          tabs: { count: 3, width: 1 },
        },
      },
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: {
          ...shape,
          id: "kerf-bore",
          name: "Bore",
          kind: "ellipse",
          transform: [1, 0, 0, 1, 603, 295],
          radiusX: 2,
          radiusY: 2,
        },
      },
    ]);
  });
  await page.click('[data-panel="layers"]');
  await page.fill(
    '#layers .layer[data-layer="layer-1"] input[name="kerf"]',
    "0,5",
  );
  await page.press(
    '#layers .layer[data-layer="layer-1"] input[name="kerf"]',
    "Enter",
  );
  await page.waitForFunction(
    () =>
      document.querySelector(
        '#layers .layer[data-layer="layer-1"] input[name="kerf"]',
      )?.value === "0.5",
    null,
    { timeout: 5_000 },
  );
  const kerfFile = file.replace(/\.promptline$/, "-kerf.svg");
  await app.evaluate(({ dialog }, chosen) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: chosen });
  }, kerfFile);
  await page.evaluate(() => window.app.project("export"));
  const kerfed = await app.evaluate(
    (_electron, path) =>
      process.getBuiltinModule("node:fs").readFileSync(path, "utf8"),
    kerfFile,
  );
  expect(
    kerfed !== svg && kerfed.includes('data-process="cut"'),
    "The kerf of the layer that cuts didn't change the exported SVG.",
  );
  const pathOf = (id) =>
    new RegExp(`<path id="${id}"[^>]* d="([^"]*)"`).exec(kerfed)?.[1] ?? "";
  const wheelLines = (pathOf("kerf-wheel").match(/M/g) ?? []).length;
  expect(
    wheelLines === 6,
    `The wheel has ${wheelLines} lines between its tabs once its kerf is made up for, not 3 round it and 3 round its hole.`,
  );
  const boreAcross = (pathOf("kerf-bore").match(/-?[\d.]+ -?[\d.]+/g) ?? [])
    .map((pair) => Number(pair.split(" ")[0]))
    .reduce(
      ([least, most], x) => [Math.min(least, x), Math.max(most, x)],
      [Infinity, -Infinity],
    );
  expect(
    Math.abs(boreAcross[1] - boreAcross[0] - 3.5) < 0.05,
    `The bore of 4 mm is cut along a line of ${boreAcross[1] - boreAcross[0]} mm for a kerf of 0.5 mm, not 3.5.`,
  );
  const kerfStep = await page.evaluate(() => window.app.undo());
  expect(
    kerfStep === "Set the kerf of Cut to 0.5 mm",
    `The kerf was the step "${kerfStep}".`,
  );
  const wheelStep = await page.evaluate(() => window.app.undo());
  expect(wheelStep === "Add a wheel", `The wheel was the step "${wheelStep}".`);
  // With a name that ends in .png, the window draws the artboard at 300 dpi.
  const exportedPng = file.replace(/\.promptline$/, ".png");
  await app.evaluate(({ dialog }, chosen) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: chosen });
  }, exportedPng);
  await page.evaluate(() => window.app.project("export"));
  const png = await app.evaluate((_electron, path) => {
    const bytes = process.getBuiltinModule("node:fs").readFileSync(path);
    return {
      signature: bytes.subarray(1, 4).toString("latin1"),
      width: bytes.readUInt32BE(16),
      height: bytes.readUInt32BE(20),
    };
  }, exportedPng);
  expect(
    png.signature === "PNG" && png.width === 7264 && png.height === 3780,
    `The exported PNG is ${JSON.stringify(png)} rather than 7264 × 3780 pixels.`,
  );
  // A worker with CanvasKit of its own drew it, byte for byte as the page would
  // (test/rasterer.test.ts), while the window stayed to be used.
  expect(
    page.workers().some((worker) => worker.url().endsWith("/raster.js")),
    `The PNG came from no worker: ${page.workers().map((worker) => worker.url())}.`,
  );
  // Import brings the exported shapes back onto a layer of their own, named after the
  // file, as one step that undo takes back.
  await app.evaluate(({ dialog }, chosen) => {
    dialog.showOpenDialog = async () => ({
      canceled: false,
      filePaths: [chosen],
    });
  }, svgFile);
  // As many shapes as the canvas draws, which has no text to leave out.
  const drawnShapes = await page.evaluate(
    () => document.querySelector("#canvas").dataset.objects,
  );
  const exported = path.basename(svgFile, ".svg");
  /** How many shapes the layers have that an import named after its file. */
  const shapesCome = (name) =>
    page.evaluate(async (end) => {
      const { layers } = await window.app.document();
      return layers
        .filter(
          (layer) => layer.name === end || layer.name.endsWith(`(${end})`),
        )
        .reduce((sum, layer) => sum + layer.objects.length, 0);
    }, name);
  await page.evaluate(() => window.app.project("import"));
  await page.waitForFunction(
    (layer) =>
      document
        .querySelector("#layers .layer .name")
        ?.textContent.includes(layer),
    exported,
    { timeout: 5_000 },
  );
  const imported = await shapesCome(exported);
  expect(
    imported === Number(drawnShapes),
    `The import brought ${imported} shapes, not ${drawnShapes}.`,
  );
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    () => document.querySelectorAll("#layers .layer").length === 2,
    null,
    { timeout: 5_000 },
  );
  // The DXF of the export comes back too: a polyline for each outline, the letters
  // of the title among them.
  await app.evaluate(({ dialog }, chosen) => {
    dialog.showOpenDialog = async () => ({
      canceled: false,
      filePaths: [chosen],
    });
  }, dxfFile);
  await page.evaluate(() => window.app.project("import"));
  await page.waitForFunction(
    () => document.querySelectorAll("#layers .layer").length > 2,
    null,
    { timeout: 5_000 },
  );
  const fromDxf = await shapesCome(exported);
  expect(
    fromDxf >= Number(drawnShapes),
    `The import of the DXF brought ${fromDxf} shapes, fewer than ${drawnShapes}.`,
  );
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    () => document.querySelectorAll("#layers .layer").length === 2,
    null,
    { timeout: 5_000 },
  );
  // A PNG comes in as a picture on a layer of raster engraving, which CanvasKit
  // decodes and the canvas draws.
  const pngFile = file.replace(/\.promptline$/, ".png");
  await app.evaluate(({ dialog }, chosen) => {
    process
      .getBuiltinModule("node:fs")
      .writeFileSync(
        chosen,
        Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
          "base64",
        ),
      );
    dialog.showOpenDialog = async () => ({
      canceled: false,
      filePaths: [chosen],
    });
  }, pngFile);
  await page.evaluate(() => window.app.project("import"));
  await page.waitForFunction(
    (n) =>
      document.querySelector("#canvas").dataset.objects ===
        String(Number(n) + 1) &&
      document.querySelectorAll("#layers .layer").length === 3,
    drawnShapes,
    { timeout: 5_000 },
  );
}

/**
 * A picture of the project: engraved, cropped, traced in colours, and in layers.
 */
export async function projectPictureSteps(page) {
  // Selected, the picture is engraved off the page, by the worker of the pictures with
  // CanvasKit of its own: Atkinson's dots at 10 per mm, which undo takes back to the
  // picture as it came.
  await page.click('[data-panel="layers"]');
  await page.click('#layers .node[data-object="image-1"] .name');
  await page.click('[data-panel="inspector"]');
  await page.selectOption(
    '#panel-inspector select[name="raster-mode"]',
    "atkinson",
  );
  await page.waitForSelector(
    '#panel-inspector [data-act="raster:atkinson"][selected]',
    { state: "attached", timeout: 5_000 },
  );
  expect(
    page
      .workers()
      .some((worker) => worker.url().endsWith("/picture-worker.js")),
    `The dots came from no worker: ${page.workers().map((worker) => worker.url())}.`,
  );
  await page.evaluate(() => window.app.undo());
  await page.waitForSelector(
    '#panel-inspector [data-act="raster:none"][selected]',
    { state: "attached", timeout: 5_000 },
  );
  // Crop starts the framing of a part, which Escape ends without a step.
  await page.click('#panel-inspector [data-act="crop"]');
  await page.waitForFunction(
    () => document.querySelector("#canvas").dataset.cropping === "image-1",
    null,
    { timeout: 5_000 },
  );
  await page.keyboard.press("Escape");
  await page.waitForFunction(
    () => document.querySelector("#canvas").dataset.cropping === undefined,
    null,
    { timeout: 5_000 },
  );
  // Traced in colours by the page: the sheet shows the green of the picture over white,
  // and its button lays that one drawing above it, which undo takes back.
  const pictured = await page.evaluate(
    () => document.querySelector("#canvas").dataset.objects,
  );
  await page.click('#panel-inspector [data-act="trace:colors"]');
  await page.waitForFunction(
    () =>
      document.querySelectorAll("#vector-sheet[open] .vector-swatches li")
        .length === 1,
    null,
    { timeout: 10_000 },
  );
  await page.click('#vector-form [type="submit"]');
  await page.waitForFunction(
    (n) =>
      document.querySelector("#canvas").dataset.objects ===
      String(Number(n) + 1),
    pictured,
    { timeout: 10_000 },
  );
  const tracedColors = await page.evaluate(() => window.app.undo());
  expect(
    tracedColors.startsWith("Trace ") && tracedColors.endsWith(" in colours"),
    `Tracing in colours made "${tracedColors}".`,
  );
  // A layered picture: the sheet shows the sheets stacked, and makes two of them, each a
  // cut outline, the lower one with its number, which the top one would show, side by
  // side below the picture, as one step that undo takes back.
  await page.click('[data-panel="layers"]');
  await page.click('#layers .node[data-object="image-1"] .name');
  await page.click('[data-panel="inspector"]');
  await page.click('#panel-inspector [data-act="layered"]');
  await page.waitForSelector(
    "#layered-sheet[open] .layered-preview svg.stacked-sheets",
    { timeout: 10_000 },
  );
  await page.selectOption('#layered-form select[name="count"]', "2");
  await page.waitForFunction(
    () =>
      document.querySelectorAll("#layered-sheet .stacked-sheets path")
        .length === 4,
    null,
    { timeout: 10_000 },
  );
  await page.click('#layered-form button[type="submit"]');
  await page.waitForFunction(
    (n) =>
      document.querySelector("#canvas").dataset.objects ===
      String(Number(n) + 3),
    pictured,
    { timeout: 10_000 },
  );
  const layered = await page.evaluate(() => window.app.undo());
  expect(
    layered.startsWith("Make a layered picture of "),
    `The layered picture made "${layered}".`,
  );
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    () => document.querySelectorAll("#layers .layer").length === 2,
    null,
    { timeout: 5_000 },
  );
}

/**
 * The menus of the canvas and of the tools with what they add, the clipboard, the selection rectangle and the pen.
 */
export async function canvasMenuSteps(page, app) {
  const box = await page.locator("#canvas").boundingBox();
  const mod = await controlKey(page);
  // A right click on the canvas beside the artboard opens the menu of the canvas,
  // natively, which the main process records here instead of showing; its Select All
  // selects every object, Ctrl+D duplicates them as one step, and undo takes it back.
  await recordMenus(app);
  await page.click('[data-panel="layers"]');
  const counts = () =>
    page.$$eval("#layers .layer .count", (cells) =>
      cells.map((cell) => Number(cell.textContent)),
    );
  const start = await counts();
  const total = start.reduce((sum, count) => sum + count, 0);
  await page.mouse.click(box.x + box.width / 2, box.y + 86, {
    button: "right",
  });
  // The menu reaches the main process over IPC, a moment after the click.
  let labels = [];
  for (let tries = 0; tries < 50 && labels.length === 0; tries += 1) {
    await page.waitForTimeout(100);
    labels = await app.evaluate(() =>
      (globalThis.recordedMenus.at(-1) ?? []).map((item) => item.label ?? "—"),
    );
  }
  expect(
    labels.includes("Select All") && labels.includes("Show the Grid"),
    `The context menu of the canvas shows ${labels.join(", ")}.`,
  );
  // Its Box with Finger Joints opens the sheet, whose Make adds the five panels of
  // an open box as one step, which undo takes back.
  await app.evaluate(() =>
    globalThis.recordedMenus
      .at(-1)
      .find((item) => item.label === "Box with Finger Joints…")
      .click(),
  );
  await page.waitForSelector("#box-sheet[open]");
  await page.fill('#box-form input[name="width"]', "60");
  // While the sheet is open, the canvas shows the box that it makes, beside the sheet,
  // which stands at the right; Escape takes the preview away with the sheet.
  const previewing = () =>
    page.waitForFunction(
      () => document.querySelector("#canvas").dataset.previewing === "true",
      null,
      { timeout: 5_000 },
    );
  await previewing();
  const boxSheetAt = await page.locator("#box-sheet").boundingBox();
  const innerWide = await page.evaluate(() => innerWidth);
  expect(
    boxSheetAt.x > innerWide / 2,
    `The sheet of the box stands at ${boxSheetAt.x} of ${innerWide}, over the canvas.`,
  );
  await page.keyboard.press("Escape");
  await page.waitForFunction(
    () => document.querySelector("#canvas").dataset.previewing === undefined,
    null,
    { timeout: 5_000 },
  );
  await app.evaluate(() =>
    globalThis.recordedMenus
      .at(-1)
      .find((item) => item.label === "Box with Finger Joints…")
      .click(),
  );
  await page.waitForSelector("#box-sheet[open]");
  await page.fill('#box-form input[name="width"]', "60");
  await previewing();
  await page.click('#box-form button[type="submit"]');
  await page.waitForSelector("#box-sheet[open]", { state: "detached" });
  await layersList(page, total + 5);
  // The box keeps its numbers: selected, the inspector shows them, a new height draws
  // the panels again, and the button Lid adds a sixth panel.
  await page.click('[data-panel="inspector"]');
  await page.waitForFunction(
    () =>
      document.querySelector("#panel-inspector .inspect-head span")
        ?.textContent === "Box with finger joints",
    null,
    { timeout: 5_000 },
  );
  const boxHeight = '#panel-inspector input[name="boxHeight"]';
  await page.fill(boxHeight, "45");
  await page.press(boxHeight, "Enter");
  await page.waitForFunction(
    (selector) => document.querySelector(selector)?.value === "45",
    boxHeight,
    { timeout: 5_000 },
  );
  await page.click('#panel-inspector [data-act="box:lid"]');
  await layersList(page, total + 6);
  await page.evaluate(() => window.app.undo());
  await page.evaluate(() => window.app.undo());
  await page.evaluate(() => window.app.undo());
  // The + of the tools adds a folding box from its sheet: its outline to cut and its
  // folds to score, as a group whose numbers the inspector shows and changes, each
  // a step that undo takes back.
  await page.click('[data-command="add"]');
  await page.click('#add-menu [data-add="folding-box"]');
  await page.waitForSelector("#folding-sheet[open]");
  await page.fill('#folding-form input[name="length"]', "70");
  await page.click('#folding-form button[type="submit"]');
  await page.waitForSelector("#folding-sheet[open]", { state: "detached" });
  const folded = async () =>
    page.evaluate(async () => {
      const document = await window.app.document();
      const group = Object.values(document.groups ?? {}).find(
        (each) => each.folding !== undefined,
      );
      return {
        folding: group?.folding,
        layers: Object.values(document.objects)
          .filter((object) => group && object.group === group.id)
          .map(
            (object) =>
              document.layers.find((layer) => layer.objects.includes(object.id))
                ?.process,
          ),
      };
    });
  let made = await folded();
  expect(
    made.folding?.kind === "box" &&
      made.folding.length === 70 &&
      made.layers.join() === "cut,score",
    `The folding box made ${JSON.stringify(made)}.`,
  );
  await page.waitForFunction(
    () =>
      document.querySelector("#panel-inspector .inspect-head span")
        ?.textContent === "Folding box",
    null,
    { timeout: 5_000 },
  );
  const foldHeight = '#panel-inspector input[name="foldHeight"]';
  await page.fill(foldHeight, "90");
  await page.press(foldHeight, "Enter");
  await page.waitForFunction(
    (selector) => document.querySelector(selector)?.value === "90",
    foldHeight,
    { timeout: 5_000 },
  );
  made = await folded();
  expect(
    made.folding?.height === 90,
    `The folding box kept ${JSON.stringify(made.folding)}.`,
  );
  await page.evaluate(() => window.app.undo());
  await page.evaluate(() => window.app.undo());
  for (let tries = 0; tries < 50 && made.folding; tries += 1) {
    await page.waitForTimeout(100);
    made = await folded();
  }
  expect(!made.folding, "Undo left the folding box.");
  // Its Living Hinge puts the slits of a hinge where the pointer is, as one object;
  // undo takes it back.
  const menusBefore = await app.evaluate(() => globalThis.recordedMenus.length);
  await page.mouse.click(box.x + box.width / 2, box.y + 86, {
    button: "right",
  });
  for (
    let tries = 0;
    tries < 50 &&
    (await app.evaluate(() => globalThis.recordedMenus.length)) === menusBefore;
    tries += 1
  ) {
    await page.waitForTimeout(100);
  }
  await app.evaluate(() =>
    globalThis.recordedMenus
      .at(-1)
      .find((item) => item.label === "Living Hinge")
      .click(),
  );
  await layersList(page, total + 1);
  await page.evaluate(() => window.app.undo());
  await layersList(page, total);
  // The jigsaw puzzle of the + menu fills an area with pieces as one object on a layer
  // that cuts, whose columns the inspector changes; undo takes both back.
  await page.click('#tools [data-command="add"]');
  await page.click('#add-menu [data-add="puzzle"]');
  await layersList(page, total + 1);
  await page.click('[data-panel="inspector"]');
  await page.fill('input[name="columns"]', "5");
  await page.press('input[name="columns"]', "Enter");
  await page.waitForFunction(
    () =>
      document.querySelector('#panel-inspector input[name="columns"]')
        ?.value === "5" &&
      document.querySelector("#panel-inspector .inspect-head span")
        ?.textContent === "Jigsaw puzzle",
    null,
    { timeout: 5_000 },
  );
  const puzzled = await page.evaluate(async () => {
    const document = await window.app.document();
    const puzzle = Object.values(document.objects).find(
      (object) => object.generator?.type === "puzzle",
    );
    const layer = document.layers.find((each) =>
      each.objects.includes(puzzle?.id),
    );
    return { columns: puzzle?.generator.columns, process: layer?.process };
  });
  expect(
    puzzled.columns === 5 && puzzled.process === "cut",
    `The puzzle is ${JSON.stringify(puzzled)}`,
  );
  await page.evaluate(() => window.app.undo());
  await page.evaluate(() => window.app.undo());
  await layersList(page, total);
  const menusSoFar = await app.evaluate(() => globalThis.recordedMenus.length);
  await page.mouse.click(box.x + box.width / 2, box.y + 86, {
    button: "right",
  });
  await until(
    () =>
      app.evaluate(
        (_electron, before) => globalThis.recordedMenus.length > before,
        menusSoFar,
      ),
    5_000,
    "the menu of the canvas",
  );
  await app.evaluate(() =>
    globalThis.recordedMenus
      .at(-1)
      .find((item) => item.label === "Select All")
      .click(),
  );
  await page.waitForFunction(
    (n) =>
      (document.querySelector("#canvas")?.dataset.selected ?? "")
        .split(" ")
        .filter(Boolean).length === n,
    total,
    { timeout: 5_000 },
  );
  await page.keyboard.press(`${mod}+d`);
  await layersList(page, 2 * total);
  await page.keyboard.press(`${mod}+z`);
  await layersList(page, total);
  // Held, the second copy comes before the drawing has the first: neither is lost, and
  // each is a step of its own.
  await page.keyboard.press(`${mod}+a`);
  await page.evaluate((mac) => {
    for (let time = 0; time < 2; time += 1) {
      document.querySelector("#canvas").dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "d",
          code: "KeyD",
          ctrlKey: !mac,
          metaKey: mac,
          bubbles: true,
          cancelable: true,
        }),
      );
    }
  }, mod === "Meta");
  await layersList(page, 3 * total);
  await page.keyboard.press(`${mod}+z`);
  await layersList(page, 2 * total);
  await page.keyboard.press(`${mod}+z`);
  await layersList(page, total);
  // What another program copied, the SVG of a rectangle on the clipboard of the
  // system, pastes as a shape of its own; undo takes it back. The text that the
  // clipboard held before comes back afterwards.
  const clipboardBefore = await app.evaluate(({ clipboard }) =>
    clipboard.readText(),
  );
  await app.evaluate(({ clipboard }) =>
    clipboard.writeText(
      '<svg xmlns="http://www.w3.org/2000/svg" width="20mm" height="10mm" viewBox="0 0 20 10"><rect x="1" y="2" width="5" height="4"/></svg>',
    ),
  );
  await page.keyboard.press(`${mod}+v`);
  await layersList(page, total + 1);
  await page.keyboard.press(`${mod}+z`);
  await layersList(page, total);
  await app.evaluate(
    ({ clipboard }, text) => clipboard.writeText(text),
    clipboardBefore,
  );

  // Two drawings copied in a file manager paste one after the other, as a drop brings
  // them in; undo takes each back. The clipboard of the system is left out of it.
  const copiedFiles = ["Copied lid.svg", "Copied base.svg"].map((name) =>
    path.join(runTemp, name),
  );
  for (const file of copiedFiles) {
    writeFileSync(
      file,
      '<svg xmlns="http://www.w3.org/2000/svg" width="20mm" height="10mm" viewBox="0 0 20 10"><rect x="1" y="2" width="5" height="4"/></svg>',
    );
  }
  await app.evaluate(
    ({ clipboard }, list) => {
      globalThis.readClipboardBefore = clipboard.read;
      clipboard.read = async () => [
        { types: ["text/uri-list"], getType: async () => new Blob([list]) },
      ];
    },
    copiedFiles.map((file) => pathToFileURL(file).href).join("\r\n"),
  );
  const layerNames = () =>
    page.$$eval("#layers .layer .name", (names) =>
      names.map((each) => each.textContent),
    );
  const layersBefore = await layerNames();
  await page.keyboard.press(`${mod}+v`);
  await page.waitForFunction(
    (count) =>
      document.querySelectorAll("#layers .layer .name").length === count,
    layersBefore.length + copiedFiles.length,
    { timeout: 10_000 },
  );
  const layersPasted = (await layerNames()).filter(
    (name) => !layersBefore.includes(name),
  );
  expect(
    layersPasted.sort().join() === "Copied base,Copied lid",
    `Files copied in a file manager pasted as ${layersPasted.join()}`,
  );
  for (let left = copiedFiles.length - 1; left >= 0; left -= 1) {
    await page.keyboard.press(`${mod}+z`);
    await page.waitForFunction(
      (count) =>
        document.querySelectorAll("#layers .layer .name").length === count,
      layersBefore.length + left,
      { timeout: 5_000 },
    );
  }
  await app.evaluate(({ clipboard }) => {
    clipboard.read = globalThis.readClipboardBefore;
  });

  // A drag on the empty canvas draws the selection rectangle, which selects what it
  // touches: across the whole artboard, every object.
  await page.keyboard.press("Escape");
  // The first point from the left, half way down, where the canvas itself is, beside
  // the toolbar and left of the artboard.
  const marqueeStart = await page.evaluate(
    ({ x, y, width }) => {
      const canvas = document.querySelector("#canvas");
      for (let at = x + 2; at < x + width / 2; at += 4) {
        if (document.elementFromPoint(at, y) === canvas) {
          return at + 4;
        }
      }
      return x + 40;
    },
    {
      x: box.x,
      y: box.y + box.height / 2,
      width: box.width,
    },
  );
  // Up and right over the top half, then with Shift down and right over the rest.
  const marqueeMiddle = box.y + box.height / 2;
  await page.mouse.move(marqueeStart, marqueeMiddle);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 5, box.y + 5, { steps: 8 });
  await page.mouse.up();
  await page.keyboard.down("Shift");
  await page.mouse.move(marqueeStart, marqueeMiddle);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 5, box.y + box.height - 5, {
    steps: 8,
  });
  await page.mouse.up();
  await page.keyboard.up("Shift");
  await page.waitForFunction(
    (n) =>
      (document.querySelector("#canvas")?.dataset.selected ?? "")
        .split(" ")
        .filter(Boolean).length === n,
    total,
    { timeout: 5_000 },
  );
  await page.keyboard.press("Escape");

  // The pen: two clicks and a drag set two corners and a smooth point, Enter ends the
  // path as one step on the top layer, and the canvas draws it.
  await page.keyboard.press("p");
  const penCount = async () =>
    Number(await page.textContent("#layers .layer .count"));
  const beforePen = await penCount();
  const shapesBeforePen = Number(
    await page.evaluate(
      () => document.querySelector("#canvas").dataset.objects,
    ),
  );
  await page.mouse.click(box.x + box.width * 0.25, box.y + box.height * 0.3);
  await page.mouse.click(box.x + box.width * 0.35, box.y + box.height * 0.3);
  await page.mouse.move(box.x + box.width * 0.35, box.y + box.height * 0.45);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.5, {
    steps: 4,
  });
  await page.mouse.up();
  await page.keyboard.press("Enter");
  await page.waitForFunction(
    (n) =>
      Number(document.querySelector("#layers .layer .count")?.textContent) ===
      n,
    beforePen + 1,
    { timeout: 5_000 },
  );
  const shapesAfterPen = Number(
    await page.evaluate(
      () => document.querySelector("#canvas").dataset.objects,
    ),
  );
  expect(
    shapesAfterPen === shapesBeforePen + 1,
    `The canvas drew ${shapesAfterPen} shapes after the path of the pen, not ${shapesBeforePen + 1}.`,
  );
  await page.keyboard.press("v");
}

/**
 * The project of projectSteps saved once more, and its file gone.
 */
export async function projectCloseSteps(page, app) {
  const file = await projectFile(app);
  const name = projectName(file);
  // Saved, the app closes without asking about changes; then the file goes.
  await page.evaluate(() => window.app.project("save"));
  await page.waitForFunction(
    (n) => document.querySelector("#title")?.textContent === n,
    name,
    { timeout: 5_000 },
  );
  await app.evaluate(
    (_electron, saved) => process.getBuiltinModule("node:fs").rmSync(saved),
    file,
  );
}

/**
 * A double click on a project, as the system gives it to the app. A second start of
 * the app with the project on its command line, as Windows and Linux make, hands it to
 * the app that runs and ends at once; the app opens it in a tab of its own. macOS hands
 * a project over by the event open-file. The installed app of macOS names the type of
 * the file in its Info.plist, so that Finder opens a project with it.
 */
export async function givenFilesSteps(page, app) {
  const folder = mkdtempSync(path.join(tmpdir(), "promptline-e2e-given-"));
  try {
    for (const name of ["Doppelklick", "Finder"]) {
      writeFileSync(
        path.join(folder, `${name}.promptline`),
        packProject(welcomeDocument(), "0.0.0", { session: null, entries: [] }),
      );
    }
    const started = await app.evaluate(({ app }) => ({
      program: process.execPath,
      folder: app.getAppPath(),
      packaged: app.isPackaged,
      data: app.getPath("userData"),
      resources: process.resourcesPath,
    }));
    const shown = (name) =>
      page.waitForFunction(
        (name) =>
          document.querySelector("#doc-tabs [aria-selected=true] .doc-name")
            ?.textContent === name,
        name,
        { timeout: 30_000 },
      );
    // The second start, in the folder of the project, which it names by its name alone.
    const second = spawn(
      started.program,
      [...(started.packaged ? [] : [started.folder]), "Doppelklick.promptline"],
      {
        cwd: folder,
        env: { ...process.env, PROMPTLINE_USER_DATA: started.data },
        stdio: "ignore",
      },
    );
    const ended = await new Promise((resolve) => {
      const timer = setTimeout(() => resolve("still running"), 30_000);
      second.on("exit", (code) => {
        clearTimeout(timer);
        resolve(code);
      });
    });
    if (ended === "still running") {
      if (process.platform === "win32") {
        execFileSync("taskkill", ["/pid", String(second.pid), "/T", "/F"]);
      } else {
        second.kill("SIGKILL");
      }
    }
    expect(
      ended === 0,
      `The second start of the app, with a project to open, ended with ${ended}.`,
    );
    await shown("Doppelklick");
    // macOS gives a project to the app that runs by an event.
    await app.evaluate(
      ({ app }, file) => app.emit("open-file", { preventDefault() {} }, file),
      path.join(folder, "Finder.promptline"),
    );
    await shown("Finder");
    if (started.packaged && process.platform === "darwin") {
      const info = readFileSync(
        path.join(started.resources, "..", "Info.plist"),
        "utf8",
      );
      expect(
        /CFBundleDocumentTypes[\s\S]*<string>promptline<\/string>/.test(info),
        "The installed app names no files .promptline in its Info.plist.",
      );
    }
    // Both tabs go again.
    await page.evaluate(async () => {
      for (const tab of document.querySelectorAll("#doc-tabs [data-tab]")) {
        const name = tab.querySelector(".doc-name")?.textContent;
        if (name === "Doppelklick" || name === "Finder") {
          await window.app.closeTab(Number(tab.dataset.tab));
        }
      }
    });
    await page.waitForFunction(
      () =>
        ![...document.querySelectorAll("#doc-tabs .doc-name")].some(
          (each) =>
            each.textContent === "Doppelklick" || each.textContent === "Finder",
        ),
      null,
      { timeout: 10_000 },
    );
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}
