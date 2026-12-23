// The page of Promptline Lite against a stand-in for Promptline, walked as a user does
// on the phone: test/e2e.mjs runs these steps with its own helpers. The stand-in, which
// only this computer reaches, sends what each step needs, and answers with a no or not
// at all where a step asks how the page takes that, which the app itself never does in a
// test: a message while Promptline is away, a stream that breaks off, a phone without an
// X1. The fingers are real touches, which the browser takes for scrolling where the page
// lets it, not a mouse.
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";

const TYPES = {
  html: "text/html",
  css: "text/css",
  js: "text/javascript",
  svg: "image/svg+xml",
  png: "image/png",
  webmanifest: "application/json",
};

/** What the phone may do besides, with `more`. */
const extras = (more = {}) => ({
  turn: null,
  laser: true,
  live: null,
  tabs: { active: 1, list: [{ id: 1, name: "Clock", dirty: false }] },
  shortcuts: [],
  ...more,
});

/** A chat of these entries, with `more`. */
const chatOf = (entries, more = {}) => ({
  entries,
  working: false,
  chat: 1,
  start: 0,
  first: 0,
  ...more,
});

/** A drawing of ten columns of squares on an artboard of 420 × 300 mm. */
const canvasOf = (count = 60, more = {}) => ({
  width: 420,
  height: 300,
  svg: [
    '<g id="cut" data-name="Cut" data-process="cut">',
    ...Array.from(
      { length: count },
      (_, at) =>
        `  <rect id="o${at}" data-name="Square ${at}" x="${10 + (at % 10) * 40}" y="${10 + Math.floor(at / 10) * 40}" width="30" height="30" fill="none" stroke="#ff0000"/>`,
    ),
    "</g>",
  ].join("\n"),
  photo: null,
  version: 7,
  ...more,
});

/** What the app sends first to a phone that listens. */
const firstOf = (more = {}) => ({
  build: "one",
  locale: "en",
  chat: chatOf([
    { type: "user", prompt: "Hello", chips: [] },
    { type: "text", text: "Hello from Promptline." },
  ]),
  writing: null,
  extras: extras(),
  canvas: canvasOf(),
  ...more,
});

/**
 * A stand-in for Promptline that serves the page of `folder` and `first` to each page
 * that listens. `send` sends a part to them, `drop` breaks their streams off, `away` has
 * it take a path's requests and hang up, as an app that ended, `mute` take them and never
 * answer, as a computer asleep, and `answers` gives a path another status and body than
 * 200 and `{ ok: true }`, `after` so many ms. `given` counts the requests that the page
 * gave up, and `frame` sends a still picture of the live video.
 */
async function standIn(folder, first) {
  const listening = new Set();
  const filming = new Set();
  const fake = {
    first,
    asked: [],
    given: [],
    away: new Set(),
    mute: new Set(),
    answers: {},
    frame(data) {
      for (const response of filming) {
        response.write(`data: ${data}\n\n`);
      }
    },
    send(part) {
      for (const response of listening) {
        response.write(`data: ${JSON.stringify(part)}\n\n`);
      }
    },
    drop() {
      for (const response of listening) {
        response.destroy();
      }
    },
  };
  const server = createServer((request, response) => {
    const url = new URL(request.url, "http://phone");
    const name = url.pathname === "/" ? "phone.html" : url.pathname.slice(1);
    const file = path.join(folder, name);
    if (
      request.method === "GET" &&
      /^[\w-]+\.\w+$/.test(name) &&
      existsSync(file)
    ) {
      const data = readFileSync(file);
      response
        .writeHead(200, { "content-type": TYPES[name.split(".").pop()] })
        // The build in the page, as the app writes it into it.
        .end(
          name === "phone.html"
            ? data
                .toString("utf8")
                .replace(
                  "</head>",
                  `<meta name="promptline-build" content="${fake.first.build}"></head>`,
                )
            : data,
        );
      return;
    }
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
    });
    request.on("end", () => {
      fake.asked.push({
        path: url.pathname,
        body: body ? JSON.parse(body) : null,
      });
      if (fake.away.has(url.pathname)) {
        request.socket.destroy();
        return;
      }
      if (fake.mute.has(url.pathname)) {
        response.on("close", () => fake.given.push(url.pathname));
        return;
      }
      if (url.pathname === "/api/live/frames") {
        response.writeHead(200, { "content-type": "text/event-stream" });
        response.flushHeaders();
        filming.add(response);
        response.on("close", () => filming.delete(response));
        return;
      }
      if (
        url.pathname === "/api/events" &&
        !fake.answers["/api/events"]?.status
      ) {
        response.writeHead(200, { "content-type": "text/event-stream" });
        response.write(`retry: 200\n\ndata: ${JSON.stringify(fake.first)}\n\n`);
        listening.add(response);
        response.on("close", () => listening.delete(response));
        return;
      }
      const answer = fake.answers[url.pathname];
      setTimeout(
        () =>
          response
            .writeHead(answer?.status ?? 200, {
              "content-type": answer?.type ?? "application/json",
            })
            .end(answer?.body ?? JSON.stringify({ ok: true })),
        answer?.after ?? 0,
      );
    });
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  return Object.assign(fake, {
    address: `http://127.0.0.1:${server.address().port}/`,
    asks: (at) => fake.asked.filter((each) => each.path === at),
    async close() {
      fake.drop();
      server.closeAllConnections();
      await new Promise((done) => server.close(done));
    },
  });
}

/** The page of a phone of a size, which hears the stand-in, with its fingers. */
async function phoneOf(open, fake, { width = 390, height = 760, scheme } = {}) {
  const page = await open(fake.address);
  const tools = await page.context().newCDPSession(page);
  await tools.send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 2,
    mobile: true,
  });
  await tools.send("Emulation.setTouchEmulationEnabled", { enabled: true });
  // In front, as a phone in the hand is, also where another window of the computer is.
  await tools.send("Emulation.setFocusEmulationEnabled", { enabled: true });
  await page.emulateMedia({ colorScheme: scheme ?? "light" });
  await page.waitForSelector('.link[data-state="on"]', { timeout: 10_000 });
  await page.waitForSelector("#messages .message", { timeout: 10_000 });
  const touch = (type, points) =>
    tools.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: points.map(([x, y], id) => ({ x, y, id })),
    });
  return Object.assign(page, {
    touch,
    /** The phone turned, or its keyboard opened. */
    async sized(width, height) {
      await tools.send("Emulation.setDeviceMetricsOverride", {
        width,
        height,
        deviceScaleFactor: 2,
        mobile: true,
      });
      await page.waitForFunction((height) => innerHeight === height, height);
      // The page has laid itself out by the second frame.
      await page.evaluate(
        () =>
          new Promise((done) =>
            requestAnimationFrame(() => requestAnimationFrame(done)),
          ),
      );
    },
    /** A finger from one place to another in steps, still down at its end where `held`. */
    async drag([x, y], [toX, toY], { steps = 8, held = false } = {}) {
      await touch("touchStart", [[x, y]]);
      for (let at = 1; at <= steps; at += 1) {
        await touch("touchMove", [
          [x + ((toX - x) * at) / steps, y + ((toY - y) * at) / steps],
        ]);
        await page.waitForTimeout(16);
      }
      if (!held) {
        await touch("touchEnd", []);
      }
    },
    async tap(x, y) {
      await touch("touchStart", [[x, y]]);
      await touch("touchEnd", []);
    },
  });
}

