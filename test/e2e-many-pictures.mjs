// Forty pictures at 500 PPI in one drawing, as an O1 project of the user held them, walked
// as the user and the chat agent do (docs/decisions/0532-pictures-at-the-size-the-view-
// shows.md): the window decodes each at the size that it shows it, off the page, so that
// it stays quick, CanvasKit's memory stays small and the window rests while idle; and a
// trap of CanvasKit, as when its memory ran out, starts the canvas again instead of
// leaving it dead. test/e2e.mjs runs these steps with its own helpers. The pictures are
// synthetic, made in the page.

import { spawnSync } from "node:child_process";

/**
 * A module of WebAssembly whose function traps, as CanvasKit's did: with "memory access
 * out of bounds", as for the user, (module (memory 1) (func (export "f") (drop
 * (i32.load (i32.const 70000))))). Electron's page on Linux has no handler for the
 * signal of an access out of bounds: on the runner of the CI it stood still for
 * minutes and then crashed, which the main process answers by loading the page again
 * (src/main/page-again.ts). There it traps with "unreachable", as CanvasKit does where
 * it aborts, (module (func (export "f") unreachable)).
 */
const TRAP =
  process.platform === "linux"
    ? [
        0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, 0x01, 0x04, 0x01, 0x60,
        0x00, 0x00, 0x03, 0x02, 0x01, 0x00, 0x07, 0x05, 0x01, 0x01, 0x66, 0x00,
        0x00, 0x0a, 0x05, 0x01, 0x03, 0x00, 0x00, 0x0b,
      ]
    : [
        0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, 0x01, 0x04, 0x01, 0x60,
        0x00, 0x00, 0x03, 0x02, 0x01, 0x00, 0x05, 0x03, 0x01, 0x00, 0x01, 0x07,
        0x05, 0x01, 0x01, 0x66, 0x00, 0x00, 0x0a, 0x0c, 0x01, 0x0a, 0x00, 0x41,
        0xf0, 0xa2, 0x04, 0x28, 0x02, 0x00, 0x1a, 0x0b,
      ];

/** How many pictures, and how many of them are of 25 million pixels rather than 9. */
const PICTURES = 40;
const LARGE = 4;

/**
 * Generous limits, in ms and MB, for a machine that runs other tests at the same time:
 * the window took 8 to 50 s to place such pictures, 25 s to show such a drawing, 20 s
 * for each step of the chat, 17 s for a preview, and held 1.3 GB in CanvasKit's memory
 * before.
 */
export const LIMITS = {
  page: 30_000,
  place: 90_000,
  edit: 15_000,
  decoded: 60_000,
  step: 15_000,
  frame: 3000,
  preview: 15_000,
  heapMb: 768,
  idleShare: 0.25,
};

/** The share of a second that the page's thread was busy over a while of rest. */
async function busyShare(page, ms) {
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send("Performance.enable");
    const busy = async () =>
      (await cdp.send("Performance.getMetrics")).metrics.find(
        (each) => each.name === "TaskDuration",
      ).value;
    const before = await busy();
    await page.waitForTimeout(ms);
    return ((await busy()) - before) / (ms / 1000);
  } finally {
    await cdp.detach();
  }
}

/** Whether the canvas shows every picture within the limit, none still on its way from the worker. */
const shownAll = (page) =>
  page
    .waitForFunction(
      () => {
        const shown = document.querySelector("#canvas").dataset;
        return shown.decoding === "0" && Number(shown.pictureMb) > 0;
      },
      null,
      { timeout: LIMITS.decoded, polling: 250 },
    )
    .then(
      () => true,
      () => false,
    );

/**
 * How long the page keeps the user waiting, in ms: until it answers and draws its next
 * frame, or a second after it answered where it draws none, as a hidden window.
 */
const frameAfter = async (page) => {
  const started = Date.now();
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        requestAnimationFrame(() => setTimeout(resolve, 0));
        setTimeout(resolve, 1000);
      }),
  );
  return Date.now() - started;
};

/**
 * Waits for a part of the steps, and fails naming it where it takes longer than its
 * limit, rather than leaving the run to its own timeout.
 */
async function within(what, ms, doing) {
  let late;
  const timeout = new Promise((_, reject) => {
    late = setTimeout(() => {
      const error = new Error(`${what} took longer than ${ms} ms.`);
      // At once: the run tells its error only after it closed the app, which a page
      // that stands still keeps from closing.
      console.log(`Forty pictures at 500 PPI: ${error.message}`);
      reject(error);
    }, ms);
  });
  try {
    return await Promise.race([doing, timeout]);
  } finally {
    clearTimeout(late);
  }
}

