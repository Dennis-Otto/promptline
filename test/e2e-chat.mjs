// The chat in the walk: its field, its answers and their undo, the limits of a plan,
// and an agent that stalls. test/e2e.mjs walks them.

import {
  chmodSync,
  existsSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MESSAGES } from "../src/shared/i18n.ts";
import {
  agentSays,
  closeChatOptions,
  expect,
  openChatOptions,
  pairPhone,
  unpairPhone,
  until,
  useEchoAgent,
  useFakeClaude,
} from "./e2e-help.mjs";
import { removeFolder } from "./remove-folder.mjs";

/**
 * The field of the chat and its answers: files as chips, a message that fails, steps folded, and a message that steers the agent.
 */
export async function composerSteps(page, app) {
  // The layers, from the top, and the icons of Lucide in place of their placeholders.
  const layers = await page.$$eval("#layers .layer .name", (names) =>
    names.map((name) => name.textContent),
  );
  expect(
    layers.join() === "Engrave,Cut",
    `The panel of the layers lists ${layers.join(", ")}`,
  );
  const placeholders = await page.$$eval(
    "i[data-lucide]",
    (icons) => icons.length,
  );
  expect(placeholders === 0, `${placeholders} icons were not drawn.`);
  // The empty field is one line high beside its buttons, whose example fits in either
  // language.
  for (const locale of ["de", "en"]) {
    const high = await page.$eval(
      '.composer textarea[name="prompt"]',
      (field, words) => {
        field.placeholder = words;
        return field.clientHeight;
      },
      MESSAGES[locale]["chat.placeholder"],
    );
    expect(
      high < 40,
      `The empty field of the chat is ${high} px high (${locale}).`,
    );
  }

  // A file chosen for the chat waits as a chip above the field, which its button takes
  // off again.
  await page.setInputFiles('.composer input[name="files"]', {
    name: "sketch.png",
    mimeType: "image/png",
    buffer: Buffer.from("png"),
  });
  await page.waitForSelector(".pending-files .pending-file", {
    timeout: 5_000,
  });
  await page.click(".pending-files .remove-file");
  await page.waitForSelector(".pending-files .pending-file", {
    state: "detached",
    timeout: 5_000,
  });
  // The field keeps the focus for the message; the keys of the tools need it gone.
  expect(
    await page.evaluate(
      () => document.activeElement?.getAttribute("name") === "prompt",
    ),
    "Taking a file off didn't give the field of the message the focus.",
  );
  // The parts of a large project at once, 52 SVG files: 50 wait as chips, and one
  // line of the chat names the two left out, not a line for each.
  const failuresBefore = await page.$$eval(
    "#messages .message.failure",
    (lines) => lines.length,
  );
  await page.setInputFiles(
    '.composer input[name="files"]',
    Array.from({ length: 52 }, (_, n) => ({
      name: `${String(n).padStart(2, "0")}_Teil.svg`,
      mimeType: "image/svg+xml",
      buffer: Buffer.from("<svg/>"),
    })),
  );
  await page.waitForFunction(
    () =>
      document.querySelectorAll(".pending-files .pending-file").length === 50,
    null,
    { timeout: 5_000 },
  );
  const leftOut = await page.$$eval("#messages .message.failure", (lines) =>
    lines.map((line) => line.textContent),
  );
  expect(
    leftOut.length === failuresBefore + 1 &&
      /50.*50_Teil\.svg, 51_Teil\.svg\.$/.test(leftOut.at(-1)),
    `52 files left ${JSON.stringify(leftOut.slice(failuresBefore))} in the chat.`,
  );
  for (let left = 50; left > 0; left -= 1) {
    await page.click(".pending-files .remove-file");
  }
  await page.waitForFunction(
    () =>
      document.querySelectorAll(".pending-files .pending-file").length === 0,
    null,
    { timeout: 5_000 },
  );
  await page.evaluate(() => document.activeElement?.blur());
  // Shift+Enter starts a new line of the message, which stays unsent.
  await page.focus('.composer textarea[name="prompt"]');
  await page.keyboard.type("A box");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("with a lid");
  const lines = await page.evaluate(() => ({
    value: document.querySelector('textarea[name="prompt"]').value,
    sent: document.querySelectorAll("#messages .message.user").length,
  }));
  expect(
    lines.value === "A box\nwith a lid" && lines.sent === 0,
    `Shift+Enter made ${JSON.stringify(lines)}.`,
  );
  await page.fill('.composer textarea[name="prompt"]', "");
  await page.evaluate(() => document.activeElement?.blur());

  // The pace under the chat is a setting, kept as soon as it is chosen.
  const pace = await page.evaluate(
    async () => (await window.app.settings()).chatEffort,
  );
  for (const chosen of ["low", pace]) {
    await openChatOptions(page);
    await page.selectOption("#chat-effort", chosen);
    await page.waitForFunction(
      async (value) => (await window.app.settings()).chatEffort === value,
      chosen,
      { timeout: 5_000 },
    );
  }
  await closeChatOptions(page);

  // A message to an agent that doesn't start fails, and Send again sends it once more,
  // each time as a message of its own with one button to send it again; a command
  // that no system has keeps Claude Code out of the test.
  await page.evaluate(() =>
    window.app.setSettings({ claudeCommand: "promptline-no-such-agent" }),
  );
  await page.fill('.composer textarea[name="prompt"]', "Hello");
  await page.press('.composer textarea[name="prompt"]', "Enter");
  await page.waitForSelector("#messages .retry-row .retry", {
    timeout: 20_000,
  });
  await page.$eval("#messages .retry-row .retry", (button) => button.click());
  await page.waitForFunction(
    () =>
      document.querySelectorAll("#messages .message.user").length === 2 &&
      document.querySelectorAll("#messages .retry-row").length === 1 &&
      !document.body.classList.contains("thinking"),
    null,
    { timeout: 20_000 },
  );
  // What it lacks is said with the button that opens the setup.
  await page.locator("#messages .message.failure .chat-setup").last().click();
  await page.waitForSelector("#setup-sheet[open]", { timeout: 5_000 });
  await page.click('#setup-sheet [data-setup="done"]');
  await page.waitForSelector("#setup-sheet", {
    state: "hidden",
    timeout: 5_000,
  });
  // A reply of the agent has a button that copies it as it was written.
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.webContents.send("chat-event", {
      type: "text",
      text: "A **box** of 3 mm",
    }),
  );
  await page.hover("#messages .message.agent:last-child");
  await page.$eval("#messages .message.agent:last-child .copy", (button) =>
    button.click(),
  );
  await page.waitForSelector(
    '#messages .message.agent:last-child .copy[data-copied="true"]',
    { timeout: 5_000 },
  );
  const copied = await app.evaluate(({ clipboard }) => clipboard.readText());
  expect(copied === "A **box** of 3 mm", `The reply copied as "${copied}".`);
  // A screen reader says the whole message, from a log beside the list.
  const said = await page.$eval(
    "#chat-status > :last-child",
    (line) => line.textContent,
  );
  expect(said === "A box of 3 mm", `The screen reader says "${said}".`);
  // The steps of an answer that ended fold behind one row, but not the one that failed;
  // the row shows them by the keyboard, and the search of the chat opens it.
  const steps = ["get_document", "add_text", "align_objects", "nest_objects"];
  await app.evaluate(({ BrowserWindow }, names) => {
    for (const [at, name] of [...names, "check_document"].entries()) {
      const id = `folded-${at}`;
      const tell = (chat) =>
        BrowserWindow.getAllWindows()[0]?.webContents.send("chat-event", chat);
      tell({ type: "tool", id, name, input: {} });
      tell({
        type: "tool-result",
        id,
        ok: name !== "check_document",
        text: "{}",
      });
    }
  }, steps);
  const foldButton =
    "#messages .step-fold:has(+ [data-call='folded-0']) button";
  const foldSeen = () =>
    page.evaluate((button) => {
      const fold = document.querySelector(button);
      const shown = (at) =>
        document
          .querySelector(`#messages [data-call="folded-${at}"]`)
          ?.checkVisibility() === true;
      return `${fold?.textContent} ${fold?.getAttribute("aria-expanded")} ${[0, 3, 4].map(shown).join()}`;
    }, foldButton);
  await page.waitForSelector(foldButton, { timeout: 5_000 });
  const closed = await foldSeen();
  await page.focus(foldButton);
  await page.keyboard.press("Enter");
  const open = await foldSeen();
  await page.keyboard.press("Enter");
  await page.fill(".chat-find input", "Align objects");
  await page.waitForFunction(
    () =>
      document
        .querySelector('#messages [data-call="folded-2"]')
        ?.checkVisibility(),
    null,
    { timeout: 5_000 },
  );
  await page.press(".chat-find input", "Escape");
  expect(
    closed === "4 steps false false,false,true" &&
      open === "4 steps true true,true,true",
    `The steps of the answer show as ${closed}, then ${open}.`,
  );
  // A chat longer than its panel shows the newest reply whole, with the space below it,
  // apart from the dots of the agent at work.
  await page.evaluate(() => {
    document.querySelector("#messages").style.maxHeight = "120px";
    document.body.classList.add("thinking");
  });
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.webContents.send("chat-event", {
      type: "text",
      text: "The train: wheels of module 1.5, each turned so that its teeth stand in the gaps of the one before.",
    }),
  );
  await page.waitForFunction(
    () => document.querySelectorAll("#messages .message.agent").length >= 2,
    null,
    { timeout: 5_000 },
  );
  const spacing = await page.evaluate(async () => {
    const list = document.querySelector("#messages");
    // The reply comes in with a short movement up, which has to end first.
    await Promise.all(
      list.lastElementChild.getAnimations().map((each) => each.finished),
    );
    const reply = list.lastElementChild.getBoundingClientRect();
    const dots = document
      .querySelector(".working .dots")
      .getBoundingClientRect();
    return {
      below: list.scrollHeight - list.scrollTop - list.clientHeight,
      gap: dots.top - reply.bottom,
      scrolls: list.scrollHeight > list.clientHeight,
    };
  });
  // The row under a finished answer takes its buttons once the state of the history
  // comes, after the row itself: the list at its end goes on to them.
  const ended = async (channel, sent, shown) => {
    await app.evaluate(
      ({ BrowserWindow }, [to, message]) =>
        BrowserWindow.getAllWindows()[0]?.webContents.send(to, message),
      [channel, sent],
    );
    await page.waitForSelector(`#messages .turn-row:last-child ${shown}`, {
      state: "attached",
      timeout: 5_000,
    });
    return page.evaluate(() => {
      const list = document.querySelector("#messages");
      return {
        below: list.scrollHeight - list.scrollTop - list.clientHeight,
        height: list.lastElementChild.clientHeight,
      };
    });
  };
  const bare = await ended(
    "chat-event",
    { type: "changes", turn: "e2e-answer", count: 3 },
    ".turn-text",
  );
  const filled = await ended(
    "turns-changed",
    { "e2e-answer": { done: true, later: 0 } },
    ".undo-answer",
  );
  await page.evaluate(() => {
    document.querySelector("#messages .turn-row:last-child").remove();
    document.querySelector("#messages").style.maxHeight = "";
    document.body.classList.remove("thinking");
  });
  expect(
    spacing.scrolls && spacing.below <= 1 && spacing.gap >= 8,
    `The newest reply touches the dots of the agent at work: ${JSON.stringify(spacing)}`,
  );
  expect(
    bare.below <= 1 && filled.height > bare.height && filled.below <= 1,
    `The chat stayed above the buttons of its newest answer: ${JSON.stringify({ bare, filled })}`,
  );
  // While the agent works, a message steers it: Send comes back beside Stop, the
  // message waits over the field, and goes into the chat where the agent read it, at
  // its next step. A stand-in for Claude Code keeps Claude Code out of the test.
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
    (command) =>
      window.app.setSettings({ claudeCommand: command, chatAgent: "claude" }),
    fakeClaude,
  );
  const prompt = '.composer textarea[name="prompt"]';
  await page.fill(prompt, "Draw a frame");
  await page.press(prompt, "Enter");
  await page.waitForSelector("#messages .tool:not([data-ok])", {
    timeout: 20_000,
  });
  const working = await page.evaluate(() => ({
    thinking: document.body.classList.contains("thinking"),
    placeholder: document.querySelector('.composer textarea[name="prompt"]')
      .placeholder,
    send: getComputedStyle(document.querySelector('.composer [type="submit"]'))
      .display,
  }));
  expect(
    working.thinking &&
      working.placeholder ===
        "Write in between: the agent reads it at its next step…" &&
      working.send === "none",
    `The field while the agent works: ${JSON.stringify(working)}.`,
  );
  // A picture goes with it, as with any message: Send comes back for it alone too.
  await page.setInputFiles('.composer input[name="files"]', {
    name: "Blau.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    ),
  });
  await page.waitForSelector(".pending-files .pending-file", {
    timeout: 5_000,
  });
  const sendForFile = await page.$eval(
    '.composer [type="submit"]',
    (button) => getComputedStyle(button).display !== "none",
  );
  expect(sendForFile, "Send didn't come back for a file in between.");
  await page.fill(prompt, "Make it blue");
  const sendBack = await page.$eval(
    '.composer [type="submit"]',
    (button) => getComputedStyle(button).display !== "none",
  );
  expect(sendBack, "Send didn't come back for a message in between.");
  await page.press(prompt, "Enter");
  await page.waitForFunction(
    () =>
      document.querySelector("#messages .message.user.steered")?.dataset
        .prompt === "Make it blue" &&
      [...document.querySelectorAll("#messages .message.agent")].some(
        (reply) => reply.dataset.text === "Steered: Make it blue with image",
      ) &&
      !document.body.classList.contains("thinking") &&
      document.querySelectorAll(".steers .steer").length === 0,
    null,
    { timeout: 20_000 },
  );
  // The picture went with it: the agent saw it, and the chat shows it with the message.
  const steeredFiles = await page.evaluate(() => ({
    sent: [
      ...document.querySelectorAll(
        "#messages .message.user.steered .sent-file .file-name",
      ),
    ].map((name) => name.textContent),
    waiting: document.querySelectorAll(".pending-files .pending-file").length,
  }));
  expect(
    steeredFiles.sent.join("|") === "Blau.png" && steeredFiles.waiting === 0,
    `The picture of the message in between: ${JSON.stringify(steeredFiles)}.`,
  );
  const steeredNote = await page.textContent(
    "#messages .message.user.steered .steer-note",
  );
  expect(
    steeredNote === "Written while the agent worked",
    `The message read in between says "${steeredNote}".`,
  );
  // The answers that the agent offered stand over the field in place of the quick
  // actions, out of its message; a click sends one.
  const answers = await page.evaluate(() => ({
    replies: [...document.querySelectorAll(".quick-actions .reply")].map(
      (chip) => chip.textContent,
    ),
    words: [...document.querySelectorAll("#messages .message.agent")]
      .map((reply) => reply.textContent)
      .join(" "),
  }));
  expect(
    answers.replies.join("|") === "Make it red|Keep it" &&
      !answers.words.includes("replies"),
    `The answers offered: ${JSON.stringify(answers)}.`,
  );
  // One that the agent didn't read when Stop ended the turn waits over the field
  // until then, and comes back into the field.
  await page.click('.quick-actions .reply[data-reply="0"]');
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll("#messages .message.user")].some(
        (message) => message.dataset.prompt === "Make it red",
      ) && document.querySelectorAll(".quick-actions .reply").length === 0,
    null,
    { timeout: 10_000 },
  );
  await page.waitForSelector("#messages .tool:not([data-ok])", {
    timeout: 20_000,
  });
  await page.fill(prompt, "hold on");
  await page.press(prompt, "Enter");
  await page.waitForFunction(
    () =>
      document.querySelector(".steers .steer .steer-text")?.textContent ===
        "hold on" &&
      document.querySelector(".steers .steer .steer-state")?.textContent ===
        "Read at the next step",
    null,
    { timeout: 5_000 },
  );
  await page.click(".composer .stop");
  await page.waitForFunction(
    () =>
      !document.body.classList.contains("thinking") &&
      document.querySelector('.composer textarea[name="prompt"]').value ===
        "hold on" &&
      document.querySelectorAll(".steers .steer").length === 0,
    null,
    { timeout: 20_000 },
  );
  const placeholderAfter = await page.getAttribute(prompt, "placeholder");
  expect(
    placeholderAfter === "Draw a box of 10 × 8 cm…",
    `After the turn the field says "${placeholderAfter}".`,
  );
  await page.fill(prompt, "");
  await page.evaluate(() =>
    window.app.setSettings({ claudeCommand: "promptline-no-such-agent" }),
  );
  await removeFolder(fakes);
}

