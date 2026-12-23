// What the steps of the walk share: what they expect and wait for, the clients and
// the agents that stand in for the real ones, the temp folder of the run, and the
// phone.

import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { crc32, deflateSync } from "node:zlib";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { removeFolder } from "./remove-folder.mjs";

/**
 * Native menus that the main process builds are recorded in globalThis.recordedMenus
 * instead of shown: each is still a real menu, whose popup does nothing, so that the
 * menu bar of macOS, which opening a project builds again, still takes it. The menu
 * bar itself isn't recorded.
 */
export async function recordMenus(app) {
  await app.evaluate(({ Menu }) => {
    globalThis.recordedMenus = [];
    globalThis.buildMenu ??= Menu.buildFromTemplate.bind(Menu);
    Menu.buildFromTemplate = (template) => {
      const menu = globalThis.buildMenu(template);
      if (template[0]?.role !== "appMenu") {
        globalThis.recordedMenus.push(template);
        menu.popup = () => {};
      }
      return menu;
    };
  });
}

/** Has the window do a command of the menu, as the main process sends it. */
export function menuCommand(app, name) {
  return app.evaluate(
    ({ BrowserWindow }, name) =>
      BrowserWindow.getAllWindows()[0]?.webContents.send("menu-command", name),
    name,
  );
}

/** Opens what is behind the one button under the field of the chat, unless it is open. */
export async function openChatOptions(page) {
  if (!(await page.locator("#chat-options:popover-open").count())) {
    await page.click("#chat-options-open");
  }
}

/** Closes them again, as they lie over the end of the chat. */
export function closeChatOptions(page) {
  return page.evaluate(() =>
    document.querySelector("#chat-options").hidePopover(),
  );
}

/** Waits until the layers of the panel count so many objects together. */
export function layersList(page, count) {
  return page.waitForFunction(
    (n) =>
      [...document.querySelectorAll("#layers .layer .count")].reduce(
        (sum, cell) => sum + Number(cell.textContent),
        0,
      ) === n,
    count,
    { timeout: 5_000 },
  );
}

/** Where a point of the artboard is on the page, as the canvas shows it now. */
export async function pointOnPage(page, x, y) {
  const box = await page.locator("#canvas").boundingBox();
  const [scale, left, top] = (
    await page.$eval("#canvas", (canvas) => canvas.dataset.view)
  )
    .split(",")
    .map(Number);
  return [box.x + left + x * scale, box.y + top + y * scale];
}

/**
 * Waits until the view of the canvas rests: the same for a tenth of a second and for
 * five frames, which a busy computer draws later. The walk goes without motion, so the
 * view is where a command takes it with the next frame.
 */
export function viewRests(page) {
  return page.evaluate(
    () =>
      new Promise((done) => {
        const { dataset } = document.querySelector("#canvas");
        let view = null;
        let since = 0;
        let frames = 0;
        const look = (now) => {
          if (dataset.view !== view) {
            view = dataset.view;
            since = now;
            frames = 0;
          }
          frames += 1;
          if (frames > 5 && now - since >= 100) {
            done();
          } else {
            requestAnimationFrame(look);
          }
        };
        requestAnimationFrame(look);
      }),
  );
}

/** Fails with what the page shows instead of what it should. */
export function expect(ok, what) {
  if (!ok) {
    throw new Error(what);
  }
}

/** The variables that tmpdir() reads, on Windows and on the other systems. */
export const TEMP_VARIABLES = ["TEMP", "TMP", "TMPDIR"];

/**
 * The temp folder of this run alone, which test() makes in the system's and gives the
 * test and the app's main process as theirs: each file that a step or the app puts
 * into the temp folder lies beside this run's own, never beside those of a run started
 * at the same time, such as from another session, which a step that lists a folder
 * would see. It goes once the process ends, after the app closed.
 */
export let runTemp = "";
export function setRunTemp(value) {
  runTemp = value;
}

/**
 * Makes the temp folder of this run, and removes it when the process ends: after
 * e2e-app.mjs closed the app, as Windows removes no file that the app still holds. A
 * folder that stays all the same doesn't fail the test, which passed or failed before.
 */
export function makeRunTemp() {
  const folder = mkdtempSync(path.join(tmpdir(), "promptline-e2e-run-"));
  process.once("exit", () => {
    try {
      rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
    } catch (error) {
      console.warn(`The temp folder of the run stays: ${error.message}`);
    }
  });
  return folder;
}

