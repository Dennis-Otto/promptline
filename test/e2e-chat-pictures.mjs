// The pictures of the chat in the walk: new ones, their sheet, and GIFs at a tempo of
// their own. test/e2e.mjs walks them.

import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gifOf } from "../src/main/solidcraft/views.ts";
import {
  callTool,
  closeChatOptions,
  connected,
  expect,
  inkIn,
  mcpClient,
  openChatOptions,
  pairPhone,
  rgbaAt,
  sketchStroke,
  unpairPhone,
  until,
  useEchoAgent,
} from "./e2e-help.mjs";
import { removeFolder } from "./remove-folder.mjs";

/**
 * New pictures in the chat, as a user gets them: a stand-in for Codex makes three,
 * which the agent sees small and the slideshow of the window shows; the arrow keys,
 * a digit and a thumbnail go through them, and Use This One sends the choice to a
 * stand-in for Claude Code, which says what it heard. A paired phone shows them small
 * and numbered, one whole on a tap with the others a step away, and chooses another.
 */
export async function chatPictureSteps(page, app) {
  const allowed = await page.evaluate(() =>
    window.app.allowMcpClient("Probe pictures"),
  );
  const { url } = await page.evaluate(() => window.app.mcpClients());
  if (url === null) {
    console.log(
      "The pictures of the chat go untested here: another Promptline holds the port of MCP.",
    );
    return;
  }
  // Three pictures that the stand-in for Codex says it made, numbered in colours, one
  // for each draft, which it makes side by side.
  const home = mkdtempSync(path.join(tmpdir(), "promptline-fake-codex-"));
  const pictures = await page.evaluate(() =>
    ["#d05a3c", "#3c8ad0", "#5ab04a"].map((color, at) => {
      const paper = document.createElement("canvas");
      paper.width = 96;
      paper.height = 64;
      const pen = paper.getContext("2d");
      pen.fillStyle = color;
      pen.fillRect(0, 0, 96, 64);
      pen.fillStyle = "#ffffff";
      pen.font = "bold 40px sans-serif";
      pen.fillText(String(at + 1), 36, 46);
      return paper.toDataURL("image/png").split(",")[1];
    }),
  );
  pictures.forEach((png, at) => {
    const made = path.join(home, "generated_images", `e2e-pictures-${at + 1}`);
    mkdirSync(made, { recursive: true });
    writeFileSync(path.join(made, "picture.png"), Buffer.from(png, "base64"));
  });
  const script = fileURLToPath(
    new URL("./fixtures/fake-codex.mjs", import.meta.url),
  );
  const fakeCodex = path.join(
    home,
    process.platform === "win32" ? "fake-codex.cmd" : "fake-codex",
  );
  writeFileSync(
    fakeCodex,
    process.platform === "win32"
      ? `@node "${script}" %*\r\n`
      : `#!/bin/sh\nexec node "${script}" "$@"\n`,
  );
  chmodSync(fakeCodex, 0o755);
  const { claudeCommand, chatAgent } = await useEchoAgent(page, home);
  // The app asks for Codex and its home anew for each job.
  const before = await app.evaluate(
    (_electron, use) => {
      const was = {
        codex: process.env.PROMPTLINE_CODEX,
        home: process.env.CODEX_HOME,
      };
      process.env.PROMPTLINE_CODEX = use.codex;
      process.env.CODEX_HOME = use.home;
      return was;
    },
    { codex: fakeCodex, home },
  );
  const client = await connected(url, allowed.token, "e2e-pictures");
  try {
    const started = await client.callTool({
      name: "generate_pictures",
      arguments: { prompt: "Three probe badges", count: 3 },
    });
    const { job } = JSON.parse(started.content[0]?.text ?? "{}");
    const waited = await client.callTool({
      name: "wait_for_pictures",
      arguments: { job },
    });
    const files = JSON.parse(
      waited.content.find((each) => each.type === "text")?.text ?? "{}",
    ).files;
    // The agent sees them itself, small, after their paths.
    const seen = waited.content.filter((each) => each.type === "image");
    expect(
      files?.length === 3 &&
        seen.length === 3 &&
        seen.every((each) => each.mimeType === "image/jpeg"),
      `wait_for_pictures answered ${JSON.stringify(waited).slice(0, 400)}.`,
    );
    // The agent places none of them before the user chose one (K4), nor with words
    // that the user didn't write.
    const textOf = (answer) =>
      answer.content.find((each) => each.type === "text")?.text ?? "";
    const early = await client.callTool({
      name: "add_picture",
      arguments: { file: files[1], x: 0, y: 0, width: 20 },
    });
    const invented = await client.callTool({
      name: "add_picture",
      arguments: {
        file: files[1],
        x: 0,
        y: 0,
        width: 20,
        said: "take the second one",
      },
    });
    expect(
      early.isError &&
        /hasn't chosen this picture/.test(textOf(early)) &&
        invented.isError &&
        /didn't write "take the second one"/.test(textOf(invented)),
      `add_picture before the choice answered ${textOf(early)} and ${textOf(invented)}.`,
    );
    // The window shows them as a slideshow, the first whole.
    await page.waitForFunction(
      () => {
        const shows = document.querySelectorAll("#messages .slideshow");
        const show = shows[shows.length - 1];
        const stage = show?.querySelector(".slide");
        return (
          show?.querySelectorAll("[data-slide-to]").length === 3 &&
          stage?.complete &&
          stage.naturalWidth === 96
        );
      },
      null,
      { timeout: 10_000 },
    );
    // The arrow keys, a digit and a thumbnail go through them.
    await page.click('[data-panel="chat"]');
    const slideshow = page.locator("#messages .slideshow").last();
    const index = () =>
      slideshow.evaluate((show) => [
        show.dataset.index,
        show.querySelector(".slide-count")?.textContent,
      ]);
    await slideshow.focus();
    await page.keyboard.press("ArrowRight");
    const stepped = await index();
    await page.keyboard.press("3");
    const typed = await index();
    await page.keyboard.press("ArrowRight");
    const round = await index();
    await slideshow.locator('[data-slide-to="1"]').click();
    const clicked = await index();
    expect(
      JSON.stringify([stepped, typed, round, clicked]) ===
        JSON.stringify([
          ["1", "2 / 3"],
          ["2", "3 / 3"],
          ["0", "1 / 3"],
          ["1", "2 / 3"],
        ]),
      `The slideshow went ${JSON.stringify([stepped, typed, round, clicked])}.`,
    );
    const title = await slideshow.locator(".slide-title").textContent();
    expect(title === "3 drafts – choose one", `The slideshow says "${title}".`);
    // A picture of the slideshow downloads where the user chooses, and the slideshow
    // still asks for a choice.
    const pictureTarget = await app.evaluate(({ dialog }) => {
      const target = process
        .getBuiltinModule("node:path")
        .join(
          process.getBuiltinModule("node:os").tmpdir(),
          `promptline-e2e-picture-${process.pid}`,
        );
      dialog.showSaveDialog = async (options) => {
        globalThis.e2eSaveAsked = options;
        return { canceled: false, filePath: target };
      };
      return target;
    });
    await slideshow.locator('[data-pick="download"]').click();
    await slideshow
      .locator('[data-pick="download"][data-done="saved"]')
      .waitFor({ timeout: 10_000 });
    const pictureSaved = await app.evaluate((_electron, file) => {
      const fs = process.getBuiltinModule("node:fs");
      const size = fs.statSync(file).size;
      fs.rmSync(file);
      return { size, asked: globalThis.e2eSaveAsked?.defaultPath };
    }, pictureTarget);
    expect(
      pictureSaved.size > 0 &&
        /\.(png|jpe?g)$/i.test(pictureSaved.asked) &&
        !(await slideshow.evaluate((show) =>
          show.classList.contains("picked"),
        )),
      `The picture of the slideshow downloaded as ${JSON.stringify(pictureSaved)}.`,
    );
    // Use This One: the chat goes on at once with the choice, which the agent hears.
    await slideshow.locator('[data-pick="choose"]').click();
    await page.waitForFunction(
      () =>
        [...document.querySelectorAll("#messages .message.agent")].some(
          (message) =>
            message.textContent.includes(
              "The user chose picture 2 of the 3 of the slideshow",
            ),
        ),
      null,
      { timeout: 20_000 },
    );
    const chosen = await slideshow.evaluate((show) => ({
      chosen: show.dataset.chosen,
      said: show.querySelector(".slide-chosen-text")?.textContent,
      thumbs: getComputedStyle(show.querySelector(".slide-thumbs")).display,
      sent: [...document.querySelectorAll("#messages .message.user")]
        .at(-1)
        ?.textContent.includes("Take draft 2."),
    }));
    expect(
      chosen.chosen === "1" &&
        chosen.said === "Draft 2 chosen" &&
        chosen.thumbs === "none" &&
        chosen.sent,
      `After the choice the slideshow is ${JSON.stringify(chosen)}.`,
    );
    // Chosen, the agent places it, and it goes again for the steps after, with the
    // layer that it came on, which an agent's tools leave empty.
    const placedChosen = await callTool(client, "add_picture", {
      file: files[1],
      x: 0,
      y: 0,
      width: 20,
      name: "E2E chosen draft",
    });
    await callTool(client, "remove_objects", { ids: [placedChosen.id] });
    // Show All brings the others back.
    await slideshow.locator(".slide-others").click();
    expect(
      (await slideshow.evaluate(
        (show) => getComputedStyle(show.querySelector(".slide-thumbs")).display,
      )) !== "none",
      "Show All doesn't show the other drafts.",
    );
    await chatMediaSteps(page, app, pictureTarget);
    const phone = await pairPhone(page, app);
    if (!phone) {
      console.log(
        "The pictures on the phone go untested here: PROMPTLINE_PHONE_HOST=127.0.0.1 tests them.",
      );
      await pictureWorkSteps(page, app, client, home);
      return;
    }
    try {
      // The phone shows them small and numbered; a tap shows one whole, the
      // others a step away. The answer of the stand-in agent below them repeats the
      // chat so far, as long as that is: the user scrolls up to them, which loads them.
      await phone
        .locator("#messages .slides")
        .last()
        .scrollIntoViewIfNeeded({ timeout: 10_000 });
      await phone.waitForFunction(
        () => {
          const shows = document.querySelectorAll("#messages .slides");
          const shown = [
            ...(shows[shows.length - 1]?.querySelectorAll(
              ".chat-picture img",
            ) ?? []),
          ];
          return (
            shown.length === 3 &&
            shown.every((tile) => tile.complete && tile.naturalWidth > 0)
          );
        },
        null,
        { timeout: 10_000 },
      );
      await phone
        .locator("#messages .slides")
        .last()
        .locator(".chat-picture")
        .nth(1)
        .click();
      await phone.waitForFunction(
        () => {
          const whole = document.querySelector("#viewer[open] .viewer-picture");
          return (
            document.querySelector("#viewer .viewer-count")?.textContent ===
              "2 / 3" &&
            whole?.complete &&
            whole.naturalWidth === 96
          );
        },
        null,
        { timeout: 10_000 },
      );
      await phone.click('#viewer .viewer-step[data-step="1"]');
      await phone.waitForFunction(
        () =>
          document.querySelector("#viewer .viewer-count")?.textContent ===
          "3 / 3",
      );
      // The phone shows which was chosen, and chooses another, as the window does.
      const shown = await phone.evaluate(() => {
        const shows = document.querySelectorAll("#messages .slides");
        const show = shows[shows.length - 1];
        return {
          chosen: show?.dataset.chosen,
          title: show?.querySelector(".slide-title")?.textContent,
        };
      });
      expect(
        shown.chosen === "1" && shown.title === "Draft 2 chosen",
        `The phone shows the slideshow as ${JSON.stringify(shown)}.`,
      );
      await phone.click("#viewer .viewer-choose");
      await phone.waitForSelector("#viewer:not([open])", { state: "attached" });
      await page.waitForFunction(
        () =>
          [...document.querySelectorAll("#messages .message.agent")].some(
            (message) =>
              message.textContent.includes(
                "The user chose picture 3 of the 3 of the slideshow",
              ),
          ),
        null,
        { timeout: 20_000 },
      );
      // Read further up, the arrow over the end of the chat of the phone jumps back to
      // the newest message, and goes: at once, as the phone asks for less motion, since
      // a window of the test behind another scrolls smoothly only when it is in front.
      await phone.emulateMedia({ reducedMotion: "reduce" });
      await phone.evaluate(() => {
        document.querySelector("#messages").scrollTop = 0;
      });
      await phone.waitForSelector(".to-end-row[data-shown] .to-end", {
        state: "visible",
        timeout: 5_000,
      });
      await phone.click(".to-end");
      await phone.waitForFunction(
        () => {
          const list = document.querySelector("#messages");
          return (
            list.scrollHeight - list.scrollTop - list.clientHeight < 4 &&
            !document.querySelector(".to-end-row[data-shown]")
          );
        },
        null,
        { timeout: 5_000 },
      );
      await phoneMediaSteps(page, phone);
    } finally {
      await unpairPhone(page, phone);
    }
    await pictureWorkSteps(page, app, client, home);
  } finally {
    await page.evaluate((restored) => window.app.setSettings(restored), {
      claudeCommand,
      chatAgent,
    });
    await client.close();
    await page.evaluate(
      (id) => window.app.revokeMcpClient(id),
      allowed.client.id,
    );
    await app.evaluate((_electron, was) => {
      for (const [name, value] of [
        ["PROMPTLINE_CODEX", was.codex],
        ["CODEX_HOME", was.home],
      ]) {
        if (value === undefined) {
          delete process.env[name];
        } else {
          process.env[name] = value;
        }
      }
    }, before);
    await removeFolder(home);
  }
}