/** Has the page wait a tenth of the time that it waits for the app, or for its answer. */
const hurry = (phone) =>
  phone.evaluate(() => {
    const later = window.setTimeout;
    window.setTimeout = (run, ms = 0, ...more) =>
      later(run, ms > 5_000 ? ms / 10 : ms, ...more);
    const within = AbortSignal.timeout.bind(AbortSignal);
    AbortSignal.timeout = (ms) => within(ms / 10);
  });

/** Waits until what the stand-in heard holds, later on a busy computer; false after ten seconds. */
async function heard(phone, holds) {
  for (let waited = 0; !holds(); waited += 50) {
    if (waited >= 10_000) {
      return false;
    }
    await phone.waitForTimeout(50);
  }
  return true;
}

/** Waits for the line that says what came of a tap. */
const toasted = (phone, words) =>
  phone.waitForFunction(
    (words) => {
      const line = document.querySelector(".toast");
      return line.checkVisibility() && new RegExp(words).test(line.textContent);
    },
    words.source,
    { timeout: 15_000 },
  );

/** An assembly guide in German, as the app tells the phone of it. */
const GUIDE = {
  title: "Uhr mit Pendel und Zahnrädern",
  language: "de",
  tools: ["Holzleim"],
  parts: [{ letter: "A", name: "Rückwand", count: 2, width: 200, height: 150 }],
  steps: [1, 2, 3].map((step) => ({
    text: `Schritt ${step}: Stecke die Rückwand in die Seitenteile, bis die Zinken ganz einrasten.`,
    pictures: [],
    parts: ["A"],
  })),
};

/** A small PNG that the browser reads, as a photo of the phone. */
const PHOTO = {
  name: "photo.png",
  mimeType: "image/png",
  buffer: Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEUlEQVR42mN4+vQVVsQwtCQAl3WtASNxmg0AAAAASUVORK5CYII=",
    "base64",
  ),
};
const PHOTO_INPUT = '#composer input[type="file"]';
const FIELD = '#composer textarea[name="prompt"]';

/** The words, the chips and the line over the field, as the page shows them. */
const waiting = (phone) =>
  phone.evaluate(() => ({
    words: document.querySelector('#composer textarea[name="prompt"]').value,
    chips: document.querySelectorAll("#photos .photo-chip").length,
    unsent: document.querySelector(".unsent").checkVisibility()
      ? document.querySelector(".unsent").textContent
      : null,
  }));

/**
 * A message with a photo while Promptline is away, then while it has no window to send it
 * and while it answers with a no: its words and its photo come back into the field, and a
 * line says why. Sent again, it goes by the id that it had, and the line goes.
 */
