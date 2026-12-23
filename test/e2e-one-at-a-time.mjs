// What the user has begun, while something else happens in the window: another choice on
// the canvas, another tab, a step meanwhile. test/e2e.mjs runs these steps in tabs of their
// own with its own helpers.
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { packProject } from "../src/shared/document/file.ts";
import { removeFolder } from "./remove-folder.mjs";

const canvasData = (page, name) =>
  page.evaluate(
    (name) => document.querySelector("#canvas").dataset[name],
    name,
  );
const read = (page) => page.evaluate(() => window.app.document());
/** Waits until a check of the page holds; else what it says then. */
async function until(check, what) {
  const end = Date.now() + 10_000;
  for (;;) {
    const [ok, seen] = await check();
    if (ok) {
      return;
    }
    if (Date.now() > end) {
      throw new Error(`Timed out: ${what} It shows ${JSON.stringify(seen)}.`);
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}
const rect = (layer, id, x) => ({
  type: "add-object",
  layer,
  index: 0,
  object: {
    id,
    kind: "rect",
    name: `Part ${id}`,
    transform: [1, 0, 0, 1, x, 20],
    style: { fill: "#cccccc", stroke: "#000000", strokeWidth: 0.2 },
    process: null,
    width: 40,
    height: 30,
    cornerRadius: 0,
  },
});
/** The point of the page over a point of the artboard in mm. */
const pointOf = (page, x, y) =>
  page.evaluate(
    ([x, y]) => {
      const canvas = document.querySelector("#canvas");
      const [scale, left, top] = canvas.dataset.view.split(",").map(Number);
      const box = canvas.getBoundingClientRect();
      return [box.left + x * scale + left, box.top + y * scale + top];
    },
    [x, y],
  );
const click = async (page, x, y) =>
  page.mouse.click(...(await pointOf(page, x, y)));
/** Clicks a button of the inspector, also where the panel of the chat is in front. */
const act = (page, name) =>
  page.evaluate(
    (name) =>
      document.querySelector(`#panel-inspector [data-act="${name}"]`).click(),
    name,
  );
const showPanel = (page, name) => page.click(`[data-panel="${name}"]`);
/** Selects an object, as Tab on the canvas goes from one to the next. */
const select = async (page, id) => {
  await showPanel(page, "inspector");
  await until(async () => {
    const chosen = await canvasData(page, "selected");
    if (chosen !== id) {
      await page.focus("#canvas");
      await page.keyboard.press("Tab");
    }
    return [chosen === id, chosen];
  }, `${id} isn't selected.`);
};
const openSheet = async (page, name, sheet) => {
  await page.click('#tools [data-command="add"]');
  await page.click(`#add-menu [data-add="${name}"]`);
  await page.waitForSelector(`${sheet}[open] form button`);
};
const isOpen = (page, sheet) =>
  page.evaluate((sheet) => document.querySelector(sheet).open, sheet);

/** Closes a tab without a copy of its changes. */
async function closeTab(page, id) {
  await page.evaluate((id) => {
    void window.app.closeTab(id);
  }, id);
  const gone = () =>
    page.evaluate(
      (id) => !document.querySelector(`#doc-tabs [data-tab="${id}"]`),
      id,
    );
  await until(async () => {
    const closed = await gone();
    if (!closed && (await isOpen(page, "#alert"))) {
      await page.click('#alert button[data-answer="1"]');
    }
    return [closed, id];
  }, "A tab doesn't close.");
}

/** One choice on the canvas at a time: the last button counts, and nothing stays armed after its click. */
async function choiceSteps(page, { expect }) {
  await select(page, "a");
  await act(page, "follow:pick");
  await act(page, "centre:pick");
  await click(page, 91, 35);
  await until(async () => {
    const { a } = (await read(page)).objects;
    return [a.centres?.id === "b" && !a.follows, [a.centres, a.follows]];
  }, "A click after Keep on the centre doesn't keep the part on the one clicked.");
  await click(page, 175, 35);
  await until(async () => {
    const chosen = await canvasData(page, "selected");
    return [chosen === "c", chosen];
  }, "The click after a choice on the canvas doesn't select what it hits.");
  const { a } = (await read(page)).objects;
  expect(
    a.centres?.id === "b",
    `A choice that was given up took the next click: ${JSON.stringify(a)}`,
  );
  await page.evaluate(() => window.app.undo());
}

/** The keys of the + menu, and a guide that Escape puts back. */
async function keySteps(page, { expect }) {
  await page.click('#tools [data-command="add"]');
  await page.keyboard.press("ArrowUp");
  const last = await page.evaluate(() => {
    const tiles = [...document.querySelectorAll("#add-menu [data-add]")];
    return tiles.indexOf(document.activeElement) === tiles.length - 1;
  });
  await page.keyboard.press("Escape");
  const back = await page.evaluate(() =>
    document.activeElement?.matches('[data-command="add"]'),
  );
  expect(last, "Arrow Up in the search of the + menu misses its last tile.");
  expect(back, "Escape in the + menu loses the keyboard.");
  const ruler = await page.locator("#ruler-x").boundingBox();
  const [x, y] = await pointOf(page, 60, 90);
  await page.mouse.move(x, ruler.y + ruler.height / 2);
  await page.mouse.down();
  await page.mouse.move(x, y, { steps: 3 });
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await page.waitForTimeout(100);
  expect(
    ((await read(page)).guides ?? []).length === 0,
    "Escape during the drag of a guide places it all the same.",
  );
}

/** With every layer locked, each sheet that makes something says so. */
async function lockedSteps(page, { expect }) {
  await page.evaluate(async () => {
    const { layers } = await window.app.document();
    await window.app.edit(
      "Lock the layers",
      layers.map(({ id }) => ({
        type: "update-layer",
        id,
        patch: { locked: true },
      })),
    );
  });
  const said = {};
  for (const [name, sheet] of [
    ["finger-box", "#box-sheet"],
    ["qr-code", "#code-sheet"],
    ["cake-topper", "#topper-sheet"],
    ["mechanism", "#mechanism-sheet"],
  ]) {
    await openSheet(page, name, sheet);
    await page.locator(`${sheet} form button[type="submit"]`).click();
    await page
      .waitForSelector(`${sheet} .refusal:not([hidden])`, { timeout: 3_000 })
      .catch(() => {});
    said[name] = await page.evaluate(
      (sheet) =>
        document.querySelector(`${sheet} .refusal:not([hidden])`)?.textContent,
      sheet,
    );
    await page.keyboard.press("Escape");
    await page.waitForSelector(sheet, { state: "hidden" });
  }
  await page.evaluate(() => window.app.undo());
  expect(
    new Set(Object.values(said)).size === 1 &&
      /gesperrt|locked/.test(said["finger-box"] ?? ""),
    `With every layer locked, the sheets say ${JSON.stringify(said)}`,
  );
}

/** A file dropped onto the list of the layers comes to the window, as one dropped beside it. */
async function dropSteps(page, { expect }) {
  await showPanel(page, "layers");
  const taken = await page.evaluate(() => {
    const transfer = new DataTransfer();
    transfer.items.add(new File(["x"], "x.txt"));
    const drop = new DragEvent("drop", {
      bubbles: true,
      cancelable: true,
      dataTransfer: transfer,
    });
    // Before the window opens it, which this step leaves out.
    let taken = null;
    const heard = (event) => {
      taken = event.defaultPrevented;
      event.stopImmediatePropagation();
    };
    document.addEventListener("drop", heard);
    document.querySelector("#layers li.layer").dispatchEvent(drop);
    document.removeEventListener("drop", heard);
    return taken;
  });
  expect(
    taken === false,
    "The list of the layers swallows a file dropped on it.",
  );
}

/**
 * A copy of the tab, in which each id names an object of its own: a sheet, a preview,
 * a name being typed and work that takes a while stay with the drawing that they began in.
 */
async function tabSteps(page, app, { expect }) {
  const choose = (id) => chooseTab(page, id);
  await besideCopy(page, async (first, second) => {
    await choose(second);
    // Under a sheet, the keys of the tabs do nothing.
    await openSheet(page, "finger-box", "#box-sheet");
    for (const key of ["Control+Tab", "Control+t", "Control+w"]) {
      await page.keyboard.press(key);
    }
    await page.waitForTimeout(200);
    const { tabs, active } = await page.evaluate(() => window.app.tabs());
    expect(
      active === second &&
        tabs.length >= 2 &&
        (await isOpen(page, "#box-sheet")),
      "A key of the tabs takes the drawing away under a sheet.",
    );
    // A tab that comes all the same, as from the menu of macOS, closes it.
    await choose(first);
    await page.waitForSelector("#box-sheet", { state: "hidden" });
    expect(
      (await canvasData(page, "previewing")) === undefined,
      "The preview of a sheet stays on the drawing of another tab.",
    );
    // A name that is taken keeps its field; another tab has its own list all the same.
    await showPanel(page, "layers");
    await page.dblclick('#layers .node[data-object="a"] .name');
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.type("Part b");
    await page.keyboard.press("Enter");
    await page.waitForSelector('#layers input.rename[aria-invalid="true"]');
    await choose(second);
    await page.waitForSelector("#layers input.rename", { state: "detached" });
    // The plate chosen while the window asks for that of the tab stays.
    await page.evaluate(() =>
      window.app.edit("Two plates", [{ type: "set-plates", plates: 2 }]),
    );
    await app.evaluate(({ ipcMain }) => {
      const asked = ipcMain._invokeHandlers.get("plate");
      globalThis.plateHandler = asked;
      ipcMain.removeHandler("plate");
      ipcMain.handle("plate", async (event, at) => {
        const shown = await asked(event, at);
        if (at === undefined) {
          await new Promise((resolve) => setTimeout(resolve, 600));
        }
        return shown;
      });
    });
    await choose(first);
    await choose(second);
    await page.click('#plate-bar .plate-track [data-plate="1"]');
    await page.waitForTimeout(900);
    const plate = await page.evaluate(
      () =>
        document.querySelector('#plate-bar .plate-track [aria-pressed="true"]')
          ?.dataset.plate,
    );
    await app.evaluate(({ ipcMain }) => {
      ipcMain.removeHandler("plate");
      ipcMain.handle("plate", globalThis.plateHandler);
    });
    expect(
      plate === "1",
      `The answer for the tab takes plate ${plate} in place of the one chosen.`,
    );
    // A drag of a tab that the system took away has no click after it: the next one counts.
    await page.evaluate((id) => {
      const tab = document.querySelector(`#doc-tabs [data-tab="${id}"]`);
      tab.setPointerCapture = () => {};
      const { left, top } = tab.getBoundingClientRect();
      for (const [type, x] of [
        ["pointerdown", 10],
        ["pointermove", 30],
        ["pointercancel", 30],
      ]) {
        tab.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            button: 0,
            buttons: 1,
            clientX: left + x,
            clientY: top + 5,
          }),
        );
      }
    }, second);
    await page.click(`#doc-tabs [data-tab="${first}"] .doc-name`);
    await until(async () => {
      const { active } = await page.evaluate(() => window.app.tabs());
      return [active === first, active];
    }, "The click after a drag of a tab that was taken away chooses nothing.");
  });
}