/**
 * Removes the app's data of this run when the process ends, after e2e-app.mjs closed
 * the app: the folder `promptline-e2e-data-XXXXXX` that e2e-app.mjs of the blueprint
 * makes in the system's temp folder for PROMPTLINE_USER_DATA and leaves there, some
 * 10 MB a run. Only a folder of that name directly in the system's temp folder, never
 * the user's own data. A folder that stays all the same doesn't fail the test.
 */
export function removeRunData(folder, systemTemp) {
  const same = (one, other) =>
    process.platform === "win32"
      ? one.toLowerCase() === other.toLowerCase()
      : one === other;
  const resolved = path.resolve(folder);
  if (
    !path.basename(resolved).startsWith("promptline-e2e-data-") ||
    !same(path.dirname(resolved), path.resolve(systemTemp))
  ) {
    return;
  }
  process.once("exit", () => {
    try {
      rmSync(resolved, { recursive: true, force: true, maxRetries: 5 });
    } catch (error) {
      console.warn(`The app's data of the run stays: ${error.message}`);
    }
  });
}

/** The key that commands take, Cmd on a Mac and Ctrl elsewhere. */
export async function controlKey(page) {
  return (await page.evaluate(() => document.body.dataset.platform)) ===
    "darwin"
    ? "Meta"
    : "Control";
}

/** A rectangle of the walks of the check, outlined in black and without a fill. */
export function probeRect(id, name, layer, x, y, width, height, more = {}) {
  return {
    type: "add-object",
    layer,
    index: 0,
    object: {
      id,
      kind: "rect",
      name,
      transform: [1, 0, 0, 1, x, y],
      style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
      process: null,
      width,
      height,
      cornerRadius: 0,
      ...more,
    },
  };
}

/**
 * A layer that cuts and one that engraves, shown and open, whatever the drawing has:
 * the walks of the check add those it lacks, and get their ids to take them out again.
 */
export function probeLayers(page) {
  return page.evaluate(async () => {
    const shown = await window.app.document();
    const open = (layer) => layer.visible && !layer.locked;
    const cut = shown.layers.find(
      (layer) => open(layer) && layer.process === "cut",
    );
    const engrave = shown.layers.find(
      (layer) => open(layer) && layer.process === "engrave-vector",
    );
    const template = shown.layers[0];
    const made = [];
    if (!cut) {
      made.push({
        ...template,
        id: "probe-cut",
        name: "Probe cut",
        process: "cut",
        objects: [],
        visible: true,
        locked: false,
      });
    }
    if (!engrave) {
      made.push({
        ...template,
        id: "probe-engrave",
        name: "Probe engrave",
        process: "engrave-vector",
        objects: [],
        visible: true,
        locked: false,
      });
    }
    if (made.length > 0) {
      await window.app.edit(
        "Probe layers",
        made.map((layer, index) => ({ type: "add-layer", layer, index })),
      );
    }
    return {
      cut: cut?.id ?? "probe-cut",
      engrave: engrave?.id ?? "probe-engrave",
      made: made.map((layer) => layer.id),
    };
  });
}

/** Takes every object out of the drawing, and the layers that a walk added. */
export function clearProbes(page, layers) {
  return page.evaluate(async (made) => {
    const shown = await window.app.document();
    await window.app.edit("Clear the probes", [
      ...Object.keys(shown.objects).map((id) => ({
        type: "remove-object",
        id,
      })),
      ...made.map((id) => ({ type: "remove-layer", id })),
    ]);
  }, layers.made);
}

/**
 * Makes a stand-in for Claude Code the agent of the chat, with more settings where
 * given, and gives back what takes it away again.
 */
export async function useFakeClaude(page, more = {}) {
  const fakes = mkdtempSync(path.join(tmpdir(), "promptline-fake-claude-"));
  const script = fileURLToPath(
    new URL("./fixtures/fake-claude.mjs", import.meta.url),
  );
  const fakeClaude = path.join(
    fakes,
    process.platform === "win32" ? "fake-claude.cmd" : "fake-claude",
  );
  writeFileSync(
    fakeClaude,
    process.platform === "win32"
      ? `@node "${script}" %*\r\n`
      : `#!/bin/sh\nexec node "${script}" "$@"\n`,
  );
  chmodSync(fakeClaude, 0o755);
  await page.evaluate(
    ({ command, more }) =>
      window.app.setSettings({
        claudeCommand: command,
        chatAgent: "claude",
        ...more,
      }),
    { command: fakeClaude, more },
  );
  return async () => {
    await page.click('[data-panel="chat"]');
    await page.fill('.composer textarea[name="prompt"]', "");
    await page.evaluate(() =>
      window.app.setSettings({ claudeCommand: "promptline-no-such-agent" }),
    );
    await removeFolder(fakes);
    await page.evaluate(() => document.activeElement?.blur());
  };
}