/**
 * The pictures of the chat as they grow up, after the user chose a first one: that
 * one is the style of the project, which the button under the chat shows and every
 * request takes along. Drafts made side by side come one by one into a slideshow that
 * grows, the job row of the chat counting them. A style of the list under the chat
 * goes with the prompt, the place on the drawing decides the format, and a clear
 * background asked for comes clear, laid clear here where the picture model kept a
 * background. A job cancelled by its button ends its run and takes its placeholder off
 * the drawing, and the chat says so. Change Only This under a chosen picture remakes
 * one spot of it, the rest pixel for pixel as it was. A paired phone shows the options
 * under its field, cancels a job and changes a spot as well.
 */
async function pictureWorkSteps(page, app, client, home) {
  const asked = path.join(home, "asked");
  const runs = () =>
    existsSync(asked)
      ? readdirSync(asked)
          .sort()
          .map((name) =>
            JSON.parse(readFileSync(path.join(asked, name), "utf8")),
          )
      : [];
  // The stand-in of Codex waits as long for each draft as given.
  const delay = (delays) => {
    writeFileSync(
      path.join(home, "fake-codex.json"),
      JSON.stringify({ delays }),
    );
    rmSync(asked, { recursive: true, force: true });
  };
  const start = async (delays, call) => {
    delay(delays);
    const started = await client.callTool({
      name: "generate_pictures",
      arguments: call,
    });
    return JSON.parse(
      started.content.find((each) => each.type === "text")?.text ?? "{}",
    );
  };
  const showOf = (job) => `#messages .slideshow[data-slides-job="${job}"]`;
  const waitFor = (job) =>
    client.callTool({ name: "wait_for_pictures", arguments: { job } });
  const shownObjects = () =>
    page.evaluate(async () =>
      Object.keys((await window.app.document()).objects),
    );
  const objectsBefore = await shownObjects();
  await page.click('[data-panel="chat"]');
  // The first picture chosen is the style of the project, shown under the chat.
  const reference = await page.evaluate(async () => {
    const shown = await window.app.document();
    const button = document.querySelector("#style-reference");
    return {
      kept: Boolean(shown.styleReference?.src?.startsWith("data:image/")),
      off: shown.styleReference?.off ?? false,
      shown:
        button?.hidden === false &&
        Boolean(button.querySelector("img")?.getAttribute("src")),
    };
  });
  expect(
    reference.kept && !reference.off && reference.shown,
    `After the first choice the style of the project is ${JSON.stringify(reference)}.`,
  );
  // Three drafts side by side, the stand-in taking 0.1, 0.8 and 1.6 seconds: short,
  // as the end-to-end test of the installers has five minutes in all.
  const begun = Date.now();
  const { job: oneByOne } = await start([100, 800, 1_600], {
    prompt: "Three probe drafts one by one",
    count: 3,
  });
  await page.waitForFunction(
    ({ selector, job }) =>
      document
        .querySelector(selector)
        ?.querySelectorAll(".slide-files [data-path]").length === 1 &&
      document.querySelector(`#messages .picture-job[data-job="${job}"]`),
    { selector: showOf(oneByOne), job: oneByOne },
    { timeout: 20_000 },
  );
  const first = Date.now() - begun;
  const growing = await page.evaluate(
    (job) =>
      document.querySelector(`#messages .picture-job[data-job="${job}"]`)
        ?.textContent ?? "",
    oneByOne,
  );
  await page.waitForFunction(
    (selector) =>
      document
        .querySelector(selector)
        ?.querySelectorAll(".slide-files [data-path]").length === 3,
    showOf(oneByOne),
    { timeout: 30_000 },
  );
  const all = Date.now() - begun;
  const waited = await waitFor(oneByOne);
  const files =
    JSON.parse(
      waited.content.find((each) => each.type === "text")?.text ?? "{}",
    ).files ?? [];
  const parallel = runs();
  expect(
    files.length === 3 &&
      all - first > 1_000 &&
      /1 (of|von) 3/.test(growing) &&
      parallel.length === 3 &&
      parallel.every(
        (run) =>
          /This is draft [123] of 3/.test(run.prompt) &&
          run.prompt.includes("style reference of this project") &&
          run.args.includes("-i"),
      ),
    `Three drafts showed after ${first} and ${all} ms, the job row saying "${growing}", Codex asked ${JSON.stringify(parallel.map((run) => run.prompt.slice(0, 200)))}.`,
  );
  console.log(
    `Drafts side by side: the first showed after ${(first / 1000).toFixed(1)} s, all three after ${(all / 1000).toFixed(1)} s, the stand-in of Codex taking 0.1, 0.8 and 1.6 s for them.`,
  );
  // A style of the list under the chat, a place in landscape, and a clear background.
  await openChatOptions(page);
  await page.selectOption("#picture-style", "woodcut");
  await page.waitForFunction(
    async () => (await window.app.settings()).pictureStyle === "woodcut",
  );
  await closeChatOptions(page);
  const placed = await start([0], {
    prompt: "A probe badge",
    count: 1,
    place: { x: 10, y: 10, width: 90, height: 30 },
    transparent: true,
  });
  await waitFor(placed.job);
  await page.waitForFunction(
    (selector) => document.querySelector(`${selector} .slide`)?.complete,
    showOf(placed.job),
    { timeout: 20_000 },
  );
  const [badge] = runs();
  const badgeSrc = await page.evaluate(
    (selector) => document.querySelector(`${selector} .slide`).src,
    showOf(placed.job),
  );
  const clear = await rgbaAt(page, badgeSrc, [
    [0.02, 0.02],
    [0.98, 0.98],
  ]);
  const filled = await page.evaluate(
    async (id) => (await window.app.document()).objects[id]?.src ?? "",
    placed.placeholder,
  );
  expect(
    placed.shape === "landscape" &&
      placed.transparent === true &&
      placed.style === "woodcut" &&
      placed.styleReference === true &&
      badge?.prompt.includes("landscape format, 1536×1024") &&
      badge.prompt.includes("fully transparent") &&
      badge.prompt.includes("woodcut") &&
      clear.pixels.every((pixel) => pixel[3] === 0) &&
      /^data:image\/png/.test(filled),
    `The badge was asked ${JSON.stringify(placed)} with ${JSON.stringify(badge?.prompt)}, and came as ${JSON.stringify(clear)}.`,
  );
  await openChatOptions(page);
  await page.selectOption("#picture-style", "");
  await closeChatOptions(page);
  // A job cancelled by its button: the placeholder goes, and the chat says so.
  const notes = () =>
    page.evaluate(
      () => document.querySelectorAll("#messages .message.note").length,
    );
  const notesBefore = await notes();
  const late = await start([30_000], {
    prompt: "A probe to cancel",
    count: 1,
    format: "portrait",
    place: { x: 120, y: 10, width: 40 },
  });
  const row = `#messages .picture-job[data-job="${late.job}"]`;
  await page.waitForSelector(`${row} .job-cancel`, { timeout: 10_000 });
  await until(() => runs().length === 1, 10_000, "Codex to be asked");
  const holding = await page.evaluate(
    async (id) => Boolean((await window.app.document()).objects[id]),
    late.placeholder,
  );
  await page.click(`${row} .job-cancel`);
  await page.waitForFunction(
    ({ row, count }) =>
      !document.querySelector(row) &&
      document.querySelectorAll("#messages .message.note").length > count,
    { row, count: notesBefore },
    { timeout: 10_000 },
  );
  const afterCancel = JSON.parse(
    (await waitFor(late.job)).content.find((each) => each.type === "text")
      ?.text ?? "{}",
  );
  const cancelled = await page.evaluate(async (id) => {
    const notes = document.querySelectorAll("#messages .message.note");
    return {
      said: notes[notes.length - 1]?.textContent,
      holder: Boolean((await window.app.document()).objects[id]),
    };
  }, late.placeholder);
  expect(
    late.shape === "portrait" &&
      runs()[0]?.prompt.includes("portrait format, 1024×1536") &&
      holding &&
      !cancelled.holder &&
      /^(Pictures cancelled\.|Bilder abgebrochen\.)$/.test(cancelled.said) &&
      afterCancel.cancelled === true,
    `Cancelled, the job left ${JSON.stringify({ holding, ...cancelled, afterCancel })}.`,
  );
  // Change Only This under a chosen picture: one spot anew, the rest as it was.
  const drafts = page.locator(showOf(oneByOne));
  await drafts.locator('[data-slide-to="1"]').click();
  await drafts.locator('[data-pick="choose"]').click();
  await drafts.locator('[data-pick="region"]').waitFor({ timeout: 10_000 });
  const originalSrc = await drafts.evaluate(
    (show) =>
      show.querySelectorAll(".slide-files [data-path]")[1]?.dataset.url ?? "",
  );
  await drafts.locator('[data-pick="region"]').click();
  await page.waitForSelector("#region-sheet[open] .region-ink");
  const send = page.locator('#region-sheet [data-region="send"]');
  const idle = await send.isDisabled();
  await page.click('#region-sheet [data-region-width="0.12"]');
  await sketchStroke(page, "#region-sheet .region-ink", [
    [0.1, 0.3],
    [0.22, 0.45],
    [0.1, 0.55],
    [0.22, 0.7],
  ]);
  expect(
    (await inkIn(page, "#region-sheet .region-ink", [0.8, 0.8, 0.2, 0.2])) ===
      0,
    "A second pointer drew into the mark of the first.",
  );
  await page.fill("#region-sheet .region-prompt", "Make this spot red");
  delay([0]);
  const shows = await page.locator("#messages .slideshow").count();
  await send.click();
  await page.waitForSelector("#region-sheet", { state: "hidden" });
  await page.waitForFunction(
    (count) => {
      const all = document.querySelectorAll("#messages .slideshow");
      return (
        all.length > count &&
        all[all.length - 1].querySelector(".slide")?.complete
      );
    },
    shows,
    { timeout: 20_000 },
  );
  const changedSrc = await page.evaluate(() => {
    const all = document.querySelectorAll("#messages .slideshow");
    return all[all.length - 1].querySelector(".slide").src;
  });
  const points = [
    [0.16, 0.5],
    [0.9, 0.1],
    [0.9, 0.9],
    [0.6, 0.95],
    [0.02, 0.02],
  ];
  const before = await rgbaAt(page, originalSrc, points);
  const after = await rgbaAt(page, changedSrc, points);
  const [spot, ...kept] = after.pixels;
  const [was] = before.pixels;
  // Change stays off until a spot is marked and the change is written.
  expect(
    idle &&
      after.width === before.width &&
      after.height === before.height &&
      spot[0] > was[0] + 60 &&
      kept.every(
        (pixel, at) => pixel.join() === (before.pixels[at + 1] ?? []).join(),
      ) &&
      runs()[0]?.prompt.includes("Change only the region") &&
      runs()[0].prompt.includes("Make this spot red"),
    `Change Only This, off at first: ${idle}, made ${JSON.stringify(after)} of ${JSON.stringify(before)}, asking ${JSON.stringify(runs()[0]?.prompt.slice(-600))}.`,
  );
  // The style of the project turned off in its menu leaves the next request without it.
  await openChatOptions(page);
  await page.click("#style-reference");
  await page.waitForSelector("#style-menu:popover-open [data-style-use]");
  await page.click("#style-menu [data-style-use]");
  await page.waitForFunction(
    async () =>
      (await window.app.document()).styleReference?.off === true &&
      document.querySelector("#style-reference").classList.contains("off"),
  );
  const plain = await start([0], { prompt: "A probe without style", count: 1 });
  await waitFor(plain.job);
  const unstyled = runs()[0]?.prompt ?? "";
  await page.click("#style-menu [data-style-use]");
  await page.waitForFunction(
    async () => !(await window.app.document()).styleReference?.off,
  );
  await page.keyboard.press("Escape");
  await closeChatOptions(page);
  expect(
    plain.styleReference === false &&
      !unstyled.includes("style reference of this project"),
    `Turned off, the style of the project still went with ${JSON.stringify(plain)}: ${unstyled.slice(0, 300)}.`,
  );
  const phone = await pairPhone(page, app);
  if (phone) {
    try {
      // Under the field of the phone: the style of the list and a clear background.
      await phone.waitForSelector(
        ".picture-options:not([hidden]) .picture-style",
        { timeout: 5_000 },
      );
      // A job cancelled on the phone.
      const far = await start([30_000], {
        prompt: "A probe the phone cancels",
        count: 1,
      });
      const farRow = `#messages .picture-job[data-job="${far.job}"] .job-cancel`;
      await phone.waitForSelector(farRow, { timeout: 10_000 });
      await phone.click(farRow);
      const fromPhone = JSON.parse(
        (await waitFor(far.job)).content.find((each) => each.type === "text")
          ?.text ?? "{}",
      );
      await phone.waitForSelector(farRow, {
        state: "detached",
        timeout: 10_000,
      });
      expect(
        fromPhone.cancelled === true,
        `The phone cancelled the job as ${JSON.stringify(fromPhone)}.`,
      );
      // Change Only This on the phone, from the picture chosen last.
      const chosen = phone.locator("#messages .slides[data-chosen]").last();
      const at = Number(await chosen.getAttribute("data-chosen"));
      await chosen.locator(".chat-picture").nth(at).click();
      await phone.waitForSelector(
        "#viewer[open] .viewer-region:not([hidden])",
        {
          timeout: 5_000,
        },
      );
      await phone.click("#viewer .viewer-region");
      await phone.waitForSelector("#region[open] .region-ink");
      await sketchStroke(phone, "#region .region-ink", [
        [0.1, 0.3],
        [0.22, 0.6],
      ]);
      await phone.fill("#region .region-prompt", "Make this spot red too");
      delay([0]);
      const count = await page.locator("#messages .slideshow").count();
      await phone.click('#region [data-region="send"]');
      await page.waitForFunction(
        (count) =>
          document.querySelectorAll("#messages .slideshow").length > count,
        count,
        { timeout: 20_000 },
      );
      expect(
        runs()[0]?.prompt.includes("Make this spot red too"),
        `From the phone Codex was asked ${JSON.stringify(runs()[0]?.prompt.slice(0, 300))}.`,
      );
    } finally {
      await unpairPhone(page, phone);
    }
  }
  // What these steps put on the drawing goes again.
  const added = (await shownObjects()).filter(
    (id) => !objectsBefore.includes(id),
  );
  if (added.length > 0) {
    await page.evaluate(
      (ids) =>
        window.app.edit(
          "Remove the probes",
          ids.map((id) => ({ type: "remove-object", id })),
        ),
      added,
    );
  }
}

