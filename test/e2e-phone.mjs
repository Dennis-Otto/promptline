// Promptline Lite in the walk: the page of the phone, its messages to the agent, and
// its guide. test/e2e.mjs walks them.

import {
  chmodSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { viewerZoomSteps } from "./e2e-chat-pictures.mjs";
import { expect } from "./e2e-help.mjs";

/**
 * Messages that the phone sends while the agent works: one that the agent reads at its
 * next step goes into the chat of the phone as written while it worked; one that it
 * doesn't read shows on the phone at once, dashed with Read at the next step, as over
 * the field of the window, and goes when Stop ends the turn. A stand-in for Claude
 * Code waits in a tool, reads a message there, and keeps one that says "hold" unread.
 */
async function phoneSteerSteps(page, phone) {
  await page.waitForFunction(
    () => !document.body.classList.contains("thinking"),
    null,
    { timeout: 20_000 },
  );
  const fakes = mkdtempSync(path.join(tmpdir(), "promptline-fake-claude-"));
  const script = fileURLToPath(
    new URL("./fixtures/fake-claude.mjs", import.meta.url),
  );
  const fakeClaude = path.join(
    fakes,
    process.platform === "win32" ? "fake-claude.cmd" : "fake-claude",
  );
  // What the stand-in reads, to say why a turn didn't go as expected.
  const rows = path.join(fakes, "rows.log");
  writeFileSync(
    fakeClaude,
    process.platform === "win32"
      ? `@set "FAKE_CLAUDE_LOG=${rows}"\r\n@node "${script}" %*\r\n`
      : `#!/bin/sh\nFAKE_CLAUDE_LOG="${rows}" exec node "${script}" "$@"\n`,
  );
  chmodSync(fakeClaude, 0o755);
  const kept = await page.evaluate(() => window.app.settings());
  await page.evaluate(
    (command) =>
      window.app.setSettings({ claudeCommand: command, chatAgent: "claude" }),
    fakeClaude,
  );
  const write = async (words) => {
    await phone.fill('#composer textarea[name="prompt"]', words);
    await phone.click("#composer .send");
  };
  const steers = () =>
    phone.evaluate(() =>
      [...document.querySelectorAll("#messages .steer")].map((steer) => ({
        text: steer.querySelector(".steer-text")?.textContent,
        state: steer.querySelector(".steer-state")?.textContent,
      })),
    );
  const working = async () => {
    try {
      await page.waitForSelector("#messages .tool:not([data-ok])", {
        timeout: 20_000,
      });
    } catch {
      // What the window shows and the chat holds, and what the stand-in read.
      const seen = await page.evaluate(async () => ({
        shown: [...document.querySelectorAll("#messages > li")]
          .slice(-4)
          .map(
            (each) => `${each.className}: ${each.textContent.slice(0, 200)}`,
          ),
        logged: JSON.stringify(
          (await window.app.chatLog())?.entries?.slice(-3),
        ).slice(0, 1000),
      }));
      const read = existsSync(rows) ? readFileSync(rows, "utf8") : "nothing";
      expect(
        false,
        `No tool ran for the phone: ${JSON.stringify(seen)}; the stand-in: ${read.slice(-1500)}`,
      );
    }
  };
  try {
    await write("Draw a frame");
    await working();
    // One that the agent reads at its next step.
    await write("Make it blue");
    await phone.waitForFunction(
      () =>
        [...document.querySelectorAll("#messages .message.user.steered")].some(
          (message) =>
            message.textContent.includes("Make it blue") &&
            /^(Written while the agent worked|Während der Arbeit geschrieben)$/.test(
              message.querySelector(".steer-note")?.textContent ?? "",
            ),
        ) &&
        [...document.querySelectorAll("#messages .message.agent")].some(
          (reply) => reply.textContent.includes("Steered: Make it blue"),
        ),
      null,
      { timeout: 20_000 },
    );
    await page.waitForFunction(
      () => !document.body.classList.contains("thinking"),
      null,
      { timeout: 20_000 },
    );
    // One that it doesn't read: it shows on the phone at once, and goes when Stop on
    // the phone ends the turn, back into the field of the window.
    await write("Make it red");
    await working();
    await write("hold on");
    await phone
      .waitForFunction(
        () =>
          [...document.querySelectorAll("#messages .steer")].some(
            (steer) =>
              steer.querySelector(".steer-text")?.textContent === "hold on" &&
              /^(Read at the next step|Wird beim nächsten Schritt gelesen)$/.test(
                steer.querySelector(".steer-state")?.textContent ?? "",
              ),
          ),
        null,
        { timeout: 10_000 },
      )
      .catch(async () => {
        expect(
          false,
          `The phone waits with ${JSON.stringify(await steers())}.`,
        );
      });
    expect(
      (await steers()).length === 1,
      `The phone waits with ${JSON.stringify(await steers())}.`,
    );
    await phone.click("#composer .stop");
    await phone.waitForFunction(
      () => document.querySelectorAll("#messages .steer").length === 0,
      null,
      { timeout: 20_000 },
    );
    await page
      .waitForFunction(
        () =>
          !document.body.classList.contains("thinking") &&
          document.querySelector('.composer textarea[name="prompt"]').value ===
            "hold on",
        null,
        { timeout: 20_000 },
      )
      .catch(async () => {
        const seen = await page.evaluate(() => ({
          thinking: document.body.classList.contains("thinking"),
          field: document.querySelector('.composer textarea[name="prompt"]')
            .value,
          steers: document.querySelectorAll(".steers .steer").length,
        }));
        expect(false, `After Stop on the phone: ${JSON.stringify(seen)}.`);
      });
    await page.fill('.composer textarea[name="prompt"]', "");
  } finally {
    await page.evaluate(
      (settings) =>
        window.app.setSettings({
          claudeCommand: settings.claudeCommand,
          chatAgent: settings.chatAgent,
        }),
      kept,
    );
  }
}

/**
 * The phone in the home network: the sheet of the window turns it on, a window of the
 * size of a phone opens its page by the code of the QR code, sees the canvas, undoes
 * and redoes a step, and sends a message with a photo, which the chat of the window
 * sends as its own; taken off the list, the phone is asked to pair again. Only where
 * the server stays on this computer, in CI or with PROMPTLINE_PHONE_HOST=127.0.0.1,
 * so that no firewall asks on the computer of a developer.
 */
export async function phoneSteps(page, app) {
  if (!(process.env.CI || process.env.PROMPTLINE_PHONE_HOST === "127.0.0.1")) {
    console.log(
      "The phone goes untested here: PROMPTLINE_PHONE_HOST=127.0.0.1 tests it.",
    );
    return;
  }
  await page.click('#titlebar [data-command="phone"]');
  await page.waitForSelector('#phone-sheet[open] #phone-form input[name="on"]');
  await page.click('#phone-form input[name="on"]');
  await page.waitForSelector("#phone-form .phone-qr, #phone-form .refusal", {
    timeout: 10_000,
  });
  const status = await page.evaluate(() => window.app.phone.status());
  expect(
    status.on && status.port > 0 && status.code,
    `The phone is ${JSON.stringify({ ...status, code: Boolean(status.code) })}.`,
  );
  // The sheet is drawn anew once the server runs, and the keyboard stays at its switch.
  expect(
    await page.evaluate(() =>
      document.activeElement?.matches('#phone-form input[name="on"]'),
    ),
    "The switch of the phone lost the keyboard as the server started.",
  );
  const [phone] = await Promise.all([
    app.waitForEvent("window"),
    app.evaluate(({ BrowserWindow }, address) => {
      const window = new BrowserWindow({ width: 390, height: 844 });
      void window.loadURL(address);
    }, `http://127.0.0.1:${status.port}/#${status.code}`),
  ]);
  try {
    await phone.waitForSelector('.link[data-state="on"]', { timeout: 10_000 });
    expect(
      (await phone.evaluate(() => location.hash)) === "",
      "The page of the phone keeps the code in its address.",
    );
    // The sheet of the window counts the phone.
    await page.waitForFunction(
      () =>
        document
          .querySelector("#phone-form .phone-connected")
          ?.textContent.endsWith(": 1"),
      null,
      { timeout: 10_000 },
    );
    // The canvas, fitted to the phone, and undo and redo of a step from there.
    await phone.click('[data-tab="canvas"]');
    await phone.waitForSelector("#drawing .artboard");
    const drawn = await phone.evaluate(() => ({
      box: document.querySelector("#drawing").getAttribute("viewBox"),
      shapes: document.querySelectorAll("#drawing .drawing *").length,
    }));
    expect(
      /^-?[\d.]+ -?[\d.]+ [\d.]+ [\d.]+$/.test(drawn.box ?? "") &&
        drawn.shapes > 0,
      `The phone draws ${JSON.stringify(drawn)}.`,
    );
    const done = async () =>
      (await page.evaluate(() => window.app.history())).done.length;
    const steps = await done();
    await phone.click('[data-act="undo"]');
    await page.waitForFunction(
      async (count) => (await window.app.history()).done.length === count,
      steps - 1,
      { timeout: 5_000 },
    );
    await phone.click('[data-act="redo"]');
    await page.waitForFunction(
      async (count) => (await window.app.history()).done.length === count,
      steps,
      { timeout: 5_000 },
    );
    // A message with a photo of the phone: the window sends it, with the photo.
    await phone.click('[data-tab="chat"]');
    const png = await phone.evaluate(() => {
      const paper = document.createElement("canvas");
      paper.width = 64;
      paper.height = 48;
      const pen = paper.getContext("2d");
      pen.fillStyle = "#c08040";
      pen.fillRect(0, 0, 64, 48);
      return paper.toDataURL("image/png").split(",")[1];
    });
    await phone.setInputFiles('#composer input[type="file"]', {
      name: "bed.png",
      mimeType: "image/png",
      buffer: Buffer.from(png, "base64"),
    });
    await phone.waitForSelector("#photos .photo-chip");
    await phone.fill('#composer textarea[name="prompt"]', "From the sofa");
    await phone.click("#composer .send");
    await page.waitForFunction(
      () =>
        [...document.querySelectorAll("#messages .message.user")].some(
          (message) =>
            message.textContent.includes("From the sofa") &&
            message.textContent.includes("bed.jpg"),
        ),
      null,
      { timeout: 10_000 },
    );
    // The phone shows the message too, as the chat keeps it.
    await phone.waitForFunction(
      () =>
        [...document.querySelectorAll("#messages .message.user")].some(
          (message) => message.textContent.includes("From the sofa"),
        ),
      null,
      { timeout: 10_000 },
    );
    // The photo shows in the chat of the phone, small, and whole on a tap; a picture
    // chosen earlier in the chat comes with its message too, before this one.
    await phone.waitForFunction(
      () => {
        const small = [
          ...document.querySelectorAll("#messages .sent-pictures img"),
        ].at(-1);
        return small?.complete && small.naturalWidth > 0;
      },
      null,
      { timeout: 10_000 },
    );
    await phone
      .locator("#messages .message.user", { hasText: "From the sofa" })
      .locator(".sent-pictures [data-picture]")
      .click();
    await phone.waitForFunction(
      () => {
        const whole = document.querySelector("#viewer[open] .viewer-picture");
        return whole?.complete && whole.naturalWidth === 64;
      },
      null,
      { timeout: 10_000 },
    );
    // A photo zooms as an animation does, and the viewer closes from there.
    await viewerZoomSteps(phone, false);
    await phoneSteerSteps(page, phone);
    // Taken off the list, the phone is asked to pair again.
    await page.click("#phone-form .phone-remove");
    await phone.waitForSelector("#pair:not([hidden])", { timeout: 10_000 });
    await page.waitForSelector("#phone-form .phone-list", {
      state: "detached",
    });
    expect(
      (await phone.evaluate(() => document.body.dataset.paired)) === "false",
      "The page that isn't paired shows the chat.",
    );
    // As an app on the home screen, which has no cookie of the browser: the six
    // digits of the sheet pair it, after a wrong code that it says is wrong.
    const { short } = await page.evaluate(() => window.app.phone.status());
    await page.waitForFunction(
      (digits) =>
        document
          .querySelector("#phone-form .phone-short")
          ?.textContent.replace(" ", "") === digits,
      short,
      { timeout: 5_000 },
    );
    await phone.fill(
      '#pair-form input[name="code"]',
      short === "000000" ? "000001" : "000000",
    );
    await phone.click("#pair-form .pair-button");
    await phone.waitForSelector(".pair-wrong:not([hidden])", {
      timeout: 5_000,
    });
    await phone.fill(
      '#pair-form input[name="code"]',
      `${short.slice(0, 3)} ${short.slice(3)}`,
    );
    await phone.click("#pair-form .pair-button");
    await phone.waitForFunction(
      () =>
        document.body.dataset.paired === "true" &&
        document.querySelector("#pair").hidden &&
        document.querySelector(".pair-wrong").hidden,
      null,
      { timeout: 10_000 },
    );
    await page.waitForSelector("#phone-form .phone-list li", {
      timeout: 10_000,
    });
    // What puts the page on the home screen.
    const manifest = await phone.evaluate(async () => {
      const answer = await fetch("/manifest.webmanifest");
      const icon = await fetch("/apple-touch-icon.png");
      return {
        ...(await answer.json()),
        icon: icon.headers.get("content-type"),
        link: document.querySelector('link[rel="manifest"]')?.href,
      };
    });
    expect(
      manifest.name === "Promptline Lite" &&
        manifest.display === "standalone" &&
        manifest.icon === "image/png" &&
        manifest.link.endsWith("/manifest.webmanifest"),
      `The manifest of the phone: ${JSON.stringify(manifest)}.`,
    );
    // The page carries its build: in a meta, and in the addresses of its script and
    // its style, which the phone keeps.
    const kept = await phone.evaluate(() => ({
      build: document.querySelector('meta[name="promptline-build"]')?.content,
      script: document
        .querySelector('script[type="module"]')
        ?.getAttribute("src"),
      style: document
        .querySelector('link[rel="stylesheet"]')
        ?.getAttribute("href"),
    }));
    expect(
      /^[0-9a-f]{12}$/.test(kept.build ?? "") &&
        kept.script === `/phone.js?v=${kept.build}` &&
        kept.style === `/phone.css?v=${kept.build}`,
      `The page of the phone carries ${JSON.stringify(kept)}.`,
    );
    // Promptline stops serving the phone, as when it is closed: after a moment the
    // page says that it can't reach it. Opened then, from the home screen, the page
    // comes from what the phone kept, not black, and says so too.
    await page.click('#phone-form input[name="on"]');
    await page.waitForFunction(
      async () => !(await window.app.phone.status()).on,
      null,
      { timeout: 5_000 },
    );
    await phone.waitForSelector(".away:not([hidden])", { timeout: 15_000 });
    await phone.goto(`http://127.0.0.1:${status.port}/`);
    await phone.waitForSelector(".away:not([hidden])", { timeout: 15_000 });
    const away = await phone.evaluate(() => ({
      said: document.querySelector(".away-text")?.textContent,
      build: document.querySelector('meta[name="promptline-build"]')?.content,
    }));
    expect(
      /Promptline/.test(away.said ?? "") && away.build === kept.build,
      `The page opened while Promptline is off shows ${JSON.stringify(away)}.`,
    );
  } finally {
    await phone.close();
  }
  if ((await page.evaluate(() => window.app.phone.status())).on) {
    await page.click('#phone-form input[name="on"]');
    await page.waitForFunction(
      async () => !(await window.app.phone.status()).on,
      null,
      { timeout: 5_000 },
    );
  }
  await page.click('#phone-sheet .phone-done [type="submit"]');
  await page.waitForSelector("#phone-sheet", { state: "hidden" });
}

/**
 * The guide of the chat on the phone: a card as in the window, whose Open shows the
 * PDF and whose Download saves it, by a link that holds without the cookie of the
 * page, as the browser that opens a PDF has none.
 */
export async function phoneGuideSteps(page, app) {
  if (!(process.env.CI || process.env.PROMPTLINE_PHONE_HOST === "127.0.0.1")) {
    return;
  }
  await page.click('#titlebar [data-command="phone"]');
  await page.waitForSelector('#phone-sheet[open] #phone-form input[name="on"]');
  await page.click('#phone-form input[name="on"]');
  await page.waitForFunction(
    async () => {
      const status = await window.app.phone.status();
      return status.on && status.port > 0 && status.code;
    },
    null,
    { timeout: 10_000 },
  );
  const status = await page.evaluate(() => window.app.phone.status());
  const [phone] = await Promise.all([
    app.waitForEvent("window"),
    app.evaluate(({ BrowserWindow }, address) => {
      const window = new BrowserWindow({ width: 390, height: 844 });
      void window.loadURL(address);
    }, `http://127.0.0.1:${status.port}/#${status.code}`),
  ]);
  try {
    await phone.waitForSelector('.link[data-state="on"]', { timeout: 10_000 });
    const card = phone.locator("#messages .message.download").last();
    await card.waitFor({ timeout: 10_000 });
    const shown = await card.evaluate((each) => ({
      name: each.querySelector(".download-name")?.textContent,
      size: each.querySelector(".download-size")?.textContent,
      open: each.querySelector(".download-open")?.getAttribute("href"),
      openText: each.querySelector(".download-open")?.textContent,
      save: each.querySelector(".download-save")?.getAttribute("href"),
      saveAs: each.querySelector(".download-save")?.getAttribute("download"),
    }));
    expect(
      shown.name === "Kugel.pdf" &&
        /^PDF · \d/.test(shown.size ?? "") &&
        /^\/file\/[0-9a-f]{24}\/[\w-]{32}\/Kugel\.pdf$/.test(
          shown.open ?? "",
        ) &&
        shown.save === `${shown.open}?save=1` &&
        shown.saveAs === "Kugel.pdf",
      `The phone shows the guide as ${JSON.stringify(shown)}.`,
    );
    // Without the cookie of the page, as Safari opens it from the app on the home
    // screen: Open shows the PDF, Download saves it, and a forged link gets nothing.
    const base = `http://127.0.0.1:${status.port}`;
    const opened = await fetch(`${base}${shown.open}`);
    const head = Buffer.from(await opened.arrayBuffer()).subarray(0, 5);
    const saved = await fetch(`${base}${shown.save}`);
    await saved.arrayBuffer();
    const forged = await fetch(
      `${base}${shown.open.replace(/\/[\w-]{32}\//, `/${"A".repeat(32)}/`)}`,
    );
    await forged.arrayBuffer();
    const got = {
      opened: opened.status,
      type: opened.headers.get("content-type"),
      shown: opened.headers.get("content-disposition"),
      head: head.toString(),
      saved: saved.headers.get("content-disposition"),
      forged: forged.status,
    };
    expect(
      got.opened === 200 &&
        got.type === "application/pdf" &&
        got.shown?.startsWith("inline;") &&
        got.head === "%PDF-" &&
        got.saved?.startsWith("attachment;") &&
        got.forged === 404,
      `The guide came to the phone as ${JSON.stringify(got)}.`,
    );
    await guideOnPhoneSteps(phone, card);
  } finally {
    await phone.close();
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
 * The guide step by step on the phone, from the button of its card: a step a screen
 * with its picture, its parts and its tip or caution; Next, Back and a swipe on the
 * picture; a tick; what you need one tap away; closed and opened again, it resumes
 * where the user was, with the tick; Next on the last step closes it.
 */
async function guideOnPhoneSteps(phone, card) {
  const steps = card.locator(".download-steps");
  await steps.click();
  await phone.waitForSelector('#guide[open][data-step="1"]', {
    timeout: 10_000,
  });
  await phone.waitForFunction(
    () => {
      const picture = document.querySelector("#guide .guide-picture");
      return picture?.complete && picture.naturalWidth > 0;
    },
    null,
    { timeout: 10_000 },
  );
  const shownStep = () =>
    phone.evaluate(() => {
      const sheet = document.querySelector("#guide");
      return {
        step: sheet.dataset.step,
        count: sheet.querySelector(".guide-count")?.textContent,
        marks: [...sheet.querySelectorAll(".guide-mark")].map((mark) =>
          [...mark.classList].filter((name) => name !== "guide-mark").join(" "),
        ),
        parts: [...sheet.querySelectorAll(".guide-uses .guide-letter")].map(
          (letter) => letter.textContent,
        ),
        tip: sheet.querySelector(".guide-note.tip span")?.textContent,
        warning: sheet.querySelector(".guide-note.warning span")?.textContent,
        back: sheet.querySelector(".guide-back").disabled,
        tick: sheet.querySelector(".guide-tick").getAttribute("aria-pressed"),
        title: sheet.querySelector(".guide-title")?.textContent,
      };
    });
  const first = await shownStep();
  expect(
    first.title === "Kugel" &&
      /1\D+2/.test(first.count ?? "") &&
      first.marks.join("|") === "here|" &&
      first.parts.join() === "A" &&
      first.tip === "Glatte Seite oben." &&
      first.back &&
      first.tick === "false",
    `The phone shows the first step as ${JSON.stringify(first)}.`,
  );
  await phone.click("#guide .guide-next");
  await phone.waitForSelector('#guide[data-step="2"]');
  const second = await shownStep();
  expect(
    second.warning === "Nicht zu fest ziehen." && !second.back,
    `The phone shows the second step as ${JSON.stringify(second)}.`,
  );
  await phone.click("#guide .guide-back");
  await phone.waitForSelector('#guide[data-step="1"]');
  await phone.click("#guide .guide-tick");
  await phone.waitForSelector('#guide .guide-tick[aria-pressed="true"]');
  // A swipe to the left on the picture goes on, as a finger does.
  const stage = await phone.locator("#guide .guide-stage").boundingBox();
  const middle = {
    x: stage.x + stage.width / 2,
    y: stage.y + stage.height / 2,
  };
  await phone.mouse.move(middle.x + 90, middle.y);
  await phone.mouse.down();
  await phone.mouse.move(middle.x - 90, middle.y, { steps: 6 });
  await phone.mouse.up();
  await phone.waitForSelector('#guide[data-step="2"]', { timeout: 5_000 });
  // What you need, one tap away: the parts with their outlines.
  await phone.click("#guide .guide-need-open");
  await phone.waitForSelector(
    "#guide .guide-need:not([hidden]) .guide-need-part",
  );
  await phone.waitForFunction(
    () => {
      const outline = document.querySelector("#guide .guide-need-outline");
      return outline?.complete && outline.naturalWidth > 0;
    },
    null,
    { timeout: 10_000 },
  );
  const need = await phone.evaluate(() => ({
    parts: document.querySelectorAll("#guide .guide-need-part").length,
    tools: [...document.querySelectorAll("#guide .guide-tools li")].map(
      (tool) => tool.textContent,
    ),
  }));
  expect(
    need.parts >= 1 && need.tools.join() === "Faden",
    `What you need on the phone shows ${JSON.stringify(need)}.`,
  );
  await phone.click("#guide .guide-need-close");
  await phone.click("#guide .guide-close");
  await phone.waitForSelector("#guide:not([open])", { state: "attached" });
  // Opened again, it resumes at the step where the user was, the tick kept.
  await steps.click();
  await phone.waitForSelector('#guide[open][data-step="2"]', {
    timeout: 10_000,
  });
  const resumed = await shownStep();
  expect(
    resumed.marks.join("|") === "ticked|here" && /2\D+2/.test(resumed.count),
    `The guide opened again at ${JSON.stringify(resumed)}.`,
  );
  await phone.click("#guide .guide-next");
  await phone.waitForSelector("#guide:not([open])", { state: "attached" });
}