/** Chooses a tab, and waits until it shows. */
async function chooseTab(page, id) {
  await page.evaluate((id) => window.app.selectTab(id), id);
  await until(async () => {
    const chosen = await page.evaluate(
      () =>
        document.querySelector('#doc-tabs [aria-selected="true"]').dataset.tab,
    );
    return [chosen === String(id), chosen];
  }, "The tab doesn't come.");
}
/** Runs steps with a copy of the tab beside it, whose objects have the same ids, and closes the copy. */
async function besideCopy(page, run) {
  const first = (await page.evaluate(() => window.app.tabs())).active;
  await page.evaluate((id) => window.app.tabAction("duplicate", id), first);
  const second = (await page.evaluate(() => window.app.tabs())).active;
  await chooseTab(page, first);
  try {
    await run(first, second);
  } finally {
    await chooseTab(page, first);
    await closeTab(page, second);
  }
}

/** Letters bridged and a slider let go as another tab is chosen: the same text and the same picture there stay as they are. */
async function workSteps(page, { expect }) {
  await page.focus("#canvas");
  await page.keyboard.press("t");
  await click(page, 20, 230);
  await page.waitForFunction(
    () => document.activeElement?.getAttribute("name") === "text",
  );
  await page.keyboard.type("abdegopqabdegopqabdegopqabdegopq");
  await page.keyboard.press("Enter");
  await page.waitForSelector(
    '#panel-inspector button[data-act="letters:stencil"]',
    { state: "attached" },
  );
  const stays = async (second, begin, what) => {
    const before = await page.evaluate(begin.ready, second);
    await page.waitForTimeout(2_000);
    const after = await page.evaluate(
      async () => (await window.app.history()).done.length,
    );
    expect(after === before, what);
  };
  await besideCopy(page, async (_first, second) => {
    await stays(
      second,
      {
        ready: async (second) => {
          document
            .querySelector('#panel-inspector [data-act="letters:stencil"]')
            .click();
          await window.app.selectTab(second);
          return (await window.app.history()).done.length;
        },
      },
      "Letters bridged in one tab change the text of another.",
    );
  });
  await click(page, 60, 130);
  await page.waitForSelector('#panel-inspector input[name="adjust-contrast"]', {
    state: "attached",
  });
  await besideCopy(page, async (_first, second) => {
    await stays(
      second,
      {
        ready: async (second) => {
          const slider = document.querySelector(
            '#panel-inspector input[name="adjust-contrast"]',
          );
          slider.value = "40";
          slider.dispatchEvent(new Event("input", { bubbles: true }));
          slider.dispatchEvent(new Event("change", { bubbles: true }));
          await window.app.selectTab(second);
          return (await window.app.history()).done.length;
        },
      },
      "A slider let go in one tab engraves the picture of another.",
    );
  });
}