async function unsentStep(phone, fake, expect) {
  await phone.setInputFiles(PHOTO_INPUT, [PHOTO]);
  await phone.waitForSelector("#photos .photo-chip");
  await phone.fill(FIELD, "Make it 5 mm higher");
  for (const [state, line, status] of [
    ["away", /can't be reached/],
    ["without a window", /window of Promptline isn't open/, 503],
    ["saying no", /didn't take/, 400],
  ]) {
    fake.away.clear();
    if (status) {
      fake.answers["/api/chat"] = { status, body: "{}" };
    } else {
      fake.away.add("/api/chat");
    }
    await phone.click("#composer .send");
    await phone.waitForFunction(
      (words) =>
        new RegExp(words).test(document.querySelector(".unsent").textContent),
      line.source,
      { timeout: 5_000 },
    );
    const left = await waiting(phone);
    expect(
      left.words === "Make it 5 mm higher" &&
        left.chips === 1 &&
        line.test(left.unsent),
      `A message to a Promptline that is ${state} left ${JSON.stringify(left)}.`,
    );
  }
  delete fake.answers["/api/chat"];
  await phone.click("#composer .send");
  await phone.waitForFunction(
    () => !document.querySelector(".unsent").checkVisibility(),
  );
  const sent = await waiting(phone);
  const asks = fake.asks("/api/chat").map((each) => each.body);
  expect(
    sent.words === "" &&
      sent.chips === 0 &&
      // Chromium sends one itself again where the app hangs up on it.
      asks.length >= 4 &&
      new Set(asks.map((each) => each.id)).size === 1 &&
      asks.at(-1).files.length === 1,
    `Sent again, the message left ${JSON.stringify(sent)} and went as ${JSON.stringify(asks.map(({ id, prompt, files }) => ({ id, prompt, files: files.length })))}.`,
  );
}

/**
 * More photos than a message takes, and one that no browser reads: those that fit come,
 * and a line says what was left out; a full message opens no pad for a sketch, which
 * would be lost, and says why. Sent at once, a message waits for its photos.
 */
async function photosStep(phone, fake, expect) {
  const said = () =>
    phone.evaluate(() => {
      const line = document.querySelector(".toast");
      return line.checkVisibility() ? line.textContent : null;
    });
  const broken = {
    name: "photo.heic",
    mimeType: "image/heic",
    buffer: Buffer.from("no picture"),
  };
  await phone.setInputFiles(PHOTO_INPUT, [broken, PHOTO]);
  await phone.waitForFunction(
    () =>
      document.querySelectorAll("#photos .photo-chip").length === 1 &&
      document.querySelectorAll("#photos .photo-coming").length === 0,
  );
  const unread = await said();
  await phone.setInputFiles(
    PHOTO_INPUT,
    Array.from({ length: 7 }, () => PHOTO),
  );
  await phone.waitForFunction(
    () => document.querySelectorAll("#photos .photo-chip").length === 6,
  );
  const left = await said();
  await phone.click(".sketch-open");
  await phone.waitForTimeout(300);
  const full = await said();
  const open = await phone.evaluate(
    () => document.querySelector("#sketch").open,
  );
  expect(
    /can't read: 1/.test(unread) &&
      /Left out: 2/.test(left) &&
      /6 photos and sketches at most/.test(full) &&
      !open,
    `The photos of the phone said ${JSON.stringify({ unread, left, full, open })}.`,
  );
  await phone.click("#photos [data-drop]");
  await phone.setInputFiles(PHOTO_INPUT, [PHOTO]);
  await phone.click("#composer .send");
  await phone.waitForFunction(
    () => document.querySelectorAll("#photos .photo-chip").length === 0,
  );
  const sent = fake.asks("/api/chat").map((each) => each.body.files.length);
  expect(
    sent.length === 1 && sent[0] === 6,
    `The messages went with ${JSON.stringify(sent)} photos.`,
  );
}

/**
 * The stream breaks off while the agent writes, as on a phone that sleeps, and the
 * answer ends meanwhile: the phone then shows the answer once, not its half below it.
 */
async function writingStep(phone, fake, expect) {
  // As an app of before answers, which says nothing of words that nobody writes.
  const { writing: _none, ...first } = fake.first;
  const { chat } = first;
  fake.send({
    chat: { ...chat, working: true },
    writing: { at: 0, text: "I drew the b" },
  });
  await phone.waitForSelector("#messages .writing");
  const answer = { type: "text", text: "I drew the box. It is 60 mm high." };
  fake.first = {
    ...first,
    chat: { ...chat, entries: [...chat.entries, answer] },
  };
  fake.drop();
  await phone.waitForFunction(
    (words) => document.querySelector("#messages").textContent.includes(words),
    answer.text,
    { timeout: 10_000 },
  );
  const rows = await phone.evaluate(() =>
    [...document.querySelectorAll("#messages > li")].map(
      (row) => row.textContent,
    ),
  );
  expect(
    rows.at(-1) === answer.text &&
      rows.filter((row) => row.startsWith("I drew")).length === 1,
    `After the stream broke off, the chat shows ${JSON.stringify(rows)}.`,
  );
}

/**
 * The Live tab while Promptline is away, then while it refuses: it asks a few times,
 * ever later, not hundreds of times a second, and says why it shows no video; Try Again
 * asks at once.
 */
async function liveStep(phone, fake, expect) {
  for (const state of ["away", "no"]) {
    fake.away.clear();
    if (state === "away") {
      fake.away.add("/api/live");
    } else {
      fake.answers["/api/live"] = { status: 503, body: "{}" };
    }
    fake.asked.length = 0;
    await phone.click('[data-tab="live"]');
    await phone.waitForTimeout(2_500);
    const seen = await phone.evaluate(() => ({
      note: document.querySelector(".live-note").textContent,
      again: document.querySelector(".live-again").checkVisibility(),
    }));
    // At once, then ever later; Chromium asks once more itself where the app hung up.
    const asks = fake.asks("/api/live").length;
    expect(
      asks >= 1 &&
        asks <= 6 &&
        /can't be reached/.test(seen.note) &&
        seen.again,
      `The Live tab asked a Promptline that is ${state} ${asks} times in 2.5 s and shows ${JSON.stringify(seen)}.`,
    );
    await phone.click(".live-again");
    expect(
      await heard(phone, () => fake.asks("/api/live").length > asks),
      "Try Again of the Live tab asked nothing.",
    );
    // Its answer comes before the tab is left, else the next look begins with it.
    await phone.waitForTimeout(300);
    await phone.click('[data-tab="chat"]');
  }
}

/**
 * Taps while Promptline is away: a line says that nothing was done, over the sheet that is
 * open too, and what they would have changed stays as it is: the project that is open,
 * the bar of the steps. Pictures and PDFs say why they are empty, and Try Again fills them.
 */
async function awayStep(phone, fake, expect) {
  /** The line at the bottom, where nothing lies over it. */
  const said = () =>
    phone.evaluate(() => {
      const line = document.querySelector(".toast");
      const box = line.getBoundingClientRect();
      const top = document.elementFromPoint(
        box.left + box.width / 2,
        box.top + box.height / 2,
      );
      return line.contains(top) ? line.textContent : null;
    });
  fake.away.add("/api/act").add("/api/undo").add("/api/media");
  await phone.selectOption(".projects select", "2");
  await phone.waitForFunction(() => !document.querySelector(".toast").hidden);
  const project = await phone.inputValue(".projects select");
  const line = await said();
  await phone.click(".turn-bar .keep");
  await phone.waitForSelector(".turn-bar .keep", { state: "visible" });
  expect(
    project === "1" && /^Not done/.test(line),
    `After a project that wasn't opened the phone names ${project} and says ${JSON.stringify(line)}.`,
  );
  await phone.click(".media-open");
  await phone.waitForSelector("#media .media-retry");
  fake.away.delete("/api/media");
  fake.answers["/api/media"] = {
    body: JSON.stringify({ pictures: ["1-a", "1-b"], files: [] }),
  };
  await phone.click("#media .media-retry");
  await phone.waitForFunction(
    () => document.querySelectorAll("#media .chat-picture").length === 2,
  );
  await phone.click("#media .media-close");
  await phone.waitForFunction(
    () => document.querySelector(".toast").hidden,
    null,
    {
      timeout: 10_000,
    },
  );
  // Use This One, over the picture that fills the screen.
  await phone.click("#messages .slides .chat-picture");
  await phone.click(".viewer-choose");
  await phone.waitForFunction(() => !document.querySelector(".toast").hidden);
  const over = await said();
  await phone.click(".viewer-close");
  await phone.waitForFunction(
    () => document.querySelector(".toast").parentElement === document.body,
  );
  const after = await said();
  expect(
    /^Not done/.test(over) && over === after,
    `Over the viewer the phone says ${JSON.stringify(over)}, and once it closed ${JSON.stringify(after)}.`,
  );
}

/** Where the first square stands on the screen, how wide it is, and what the page points at. */
const square = (phone) =>
  phone.evaluate(() => {
    const box = document.querySelector("#o0").getBoundingClientRect();
    const ask = document.querySelector(".ask");
    return {
      left: Math.round(box.left),
      width: Math.round(box.width * 10) / 10,
      asked: ask.checkVisibility() ? ask.textContent : null,
    };
  });

/**
 * Waits until the first square stands so many pixels from the left, five seconds at most:
 * the browser hands a page the last move of a finger with its next frame, which a busy
 * computer draws late. The page moves the canvas as it hears of it.
 */
const standsAt = (phone, left) =>
  phone
    .waitForFunction(
      (left) =>
        Math.round(
          document.querySelector("#o0").getBoundingClientRect().left,
        ) === left,
      left,
      { timeout: 5_000 },
    )
    .catch(() => {});

/**
 * The canvas under real fingers: it goes as far as one moves, the name of its plate with
 * it, also while the finger is down; a tap points at an object; a double tap fits the
 * canvas and points at nothing, even where the second touch slips by a pixel; and two
 * quick moves are no double tap. Another tab and back leaves it where it was, with what
 * changed meanwhile.
 */
async function canvasStep(phone, fake, expect) {
  await phone.click('[data-tab="canvas"]');
  await phone.waitForSelector("#o0");
  const fitted = await square(phone);
  const tag = () =>
    phone.evaluate(() =>
      Math.round(
        document.querySelector(".plate-tag").getBoundingClientRect().left -
          document.querySelector(".artboard").getBoundingClientRect().left,
      ),
    );
  const tagged = await tag();
  await phone.drag([80, 560], [200, 560], { held: true });
  await standsAt(phone, fitted.left + 120);
  const held = await square(phone);
  const tagHeld = await tag();
  await phone.touch("touchEnd", []);
  // Another move at once goes on from there, and doesn't fit the canvas.
  await phone.drag([200, 560], [160, 560]);
  await standsAt(phone, fitted.left + 80);
  const moved = await square(phone);
  expect(
    held.left === fitted.left + 120 &&
      Math.abs(tagHeld - tagged) <= 1 &&
      moved.left === fitted.left + 80 &&
      moved.asked === null,
    `The canvas went from ${fitted.left} to ${held.left} px as a finger moved 120 px, its name by ${tagHeld - tagged} px off, then to ${moved.left} px as it moved 40 px back.`,
  );
  // Two fingers apart from 60 to 120 px zoom it twice.
  const middle = { x: 195, y: 400 };
  const two = (half) => [
    [middle.x - half, middle.y],
    [middle.x + half, middle.y],
  ];
  await phone.touch("touchStart", two(30));
  for (let half = 35; half <= 60; half += 5) {
    await phone.touch("touchMove", two(half));
    await phone.waitForTimeout(16);
  }
  await phone.touch("touchEnd", []);
  const zoomed = await square(phone);
  expect(
    Math.abs(zoomed.width - 2 * fitted.width) < 0.5,
    `Two fingers zoomed the canvas from ${fitted.width} to ${zoomed.width} px a square.`,
  );
  // Another tab and back: the canvas is where it was, and isn't drawn anew.
  await phone.evaluate(() => {
    document.querySelector("#o0").kept = true;
  });
  await phone.click('[data-tab="chat"]');
  await phone.click('[data-tab="canvas"]');
  const back = await square(phone);
  const kept = await phone.evaluate(
    () => document.querySelector("#o0").kept === true,
  );
  expect(
    back.left === zoomed.left && back.width === zoomed.width && kept,
    `After another tab the canvas shows ${JSON.stringify(back)}, not ${JSON.stringify(zoomed)}, its drawing ${kept ? "kept" : "made anew"}.`,
  );
  // What changed while the chat showed is there once the canvas shows again.
  await phone.click('[data-tab="chat"]');
  const { svg, version, ...frame } = fake.first.canvas;
  const change = (at, name) =>
    fake.send({
      canvasChange: {
        base: version + at,
        version: version + at + 1,
        canvas: frame,
        hunks: [
          {
            from: 1,
            drop: 1,
            lines: [svg.split("\n")[1].replace("Square 0", name)],
          },
        ],
      },
    });
  change(0, "Once");
  change(1, "Twice");
  await phone.waitForTimeout(100);
  await phone.click('[data-tab="canvas"]');
  const named = () =>
    phone.evaluate(() => document.querySelector("#o0").dataset.name);
  expect(
    (await named()) === "Twice",
    `After two changes behind the chat, the first square is called ${await named()}.`,
  );
  change(2, "Three times");
  await phone.waitForFunction(
    () => document.querySelector("#o0").dataset.name === "Three times",
    null,
    { timeout: 5_000 },
  );
  for (const slip of [0, 1]) {
    await phone.tap(200, 400);
    await phone.waitForTimeout(60);
    await phone.touch("touchStart", [[200, 400]]);
    if (slip) {
      await phone.touch("touchMove", [[201, 400]]);
    }
    await phone.touch("touchEnd", []);
    await phone.waitForTimeout(450);
    const again = await square(phone);
    expect(
      again.left === fitted.left && again.asked === null,
      `A double tap with ${slip} px of slip left ${JSON.stringify(again)}, not ${JSON.stringify(fitted)}.`,
    );
    await phone.drag([80, 560], [140, 560]);
    await phone.waitForTimeout(400);
  }
  const spot = await phone.evaluate(() => {
    const box = document.querySelector("#o0").getBoundingClientRect();
    return [box.left + box.width / 2, box.top + box.height / 2];
  });
  // Its size, as the window measures it, stands over the button that goes on to the chat.
  fake.answers["/api/size"] = {
    body: JSON.stringify({ width: 30, height: 12.504 }),
  };
  await phone.tap(...spot);
  await phone.waitForFunction(
    () =>
      document.querySelectorAll("#drawing .pick").length === 1 &&
      document.querySelector(".pick-size").checkVisibility(),
    null,
    { timeout: 5_000 },
  );
  const size = await phone.textContent(".pick-size");
  await phone.waitForTimeout(400);
  await phone.tap(...spot);
  await phone.waitForFunction(
    () => !document.querySelector(".pick-size").checkVisibility(),
    null,
    { timeout: 5_000 },
  );
  expect(size === "30 × 12.5 mm", `The first square measures ${size}.`);
}

/** How a page of 320 pixels, the least, or of an ordinary phone shows what it has in German. */
async function narrowStep(phone, _fake, expect) {
  const seen = () =>
    phone.evaluate(() => {
      const wide = window.innerWidth;
      const shown = [
        ...document.querySelectorAll("button, a, select, textarea"),
      ].filter((each) => each.checkVisibility());
      const named = (each) =>
        `${each.className || each.dataset.tab} ${each.textContent.trim().slice(0, 20)}`;
      return {
        scrolls: document.documentElement.scrollWidth - wide,
        out: shown
          .filter((each) => {
            const box = each.getBoundingClientRect();
            return box.left < 0 || box.right > wide;
          })
          .map(named),
        broken: shown
          .filter(
            (each) =>
              each.matches(".download-card *, .turn-bar *, .guide-nav *") &&
              each.getBoundingClientRect().height > 56,
          )
          .map(named),
      };
    });
  const looks = {};
  await phone.waitForSelector(".download-card");
  looks.chat = await seen();
  const field = await phone.evaluate(
    () => document.querySelector("#composer textarea").clientWidth,
  );
  for (const tab of ["canvas", "live"]) {
    await phone.click(`[data-tab="${tab}"]`);
    looks[tab] = await seen();
  }
  await phone.click('[data-tab="chat"]');
  await phone.click(".download-steps");
  await phone.waitForSelector("#guide[open]");
  looks.guide = await seen();
  for (const [name, { scrolls, out, broken }] of Object.entries(looks)) {
    expect(
      scrolls <= 0 && out.length === 0 && broken.length === 0,
      `The phone in German at ${await phone.evaluate(() => innerWidth)} px, ${name}: ${JSON.stringify({ scrolls, out, broken })}.`,
    );
  }
  expect(field > 150, `The field of the phone is ${field} px wide.`);
  // A swipe across the words of a step goes on, which the browser leaves to the page.
  const words = await phone.locator(".guide-words").boundingBox();
  const from = [words.x + words.width - 30, words.y + 20];
  await phone.drag(from, [from[0] - 160, from[1]]);
  await phone.waitForFunction(
    () => /2 von 3/.test(document.querySelector(".guide-count").textContent),
    null,
    { timeout: 5_000 },
  );
}

/**
 * The computer falls asleep: the stream stays open and says nothing more, and nobody
 * answers a try to listen again. The page says so by itself, in front all the time, and
 * a tap is given up, so that it isn't done once the computer wakes up.
 */
async function silentStep(phone, fake, expect) {
  await hurry(phone);
  const stands = () =>
    phone.evaluate(() => ({
      state: document.querySelector(".link").dataset.state,
      named: document.querySelector(".link").getAttribute("aria-label"),
      away: document.querySelector(".away").checkVisibility(),
    }));
  fake.mute.add("/api/events").add("/api/undo").add("/api/act");
  // The last that the page hears.
  fake.send({ extras: extras() });
  await phone.waitForFunction(
    () => document.querySelector(".away").checkVisibility(),
    null,
    { timeout: 30_000 },
  );
  const asleep = await stands();
  await phone.click('[data-tab="canvas"]');
  await phone.click('[data-act="undo"]');
  await toasted(phone, /^Not done/);
  const gave = await heard(phone, () => fake.given.includes("/api/undo"));
  fake.mute.clear();
  await phone.waitForSelector('.link[data-state="on"]', { timeout: 30_000 });
  const awake = await stands();
  expect(
    asleep.state === "off" &&
      /^Not connected/.test(asleep.named) &&
      !awake.away &&
      /^Connected/.test(awake.named) &&
      gave,
    `A phone whose computer fell asleep shows ${JSON.stringify({ asleep, awake })} and gave up ${JSON.stringify(fake.given)}.`,
  );
}

/**
 * An answer that the agent offers goes once, however often it is tapped, its buttons gone
 * at once, and shows that it is on its way while it takes long; where Promptline doesn't
 * take it, the buttons are back.
 */
async function repliesStep(phone, fake, expect) {
  const seen = () =>
    phone.evaluate(() => ({
      buttons: document.querySelectorAll("#replies button").length,
      last: document.querySelector("#messages > li:last-child").textContent,
    }));
  const twice = async () => {
    const box = await phone.locator("#replies button").first().boundingBox();
    for (let at = 0; at < 2; at += 1) {
      await phone.tap(box.x + 10, box.y + 10);
    }
  };
  fake.answers["/api/chat"] = { status: 503, body: "{}", after: 3_000 };
  await twice();
  await phone.waitForSelector("#messages .sending", { timeout: 10_000 });
  const going = await seen();
  await phone.waitForFunction(
    () => document.querySelector(".unsent").checkVisibility(),
    null,
    { timeout: 15_000 },
  );
  const refused = await seen();
  expect(
    going.buttons === 0 &&
      going.last === "RoundSending …" &&
      refused.buttons === 2 &&
      refused.last === "Round or square?" &&
      fake.asks("/api/chat").length === 1,
    `An answer tapped twice went ${fake.asks("/api/chat").length} times: ${JSON.stringify({ going, refused })}.`,
  );
  await phone.fill(FIELD, "");
  delete fake.answers["/api/chat"];
  await twice();
  await heard(phone, () => fake.asks("/api/chat").length >= 2);
  // A second one would come by now.
  await phone.waitForTimeout(300);
  expect(
    (await seen()).buttons === 0 && fake.asks("/api/chat").length === 2,
    "The buttons of an answer that was sent are gone.",
  );
}

/**
 * The chat opens at its newest message, also under the bars that come after it, and stays
 * there as the keyboard takes its room; read further up, it stays where it is read.
 */
async function endStep(phone, _fake, expect) {
  const below = () =>
    phone.evaluate(() => {
      const list = document.querySelector("#messages");
      return Math.round(list.scrollHeight - list.scrollTop - list.clientHeight);
    });
  // The bars that come after the chat are there.
  await phone.waitForSelector(".turn-bar .keep");
  await phone.sized(390, 760);
  const opened = await below();
  await phone.sized(390, 420);
  const typing = await below();
  await phone.evaluate(() => {
    document.querySelector("#messages").scrollTop = 40;
  });
  // The page heard of it, as the arrow back to the end says.
  await phone.waitForSelector(".to-end-row[data-shown]", {
    state: "attached",
  });
  await phone.sized(390, 760);
  const read = await phone.evaluate(
    () => document.querySelector("#messages").scrollTop,
  );
  expect(
    opened <= 1 && typing <= 1 && read === 40,
    `The chat opened ${opened} px above its end, ${typing} px once the keyboard opened, and went from 40 to ${read} px further up.`,
  );
}

/**
 * A picture that is clear, such as a logo, goes to the agent as it is, not black, and a
 * photo as a JPEG.
 */
async function clearStep(phone, fake, expect) {
  const logo = await phone.evaluate(() => {
    const paper = document.createElement("canvas");
    paper.width = 40;
    paper.height = 40;
    paper.getContext("2d").fillRect(10, 10, 20, 20);
    return paper.toDataURL().split(",")[1];
  });
  await phone.setInputFiles(PHOTO_INPUT, [
    {
      name: "logo.png",
      mimeType: "image/png",
      buffer: Buffer.from(logo, "base64"),
    },
    PHOTO,
  ]);
  await phone.waitForFunction(
    () => document.querySelectorAll("#photos .photo-chip").length === 2,
  );
  await phone.click("#composer .send");
  await heard(phone, () => fake.asks("/api/chat").length > 0);
  const files = fake.asks("/api/chat")[0]?.body.files ?? [];
  const alphas = await phone.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const paper = document.createElement("canvas");
    paper.width = image.width;
    paper.height = image.height;
    const pen = paper.getContext("2d");
    pen.drawImage(image, 0, 0);
    return [2, 20].map((at) => pen.getImageData(at, at, 1, 1).data[3]);
  }, files[0]?.data);
  expect(
    files.map((file) => file.name).join() === "logo.png,photo.jpg" &&
      alphas.join() === "0,255",
    `The pictures of the phone went as ${files.map((file) => file.name)}, the logo with ${alphas} of its paper and its square.`,
  );
}

/** What stands beyond the screen of the phone, or under something else, and can't be tapped. */
const outOfReach = (phone) =>
  phone.evaluate(() =>
    [
      ...document.querySelectorAll(
        ".bar button, #composer :is(button, textarea, .photo-button), .canvas-tools button, .ask, .live-tools button, .live-cameras button, .live-again, .test-answers button",
      ),
    ]
      .filter((each) => each.checkVisibility({ visibilityProperty: true }))
      .filter((each) => {
        const box = each.getBoundingClientRect();
        const top = document.elementFromPoint(
          box.left + box.width / 2,
          box.top + box.height / 2,
        );
        return !(top && each.contains(top));
      })
      .map((each) => each.className || each.dataset.act || each.dataset.tab),
  );

/**
 * A low screen: a phone held across, one upright with its keyboard open, and the card of
 * the test of the devices on a small phone. All that is there to tap is in reach, and the
 * chat, the canvas and the video keep room.
 */
async function lowStep(phone, fake, expect) {
  const room = (selector) =>
    phone.evaluate(
      (selector) =>
        Math.round(
          document.querySelector(selector).getBoundingClientRect().height,
        ),
      selector,
    );
  await phone.sized(667, 331);
  const looks = {};
  for (const [tab, selector, least] of [
    ["chat", "#messages", 90],
    ["canvas", "#drawing", 200],
    ["live", ".live-stage", 240],
  ]) {
    await phone.click(`[data-tab="${tab}"]`);
    if (tab === "canvas") {
      await phone.waitForSelector("#o0");
    }
    looks[tab] = {
      out: await outOfReach(phone),
      room: await room(selector),
      least,
    };
  }
  await phone.click('[data-tab="chat"]');
  await phone.sized(375, 293);
  await phone.click(FIELD);
  looks.keyboard = {
    out: await outOfReach(phone),
    room: await room("#messages"),
    least: 60,
  };
  await phone.evaluate(() => document.activeElement.blur());
  fake.send({ extras: extras({ ...fake.first.extras, test: TEST_STEP }) });
  await phone.waitForSelector(".test-card:not([hidden])");
  for (const [width, height] of [
    [320, 568],
    [667, 331],
  ]) {
    await phone.sized(width, height);
    looks[`test ${width}`] = {
      out: await outOfReach(phone),
      room: await room(".test-card"),
      least: 180,
    };
  }
  // A guide held across: the words of a step beside its picture, and no picture of the
  // step before with one that has none.
  fake.answers["/api/guide"] = {
    body: JSON.stringify({
      ...GUIDE,
      steps: GUIDE.steps.map((step, at) => ({
        ...step,
        pictures: at === 0 ? ["1.png"] : [],
      })),
    }),
  };
  fake.answers["/api/guide/picture"] = {
    type: "image/png",
    body: PHOTO.buffer,
  };
  fake.send({ extras: extras(fake.first.extras) });
  await phone.click(".download-steps");
  await phone.waitForSelector("#guide[open]");
  const guide = () =>
    phone.evaluate(() => {
      const box = (selector) =>
        document.querySelector(selector).getBoundingClientRect();
      return {
        picture: document.querySelector(".guide-stage").checkVisibility(),
        read: box(".guide-paragraph").bottom <= box(".guide-nav").top,
      };
    });
  const across = await guide();
  await phone.click(".guide-next");
  const bare = await guide();
  expect(
    across.picture && across.read && !bare.picture && bare.read,
    `A guide held across shows ${JSON.stringify({ across, bare })}.`,
  );
  for (const [name, { out, room, least }] of Object.entries(looks)) {
    expect(
      out.length === 0 && room >= least,
      `On a low screen, ${name} leaves ${JSON.stringify(out)} out of reach and has ${room} px of ${least}.`,
    );
  }
}

/**
 * A recipe that asks for something keeps what was typed where Promptline is away, and
 * runs once it is back; the drawing as lasered that doesn't come leaves the plain one;
 * and a sketch opens once, however often its button was tapped.
 */
async function poorStep(phone, fake, expect) {
  fake.away.add("/api/act");
  await phone.click("#composer .library");
  await phone.click("#library [data-shortcut]");
  await phone.fill("#library [data-field]", "Mia");
  await phone.click(".library-run");
  await toasted(phone, /^Not done/);
  const kept = await phone.evaluate(() => ({
    open: document.querySelector("#library").open,
    typed: document.querySelector("#library [data-field]")?.value,
  }));
  fake.away.clear();
  await phone.click(".library-run");
  await phone.waitForFunction(() => !document.querySelector("#library").open);
  expect(
    kept.open &&
      kept.typed === "Mia" &&
      fake.asks("/api/act").at(-1).body.values.Name === "Mia",
    `A recipe that Promptline didn't take left ${JSON.stringify(kept)}.`,
  );
  await phone.click('[data-tab="canvas"]');
  await phone.waitForSelector("#o0");
  fake.answers["/api/look"] = { status: 503, body: "{}" };
  await phone.click('[data-act="look"]');
  await toasted(phone, /plain drawing/);
  const look = await phone.evaluate(() => ({
    pressed: document
      .querySelector('[data-act="look"]')
      .getAttribute("aria-pressed"),
    drawing: document.querySelector("#o0") !== null,
  }));
  expect(
    look.pressed === "false" && look.drawing,
    `The drawing as lasered that didn't come left ${JSON.stringify(look)}.`,
  );
  // The pad waits for the picture of the drawing.
  await phone.click('[data-tab="chat"]');
  fake.answers["/api/canvas-picture"] = {
    type: "image/png",
    body: PHOTO.buffer,
    after: 400,
  };
  const before = fake.asks("/api/canvas-picture").length;
  await phone.evaluate(() => {
    const button = document.querySelector(".sketch-open");
    button.click();
    button.click();
  });
  await phone.waitForSelector("#sketch[open]");
  await phone.waitForTimeout(500);
  const asks = fake.asks("/api/canvas-picture").length - before;
  expect(asks === 1, `The pad of a sketch was opened ${asks} times.`);
  // Add to Chat, tapped twice, adds it once.
  const ink = await phone.locator("#sketch .sketch-ink").boundingBox();
  await phone.drag([ink.x + 20, ink.y + 20], [ink.x + 120, ink.y + 60]);
  await phone.evaluate(() => {
    const send = document.querySelector('[data-sketch="send"]');
    send.click();
    send.click();
  });
  await phone.waitForSelector("#photos .photo-chip");
  await phone.waitForTimeout(200);
  const chips = await phone.locator("#photos .photo-chip").count();
  expect(chips === 1, `A sketch went into the message ${chips} times.`);
}

/**
 * The first page of a phone whose code is wrong, then of one that Promptline is away
 * from: the line under the field says which. A finger that lifts lets the page sound.
 */
async function pairStep(phone, fake, expect) {
  await phone.evaluate(() => {
    window.sounded = [];
    window.AudioContext = class {
      state = "suspended";
      resume() {
        window.sounded.push(window.event?.type);
        return Promise.resolve();
      }
    };
  });
  await phone.tap(200, 400);
  const sounded = await phone.evaluate(() => window.sounded);
  expect(
    sounded.includes("pointerup"),
    `The page asked to sound as of ${JSON.stringify(sounded)}.`,
  );
  fake.answers["/api/events"] = { status: 401 };
  fake.answers["/api/hello"] = { status: 401, body: "{}" };
  fake.answers["/api/pair"] = { status: 403, body: "{}" };
  fake.drop();
  await phone.waitForSelector("#pair:not([hidden])", { timeout: 10_000 });
  const says = async () => {
    await phone.fill('#pair-form input[name="code"]', "482 913");
    // The try takes the line of the one before away at once, and brings its own.
    const cleared = await phone.evaluate(() => {
      document.querySelector(".pair-button").click();
      return !document.querySelector(".pair-wrong").checkVisibility();
    });
    await phone.waitForSelector(".pair-wrong", { timeout: 15_000 });
    return cleared ? phone.textContent(".pair-wrong") : "the line of before";
  };
  const wrong = await says();
  fake.away.add("/api/pair");
  const away = await says();
  expect(
    /wrong or ran out/.test(wrong) && /can't be reached/.test(away),
    `The pairing says ${JSON.stringify({ wrong, away })}.`,
  );
}

/** The X1's live video as the app tells the phone of it, which nobody watches yet. */
const LIVE = {
  paired: true,
  state: "off",
  camera: "far",
  asked: { n: 0, on: false, camera: "far" },
};

/**
 * The Wi-Fi breaks off while the phone watches the laser: the picture that stands still is
 * live no more, and the page says why; once Promptline answers again, the video plays anew
 * by itself.
 */
async function stillStep(phone, fake, expect) {
  fake.answers["/api/live"] = {
    body: JSON.stringify({ watcher: "w1", ended: null }),
  };
  // Still pictures, which every browser of a test plays.
  await phone.evaluate(() =>
    localStorage.setItem("promptline-live-mode", "jpeg"),
  );
  await phone.reload();
  await phone.waitForSelector('.link[data-state="on"]');
  await phone.evaluate(() => {
    const within = AbortSignal.timeout.bind(AbortSignal);
    AbortSignal.timeout = (ms) => within(ms / 8);
  });
  const picture = PHOTO.buffer.toString("base64");
  const film = setInterval(() => fake.frame(picture), 100);
  const stands = () =>
    phone.evaluate(() => ({
      live: document.querySelector(".live-badge").checkVisibility(),
      note: document.querySelector(".live-note").checkVisibility()
        ? document.querySelector(".live-note").textContent
        : null,
    }));
  const lives = () =>
    phone.waitForFunction(
      () => document.querySelector(".live-badge").checkVisibility(),
      null,
      { timeout: 15_000 },
    );
  try {
    await phone.click('[data-tab="live"]');
    await lives();
    const films = fake.asks("/api/live/frames").length;
    // The connection hangs: no more pictures, and no answer.
    fake.mute.add("/api/live");
    clearInterval(film);
    await phone.waitForFunction(
      () => !document.querySelector(".live-badge").checkVisibility(),
      null,
      { timeout: 20_000 },
    );
    await phone.waitForFunction(
      () =>
        /can't be reached/.test(
          document.querySelector(".live-note").textContent,
        ),
      null,
      { timeout: 20_000 },
    );
    const broken = await stands();
    fake.mute.clear();
    const again = setInterval(() => fake.frame(picture), 100);
    try {
      await phone.waitForFunction(
        () => document.querySelector(".live-badge").checkVisibility(),
        null,
        { timeout: 20_000 },
      );
    } finally {
      clearInterval(again);
    }
    const back = await stands();
    expect(
      !broken.live && back.live && back.note === null && films === 1,
      `The live video that broke off shows ${JSON.stringify({ broken, back })}.`,
    );
  } finally {
    clearInterval(film);
  }
}

