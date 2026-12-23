// The files of others in the walk: PDF, SVG, xTool Studio's and WebP. test/e2e.mjs
// walks them.

import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  callTool,
  coloursAt,
  connected,
  dropFile,
  expect,
  mcpClient,
  menuCommand,
  noisePng,
} from "./e2e-help.mjs";
import { sizedPdf, textPdf, twoPagesPdf } from "./pdf-fixtures.ts";

/**
 * A drawing that fills by the rule of even and odd, as a user drops it onto the
 * window: a ball with a star and letters cut out, all its parts turning the same way.
 * It comes in on a layer of its own, and the canvas shows the star and the counters of
 * the letters as holes rather than black; undo takes it away again.
 */
export async function fillRuleSteps(page) {
  const objects = await page.$eval("#canvas", (canvas) =>
    Number(canvas.dataset.objects),
  );
  await dropFile(
    page,
    fileURLToPath(new URL("fixtures/evenodd-ball.svg", import.meta.url)),
  );
  await page.waitForFunction(
    (count) =>
      Number(document.querySelector("#canvas").dataset.objects) > count,
    objects,
    { timeout: 10_000 },
  );
  const ball = await page.evaluate(async () => {
    const shown = await window.app.document();
    const found = Object.values(shown.objects).find(
      (object) => object.name === "Probe ball",
    );
    return found && { id: found.id, artboard: shown.artboard };
  });
  expect(ball, "The ball of the dropped drawing isn't in the document.");
  const client = await mcpClient(page, "e2e-fill-rule");
  if (client) {
    const preview = await client.callTool({
      name: "render_preview",
      arguments: { ids: [ball.id] },
    });
    await client.close();
    const png = preview.content.find((each) => each.type === "image")?.data;
    expect(png, "render_preview gave no picture of the ball.");
    // The drawing measures 100 × 120 mm from the top left of the artboard.
    const { width, height } = ball.artboard;
    const [star, body, counter] = await coloursAt(page, png, [
      [50 / width, 45 / height],
      [20 / width, 65 / height],
      [35 / width, 80 / height],
    ]);
    const light = (colour) => (colour[0] + colour[1] + colour[2]) / 3;
    expect(
      light(star) > 200 && light(body) < 120 && light(counter) < 120,
      `The ball shows the star ${star}, the ball ${body} and the counter of the O ${counter}: the star should be clear.`,
    );
  }
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    (count) =>
      Number(document.querySelector("#canvas").dataset.objects) === count,
    objects,
  );
}

/**
 * Clean Up Paths, as a user goes: a square, the same square drawn the other way round
 * on top of it and a line along its top; Select All and the command leave the square
 * alone in one step, and the chat's check right after it finds no line on another.
 */
export async function cleanUpSteps(page, app) {
  const square = "M20 20 L80 20 L80 80 L20 80 Z";
  const refused = await page.evaluate(
    async (paths) => {
      const shown = await window.app.document();
      return window.app.edit("Lines twice", [
        ...Object.keys(shown.objects).map((id) => ({
          type: "remove-object",
          id,
        })),
        ...paths.map(([id, d], index) => ({
          type: "add-object",
          layer: shown.layers[0].id,
          index,
          object: {
            id,
            kind: "path",
            name: id,
            transform: [1, 0, 0, 1, 0, 0],
            style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
            process: null,
            d,
          },
        })),
      ]);
    },
    [
      ["clean-square", square],
      ["clean-copy", "M80 20 L20 20 L20 80 L80 80 Z"],
      ["clean-line", "M30 20 L70 20"],
    ],
  );
  expect(!refused, `The lines twice were refused: ${refused}.`);
  await menuCommand(app, "select-all");
  await page.waitForFunction(
    () =>
      (document.querySelector("#canvas")?.dataset.selected ?? "")
        .split(" ")
        .filter(Boolean).length === 3,
  );
  await menuCommand(app, "normalize-paths");
  await page.waitForFunction(
    () => document.querySelector("#canvas")?.dataset.objects === "1",
    null,
    { timeout: 5_000 },
  );
  const left = await page.evaluate(async () => {
    const shown = await window.app.document();
    return {
      ids: Object.keys(shown.objects),
      d: shown.objects["clean-square"]?.d,
    };
  });
  expect(
    left.ids.join() === "clean-square" &&
      left.d === "M20 20 L80 20 L80 80 L20 80 Z",
    `Clean Up Paths left ${JSON.stringify(left.ids)}, the square ${left.d}.`,
  );
  const client = await mcpClient(page, "e2e-clean-up");
  if (client) {
    const checked = await callTool(client, "normalize_paths", { check: true });
    await client.close();
    expect(
      checked.left === 0 && checked.duplicates === 0 && checked.overlaps === 0,
      `Right after Clean Up Paths, the check finds ${JSON.stringify(checked)}.`,
    );
  }
  // One step: undo brings the copy and the line back.
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    () => document.querySelector("#canvas")?.dataset.objects === "3",
  );
  await page.evaluate(async () => {
    const shown = await window.app.document();
    await window.app.edit("Clear the lines", [
      ...Object.keys(shown.objects).map((id) => ({
        type: "remove-object",
        id,
      })),
    ]);
  });
}