/** Shapes that the workers combine show in their own tab alone. */
async function combineLookSteps(page, { expect }) {
  const layer = (await read(page)).layers[0].id;
  const star = (cx, cy, phase) =>
    `${Array.from({ length: 800 }, (_, at) => {
      const angle = (Math.PI * at) / 400 + phase;
      const r = at % 2 === 0 ? 14 : 11;
      return `${at === 0 ? "M" : "L"}${(cx + r * Math.cos(angle)).toFixed(3)} ${(cy + r * Math.sin(angle)).toFixed(3)}`;
    }).join(" ")} Z`;
  await page.evaluate(
    (operations) => window.app.edit("Stars", operations),
    Array.from({ length: 9 }, (_, at) => ({
      type: "add-object",
      layer,
      index: 0,
      object: {
        id: `star-${at}`,
        kind: "path",
        name: `Star ${at}`,
        transform: [1, 0, 0, 1, 0, 0],
        style: { fill: null, stroke: "#ff0000", strokeWidth: 0.1 },
        process: null,
        d: star(230 + (at % 3) * 18, 100 + Math.floor(at / 3) * 18, at * 0.37),
      },
    })),
  );
  const count = Object.keys((await read(page)).objects).length;
  await besideCopy(page, async (_first, second) => {
    await until(async () => {
      const objects = await canvasData(page, "objects");
      return [objects === String(count), objects];
    }, "The stars don't come.");
    // A drag around the stars alone selects them.
    await page.focus("#canvas");
    await page.keyboard.press("v");
    await page.keyboard.press("Escape");
    await page.mouse.move(...(await pointOf(page, 210, 80)));
    await page.mouse.down();
    await page.mouse.move(...(await pointOf(page, 290, 160)), { steps: 4 });
    await page.mouse.up();
    await page.waitForSelector('#panel-inspector [data-act="boolean:union"]', {
      state: "attached",
    });
    const seen = await page.evaluate(
      async ({ second, count }) => {
        const canvas = document.querySelector("#canvas");
        document
          .querySelector('#panel-inspector [data-act="boolean:union"]')
          .click();
        await window.app.selectTab(second);
        const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
        const works = () =>
          document.querySelector("#nest-look")?.hidden === false;
        // The workers take a moment to begin, longer on a busy computer.
        const end = performance.now() + 15_000;
        while (!works() && performance.now() < end) {
          await wait(5);
        }
        const seen = new Set();
        let frames = 0;
        while (works() && performance.now() < end) {
          seen.add(canvas.dataset.objects);
          frames += 1;
          await wait(20);
        }
        await wait(200);
        seen.add(canvas.dataset.objects);
        return { objects: [...seen], frames, count };
      },
      { second, count },
    );
    expect(
      seen.frames > 0 &&
        seen.objects.length === 1 &&
        seen.objects[0] === String(count),
      `While shapes combine in one tab, another shows ${JSON.stringify(seen)} objects.`,
    );
  });
}

