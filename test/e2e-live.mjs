// The live video of the X1 in the walk, in the window and on phones, from a stand-in.
// test/e2e.mjs walks them.

import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  callTool,
  coloursAt,
  expect,
  fullScreenSettled,
  mcpClient,
  menuCommand,
  pairPhone,
  recordMenus,
  unpairPhone,
} from "./e2e-help.mjs";
import { fakeLive, fakePlace, makeVideo } from "./live-fake.mjs";

/**
 * Waits until a page shows what a step asks for next, as some of it comes a moment after
 * the rest, later on a busy computer: what `check` gave then, or null where it never did,
 * so that the step says what the page shows instead.
 */
const shows = (who, check) =>
  who
    .waitForFunction(check, null, { timeout: 20_000 })
    .then((found) => found.jsonValue())
    .catch(() => null);

/**
 * The X1's live video on two phones at once, with a stand-in of the X1 that the main
 * process plays as it would the laser's, its H.264 made by the page's own encoder: each
 * phone's Live tab plays it and offers picture-in-picture; a camera chosen on one phone
 * reaches the other, which says so; a browser with HLS only asks for the playlist and
 * one with neither shows still pictures from the window's worker; Stop stops it, and
 * once no phone watches, the video stops. No X1 is reached.
 */
export async function phoneLiveSteps(page, app) {
  const supported = await page.evaluate(async () => {
    if (typeof VideoEncoder === "undefined") {
      return false;
    }
    const encode = await VideoEncoder.isConfigSupported({
      codec: "avc1.42001f",
      width: 640,
      height: 360,
      avc: { format: "annexb" },
    });
    return encode.supported === true;
  });
  if (!supported) {
    console.log(
      "Phone live: this Chromium doesn't encode H.264; the phone's video isn't walked here.",
    );
    return;
  }
  const phone = await pairPhone(page, app);
  if (!phone) {
    return;
  }
  const started = Date.now();
  const far = await makeVideo(page, {
    width: 1280,
    height: 720,
    frames: 40,
    label: "Probe",
    hue: 200,
  });
  const near = await makeVideo(page, {
    width: 640,
    height: 480,
    frames: 40,
    label: "Muster",
    hue: 200,
  });
  const file = path.join(
    mkdtempSync(path.join(tmpdir(), "promptline-live-")),
    "stand-in.json",
  );
  writeFileSync(
    file,
    JSON.stringify({
      fps: 20,
      far: {
        units: far.map((unit) => unit.data),
        place: fakePlace("far", 0, 0, 400, 225),
      },
      near: {
        units: near.map((unit) => unit.data),
        place: fakePlace("near", 100, 50, 80, 60),
      },
    }),
  );
  await app.evaluate((_, file) => {
    process.env.PROMPTLINE_LIVE_STAND_IN = file;
  }, file);
  // How the video stands, as the window hears it.
  await page.evaluate(() => {
    window.liveStates = [];
    window.app.onLiveState((status) => window.liveStates.push(status));
  });
  const playing = (who, camera) =>
    who.waitForFunction(
      (camera) => {
        const video = document.querySelector(".live-video");
        const stage = document.querySelector(".live-stage");
        // The pictures of the camera itself, not the other's last ones: the close
        // camera's 640 × 480 stand, by the track's matrix or turned by the page, and
        // the overview's 1280 × 720 lie as they are.
        const size = `${video.videoWidth}x${video.videoHeight}`;
        const turned = video.dataset.turn === "true";
        const right =
          camera === "near"
            ? size === "480x640" || (size === "640x480" && turned)
            : size === "1280x720" && !turned;
        return (
          stage.dataset.state === "live" && video.currentTime > 0.3 && right
        );
      },
      camera,
      { timeout: 20_000 },
    );
  const stage = (who) =>
    who.evaluate(() => {
      const video = document.querySelector(".live-video");
      return {
        state: document.querySelector(".live-stage").dataset.state,
        mode: document.querySelector(".live-stage").dataset.mode,
        time: video.currentTime,
        width: video.videoWidth,
        height: video.videoHeight,
        turn: video.dataset.turn,
        badge: !document.querySelector(".live-badge").hidden,
        fps: document.querySelector(".live-fps").textContent,
        pip: !document.querySelector(".live-pip").disabled,
        pipEnabled: document.pictureInPictureEnabled === true,
        hint: document.querySelector(".live-hint").textContent,
      };
    });
  try {
    // The Live tab shows where the X1's video can be watched, and plays it.
    await phone.waitForSelector('[data-tab="live"]:not([hidden])', {
      timeout: 10_000,
    });
    await phone.click('[data-tab="live"]');
    await playing(phone, "far");
    // The player jumps to the newest part of the video, so that this has a time before a
    // picture shows; the mark comes with the first picture, its rate a second after that.
    const rate = await shows(phone, () => {
      const badge = document.querySelector(".live-badge");
      const fps = document.querySelector(".live-fps").textContent;
      return !badge.hidden && Number.parseInt(fps, 10) > 0 && fps;
    });
    const first = await stage(phone);
    expect(
      rate !== null && first.mode === "mse",
      `The phone plays the video as ${JSON.stringify(first)}.`,
    );
    // Picture-in-picture is offered, where the browser has it.
    expect(
      first.pip === first.pipEnabled,
      `The phone offers picture-in-picture as ${JSON.stringify(first)}.`,
    );
    // Two fingers apart zoom the picture, and the factor shows; full screen keeps
    // the zoom, its button ends it, and a tap on the factor fits the picture again.
    const zoomOf = () =>
      phone.evaluate(() => {
        const stage = document.querySelector(".live-stage");
        const level = document.querySelector(".live-level");
        return {
          zoomed: stage.hasAttribute("data-zoomed"),
          transform: stage.querySelector(".live-zoom").style.transform,
          level: level.hidden ? null : level.textContent,
          full:
            document.fullscreenElement === stage ||
            stage.classList.contains("full"),
          pressed: document
            .querySelector(".live-full")
            .getAttribute("aria-pressed"),
          scrolled: window.scrollY,
        };
      });
    const fingers = await phone.context().newCDPSession(phone);
    const spot = await phone.locator(".live-stage").boundingBox();
    const middle = {
      x: Math.round(spot.x + spot.width / 2),
      y: Math.round(spot.y + spot.height / 2),
    };
    const touch = (type, apart) =>
      fingers.send("Input.dispatchTouchEvent", {
        type,
        touchPoints:
          apart === null
            ? []
            : [-1, 1].map((side, id) => ({
                x: middle.x + (side * apart) / 2,
                y: middle.y,
                id,
              })),
      });
    await touch("touchStart", 40);
    for (let apart = 60; apart <= 160; apart += 20) {
      await touch("touchMove", apart);
    }
    await touch("touchEnd", null);
    await shows(
      phone,
      () => document.querySelector(".live-level").textContent === "4×",
    );
    const pinched = await zoomOf();
    expect(
      pinched.zoomed &&
        Math.abs(Number(/scale\(([\d.]+)\)/.exec(pinched.transform)?.[1]) - 4) <
          0.05 &&
        pinched.level === "4×" &&
        pinched.scrolled === 0,
      `Two fingers zoomed the phone's picture as ${JSON.stringify(pinched)}.`,
    );
    await phone.click(".live-full");
    await phone.waitForFunction(
      () =>
        document.querySelector(".live-full").getAttribute("aria-pressed") ===
        "true",
      null,
      { timeout: 10_000 },
    );
    const over = await zoomOf();
    expect(
      over.full && over.zoomed && over.level === "4×",
      `The phone's picture went full screen as ${JSON.stringify(over)}.`,
    );
    await fullScreenSettled(phone);
    await phone.click(".live-full");
    // The button hears of it with the event, a moment after the page has no more element
    // on the full screen.
    await phone.waitForFunction(
      () =>
        !document.fullscreenElement &&
        !document.querySelector(".live-stage").classList.contains("full") &&
        document.querySelector(".live-full").getAttribute("aria-pressed") ===
          "false",
      null,
      { timeout: 15_000 },
    );
    await phone.click(".live-level");
    const fitted = await zoomOf();
    expect(
      !fitted.full &&
        !fitted.zoomed &&
        fitted.transform === "" &&
        fitted.level === null &&
        fitted.pressed === "false",
      `The phone's picture didn't fit again: ${JSON.stringify(fitted)}.`,
    );
    await fingers.detach();
    // A second phone, paired on its own, watches the same video at the same time.
    const status = await page.evaluate(() => window.app.phone.status());
    const [second] = await Promise.all([
      app.waitForEvent("window"),
      app.evaluate(({ BrowserWindow }, address) => {
        const window = new BrowserWindow({
          width: 390,
          height: 844,
          webPreferences: { partition: "phone-live-second" },
        });
        void window.loadURL(address);
      }, `http://127.0.0.1:${status.port}/#${status.code}`),
    ]);
    await second.waitForSelector('.link[data-state="on"]', {
      timeout: 10_000,
    });
    await second.waitForSelector('[data-tab="live"]:not([hidden])', {
      timeout: 10_000,
    });
    await second.click('[data-tab="live"]');
    await playing(second, "far");
    await playing(phone, "far");
    // The close camera, chosen on one phone, reaches the other at once, which says so.
    await phone.click('[data-live-camera="near"]');
    await second.waitForFunction(
      () =>
        document
          .querySelector('[data-live-camera="near"]')
          .getAttribute("aria-pressed") === "true" &&
        !document.querySelector(".toast").hidden &&
        /Close-up|Nah/.test(document.querySelector(".toast").textContent),
      null,
      { timeout: 10_000 },
    );
    await playing(second, "near");
    await playing(phone, "near");
    const turned = await stage(second);
    console.log(
      `Phone live: the close camera stands ${turned.width} × ${turned.height}, ${turned.turn === "true" ? "turned by the page" : "turned by the player from the track's matrix"}.`,
    );
    await phone.click('[data-live-camera="far"]');
    await playing(second, "far");
    // A browser with HLS only: the page asks for the playlist, by the key of its watch.
    await second.evaluate(() =>
      localStorage.setItem("promptline-live-mode", "hls"),
    );
    await second.reload();
    await second.waitForSelector('.link[data-state="on"]', {
      timeout: 10_000,
    });
    await second.waitForSelector('[data-tab="live"]:not([hidden])');
    await second.click('[data-tab="live"]');
    await second.waitForFunction(
      () =>
        document.querySelector(".live-stage").dataset.mode === "hls" &&
        performance
          .getEntriesByType("resource")
          .some(
            (entry) =>
              entry.name.includes("/api/live/live.m3u8?w=") &&
              entry.responseStatus === 200,
          ),
      null,
      { timeout: 15_000 },
    );
    // Where this Chromium plays HLS by itself, as newer ones do, the video plays too.
    await second.waitForFunction(
      () => {
        const video = document.querySelector(".live-video");
        return video.canPlayType("application/vnd.apple.mpegurl") === ""
          ? true
          : video.currentTime > 0.3 && video.videoWidth > 0;
      },
      null,
      { timeout: 20_000 },
    );
    // The close camera, chosen on the other phone: the page plays the close camera's
    // own video anew, since Safari on the iPhone kept the size of the far camera's
    // pictures across the discontinuity and stretched the close camera's to it.
    const hlsSource = () =>
      second.$eval(".live-video", (video) => video.getAttribute("src") ?? "");
    expect(
      (await hlsSource()).includes("&c=far"),
      `The HLS of the phone plays the far camera's video: ${await hlsSource()}.`,
    );
    await phone.click('[data-live-camera="near"]');
    await second.waitForFunction(
      () =>
        document
          .querySelector(".live-video")
          .getAttribute("src")
          ?.includes("&c=near"),
      null,
      { timeout: 20_000 },
    );
    if (
      await second.$eval(
        ".live-video",
        (video) => video.canPlayType("application/vnd.apple.mpegurl") !== "",
      )
    ) {
      await playing(second, "near");
    }
    await phone.click('[data-live-camera="far"]');
    await playing(phone, "far");
    console.log(
      "Phone live: HLS starts the close camera's own video anew after a switch.",
    );
    // A browser with neither: still pictures, which the window's worker makes.
    await second.evaluate(() =>
      localStorage.setItem("promptline-live-mode", "jpeg"),
    );
    await second.reload();
    await second.waitForSelector('.link[data-state="on"]', {
      timeout: 10_000,
    });
    await second.waitForSelector('[data-tab="live"]:not([hidden])');
    await second.click('[data-tab="live"]');
    await second.waitForFunction(
      () => {
        const still = document.querySelector(".live-still");
        return (
          !still.hidden &&
          still.src.startsWith("data:image/jpeg") &&
          still.naturalWidth === 640 &&
          document.querySelector(".live-pip").disabled
        );
      },
      null,
      { timeout: 15_000 },
    );
    await second.evaluate(() =>
      localStorage.removeItem("promptline-live-mode"),
    );
    // Stop: the phone says it is off and offers to start again.
    await phone.click(".live-stop");
    await phone.waitForSelector(".live-start:not([hidden])");
    expect(
      (await stage(phone)).state === "off",
      "The phone's live view is off after Stop.",
    );
    await second.close();
    await safariSteps(page, app, playing);
  } finally {
    await app.evaluate(() => {
      delete process.env.PROMPTLINE_LIVE_STAND_IN;
    });
    rmSync(path.dirname(file), { recursive: true, force: true });
  }
  await unpairPhone(page, phone);
  // Once no phone watches, the video stops.
  await page.waitForFunction(
    () => window.liveStates.at(-1)?.state === "off",
    null,
    { timeout: 15_000 },
  );
  console.log(`Phone live: walked in ${Date.now() - started} ms.`);
}