/** A client connected to the MCP server of the app by the token of one allowed there. */
export async function connected(url, token, name) {
  const client = new Client({ name, version: "1.0.0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(url), {
      requestInit: { headers: { authorization: `Bearer ${token}` } },
    }),
  );
  return client;
}

/**
 * A client of the MCP server of the app, allowed under its name; null where another
 * Promptline open on this computer holds the port, which only the CI rules out.
 * Closed, it is no longer allowed, so that the list of the settings shows only the
 * clients that a step allows there.
 */
export async function mcpClient(page, name) {
  const allowed = await page.evaluate(
    (who) => window.app.allowMcpClient(who),
    name,
  );
  // Where a step closed the window first, the client went with the app's settings.
  const revoke = () =>
    page
      .evaluate((id) => window.app.revokeMcpClient(id), allowed.client.id)
      .catch((error) => {
        if (!page.isClosed()) {
          throw error;
        }
      });
  const { url } = await page.evaluate(() => window.app.mcpClients());
  if (url === null) {
    await revoke();
    return null;
  }
  const client = new Client({ name, version: "1.0.0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(url), {
      requestInit: { headers: { authorization: `Bearer ${allowed.token}` } },
    }),
  );
  const close = client.close.bind(client);
  client.close = async () => {
    await close();
    await revoke();
  };
  return client;
}

/**
 * Waits out the animation of macOS into full screen, during which the window ignores
 * the page leaving full screen again; other systems have none.
 */
export async function fullScreenSettled(page) {
  if (process.platform === "darwin") {
    await page.waitForTimeout(1500);
  }
}

/** What a tool of the MCP server answers, as JSON, or why it failed. */
export async function callTool(client, name, input = {}) {
  // Three minutes, as the app itself allows: a download of a model over a slow line, such
  // as the language data of read_text, took longer than the minute of the client.
  const answer = await client.callTool({ name, arguments: input }, undefined, {
    timeout: 180_000,
  });
  const text = answer.content.find((each) => each.type === "text")?.text;
  expect(!answer.isError, `${name} failed: ${text}`);
  return text?.startsWith("{") ? JSON.parse(text) : answer;
}

/**
 * The colours of a picture of PNG at points given as parts of its width and height,
 * each [red, green, blue], on white where it is clear.
 */
export function coloursAt(page, png, points) {
  return page.evaluate(
    async ({ png, points }) => {
      const image = new Image();
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = () => reject(new Error("The picture didn't load."));
        image.src = `data:image/png;base64,${png}`;
      });
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext("2d");
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, image.width, image.height);
      context.drawImage(image, 0, 0);
      return points.map(([x, y]) => [
        ...context.getImageData(
          Math.floor(x * image.width),
          Math.floor(y * image.height),
          1,
          1,
        ).data,
      ]);
    },
    { png, points },
  );
}