/** A picture moved while its dots are made is engraved where it lies then. */
async function movedPictureSteps(page) {
  const layer = (await read(page)).layers[0].id;
  const before = Number(await canvasData(page, "objects"));
  await page.evaluate(async (layer) => {
    // Large, so that its dots take the worker a while.
    const canvas = document.createElement("canvas");
    canvas.width = 2_400;
    canvas.height = 1_800;
    const context = canvas.getContext("2d");
    const grey = context.createLinearGradient(0, 0, canvas.width, 0);
    grey.addColorStop(0, "#000000");
    grey.addColorStop(1, "#ffffff");
    context.fillStyle = grey;
    context.fillRect(0, 0, canvas.width, canvas.height);
    await window.app.edit("A picture", [
      {
        type: "add-object",
        layer,
        index: 0,
        object: {
          id: "photo",
          kind: "image",
          name: "Photo",
          transform: [1, 0, 0, 1, 10, 80],
          style: { fill: null, stroke: null, strokeWidth: 0 },
          process: null,
          width: 160,
          height: 120,
          src: canvas.toDataURL("image/png"),
        },
      },
    ]);
  }, layer);
  // The document has it before the window, which a slow computer takes a while to tell.
  await until(async () => {
    const objects = Number(await canvasData(page, "objects"));
    return [objects > before, objects];
  }, "The picture doesn't come.");
  await click(page, 60, 130);
  await until(async () => {
    const chosen = await canvasData(page, "selected");
    return [chosen === "photo", chosen];
  }, "The picture isn't selected.");
  await showPanel(page, "inspector");
  await page.waitForSelector('#panel-inspector select[name="raster-mode"]');
  await page.evaluate(() => {
    const mode = document.querySelector(
      '#panel-inspector select[name="raster-mode"]',
    );
    mode.value = "floyd-steinberg";
    mode.dispatchEvent(new Event("change", { bubbles: true }));
    return window.app.edit("Move the picture", [
      {
        type: "update-object",
        id: "photo",
        patch: { transform: [1, 0, 0, 1, 30, 80] },
      },
    ]);
  });
  await until(async () => {
    const { raster, transform } = (await read(page)).objects.photo;
    return [
      raster?.mode === "floyd-steinberg" && transform[4] === 30,
      { raster, transform },
    ];
  }, "A picture moved while its dots were made loses its engraving.");
}