/**
 * Under the live video, the page says how long the plate takes; a tap says that it runs,
 * and it counts down, also once the page loads anew, until a tap stops the clock.
 */
async function jobStep(phone, fake, expect) {
  fake.answers["/api/time"] = {
    body: JSON.stringify({
      plate: 1,
      plates: 1,
      name: "",
      seconds: 700,
      guessed: false,
    }),
  };
  const says = (words) =>
    phone.waitForFunction(
      (words) =>
        document.querySelector(".live-job").checkVisibility() &&
        document.querySelector(".live-job b").textContent === words,
      words,
      { timeout: 10_000 },
    );
  await phone.click('[data-tab="live"]');
  await says("Takes about 12 min");
  await phone.click('.live-job [data-job="start"]');
  await says("About 12 min left");
  await phone.reload();
  await phone.waitForSelector('.link[data-state="on"]');
  await phone.click('[data-tab="live"]');
  await says("About 12 min left");
  // Its time over, it says so.
  await phone.evaluate(() => {
    const now = Date.now();
    Date.now = () => now + 701_000;
  });
  await says("The estimated time is up: look after the laser.");
  await phone.click('.live-job [data-job="end"]');
  await says("Takes about 12 min");
  const wide = await phone.evaluate(
    () => document.documentElement.scrollWidth > innerWidth,
  );
  expect(!wide, "The time of the job makes the page wider than the phone.");
}