/** How far path data of lines and curves lies off a circle at most, at its anchors and the middles of its curves. */
function offCircle(d, cx, cy, r) {
  let off = 0;
  let from = [0, 0];
  const reach = ([x, y]) => {
    off = Math.max(off, Math.abs(Math.hypot(x - cx, y - cy) - r));
  };
  for (const [, command, rest] of d.matchAll(/([MLCZ])([^MLCZ]*)/g)) {
    const numbers = (rest.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
    if (command === "C") {
      const [ax, ay, bx, by, x, y] = numbers;
      reach([
        (from[0] + 3 * ax + 3 * bx + x) / 8,
        (from[1] + 3 * ay + 3 * by + y) / 8,
      ]);
      from = [x, y];
    } else if (command !== "Z") {
      from = [numbers[0], numbers[1]];
    }
    if (command !== "Z") {
      reach(from);
    }
  }
  return off;
}

/**
 * A picture of a circle of 24 × 24 pixels over 24 mm, as one of few pixels from the
 * web: vectorized in the chat, it comes out as a true circle of four curves, round
 * within a fifth of a mm, without a warning of steps. Then the edges of the pixels of
 * a circle as a path, as an older trace drew it: *Smooth Paths* from the context menu
 * makes a circle of them, round within a fifth of a mm, in one step, and undo brings
 * the steps back.
 */
export async function roundTraceSteps(page, app) {
  const client = await mcpClient(page, "e2e-round-trace");
  if (!client) {
    return;
  }
  const png = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 24;
    canvas.height = 24;
    const context = canvas.getContext("2d");
    const pixels = context.createImageData(24, 24);
    for (let y = 0; y < 24; y += 1) {
      for (let x = 0; x < 24; x += 1) {
        const grey = Math.hypot(x + 0.5 - 12, y + 0.5 - 12) <= 10 ? 0 : 255;
        pixels.data.set([grey, grey, grey, 255], (y * 24 + x) * 4);
      }
    }
    context.putImageData(pixels, 0, 0);
    return canvas.toDataURL("image/png");
  });
  const refused = await page.evaluate(async (src) => {
    const shown = await window.app.document();
    return window.app.edit("A picture of few pixels", [
      {
        type: "add-object",
        layer: shown.layers[0].id,
        index: 0,
        object: {
          id: "round-picture",
          kind: "image",
          name: "Muster",
          transform: [1, 0, 0, 1, 20, 20],
          style: { fill: null, stroke: null, strokeWidth: 0 },
          process: null,
          width: 24,
          height: 24,
          src,
        },
      },
    ]);
  }, png);
  expect(!refused, `The picture was refused: ${refused}.`);
  const made = await callTool(client, "vectorize_picture", {
    id: "round-picture",
    mode: "outline",
  });
  const traced = await page.evaluate(
    async (id) => (await window.app.document()).objects[id]?.d,
    made.id,
  );
  const curves = (traced?.match(/C/g) ?? []).length;
  const off = offCircle(traced ?? "", 32, 32, 10);
  expect(
    curves === 4 && off < 0.2 && made.warning === undefined,
    `The circle of few pixels came out as ${curves} curves, ${off} mm off round, ${made.warning ?? "without a warning"}: ${traced}.`,
  );
  // The edges of the pixels of the same circle, as a path.
  const corners = [];
  for (let at = 0; at < 1440; at += 1) {
    const angle = (at / 1440) * 2 * Math.PI;
    const point = [
      Math.round(100 + 10 * Math.cos(angle)),
      Math.round(100 + 10 * Math.sin(angle)),
    ];
    const last = corners.at(-1);
    if (last && last[0] === point[0] && last[1] === point[1]) {
      continue;
    }
    if (last && last[0] !== point[0] && last[1] !== point[1]) {
      corners.push([point[0], last[1]]);
    }
    corners.push(point);
  }
  corners.pop();
  const stairs = `M${corners.map(([x, y]) => `${x} ${y}`).join(" L")} Z`;
  await page.evaluate(async (d) => {
    const shown = await window.app.document();
    await window.app.edit("Clear the picture", [
      ...Object.keys(shown.objects).map((id) => ({
        type: "remove-object",
        id,
      })),
      {
        type: "add-object",
        layer: shown.layers[0].id,
        index: 0,
        object: {
          id: "round-stairs",
          kind: "path",
          name: "Probe",
          transform: [1, 0, 0, 1, 0, 0],
          style: { fill: "#000000", stroke: null, strokeWidth: 0 },
          process: null,
          d,
        },
      },
    ]);
  }, stairs);
  await menuCommand(app, "select-all");
  await page.waitForFunction(
    () =>
      document.querySelector("#canvas")?.dataset.selected === "round-stairs",
  );
  await menuCommand(app, "smooth-paths");
  await page.waitForFunction(
    async () =>
      (
        (await window.app.document()).objects["round-stairs"]?.d.match(/L/g) ??
        []
      ).length < 10,
    null,
    { timeout: 5_000 },
  );
  const smooth = await page.evaluate(
    async () => (await window.app.document()).objects["round-stairs"]?.d,
  );
  const smoothOff = offCircle(smooth ?? "", 100, 100, 10);
  expect(
    smoothOff < 0.2,
    `Smooth Paths left the steps ${smoothOff} mm off round: ${smooth}.`,
  );
  await client.close();
  await page.evaluate(() => window.app.undo());
  const back = await page.evaluate(
    async () => (await window.app.document()).objects["round-stairs"]?.d,
  );
  expect(back === stairs, "Undo didn't bring the steps back.");
  await page.evaluate(async () => {
    const shown = await window.app.document();
    await window.app.edit("Clear the steps", [
      ...Object.keys(shown.objects).map((id) => ({
        type: "remove-object",
        id,
      })),
    ]);
  });
}