/** Enter in the address of a device searches there, and a call that fails gives the buttons back. */
async function deviceSheetSteps(page, app, { expect }) {
  const stand = async (channel, answer) => {
    await app.evaluate(
      ({ ipcMain }, { channel, answer }) => {
        globalThis.keptHandlers ??= new Map();
        // The app's own, not the stand-in that another takes the place of.
        if (!globalThis.keptHandlers.has(channel)) {
          globalThis.keptHandlers.set(
            channel,
            ipcMain._invokeHandlers.get(channel),
          );
        }
        globalThis.askedAt ??= [];
        ipcMain.removeHandler(channel);
        ipcMain.handle(channel, (_event, addresses) => {
          if (channel === "edit" || channel === "project") {
            // The steps and the commands as ever, but for a design laid onto the material.
            globalThis.askedAt.push(addresses);
            return addresses?.label === "Place on the material"
              ? "The drawing changed."
              : addresses === "open-in-xtool"
                ? ""
                : globalThis.keptHandlers.get(channel)(_event, addresses);
          }
          if (answer === "throw") {
            throw new Error("The network is gone");
          }
          globalThis.askedAt.push(addresses);
          return answer;
        });
      },
      { channel, answer },
    );
  };
  try {
    for (const device of ["laser", "cutter", "printer"]) {
      await stand(`${device}-status`, { paired: false });
      await stand(`${device}-discover`, { ok: true, value: [] });
    }
    await page.click('#titlebar [data-command="laser"]');
    await page.waitForSelector(
      '#laser-form [data-laser="search"]:not([disabled])',
    );
    await page.fill('#laser-form input[name="address"]', "192.0.2.7");
    await page.keyboard.press("Enter");
    await until(async () => {
      const asked = await app.evaluate(() => globalThis.askedAt);
      return [asked.some((each) => each?.[0] === "192.0.2.7"), asked];
    }, "Enter in the address of a device doesn't search there.");
    expect(
      await isOpen(page, "#laser-sheet"),
      "Enter in the address closes the sheet of the devices.",
    );
    await page.waitForSelector(
      '#laser-form [data-laser="search"]:not([disabled])',
    );
    await stand("laser-discover", "throw");
    await page.click('#laser-form [data-laser="search"]');
    await page.waitForSelector("#laser-form p.refusal", { timeout: 5_000 });
    const failed = await page.evaluate(() => ({
      said: document.querySelector("#laser-form p.refusal").textContent,
      waits: document.querySelector('#laser-form [data-laser="search"]')
        .disabled,
    }));
    expect(
      failed.said === "The network is gone" && !failed.waits,
      `A search that fails leaves the sheet at ${JSON.stringify(failed)}`,
    );
    await page.click('#laser-form [data-laser="back"]');
    await page.click('#laser-form [data-laser="close"]');
    // On an X1, Escape gives up the choice of the point alone: the selection stays.
    await stand("laser-status", { paired: true, name: "X1", ip: "192.0.2.1" });
    await stand("laser-capture-measured", {
      ok: true,
      value: {
        pieces: [],
        loops: 1,
        area: 20_000,
        material: null,
        measured: { result: "measured", at: [110, 85], height: 49.31 },
        height: 49.31,
      },
    });
    await stand("edit");
    await stand("project");
    await select(page, "a");
    await page.click('#titlebar [data-command="laser"]');
    await page.click('#laser-form [data-laser="use:x1"]');
    await page.click('#laser-form [data-laser="measure"]:not([disabled])');
    await page.waitForSelector("#pick-hint:not([hidden])");
    await page.keyboard.press("Escape");
    await page.waitForSelector("#laser-sheet[open]");
    const chosen = await canvasData(page, "selected");
    expect(
      chosen === "a",
      `Escape in the choice of a point leaves ${chosen} selected.`,
    );
    // A design that the drawing doesn't take onto the material isn't opened for the laser.
    const refused = await page.evaluate(() =>
      window.app.edit("Material on the bed", [
        {
          type: "set-bed",
          bed: {
            shown: true,
            kept: false,
            zone: [
              [
                [10, 10],
                [260, 10],
                [260, 160],
                [10, 160],
              ],
            ],
          },
        },
      ]),
    );
    expect(refused === null, `The bed was refused: ${refused}.`);
    await page.click('#laser-form [data-laser="on-material"]:not([disabled])');
    await page.waitForSelector("#laser-form p.refusal", { timeout: 10_000 });
    const [placing, opened] = await app.evaluate(() => [
      globalThis.askedAt.some(
        (each) => each?.label === "Place on the material",
      ),
      globalThis.askedAt.includes("open-in-xtool"),
    ]);
    const said = await page.textContent("#laser-form p.refusal");
    expect(
      placing && !opened && /inzwischen geändert|changed meanwhile/.test(said),
      `A design that isn't on the material goes to the laser: ${JSON.stringify([placing, opened, said])}`,
    );
    await page.click('#laser-form [data-laser="close"]');
  } finally {
    await app.evaluate(({ ipcMain }) => {
      for (const [channel, handler] of globalThis.keptHandlers) {
        ipcMain.removeHandler(channel);
        ipcMain.handle(channel, handler);
      }
      globalThis.keptHandlers = undefined;
      globalThis.askedAt = undefined;
    });
  }
}