/**
 * Pictures and PDFs on the phone, as in the window: the button of the bar shows the
 * pictures and the files of the whole chat, a guide made again as one card with the
 * older one folded under it; a picture shows whole on a tap, downloads by its name,
 * and Show in Chat goes to it in the chat of the phone, marked.
 */
async function phoneMediaSteps(page, phone) {
  // The button sits in the bar beside the bell, inside the screen of the phone.
  const bar = await phone.evaluate(() => {
    const box = (selector) =>
      document.querySelector(selector).getBoundingClientRect().toJSON();
    return {
      media: box(".media-open"),
      bell: box(".bell"),
      width: innerWidth,
      label: document.querySelector(".media-open").getAttribute("aria-label"),
    };
  });
  expect(
    bar.media.width > 0 &&
      bar.media.right <= bar.bell.left &&
      bar.bell.right <= bar.width &&
      bar.label === "Pictures and PDFs",
    `The bar of the phone holds Pictures and PDFs as ${JSON.stringify(bar)}.`,
  );
  // What the chat of the window shows, which the sheet of the window lists.
  await wholeChat(page);
  const window = await page.evaluate(() => {
    const names = [
      ...document.querySelectorAll(
        "#messages > .message.download .download-name",
      ),
    ].map((name) => name.textContent);
    return {
      names: new Set(names).size,
      files: names.length,
      pictures:
        document.querySelectorAll(
          "#messages .slideshow .slide-files [data-path]",
        ).length +
        document.querySelectorAll("#messages > .message.views img.view").length,
    };
  });
  await phone.click(".media-open");
  await phone.waitForFunction(
    () => {
      const tiles = [
        ...document.querySelectorAll("#media[open] .media-grid img"),
      ].slice(0, 3);
      return (
        tiles.length === 3 &&
        tiles.every((tile) => tile.complete && tile.naturalWidth > 0)
      );
    },
    null,
    { timeout: 10_000 },
  );
  const listed = await phone.evaluate(() => {
    const outer = document.querySelector(
      "#media .media-heading + .media-files",
    );
    return {
      title: document.querySelector("#media-title")?.textContent,
      pictures: document.querySelectorAll("#media .media-grid [data-picture]")
        .length,
      top: [...(outer?.children ?? [])].filter((row) =>
        row.classList.contains("media-file"),
      ).length,
      cards: document.querySelectorAll("#media .media-file").length,
      older: [...document.querySelectorAll("#media .media-older")].map(
        (fold) => ({
          summary: fold.querySelector("summary")?.textContent,
          open: fold.querySelector("details")?.open,
        }),
      ),
      open: document
        .querySelector("#media .media-file .download-open")
        ?.getAttribute("href"),
    };
  });
  expect(
    listed.title === "Pictures and PDFs of the chat" &&
      listed.pictures >= 3 &&
      listed.pictures <= window.pictures &&
      listed.top === window.names &&
      listed.cards === window.files &&
      listed.older.length >= 1 &&
      listed.older.every(
        (fold) => /older versions?$/.test(fold.summary ?? "") && !fold.open,
      ) &&
      /^\/file\/[0-9a-f]{24}\/[\w-]{32}\//.test(listed.open ?? ""),
    `The phone's Pictures and PDFs show ${JSON.stringify(listed)} for the window's ${JSON.stringify(window)}.`,
  );
  // A picture whole on a tap, the others beside it, to download by its name.
  await phone.locator("#media .media-grid .chat-picture").first().click();
  await phone.waitForFunction(
    () => {
      const whole = document.querySelector("#viewer[open] .viewer-picture");
      return whole?.complete && whole.naturalWidth > 0;
    },
    null,
    { timeout: 10_000 },
  );
  const viewed = await phone.evaluate(async () => {
    const save = document.querySelector("#viewer .viewer-save");
    const answer = await fetch(save.getAttribute("href"));
    await answer.arrayBuffer();
    const find = document.querySelector("#viewer .viewer-find");
    return {
      count: document.querySelector("#viewer .viewer-count")?.textContent,
      find: !find.hidden,
      findText: find.textContent,
      save: save.getAttribute("href"),
      saveText: save.textContent.trim(),
      saved: answer.headers.get("content-disposition"),
      type: answer.headers.get("content-type"),
    };
  });
  expect(
    viewed.count === `1 / ${listed.pictures}` &&
      viewed.find &&
      viewed.findText === "Show in Chat" &&
      /^\/api\/picture\?key=[\w-]+&save=Picture-\w+$/.test(viewed.save) &&
      viewed.saveText === "Download" &&
      /^attachment; filename="Picture-\w+\.(png|jpg|gif|webp)"/.test(
        viewed.saved ?? "",
      ) &&
      /^image\//.test(viewed.type ?? ""),
    `The phone shows the picture of Pictures and PDFs as ${JSON.stringify(viewed)}.`,
  );
  // Show in Chat: the chat of the phone, at the picture, marked.
  await phone.click("#viewer .viewer-find");
  await phone.waitForFunction(
    () =>
      !document.querySelector("#viewer").open &&
      !document.querySelector("#media").open &&
      document.querySelector("#messages .chat-picture.found"),
    null,
    { timeout: 5_000 },
  );
  const found = await phone.evaluate(() => {
    const box = document
      .querySelector("#messages .chat-picture.found")
      .getBoundingClientRect();
    const frame = document.querySelector("#messages").getBoundingClientRect();
    return {
      tab: document
        .querySelector('[data-tab="chat"]')
        .getAttribute("aria-selected"),
      inView: box.bottom > frame.top && box.top < frame.bottom,
    };
  });
  expect(
    found.tab === "true" && found.inView,
    `Show in Chat on the phone showed ${JSON.stringify(found)}.`,
  );
}