/** The steps of a finished answer lie behind one row, which a tap opens, and stays open as the chat goes on. */
async function foldStep(phone, fake, expect) {
  const seen = () =>
    phone.evaluate(() => ({
      question: document
        .querySelector("#messages .message.user")
        .checkVisibility(),
      tools: [...document.querySelectorAll("#messages .tool")].filter((row) =>
        row.checkVisibility(),
      ).length,
    }));
  const row = phone.locator("#messages .step-fold summary");
  const { chat } = fake.first;
  const working = await seen();
  fake.send({ chat: { ...chat, working: false } });
  await row.waitFor();
  const folded = await seen();
  const box = await row.boundingBox();
  await phone.tap(box.x + 20, box.y + box.height / 2);
  await phone.waitForSelector("#messages .step-fold details[open]");
  fake.send({
    chat: {
      ...chat,
      working: false,
      entries: [...chat.entries, { type: "text", text: "And that is all." }],
    },
  });
  await phone.waitForFunction(() =>
    document.querySelector("#messages")?.textContent.includes("that is all"),
  );
  const open = await seen();
  expect(
    working.tools === 12 &&
      folded.tools === 0 &&
      open.tools === 12 &&
      box.height >= 44,
    `The steps on the phone show ${JSON.stringify({ working, folded, open, box })}.`,
  );
}

