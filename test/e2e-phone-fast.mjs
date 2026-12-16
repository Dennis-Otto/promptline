// Promptline Lite with a large drawing, walked as a user opens it on the phone:
// test/e2e.mjs runs these steps with its own helpers. The drawing has 40 pictures of
// 2,100 to 3,000 pixels a side, tens of MB, made up here; none of the user's.

/** How many pictures the large drawing has, and the most pixels of one on the phone. */
const PICTURES = 40;
const PHONE_PIXELS = 2048;
/** The most bytes of all of them as large as the canvas of the phone shows them, fitted. */
const PICTURE_BYTES = 12_000_000;

/**
 * Forty large pictures on a layer of their own, made in the page: JPEGs of a noisy
 * scene of one to two MB each, and every fourth a PNG that is clear round a disc.
 */
async function addLargeDrawing(page) {
  return page.evaluate(async (count) => {
    const started = performance.now();
    const noise = new OffscreenCanvas(256, 256);
    const pixels = new ImageData(256, 256);
    for (let at = 0; at < pixels.data.length; at += 4) {
      const value = Math.random() * 255;
      pixels.data.set([value, (value * 7) % 255, 255 - value, 255], at);
    }
    noise.getContext("2d").putImageData(pixels, 0, 0);
    const urlOf = (blob) =>
      new Promise((done) => {
        const reader = new FileReader();
        reader.onload = () => done(reader.result);
        reader.readAsDataURL(blob);
      });
    const shown = await window.app.document();
    const operations = [
      {
        type: "add-layer",
        layer: {
          ...shown.layers[0],
          id: "phone-large",
          name: "Phone large",
          objects: [],
          visible: true,
          locked: false,
        },
        index: 0,
      },
    ];
    let bytes = 0;
    for (let at = 0; at < count; at += 1) {
      const clear = at % 4 === 3;
      const width = 2100 + ((at * 137) % 900);
      const height = 2100 + ((at * 71) % 900);
      const paper = new OffscreenCanvas(width, height);
      const pen = paper.getContext("2d");
      if (clear) {
        pen.fillStyle = `hsl(${at * 9}, 80%, 60%)`;
        pen.beginPath();
        pen.arc(width / 2, height / 2, width / 2.4, 0, Math.PI * 2);
        pen.fill();
      } else {
        const fill = pen.createLinearGradient(0, 0, width, height);
        fill.addColorStop(0, `hsl(${at * 9}, 70%, 50%)`);
        fill.addColorStop(1, `hsl(${at * 9 + 120}, 70%, 40%)`);
        pen.fillStyle = fill;
        pen.fillRect(0, 0, width, height);
        pen.globalAlpha = 0.12;
        pen.fillStyle = pen.createPattern(noise, "repeat");
        pen.fillRect(0, 0, width, height);
        pen.globalAlpha = 1;
      }
      pen.fillStyle = "#000";
      pen.font = "400px sans-serif";
      pen.fillText(String(at), width / 4, height / 2);
      const src = await urlOf(
        await paper.convertToBlob({
          type: clear ? "image/png" : "image/jpeg",
          quality: 0.92,
        }),
      );
      bytes += src.length;
      operations.push({
        type: "add-object",
        layer: "phone-large",
        index: at,
        object: {
          id: `phone-large-${at}`,
          kind: "image",
          name: `Large picture ${at}`,
          transform: [
            1,
            0,
            0,
            1,
            10 + (at % 8) * 45,
            10 + Math.floor(at / 8) * 45,
          ],
          style: { fill: null, stroke: null, strokeWidth: 0 },
          process: null,
          width: 40,
          height: (40 * height) / width,
          src,
        },
      });
    }
    const encoded = Math.round(performance.now() - started);
    return {
      refused: await window.app.edit("Large drawing", operations),
      bytes,
      encoded,
    };
  }, PICTURES);
}

/**
 * Promptline Lite with a drawing of tens of MB: the page opened again shows the chat
 * at once, from a first message that holds the chat and is small, before the canvas;
 * the canvas holds no data of its pictures but their addresses, and shows all of them,
 * each loaded small and kept, and only by a paired phone. The drawing is undone after.
 */