/** The history keeps the keyboard on the step that it went to. */
async function historyFocusSteps(page, { expect }) {
  await showPanel(page, "history");
  await page.focus('#history [data-step="1"]');
  await page.keyboard.press("Enter");
  await page.waitForSelector('#history [aria-current="step"] [data-step="1"]');
  await page.waitForTimeout(100);
  const on = await page.evaluate(() => document.activeElement?.dataset.step);
  expect(on === "1", `After a step of the history, the keyboard is on ${on}.`);
  await page.click("#history [data-step]:not([disabled]) >> nth=0");
}

/**
 * The chat keeps its newest message in view: as a picture of it loads only now, and as
 * the chat of another project shows after a longer one while the list gets lower.
 */
async function chatEndSteps(page, app, { expect }) {
  await showPanel(page, "chat");
  const late = await page.evaluate(async () => {
    const messages = document.querySelector("#messages");
    const row = document.createElement("li");
    row.className = "late";
    row.style.height = "20000px";
    const picture = document.createElement("li");
    picture.className = "late";
    const image = new Image();
    picture.append(image);
    // Each as high as it is, as the rows of the chat are.
    row.style.flexShrink = "0";
    picture.style.flexShrink = "0";
    messages.append(row, picture);
    messages.scrollTop = messages.scrollHeight;
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    await wait(100);
    const canvas = document.createElement("canvas");
    canvas.width = 100;
    canvas.height = 300;
    image.src = canvas.toDataURL("image/png");
    await image.decode();
    await wait(100);
    return messages.scrollHeight - messages.scrollTop - messages.clientHeight;
  });
  expect(
    late < 4,
    `A picture that loads leaves the chat ${late} px above its end.`,
  );
  const folder = mkdtempSync(path.join(tmpdir(), "promptline-e2e-chat-"));
  const file = path.join(folder, "Chat.promptline");
  writeFileSync(
    file,
    packProject(await read(page), "0.0.0", {
      session: null,
      entries: Array.from({ length: 60 }, (_, at) =>
        at % 2 === 0
          ? { type: "user", prompt: `Question ${at}`, chips: [] }
          : { type: "text", text: `Answer ${at}` },
      ),
    }),
  );
  const { active } = await page.evaluate(() => window.app.tabs());
  try {
    await app.evaluate(({ dialog }, chosen) => {
      globalThis.keptOpenDialog = dialog.showOpenDialog;
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [chosen],
      });
    }, file);
    const shows = () =>
      page.waitForFunction(() =>
        [...document.querySelectorAll("#messages .message.agent")]
          .at(-1)
          ?.textContent.includes("Answer 59"),
      );
    await page.evaluate(() => {
      void window.app.project("open");
    });
    await shows();
    const chat = (await page.evaluate(() => window.app.tabs())).active;
    // Back in the tab before, whose chat is far longer and read to its end.
    await chooseTab(page, active);
    await page.waitForFunction(
      () => !document.querySelector("#messages .message.agent"),
    );
    await page.evaluate(async (chat) => {
      const messages = document.querySelector("#messages");
      const row = document.createElement("li");
      row.style.height = "20000px";
      row.style.flexShrink = "0";
      messages.append(row);
      messages.scrollTop = messages.scrollHeight;
      await new Promise((resolve) => setTimeout(resolve, 100));
      const field = document.querySelector(".composer textarea");
      new MutationObserver((_records, observer) => {
        observer.disconnect();
        field.style.minHeight = "200px";
      }).observe(messages, { childList: true });
      await window.app.selectTab(chat);
    }, chat);
    await shows();
    await page.waitForTimeout(300);
    const above = await page.evaluate(() => {
      const messages = document.querySelector("#messages");
      const above =
        messages.scrollHeight - messages.scrollTop - messages.clientHeight;
      document.querySelector(".composer textarea").style.minHeight = "";
      return above;
    });
    expect(
      above < 4,
      `The chat of a project opens ${above} px above its newest message.`,
    );
  } finally {
    await app.evaluate(({ dialog }) => {
      dialog.showOpenDialog = globalThis.keptOpenDialog;
    });
    const tab = (await page.evaluate(() => window.app.tabs())).active;
    await page.evaluate((id) => window.app.selectTab(id), active);
    if (tab !== active) {
      await closeTab(page, tab);
    }
    await removeFolder(folder);
  }
}