/**
 * A turn that hangs, as a user goes: a stand-in for Claude Code that says nothing for
 * two seconds brings the word that it says nothing, with Try again and Stop; tried
 * again, the agent starts anew and says nothing again, and Stop ends the turn.
 */
export async function stallSteps(page, app) {
  const done = await useFakeClaude(page);
  await page.click('[data-panel="chat"]');
  const prompt = '.composer textarea[name="prompt"]';
  await app.evaluate(() => {
    process.env.PROMPTLINE_STALL_MS = "2000";
  });
  await page.fill(prompt, "hold still");
  await page.press(prompt, "Enter");
  await page.waitForSelector("#messages .stall-row", { timeout: 20_000 });
  const stalled = await page.textContent("#messages .stall-row span");
  expect(
    stalled === "No answer for 2 s.",
    `A turn that hangs says "${stalled}".`,
  );
  await page.click("#messages .stall-row .stall-retry");
  await page.waitForSelector("#messages .stall-row", {
    state: "detached",
    timeout: 5_000,
  });
  await page.waitForSelector("#messages .stall-row", { timeout: 20_000 });
  await page.click("#messages .stall-row .stall-stop");
  await page.waitForFunction(
    () =>
      !document.body.classList.contains("thinking") &&
      !document.querySelector("#messages .stall-row"),
    null,
    { timeout: 20_000 },
  );
  await app.evaluate(() => {
    delete process.env.PROMPTLINE_STALL_MS;
  });
  await done();
}