/** What a promise gives within a few seconds, as text, else that it gave nothing. */
const answerOf = (doing, ms = 5000) =>
  Promise.race([
    doing.then(
      (value) => JSON.stringify(value),
      (error) => `an error: ${error.message}`,
    ),
    new Promise((resolve) => setTimeout(() => resolve("nothing"), ms)),
  ]);

/**
 * Where the page stands still, as the debugger sees it, through a session of the
 * debugger opened while the page still answered: its function calls, the innermost
 * first; empty where it doesn't pause within a few seconds.
 */
async function stuckAt(debug) {
  const paused = new Promise((resolve) =>
    debug.once("Debugger.paused", resolve),
  );
  void debug.send("Debugger.pause").catch(() => {});
  const event = await Promise.race([
    paused,
    new Promise((resolve) => setTimeout(() => resolve(null), 5000)),
  ]);
  return (event?.callFrames ?? [])
    .slice(0, 12)
    .map(
      (frame) =>
        `${frame.functionName || "?"} ${frame.url.split("/").pop()}:${frame.location.lineNumber + 1}:${frame.location.columnNumber + 1}`,
    )
    .join(" < ");
}

/** Closes the app by force, with every process of it, so that the run ends. */
function closeByForce(app) {
  const { pid } = app.process();
  if (process.platform === "win32") {
    spawnSync("taskkill", ["/T", "/F", "/PID", String(pid)]);
    return;
  }
  try {
    // Its group, which the launch made of it.
    process.kill(-pid, "SIGKILL");
  } catch {
    app.process().kill("SIGKILL");
  }
}

/**
 * Tells how the app stands where the canvas didn't answer, as after a trap: whether the
 * main process and the page answer, where the page stands still, and what the page
 * said meanwhile; and closes the app by force where it stands still, so that the run
 * ends with its error rather than at its timeout.
 */
async function toldAfterTrap(page, app, debug, said) {
  const main = await answerOf(app.evaluate(() => "it answers"));
  const shown = await answerOf(
    page.evaluate(() => ({
      renewed: document.body.dataset.canvasRenewed,
      renewing: document.body.dataset.canvasRenewing,
      failure: document.body.dataset.failure,
      renderer: document.querySelector("#canvas").dataset.renderer,
      seen: document.visibilityState,
    })),
  );
  const stuck = shown === "nothing" && debug ? await stuckAt(debug) : "";
  console.log(
    `Forty pictures at 500 PPI: after the trap, the main process gave ${main}, the page gave ${shown}${stuck ? `, and stands still at ${stuck}` : ""}; the page said: ${said.join(" | ") || "nothing"}`,
  );
  if (main === "nothing" || shown === "nothing") {
    closeByForce(app);
  }
}

/**
 * Places forty pictures of 3000² and 5000² pixels, as 500 PPI makes them of 152 and
 * 254 mm, in one step, and checks that the window shows them all within a while, stays
 * small in CanvasKit's memory and rests, that four changes by the chat and a preview
 * come at once, and that a trap of CanvasKit starts the canvas again; all undone after.
 * Gives what it measured.
 */
