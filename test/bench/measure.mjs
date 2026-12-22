// The measuring tools of the performance benchmark (run.mjs) and of its guard
// (guard.mjs), for the app started by Playwright: the time of an operation, the CPU
// of the main process, the page and the GPU, the longest that the main process and
// the page didn't answer, their memory, the WASM heap of CanvasKit, the bytes between
// the main process and the page, and the time of each frame while something moves.

/**
 * Puts the probes into the app: in the main process, a timer that notes the longest
 * it didn't answer, and counters of the bytes of IPC by channel, which count only
 * while asked, as counting serializes each message once more; in the page, a count
 * of the drawings of the canvas, the long tasks, and a recorder of frames.
 */
export async function installProbes(app, page) {
  await app.evaluate(({ BrowserWindow, ipcMain }) => {
    if (globalThis.bench) {
      return;
    }
    const v8 = process.getBuiltinModule("node:v8");
    const sizeOf = (value) => {
      try {
        return v8.serialize(value).length;
      } catch {
        return 0;
      }
    };
    const bench = {
      stall: { worst: 0, last: performance.now() },
      ipc: { on: false, out: {}, in: {}, reply: {} },
      sizeOf,
    };
    bench.stall.timer = setInterval(() => {
      const now = performance.now();
      bench.stall.worst = Math.max(bench.stall.worst, now - bench.stall.last);
      bench.stall.last = now;
    }, 5);
    const count = (table, channel, bytes) => {
      table[channel] ??= { messages: 0, bytes: 0 };
      const row = table[channel];
      row.messages += 1;
      row.bytes += bytes;
    };
    const window = BrowserWindow.getAllWindows()[0];
    const contents = window.webContents;
    const send = contents.send;
    contents.send = (channel, ...args) => {
      if (bench.ipc.on) {
        count(bench.ipc.out, channel, sizeOf(args));
      }
      return send.call(contents, channel, ...args);
    };
    const sent = (_event, channel, ...args) => {
      if (bench.ipc.on) {
        count(bench.ipc.in, channel, sizeOf(args));
      }
    };
    const invoked = (_event, _internal, channel, args) => {
      if (bench.ipc.on) {
        count(bench.ipc.in, channel, sizeOf(args));
      }
    };
    contents.on("ipc-message", sent);
    contents.on("-ipc-invoke", invoked);
    // The answers of ipcMain.handle, which Electron keeps in a map of its own.
    const handlers = ipcMain._invokeHandlers;
    const own = new Map(handlers instanceof Map ? handlers : []);
    for (const [channel, handler] of own) {
      handlers.set(channel, async (...args) => {
        const answer = await handler(...args);
        if (bench.ipc.on) {
          count(bench.ipc.reply, channel, sizeOf(answer));
        }
        return answer;
      });
    }
    // Everything as it was, for the steps of a test after the probes.
    bench.remove = () => {
      clearInterval(bench.stall.timer);
      contents.send = send;
      contents.off("ipc-message", sent);
      contents.off("-ipc-invoke", invoked);
      for (const [channel, handler] of own) {
        handlers.set(channel, handler);
      }
      delete globalThis.bench;
    };
    globalThis.bench = bench;
  });
  await page.evaluate(() => {
    if (window.__bench) {
      return;
    }
    const bench = { draws: 0, long: [], frames: null };
    new MutationObserver(() => {
      bench.draws += 1;
    }).observe(document.querySelector("#canvas"), {
      attributes: true,
      attributeFilter: ["data-objects"],
    });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        bench.long.push({ at: entry.startTime, ms: entry.duration });
      }
    }).observe({ type: "longtask" });
    window.__bench = bench;
  });
}

/** Takes the probes of the main process out again, and leaves it as it was. */
export async function removeProbes(app) {
  await app.evaluate(() => globalThis.bench?.remove());
}

/** The longest the main process didn't answer since the last call, in ms; it starts again. */
export async function mainStall(app) {
  return app.evaluate(() => {
    const { stall } = globalThis.bench;
    const now = performance.now();
    const worst = Math.max(stall.worst, now - stall.last);
    stall.worst = 0;
    stall.last = now;
    return Math.round(worst);
  });
}