/**
 * Promptline comes back with a newer page while a message is written: the page loads it
 * once the field is left, and the message with its photo is still there.
 */
async function newerStep(phone, fake, expect) {
  await phone.setInputFiles(PHOTO_INPUT, [PHOTO]);
  await phone.waitForSelector("#photos .photo-chip");
  await phone.click(FIELD);
  await phone.keyboard.type("Make it round");
  await phone.evaluate(() => {
    window.before = true;
  });
  const kept = () => phone.evaluate(() => window.before === true);
  fake.first = { ...fake.first, build: "two" };
  fake.drop();
  await phone.waitForTimeout(1_500);
  expect(await kept(), "The page loaded a newer one while the user wrote.");
  await phone.evaluate(() => document.activeElement.blur());
  await phone.waitForFunction(() => window.before !== true, null, {
    timeout: 10_000,
  });
  await phone.waitForSelector('.link[data-state="on"]');
  const left = await waiting(phone);
  expect(
    left.words === "Make it round" && left.chips === 1,
    `The newer page holds ${JSON.stringify(left)}.`,
  );
  // Once for each build, whatever the page that comes says of itself.
  await phone.evaluate(() => {
    window.before = true;
  });
  fake.drop();
  await phone.waitForTimeout(1_000);
  expect(await kept(), "The page loaded the same build again.");
}