/** Drops a file of the disk onto the window, as one dragged from the Explorer or the Finder. */
export async function dropFile(page, file) {
  await page.evaluate(() => {
    const input = document.createElement("input");
    input.type = "file";
    input.id = "file-drop";
    input.hidden = true;
    document.body.append(input);
  });
  await page.setInputFiles("#file-drop", file);
  await page.evaluate(() => {
    const input = document.querySelector("#file-drop");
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
}

/** A PNG of noise, which packs as badly as a photo does, from a seed. */
export function noisePng(width, height, seed) {
  let state = seed;
  const row = width * 3 + 1;
  const raw = Buffer.alloc(row * height);
  for (let at = 0; at < raw.length; at += 1) {
    state = (Math.imul(state, 1103515245) + 12345) >>> 0;
    raw[at] = at % row === 0 ? 0 : state >>> 24;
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

/**
 * Opens the page of the phone in a window of its own, paired by the code of the sheet
 * of the window, which it leaves open; the window of the page, or null where the
 * phone goes untested.
 */
export async function pairPhone(page, app, size = { width: 390, height: 844 }) {
  if (!(process.env.CI || process.env.PROMPTLINE_PHONE_HOST === "127.0.0.1")) {
    return null;
  }
  await page.click('#titlebar [data-command="phone"]');
  await page.waitForSelector('#phone-sheet[open] #phone-form input[name="on"]');
  if (!(await page.evaluate(() => window.app.phone.status())).on) {
    await page.click('#phone-form input[name="on"]');
  }
  await page.waitForSelector("#phone-form .phone-qr", { timeout: 10_000 });
  const status = await page.evaluate(() => window.app.phone.status());
  const [phone] = await Promise.all([
    app.waitForEvent("window"),
    app.evaluate(
      ({ BrowserWindow }, { address, size }) => {
        const window = new BrowserWindow(size);
        void window.loadURL(address);
      },
      { address: `http://127.0.0.1:${status.port}/#${status.code}`, size },
    ),
  ]);
  await phone.waitForSelector('.link[data-state="on"]', { timeout: 10_000 });
  return phone;
}

/**
 * An address in a window of its own that keeps nothing, such as the page of the phone
 * against a stand-in, which paints even where another window lies over it.
 */
export async function phoneWindow(app, address) {
  const [window] = await Promise.all([
    app.waitForEvent("window"),
    app.evaluate(({ BrowserWindow }, address) => {
      globalThis.phoneWindows = (globalThis.phoneWindows ?? 0) + 1;
      const window = new BrowserWindow({
        width: 390,
        height: 760,
        useContentSize: true,
        webPreferences: {
          partition: `phone-page-${globalThis.phoneWindows}`,
          backgroundThrottling: false,
        },
      });
      // The app keeps its own windows from going to another address, which would keep
      // this one from loading its page anew, as the browser of a phone does.
      window.webContents.removeAllListeners("will-navigate");
      void window.loadURL(address);
    }, address),
  ]);
  return window;
}

/**
 * Closes the page of the phone, forgets each phone of the list, one at a time as the
 * list is drawn anew after each, turns the server off and closes the sheet.
 */
export async function unpairPhone(page, phone) {
  await phone.close();
  const removes = page.locator("#phone-form .phone-remove");
  for (let left = await removes.count(); left > 0; left -= 1) {
    await removes.first().click();
    await page.waitForFunction(
      (count) =>
        document.querySelectorAll("#phone-form .phone-remove").length < count,
      left,
      { timeout: 5_000 },
    );
  }
  await page.click('#phone-form input[name="on"]');
  await page.waitForFunction(
    async () => !(await window.app.phone.status()).on,
    null,
    { timeout: 5_000 },
  );
  await page.click('#phone-sheet .phone-done [type="submit"]');
  await page.waitForSelector("#phone-sheet", { state: "hidden" });
}

/**
 * The drawing once `check` holds for it, asked again and again from the test, which says
 * what it waited for where that never came.
 */
export async function documentWhen(page, check, ms, what) {
  let shown = null;
  await until(
    async () => {
      shown = await page.evaluate(() => window.app.document());
      return check(shown);
    },
    ms,
    what,
  );
  return shown;
}

/** Waits in the test, not in the page, until `check` holds, or fails after `ms`. */
export async function until(check, ms, what) {
  const end = Date.now() + ms;
  while (!(await check())) {
    if (Date.now() > end) {
      throw new Error(`Waited ${ms} ms in vain for ${what}.`);
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

/** The colours with their alpha of a picture at points given as parts of its width and height. */
export function rgbaAt(page, src, points) {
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
        pixels: points.map(([x, y]) => [
          ...context.getImageData(
            Math.min(image.width - 1, Math.floor(x * image.width)),
            Math.min(image.height - 1, Math.floor(y * image.height)),
            1,
            1,
          ).data,
        ]),
      };
    },
    { src, points },
  );
}

/**
 * Makes the chat talk to a stand-in for Claude Code in a folder, which says again what
 * it heard, so that a test sees what the agent reads, or another stand-in of the
 * fixtures by its name, which finds the folder in PROMPTLINE_STAND_IN_FOLDER; gives the
 * settings to put back.
 */
export async function useEchoAgent(page, folder, stand = "echo-claude") {
  const echo = fileURLToPath(
    new URL(`./fixtures/${stand}.mjs`, import.meta.url),
  );
  const echoClaude = path.join(
    folder,
    process.platform === "win32" ? `${stand}.cmd` : stand,
  );
  writeFileSync(
    echoClaude,
    process.platform === "win32"
      ? `@set "PROMPTLINE_STAND_IN_FOLDER=${folder}"\r\n@node "${echo}" %*\r\n`
      : `#!/bin/sh\nPROMPTLINE_STAND_IN_FOLDER="${folder}" exec node "${echo}" "$@"\n`,
  );
  chmodSync(echoClaude, 0o755);
  const { claudeCommand, chatAgent } = await page.evaluate(() =>
    window.app.settings(),
  );
  await page.evaluate(
    (command) =>
      window.app.setSettings({ claudeCommand: command, chatAgent: "claude" }),
    echoClaude,
  );
  return { claudeCommand, chatAgent };
}

/**
 * Waits until the agent said words in the chat of the window and its turn ended, as a
 * message sent while it works steers it, and files wait for the next message then.
 */
export async function agentSays(page, words) {
  try {
    await page.waitForFunction(
      (said) =>
        !document.body.classList.contains("thinking") &&
        [...document.querySelectorAll("#messages .message.agent")].some(
          (message) => message.textContent.includes(said),
        ),
      words,
      { timeout: 20_000 },
    );
  } catch {
    const seen = await page.evaluate(() => ({
      working: document.body.classList.contains("thinking"),
      waiting: document.querySelector(".pending-files")?.textContent ?? "",
      last: [...document.querySelectorAll("#messages .message")]
        .slice(-3)
        .map((each) => `${each.className}: ${each.textContent.slice(0, 400)}`),
    }));
    expect(false, `The agent didn't say "${words}": ${JSON.stringify(seen)}`);
  }
}

/** Draws a stroke with the mouse through points of the paper, each from 0 to 1. */
export async function sketchStroke(target, paper, points) {
  const box = await target.locator(paper).boundingBox();
  const at = ([x, y]) => [box.x + x * box.width, box.y + y * box.height];
  const [first, ...rest] = points.map(at);
  await target.mouse.move(...first);
  await target.mouse.down();
  await strayPointer(target, paper);
  for (const point of rest) {
    await target.mouse.move(...point, { steps: 5 });
  }
  await target.mouse.up();
}

/** Another pointer that moves over the bottom right corner of a paper, such as the palm beside a pen. */
export async function strayPointer(target, paper) {
  await target.locator(paper).evaluate((ink) => {
    const { right, bottom } = ink.getBoundingClientRect();
    ink.dispatchEvent(
      new PointerEvent("pointermove", {
        pointerId: 77,
        pointerType: "touch",
        clientX: right - 3,
        clientY: bottom - 3,
        bubbles: true,
      }),
    );
  });
}

/** What the agent heard last in the chat of the window, as it was written. */
export function lastHeard(page) {
  return page.evaluate(
    () =>
      [...document.querySelectorAll("#messages .message.agent")].at(-1)?.dataset
        .text ?? "",
  );
}

/** How many pixels of a part of the paper of a pad hold ink, the part from 0 to 1. */
export function inkIn(target, ink, part) {
  return target.$eval(
    ink,
    (canvas, [x, y, width, height]) => {
      const { data } = canvas
        .getContext("2d")
        .getImageData(
          Math.round(x * canvas.width),
          Math.round(y * canvas.height),
          Math.max(1, Math.round(width * canvas.width)),
          Math.max(1, Math.round(height * canvas.height)),
        );
      let inked = 0;
      for (let at = 3; at < data.length; at += 4) {
        inked += data[at] > 0 ? 1 : 0;
      }
      return inked;
    },
    part,
  );
}

/** A field of a protocol buffer: a number as a varint, else bytes or text by their length. */
export function protoField(field, value) {
  const varint = (number) => {
    const bytes = [];
    let rest = number;
    do {
      bytes.push((rest % 128) + (rest >= 128 ? 128 : 0));
      rest = Math.floor(rest / 128);
    } while (rest > 0);
    return Buffer.from(bytes);
  };
  if (typeof value === "number") {
    return Buffer.concat([varint(field * 8), varint(value)]);
  }
  const data = typeof value === "string" ? Buffer.from(value) : value;
  return Buffer.concat([varint(field * 8 + 2), varint(data.length), data]);
}