/**
 * A project of xTool Creative Space, made by hand as its file of JSON: a part to cut,
 * a line to score and a picture to engrave, each with the values of its laser, as
 * xTool Creative Space writes them. With component, also a component "Propeller" of
 * two blades to cut, relative to it at 120, 10, and a model of 3D, which Promptline
 * leaves out and names.
 */
export function xcsProject(component = false) {
  const map = (value) => ({ dataType: "Map", value });
  const place = { angle: 0, scale: { x: 1, y: 1 }, skew: { x: 0, y: 0 } };
  const path = (id, dPath) => ({
    ...place,
    id,
    type: "PATH",
    offsetX: 10,
    offsetY: 10,
    dPath,
    layerTag: "#ff7f56",
    layerColor: "#ff7f56",
  });
  const setting = (type, power, speed) => ({
    processingType: type,
    data: {
      [type]: {
        materialType: "customize",
        planType: "official",
        parameter: {
          customize: { power, speed, repeat: 1, processHead: "LASER" },
          official: { power: 1, speed: 1, repeat: 1, processHead: "LASER" },
        },
      },
    },
  });
  const picture = noisePng(64, 48, 3).toString("base64");
  const blade = (id, offsetY) => ({
    ...path(id, "M0 0 L20 0 L20 6 Z"),
    offsetX: 0,
    offsetY,
  });
  const more = component
    ? [
        {
          ...place,
          id: "propeller",
          type: "COMPONENT",
          name: "Propeller",
          offsetX: 120,
          offsetY: 10,
          layerTag: "#ff7f56",
          layerColor: "#ff7f56",
          childrenJSON: [blade("blade-1", 0), blade("blade-2", 12)],
        },
        { ...place, id: "model", type: "MODEL_3D", offsetX: 0, offsetY: 0 },
      ]
    : [];
  return Buffer.from(
    JSON.stringify({
      canvasId: "c1",
      extId: "M1Ultra",
      version: "2.7.22",
      canvas: [
        {
          id: "c1",
          title: "{panel}1",
          layerData: { "#ff7f56": { name: "{Orange}", order: 1 } },
          groupData: {},
          extendInfo: { version: "2.13.129" },
          displays: [
            path("cut", "M0 0 L40 0 L40 30 L0 30 Z"),
            path("score", "M5 5 L35 25"),
            {
              ...place,
              id: "picture",
              type: "BITMAP",
              scale: { x: 0.5, y: 0.5 },
              offsetX: 60,
              offsetY: 10,
              width: 32,
              height: 24,
              base64: `data:image/png;base64,${picture}`,
            },
            ...more,
          ],
        },
      ],
      device: {
        id: "M1Ultra",
        data: map([
          [
            "c1",
            {
              mode: "LASER_PLANE",
              data: { LASER_PLANE: { material: 0 } },
              displays: map([
                ["cut", setting("VECTOR_CUTTING", 80, 8)],
                ["score", setting("VECTOR_ENGRAVING", 20, 100)],
                ["picture", setting("BITMAP_ENGRAVING", 30, 200)],
                ...(component
                  ? [["propeller", setting("VECTOR_CUTTING", 80, 8)]]
                  : []),
              ]),
            },
          ],
        ]),
      },
    }),
  );
}