/** Counts the bytes of IPC from now on, from nothing. */
export async function countIpc(app, on = true) {
  await app.evaluate((_electron, on) => {
    globalThis.bench.ipc = { on, out: {}, in: {}, reply: {} };
  }, on);
}

/** The bytes of IPC counted, by direction and channel, and their sums; counting stops. */
export async function ipcCounted(app) {
  return app.evaluate(() => {
    const { ipc } = globalThis.bench;
    ipc.on = false;
    const sum = (table) =>
      Object.values(table).reduce((all, row) => all + row.bytes, 0);
    return {
      toPage: sum(ipc.out),
      toMain: sum(ipc.in),
      replies: sum(ipc.reply),
      channels: { out: ipc.out, in: ipc.in, reply: ipc.reply },
    };
  });
}

/** The CPU seconds and memory of each kind of process of the app, and of the main process. */
async function processes(app) {
  return app.evaluate(({ app }) => {
    const kinds = {};
    for (const metric of app.getAppMetrics()) {
      kinds[metric.type] ??= { cpu: 0, ws: 0, priv: 0 };
      const kind = kinds[metric.type];
      kind.cpu += metric.cpu.cumulativeCPUUsage ?? 0;
      kind.ws += metric.memory.workingSetSize;
      kind.priv += metric.memory.privateBytes ?? 0;
    }
    const usage = process.cpuUsage();
    const memory = process.memoryUsage();
    return {
      kinds,
      mainCpu: (usage.user + usage.system) / 1000,
      mainRss: memory.rss,
      mainHeap: memory.heapUsed,
      mainExternal: memory.external,
    };
  });
}

/** A session of CDP with the page, for its metrics, its heap and its profiles. */
export async function cdpOf(page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Performance.enable");
  return cdp;
}

/** What the page's metrics of CDP say now: its busy time in seconds, and its heap. */
async function pageMetrics(cdp) {
  const { metrics } = await cdp.send("Performance.getMetrics");
  const value = (name) => metrics.find((each) => each.name === name)?.value;
  const heap = await cdp.send("Runtime.getHeapUsage");
  return {
    task: value("TaskDuration") ?? 0,
    script: value("ScriptDuration") ?? 0,
    layout: value("LayoutDuration") ?? 0,
    style: value("RecalcStyleDuration") ?? 0,
    heapUsed: heap.usedSize,
    heapTotal: heap.totalSize,
  };
}

/** The canvas's own counts: the WASM heap of CanvasKit and its pictures, where it says them. */
async function canvasCounts(page) {
  return page.evaluate(() => {
    const canvas = document.querySelector("#canvas");
    const number = (value) => (value === undefined ? null : Number(value));
    return {
      wasmMb: number(canvas?.dataset.heapMb),
      picturesMb: number(canvas?.dataset.pictureMb),
      jsHeap: performance.memory?.usedJSHeapSize ?? null,
      draws: window.__bench?.draws ?? 0,
    };
  });
}

/** All that the probes say now, at once. */
export async function snapshot(app, page, cdp) {
  const [procs, metrics, canvas] = await Promise.all([
    processes(app),
    pageMetrics(cdp),
    canvasCounts(page),
  ]);
  return { at: performance.now(), procs, metrics, canvas };
}

const MB = 1024 * 1024;
const round = (value, places = 0) =>
  Math.round(value * 10 ** places) / 10 ** places;

/**
 * The differences of two snapshots: the time, the CPU of the main process, the page and
 * the GPU in ms, the page's busy time, and the memory after in MB.
 */