/**
 * An answer of the agent taken back as a whole, as a user goes: a stand-in for Claude
 * Code draws three parts in three steps of one answer, which the window draws as they
 * come. The row under the answer offers Before, held to see the drawing without them,
 * and Undo This Answer's Changes, which takes all three back in one step, the canvas
 * following at once; Bring Them Back brings them back as one step, and undo and redo
 * take that step as any other. With a step of the user after the answer, the window
 * asks first, then both go back in one step. On the phone the row under the answer
 * offers the same. In German, whose words are longest.
 */
export async function answerUndoSteps(page, app) {
  if ((await page.evaluate(() => window.app.mcpClients())).url === null) {
    console.log(
      "Undo of an answer goes untested here: another Promptline holds the port of MCP.",
    );
    return;
  }
  const home = mkdtempSync(path.join(tmpdir(), "promptline-answer-"));
  const restore = await useEchoAgent(page, home, "steps-claude");
  const { selfCheck, language } = await page.evaluate(() =>
    window.app.settings(),
  );
  await page.evaluate(() =>
    window.app.setSettings({ selfCheck: false, language: "de" }),
  );
  // The layer that the agent put its parts on, which the user hides in between.
  let partsLayer;
  const parts = () =>
    page.evaluate(async () =>
      Object.values((await window.app.document()).objects)
        .map((object) => object.name)
        .filter((name) => /^Teil \d$/.test(name))
        .sort(),
    );
  const drawnParts = () =>
    page.$eval("#canvas", (canvas) => Number(canvas.dataset.objects));
  const history = () =>
    page.evaluate(async () => {
      const { done, undone } = await window.app.history();
      return {
        done: done.length,
        last: done.at(-1)?.label,
        undone: undone.length,
        next: undone[0]?.label,
      };
    });
  /** The row under the newest answer: its words, its buttons, and whether they fit. */
  const row = (where) =>
    where.evaluate(() => {
      const rows = document.querySelectorAll("#messages .turn-row");
      const last = rows[rows.length - 1];
      const frame = document.querySelector("#messages").getBoundingClientRect();
      const buttons = [...(last?.querySelectorAll("button") ?? [])];
      return {
        count: last?.dataset.count,
        buttons: buttons.map((button) => button.textContent),
        undone: last?.querySelector(".turn-undone")?.textContent ?? null,
        fits: buttons.every((button) => {
          const box = button.getBoundingClientRect();
          return (
            button.scrollWidth <= button.clientWidth + 1 &&
            box.left >= frame.left - 1 &&
            box.right <= frame.right + 1
          );
        }),
      };
    });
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
    const before = await history();
    await page.click('[data-panel="chat"]');
    await page.fill('.composer textarea[name="prompt"]', "Zeichne drei Teile");
    await page.press('.composer textarea[name="prompt"]', "Enter");
    await agentSays(page, "Drei Teile gezeichnet.");
    await page.waitForFunction(
      () =>
        [...document.querySelectorAll("#messages .turn-row")].at(-1)?.dataset
          .count === "3" &&
        document.querySelector("#messages .turn-row:last-child .undo-answer"),
      null,
      { timeout: 10_000 },
    );
    const made = {
      row: await row(page),
      parts: await parts(),
      drawn: await drawnParts(),
      history: await history(),
    };
    expect(
      made.row.buttons.join("|") ===
        "Vorher|Änderungen dieser Antwort zurücknehmen" &&
        made.row.fits &&
        made.parts.join("|") === "Teil 1|Teil 2|Teil 3" &&
        made.drawn === 3 &&
        made.history.done === before.done + 3,
      `The answer of three steps shows ${JSON.stringify(made)}.`,
    );
    // Before, held down, shows the drawing without the answer, and lets go of it after,
    // by the pointer as by Space on the button.
    const shows = (pressed, objects) =>
      page.waitForFunction(
        ([pressed, objects]) =>
          document
            .querySelector("#messages .turn-row:last-child .before")
            ?.getAttribute("aria-pressed") === pressed &&
          document.querySelector("#canvas").dataset.objects === objects,
        [pressed, objects],
        { timeout: 5_000 },
      );
    await page.hover("#messages .turn-row:last-child .before");
    await page.mouse.down();
    await shows("true", "0");
    await page.mouse.up();
    await shows("false", "3");
    await page.focus("#messages .turn-row:last-child .before");
    await page.keyboard.down("Space");
    await shows("true", "0");
    await page.keyboard.up("Space");
    await shows("false", "3");
    // The whole answer back in one step; the canvas follows at once.
    const undoStarted = performance.now();
    await page.click("#messages .turn-row:last-child .undo-answer");
    await page.waitForFunction(
      () => document.querySelector("#canvas").dataset.objects === "0",
      null,
      { timeout: 5_000 },
    );
    const undoTime = performance.now() - undoStarted;
    await page.waitForSelector("#messages .turn-row:last-child .redo-answer");
    const undone = {
      row: await row(page),
      parts: await parts(),
      history: await history(),
    };
    expect(
      undone.row.undone === "Änderungen zurückgenommen" &&
        undone.row.buttons.join("|") === "Wiederherstellen" &&
        undone.row.fits &&
        undone.parts.length === 0 &&
        undone.history.done === before.done &&
        undone.history.undone === 1 &&
        undone.history.next === "Changes of the answer",
      `Undo of the answer left ${JSON.stringify(undone)}.`,
    );
    // Brought back as one step, which undo and redo take as any other.
    await page.click("#messages .turn-row:last-child .redo-answer");
    await page.waitForFunction(
      () =>
        document.querySelector("#canvas").dataset.objects === "3" &&
        document.querySelector("#messages .turn-row:last-child .undo-answer"),
      null,
      { timeout: 5_000 },
    );
    const redone = await history();
    await page.evaluate(() => window.app.undo());
    await page.waitForSelector("#messages .turn-row:last-child .redo-answer");
    const keyUndone = await parts();
    await page.evaluate(() => window.app.redo());
    await page.waitForSelector("#messages .turn-row:last-child .undo-answer");
    expect(
      redone.done === before.done + 1 &&
        redone.last === "Changes of the answer" &&
        redone.undone === 0 &&
        keyUndone.length === 0 &&
        (await parts()).length === 3,
      `Redo of the answer left ${JSON.stringify({ redone, keyUndone })}.`,
    );
    // A step of the user after the answer, the layer of the parts hidden: asked first,
    // then both go back as one.
    partsLayer = await page.evaluate(async () => {
      const document = await window.app.document();
      const part = Object.keys(document.objects).find(
        (id) => document.objects[id].name === "Teil 1",
      );
      return document.layers.find((layer) => layer.objects.includes(part))?.id;
    });
    await page.evaluate(
      (layer) =>
        window.app.edit("Mine", [
          { type: "update-layer", id: layer, patch: { visible: false } },
        ]),
      partsLayer,
    );
    await page.click("#messages .turn-row:last-child .undo-answer");
    await page.waitForSelector("#alert[open] #alert-title");
    const asked = await page.evaluate(() => ({
      title: document.querySelector("#alert-title")?.textContent,
      detail: document.querySelector("#alert-detail")?.textContent,
      // By their answer: each system lays them out in its own order.
      buttons: [...document.querySelectorAll("#alert button[data-answer]")]
        .sort(
          (one, other) =>
            Number(one.dataset.answer) - Number(other.dataset.answer),
        )
        .map((button) => button.textContent),
    }));
    expect(
      asked.title === "Auch die späteren Änderungen zurücknehmen?" &&
        asked.detail?.startsWith("Weitere Schritte nach dieser Antwort: 1.") &&
        asked.buttons[0] === "Alles zurücknehmen",
      `Undo of an answer with a later step asked ${JSON.stringify(asked)}.`,
    );
    await page.click('#alert button[data-answer="0"]');
    await page.waitForFunction(
      () => document.querySelector("#canvas").dataset.objects === "0",
      null,
      { timeout: 5_000 },
    );
    const both = await page.evaluate(
      async (id) => ({
        shown: (await window.app.document()).layers.find(
          (layer) => layer.id === id,
        )?.visible,
        undone: (await window.app.history()).undone.length,
      }),
      partsLayer,
    );
    expect(
      both.shown === true && both.undone === 1,
      `Undo of the answer and the step after it left ${JSON.stringify(both)}.`,
    );
    // Both come back: the parts, on the layer hidden again by the step after them.
    await page.click("#messages .turn-row:last-child .redo-answer");
    await page.waitForFunction(
      async (id) => {
        const document = await window.app.document();
        return (
          Object.values(document.objects).filter((object) =>
            /^Teil \d$/.test(object.name),
          ).length === 3 &&
          document.layers.find((layer) => layer.id === id)?.visible === false
        );
      },
      partsLayer,
      { timeout: 5_000 },
    );
    // The layer shown again, as a step of its own.
    await page.evaluate(
      (layer) =>
        window.app.edit("Mine", [
          { type: "update-layer", id: layer, patch: { visible: true } },
        ]),
      partsLayer,
    );
    await page.waitForFunction(
      () => document.querySelector("#canvas").dataset.objects === "3",
      null,
      { timeout: 5_000 },
    );
    // On the phone, the row under the answer offers the same, and the window follows.
    const phone = await pairPhone(page, app);
    if (!phone) {
      console.log(
        "Undo of an answer on the phone goes untested here: PROMPTLINE_PHONE_HOST=127.0.0.1 tests it.",
      );
    } else {
      try {
        await phone.click('[data-tab="chat"]');
        await phone.waitForSelector(
          "#messages .turn-row:last-of-type .undo-answer",
          { timeout: 10_000 },
        );
        // Each wait on its own, with what both show where one was in vain: a tap that
        // the phone lost, a question that never came and an undo that the window didn't
        // follow all ended in the same ten seconds.
        const inVain = (what) => async (error) => {
          const seen = {
            phone: await row(phone),
            toast: await phone.$eval("#toast", (line) => line.textContent),
            window: await row(page),
            drawn: await drawnParts(),
            history: await history(),
          };
          throw new Error(`${what} ${JSON.stringify(seen)}`, { cause: error });
        };
        // A step of the user lies after the answer: the phone asks too. The yes comes with
        // the question: a click that is still on its way holds on until it is answered.
        await Promise.all([
          phone
            .waitForEvent("dialog", { timeout: 10_000 })
            .then((question) => question.accept()),
          phone.click("#messages .turn-row:last-of-type .undo-answer"),
        ]).catch(inVain("The phone didn't ask about the later step:"));
        await page
          .waitForFunction(
            () => document.querySelector("#canvas").dataset.objects === "0",
            null,
            { timeout: 10_000 },
          )
          .catch(inVain("The window didn't follow the undo of the phone:"));
        await page
          .waitForSelector("#messages .turn-row:last-child .redo-answer", {
            timeout: 10_000,
          })
          .catch(inVain("The chat of the window offers no way back:"));
        await phone.waitForSelector(
          "#messages .turn-row:last-of-type .redo-answer",
          { timeout: 10_000 },
        );
        const onPhone = await row(phone);
        await phone.click("#messages .turn-row:last-of-type .redo-answer");
        await page.waitForFunction(
          () => document.querySelector("#canvas").dataset.objects === "3",
          null,
          { timeout: 10_000 },
        );
        expect(
          onPhone.undone === "Änderungen zurückgenommen" &&
            onPhone.buttons.join("|") === "Wiederherstellen" &&
            onPhone.fits,
          `The phone shows the row under the answer as ${JSON.stringify(onPhone)}.`,
        );
      } finally {
        await unpairPhone(page, phone);
      }
    }
    console.log(
      `Undo of an answer of 3 steps: the canvas followed in ${Math.round(undoTime)} ms.`,
    );
  } finally {
    await page.evaluate(async (layer) => {
      const shown = await window.app.document();
      await window.app.edit("Clear the parts", [
        ...Object.keys(shown.objects).map((id) => ({
          type: "remove-object",
          id,
        })),
        ...shown.layers
          .filter((each) => each.id === layer && !each.visible)
          .map((each) => ({
            type: "update-layer",
            id: each.id,
            patch: { visible: true },
          })),
      ]);
    }, partsLayer);
    await page.evaluate((restored) => window.app.setSettings(restored), {
      ...restore,
      selfCheck,
      language,
    });
    await removeFolder(home);
  }
}

