// An agent in the walk, over MCP: sizes and free places, and many changes in one
// call. test/e2e.mjs walks them.

import { existsSync, mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { guideEditSteps } from "./e2e-guide-edit.mjs";
import {
  agentSays,
  callTool,
  connected,
  expect,
  mcpClient,
  menuCommand,
  noisePng,
  useEchoAgent,
} from "./e2e-help.mjs";
import { phoneGuideSteps } from "./e2e-phone.mjs";
import { removeFolder } from "./remove-folder.mjs";

/**
 * The gaps that the logs of the chat agent showed, walked as the agent and the user go:
 * a text centred in the free space of a lid, beside its slot, and one at its top left
 * with a margin; an icon on a plate by x and y from the plate's corner; the document
 * read in pages that stay short. In the window, a subtraction keeps the name and the
 * group of the lid, and a delete of all of a group takes the group away, which undo
 * brings back.
 */
export async function agentGapsSteps(page, app) {
  const client = await mcpClient(page, "e2e-agent-gaps");
  if (!client) {
    return;
  }
  const objectCount = async () =>
    Object.keys((await page.evaluate(() => window.app.document())).objects)
      .length;
  const before = await objectCount();
  try {
    const { artboard, layers } = await callTool(client, "get_document", {
      summary: true,
    });
    const cut =
      layers.find(
        (layer) => layer.process === "cut" && !layer.locked && layer.visible,
      )?.id ??
      (await callTool(client, "add_layer", { name: "E2E Cut", process: "cut" }))
        .id;
    const lid = {
      x: artboard.width - 140,
      y: artboard.height - 80,
      width: 120,
      height: 60,
    };
    const made = [];
    made.push(
      (
        await callTool(client, "add_shape", {
          kind: "rect",
          ...lid,
          name: "E2E Deckel",
          layer: cut,
        })
      ).id,
    );
    made.push(
      (
        await callTool(client, "add_shape", {
          kind: "rect",
          x: lid.x + 10,
          y: lid.y + 10,
          width: 10,
          height: 40,
          name: "E2E Slot",
          layer: cut,
        })
      ).id,
    );
    // "Write Mia centred in the free space of the lid."
    const centred = await callTool(client, "add_text", {
      text: "Mia",
      in: "E2E Deckel",
      fontSize: 8,
    });
    const box = centred.box;
    expect(
      centred.placed?.in === "E2E Deckel" &&
        box.x >= lid.x + 10 + 10 + 2 - 0.5 &&
        box.x + box.width <= lid.x + lid.width - 2 + 0.5 &&
        box.y >= lid.y + 2 - 0.5 &&
        box.y + box.height <= lid.y + lid.height - 2 + 0.5,
      `add_text in the lid placed ${JSON.stringify(centred)} in ${JSON.stringify(lid)}.`,
    );
    // "And an A at its top left, 5 mm from the edge."
    const corner = await callTool(client, "add_text", {
      text: "A",
      in: "E2E Deckel",
      anchor: "top-left",
      margin: 5,
      fontSize: 5,
    });
    expect(
      Math.abs(corner.box.y - (lid.y + 5)) < 1 &&
        corner.box.x >= lid.x + 5 - 0.01 &&
        corner.box.x < lid.x + 30,
      `add_text at the top left placed ${JSON.stringify(corner.box)} in ${JSON.stringify(lid)}.`,
    );
    // An icon on plate 1, 10 mm from its corner, as list_parts gives places.
    const icon = await callTool(client, "add_icon", {
      icon: "heart",
      plate: 1,
      x: 10,
      y: 12,
      size: 10,
    });
    expect(
      icon.plate === 1 &&
        icon.box.x >= 10 - 0.01 &&
        icon.box.x < 12 &&
        icon.box.y >= 12 - 0.01 &&
        icon.box.y < 14,
      `add_icon on plate 1 answered ${JSON.stringify(icon)}.`,
    );
    // The window has them.
    await page.waitForFunction(
      (ids) =>
        window.app
          .document()
          .then((shown) => ids.every((id) => Boolean(shown.objects[id]))),
      [centred.id, corner.id, icon.id],
      { timeout: 10_000 },
    );
    // Every property of every object, in pages that stay short.
    const read = await client.callTool({
      name: "get_document",
      arguments: { detail: true },
    });
    const text = read.content.find((each) => each.type === "text")?.text ?? "";
    const page1 = JSON.parse(text);
    expect(
      !read.isError &&
        text.length < 21_000 &&
        page1.objects.length > 0 &&
        (page1.next !== undefined || page1.total === page1.objects.length),
      `get_document with detail answered ${text.length} characters: ${text.slice(0, 200)}.`,
    );
    await callTool(client, "remove_objects", {
      ids: [centred.id, corner.id, icon.id],
    });
    // In the window: the lid less its slot keeps its name and its group.
    await callTool(client, "group_objects", { ids: made, name: "E2E Box" });
    await callTool(client, "select_objects", { ids: made });
    await menuCommand(app, "subtract");
    await page.waitForFunction(
      (slot) => window.app.document().then((shown) => !shown.objects[slot]),
      made[1],
      { timeout: 10_000 },
    );
    const cutOut = await page.evaluate(async (id) => {
      const shown = await window.app.document();
      const object = shown.objects[id];
      return {
        kind: object?.kind,
        name: object?.name,
        group: shown.groups?.[object?.group]?.name,
      };
    }, made[0]);
    expect(
      cutOut.kind === "path" &&
        cutOut.name === "E2E Deckel" &&
        cutOut.group === "E2E Box",
      `Subtract in the window left the lid as ${JSON.stringify(cutOut)}.`,
    );
    // A delete of all of the group takes the group away, and undo brings it back.
    await callTool(client, "select_objects", { ids: ["E2E Box"] });
    await page.evaluate(() => document.activeElement?.blur());
    await page.keyboard.press("Delete");
    const groupNamed = (name) =>
      page.evaluate(
        async (wanted) =>
          Object.values((await window.app.document()).groups ?? {}).some(
            (group) => group.name === wanted,
          ),
        name,
      );
    await page.waitForFunction(
      (id) => window.app.document().then((shown) => !shown.objects[id]),
      made[0],
      { timeout: 5_000 },
    );
    expect(
      !(await groupNamed("E2E Box")),
      "Deleting all of a group in the window left the group.",
    );
    await page.evaluate(() => window.app.undo());
    await page.waitForFunction(
      (id) => window.app.document().then((shown) => Boolean(shown.objects[id])),
      made[0],
      { timeout: 5_000 },
    );
    expect(
      await groupNamed("E2E Box"),
      "Undo of the delete didn't bring the group back.",
    );
    await callTool(client, "remove_objects", { ids: ["E2E Box"] });
    expect(
      (await objectCount()) === before,
      `The walk left ${(await objectCount()) - before} objects behind.`,
    );
  } finally {
    await client.close();
  }
}

/**
 * The tools of sizes, as an agent uses them over MCP: an SVG of a bauble with its
 * hanger, sent with a message of the chat, is placed at an outer diameter of 107 mm;
 * measure finds 107 mm and the hanger above it; the group is scaled to 80 mm; its
 * layer takes a red stroke as one step, which one undo takes back. The inspector shows
 * the diameter of the group, and a diameter typed there scales it.
 */
export async function sizesSteps(page, app) {
  const allowed = await page.evaluate(() =>
    window.app.allowMcpClient("Sizes test"),
  );
  const { url } = await page.evaluate(() => window.app.mcpClients());
  if (url === null) {
    // Another Promptline holds the port, which only the CI rules out.
    return;
  }
  const cleared = await page.evaluate(async () => {
    const shown = await window.app.document();
    return window.app.edit("Clear for the bauble", [
      ...Object.keys(shown.objects).map((id) => ({
        type: "remove-object",
        id,
      })),
      ...Object.keys(shown.groups ?? {}).map((id) => ({
        type: "remove-group",
        id,
      })),
    ]);
  });
  expect(!cleared, `The drawing wasn't cleared for the bauble: ${cleared}.`);
  // A bauble of 40 mm round (50, 60) with a hanger on top, in a file of 200 mm.
  const top = 60 - Math.sqrt(40 * 40 - 4 * 4);
  const bauble = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200mm" height="200mm"><path d="M54 ${top} A40 40 0 1 1 46 ${top} L46 ${top - 12} L54 ${top - 12} Z" fill="none" stroke="#000"/></svg>`;
  // The file goes with a message of the chat, which only import_svg reads, with a photo
  // of the bauble for the steps of its guide; the agent of this test doesn't start, and
  // the files are kept all the same.
  await page.setInputFiles('.composer input[name="files"]', [
    {
      name: "Kugel.svg",
      mimeType: "image/svg+xml",
      buffer: Buffer.from(bauble),
    },
    {
      name: "Kugel-Foto.png",
      mimeType: "image/png",
      buffer: noisePng(64, 48, 7),
    },
    {
      name: "Kugel-Faden.png",
      mimeType: "image/png",
      buffer: noisePng(64, 48, 8),
    },
    {
      name: "Kugel-Haken.png",
      mimeType: "image/png",
      buffer: noisePng(64, 48, 9),
    },
  ]);
  await page.click('[data-panel="chat"]');
  const sentBefore = await page.$$eval(
    "#messages .message.user",
    (messages) => messages.length,
  );
  await page.fill('.composer textarea[name="prompt"]', "Place this bauble");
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
    .map((folder) => path.join(attachments, folder, "Kugel.svg"))
    .filter((file) => existsSync(file))
    .at(-1);
  expect(sent, `The chat kept no Kugel.svg in ${attachments}.`);
  const photo = path.join(path.dirname(sent), "Kugel-Foto.png");
  expect(existsSync(photo), `The chat kept no photo beside ${sent}.`);
  // A picture of its own for each step, as the guide wants.
  const thread = path.join(path.dirname(sent), "Kugel-Faden.png");
  const agent = await connected(url, allowed.token, "e2e-sizes");
  const call = async (name, args) => {
    const answer = await agent.callTool({ name, arguments: args });
    expect(!answer.isError, `${name} failed: ${JSON.stringify(answer)}`);
    return JSON.parse(answer.content[0].text);
  };
  const placed = await call("import_svg", { files: [sent], diameter: 107 });
  const group = placed.groups[0];
  const near = (value, expected) => Math.abs(value - expected) < 0.2;
  const measured = await call("measure", { ids: [group], diameter: true });
  const ball = measured.parts[0];
  expect(
    near(ball.diameter, 107) && near(ball.width, 107) && ball.height > 120,
    `measure found ${JSON.stringify(measured)} for the bauble of 107 mm.`,
  );
  const scaled = await call("transform_objects", {
    ids: [group],
    diameter: 80,
  });
  const again = await call("measure", { ids: ["Kugel"], diameter: true });
  expect(
    near(scaled.parts[0].width, 80) && near(again.parts[0].diameter, 80),
    `Scaled to 80 mm, the bauble measures ${JSON.stringify(again)}.`,
  );
  const shown = await page.evaluate(() => window.app.document());
  const layer = shown.layers.find((each) =>
    each.objects.includes(Object.keys(shown.objects)[0]),
  );
  const steps = (await page.evaluate(() => window.app.history())).done.length;
  const restyled = await call("update_object", {
    ids: [layer.name],
    stroke: "#ff0000",
    strokeWidth: 0.2,
  });
  const red = await page.evaluate(() => window.app.document());
  expect(
    restyled.ids.length === layer.objects.length &&
      layer.objects.every(
        (id) =>
          red.objects[id].style.stroke === "#ff0000" &&
          red.objects[id].style.strokeWidth === 0.2,
      ) &&
      (await page.evaluate(() => window.app.history())).done.length ===
        steps + 1,
    `The layer wasn't restyled in one step: ${JSON.stringify(restyled)}`,
  );
  await page.evaluate(() => window.app.undo());
  const back = await page.evaluate(() => window.app.document());
  expect(
    layer.objects.every(
      (id) => back.objects[id].style.stroke === shown.objects[id].style.stroke,
    ),
    "One undo didn't take the stroke of the whole layer back.",
  );
  // The agent reads the file to build on it, all of it, and places it at the size
  // that the file gives, which one undo takes back.
  const read = await call("read_svg", { file: sent });
  expect(
    read.file === "Kugel.svg" &&
      read.markup.length === read.characters &&
      read.next === null &&
      read.drawing !== null &&
      read.size !== null,
    `read_svg read ${JSON.stringify({ ...read, markup: read.markup.length })}.`,
  );
  const objectsBefore = Object.keys(back.objects).length;
  const own = await call("import_svg", { files: [sent], own_size: true });
  expect(
    own.size === null &&
      near(own.boxes[0].width, read.drawing.width) &&
      near(own.boxes[0].height, read.drawing.height),
    `import_svg with own_size placed ${JSON.stringify(own)} for ${JSON.stringify(read.drawing)}.`,
  );
  await page.evaluate(() => window.app.undo());
  expect(
    Object.keys((await page.evaluate(() => window.app.document())).objects)
      .length === objectsBefore,
    "One undo didn't take the bauble at its own size back.",
  );
  // An assembly guide of the bauble, which the chat offers as a PDF on a card: it
  // downloads where the user chooses, and opens in the program of the system.
  const guide = await call("make_assembly_guide", {
    title: "Kugel",
    language: "de",
    time: "10 min",
    difficulty: "easy",
    tools: ["Faden"],
    steps: [
      {
        text: "Leg Teil A vor dich.",
        parts: ["A"],
        pictures: [photo],
        tip: "Glatte Seite oben.",
      },
      {
        text: "Fädle den Faden ein.",
        pictures: [thread],
        warning: "Nicht zu fest ziehen.",
      },
    ],
  });
  expect(
    guide.parts >= 1 && guide.steps === 2 && guide.file.endsWith("Kugel.pdf"),
    `make_assembly_guide made ${JSON.stringify(guide)}.`,
  );
  // The guide lies in the app's data, not in a temporary folder that the system
  // empties, so the chat of the project still offers it after a restart.
  const userData = await app.evaluate(({ app }) => app.getPath("userData"));
  const inData = (file) =>
    path
      .relative(path.join(userData, "chat-files"), file)
      .split(path.sep)
      .slice(0, 1)
      .join();
  expect(
    inData(guide.file) === "guides",
    `The guide lies at ${guide.file}, not in ${userData}.`,
  );
  await page.click('[data-panel="chat"]');
  const card = page.locator("#messages .download").last();
  await card.waitFor({ timeout: 10_000 });
  const cardText = await card.textContent();
  expect(
    /Kugel\.pdf/.test(cardText) && /PDF · \d/.test(cardText),
    `The card of the guide reads "${cardText}".`,
  );
  const guideTarget = await app.evaluate(({ dialog, shell }) => {
    const target = process
      .getBuiltinModule("node:path")
      .join(
        process.getBuiltinModule("node:os").tmpdir(),
        `promptline-e2e-guide-${process.pid}.pdf`,
      );
    dialog.showSaveDialog = async (options) => {
      globalThis.e2eSaveAsked = options;
      return { canceled: false, filePath: target };
    };
    shell.openPath = async (file) => {
      globalThis.e2eOpened = file;
      return "";
    };
    return target;
  });
  await card.locator(".download-save").click();
  await card
    .locator('.download-save[data-done="saved"]')
    .waitFor({ timeout: 10_000 });
  const guidePdf = await app.evaluate((_electron, file) => {
    const fs = process.getBuiltinModule("node:fs");
    const bytes = fs.readFileSync(file);
    fs.rmSync(file);
    return {
      head: bytes.subarray(0, 5).toString(),
      size: bytes.length,
      asked: globalThis.e2eSaveAsked?.defaultPath,
    };
  }, guideTarget);
  expect(
    guidePdf.head === "%PDF-" &&
      guidePdf.size > 5_000 &&
      guidePdf.asked === "Kugel.pdf",
    `The guide downloaded as ${JSON.stringify(guidePdf)}.`,
  );
  await card.locator(".download-open").click();
  let opened;
  for (let tries = 0; tries < 50 && opened === undefined; tries += 1) {
    opened = await app.evaluate(() => globalThis.e2eOpened);
    if (opened === undefined) {
      await new Promise((done) => setTimeout(done, 100));
    }
  }
  expect(
    typeof opened === "string" && opened === guide.file,
    `Open opened ${opened}, not the guide ${guide.file}.`,
  );
  await phoneGuideSteps(page, app);
  // The guide made again: a second card of the same name, each telling when it was
  // made, so that the newest is plain.
  const againGuide = await call("make_assembly_guide", {
    title: "Kugel",
    language: "de",
    time: "10 min",
    difficulty: "easy",
    tools: ["Faden"],
    steps: [{ text: "Leg Teil A vor dich.", parts: ["A"], pictures: [photo] }],
  });
  expect(
    againGuide.file?.endsWith("Kugel.pdf") && againGuide.file !== guide.file,
    `make_assembly_guide made again ${JSON.stringify(againGuide)}.`,
  );
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll("#messages > .message.download")].filter(
        (card) =>
          card.querySelector(".download-name")?.textContent === "Kugel.pdf",
      ).length >= 2,
    null,
    { timeout: 10_000 },
  );
  // The cards of the guides, not that of a file exported earlier in the chat.
  const dated = await page.evaluate(() =>
    [...document.querySelectorAll("#messages > .message.download")]
      .filter(
        (card) =>
          card.querySelector(".download-name")?.textContent === "Kugel.pdf",
      )
      .map((card) => ({
        made: Number(card.dataset.made),
        size: card.querySelector(".download-size")?.textContent,
      })),
  );
  expect(
    dated.length >= 2 &&
      dated.every(
        (each) =>
          each.made > 0 &&
          /^PDF · \d.* · \d{2}\/\d{2}\/\d{4}, \d{2}:\d{2}$/.test(each.size),
      ) &&
      dated.at(-1).made >= dated.at(-2).made,
    `The cards of the guides read ${JSON.stringify(dated)}.`,
  );
  await guideEditSteps(page, { expect, call }, guide);
  // Engraved on both sides, the bauble's guide starts with the step that turns its
  // blank over, with a picture of its own; one side again, the drawing is as it was.
  const plain = await page.evaluate(async () =>
    JSON.stringify(await window.app.document()),
  );
  const turning = await call("set_plate_back", { plate: 1 });
  expect(
    turning.back === 2 && turning.blank !== null,
    `set_plate_back on the bauble made ${JSON.stringify(turning)}.`,
  );
  const turned = await call("make_assembly_guide", {
    title: "Kugel beidseitig",
    language: "de",
    steps: [
      {
        text: "Häng die Kugel auf.",
        pictures: [path.join(path.dirname(sent), "Kugel-Haken.png")],
      },
    ],
  });
  expect(
    turned.turns === 1 && turned.steps === 2,
    `The guide of the bauble on both sides made ${JSON.stringify(turned)}.`,
  );
  await call("set_plate_back", { plate: 1, remove: true });
  await page.evaluate(() => window.app.undo());
  await page.evaluate(() => window.app.undo());
  const plainAgain = await page.evaluate(async () =>
    JSON.stringify(await window.app.document()),
  );
  expect(
    plainAgain === plain,
    "Undo didn't bring the bauble back from both sides.",
  );
  await agent.close();
  // The inspector shows the diameter of the selected group, and takes one typed.
  await menuCommand(app, "select-all");
  await page.click('[data-panel="inspector"]');
  const field = '#panel-inspector input[name="roundDiameter"]';
  await page.waitForSelector(field, { timeout: 5_000 });
  const typed = (selector) =>
    Number(document.querySelector(selector)?.value.replace(",", "."));
  const shownDiameter = await page.evaluate(typed, field);
  expect(
    near(shownDiameter, 80),
    `The inspector shows Ø ${shownDiameter} for the bauble of 80 mm.`,
  );
  await page.fill(field, "90");
  await page.press(field, "Enter");
  await page.waitForFunction(
    (selector) =>
      Math.abs(
        Number(document.querySelector(selector)?.value.replace(",", ".")) - 90,
      ) < 0.2,
    field,
    { timeout: 5_000 },
  );
}