export function between(before, after) {
  const cpu = (kind) =>
    ((after.procs.kinds[kind]?.cpu ?? 0) -
      (before.procs.kinds[kind]?.cpu ?? 0)) *
    1000;
  const ws = (kind) => (after.procs.kinds[kind]?.ws ?? 0) / 1024;
  return {
    wallMs: round(after.at - before.at),
    mainCpuMs: round(after.procs.mainCpu - before.procs.mainCpu),
    pageCpuMs: round(cpu("Tab")),
    gpuCpuMs: round(cpu("GPU")),
    utilityCpuMs: round(cpu("Utility")),
    pageBusyMs: round((after.metrics.task - before.metrics.task) * 1000),
    pageScriptMs: round((after.metrics.script - before.metrics.script) * 1000),
    pageLayoutMs: round(
      (after.metrics.layout -
        before.metrics.layout +
        after.metrics.style -
        before.metrics.style) *
        1000,
    ),
    mainRssMb: round(after.procs.mainRss / MB),
    mainHeapMb: round(after.procs.mainHeap / MB),
    pageWsMb: round(ws("Tab")),
    gpuWsMb: round(ws("GPU")),
    pageHeapMb: round(after.metrics.heapUsed / MB),
    wasmMb: after.canvas.wasmMb,
    draws: after.canvas.draws - before.canvas.draws,
  };
}

/** The page's long tasks since a time of its clock, the longest and their sum, in ms. */
export async function longTasks(page, since) {
  return page.evaluate((from) => {
    const tasks = window.__bench.long.filter((each) => each.at >= from);
    return {
      longestTaskMs: Math.round(Math.max(0, ...tasks.map((each) => each.ms))),
      longTasksMs: Math.round(tasks.reduce((all, each) => all + each.ms, 0)),
    };
  }, since);
}

/** The time of the page's clock, which the long tasks are noted by. */
export function pageNow(page) {
  return page.evaluate(() => performance.now());
}

/**
 * Measures an operation: its time, the CPU and memory of each process, the longest
 * that the main process and the page didn't answer, and what `run` returns besides.
 */
export async function measure(probe, run) {
  const { app, page, cdp } = probe;
  await mainStall(app);
  const from = await pageNow(page);
  const before = await snapshot(app, page, cdp);
  await countIpc(app);
  const own = (await run()) ?? {};
  const ipc = await ipcCounted(app);
  const after = await snapshot(app, page, cdp);
  const kb = (bytes) => Math.round(bytes / 1024);
  return {
    ...between(before, after),
    mainStallMs: await mainStall(app),
    ...(await longTasks(page, from)),
    ipcToPageKb: kb(ipc.toPage),
    ipcToMainKb: kb(ipc.toMain + ipc.replies),
    ...own,
  };
}

/** Waits until the canvas drew once more than `draws`, as after a step. */
export async function drawnAfter(page, draws, timeout = 120_000) {
  await page.waitForFunction((count) => window.__bench.draws > count, draws, {
    timeout,
    polling: "raf",
  });
}

/**
 * Waits until the page took every message that the main process sent it so far, and
 * drew the frame after them: the answer to a call of its own comes after them all.
 */
export async function settled(page) {
  await page.evaluate(async () => {
    await window.app.tabs();
    await new Promise((resolve) =>
      requestAnimationFrame(() => setTimeout(resolve, 0)),
    );
  });
}

/**
 * Waits for a project that opens in the tab that shows: until the canvas showed the
 * first of its objects, and until it showed all of them, `count`; each as the page's
 * clock has it, with the longest that the page was busy at once until the panels showed
 * the project too, in ms.
 */
export async function projectShown(page, name, count, timeout = 600_000) {
  const from = await pageNow(page);
  const canvas = (of) =>
    page
      .waitForFunction(
        ([name, least]) => {
          const { dataset } = document.querySelector("#canvas");
          return (
            document.querySelector("#title")?.textContent === name &&
            Number(dataset.objects) >= least &&
            performance.now()
          );
        },
        [name, of],
        { timeout, polling: "raf" },
      )
      .then((shown) => shown.jsonValue());
  const first = await canvas(1);
  const all = await canvas(count);
  await page.waitForFunction(
    () => !("coming" in document.querySelector("#canvas").dataset),
    null,
    { timeout, polling: "raf" },
  );
  // The long tasks come a moment after they end.
  await settled(page);
  const { longestTaskMs } = await longTasks(page, from);
  return { firstAt: first, allAt: all, longestTaskMs };
}

/** How many times the canvas drew so far. */
export function drawsNow(page) {
  return page.evaluate(() => window.__bench.draws);
}