export async function manyPicturesSteps(
  page,
  app,
  { expect, mcpClient, callTool },
) {
  const client = await within(
    "Connecting the chat",
    LIMITS.page,
    mcpClient(page, "e2e-many-pictures"),
  );
  if (!client) {
    return null;
  }
  const measured = {};
  const data = () =>
    page.evaluate(() => ({
      ...document.querySelector("#canvas").dataset,
      failure: document.body.dataset.failure,
      renewed: document.body.dataset.canvasRenewed,
    }));
  // What the page said around the trap, and a session of the debugger meanwhile.
  const said = [];
  let debug = null;
  try {
    const placed = await within(
      "Making and placing forty pictures",
      LIMITS.place,
      page.evaluate(
        async ({ count, large }) => {
          // A picture of each size, drawn and encoded once; each of the forty is its own
          // file all the same, with a comment of its own after the JPEG's start, which
          // the window decodes as a picture of its own, as it does a picture of the user.
          const made = performance.now();
          const drawn = async (side, hue) => {
            const paper = new OffscreenCanvas(side, side);
            const pen = paper.getContext("2d");
            const shade = pen.createLinearGradient(0, 0, side, side);
            shade.addColorStop(0, `hsl(${hue} 70% 55%)`);
            shade.addColorStop(1, `hsl(${hue + 120} 70% 45%)`);
            pen.fillStyle = shade;
            pen.fillRect(0, 0, side, side);
            for (let circle = 0; circle < 40; circle += 1) {
              const at = circle / 40;
              pen.fillStyle = `hsl(${(hue + circle * 37) % 360} 80% 50% / 0.6)`;
              pen.beginPath();
              pen.arc(
                ((at * 7919) % 1) * side,
                ((at * 104729) % 1) * side,
                (0.02 + ((at * 13) % 1) * 0.1) * side,
                0,
                Math.PI * 2,
              );
              pen.fill();
            }
            const blob = await paper.convertToBlob({
              type: "image/jpeg",
              quality: 0.85,
            });
            return new Uint8Array(await blob.arrayBuffer());
          };
          const sources = {
            5000: await drawn(5000, 30),
            3000: await drawn(3000, 200),
          };
          const urlOf = (bytes, at) => {
            const note = new TextEncoder().encode(`e2e picture ${at}`);
            const comment = Uint8Array.from([
              0xff,
              0xfe,
              0,
              note.length + 2,
              ...note,
            ]);
            const blob = new Blob(
              [bytes.subarray(0, 2), comment, bytes.subarray(2)],
              { type: "image/jpeg" },
            );
            return new Promise((resolve) => {
              const reader = new FileReader();
              reader.onload = () => resolve(reader.result);
              reader.readAsDataURL(blob);
            });
          };
          const objects = [];
          for (let at = 0; at < count; at += 1) {
            const side = at < large ? 5000 : 3000;
            const src = await urlOf(sources[side], at);
            // 500 pixels per inch: 3000 pixels are 152.4 mm, 5000 are 254.
            const mm = (side / 500) * 25.4;
            objects.push({
              id: `e2e-ppi-${at}`,
              kind: "image",
              name: `Print ${at + 1}`,
              transform: [1, 0, 0, 1, (at % 8) * 260, Math.floor(at / 8) * 260],
              style: { fill: null, stroke: null, strokeWidth: 0 },
              process: null,
              width: mm,
              height: mm,
              src,
            });
          }
          const shown = await window.app.document();
          const layer =
            shown.layers.find((each) => each.visible && !each.locked) ??
            shown.layers[0];
          const editing = performance.now();
          const answer = await window.app.edit(
            "Place forty pictures at 500 PPI",
            objects.map((object, index) => ({
              type: "add-object",
              layer: layer.id,
              index,
              object,
            })),
          );
          return {
            answer,
            ms: Math.round(performance.now() - editing),
            made: Math.round(editing - made),
          };
        },
        { count: PICTURES, large: LARGE },
      ),
    );
    measured.madeMs = placed.made;
    measured.editMs = placed.ms;
    const placedAt = Date.now();
    expect(
      !placed.answer && measured.editMs <= LIMITS.edit,
      `Placing forty pictures took ${measured.editMs} ms and answered ${placed.answer}.`,
    );
    // The whole drawing in view, as the user looks at it; all shown once the canvas
    // drew that view and has no picture left on its way.
    await within(
      "Fitting the view",
      LIMITS.page,
      (async () => {
        await app.evaluate(({ BrowserWindow }) =>
          BrowserWindow.getAllWindows()[0]?.webContents.send(
            "menu-command",
            "zoom-fit",
          ),
        );
        await frameAfter(page);
        await frameAfter(page);
      })(),
    );
    const decoded = await shownAll(page);
    measured.decodedMs = Date.now() - placedAt;
    expect(
      decoded,
      `The window didn't show all forty pictures within ${LIMITS.decoded} ms.`,
    );
    let shown = await within("Reading the canvas", LIMITS.page, data());
    expect(
      shown.failure === undefined,
      `The canvas failed with forty pictures: ${shown.failure}`,
    );
    // CanvasKit's memory holds the pictures at the size that the canvas shows them.
    measured.heapMb = Number(shown.heapMb);
    measured.pictureMb = Number(shown.pictureMb);
    expect(
      measured.heapMb <= LIMITS.heapMb,
      `CanvasKit's memory grew to ${shown.heapMb} MB with forty pictures, ${shown.pictureMb} MB of them pictures.`,
    );
    // At rest, the window does nothing.
    await page.waitForTimeout(1000);
    measured.idleShare = await within(
      "Measuring the window at rest",
      LIMITS.page,
      busyShare(page, 4000),
    );
    expect(
      measured.idleShare <= LIMITS.idleShare,
      `The window was busy ${Math.round(measured.idleShare * 100)} % of the time at rest with forty pictures.`,
    );
    // Four changes by the chat, and the window draws them at once.
    let started = Date.now();
    const changes = await within(
      "run_tools with forty pictures",
      LIMITS.step * 4,
      client.callTool({
        name: "run_tools",
        arguments: {
          label: "Move four pictures",
          calls: [0, 1, 2, 3].map((at) => ({
            tool: "update_object",
            args: { id: `e2e-ppi-${at}`, left: 10 + at * 260 },
          })),
        },
      }),
    );
    expect(
      !changes.isError,
      `run_tools with forty pictures answered ${JSON.stringify(changes).slice(0, 300)}`,
    );
    measured.stepMs = Date.now() - started;
    measured.frameMs = await within(
      "Waiting for the window after four changes",
      LIMITS.page,
      frameAfter(page),
    );
    expect(
      measured.stepMs <= LIMITS.step && measured.frameMs <= LIMITS.frame,
      `Four changes took ${measured.stepMs} ms, and the window drew them ${measured.frameMs} ms later.`,
    );
    // A preview for the chat, at the size that it shows the pictures.
    started = Date.now();
    const preview = await within(
      "render_preview of forty pictures",
      LIMITS.preview * 4,
      callTool(client, "render_preview", {}),
    );
    measured.previewMs = Date.now() - started;
    expect(
      preview.content.some((each) => each.type === "image") &&
        measured.previewMs <= LIMITS.preview,
      `render_preview of forty pictures took ${measured.previewMs} ms.`,
    );
    // What it measured, before the trap, so that a run that ends in it still tells.
    console.log(
      `Forty pictures at 500 PPI: made in ${measured.madeMs} ms, placed in ${measured.editMs} ms, all shown ${measured.decodedMs} ms after, CanvasKit ${measured.heapMb} MB (pictures ${measured.pictureMb} MB), busy ${Math.round(measured.idleShare * 100)} % at rest, four changes ${measured.stepMs} ms and drawn ${measured.frameMs} ms later, a preview ${measured.previewMs} ms.`,
    );
    // A trap of CanvasKit's WebAssembly, as when its memory ran out: the canvas starts
    // again, says so once, and draws the pictures again, rather than the window saying
    // that its canvas couldn't start and staying dead.
    const heard = (message) => said.push(String(message).slice(0, 300));
    const onConsole = (message) =>
      heard(`${message.type()}: ${message.text()}`);
    const onError = (error) => heard(`error: ${error}`);
    page.on("console", onConsole);
    page.on("pageerror", onError);
    // A session of the debugger, opened while the page answers, which can pause it
    // where it stands still after the trap.
    debug = await within(
      "Opening the debugger",
      LIMITS.page,
      page.context().newCDPSession(page),
    );
    await within(
      "Opening the debugger",
      LIMITS.page,
      debug.send("Debugger.enable"),
    );
    const before = await within("Reading the canvas", LIMITS.page, data());
    heard(
      `before the trap: renewed ${before.renewed}, renderer ${before.renderer}`,
    );
    started = Date.now();
    await within(
      "A trap of WebAssembly",
      LIMITS.page,
      page.evaluate(async (module) => {
        const { instance } = await WebAssembly.instantiate(
          Uint8Array.from(module),
        );
        // A moment after this call answered.
        setTimeout(() => instance.exports.f(), 100);
      }, TRAP),
    );
    const renewed = await page
      .waitForFunction(
        () =>
          document.body.dataset.canvasRenewed === "1" ||
          document.body.dataset.failure !== undefined,
        null,
        { timeout: 25_000, polling: 250 },
      )
      .then(
        () => true,
        () => false,
      );
    page.off("console", onConsole);
    page.off("pageerror", onError);
    if (!renewed) {
      await toldAfterTrap(page, app, debug, said);
    }
    void debug.detach().catch(() => {});
    debug = null;
    expect(renewed, "The canvas said nothing after a trap of CanvasKit.");
    expect(
      await shownAll(page),
      "The canvas didn't show the pictures again after a trap of CanvasKit.",
    );
    measured.renewedMs = Date.now() - started;
    shown = await within("Reading the canvas again", LIMITS.page, data());
    const note = await page
      .locator(".canvas-renewed")
      .textContent({ timeout: 5000 })
      .catch(() => "");
    expect(
      shown.failure === undefined &&
        /started again|neu gestartet/.test(note) &&
        Number(shown.objects) >= PICTURES,
      `After a trap of CanvasKit the canvas shows ${shown.objects} objects, says "${note}", and failed with ${shown.failure}.`,
    );
    console.log(
      `Forty pictures at 500 PPI: the canvas started again after a trap, and showed them all again ${measured.renewedMs} ms after it.`,
    );
    // The four changes, then the pictures.
    await within(
      "Undoing the forty pictures",
      LIMITS.step * 4,
      page.evaluate(async () => {
        await window.app.undo();
        await window.app.undo();
      }),
    );
    return measured;
  } catch (error) {
    // At once, as above; and the app closed by force where its page stands still, so
    // that the run ends with this error.
    console.log(`Forty pictures at 500 PPI failed: ${error.message}`);
    if ((await answerOf(page.evaluate(() => true))) === "nothing") {
      await toldAfterTrap(page, app, debug, said);
    }
    throw error;
  } finally {
    await within("Closing the chat", LIMITS.page, client.close());
  }
}