/**
 * Many changes in one round of the chat, as a user watches them: twenty names and ten
 * boxes, first changed by thirty-one calls of their own, as an agent made them before,
 * then by one call of run_tools from a stand-in for Claude Code. The window draws each
 * change of it as it comes; the chat shows one row, "Mehrere Schritte auf einmal:
 * Namen eintragen", and the turn one step, which one undo takes back and redo brings
 * again. A call that fails takes back the calls before it, and a tool that waits for
 * the user is refused. The times of both ways go to the log.
 */
export async function batchSteps(page) {
  const client = await mcpClient(page, "e2e-run-tools");
  if (!client) {
    console.log(
      "run_tools in the chat goes untested here: another Promptline holds the port of MCP.",
    );
    return;
  }
  const home = mkdtempSync(path.join(tmpdir(), "promptline-batch-"));
  const restore = await useEchoAgent(page, home, "batch-claude");
  const { selfCheck, language } = await page.evaluate(() =>
    window.app.settings(),
  );
  await page.evaluate(() =>
    window.app.setSettings({ selfCheck: false, language: "de" }),
  );
  try {
    const cleared = await page.evaluate(async () => {
      const shown = await window.app.document();
      return window.app.edit("Empty drawing", [
        ...Object.keys(shown.objects).map((id) => ({
          type: "remove-object",
          id,
        })),
        ...(shown.plates ? [{ type: "set-plates", plates: 1 }] : []),
      ]);
    });
    expect(!cleared, `The drawing wasn't emptied: ${cleared}.`);
    const names = Array.from({ length: 20 }, (_, at) => `Name ${at + 1}`);
    const boxes = Array.from({ length: 10 }, (_, at) => `Box ${at + 1}`);
    const made = await callTool(client, "run_tools", {
      label: "Probe anlegen",
      calls: [
        ...names.map((name, at) => ({
          tool: "add_text",
          args: { text: name, name, x: 10, y: 10 + 12 * at, fontSize: 8 },
        })),
        ...boxes.map((name, at) => ({
          tool: "add_shape",
          args: {
            kind: "rect",
            name,
            x: 200 + 5 * at,
            y: 10 + 20 * at,
            width: 30,
            height: 15,
          },
        })),
      ],
    });
    expect(
      made.steps === 1 &&
        made.results.length === 30 &&
        made.results.every((each) => each.result.box),
      `run_tools made the sample as ${JSON.stringify(made).slice(0, 600)}.`,
    );
    // The texts of the drawing, each as the window got it.
    await page.evaluate(async () => {
      globalThis.batchSeen = [];
      // The window gets each step as what it changed, so the objects follow it here.
      const objects = { ...(await window.app.document()).objects };
      window.app.onDocumentChanged((message) => {
        if ("document" in message) {
          for (const id of Object.keys(objects)) {
            delete objects[id];
          }
          Object.assign(objects, message.document.objects);
        } else {
          for (const id of message.patch.removed) {
            delete objects[id];
          }
          for (const [id, object] of message.patch.objects) {
            objects[id] = object;
          }
        }
        globalThis.batchSeen.push({
          at: performance.now(),
          muster: Object.values(objects).filter((object) =>
            object.text?.startsWith("Muster"),
          ).length,
        });
      });
    });
    const stepsBefore = (await page.evaluate(() => window.app.history())).done
      .length;
    // The way before: thirty-one calls, each a round of the model in a chat.
    const alone = [
      ...names.map((id, at) => ({
        tool: "update_object",
        args: { id, text: `Einzeln ${at + 1}` },
      })),
      ...boxes.map((id, at) => ({
        tool: "update_object",
        args: { id, left: 120 + 2 * at },
      })),
      { tool: "align_objects", args: { ids: boxes, how: "left" } },
    ];
    const aloneStarted = performance.now();
    for (const { tool, args } of alone) {
      await callTool(client, tool, args);
    }
    const aloneTime = performance.now() - aloneStarted;
    const aloneSteps =
      (await page.evaluate(() => window.app.history())).done.length -
      stepsBefore;
    expect(
      aloneSteps === 31,
      `The calls one by one made ${aloneSteps} steps, not 31.`,
    );
    // The way now: one call of run_tools in the chat.
    await page.evaluate(() => {
      globalThis.batchSeen = [];
    });
    const turns = await page.locator("#messages .turn-row").count();
    await page.click('[data-panel="chat"]');
    const sent = performance.now();
    await page.fill('.composer textarea[name="prompt"]', "Trag die Namen ein");
    await page.press('.composer textarea[name="prompt"]', "Enter");
    // The row says what the call does, as soon as Claude Code streams it.
    await page.waitForSelector('#messages .tool[data-call="batch-tool-1"]');
    await page.waitForSelector(
      '#messages .tool[data-call="batch-tool-1"][data-ok="true"]',
      { timeout: 20_000 },
    );
    const chatTime = performance.now() - sent;
    await agentSays(page, "Die Namen sind eingetragen.");
    await page.waitForFunction(
      (before) =>
        document.querySelectorAll("#messages .turn-row").length > before,
      turns,
    );
    const shown = await page.evaluate(() => ({
      row: document
        .querySelector('#messages .tool[data-call="batch-tool-1"]')
        .textContent.trim(),
      count: [...document.querySelectorAll("#messages .turn-row")].at(-1)
        .dataset.count,
      seen: globalThis.batchSeen,
    }));
    const live = shown.seen.filter(
      (each) => each.muster > 0 && each.muster < 20,
    );
    const span = (shown.seen.at(-1)?.at ?? 0) - (shown.seen[0]?.at ?? 0);
    expect(
      shown.row.includes("Mehrere Schritte auf einmal: Namen eintragen") &&
        shown.count === "1" &&
        shown.seen.length >= 31 &&
        live.length >= 18 &&
        shown.seen.at(-1)?.muster === 20,
      `The chat showed run_tools as ${JSON.stringify({ ...shown, seen: shown.seen.length, live: live.length })}.`,
    );
    const texts = () =>
      page.evaluate(async (names) => {
        const shown = await window.app.document();
        return names.map(
          (name) =>
            Object.values(shown.objects).find((object) => object.name === name)
              ?.text,
        );
      }, names);
    const afterChat = await page.evaluate(async () => ({
      step: (await window.app.history()).done.at(-1)?.label,
      steps: (await window.app.history()).done.length,
    }));
    expect(
      afterChat.step === "Namen eintragen" &&
        afterChat.steps === stepsBefore + 32,
      `After the chat the history was ${JSON.stringify(afterChat)}.`,
    );
    await page.evaluate(() => window.app.undo());
    const undone = await texts();
    await page.evaluate(() => window.app.redo());
    const redone = await texts();
    expect(
      undone.every((text, at) => text === `Einzeln ${at + 1}`) &&
        redone.every((text, at) => text === `Muster ${at + 1}`),
      `Undo and redo of run_tools gave ${JSON.stringify({ undone, redone })}.`,
    );
    // A call that fails takes back those before it; undo doesn't go inside.
    const failed = await client.callTool({
      name: "run_tools",
      arguments: {
        label: "Fehler",
        calls: [
          { tool: "update_object", args: { id: "Name 1", text: "Kaputt" } },
          { tool: "update_object", args: { id: "Nope", left: 5 } },
        ],
      },
    });
    const refused = await client.callTool({
      name: "run_tools",
      arguments: { label: "Zurück", calls: [{ tool: "undo" }] },
    });
    const kept = await page.evaluate(async () => ({
      step: (await window.app.history()).done.at(-1)?.label,
      redo: (await window.app.history()).undone.length,
    }));
    const failedText = failed.content[0]?.text ?? "";
    expect(
      failed.isError &&
        failedText.includes("Call 2 of 2, update_object, failed:") &&
        failedText.includes("were taken back") &&
        refused.isError &&
        refused.content[0]?.text.includes("can't run inside run_tools") &&
        (await texts())[0] === "Muster 1" &&
        kept.step === "Namen eintragen" &&
        kept.redo === 0,
      `A failing run_tools left ${JSON.stringify({ failedText, refused: refused.content[0]?.text, kept, first: (await texts())[0] })}.`,
    );
    console.log(
      `run_tools: 31 calls one by one took ${Math.round(aloneTime)} ms in 31 rounds and 31 steps; one call of run_tools in the chat took ${Math.round(chatTime)} ms from sending to its answer, with the agent started, in 1 round and 1 step, its ${shown.seen.length} changes drawn over ${Math.round(span)} ms.`,
    );
  } finally {
    await client.close();
    await page.evaluate((restored) => window.app.setSettings(restored), {
      ...restore,
      selfCheck,
      language,
    });
    await removeFolder(home);
  }
}