/** Starts noting the time of each frame of the page. */
export async function startFrames(page) {
  await page.evaluate(() => {
    const frames = { times: [], on: true };
    const tick = (time) => {
      frames.times.push(time);
      if (frames.on) {
        requestAnimationFrame(tick);
      }
    };
    requestAnimationFrame(tick);
    window.__bench.frames = frames;
  });
}

/** The frames since startFrames: how many, and the median, the 95th percentile and the longest gap, in ms. */
export async function stopFrames(page) {
  return page.evaluate(() => {
    const frames = window.__bench.frames;
    frames.on = false;
    const gaps = frames.times
      .slice(1)
      .map((time, at) => time - frames.times[at])
      .sort((one, other) => one - other);
    const at = (share) =>
      gaps.length === 0
        ? 0
        : Math.round(
            gaps[Math.min(gaps.length - 1, Math.floor(gaps.length * share))],
          );
    return {
      frames: gaps.length,
      frameP50Ms: at(0.5),
      frameP95Ms: at(0.95),
      frameMaxMs: Math.round(gaps.at(-1) ?? 0),
      framesOver50: gaps.filter((gap) => gap > 50).length,
    };
  });
}

/**
 * The CPU of each process over a time without input, as cores (1 is one core busy),
 * and the page's busy share of it.
 */
export async function idleCpu(probe, ms) {
  const { app, page, cdp } = probe;
  const before = await snapshot(app, page, cdp);
  await new Promise((resolve) => setTimeout(resolve, ms));
  const after = await snapshot(app, page, cdp);
  const seconds = (after.at - before.at) / 1000;
  const cores = (kind) =>
    round(
      ((after.procs.kinds[kind]?.cpu ?? 0) -
        (before.procs.kinds[kind]?.cpu ?? 0)) /
        seconds,
      3,
    );
  return {
    seconds: round(seconds, 1),
    mainCores: round(
      (after.procs.mainCpu - before.procs.mainCpu) / 1000 / seconds,
      3,
    ),
    browserCores: cores("Browser"),
    pageCores: cores("Tab"),
    gpuCores: cores("GPU"),
    utilityCores: cores("Utility"),
    pageBusyShare: round(
      (after.metrics.task - before.metrics.task) / seconds,
      3,
    ),
    draws: after.canvas.draws - before.canvas.draws,
    pageWsMb: round((after.procs.kinds.Tab?.ws ?? 0) / 1024),
    mainRssMb: round(after.procs.mainRss / MB),
    gpuWsMb: round((after.procs.kinds.GPU?.ws ?? 0) / 1024),
    pageHeapMb: round(after.metrics.heapUsed / MB),
    wasmMb: after.canvas.wasmMb,
  };
}

/**
 * Typing in the chat's field: a key at a time, each until the frame after it, the
 * longest and the median, and the events of the page longer than a frame.
 */
export async function typingLatency(page, words) {
  const field = page.locator('.composer textarea[name="prompt"]');
  await field.click();
  await page.evaluate(() => {
    window.__bench.typed = [];
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        window.__bench.typed.push(entry.duration);
      }
    }).observe({ type: "event", durationThreshold: 16, buffered: false });
  });
  const keys = [];
  for (const key of words) {
    const started = performance.now();
    await page.keyboard.type(key);
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => resolve())),
    );
    keys.push(performance.now() - started);
  }
  const slow = await page.evaluate(() => window.__bench.typed);
  await field.fill("");
  keys.sort((one, other) => one - other);
  return {
    keys: keys.length,
    keyP50Ms: Math.round(keys[Math.floor(keys.length / 2)] ?? 0),
    keyMaxMs: Math.round(keys.at(-1) ?? 0),
    eventsOver16: slow.length,
    eventMaxMs: Math.round(Math.max(0, ...slow)),
  };
}