/**
 * The zoom of the viewer of the phone, as fingers and a wheel use it: two fingers
 * spread the picture, which stays as large while an animation plays on under it; one
 * finger moves it and goes to no other picture; a double tap makes it whole, the wheel
 * zooms where it points, and the viewer closed comes whole the next time. The fingers
 * are pointer events on the picture, as a phone sends them.
 */
export async function viewerZoomSteps(phone, animated) {
  const picture = animated
    ? "#viewer canvas.viewer-picture"
    : "#viewer img.viewer-picture";
  const zoom = () =>
    phone.$eval(picture, (each) => {
      const matrix = new DOMMatrix(getComputedStyle(each).transform);
      return { scale: matrix.a, x: matrix.e };
    });
  const fingers = (steps) =>
    phone.evaluate(
      ({ picture, steps }) => {
        const target = document.querySelector(picture);
        const box = document
          .querySelector("#viewer .viewer-stage")
          .getBoundingClientRect();
        for (const [type, id, x, y] of steps) {
          target.dispatchEvent(
            new PointerEvent(type, {
              pointerId: id,
              clientX: box.left + box.width * x,
              clientY: box.top + box.height * y,
              pointerType: "touch",
              isPrimary: id === 1,
              bubbles: true,
            }),
          );
        }
      },
      { picture, steps },
    );
  const count = () =>
    phone.$eval("#viewer .viewer-count", (each) => each.textContent);
  const shown = await count();
  // Two fingers from a tenth of the stage apart to three tenths: three times as large.
  await fingers([
    ["pointerdown", 1, 0.4, 0.5],
    ["pointerdown", 2, 0.5, 0.5],
    ["pointermove", 2, 0.6, 0.5],
    ["pointermove", 2, 0.7, 0.5],
    ["pointerup", 2, 0.7, 0.5],
    ["pointerup", 1, 0.4, 0.5],
  ]);
  const spread = await zoom();
  expect(
    Math.abs(spread.scale - 3) < 0.01,
    `Two fingers on the viewer of the phone zoom it ${JSON.stringify(spread)}, not 3 times.`,
  );
  if (animated) {
    const playing = await gifFramesIn(phone, picture, 500);
    const still = await zoom();
    expect(
      playing > 3 && still.scale === spread.scale && still.x === spread.x,
      `The animation zoomed in the viewer of the phone plays ${playing} frames a second, its zoom ${JSON.stringify(still)}, not ${JSON.stringify(spread)}.`,
    );
  }
  // One finger moves the large picture, and goes to no other.
  await fingers([
    ["pointerdown", 1, 0.6, 0.5],
    ["pointermove", 1, 0.5, 0.5],
    ["pointermove", 1, 0.4, 0.5],
    ["pointerup", 1, 0.4, 0.5],
  ]);
  const moved = await zoom();
  const after = await count();
  expect(
    moved.scale === spread.scale && moved.x < spread.x && after === shown,
    `One finger on the zoomed picture of the phone moved it to ${JSON.stringify(moved)} from ${JSON.stringify(spread)}, showing ${after}, not ${shown}.`,
  );
  // A double tap: whole again.
  await fingers([
    ["pointerdown", 1, 0.5, 0.5],
    ["pointerup", 1, 0.5, 0.5],
    ["pointerdown", 1, 0.5, 0.5],
    ["pointerup", 1, 0.5, 0.5],
  ]);
  const whole = await zoom();
  expect(
    whole.scale === 1 && whole.x === 0,
    `A double tap on the zoomed picture of the phone left it ${JSON.stringify(whole)}.`,
  );
  // The wheel zooms where it points; the viewer closed comes whole the next time.
  const stage = await phone.locator("#viewer .viewer-stage").boundingBox();
  await phone.mouse.move(stage.x + stage.width / 2, stage.y + stage.height / 2);
  await phone.mouse.wheel(0, -300);
  await phone.waitForFunction(
    (picture) =>
      new DOMMatrix(getComputedStyle(document.querySelector(picture)).transform)
        .a > 1.5,
    picture,
    { timeout: 5000 },
  );
  await phone.click("#viewer .viewer-close");
  await phone.waitForSelector("#viewer:not([open])", { state: "attached" });
  // The dialog tells of its closing a moment after it closed.
  const closed = await phone
    .waitForFunction(
      () =>
        document
          .querySelector("#viewer .viewer-stage")
          .style.getPropertyValue("--zoom") === "1",
      null,
      { timeout: 5000 },
    )
    .then(
      () => "1",
      () =>
        phone.$eval("#viewer .viewer-stage", (stage) =>
          stage.style.getPropertyValue("--zoom"),
        ),
    );
  expect(
    closed === "1",
    `The viewer of the phone closed keeps the zoom ${closed}.`,
  );
}