/** A template and a recipe go only once the user agrees. */
async function askedSteps(page, { expect }) {
  const answer = (button) =>
    page.click(`#alert button[data-answer="${button}"]`);
  const count = async () =>
    (await page.evaluate(() => window.app.templates())).length;
  await openSheet(page, "template", "#template-sheet");
  const save = async () => {
    await page.fill('#template-form input[name="template-name"]', "Kept");
    await page.keyboard.press("Enter");
  };
  await save();
  await page.waitForSelector("#template-form [data-template-delete]");
  // The same name again asks before the template before goes, and Cancel keeps it.
  await save();
  await page.waitForSelector("#alert[open]");
  await answer(1);
  await page.waitForSelector("#alert", { state: "hidden" });
  expect(
    (await page.inputValue('#template-form input[name="template-name"]')) ===
      "Kept",
    "Cancel loses the name of the template.",
  );
  await page.click("#template-form [data-template-delete]");
  await page.waitForSelector("#alert[open]");
  await answer(1);
  expect((await count()) === 1, "The bin deletes a template after Cancel.");
  await page.click("#template-form [data-template-delete]");
  await page.waitForSelector("#alert[open]");
  await answer(0);
  await page.waitForSelector("#template-form .template-note");
  expect((await count()) === 0, "The bin doesn't delete a template.");
  await page.click('#template-form [data-template-act="cancel"]');
}