/** The process, power, speed and number of objects of each layer of xcsProject. */
export const XCS_LAYERS = [
  ["cut", 80, 8, 1],
  ["score", 20, 100, 1],
  ["engrave-raster", 30, 200, 1],
];

/** The same of xcsProject with its component, whose blades go onto the layer that cuts. */
const XCS_COMPONENT_LAYERS = [
  ["cut", 80, 8, 3],
  ["score", 20, 100, 1],
  ["engrave-raster", 30, 200, 1],
];

/**
 * A PDF as the user brings it: dropped onto the canvas, it comes in true to size on a
 * layer of its colour, which one undo takes back. Sent with a message of the chat,
 * import_pdf, as the agent calls it over MCP, places it true to size, each further
 * page on a plate of its own, and names the text that has no outlines.
 */
export async function pdfSteps(page, app) {
  const folder = mkdtempSync(path.join(tmpdir(), "promptline-e2e-pdf-"));
  const sign = path.join(folder, "Schild.pdf");
  writeFileSync(sign, sizedPdf());
  const count = () =>
    page.$eval("#canvas", (canvas) => Number(canvas.dataset.objects));
  const objects = await count();
  await dropFile(page, sign);
  await page.waitForFunction(
    (before) =>
      Number(document.querySelector("#canvas").dataset.objects) > before,
    objects,
    { timeout: 20_000 },
  );
  const dropped = await page.evaluate(() =>
    window.app.document().then((shown) => {
      const layer = shown.layers.at(-1);
      const rect = shown.objects[layer.objects[0]];
      return {
        layer: [layer.name, layer.process, layer.objects.length],
        rect: [rect.kind, rect.width, rect.height, rect.style.stroke],
      };
    }),
  );
  // The page of 120 × 80 mm holds a red rectangle of 100 × 50 mm.
  expect(
    JSON.stringify(dropped) ===
      JSON.stringify({
        layer: ["Schild", "none", 1],
        rect: ["rect", 100, 50, "#ff0000"],
      }),
    `Schild.pdf came in as ${JSON.stringify(dropped)}.`,
  );
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    (before) =>
      Number(document.querySelector("#canvas").dataset.objects) === before,
    objects,
  );
  const allowed = await page.evaluate(() =>
    window.app.allowMcpClient("PDF test"),
  );
  const { url } = await page.evaluate(() => window.app.mcpClients());
  if (url === null) {
    // Another Promptline holds the port, which only the CI rules out.
    return;
  }
  await page.setInputFiles('.composer input[name="files"]', [
    {
      name: "Vorlage.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from(twoPagesPdf()),
    },
    {
      name: "Text.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from(textPdf()),
    },
  ]);
  await page.click('[data-panel="chat"]');
  const sentBefore = await page.$$eval(
    "#messages .message.user",
    (messages) => messages.length,
  );
  await page.fill('.composer textarea[name="prompt"]', "Cut this template");
  await page.press('.composer textarea[name="prompt"]', "Enter");
  await page.waitForFunction(
    (before) =>
      !document.body.classList.contains("thinking") &&
      document.querySelectorAll("#messages .message.user").length > before,
    sentBefore,
    { timeout: 20_000 },
  );
  await page.evaluate(() => document.activeElement?.blur());
  const attachments = path.join(
    await app.evaluate(({ app }) => app.getPath("userData")),
    "chat-files",
    "sent",
  );
  const kept = (name) =>
    readdirSync(attachments)
      .map((each) => path.join(attachments, each, name))
      .filter((file) => existsSync(file))
      .at(-1);
  const template = kept("Vorlage.pdf");
  const text = kept("Text.pdf");
  expect(template && text, `The chat kept no PDFs in ${attachments}.`);
  const agent = await connected(url, allowed.token, "e2e-pdf");
  const call = async (name, args) => {
    const answer = await agent.callTool({ name, arguments: args });
    expect(!answer.isError, `${name} failed: ${JSON.stringify(answer)}`);
    return JSON.parse(answer.content[0].text);
  };
  const before = await page.evaluate(() => window.app.document());
  const steps = (await page.evaluate(() => window.app.history())).done.length;
  // Two pages: a red rectangle of 80 × 30 mm and a blue square of 20 mm, each on a
  // plate, the second a new one.
  const placed = await call("import_pdf", { file: template, own_size: true });
  const after = await page.evaluate(() => window.app.document());
  const sizes = placed.placed.map((each) => [
    each.page,
    each.scale,
    each.box.width,
    each.box.height,
  ]);
  expect(
    placed.pages === 2 &&
      JSON.stringify(sizes) ===
        JSON.stringify([
          [1, 1, 80, 30],
          [2, 1, 20, 20],
        ]) &&
      placed.placed[1].plate === (before.plates ?? 1) + 1 &&
      JSON.stringify(placed.layers.map((each) => each.color)) ===
        JSON.stringify(["#ff0000", "#0000ff"]) &&
      (after.plates ?? 1) === (before.plates ?? 1) + 1 &&
      (await page.evaluate(() => window.app.history())).done.length ===
        steps + 1,
    `import_pdf placed Vorlage.pdf as ${JSON.stringify(placed)}.`,
  );
  // At a size the user asks for, its longer side 160 mm: twice as large.
  const doubled = await call("import_pdf", {
    file: template,
    pages: [1],
    size: 160,
  });
  expect(
    doubled.placed[0].scale === 2 && doubled.placed[0].box.width === 160,
    `import_pdf with a size placed ${JSON.stringify(doubled)}.`,
  );
  const named = await call("import_pdf", { file: text });
  await agent.close();
  expect(
    named.textWithoutOutlines.map((each) => each.text).join() === "Hello" &&
      named.paths === 1,
    `import_pdf placed Text.pdf as ${JSON.stringify(named)}.`,
  );
  // Three undos take all of it back, the plate too.
  for (let at = 0; at < 3; at++) {
    await page.evaluate(() => window.app.undo());
  }
  const back = await page.evaluate(() => window.app.document());
  expect(
    Object.keys(back.objects).length === Object.keys(before.objects).length &&
      (back.plates ?? 1) === (before.plates ?? 1),
    "Three undos didn't take the PDFs of the chat back.",
  );
}