/**
 * How many frames the canvas of an animation of the probe GIF of gifTempoSteps went on
 * a second, read from the colour of its square at the top left, which each frame has
 * its own, at each frame of the page.
 */
function gifFramesIn(page, selector, ms) {
  return page.evaluate(
    async ({ selector, ms, colours }) => {
      // The canvas is looked for again at each step: a chat drawn anew brings a new
      // one, which plays on where the old one was. A canvas not yet drawn counts not.
      let canvas = null;
      const frame = () => {
        const now = document.querySelector(selector);
        if (now !== canvas) {
          canvas = now;
          return null;
        }
        const [r, g, b, a] = canvas
          .getContext("2d")
          .getImageData(10, 10, 1, 1).data;
        if (a === 0) {
          return null;
        }
        const off = colours.map(
          ([cr, cg, cb]) => (cr - r) ** 2 + (cg - g) ** 2 + (cb - b) ** 2,
        );
        return off.indexOf(Math.min(...off));
      };
      // A busy runner holds the page up now and then, and the player drops what a
      // pause of more than its LATE missed, as it should: a step after such a pause
      // counts neither its time nor its frames, so that the rate is the player's own.
      let last = frame();
      let went = 0;
      let counted = 0;
      const start = performance.now();
      let before = start;
      await new Promise((resolve) => {
        const step = () => {
          const now = frame();
          const at = performance.now();
          if (at - before <= 100) {
            counted += at - before;
            if (now !== null && last !== null) {
              went += (now - last + colours.length) % colours.length;
            }
          }
          before = at;
          last = now;
          if (counted < ms && at - start < ms * 5) {
            requestAnimationFrame(step);
          } else {
            resolve();
          }
        };
        requestAnimationFrame(step);
      });
      return went / (Math.max(counted, 1) / 1000);
    },
    { selector, ms, colours: GIF_COLOURS },
  );
}

/** The colours of the frames of the probe GIF, one for each. */
const GIF_COLOURS = [
  [230, 25, 75],
  [60, 180, 75],
  [255, 225, 25],
  [0, 130, 200],
  [245, 130, 48],
  [145, 30, 180],
  [70, 240, 240],
  [240, 50, 230],
];

/** An animation as SolidCraft's views make it: 8 frames of 100 ms, a colour for each. */
export function probeGif() {
  const width = 320;
  const height = 200;
  return gifOf(
    GIF_COLOURS.map((colour, at) => {
      const pixels = new Uint8Array(width * height * 4);
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          let paint = [240, 240, 240];
          if (x < 64 && y < 64) {
            paint = colour;
          } else if (y >= 180) {
            paint = GIF_COLOURS[Math.floor(x / 40)];
          } else if (y >= 90 && y < 120 && Math.floor(x / 40) === at) {
            paint = [40, 40, 40];
          }
          pixels.set([...paint, 255], (y * width + x) * 4);
        }
      }
      return { pixels, time: 100 };
    }),
    width,
    height,
  );
}

/**
 * The tempo slider under an animated view of the 3D model, as a user moves it: a GIF
 * as SolidCraft's views make it, 8 frames of 100 ms, plays on a canvas in the chat at
 * 10 frames a second, at 40 at 4× and at 2.5 at ¼×, by the keys and by a drag; Pause
 * holds it, a click opens it large at the same tempo, whose slider takes the arrows
 * for itself, and a still view has no slider. A paired phone fetches the GIF from its
 * server, plays it in the chat at the tempo of its slider, which no tap of it opens,
 * and large in the viewer at the same tempo; the chat drawn anew plays on at once.
 */
export async function gifTempoSteps(page, app) {
  // The run goes without motion, where an animation waits for Play.
  await page.evaluate(() => window.app.setSettings({ language: "en" }));
  await page.click('[data-panel="chat"]');
  const still = gifOf(
    GIF_COLOURS.slice(0, 2).map((colour) => ({
      pixels: Uint8Array.from({ length: 64 * 64 * 4 }, (_, at) =>
        at % 4 === 3 ? 255 : colour[at % 4],
      ),
      time: 100,
    })),
    64,
    64,
  );
  await app.evaluate(
    ({ BrowserWindow }, url) => {
      BrowserWindow.getAllWindows()[0]?.webContents.send("chat-event", {
        type: "views",
        title: "Without motion",
        pictures: [{ path: "e2e-still.gif", key: "e2e-still", url }],
      });
    },
    `data:image/gif;base64,${Buffer.from(still).toString("base64")}`,
  );
  const waiting = "#messages .views:last-child";
  await page.waitForSelector(`${waiting} canvas.view.gif-frame`, {
    timeout: 10_000,
  });
  const resting = await page.$eval(waiting, (row) =>
    row.querySelector(".gif-play")?.getAttribute("aria-label"),
  );
  const restingFrames = await gifFramesIn(
    page,
    `${waiting} canvas.view.gif-frame`,
    600,
  );
  expect(
    resting === "Play" && restingFrames === 0,
    `Without motion, the animation waits as "${resting}" and played ${restingFrames} frames a second.`,
  );
  await page.emulateMedia({ reducedMotion: "no-preference" });
  try {
    await gifTempoMoving(page, app);
  } finally {
    await page.emulateMedia({ reducedMotion: "reduce" });
  }
}