export async function phoneLargeDrawingSteps(
  page,
  app,
  { expect, pairPhone, unpairPhone },
) {
  const started = Date.now();
  const made = await addLargeDrawing(page);
  const drawn = Date.now() - started;
  expect(
    made.refused === null && made.bytes > 25_000_000,
    `The large drawing: ${JSON.stringify(made)}.`,
  );
  const phone = await pairPhone(page, app);
  if (!phone) {
    await page.evaluate(() => window.app.undo());
    console.log(
      "Promptline Lite with a large drawing goes untested here: PROMPTLINE_PHONE_HOST=127.0.0.1 tests it.",
    );
    return;
  }
  try {
    // The chat has a message, as the user's has.
    if ((await phone.locator("#messages .message").count()) === 0) {
      await phone.evaluate(() =>
        fetch("/api/chat", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ prompt: "Hello from the sofa" }),
        }),
      );
      await phone.waitForSelector("#messages .message", { timeout: 10_000 });
    }
    // The first message of the app: the chat, small, without the canvas, which follows
    // without the data of its pictures.
    const stream = await phone.evaluate(async () => {
      const ended = new AbortController();
      const answer = await fetch("/api/events", { signal: ended.signal });
      const reader = answer.body.getReader();
      const decoder = new TextDecoder();
      let text = "";
      // The parts of the stream that carry data, not its retry or its heartbeat.
      const parts = () =>
        text.split("\n\n").filter((part) => part.startsWith("data: "));
      while (parts().length < 2) {
        const { value, done } = await reader.read();
        if (done) {
          break;
        }
        text += decoder.decode(value, { stream: true });
      }
      ended.abort();
      const [first, second] = parts();
      return {
        first: first.length,
        keys: Object.keys(JSON.parse(first.slice(6))),
        second: second.length,
        canvas: Object.keys(JSON.parse(second.slice(6))),
        inline: second.includes("data:image"),
      };
    });
    expect(
      stream.first < 64_000 &&
        stream.keys.includes("chat") &&
        !stream.keys.includes("canvas") &&
        stream.canvas.join() === "canvas" &&
        stream.second < 64_000 &&
        !stream.inline,
      `The first messages of the app to the phone: ${JSON.stringify(stream)}.`,
    );
    // Opened again, the page shows the chat at once.
    await phone.reload();
    const chatShown = await (
      await phone.waitForFunction(
        () =>
          document.querySelectorAll("#messages .message").length > 0 &&
          performance.now(),
        null,
        { timeout: 10_000 },
      )
    ).jsonValue();
    expect(
      chatShown < 3_000,
      `The phone showed the chat ${Math.round(chatShown)} ms after it opened.`,
    );
    // The canvas shows every picture by its address, each loaded small.
    await phone.click('[data-tab="canvas"]');
    const canvas = await (
      await phone.waitForFunction(
        (count) => {
          const hrefs = [
            ...document.querySelectorAll(
              '#drawing .drawing image[href^="/api/canvas-picture"]',
            ),
          ].map((image) => image.getAttribute("href"));
          const loaded = performance
            .getEntriesByType("resource")
            .filter((entry) => entry.name.includes("/api/canvas-picture"));
          return hrefs.length >= count &&
            new Set(
              loaded.map(
                (entry) =>
                  new URL(entry.name).pathname + new URL(entry.name).search,
              ),
            ).size >= count
            ? {
                hrefs: hrefs.length,
                inline: document.querySelectorAll(
                  '#drawing .drawing image[href^="data:"]',
                ).length,
                bytes: loaded.reduce(
                  (sum, entry) => sum + entry.encodedBodySize,
                  0,
                ),
                at: Math.round(performance.now()),
              }
            : false;
        },
        PICTURES,
        { timeout: 60_000 },
      )
    ).jsonValue();
    // Each as large as it shows on the phone: a few MB for all, not tens.
    expect(
      canvas.hrefs >= PICTURES &&
        canvas.inline === 0 &&
        canvas.bytes < PICTURE_BYTES,
      `The canvas of the phone shows ${JSON.stringify(canvas)}.`,
    );
    // A change of one object goes alone, in a few hundred bytes, not the canvas again,
    // and the phone draws it alone.
    const change = phone.evaluate(async () => {
      const ended = new AbortController();
      const answer = await fetch("/api/events", { signal: ended.signal });
      const reader = answer.body.getReader();
      const decoder = new TextDecoder();
      let text = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) {
          return null;
        }
        text += decoder.decode(value, { stream: true });
        const parts = text
          .split("\n\n")
          .filter((part) => part.startsWith("data: "));
        window.listening = parts.length >= 2;
        const changed = parts
          .slice(2)
          .find(
            (part) =>
              part.includes('"canvasChange"') || part.includes('"canvas"'),
          );
        if (changed) {
          ended.abort();
          return {
            bytes: changed.length,
            alone: changed.includes('"canvasChange"'),
          };
        }
      }
    });
    await phone.waitForFunction(() => window.listening === true);
    const renamed = Date.now();
    await page.evaluate(() =>
      window.app.edit("Rename a picture", [
        {
          type: "update-object",
          id: "phone-large-3",
          patch: { name: "Renamed on the computer" },
        },
      ]),
    );
    const shownOnPhone = await phone
      .waitForFunction(
        () =>
          document
            .getElementById("phone-large-3")
            ?.getAttribute("data-name") === "Renamed on the computer",
        null,
        { timeout: 10_000 },
      )
      .then(
        () => true,
        () => false,
      );
    const changeShown = Date.now() - renamed;
    const sent = await Promise.race([
      change,
      new Promise((done) => setTimeout(() => done(null), 10_000)),
    ]);
    await page.evaluate(() => window.app.undo());
    // The name back on the phone, and its picture with it, without a gap.
    const undone = await phone
      .waitForFunction(
        () => {
          const object = document.getElementById("phone-large-3");
          const shown = 'image[href^="/api/canvas-picture"]';
          return (
            object !== null &&
            object.getAttribute("data-name") !== "Renamed on the computer" &&
            (object.matches(shown) || object.querySelector(shown) !== null)
          );
        },
        null,
        { timeout: 10_000 },
      )
      .then(
        () => true,
        () => false,
      );
    expect(
      undone,
      "The undo of the rename didn't reach the phone with its picture.",
    );
    expect(
      shownOnPhone && sent?.alone === true && sent.bytes < 4_000,
      `A change of one object went to the phone as ${JSON.stringify(sent)}, shown: ${shownOnPhone}.`,
    );
    // Each picture small, as a JPEG where it is opaque and a PNG where it is clear,
    // kept a year, and none without the cookie of a paired phone.
    const pictures = await phone.evaluate(async () => {
      const hrefs = [
        ...new Set(
          [
            ...document.querySelectorAll(
              '#drawing .drawing image[href^="/api/canvas-picture"]',
            ),
          ].map((image) => image.getAttribute("href")),
        ),
      ];
      const seen = [];
      for (const href of hrefs) {
        const answer = await fetch(href);
        const bitmap = await createImageBitmap(await answer.blob());
        seen.push({
          type: answer.headers.get("content-type"),
          kept: answer.headers.get("cache-control"),
          longest: Math.max(bitmap.width, bitmap.height),
        });
        bitmap.close();
      }
      const stranger = await fetch(hrefs[0], {
        credentials: "omit",
        cache: "no-store",
      });
      return { seen, stranger: stranger.status };
    });
    const types = new Set(pictures.seen.map((each) => each.type));
    expect(
      pictures.seen.length >= PICTURES &&
        pictures.seen.every(
          (each) =>
            each.longest <= PHONE_PIXELS &&
            each.kept === "private, max-age=31536000, immutable",
        ) &&
        types.has("image/jpeg") &&
        types.has("image/png") &&
        pictures.stranger === 401,
      `The pictures of the canvas: ${JSON.stringify({ ...pictures, seen: pictures.seen.slice(0, 5) })}.`,
    );
    console.log(
      `Promptline Lite with ${PICTURES} pictures of ${Math.round(made.bytes / 1e6)} MB: first message ${(stream.first / 1024).toFixed(1)} KB, canvas ${(stream.second / 1024).toFixed(1)} KB, chat shown after ${Math.round(chatShown)} ms, all pictures after ${canvas.at} ms (${(canvas.bytes / 1e6).toFixed(1)} MB), a change of one object in ${sent?.bytes} bytes, shown after ${changeShown} ms; drawn in ${drawn} ms (made in ${made.encoded} ms), all in ${Date.now() - started} ms.`,
    );
  } finally {
    await phone.click('[data-tab="chat"]').catch(() => undefined);
    await unpairPhone(page, phone);
    await page.evaluate(() => window.app.undo());
  }
}