/** A phone in German with all that its bars can hold, while the agent works. */
const FULL = {
  locale: "de",
  chat: chatOf(
    [
      { type: "user", prompt: "Mach mir eine Box mit Fingerzinken", chips: [] },
      { type: "text", text: "Die Box ist fertig." },
      { type: "changes", turn: "t1", count: 4 },
      {
        type: "download",
        name: "Montageanleitung Uhr mit Pendel.pdf",
        size: 1_234_567,
        link: "/file/0123456789abcdef01234567/x.pdf",
        guide: true,
      },
    ],
    { working: true },
  ),
  extras: extras({
    live: LIVE,
    turn: { turn: "t1", count: 4 },
    turns: { t1: "done" },
    tabs: {
      active: 1,
      list: [
        { id: 1, name: "Uhr", dirty: true },
        { id: 2, name: "Box", dirty: false },
      ],
    },
    shortcuts: [{ kind: "recipe", id: "r", name: "Anhänger", fields: [] }],
    pictures: { style: "", clear: true, reference: null },
  }),
};

/** A step of the guided test of the devices, as the app sends it in its words. */
const TEST_STEP = {
  test: "x1-height",
  title: "Measure the height",
  at: 3,
  of: 5,
  device: "X1",
  say: "Press the button. Click the middle of the plywood. Allow the measurement in the window.",
  look: "The head goes there, measures and goes back. Promptline names a height, about 49 mm.",
  warning:
    "The X1 is about to move its head, and maybe its bed. Close the lid. Keep your hands off. Stay beside the machine.",
  values: [],
  run: "Measure Height",
  answers: [
    { answer: "works", label: "Works" },
    { answer: "fails", label: "Doesn't Work" },
    { answer: "skipped", label: "Skip" },
  ],
};