/**
 * A project of xTool Creative Space sent with a message of the chat: the chat takes
 * and keeps it, and import_xs, as the agent calls it over MCP, brings its objects in
 * as one step, on a layer for each process with the values of its laser, its component
 * as a group of its blades where the component puts them, and names the model of 3D
 * that it left out.
 */
export async function xcsChatSteps(page, app) {
  const allowed = await page.evaluate(() =>
    window.app.allowMcpClient("Creative Space test"),
  );
  const { url } = await page.evaluate(() => window.app.mcpClients());
  if (url === null) {
    // Another Promptline holds the port, which only the CI rules out.
    return;
  }
  await page.setInputFiles('.composer input[name="files"]', [
    {
      name: "Flieger.xcs",
      mimeType: "application/json",
      buffer: xcsProject(true),
    },
  ]);
  await page.click('[data-panel="chat"]');
  const sentBefore = await page.$$eval(
    "#messages .message.user",
    (messages) => messages.length,
  );
  await page.fill(
    '.composer textarea[name="prompt"]',
    "Open this old project of xTool Creative Space",
  );
  await page.press('.composer textarea[name="prompt"]', "Enter");
  await page.waitForFunction(
    (before) =>
      !document.body.classList.contains("thinking") &&
      document.querySelectorAll("#messages .message.user").length > before,
    sentBefore,
    { timeout: 20_000 },
  );
  await page.evaluate(() => document.activeElement?.blur());
  const attachments = path.join(
    await app.evaluate(({ app }) => app.getPath("userData")),
    "chat-files",
    "sent",
  );
  const sent = readdirSync(attachments)
    .map((folder) => path.join(attachments, folder, "Flieger.xcs"))
    .filter((file) => existsSync(file))
    .at(-1);
  expect(sent, `The chat kept no Flieger.xcs in ${attachments}.`);
  const agent = await connected(url, allowed.token, "e2e-xcs");
  const before = await page.evaluate(() => window.app.document());
  const answer = await agent.callTool({
    name: "import_xs",
    arguments: { file: sent },
  });
  await agent.close();
  expect(!answer.isError, `import_xs failed: ${JSON.stringify(answer)}`);
  const imported = JSON.parse(answer.content[0].text);
  // The model of 3D stays out, and the answer names it for the user.
  expect(
    imported.objects === 5 &&
      imported.layers.length === 3 &&
      JSON.stringify(imported.skipped) === JSON.stringify(["MODEL_3D"]),
    `import_xs brought ${JSON.stringify(imported)} of Flieger.xcs.`,
  );
  const after = await page.evaluate(() => window.app.document());
  const added = after.layers.filter((layer) =>
    imported.layers.includes(layer.id),
  );
  const layers = added.map((layer) => [
    layer.process,
    layer.laser?.power,
    layer.laser?.speed,
    layer.objects.length,
  ]);
  // On top of the drawing that is there, each layer named after the project.
  expect(
    Object.keys(before.objects).length > 0 &&
      JSON.stringify(layers) === JSON.stringify(XCS_COMPONENT_LAYERS) &&
      added.every((layer) => layer.name.startsWith("Flieger – ")),
    `Flieger.xcs came in on the layers ${JSON.stringify(added.map((layer) => layer.name))} with ${JSON.stringify(layers)}.`,
  );
  // The component is a group of its two blades, each where the component puts it.
  const propeller = Object.values(after.groups ?? {}).find(
    (group) => group.name === "Propeller" && !before.groups?.[group.id],
  );
  const blades = Object.values(after.objects)
    .filter((object) => propeller && object.group === propeller.id)
    .map((object) => object.d?.split(" L")[0])
    .sort();
  expect(
    JSON.stringify(blades) === JSON.stringify(["M 120 10", "M 120 22"]),
    `The component of Flieger.xcs came in as ${JSON.stringify(propeller)} with the blades ${JSON.stringify(blades)}.`,
  );
  // The layers and the group of the project go again, so that the steps after begin as before.
  const refused = await page.evaluate(
    ([ids, group]) =>
      window.app.document().then((shown) =>
        window.app.edit("Without Flieger", [
          ...shown.layers
            .filter((layer) => ids.includes(layer.id))
            .flatMap((layer) => layer.objects)
            .map((id) => ({ type: "remove-object", id })),
          { type: "remove-group", id: group },
          ...ids.map((id) => ({ type: "remove-layer", id })),
        ]),
      ),
    [imported.layers, propeller.id],
  );
  expect(!refused, `The layers of Flieger.xcs didn't go: ${refused}.`);
}