/** The tempo of an animated view, with motion, in the window and on the phone. */
async function gifTempoMoving(page, app) {
  const gif = probeGif();
  const url = `data:image/gif;base64,${Buffer.from(gif).toString("base64")}`;
  await page.evaluate(() => window.app.setSettings({ language: "en" }));
  await page.click('[data-panel="chat"]');
  // A view as SolidCraft's come to the window: by a chat event, whole.
  await app.evaluate(({ BrowserWindow }, url) => {
    BrowserWindow.getAllWindows()[0]?.webContents.send("chat-event", {
      type: "views",
      title: "The bar goes round",
      pictures: [{ path: "e2e-tempo.gif", key: "e2e-tempo", url }],
    });
  }, url);
  const view = "#messages .views:last-child canvas.view.gif-frame";
  const bar = "#messages .views:last-child .gif-tempo";
  await page.waitForSelector(view, { timeout: 10_000 });
  await page.$eval(view, (canvas) =>
    canvas.scrollIntoView({ block: "center" }),
  );
  const shown = await page.$eval("#messages .views:last-child", (row) => ({
    hidden: getComputedStyle(row.querySelector("img.view")).display,
    size: [
      row.querySelector("canvas").width,
      row.querySelector("canvas").height,
    ],
    factor: row.querySelector(".gif-factor").textContent,
    value: row.querySelector(".gif-speed").value,
  }));
  expect(
    shown.hidden === "none" &&
      shown.size.join() === "320,200" &&
      shown.factor === "1×" &&
      shown.value === "3",
    `The animated view shows as ${JSON.stringify(shown)}.`,
  );
  const normal = await gifFramesIn(page, view, 2_000);
  expect(
    normal > 8 && normal < 12,
    `The view plays ${normal} frames a second at 1×, not 10.`,
  );
  await page.focus(`${bar} .gif-speed`);
  await page.keyboard.press("End");
  const fast = await gifFramesIn(page, view, 500);
  expect(
    (await page.$eval(`${bar} .gif-factor`, (each) => each.textContent)) ===
      "4×" &&
      fast > 32 &&
      fast < 48,
    `The view plays ${fast} frames a second at 4×, not 40.`,
  );
  await page.keyboard.press("Home");
  const slow = await gifFramesIn(page, view, 2_000);
  expect(
    (await page.$eval(`${bar} .gif-factor`, (each) => each.textContent)) ===
      "0.25×" &&
      slow > 1.5 &&
      slow < 3.5,
    `The view plays ${slow} frames a second at ¼×, not 2.5.`,
  );
  // A drag to the right end of the slider: 4×, and no large view.
  const range = await page.locator(`${bar} .gif-speed`).boundingBox();
  await page.mouse.move(range.x + 4, range.y + range.height / 2);
  await page.mouse.down();
  await page.mouse.move(range.x + range.width - 2, range.y + range.height / 2, {
    steps: 8,
  });
  await page.mouse.up();
  expect(
    (await page.$eval(`${bar} .gif-factor`, (each) => each.textContent)) ===
      "4×" &&
      !(await page.evaluate(() => document.querySelector("#media-sheet").open)),
    "A drag of the slider set no 4× or opened the view large.",
  );
  await page.click(`${bar} .gif-play`);
  const paused = await gifFramesIn(page, view, 500);
  expect(paused === 0, `The paused view plays ${paused} frames a second.`);
  await page.click(`${bar} .gif-play`);
  // Large, at the same tempo; its arrows set the tempo of both, not the next picture.
  await page.click(view);
  await page.waitForSelector("#media-sheet[open] canvas.media-big.gif-frame", {
    timeout: 10_000,
  });
  const large = await gifFramesIn(page, "#media-sheet canvas.media-big", 500);
  expect(
    (await page.$eval(
      "#media-sheet .gif-factor",
      (each) => each.textContent,
    )) === "4×" && large > 32,
    `The large view plays ${large} frames a second, not 40.`,
  );
  await page.focus("#media-sheet .gif-speed");
  await page.keyboard.press("ArrowLeft");
  const both = await page.evaluate(() => [
    document.querySelector("#media-sheet .gif-factor").textContent,
    document.querySelector("#messages .views:last-child .gif-factor")
      .textContent,
    Boolean(document.querySelector("#media-sheet canvas.media-big")),
  ]);
  expect(
    both[0] === "3×" && both[1] === "3×" && both[2],
    `ArrowLeft in the large view gave ${JSON.stringify(both)}.`,
  );
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.waitForFunction(
    () => !document.querySelector("#media-sheet").open,
    null,
    { timeout: 5_000 },
  );
  // A still view keeps its picture, without a slider.
  const still = await page.evaluate(() => {
    const paper = document.createElement("canvas");
    paper.width = 80;
    paper.height = 60;
    paper.getContext("2d").fillRect(0, 0, 80, 60);
    return paper.toDataURL("image/jpeg");
  });
  await app.evaluate(({ BrowserWindow }, url) => {
    BrowserWindow.getAllWindows()[0]?.webContents.send("chat-event", {
      type: "views",
      title: "A still",
      pictures: [{ path: "e2e-still.jpg", key: "e2e-still", url }],
    });
  }, still);
  await page.waitForFunction(
    () =>
      document.querySelector("#messages .views:last-child img.view")?.complete,
    null,
    { timeout: 5_000 },
  );
  await page.waitForTimeout(300);
  expect(
    !(await page.$("#messages .views:last-child .gif-tempo")),
    "A still view has a tempo slider.",
  );
  // The phone: the GIF as a picture of the chat that its server serves, by the
  // stand-in of the picture model, then shown as a view, as the phone shows views.
  if (!(process.env.CI || process.env.PROMPTLINE_PHONE_HOST === "127.0.0.1")) {
    console.log(
      "The tempo slider of the phone goes untested here: PROMPTLINE_PHONE_HOST=127.0.0.1 tests it.",
    );
    return;
  }
  const folder = mkdtempSync(path.join(tmpdir(), "promptline-e2e-tempo-"));
  const file = path.join(folder, "tempo.gif");
  writeFileSync(file, gif);
  const was = await app.evaluate((_electron, file) => {
    const before = process.env.PROMPTLINE_PICTURE_STAND_IN;
    process.env.PROMPTLINE_PICTURE_STAND_IN = file;
    return before;
  }, file);
  const client = await mcpClient(page, "e2e-tempo");
  let phone = null;
  try {
    if (!client) {
      console.log(
        "The tempo slider of the phone goes untested here: another Promptline holds the port of MCP.",
      );
      return;
    }
    const { job } = await callTool(client, "generate_pictures", {
      prompt: "The bar goes round",
      count: 1,
    });
    await callTool(client, "wait_for_pictures", { job });
    phone = await pairPhone(page, app);
    await phone.emulateMedia({ reducedMotion: "no-preference" });
    const tile = "#messages [data-slides] [data-picture]";
    await phone.waitForSelector(tile, { timeout: 15_000 });
    const key = await phone.$$eval(
      tile,
      (tiles) => tiles[tiles.length - 1].dataset.picture,
    );
    // The row of a view, as phone/view.ts writes it, which comes again each time the
    // chat of the phone is drawn anew, as a view of the chat would. It is marked: the
    // chat of the phone shows the views of the steps before as well.
    await phone.evaluate((key) => {
      const messages = document.querySelector("#messages");
      const row = `<li class="message views" data-e2e="tempo"><p class="views-title">The bar goes round</p><button type="button" class="chat-picture view" data-picture="${key}" aria-label="View 1: The bar goes round"><img src="/api/picture?key=${encodeURIComponent(key)}" alt="" loading="lazy"></button></li>`;
      // Put back, it shows again in the middle of the chat, as a user keeps it there.
      const ensure = () => {
        if (!messages.querySelector('.message.views[data-e2e="tempo"]')) {
          messages.insertAdjacentHTML("beforeend", row);
          messages
            .querySelector('.message.views[data-e2e="tempo"]')
            .scrollIntoView({ block: "center" });
        }
      };
      new MutationObserver(ensure).observe(messages, { childList: true });
      ensure();
    }, key);
    const tempoRow = '#messages .views[data-e2e="tempo"]';
    const small = `${tempoRow} .chat-picture canvas.gif-frame`;
    await phone.waitForSelector(small, { timeout: 10_000 });
    // A view plays while it shows: in the middle of the chat, as a user scrolls to it.
    await phone.$eval(small, (canvas) =>
      canvas.scrollIntoView({ block: "center" }),
    );
    await phone.waitForTimeout(200);
    const onPhone = await gifFramesIn(phone, small, 2_000);
    const howPhone =
      onPhone > 8 && onPhone < 12
        ? null
        : await phone.evaluate(
            async ({ small, colours }) => {
              const seen = [];
              let ticks = 0;
              let canvas = null;
              const start = performance.now();
              await new Promise((done) => {
                const step = () => {
                  ticks += 1;
                  const at = Math.round(performance.now() - start);
                  const now = document.querySelector(small);
                  if (now !== canvas) {
                    canvas = now;
                    const box = now?.getBoundingClientRect();
                    seen.push([
                      at,
                      "canvas",
                      document.querySelectorAll(small).length,
                      box && [box.top, box.height, innerHeight].map(Math.round),
                    ]);
                  }
                  if (now) {
                    const [r, g, b] = now
                      .getContext("2d")
                      .getImageData(10, 10, 1, 1).data;
                    const off = colours.map(
                      ([cr, cg, cb]) =>
                        (cr - r) ** 2 + (cg - g) ** 2 + (cb - b) ** 2,
                    );
                    const index = off.indexOf(Math.min(...off));
                    if (seen.at(-1)?.[1] !== index) {
                      seen.push([at, index]);
                    }
                  }
                  if (performance.now() - start < 1000) {
                    requestAnimationFrame(step);
                  } else {
                    done();
                  }
                };
                requestAnimationFrame(step);
              });
              const row = document.querySelector(small)?.closest(".views");
              const shown = document.querySelector(small);
              const boxes = [];
              for (
                let each = shown?.parentElement;
                each;
                each = each.parentElement
              ) {
                const style = getComputedStyle(each);
                if (
                  /auto|scroll|hidden|clip/.test(style.overflowY) ||
                  style.display === "none" ||
                  style.visibility === "hidden"
                ) {
                  const box = each.getBoundingClientRect();
                  boxes.push([
                    `${each.tagName}#${each.id}.${[...each.classList].join(".")}`,
                    style.overflowY,
                    Math.round(box.top),
                    Math.round(box.bottom),
                    each.scrollTop,
                    each.scrollHeight,
                    each.clientHeight,
                  ]);
                }
              }
              const box = shown?.getBoundingClientRect();
              const over = box
                ? document.elementFromPoint(box.left + 10, box.top + 10)
                : null;
              return {
                boxes,
                over: over
                  ? `${over.tagName}#${over.id}.${[...over.classList].join(".")}`
                  : null,
                body: document.body.className,
                ticks,
                seen,
                visible: document.visibilityState,
                still: matchMedia("(prefers-reduced-motion: reduce)").matches,
                play: row
                  ?.querySelector(".gif-play")
                  ?.getAttribute("aria-label"),
                factor: row?.querySelector(".gif-factor")?.textContent,
                rows: document.querySelectorAll("#messages .views").length,
                src: row?.querySelector("img")?.getAttribute("src"),
              };
            },
            { small, colours: GIF_COLOURS },
          );
    expect(
      howPhone === null,
      `The phone plays the view ${onPhone} frames a second at 1×, not 10: ${JSON.stringify(howPhone)}.`,
    );
    const slider = phone.locator(`${tempoRow} .gif-speed`);
    const sliderBox = await slider.boundingBox();
    await slider.click({
      position: { x: sliderBox.width - 3, y: sliderBox.height / 2 },
    });
    const phoneFast = await gifFramesIn(phone, small, 500);
    const tapped = await phone.evaluate(
      (row) => ({
        factor: document.querySelector(`${row} .gif-factor`)?.textContent,
        viewer: document.querySelector("#viewer").open,
      }),
      tempoRow,
    );
    expect(
      tapped.factor === "4×" && phoneFast > 32 && !tapped.viewer,
      `A tap on the phone's slider played ${phoneFast} frames a second: ${JSON.stringify(tapped)}.`,
    );
    await phone.click(small);
    await phone.waitForSelector(
      "#viewer[open] canvas.viewer-picture.gif-frame",
      {
        timeout: 10_000,
      },
    );
    const inViewer = await gifFramesIn(
      phone,
      "#viewer canvas.viewer-picture",
      500,
    );
    expect(
      (await phone.$eval("#viewer .gif-factor", (each) => each.textContent)) ===
        "4×" && inViewer > 32,
      `The viewer of the phone plays ${inViewer} frames a second, not 40.`,
    );
    // Zoomed, it plays on: the viewer closes from there.
    await viewerZoomSteps(phone, true);
    // The chat drawn anew plays on at once, at its tempo.
    const again = await phone.evaluate(async (row) => {
      const canvas = document.querySelector(`${row} canvas`);
      document.querySelector(row).remove();
      await new Promise((resolve) => setTimeout(resolve, 0));
      const next = document.querySelector(`${row} canvas`);
      return {
        anew: Boolean(next) && next !== canvas,
        factor: document.querySelector(`${row} .gif-factor`)?.textContent,
      };
    }, tempoRow);
    expect(
      again.anew && again.factor === "4×",
      `The chat of the phone drawn anew shows the view as ${JSON.stringify(again)}.`,
    );
  } finally {
    if (phone) {
      await unpairPhone(page, phone);
    }
    if (client) {
      await client.close();
    }
    await app.evaluate((_electron, was) => {
      if (was === undefined) {
        delete process.env.PROMPTLINE_PICTURE_STAND_IN;
      } else {
        process.env.PROMPTLINE_PICTURE_STAND_IN = was;
      }
    }, was);
    await removeFolder(folder);
  }
}