/**
 * The way from the app on the home screen of an iPhone to Safari, as a user goes. A
 * phone window made to look like that app, by a script of this test (navigator.
 * standalone, and WebKit's presentation mode without picture-in-picture), offers Open
 * in Safari instead of picture-in-picture. A tap asks for a link and opens it by an
 * x-safari-https address, as iOS opens no x-safari-http one, which the window catches
 * and which nothing hands to the system:
 * - the app goes behind at once, as iOS opens Safari: back in front, it says Opened in
 *   Safari and watches no more;
 * - it stays in front: it offers the link to copy, which, opened in a fresh browser,
 *   pairs that browser as the phone's Safari, on the Live tab, playing;
 * - opened there again, it pairs nothing new and opens the Live tab again;
 * - in a browser that isn't paired, the used link says it ran out, above the pairing;
 * - the next link of the app, in another browser that takes Promptline's certificate
 *   as the user does in Safari, goes by the HTTPS bridge to the page over HTTP and
 *   renews the same Safari, whose key of before gets 401.
 */
async function safariSteps(page, app, playing) {
  const status = await page.evaluate(() => window.app.phone.status());
  const base = `http://127.0.0.1:${status.port}`;
  const count = async () =>
    (await page.evaluate(() => window.app.phone.status())).phones.length;
  const before = await count();
  // Nothing may hand an address to the system: neither the shell nor the browser.
  await app.evaluate(({ shell, session }) => {
    globalThis.handedOut = [];
    globalThis.safariAddresses = [];
    globalThis.openExternal = shell.openExternal;
    shell.openExternal = async (address) => {
      globalThis.handedOut.push(address);
    };
    for (const name of [
      "phone-safari-app",
      "phone-safari-1",
      "phone-safari-2",
      "phone-safari-3",
    ]) {
      session
        .fromPartition(name)
        .setPermissionRequestHandler(
          (_contents, permission, callback, details) => {
            // The address for Safari, where the system would take it, refused as
            // any: the test notes it; anything else asked of the system fails.
            const address = details?.externalURL ?? "";
            if (
              permission === "openExternal" &&
              address.startsWith("x-safari-")
            ) {
              globalThis.safariAddresses.push(address);
            } else if (permission === "openExternal") {
              globalThis.handedOut.push(permission);
            }
            callback(false);
          },
        );
    }
    // Safari takes Promptline's own certificate as the user taps through its warning
    // once: that browser does, for that certificate only, and the test notes it.
    globalThis.trusted = [];
    session
      .fromPartition("phone-safari-2")
      .setCertificateVerifyProc((request, callback) => {
        const own = request.certificate.subjectName === "Promptline";
        if (own) {
          globalThis.trusted.push(request.hostname);
        }
        callback(own ? 0 : -3);
      });
  });
  /** A phone window in a session of its own, with a script before the page's own. */
  const open = async (partition, address, options = {}) => {
    const [window, id] = await Promise.all([
      app.waitForEvent("window"),
      app.evaluate(
        ({ BrowserWindow }, { partition, agent }) => {
          const window = new BrowserWindow({
            width: 375,
            height: 667,
            webPreferences: { partition },
          });
          if (agent) {
            window.webContents.setUserAgent(agent);
          }
          void window.loadURL("about:blank");
          return window.id;
        },
        { partition, agent: options.agent },
      ),
    ]);
    if (options.init) {
      await window.addInitScript(options.init);
    }
    await go(id, address);
    return { window, id };
  };
  const go = (id, address) =>
    app.evaluate(
      ({ BrowserWindow }, { id, address }) => {
        void BrowserWindow.fromId(id).loadURL(address);
      },
      { id, address },
    );
  // The page of a link opened anew, not the one before it, on the Live tab.
  const liveOpen = (who) =>
    who.waitForFunction(
      () =>
        window.openedBefore !== true &&
        document
          .querySelector('[data-tab="live"]')
          .getAttribute("aria-selected") === "true" &&
        location.pathname === "/" &&
        location.search === "",
      null,
      { timeout: 15_000 },
    );
  // The app on the home screen of an iPhone: WebKit's presentation mode without
  // picture-in-picture, a page of its own, a hidden page as the test says, and a
  // clipboard that the test reads, so that the computer's own stays as it is.
  const home = await open("phone-safari-app", `${base}/#${status.code}`, {
    agent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148",
    init: () => {
      Object.defineProperty(Navigator.prototype, "standalone", {
        get: () => true,
      });
      HTMLVideoElement.prototype.webkitSetPresentationMode = () => undefined;
      HTMLVideoElement.prototype.webkitSupportsPresentationMode = () => false;
      Object.defineProperty(Document.prototype, "hidden", {
        get: () => window.testHidden === true,
      });
      window.copied = [];
      Object.defineProperty(Navigator.prototype, "clipboard", {
        get: () => ({
          writeText: async (text) => {
            window.copied.push(text);
          },
        }),
      });
    },
  });
  const app1 = home.window;
  // The window cancels the navigation to x-safari-, which Playwright's own actions
  // then wait for: in the app, the page's own clicks and waits instead.
  const tap = (selector) =>
    app1.evaluate(
      (selector) => document.querySelector(selector).click(),
      selector,
    );
  const opened = [];
  await app.evaluate(({ BrowserWindow }, id) => {
    BrowserWindow.fromId(id).webContents.on("will-navigate", (event, url) => {
      event.preventDefault();
      globalThis.safariAddresses.push(url);
    });
  }, home.id);
  // A tap on In Safari öffnen, and the address that the app then opened: counted from
  // before the tap, since the app may open it before the test looks, on a slow runner
  // too; caught by the window as it navigates, or as it asks the system to open it,
  // which the session refuses, so that nothing reaches the system either way.
  const openSafari = async () => {
    const at = await app.evaluate(() => globalThis.safariAddresses.length);
    await tap(".live-safari-open");
    const until = Date.now() + 15_000;
    for (;;) {
      if ((await app.evaluate(() => globalThis.safariAddresses.length)) > at) {
        // Both ways may note the same address: the last, once both had their say.
        await page.waitForTimeout(300);
        const address = (
          await app.evaluate(() => globalThis.safariAddresses)
        ).at(-1);
        opened.push(address);
        return address;
      }
      if (Date.now() > until) {
        const shown = await app1.evaluate(() => ({
          safari: document.querySelector(".live-safari")?.textContent?.trim(),
          hint: document.querySelector(".live-hint")?.textContent,
        }));
        throw new Error(
          `The app opened no address for Safari: ${JSON.stringify(shown)}`,
        );
      }
      await page.waitForTimeout(100);
    }
  };
  await app1.waitForSelector('.link[data-state="on"]', { timeout: 10_000 });
  await app1.waitForSelector('[data-tab="live"]:not([hidden])', {
    timeout: 10_000,
  });
  await app1.click('[data-tab="live"]');
  await app1.waitForFunction(
    () =>
      document.querySelector(".live-stage").dataset.state === "live" &&
      document.querySelector(".live-video").currentTime > 0.3,
    null,
    { timeout: 20_000 },
  );
  const offered = await app1.evaluate(() => ({
    safari: !document.querySelector(".live-safari").hidden,
    button: document.querySelector(".live-safari-open").textContent.trim(),
    why: document.querySelector(".live-safari-why").textContent,
    pip: document.querySelector(".live-pip").disabled,
    hint: document.querySelector(".live-hint").hidden,
  }));
  expect(
    offered.safari &&
      /Open in Safari|In Safari öffnen/.test(offered.button) &&
      /Safari/.test(offered.why) &&
      offered.pip &&
      offered.hint,
    `The app on the home screen offers Safari as ${JSON.stringify(offered)}.`,
  );
  // The page behind the bar has the bar's colour, which iOS 26 gives the space under
  // the status bar, and the tab below it the page's own: no seam at the top.
  const colours = await app1.evaluate(() => {
    const colour = (element) => getComputedStyle(element).backgroundColor;
    return {
      html: colour(document.documentElement),
      body: colour(document.body),
      bar: colour(document.querySelector(".bar")),
      live: colour(document.querySelector("#live")),
    };
  });
  expect(
    colours.html === colours.bar &&
      colours.body === colours.bar &&
      colours.live !== colours.bar,
    `The top of the app on the home screen is ${JSON.stringify(colours)}.`,
  );
  // iOS opens Safari, and the app goes behind: back in front, it watches no more.
  const first = await openSafari();
  await app1.evaluate(() => {
    window.testHidden = true;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await app1.evaluate(() => {
    window.testHidden = false;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await app1.waitForFunction(
    () =>
      /Opened in Safari|In Safari geöffnet/.test(
        document.querySelector(".live-note").textContent,
      ) &&
      !document.querySelector(".live-start").hidden &&
      document.querySelector(".live-stage").dataset.state === "off",
    null,
    { timeout: 5_000 },
  );
  await app1.waitForTimeout(1700);
  expect(
    await app1.evaluate(
      () => document.querySelector(".live-safari-fallback").hidden,
    ),
    "The app offers no link to copy once Safari opened.",
  );
  // iOS doesn't open it: the app stays in front, and offers the link to copy.
  await tap(".live-start");
  const second = await openSafari();
  await app1.waitForFunction(
    () => !document.querySelector(".live-safari-fallback").hidden,
    null,
    { timeout: 5_000 },
  );
  const link = await app1.evaluate(
    () => document.querySelector(".live-safari-address").value,
  );
  await tap(".live-safari-copy");
  await app1.waitForFunction(
    () =>
      /Copied|Kopiert/.test(
        document.querySelector(".live-safari-copy").textContent,
      ),
    null,
    { timeout: 5_000 },
  );
  // Safari by HTTPS, as iOS opens no x-safari-http address, on the port of the
  // bridge; the link to copy, the same code, over HTTP on the page's own port.
  const bridged =
    /^x-safari-https:\/\/127\.0\.0\.1:(\d+)(\/handover\?c=[A-Za-z0-9_-]{32})$/.exec(
      second,
    );
  expect(
    first !== second &&
      bridged !== null &&
      Number(bridged[1]) !== status.port &&
      link === `${base}${bridged[2]}` &&
      (await app1.evaluate(() => window.copied.at(-1))) === link,
    `The app opened ${first} and ${second}, and offers ${link}.`,
  );
  // The link, pasted into Safari: paired as the phone's Safari, on the Live tab, playing.
  // A new browser on a busy runner of Windows takes a while to open the stream of the
  // app, which the page tries again every 3 s where its first try comes too early, so
  // the dot of the bar waits for its state longer than for a page already open.
  const SAFARI_LINK_WAIT = 30_000;
  const safari = await open("phone-safari-1", link);
  await safari.window.waitForSelector('.link[data-state="on"]', {
    timeout: SAFARI_LINK_WAIT,
  });
  await liveOpen(safari.window);
  await playing(safari.window, "far");
  await page.waitForFunction(
    () =>
      document
        .querySelector("#phone-form")
        .textContent.includes("iPhone · Safari"),
    null,
    { timeout: 5_000 },
  );
  expect(
    (await count()) === before + 2,
    "The window lists the phone and its Safari, once each.",
  );
  // Opened there again: nothing new, and the Live tab again.
  await safari.window.evaluate(() => {
    window.openedBefore = true;
  });
  await go(safari.id, link);
  await safari.window.waitForSelector('.link[data-state="on"]', {
    timeout: SAFARI_LINK_WAIT,
  });
  await liveOpen(safari.window);
  expect(
    (await count()) === before + 2 &&
      (await safari.window.evaluate(
        () => document.querySelector(".pair-expired").hidden,
      )),
    "A Safari paired already opens the link again without a new phone or a note.",
  );
  // In a browser that isn't paired, the used link says so, above the pairing.
  const stranger = await open("phone-safari-3", link);
  await stranger.window.waitForSelector(".pair-expired:not([hidden])", {
    timeout: 10_000,
  });
  expect(
    /expired|abgelaufen/.test(
      await stranger.window.textContent(".pair-expired"),
    ) &&
      (await stranger.window.isVisible(".pair-form")) &&
      (await count()) === before + 2,
    "A used link says that it ran out, and pairs nothing.",
  );
  await stranger.window.close();
  // The next link of the app, in another browser, as iOS opens it: by HTTPS, which
  // Promptline's bridge answers with its own certificate and sends on to the page over
  // HTTP. The same Safari, with a new key.
  const third = await openSafari();
  const other = await open("phone-safari-2", third.replace(/^x-safari-/, ""));
  await other.window.waitForSelector('.link[data-state="on"]', {
    timeout: SAFARI_LINK_WAIT,
  });
  await liveOpen(other.window);
  const trusted = await app.evaluate(() => globalThis.trusted);
  expect(
    third.startsWith("x-safari-https://") &&
      trusted.includes("127.0.0.1") &&
      other.window.url().startsWith(`${base}/`),
    `Safari took Promptline's certificate at ${trusted.join(", ")} and went on to ${other.window.url()}.`,
  );
  const names = (
    await page.evaluate(() => window.app.phone.status())
  ).phones.map((phone) => phone.name);
  expect(
    names.length === before + 2 &&
      names.filter((name) => name === "iPhone · Safari").length === 1 &&
      (await safari.window.evaluate(
        async () => (await fetch("/api/hello")).status,
      )) === 401,
    `One Safari for the phone, with a new key: ${names.join(", ")}.`,
  );
  const handedOut = await app.evaluate(({ shell }) => {
    shell.openExternal = globalThis.openExternal;
    return globalThis.handedOut;
  });
  expect(
    handedOut.length === 0,
    `Nothing went to the system: ${handedOut.join(", ")}.`,
  );
  await other.window.close();
  await safari.window.close();
  await app1.close();
  console.log(`Phone to Safari: opened ${opened.length} links by x-safari-.`);
}

/**
 * The X1's live video, with a stand-in of the X1 whose H.264 the page's own encoder
 * makes, as a user goes: the chat needs a paired X1 for it; the button of the canvas
 * lays the video under the drawing, which isn't drawn again for its pictures; the bar
 * switches the camera; the sheet shows a small picture, with a still of the other
 * camera that switches to it; the menu of a right click and the command switch it off
 * and on; a hidden window stops it and a visible one starts it again; another client
 * that holds the video or takes it over is said, with Try again, and Promptline takes
 * nothing back by itself; the chat switches it off; one click stops it.
 */
export async function liveSteps(page, app) {
  const started = Date.now();
  const client = await mcpClient(page, "Live test");
  if (client) {
    const answer = await client.callTool({
      name: "live_view",
      arguments: { on: true },
    });
    const said = answer.content.find((each) => each.type === "text")?.text;
    expect(
      answer.isError && /No X1 is paired/.test(said ?? ""),
      `live_view without a paired X1 answered: ${said}`,
    );
  }
  const supported = await page.evaluate(async () => {
    if (
      typeof VideoEncoder === "undefined" ||
      typeof VideoDecoder === "undefined"
    ) {
      return false;
    }
    const [encode, decode] = await Promise.all([
      VideoEncoder.isConfigSupported({
        codec: "avc1.42001f",
        width: 640,
        height: 360,
        avc: { format: "annexb" },
      }),
      VideoDecoder.isConfigSupported({ codec: "avc1.42001f" }),
    ]);
    return encode.supported === true && decode.supported === true;
  });
  if (!supported) {
    console.log(
      "Live: this Chromium neither encodes nor decodes H.264; the video isn't walked here.",
    );
    await client?.close();
    return;
  }
  // The pictures of both cameras, made up: the overview camera's 16:9, the close
  // camera's 4:3, each a pattern with a moving block and its number.
  const far = await makeVideo(page, {
    width: 1280,
    height: 720,
    frames: 40,
    label: "Probe",
    hue: 30,
  });
  const near = await makeVideo(page, {
    width: 640,
    height: 480,
    frames: 40,
    label: "Muster",
    hue: 30,
  });
  const { artboard } = await page.evaluate(() => window.app.document());
  const [width, height] = [artboard.width, artboard.height];
  await fakeLive(
    app,
    { far, near },
    {
      far: fakePlace(
        "far",
        -width / 10,
        -height / 10,
        width * 1.2,
        height * 1.2,
      ),
      near: fakePlace("near", width / 4, height / 4, width / 2, height / 2),
    },
  );
  const fake = () =>
    app.evaluate(() => ({
      calls: globalThis.fakeLive.calls,
      states: globalThis.fakeLive.states,
    }));
  const bar = () =>
    page.evaluate(() => ({
      ...document.querySelector("#live-bar").dataset,
      hidden: document.querySelector("#live-bar").hidden,
      layer: !document.querySelector("#live-layer").hidden,
    }));
  /** Whether the window asked for no more video, which reaches the X1 a moment after the page stopped it. */
  const stopped = async () => {
    for (let tries = 0; tries < 50; tries += 1) {
      if ((await fake()).calls.at(-1)?.camera === null) {
        return true;
      }
      await page.waitForTimeout(100);
    }
    return false;
  };
  const framesOver = (frames, camera) =>
    page.waitForFunction(
      ({ frames, camera }) => {
        const shown = document.querySelector("#live-bar").dataset;
        return Number(shown.frames) > frames && shown.drawn === camera;
      },
      { frames, camera },
      { timeout: 20_000 },
    );
  // The window learns of the pairing as the sheet of the devices opens.
  await page.click('[data-command="laser"]');
  await page.waitForSelector('#laser-sheet[open] [data-laser="live"]', {
    timeout: 15_000,
  });
  await page.click('#laser-sheet [data-laser="close"]');
  await page.waitForSelector("#toggle-live:not([hidden])", { timeout: 10_000 });
  await menuCommand(app, "zoom-fit");
  // Each drawing of the whole canvas writes how many objects it drew.
  await page.evaluate(() => {
    globalThis.liveDraws = 0;
    new MutationObserver((records) => {
      globalThis.liveDraws += records.length;
    }).observe(document.querySelector("#canvas"), {
      attributes: true,
      attributeFilter: ["data-objects"],
    });
  });

  // The button of the canvas: the overview camera's video under the drawing.
  await page.click("#toggle-live");
  await framesOver(10, "far");
  let shown = await bar();
  expect(
    !shown.hidden && shown.layer && shown.state === "live",
    `The live video didn't show on the canvas: ${JSON.stringify(shown)}`,
  );
  expect(
    (await fake()).calls[0]?.port === true,
    `The first video came without a port: ${JSON.stringify((await fake()).calls)}`,
  );
  // Under the drawing: where the artboard lies, the video shows through it.
  const brownish = async () => {
    const box = await page.locator("#canvas").boundingBox();
    const points = await page.evaluate(
      ({ width, height }) => {
        const canvas = document.querySelector("#canvas");
        const frame = canvas.getBoundingClientRect();
        const [scale, offsetX, offsetY] = canvas.dataset.view
          .split(",")
          .map(Number);
        const inside = [];
        for (const across of [0.2, 0.35, 0.5, 0.65, 0.8]) {
          for (const down of [0.3, 0.5, 0.7]) {
            const [x, y] = [
              offsetX + width * across * scale,
              offsetY + height * down * scale,
            ];
            if (
              document.elementFromPoint(frame.left + x, frame.top + y) ===
              canvas
            ) {
              inside.push([x / frame.width, y / frame.height]);
            }
          }
        }
        return inside;
      },
      { width, height },
    );
    const png = (await page.screenshot({ clip: box })).toString("base64");
    const colours = await coloursAt(page, png, points);
    return {
      of: colours.length,
      video: colours.filter(([r, g, b]) => r - b > 12 && r + g + b < 420)
        .length,
      colours,
    };
  };
  // The first picture comes a little after the video runs, and later on a busy runner,
  // as the CI's check is after its unit tests; then the drawing clears its frame.
  await page.waitForFunction(
    () => Number(document.querySelector("#live-bar")?.dataset.frames) > 0,
    null,
    { timeout: 20_000 },
  );
  let through = await brownish();
  for (
    let tries = 0;
    tries < 20 && !(through.of > 0 && through.video >= through.of / 2);
    tries += 1
  ) {
    await page.waitForTimeout(250);
    through = await brownish();
  }
  expect(
    through.of > 0 && through.video >= through.of / 2,
    `The video doesn't show under the artboard: ${JSON.stringify(through)}`,
  );
  // Where the system takes WebGL away from the canvas, as when a GPU resets or on the
  // Linux of the CI, the drawing goes on in software, on a layer above the canvas: the
  // video still shows through it, not the last picture that WebGL left on the canvas.
  await page.evaluate(() => {
    const canvas = document.querySelector("#canvas");
    (canvas.getContext("webgl2") ?? canvas.getContext("webgl"))
      ?.getExtension("WEBGL_lose_context")
      ?.loseContext();
  });
  await page.waitForFunction(
    () => document.querySelector("#canvas").dataset.renderer === "software",
    null,
    { timeout: 10_000 },
  );
  let lost = await brownish();
  for (
    let tries = 0;
    tries < 20 && !(lost.of > 0 && lost.video >= lost.of / 2);
    tries += 1
  ) {
    await page.waitForTimeout(250);
    lost = await brownish();
  }
  expect(
    lost.of > 0 && lost.video >= lost.of / 2,
    `Without WebGL, the video doesn't show under the artboard: ${JSON.stringify(lost)}`,
  );
  // The pictures come, the drawing isn't drawn again for them. The mark counts the
  // pictures of the last second, which a busy runner holds up now and then, so the
  // test waits for 15 more pictures while that second holds 8 or more; the video comes
  // at 20 a second.
  const before = await page.evaluate(() => ({
    draws: globalThis.liveDraws,
    frames: Number(document.querySelector("#live-bar").dataset.frames),
  }));
  await page
    .waitForFunction(
      (frames) => {
        const shown = document.querySelector("#live-bar").dataset;
        return Number(shown.frames) - frames >= 15 && Number(shown.fps) >= 8;
      },
      before.frames,
      { timeout: 20_000 },
    )
    .catch(() => {});
  const after = await page.evaluate(() => ({
    draws: globalThis.liveDraws,
    frames: Number(document.querySelector("#live-bar").dataset.frames),
    fps: Number(document.querySelector("#live-bar").dataset.fps),
  }));
  expect(
    after.frames - before.frames >= 15 && after.fps >= 8,
    `The video came at ${after.fps} pictures a second: ${JSON.stringify([before, after])}`,
  );
  expect(
    after.draws - before.draws <= 2,
    `The drawing was drawn ${after.draws - before.draws} times for ${after.frames - before.frames} pictures of video.`,
  );

  // The bar switches to the close camera, and back.
  await page.click('#live-bar [data-live="camera:near"]');
  await framesOver(0, "near");
  await page.click('#live-bar [data-live="camera:far"]');
  await framesOver(0, "far");
  expect(
    (await fake()).calls.filter((call) => call.port).length === 1,
    `Switching the camera opened another port: ${JSON.stringify((await fake()).calls)}`,
  );

  // The sheet: a small picture of the same camera, a still of the other below it,
  // which switches to it.
  await page.click('[data-command="laser"]');
  await page.click('#laser-sheet [data-laser="live"]');
  await page.waitForSelector("#laser-sheet .live-picture.showing canvas", {
    timeout: 15_000,
  });
  await page.waitForSelector(
    '#laser-sheet .live-still[data-laser="camera:near"] img',
    {
      timeout: 15_000,
    },
  );
  // Nothing of it is cut off or reaches past the sheet, in German too.
  const cramped = await page.evaluate(() => {
    const sheet = document.querySelector("#laser-form").getBoundingClientRect();
    return [
      ...document.querySelectorAll(
        "#laser-sheet .laser-live button, #laser-sheet .live-picture",
      ),
    ]
      .filter(
        (each) =>
          each.scrollWidth > each.clientWidth + 1 ||
          each.getBoundingClientRect().right > sheet.right + 1,
      )
      .map((each) => each.textContent.slice(0, 40));
  });
  expect(
    cramped.length === 0,
    `The live picture of the sheet cuts ${cramped.join(", ")}.`,
  );
  // The wheel zooms the picture about the pointer, which then comes at the camera's
  // own size; its buttons fit it and zoom it in; it goes full screen with its zoom,
  // Esc ends that and leaves the sheet open, and the picture fits again.
  const zoomOf = () =>
    page.evaluate(() => {
      const frame = document.querySelector("#laser-sheet .live-frame");
      return {
        zoomed: frame.hasAttribute("data-zoomed"),
        transform: frame.querySelector(".live-zoom").style.transform,
        level: frame.querySelector(".live-level")?.textContent,
        full: document.fullscreenElement === frame,
        inSlot: frame.parentElement?.classList.contains("live-slot") === true,
        open: document.querySelector("#laser-sheet").open,
        width: frame.querySelector("canvas").width,
      };
    });
  const viewer = await page.locator("#laser-sheet .live-frame").boundingBox();
  await page.mouse.move(
    viewer.x + viewer.width * 0.7,
    viewer.y + viewer.height * 0.4,
  );
  for (let step = 0; step < 4; step += 1) {
    await page.mouse.wheel(0, -100);
  }
  await page.waitForFunction(
    () => document.querySelector("#laser-sheet .live-frame canvas").width > 640,
    null,
    { timeout: 5_000 },
  );
  const wheeled = await zoomOf();
  expect(
    wheeled.zoomed &&
      /scale\(/.test(wheeled.transform) &&
      /^2[.,]2×$/.test(wheeled.level) &&
      wheeled.width === 1280,
    `The wheel zoomed the sheet's picture as ${JSON.stringify(wheeled)}.`,
  );
  await page.click('#laser-sheet [data-zoom="fit"]');
  await page.waitForFunction(
    () =>
      document.querySelector("#laser-sheet .live-frame canvas").width === 640,
    null,
    { timeout: 5_000 },
  );
  await page.click('#laser-sheet [data-zoom="in"]');
  await page.click('#laser-sheet [data-zoom="full"]');
  await page.waitForFunction(
    () => document.fullscreenElement?.classList.contains("live-frame"),
    null,
    { timeout: 10_000 },
  );
  const full = await zoomOf();
  expect(
    full.full && full.open && /^1[.,]5×$/.test(full.level),
    `The sheet's picture went full screen as ${JSON.stringify(full)}.`,
  );
  await fullScreenSettled(page);
  await page.keyboard.press("Escape");
  // Out of full screen, the frame goes back into the sheet at the event that says so.
  await page.waitForFunction(
    () =>
      !document.fullscreenElement &&
      document
        .querySelector("#laser-sheet .live-frame")
        ?.parentElement?.classList.contains("live-slot"),
    null,
    { timeout: 15_000 },
  );
  const back = await zoomOf();
  expect(
    back.open && back.inSlot && /^1[.,]5×$/.test(back.level),
    `Esc left the sheet's full screen as ${JSON.stringify(back)}.`,
  );
  await page.click('#laser-sheet [data-zoom="fit"]');
  await page.click("#laser-sheet .live-still");
  await page.waitForSelector(
    '#laser-sheet .live-still[data-laser="camera:far"] img',
    { timeout: 15_000 },
  );
  await framesOver(0, "near");
  shown = await bar();
  expect(
    shown.camera === "near" && !shown.hidden,
    `The still of the sheet didn't switch the canvas too: ${JSON.stringify(shown)}`,
  );
  await page.click('#laser-sheet [data-laser="close"]');

  // The menu of a right click switches it off, the command on again.
  await recordMenus(app);
  // The canvas fills the window under its bars, so a right click goes where the canvas
  // itself takes it, not the bar of the live video, the status bar or a panel, which lie
  // elsewhere with each size of the window; and where it hits no object, whose own menu
  // has no live video. Spots nearest the bottom middle come first.
  const spots = await page.evaluate(() => {
    const canvas = document.querySelector("#canvas");
    const box = canvas.getBoundingClientRect();
    const found = [];
    for (let row = 1; row < 12; row += 1) {
      for (let column = 1; column < 12; column += 1) {
        const x = box.left + (box.width * column) / 12;
        const y = box.top + (box.height * row) / 12;
        if (document.elementFromPoint(x, y) === canvas) {
          found.push([x, y]);
        }
      }
    }
    const middle = [box.left + box.width / 2, box.bottom];
    return found.sort(
      (a, b) =>
        Math.hypot(a[0] - middle[0], a[1] - middle[1]) -
        Math.hypot(b[0] - middle[0], b[1] - middle[1]),
    );
  });
  let item = null;
  for (const [x, y] of spots.slice(0, 8)) {
    await page.mouse.click(x, y, { button: "right" });
    for (let tries = 0; tries < 10 && !item; tries += 1) {
      await page.waitForTimeout(100);
      item = await app.evaluate(() => {
        const found = (globalThis.recordedMenus.at(-1) ?? []).find((each) =>
          /Live Video of the X1|Livebild des X1/.test(each.label ?? ""),
        );
        return found ? { label: found.label, checked: found.checked } : null;
      });
    }
    if (item) {
      break;
    }
    // The click hit an object, which it chose: choose none again.
    await page.keyboard.press("Escape");
  }
  expect(
    item?.checked === true,
    `The context menu offers ${JSON.stringify(item)}.`,
  );
  await app.evaluate(() =>
    globalThis.recordedMenus
      .at(-1)
      .find((each) =>
        /Live Video of the X1|Livebild des X1/.test(each.label ?? ""),
      )
      .click(),
  );
  await page.waitForSelector("#live-bar", { state: "hidden" });
  expect(await stopped(), "The live video ran on with nothing showing it.");
  // The canvas draws itself without the video with its next frame.
  let gone = await brownish();
  for (let tries = 0; tries < 20 && gone.video >= through.video; tries += 1) {
    await page.waitForTimeout(100);
    gone = await brownish();
  }
  expect(
    gone.video < through.video,
    `The video still shows under the artboard: ${JSON.stringify(gone)}`,
  );
  await menuCommand(app, "live-view");
  await framesOver(0, "near");

  // Minimised, the window watches nothing and the X1 sends nothing; shown, it goes on.
  const calls = (await fake()).calls.length;
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.minimize(),
  );
  const minimised = await stopped();
  if (!minimised) {
    // Where the system has no window manager to minimise it, as on a CI, the page
    // hears that it is hidden as it would.
    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", {
        value: "hidden",
        configurable: true,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(await stopped(), "The hidden window kept the video.");
  }
  const hidden = await fake();
  expect(
    hidden.calls.length === calls + 1,
    `The minimised window kept the video: ${JSON.stringify(hidden.calls.slice(calls))}`,
  );
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.restore(),
  );
  if (!minimised) {
    await page.evaluate(() => {
      delete document.visibilityState;
      document.dispatchEvent(new Event("visibilitychange"));
    });
  }
  const frames = Number((await bar()).frames);
  await framesOver(frames, "near");

  // Another client takes the video over: Promptline says so, and leaves it.
  await app.evaluate(() => globalThis.fakeLive.takeOver());
  await page.waitForSelector('#live-bar [data-live="again"]', {
    timeout: 10_000,
  });
  shown = await bar();
  const text = await page.textContent("#live-bar");
  expect(
    shown.state === "elsewhere" &&
      /Home Assistant|xTool Studio/.test(text ?? ""),
    `The bar didn't say that the video shows elsewhere: ${text}`,
  );
  const taken = (await fake()).calls.length;
  await page.waitForTimeout(1500);
  expect(
    (await fake()).calls.length === taken,
    "Promptline fought for the video by itself.",
  );
  // Try again, now that it is free.
  await app.evaluate(() => globalThis.fakeLive.release());
  await page.click('#live-bar [data-live="again"]');
  await framesOver(Number((await bar()).frames), "near");
  expect(
    (await fake()).calls.at(-1)?.again === true,
    "Try again didn't ask once more.",
  );
  // Another client holds the video as Promptline asks for it.
  await app.evaluate(() => globalThis.fakeLive.hold());
  await page.click('#live-bar [data-live="camera:far"]');
  await page.waitForFunction(
    () => document.querySelector("#live-bar").dataset.state === "elsewhere",
  );
  await app.evaluate(() => globalThis.fakeLive.release());
  await page.click('#live-bar [data-live="again"]');
  await framesOver(0, "far");

  // The chat switches it off, and the window's video too.
  if (client) {
    const off = await callTool(client, "live_view", { on: false });
    expect(
      off.state === "off",
      `live_view off answered ${JSON.stringify(off)}`,
    );
    await client.close();
  } else {
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0]?.webContents.send("live-view", {
        camera: "far",
        on: false,
      }),
    );
  }
  await page.waitForSelector("#live-bar", { state: "hidden" });
  // The chat switches it on, as the window shows it.
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.webContents.send("live-view", {
      camera: "near",
      on: true,
    }),
  );
  await framesOver(0, "near");
  // One click stops it.
  await page.click('#live-bar [data-live="stop"]');
  await page.waitForSelector("#live-bar", { state: "hidden" });
  const ended = await stopped();
  shown = await bar();
  expect(
    ended &&
      !shown.layer &&
      (await page.getAttribute("#toggle-live", "aria-pressed")) === "false",
    `The stop left the video running: ${JSON.stringify(shown)}`,
  );
  console.log(
    `Live: ${after.fps} pictures a second, the drawing drawn ${after.draws - before.draws} times for ${after.frames - before.frames} pictures of video, ${minimised ? "minimised" : "hidden"}; the walk took ${Date.now() - started} ms.`,
  );
}