/** A machine's speed against the one that the budgets were measured on: a fixed piece of work, in ms. */
export async function calibrate(page) {
  return page.evaluate(() => {
    const started = performance.now();
    let sum = 0;
    const items = [];
    for (let at = 0; at < 300_000; at += 1) {
      items.push({ id: `part-${at}`, x: (at * 7919) % 1000 });
    }
    items.sort((one, other) => one.x - other.x);
    for (const item of items) {
      sum += JSON.stringify(item).length;
    }
    return { ms: Math.round(performance.now() - started), sum };
  });
}

/** The functions that took the most time of their own in a profile of V8, with their place. */
export function profileTop(profile, count = 15) {
  const total = profile.endTime - profile.startTime;
  const self = new Map();
  const nodes = new Map(profile.nodes.map((node) => [node.id, node]));
  const gaps = profile.timeDeltas ?? [];
  (profile.samples ?? []).forEach((id, at) => {
    const node = nodes.get(id);
    const { functionName, url, lineNumber } = node.callFrame;
    const name = `${functionName || "(anonymous)"} ${url.split("/").slice(-2).join("/")}:${lineNumber + 1}`;
    self.set(name, (self.get(name) ?? 0) + (gaps[at] ?? 0));
  });
  return [...self.entries()]
    .sort((one, other) => other[1] - one[1])
    .slice(0, count)
    .map(([name, micro]) => ({
      name,
      ms: Math.round(micro / 1000),
      share: Math.round((micro / total) * 1000) / 10,
    }));
}

/**
 * The functions that took the most time of a profile with all they called, each once
 * per sample however deep it recursed: where a step spends its time.
 */
export function profileTotal(profile, count = 15) {
  const total = profile.endTime - profile.startTime;
  const nodes = new Map(profile.nodes.map((node) => [node.id, node]));
  const parents = new Map();
  for (const node of profile.nodes) {
    for (const child of node.children ?? []) {
      parents.set(child, node.id);
    }
  }
  const nameOf = (node) => {
    const { functionName, url, lineNumber } = node.callFrame;
    return `${functionName || "(anonymous)"} ${url.split("/").slice(-2).join("/")}:${lineNumber + 1}`;
  };
  const spent = new Map();
  const gaps = profile.timeDeltas ?? [];
  (profile.samples ?? []).forEach((id, at) => {
    const names = new Set();
    for (let node = id; node !== undefined; node = parents.get(node)) {
      names.add(nameOf(nodes.get(node)));
    }
    for (const name of names) {
      spent.set(name, (spent.get(name) ?? 0) + (gaps[at] ?? 0));
    }
  });
  return [...spent.entries()]
    .filter(([name]) => !/^\((root|program|idle)\)/.test(name))
    .sort((one, other) => other[1] - one[1])
    .slice(0, count)
    .map(([name, micro]) => ({
      name,
      ms: Math.round(micro / 1000),
      share: Math.round((micro / total) * 1000) / 10,
    }));
}

/** Starts a profile of the page's JavaScript by CDP. */
export async function startPageProfile(cdp) {
  await cdp.send("Profiler.enable");
  await cdp.send("Profiler.setSamplingInterval", { interval: 200 });
  await cdp.send("Profiler.start");
}

/** The profile of the page since startPageProfile. */
export async function stopPageProfile(cdp) {
  const { profile } = await cdp.send("Profiler.stop");
  return profile;
}

/** Starts a profile of the main process's JavaScript, by the inspector of Node within it. */
export async function startMainProfile(app) {
  await app.evaluate(async () => {
    const inspector = process.getBuiltinModule("node:inspector");
    const session = new inspector.Session();
    session.connect();
    const post = (method, params) =>
      new Promise((resolve, reject) =>
        session.post(method, params, (error, result) =>
          error ? reject(error) : resolve(result),
        ),
      );
    await post("Profiler.enable");
    await post("Profiler.setSamplingInterval", { interval: 200 });
    await post("Profiler.start");
    globalThis.benchProfile = { session, post };
  });
}

/** The profile of the main process since startMainProfile. */
export async function stopMainProfile(app) {
  return app
    .evaluate(async () => {
      const { session, post } = globalThis.benchProfile;
      const { profile } = await post("Profiler.stop");
      session.disconnect();
      return JSON.stringify(profile);
    })
    .then((text) => JSON.parse(text));
}