/**
 * The search of the chat and the sheet of its pictures and PDFs, over a chat that has
 * a slideshow: Ctrl+F finds words from the newest, Enter goes to the one before, and a
 * picture of the sheet shows large, downloads where the user chooses, and is shown in
 * the chat; the save dialog answers with the file given.
 */
async function chatMediaSteps(page, app, saveTo) {
  await wholeChat(page);
  const mod =
    (await page.evaluate(() => document.body.dataset.platform)) === "darwin"
      ? "Meta"
      : "Control";
  // The draft chosen stands in the chat more than once: the user's message, the
  // answer of the stand-in that says it again, and the slideshow.
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press(`${mod}+F`);
  const focused = await page.evaluate(() =>
    document.activeElement?.classList.contains("chat-find-input"),
  );
  expect(focused, "Ctrl+F doesn't put the cursor in the search of the chat.");
  await page.keyboard.type("draft");
  const searched = () =>
    page.evaluate(() => {
      const now = CSS.highlights.get("chat-find-now");
      const range = now ? [...now][0] : null;
      const box = range?.getBoundingClientRect();
      const frame = document.querySelector("#messages").getBoundingClientRect();
      return {
        count: document.querySelector(".chat-find-count")?.textContent,
        found: CSS.highlights.get("chat-find")?.size ?? 0,
        now: now?.size ?? 0,
        words: range?.toString(),
        inView:
          !!box && box.top >= frame.top - 1 && box.bottom <= frame.bottom + 1,
        arrows: getComputedStyle(document.querySelector(".chat-find-step"))
          .display,
      };
    });
  const first = await searched();
  const total = first.found;
  expect(
    total >= 2 &&
      first.count === `${total} of ${total}` &&
      first.now === 1 &&
      /^draft$/i.test(first.words ?? "") &&
      first.inView &&
      first.arrows !== "none",
    `The search of the chat found ${JSON.stringify(first)}.`,
  );
  // Enter goes back, Shift+Enter forward, round at the ends.
  await page.keyboard.press("Enter");
  const earlier = await searched();
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.press("Shift+Enter");
  const round = await searched();
  await page.click('.chat-find-step[data-find="-1"]');
  const clicked = await searched();
  expect(
    earlier.count === `${total - 1} of ${total}` &&
      earlier.inView &&
      round.count === `1 of ${total}` &&
      clicked.count === `${total} of ${total}`,
    `The search of the chat went ${JSON.stringify([earlier, round, clicked].map((each) => each.count))}.`,
  );
  await page.fill(".chat-find-input", "no such words anywhere");
  const none = await searched();
  expect(
    none.count === "No match" && none.found === 0 && none.now === 0,
    `A search without a match shows ${JSON.stringify(none)}.`,
  );
  await page.focus(".chat-find-input");
  await page.keyboard.press("Escape");
  const ended = await page.evaluate(() => ({
    value: document.querySelector(".chat-find-input").value,
    found: CSS.highlights.has("chat-find"),
    arrows: getComputedStyle(document.querySelector(".chat-find-step")).display,
  }));
  expect(
    ended.value === "" && !ended.found && ended.arrows === "none",
    `Escape left the search as ${JSON.stringify(ended)}.`,
  );

  // The sheet: each picture of the chat as a tile, the newest first, each file as a row.
  await page.click(".chat-media-open");
  await page.waitForSelector("#media-sheet[open] .media-tile img");
  const sheet = await page.evaluate(() => {
    const shows = [...document.querySelectorAll("#messages .slideshow")];
    const newest = shows[shows.length - 1];
    return {
      tiles: document.querySelectorAll("#media-sheet .media-tile").length,
      pictures: document.querySelectorAll(
        "#messages .slideshow .slide-files [data-path]",
      ).length,
      files: document.querySelectorAll("#media-sheet .media-file").length,
      downloads: document.querySelectorAll("#messages > .message.download")
        .length,
      first: document.querySelector("#media-sheet .media-tile img")?.src,
      newest: newest?.querySelector(".slide-files [data-path]")?.dataset.url,
      title: document.querySelector("#media-title")?.textContent,
    };
  });
  expect(
    sheet.tiles === sheet.pictures &&
      sheet.tiles >= 3 &&
      sheet.files === sheet.downloads &&
      sheet.first === sheet.newest &&
      sheet.title === "Pictures and PDFs of the chat",
    `The sheet of the pictures shows ${JSON.stringify({ ...sheet, first: sheet.first?.slice(0, 40), newest: sheet.newest?.slice(0, 40) })}.`,
  );
  // The PDFs of one name as one, the newest with its date, the older ones folded under
  // it, to unfold and open.
  const versions = await page.evaluate(() => {
    const names = [
      ...document.querySelectorAll(
        "#messages > .message.download .download-name",
      ),
    ].map((name) => name.textContent);
    const outer = document.querySelector(
      "#media-sheet .media-heading + .media-files",
    );
    const top = [...(outer?.children ?? [])].filter((row) =>
      row.classList.contains("media-file"),
    );
    return {
      names: new Set(names).size,
      kugel: names.filter((name) => name === "Kugel.pdf").length,
      top: top.length,
      newest: top
        .find(
          (row) =>
            row.querySelector(".media-name")?.textContent === "Kugel.pdf",
        )
        ?.querySelector(".media-size")?.textContent,
      older: [...document.querySelectorAll("#media-sheet .media-older")].map(
        (fold) => ({
          summary: fold.querySelector("summary")?.textContent,
          rows: fold.querySelectorAll(".media-file").length,
          open: fold.querySelector("details")?.open,
          shown: fold.querySelector(".media-file")?.checkVisibility(),
        }),
      ),
    };
  });
  expect(
    versions.kugel >= 2 &&
      versions.top === versions.names &&
      /^PDF · \d.* · \d{2}\/\d{2}\/\d{4}, \d{2}:\d{2}$/.test(versions.newest) &&
      versions.older.some(
        (fold) =>
          fold.rows === versions.kugel - 1 &&
          fold.summary ===
            (fold.rows === 1
              ? "1 older version"
              : `${fold.rows} older versions`) &&
          !fold.open &&
          !fold.shown,
      ),
    `The sheet shows the versions of the guides as ${JSON.stringify(versions)}.`,
  );
  await page.locator("#media-sheet .media-older summary").first().click();
  const unfolded = await page.evaluate(() =>
    document
      .querySelector("#media-sheet .media-older .media-file")
      ?.checkVisibility(),
  );
  expect(unfolded, "A click on the older versions didn't unfold them.");
  // A click shows one large, whole as its file is, and the arrow keys go on.
  await page.locator("#media-sheet .media-tile .media-view").first().click();
  await page.waitForFunction(() => {
    const big = document.querySelector("#media-sheet .media-big");
    return big?.complete && big.naturalWidth === 96;
  });
  await page.keyboard.press("ArrowRight");
  const stepped = await page.evaluate(
    () => document.querySelector("#media-sheet .media-count")?.textContent,
  );
  expect(
    stepped === `2 / ${sheet.tiles}`,
    `The arrow key showed picture "${stepped}" of the sheet.`,
  );
  // Download saves it where the user chooses.
  await page.click('#media-sheet [data-media-act="download"]');
  await page
    .locator('#media-sheet [data-media-act="download"][data-done="saved"]')
    .waitFor({ timeout: 10_000 });
  const saved = await app.evaluate((_electron, file) => {
    const fs = process.getBuiltinModule("node:fs");
    const size = fs.statSync(file).size;
    fs.rmSync(file);
    return { size, asked: globalThis.e2eSaveAsked?.defaultPath };
  }, saveTo);
  expect(
    saved.size > 0 && /\.(png|jpe?g)$/i.test(saved.asked ?? ""),
    `The picture of the sheet downloaded as ${JSON.stringify(saved)}.`,
  );
  // Escape goes back to all of them, and a second closes the sheet.
  await page.keyboard.press("Escape");
  const back = await page.evaluate(() => ({
    open: document.querySelector("#media-sheet").open,
    tiles: document.querySelectorAll("#media-sheet .media-tile").length,
  }));
  expect(
    back.open && back.tiles === sheet.tiles,
    `Escape in a picture of the sheet left ${JSON.stringify(back)}.`,
  );
  // Escape goes back also when the focus has left the sheet.
  await page.locator("#media-sheet .media-tile .media-view").first().click();
  await page.waitForSelector("#media-sheet .media-big");
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("Escape");
  const unfocused = await page.evaluate(() => ({
    open: document.querySelector("#media-sheet").open,
    tiles: document.querySelectorAll("#media-sheet .media-tile").length,
  }));
  expect(
    unfocused.open && unfocused.tiles === sheet.tiles,
    `Escape in a picture of the sheet without the focus left ${JSON.stringify(unfocused)}.`,
  );
  // Show in Chat closes the sheet and shows the picture in its slideshow, marked.
  await page.locator("#media-sheet .media-tile .media-view").nth(2).click();
  await page.click('#media-sheet [data-media-act="find"]');
  await page.waitForSelector("#media-sheet:not([open])", { state: "attached" });
  const shown = await page.evaluate(() => {
    const shows = [...document.querySelectorAll("#messages .slideshow")];
    const newest = shows[shows.length - 1];
    const box = newest.getBoundingClientRect();
    const frame = document.querySelector("#messages").getBoundingClientRect();
    return {
      marked: newest.classList.contains("media-found"),
      index: newest.dataset.index,
      inView: box.bottom > frame.top && box.top < frame.bottom,
      panel: document
        .querySelector('[data-panel="chat"]')
        ?.getAttribute("aria-selected"),
    };
  });
  expect(
    shown.marked &&
      shown.index === "2" &&
      shown.inView &&
      shown.panel === "true",
    `Show in Chat showed ${JSON.stringify(shown)}.`,
  );
  // Read further up, the arrow over the end of the chat jumps back to the newest
  // message, and goes.
  await page.evaluate(() => {
    document.querySelector("#messages").scrollTop = 0;
  });
  await page.waitForSelector("#panel-chat .chat-end[data-shown] .chat-to-end", {
    state: "visible",
    timeout: 5_000,
  });
  await page.click("#panel-chat .chat-to-end");
  await page.waitForFunction(
    () => {
      const list = document.querySelector("#messages");
      return (
        list.scrollHeight - list.scrollTop - list.clientHeight < 4 &&
        !document.querySelector("#panel-chat .chat-end[data-shown]")
      );
    },
    null,
    { timeout: 5_000 },
  );
}

/**
 * Draws the whole chat of the window, as the user scrolls it up to its start: the
 * window draws the newest part of a long chat first, and checks that count all its
 * rows need all of them.
 */
async function wholeChat(page) {
  // By the page, as a sheet such as that of the phone may lie over the tab.
  await page.$eval('[data-panel="chat"]', (tab) => tab.click());
  const drawn = await page.evaluate(async () => {
    const messages = document.querySelector("#messages");
    const first = () =>
      messages.querySelector(":scope > [data-entry]")?.dataset.entry;
    const end = performance.now() + 15_000;
    while (
      first() !== undefined &&
      first() !== "0" &&
      performance.now() < end
    ) {
      messages.scrollTop = 0;
      messages.dispatchEvent(new Event("scroll"));
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    return first() ?? "0";
  });
  expect(drawn === "0", `The chat drew back only to entry ${drawn}.`);
}