/**
 * The step of the test of the devices beside the machine: a card on top with what to do
 * and its answers, large enough for a thumb, whose words typed stay while the chat goes
 * on; an answer goes to the app with them, and the card leaves with the guide.
 */
async function testCardStep(phone, fake, expect) {
  await phone.waitForSelector(".test-card:not([hidden])");
  await phone.fill(".test-card .test-note", "It stood still");
  fake.send({ extras: extras({ test: TEST_STEP, laser: false }) });
  await phone.waitForTimeout(100);
  const card = await phone.evaluate(() => {
    const box = (selector) =>
      document.querySelector(`.test-card ${selector}`).getBoundingClientRect();
    return {
      note: document.querySelector(".test-card .test-note").value,
      thumb: Math.min(box(".works").height, box(".fails").height),
      beyond: document.documentElement.scrollWidth - innerWidth,
      say: Number.parseFloat(
        getComputedStyle(document.querySelector(".test-say")).fontSize,
      ),
    };
  });
  expect(
    card.note === "It stood still" &&
      card.thumb >= 44 &&
      card.beyond <= 0 &&
      card.say >= 20,
    `The card of the test is ${JSON.stringify(card)}.`,
  );
  await phone.click(".test-card .fails");
  await phone.waitForTimeout(100);
  const { body } = fake.asked.find(({ path }) => path === "/api/act") ?? {};
  expect(
    body?.type === "device-test" &&
      body.test === "x1-height" &&
      body.at === 3 &&
      body.answer === "fails" &&
      body.note === "It stood still",
    `The phone answered ${JSON.stringify(body)}.`,
  );
  // The next step takes its place, folded or not, and it goes as the guide closes.
  await phone.click(".test-card summary");
  fake.send({
    extras: extras({
      test: {
        ...TEST_STEP,
        at: 1,
        look: null,
        warning: null,
        run: null,
        answers: [{ answer: "next", label: "Next" }],
      },
    }),
  });
  await phone.waitForSelector('.test-card[open] [data-answer="next"]');
  fake.send({ extras: extras() });
  await phone.waitForSelector(".test-card", { state: "hidden" });
}

/**
 * Walks the page of the phone. `open` opens an address in a window of its own, with a
 * store of its own, and gives its page; `folder` holds the files of the page as built.
 */
export async function phonePageSteps(
  open,
  { expect, folder = path.join("dist", "renderer", "phone") },
) {
  const started = Date.now();
  const steps = [
    [unsentStep],
    [photosStep],
    [writingStep],
    // Without an X1, the canvas has no button for a photo of the bed.
    [liveStep, { extras: extras({ live: LIVE, laser: false }) }],
    [
      awayStep,
      {
        chat: chatOf([
          { type: "user", prompt: "Draw three", chips: [] },
          { type: "pictures", keys: ["1-a", "1-b"] },
        ]),
        extras: extras({
          turn: { turn: "t1", count: 2 },
          tabs: {
            active: 1,
            list: [
              { id: 1, name: "Clock", dirty: false },
              { id: 2, name: "Box", dirty: true },
            ],
          },
        }),
      },
    ],
    [jobStep, { extras: extras({ live: LIVE }) }],
    [
      foldStep,
      {
        chat: chatOf(
          [
            { type: "user", prompt: "Draw a box", chips: [] },
            ...Array.from({ length: 12 }, (_, at) => [
              { type: "tool", id: `t${at}`, name: "add_shape", input: {} },
              { type: "tool-result", id: `t${at}`, ok: true },
            ]).flat(),
            { type: "text", text: "Here it is." },
          ],
          { working: true },
        ),
      },
    ],
    [silentStep],
    [
      repliesStep,
      {
        chat: chatOf([
          { type: "user", prompt: "A coaster", chips: [] },
          {
            type: "text",
            text: "Round or square?",
            replies: ["Round", "Square"],
          },
        ]),
      },
    ],
    [
      endStep,
      {
        chat: chatOf(
          Array.from({ length: 40 }, (_, at) => ({
            type: "text",
            text: `Line ${at}`,
          })),
        ),
        extras: FULL.extras,
      },
    ],
    [clearStep],
    [lowStep, { ...FULL, locale: "en" }],
    [
      poorStep,
      {
        canvas: canvasOf(1, {
          svg: `${canvasOf(1).svg}\n<image id="photo" data-name="Photo" x="60" y="60" width="50" height="50" href="/api/canvas-picture?key=abc-1"/>`,
        }),
        extras: extras({
          shortcuts: [
            {
              kind: "recipe",
              id: "r",
              name: "Name tag",
              fields: [{ name: "Name", value: "" }],
            },
          ],
        }),
      },
    ],
    [pairStep],
    [stillStep, { extras: extras({ live: { ...LIVE, state: "live" } }) }],
    [newerStep],
    [testCardStep, { extras: extras({ test: TEST_STEP }) }],
    [narrowStep, FULL, { width: 320, height: 568 }],
    [narrowStep, FULL, { width: 390, height: 760 }],
    [canvasStep, { canvas: canvasOf(60, { plates: 2, names: ["Front", ""] }) }],
  ];
  for (const [step, first, size] of steps) {
    const fake = await standIn(folder, firstOf(first));
    fake.answers["/api/guide"] = { body: JSON.stringify(GUIDE) };
    let phone = null;
    try {
      phone = await phoneOf(open, fake, size);
      await step(phone, fake, expect);
      const shows = await phone.evaluate(() =>
        [...document.querySelectorAll("[hidden]")]
          .filter((each) => getComputedStyle(each).display !== "none")
          .map((each) => each.outerHTML.slice(0, 80)),
      );
      expect(
        shows.length === 0,
        `Hidden parts of the phone show: ${JSON.stringify(shows)}.`,
      );
    } finally {
      await phone?.close();
      await fake.close();
    }
  }
  console.log(
    `The page of the phone walked against a stand-in in ${steps.length} steps, ${Date.now() - started} ms.`,
  );
}