/**
 * WebP wherever PNG and JPEG go: a sticker of WebP sent with a message of the chat is
 * kept as the JPEG or PNG that the window makes of it, which show_pictures shows the
 * agent and add_picture, as the agent calls it over MCP, places on the canvas; a badge
 * of WebP with a clear background, imported as a user does, comes in as a PNG.
 */
export async function webpSteps(page, app) {
  const allowed = await page.evaluate(() =>
    window.app.allowMcpClient("WebP test"),
  );
  const { url } = await page.evaluate(() => window.app.mcpClients());
  if (url === null) {
    // Another Promptline holds the port, which only the CI rules out.
    return;
  }
  // Made by Chromium as a user's browser saves them: an opaque sticker, lossy, and a
  // badge with a clear background.
  const [sticker, badge] = await page.evaluate(() =>
    [
      ["#d05a3c", 0.8],
      ["transparent", 1],
    ].map(([ground, quality]) => {
      const paper = document.createElement("canvas");
      paper.width = 96;
      paper.height = 64;
      const pen = paper.getContext("2d");
      pen.fillStyle = ground;
      pen.fillRect(0, 0, 96, 64);
      pen.fillStyle = "#1f3f8f";
      pen.beginPath();
      pen.arc(48, 32, 24, 0, Math.PI * 2);
      pen.fill();
      return paper.toDataURL("image/webp", quality).split(",")[1];
    }),
  );
  const webp = (base64) => Buffer.from(base64, "base64");
  expect(
    [sticker, badge].every(
      (each) =>
        webp(each).subarray(0, 4).toString("latin1") === "RIFF" &&
        webp(each).subarray(8, 12).toString("latin1") === "WEBP",
    ),
    "The window made no WebP to send.",
  );
  await page.setInputFiles('.composer input[name="files"]', [
    { name: "Sticker.webp", mimeType: "image/webp", buffer: webp(sticker) },
  ]);
  await page.click('[data-panel="chat"]');
  const sentBefore = await page.$$eval(
    "#messages .message.user",
    (messages) => messages.length,
  );
  await page.fill(
    '.composer textarea[name="prompt"]',
    "Place this sticker on the board",
  );
  await page.press('.composer textarea[name="prompt"]', "Enter");
  await page.waitForFunction(
    (before) =>
      !document.body.classList.contains("thinking") &&
      document.querySelectorAll("#messages .message.user").length > before,
    sentBefore,
    { timeout: 20_000 },
  );
  await page.evaluate(() => document.activeElement?.blur());
  // The chat kept it as a JPEG or a PNG by its bytes, no longer a WebP.
  const attachments = path.join(
    await app.evaluate(({ app }) => app.getPath("userData")),
    "chat-files",
    "sent",
  );
  const sent = readdirSync(attachments)
    .flatMap((folder) =>
      ["Sticker.jpg", "Sticker.png"].map((name) =>
        path.join(attachments, folder, name),
      ),
    )
    .filter((file) => existsSync(file))
    .at(-1);
  expect(
    sent,
    `The chat kept no Sticker.jpg or Sticker.png in ${attachments}.`,
  );
  const kept = readFileSync(sent);
  expect(
    sent.endsWith(".jpg")
      ? kept[0] === 0xff && kept[1] === 0xd8
      : kept.subarray(1, 4).toString("latin1") === "PNG",
    `${sent} begins with ${kept.subarray(0, 12).toString("hex")}.`,
  );
  const agent = await connected(url, allowed.token, "e2e-webp");
  try {
    // The agent sees it, small, as it sees a PNG.
    const shown = await agent.callTool({
      name: "show_pictures",
      arguments: { files: [sent] },
    });
    expect(
      !shown.isError &&
        shown.content.filter((each) => each.type === "image").length === 1,
      `show_pictures answered ${JSON.stringify(shown).slice(0, 400)}.`,
    );
    const objects = await page.evaluate(
      () => document.querySelector("#canvas").dataset.objects,
    );
    const answer = await agent.callTool({
      name: "add_picture",
      arguments: { file: sent, x: 20, y: 20, width: 30 },
    });
    expect(!answer.isError, `add_picture failed: ${JSON.stringify(answer)}`);
    const placed = JSON.parse(answer.content[0].text);
    // The canvas draws it, a picture of PNG or JPEG named after the sticker.
    await page.waitForFunction(
      (n) =>
        document.querySelector("#canvas").dataset.objects ===
        String(Number(n) + 1),
      objects,
      { timeout: 5_000 },
    );
    const picture = (await page.evaluate(() => window.app.document())).objects[
      placed.id
    ];
    expect(
      picture?.kind === "image" &&
        picture.name === "Sticker" &&
        /^data:image\/(jpeg|png);base64,/.test(picture.src) &&
        Math.round(placed.width) === 30,
      `add_picture placed ${JSON.stringify({ ...picture, src: picture?.src.slice(0, 30) })}.`,
    );
    // The sticker goes again, so that the steps after begin as before.
    const refused = await page.evaluate(
      ([id, layer]) =>
        window.app.edit("Without the sticker", [
          { type: "remove-object", id },
          { type: "remove-layer", id: layer },
        ]),
      [placed.id, placed.layer],
    );
    expect(!refused, `The sticker didn't go: ${refused}.`);
  } finally {
    await agent.close();
  }
  // A badge of WebP imported as a user does it comes in as a PNG, on a layer of raster
  // engraving named after it, which undo takes back.
  const folder = mkdtempSync(path.join(tmpdir(), "promptline-webp-"));
  const badgeFile = path.join(folder, "Badge.webp");
  writeFileSync(badgeFile, webp(badge));
  await app.evaluate(({ dialog }, chosen) => {
    dialog.showOpenDialog = async () => ({
      canceled: false,
      filePaths: [chosen],
    });
  }, badgeFile);
  const objects = await page.evaluate(
    () => document.querySelector("#canvas").dataset.objects,
  );
  await page.evaluate(() => window.app.project("import"));
  await page.waitForFunction(
    (n) =>
      document.querySelector("#canvas").dataset.objects ===
      String(Number(n) + 1),
    objects,
    { timeout: 10_000 },
  );
  const withBadge = await page.evaluate(() => window.app.document());
  const top = withBadge.layers.at(-1);
  const imported = withBadge.objects[top?.objects[0]];
  expect(
    top?.name === "Badge" &&
      top.process === "engrave-raster" &&
      imported?.kind === "image" &&
      imported.src.startsWith("data:image/png;base64,"),
    `Badge.webp came in on ${top?.name} (${top?.process}) as ${imported?.src?.slice(0, 30)}.`,
  );
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    (n) => document.querySelector("#canvas").dataset.objects === n,
    objects,
    { timeout: 5_000 },
  );
  rmSync(folder, { recursive: true, force: true });
}