/**
 * A task that a limit of the plan stops, as the 5-hour limit of a user's plan ends one:
 * a stand-in for Claude Code says that it hit its session limit, an hour before it
 * starts anew, and the chat shows a row under the task instead of Try again, which
 * says when the task goes on by itself and counts down to it, and offers Codex where it
 * is set up on the computer that runs the test. Don't go on by itself
 * leaves only when the limit starts anew, and the chat keeps that. A new task that the
 * limit stops again goes on by itself once its time came, here two hours ahead on the
 * clock of the page, with Go on with the task., and the agent reads where it stopped.
 */
export async function limitSteps(page) {
  if ((await page.evaluate(() => window.app.mcpClients())).url === null) {
    console.log(
      "The stop at a limit goes untested here: another Promptline holds the port of MCP.",
    );
    return;
  }
  const home = mkdtempSync(path.join(tmpdir(), "promptline-limit-"));
  const restore = await useEchoAgent(page, home, "limit-claude");
  const { language, limitResume } = await page.evaluate(() =>
    window.app.settings(),
  );
  await page.evaluate(() =>
    window.app.setSettings({ language: "en", limitResume: true }),
  );
  const field = '.composer textarea[name="prompt"]';
  /** The row of the newest stop: its words, its buttons, and whether Try again shows. */
  const row = () =>
    page.evaluate(() => {
      const rows = document.querySelectorAll("#messages .limit-row");
      const last = rows[rows.length - 1];
      return {
        rows: rows.length,
        open: last?.classList.contains("open") ?? false,
        said: [".limit-text", ".limit-when", ".limit-time"]
          .map((part) => last?.querySelector(part)?.textContent ?? "")
          .join("|"),
        buttons: [...(last?.querySelectorAll("button") ?? [])].map(
          (button) => button.textContent,
        ),
        retry: document.querySelectorAll("#messages .retry-row").length,
      };
    });
  const stoppedAgain = (count) =>
    page.waitForFunction(
      (before) =>
        document.querySelectorAll("#messages .limit-row").length > before &&
        document.querySelector("#messages .limit-row.open .limit-cancel") &&
        !document.body.classList.contains("thinking"),
      count,
      { timeout: 20_000 },
    );
  try {
    await page.click('[data-panel="chat"]');
    const before = (await row()).rows;
    await page.fill(field, "Build a box with a lid");
    await page.press(field, "Enter");
    await stoppedAgain(before);
    const stopped = await row();
    expect(
      stopped.open &&
        /^Claude Code stopped at a limit of your plan\.\|It goes on by itself at .+\| · in 1 h [01] min$/.test(
          stopped.said,
        ) &&
        // Codex, where it is set up and signed in on this computer, takes over at a click.
        [
          "Don't go on by itself",
          "Don't go on by itself|Continue with Codex",
        ].includes(stopped.buttons.join("|")) &&
        stopped.retry === 0,
      `The stop at the limit shows as ${JSON.stringify(stopped)}.`,
    );
    // Cancelled: only when the limit starts anew, which the chat keeps.
    await page.click("#messages .limit-row.open .limit-cancel");
    let kept;
    for (let at = 0; at < 50; at += 1) {
      kept = await page.evaluate(async () =>
        (await window.app.chatLog()).entries.at(-1),
      );
      if (kept?.resume === false) {
        break;
      }
      await page.waitForTimeout(100);
    }
    const cancelled = await row();
    expect(
      /^Claude Code stopped at a limit of your plan\.\|The limit starts anew at .+\|$/.test(
        cancelled.said,
      ) &&
        cancelled.buttons.every((button) => button === "Continue with Codex") &&
        kept?.type === "limit" &&
        kept.agent === "claude" &&
        kept.resume === false &&
        kept.resets > Date.now() + 3_500_000,
      `The cancelled stop shows as ${JSON.stringify(cancelled)} and is kept as ${JSON.stringify(kept)}.`,
    );
    // Stopped again, it goes on by itself once its time came.
    await page.fill(field, "Build a box with a lid");
    await page.press(field, "Enter");
    await stoppedAgain(cancelled.rows);
    await page.evaluate(() => {
      const real = Date.now;
      globalThis.realDateNow = real;
      Date.now = () => real.call(Date) + 7_200_000;
    });
    await agentSays(
      page,
      "Heard: Your work on the task stopped at a limit of the user's plan, which started anew",
    );
    const after = await page.evaluate(() => ({
      open: document.querySelectorAll("#messages .limit-row.open").length,
      user:
        [...document.querySelectorAll("#messages .message.user")].at(-1)
          ?.textContent ?? "",
      heard:
        [...document.querySelectorAll("#messages .message.agent")].at(-1)
          ?.textContent ?? "",
    }));
    expect(
      after.open === 0 &&
        after.user.includes("Go on with the task.") &&
        after.heard.includes("The user's message:") &&
        after.heard.includes("Go on with the task."),
      `The task went on as ${JSON.stringify(after)}.`,
    );
  } finally {
    await page.evaluate(() => {
      if (globalThis.realDateNow) {
        Date.now = globalThis.realDateNow;
        delete globalThis.realDateNow;
      }
    });
    await page.evaluate((restored) => window.app.setSettings(restored), {
      ...restore,
      language,
      limitResume,
    });
    await removeFolder(home);
  }
}