/** A recipe on the start page goes only once the user agrees. */
async function recipeSteps(page, { expect }) {
  await showPanel(page, "chat");
  await page.evaluate(() => {
    document
      .querySelector("#messages")
      .insertAdjacentHTML(
        "beforeend",
        '<li class="message user" data-prompt="Draw a sign" id="signs"><button type="button" class="save-recipe">+</button></li>',
      );
    document.querySelector("#signs .save-recipe").click();
  });
  await page.fill('#recipe-form input[name="name"]', "Signs");
  await page.keyboard.press("Enter");
  await page.waitForSelector("#recipe-sheet", { state: "hidden" });
  await page.evaluate(() => document.querySelector("#signs").remove());
  const { active } = await page.evaluate(() => window.app.tabs());
  await page.evaluate(() => window.app.project("new-tab"));
  const remove = "#start-page [data-delete-recipe]";
  await page.waitForSelector(remove);
  const count = async () =>
    (await page.evaluate(() => window.app.recipes())).length;
  const before = await count();
  await page.click(remove);
  await page.waitForSelector("#alert[open]");
  await page.click('#alert button[data-answer="1"]');
  expect((await count()) === before, "The × deletes a recipe after Cancel.");
  await page.click(remove);
  await page.waitForSelector("#alert[open]");
  await page.click('#alert button[data-answer="0"]');
  await until(async () => {
    const left = await count();
    return [left === before - 1, left];
  }, "The × doesn't delete the recipe.");
  const tab = (await page.evaluate(() => window.app.tabs())).active;
  await page.evaluate((id) => window.app.selectTab(id), active);
  await closeTab(page, tab);
}

/** A field of a material and the button pressed before the library answered: both stay. */
async function materialSteps(page, app) {
  await app.evaluate(({ ipcMain }) => {
    const save = ipcMain._invokeHandlers.get("material-save");
    globalThis.materialSave = save;
    ipcMain.removeHandler("material-save");
    ipcMain.handle("material-save", async (...asked) => {
      await new Promise((resolve) => setTimeout(resolve, 400));
      return save(...asked);
    });
  });
  try {
    await showPanel(page, "layers");
    await page.evaluate(() => {
      const picker = document.querySelector("#material");
      picker.value = [...picker.options].at(-1).value;
      picker.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await page.waitForSelector("#materials-sheet[open]");
    await page.click('#materials-form [data-materials-act="new"]');
    await page.waitForFunction(
      () => document.activeElement?.getAttribute("name") === "name",
    );
    await page.keyboard.type("Quick oak");
    await page.locator("#materials-form [data-preset-add]").first().click();
    const mine = async () =>
      (await page.evaluate(() => window.app.materials())).materials.find(
        (each) => Object.values(each.name).includes("Quick oak"),
      );
    await until(async () => {
      const kept = await mine();
      return [
        Object.values(kept?.presets ?? {}).some((each) =>
          each?.some(({ name }) => name),
        ),
        kept,
      ];
    }, "The button pressed right after a field takes the field back.");
    const { id } = await mine();
    await page.click('#materials-form [data-materials-act="done"]');
    await page.evaluate((id) => window.app.deleteMaterial(id), id);
  } finally {
    await app.evaluate(({ ipcMain }) => {
      ipcMain.removeHandler("material-save");
      ipcMain.handle("material-save", globalThis.materialSave);
    });
  }
}

/** All of it, in a tab of its own that goes again. */
export async function oneAtATimeSteps(page, app, { expect }) {
  const before = await page.evaluate(() => window.app.tabs());
  await page.evaluate(() => window.app.project("new-tab"));
  await until(async () => {
    const objects = await canvasData(page, "objects");
    return [objects === "0", objects];
  }, "The new tab doesn't come.");
  const layer = (await read(page)).layers[0].id;
  try {
    await page.evaluate(
      (operations) => window.app.edit("Three parts", operations),
      [rect(layer, "a", 20), rect(layer, "b", 90), rect(layer, "c", 160)],
    );
    await until(async () => {
      const objects = await canvasData(page, "objects");
      return [objects === "3", objects];
    }, "The parts don't come.");
    await choiceSteps(page, { expect });
    await keySteps(page, { expect });
    await lockedSteps(page, { expect });
    await dropSteps(page, { expect });
    await tabSteps(page, app, { expect });
    await movedPictureSteps(page);
    await workSteps(page, { expect });
    await combineLookSteps(page, { expect });
    await deviceSheetSteps(page, app, { expect });
    await historyFocusSteps(page, { expect });
    await askedSteps(page, { expect });
    await chatEndSteps(page, app, { expect });
    await recipeSteps(page, { expect });
    await materialSteps(page, app);
  } finally {
    const { tabs } = await page.evaluate(() => window.app.tabs());
    for (const { id } of tabs) {
      if (!before.tabs.some((tab) => tab.id === id)) {
        await closeTab(page, id);
      }
    }
    await page.evaluate((id) => window.app.selectTab(id), before.active);
  }
}