/**
 * A long answer of Claude Code as it streams, from a stand-in that sends it in 400
 * pieces: Claude Code starts as the user clicks into the field, before the message, so
 * that the message needn't wait for its start; the answer grows block by block, each
 * finished block drawn once and kept as the whole answer draws it, and a frame draws
 * all the pieces that came since the one before, not each piece on its own.
 */
export async function streamSteps(page) {
  if ((await page.evaluate(() => window.app.mcpClients())).url === null) {
    console.log(
      "The streamed answer goes untested here: another Promptline holds the port of MCP.",
    );
    return;
  }
  const home = mkdtempSync(path.join(tmpdir(), "promptline-stream-"));
  const restore = await useEchoAgent(page, home, "stream-claude");
  const field = '.composer textarea[name="prompt"]';
  try {
    await page.click('[data-panel="chat"]');
    await page.evaluate(() => document.activeElement?.blur());
    // The click into the field starts Claude Code, which the message then finds.
    const ahead = path.join(home, "started");
    rmSync(ahead, { force: true });
    await page.focus(field);
    await until(
      () => existsSync(ahead),
      15_000,
      "Claude Code to start as the field has the focus",
    );
    await page.fill(field, "Write a long answer");
    // Each change of the chat as the page saw it, a frame's drawing being one.
    await page.evaluate(() => {
      globalThis.streamChanges = 0;
      globalThis.streamWatch = new MutationObserver(() => {
        globalThis.streamChanges += 1;
      });
      globalThis.streamWatch.observe(document.querySelector("#messages"), {
        childList: true,
        subtree: true,
        characterData: true,
      });
    });
    const sent = Date.now();
    await page.press(field, "Enter");
    // Half the answer: the stand-in holds after its first 200 pieces. The blocks of a
    // row are its children but its buttons.
    const half = await page
      .waitForFunction(
        () => {
          const live = document.querySelector(
            "#messages .message.agent[data-live]",
          );
          const said = live?.dataset.text ?? "";
          return (
            said.split(/\s+/).filter(Boolean).length >= 200 &&
            [...live.children]
              .filter((child) => !child.matches("button"))
              .map((child) => child.outerHTML)
          );
        },
        undefined,
        { timeout: 20_000 },
      )
      .then((handle) => handle.jsonValue());
    const firstWords = Date.now() - sent;
    await agentSays(page, "Started ");
    const end = await page.evaluate(() => {
      globalThis.streamWatch.disconnect();
      const rows = document.querySelectorAll("#messages .message.agent");
      const last = rows[rows.length - 1];
      return {
        blocks: [...last.children]
          .filter((child) => !child.matches("button"))
          .map((child) => child.outerHTML),
        started: Number(/Started (\d+)/.exec(last.textContent)?.[1]),
        changes: globalThis.streamChanges,
      };
    });
    // The blocks finished at half are as the whole answer draws them.
    const finished = half.slice(0, -1);
    expect(
      finished.length >= 3 &&
        finished.every((block, at) => block === end.blocks[at]),
      `The answer at half was ${JSON.stringify(half).slice(0, 600)}, whole ${JSON.stringify(end.blocks).slice(0, 600)}.`,
    );
    expect(
      end.started < sent,
      `Claude Code started ${end.started - sent} ms after the message, not ahead of it.`,
    );
    expect(
      end.changes < 200,
      `The chat changed ${end.changes} times for 400 pieces, not once a frame.`,
    );
    console.log(
      `A streamed answer of 400 pieces: Claude Code started ${sent - end.started} ms ahead of the message, its first 200 pieces shown after ${firstWords} ms, the chat changed ${end.changes} times.`,
    );
  } finally {
    await page.evaluate(
      (settings) => window.app.setSettings(settings),
      restore,
    );
    await removeFolder(home);
  }
}
