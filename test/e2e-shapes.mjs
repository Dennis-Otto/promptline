// Shapes in the walk: drawn, moved and combined, and the points of a path.
// test/e2e.mjs walks them.

import { callTool, controlKey, expect, layersList } from "./e2e-help.mjs";

/**
 * The tools by their keys, the tree of the layers, and the points of a path with their constraints.
 */
export async function toolsAndPointsSteps(page) {
  // The keys of the tools need the field of the message without the focus.
  await page.evaluate(() => document.activeElement?.blur());

  // A key chooses its tool, and a tab its panel.
  await page.keyboard.press("r");
  const pressed = await page.getAttribute(
    'button[data-tool="rectangle"]',
    "aria-pressed",
  );
  expect(pressed === "true", "The key R didn't choose the rectangle.");
  await page.click('[data-panel="layers"]');
  expect(
    await page.isVisible("#panel-layers"),
    "The tab Layers didn't show the panel of the layers.",
  );
  // The panel of the layers: the eye hides a layer, a double click renames it, the
  // plus adds one on top, and undo takes each step back.
  const names = () =>
    page.$$eval("#layers .layer .name", (cells) =>
      cells.map((cell) => cell.textContent).join(),
    );
  const rowOf = (name) => `#layers .layer:has(.name:text-is("${name}"))`;
  await page.click(`${rowOf("Engrave")} [data-act="visible"]`);
  await page.waitForSelector(`#layers .layer.hidden[data-layer="engrave"]`);
  await page.evaluate(() => window.app.undo());
  await page.waitForSelector(
    `#layers .layer:not(.hidden)[data-layer="engrave"]`,
  );
  await page.dblclick(`${rowOf("Cut")} .name`);
  await page.fill("#layers input.rename", "Outline");
  await page.press("#layers input.rename", "Enter");
  await page.waitForFunction(() =>
    [...document.querySelectorAll("#layers .layer .name")].some(
      (cell) => cell.textContent === "Outline",
    ),
  );
  await page.click("#add-layer");
  await page.waitForFunction(
    () => document.querySelectorAll("#layers .layer").length === 3,
  );
  const added = await names();
  expect(
    added === "Layer 3,Engrave,Outline",
    `The panel lists ${added} after a rename and a new layer.`,
  );
  await page.evaluate(() => window.app.undo());
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll("#layers .layer .name")]
        .map((cell) => cell.textContent)
        .join() === "Engrave,Cut",
  );

  // The tree below each layer lists its objects; Ctrl+G groups the selection into a
  // folder, a double click renames it, Shift+Ctrl+G takes it apart, and undo takes
  // the three steps back.
  const nodes = await page.$$eval(
    "#layers .node[data-object]",
    (all) => all.length,
  );
  expect(nodes === 4, `The tree lists ${nodes} objects, not 4.`);
  const ctrl =
    (await page.evaluate(() => document.body.dataset.platform)) === "darwin"
      ? "Meta"
      : "Control";
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press(`${ctrl}+a`);
  await page.keyboard.press(`${ctrl}+g`);
  // The group shows on each layer of its objects, which keep their layers.
  await page.waitForSelector("#layers .node.group");
  const members = await page.$$eval("#layers .node.group .count", (all) =>
    all.map((each) => each.textContent).join("+"),
  );
  expect(
    members === "3+1",
    `The group holds ${members} objects on its layers, not 3+1.`,
  );
  await page.dblclick("#layers .node.group .name");
  await page.fill("#layers .node input.rename", "Parts");
  await page.press("#layers .node input.rename", "Enter");
  await page.waitForFunction(
    () =>
      document.querySelector("#layers .node.group .name")?.textContent ===
      "Parts",
    null,
    { timeout: 5_000 },
  );
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press(`${ctrl}+Shift+g`);
  await page.waitForSelector("#layers .node.group", { state: "detached" });
  for (let step = 0; step < 3; step += 1) {
    await page.evaluate(() => window.app.undo());
  }
  await page.waitForFunction(
    () =>
      !document.querySelector("#layers .node.group") &&
      document.querySelectorAll("#layers .node[data-object]").length === 4,
    null,
    { timeout: 5_000 },
  );
  // The button of an object in its row of the tree puts it into the chat, as a chip
  // like that of a file, with the icon of its kind; its own button takes it off.
  await page.hover('#layers .node[data-object="frame"]');
  await page.click(
    '#layers .node[data-object="frame"] [data-act="refer-object"]',
  );
  await page.waitForSelector(
    "#panel-chat:not([hidden]) .pending-file.object .file-name",
    { timeout: 5_000 },
  );
  const referred = await page.textContent(".pending-file.object .file-name");
  expect(referred === "Frame", `The chip of the object says "${referred}".`);
  await page.click(".pending-file.object .remove-file");
  await page.waitForSelector(".pending-file", {
    state: "detached",
    timeout: 5_000,
  });
  await page.evaluate(() => document.activeElement?.blur());
  await page.click('[data-panel="layers"]');
  // The lock of an object in its row of the tree: Select All leaves it out then, and
  // undo takes the lock back.
  await page.hover('#layers .node[data-object="frame"]');
  await page.click(
    '#layers .node[data-object="frame"] [data-act="lock-object"]',
  );
  await page.waitForSelector(
    '#layers .node[data-object="frame"] [data-act="lock-object"][aria-pressed="true"]',
    { timeout: 5_000 },
  );
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press(`${ctrl}+a`);
  await page.waitForFunction(
    () =>
      (document.querySelector("#canvas")?.dataset.selected ?? "")
        .split(" ")
        .filter(Boolean).length === 3,
    null,
    { timeout: 5_000 },
  );
  await page.keyboard.press("Escape");
  await page.evaluate(() => window.app.undo());
  await page.waitForSelector(
    '#layers .node[data-object="frame"] [data-act="lock-object"][aria-pressed="false"]',
    { timeout: 5_000 },
  );
  // Enter shows the points of the selected star; a drag moves its first point, a
  // double click on it makes a curve of the corner, each one step; Escape ends it.
  await page.click('#layers .node[data-object="star"]');
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("Enter");
  await page.waitForFunction(
    () => document.querySelector("#canvas").dataset.points === "10",
    null,
    { timeout: 5_000 },
  );
  const area = await page.locator("#canvas").boundingBox();
  const firstPoint = async () => {
    const [px, py] = (
      await page.evaluate(
        () => document.querySelector("#canvas").dataset.firstPoint,
      )
    )
      .split(",")
      .map(Number);
    return [area.x + px, area.y + py];
  };
  const [px, py] = await firstPoint();
  const pointAt = await page.evaluate(
    () => document.querySelector("#canvas").dataset.firstPoint,
  );
  await page.mouse.move(px, py);
  await page.mouse.down();
  // Far enough that snapping to the grid, at the zoom of any size of the window,
  // never takes the point back to where it was.
  await page.mouse.move(px + 45, py + 30, { steps: 6 });
  await page.mouse.up();
  const moved = await page.evaluate(() => window.app.undo());
  expect(moved === "Move a point", `The drag of a point made "${moved}".`);
  // The point drawn back where it was before it is clicked: a slow page draws the
  // undone step a little later.
  await page.waitForFunction(
    (at) => document.querySelector("#canvas").dataset.firstPoint === at,
    pointAt,
    { timeout: 5_000 },
  );
  const [qx, qy] = await firstPoint();
  await page.mouse.dblclick(qx, qy);
  await page.waitForFunction(
    () => document.querySelector("#canvas").dataset.points === "10",
    null,
    { timeout: 5_000 },
  );
  const curved = await page.evaluate(() => window.app.undo());
  expect(
    curved === "Make a curve",
    `The double click on a point made "${curved}".`,
  );
  // The selected point has its place in the inspector, which a value typed moves.
  await page.click('[data-panel="inspector"]');
  const [rx, ry] = await firstPoint();
  await page.mouse.click(rx, ry);
  await page.waitForSelector('input[name="pointX"]');
  await page.fill('input[name="pointX"]', "60");
  await page.press('input[name="pointX"]', "Enter");
  await page.waitForFunction(
    () => document.querySelector('input[name="pointX"]')?.value === "60",
    null,
    { timeout: 5_000 },
  );
  const typed = await page.evaluate(() => window.app.undo());
  expect(
    typed === "Move a point",
    `The typed place of a point made "${typed}".`,
  );
  // A relation to another side waits for the click on its point, which Escape gives up
  // without leaving the points.
  await page.click('[data-act="constrain:parallel"]');
  await page.waitForSelector('.constraints .hint[role="status"]', {
    timeout: 10_000,
  });
  await page.keyboard.press("Escape");
  await page.waitForSelector('.constraints .hint[role="status"]', {
    state: "detached",
    timeout: 10_000,
  });
  // The side from the selected point keeps a constraint, which the solver of the page,
  // planegcs as WebAssembly, solves at once; the button again frees the side, and undo
  // takes both back.
  await page.click('[data-act="constrain:horizontal"]');
  await page.waitForSelector(
    '[data-act="constrain:horizontal"][aria-pressed="true"]',
    { timeout: 10_000 },
  );
  // The inspector says how much of the path the constraints leave free.
  await page.waitForSelector(".constraints .freedom[data-freedom]", {
    timeout: 5_000,
  });
  // The canvas marks the side that the constraint keeps.
  await page.waitForFunction(
    () =>
      document.querySelector("#marks .constraint-mark")?.textContent === "↔",
    null,
    { timeout: 5_000 },
  );
  await page.click('[data-act="constrain:horizontal"]');
  await page.waitForSelector(
    '[data-act="constrain:horizontal"][aria-pressed="false"]',
    { timeout: 10_000 },
  );
  const freed = await page.evaluate(() => window.app.undo());
  expect(
    freed === "Free a side of horizontal",
    `Freeing a side made "${freed}".`,
  );
  const kept = await page.evaluate(() => window.app.undo());
  expect(
    kept === "Keep a side horizontal",
    `The constraint on a side made "${kept}".`,
  );
  // Pin holds the selected point where it is, as one step.
  await page.click('[data-act="constrain:pin"]');
  await page.waitForSelector(
    '[data-act="constrain:pin"][aria-pressed="true"]',
    {
      timeout: 10_000,
    },
  );
  const pinnedStep = await page.evaluate(() => window.app.undo());
  expect(pinnedStep === "Pin a point", `Pinning a point made "${pinnedStep}".`);
  await page.click('[data-panel="layers"]');
  await page.keyboard.press("Escape");
  await page.waitForFunction(
    () =>
      document.querySelector("#canvas").dataset.points === undefined &&
      document.querySelectorAll("#marks .constraint-mark").length === 0,
    null,
    { timeout: 5_000 },
  );

  // The inspector of a path lists its constraints, each with a button that takes it
  // off as a step.
  await page.evaluate(() =>
    window.app.edit("Keep two sides", [
      {
        type: "update-object",
        id: "star",
        patch: {
          constraints: [
            { kind: "horizontal", from: 0 },
            { kind: "vertical", from: 2 },
          ],
        },
      },
    ]),
  );
  await page.click('#layers .node[data-object="star"]');
  await page.click('[data-panel="inspector"]');
  await page.waitForFunction(
    () =>
      document.querySelectorAll(".constraint-list .constraint-row").length ===
      2,
    null,
    { timeout: 5_000 },
  );
  await page.click(".constraint-list .remove-constraint");
  await page.waitForFunction(
    () =>
      document.querySelectorAll(".constraint-list .constraint-row").length ===
      1,
    null,
    { timeout: 5_000 },
  );
  const listFreed = await page.evaluate(() => window.app.undo());
  expect(
    listFreed === "Free a side of horizontal",
    `The list of the constraints took one off as "${listFreed}".`,
  );
  await page.evaluate(() => window.app.undo());
  await page.waitForSelector(".constraint-list", {
    state: "detached",
    timeout: 5_000,
  });
  await page.click('[data-panel="layers"]');

  // An object follows a side of a path: the inspector says which, and lets it go.
  await page.evaluate(() =>
    window.app.edit("Follow", [
      {
        type: "update-object",
        id: "circle",
        patch: { follows: { id: "star", side: 0, at: 0.5 } },
      },
    ]),
  );
  await page.click('#layers .node[data-object="circle"] .name');
  await page.click('[data-panel="inspector"]');
  await page.waitForFunction(
    () =>
      document
        .querySelector(".follow-row span")
        ?.textContent?.startsWith("Follows side 1 of Star"),
    null,
    { timeout: 5_000 },
  );
  // The canvas marks the point of the side that the selected circle follows.
  await page.waitForFunction(
    () =>
      document.querySelector("#marks .constraint-mark.follow")?.textContent ===
      "S1 · 50 %",
    null,
    { timeout: 5_000 },
  );
  // Its field moves it along the side, and the mark with it.
  await page.$eval('input[name="follow-at"]', (input) => {
    input.value = "25";
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await page.waitForFunction(
    () =>
      document.querySelector("#marks .constraint-mark.follow")?.textContent ===
      "S1 · 25 %",
    null,
    { timeout: 5_000 },
  );
  await page.$eval('[data-act="follow:release"]', (button) => button.click());
  await page.waitForSelector('[data-act="follow:pick"]', { timeout: 5_000 });
  // Choosing a side waits for a click on one, which Escape gives up.
  await page.$eval('[data-act="follow:pick"]', (button) => button.click());
  await page.waitForSelector('[data-act="follow:pick"][aria-pressed="true"]', {
    timeout: 5_000,
  });
  // A bar above the canvas says what a click takes, with a button that gives it up
  // as Escape does, keeping the selection.
  await page.waitForSelector("#pick-hint:not([hidden])", { timeout: 5_000 });
  await page.click("#pick-hint .pick-cancel");
  await page.waitForSelector("#pick-hint", { state: "hidden", timeout: 5_000 });
  expect(
    (await page.$('[data-act="follow:pick"][aria-pressed="true"]')) === null &&
      (await page.$("#panel-inspector .inspect-head")) !== null,
    "Abbrechen didn't give up choosing a side, or let go of the selection.",
  );
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("Escape");
  await page.evaluate(() => window.app.undo());
  await page.evaluate(() => window.app.undo());
  await page.evaluate(() => window.app.undo());
  await page.click('[data-panel="layers"]');

  // Shift+2 zooms to the selection, here the star alone, and Shift+1 back to the
  // artboard, as the steps below expect it.
  await page.keyboard.press("Shift+Digit1");
  const fitted = await page.inputValue("#zoom");
  await page.click('#layers .node[data-object="star"]');
  await page.keyboard.press("Shift+Digit2");
  await page.waitForFunction(
    (before) => document.querySelector("#zoom").value !== before,
    fitted,
    { timeout: 5_000 },
  );
  const closer = await page.inputValue("#zoom");
  expect(
    Number.parseInt(closer, 10) > Number.parseInt(fitted, 10),
    `Zoom to the selection went from ${fitted} to ${closer}.`,
  );
  await page.keyboard.press("Shift+Digit1");
  await page.waitForFunction(
    (before) => document.querySelector("#zoom").value === before,
    fitted,
    { timeout: 5_000 },
  );

  // Back to nothing selected, and to the rectangle, which the steps below draw with.
  await page.keyboard.press("Escape");
  await page.keyboard.press("r");
}

/**
 * A shape drawn, moved, scaled and turned with the pointer, with the grid, the guides, and undo.
 */
export async function shapeSteps(page) {
  // The status bar shows the zoom, and where the pointer is on the artboard in mm;
  // its magnet turns snapping to the grid off, so that the drags below land exactly
  // where the mouse lets go.
  const box = await page.locator("#canvas").boundingBox();
  const x = box.x + box.width * 0.3;
  const y = box.y + box.height * 0.55;
  const zoom = await page.inputValue("#zoom");
  expect(
    /^\d+([.,]\d)?$/.test(zoom),
    `The status bar shows the zoom "${zoom}".`,
  );
  await page.mouse.move(x, y);
  const readout = await page.textContent("#cursor-x");
  expect(
    /^-?\d+\.\d$/.test(readout),
    `The status bar shows the pointer at x "${readout}".`,
  );
  // The middle button pans the canvas with every tool: after a drag of 100 pixels to
  // the right, the same point of the screen shows a point of the artboard further left.
  const pointerX = async () => Number(await page.textContent("#cursor-x"));
  const unpanned = await pointerX();
  await page.mouse.down({ button: "middle" });
  await page.mouse.move(x + 100, y, { steps: 4 });
  await page.mouse.up({ button: "middle" });
  await page.mouse.move(x, y + 1);
  await page.mouse.move(x, y);
  const panned = await pointerX();
  expect(
    panned < unpanned - 1,
    `The middle button didn't pan: the pointer was at x ${unpanned} mm, and at ${panned} mm after.`,
  );
  await page.click("#toggle-snap");
  expect(
    (await page.getAttribute("#toggle-snap", "aria-pressed")) === "false",
    "The magnet didn't turn snapping off.",
  );
  // The outline view shows only the paths, as hairlines, and back.
  for (const shown of ["true", "false"]) {
    await page.click("#toggle-outline");
    await page.waitForFunction(
      (value) => document.querySelector("#canvas").dataset.outline === value,
      shown,
      { timeout: 5_000 },
    );
  }

  // A drag out of the top ruler places a guide across the artboard, and a drag of it
  // back onto the ruler with the selection tool takes it away, each as a step; without
  // snapping, the guide lands where the pointer let go.
  await page.keyboard.press("v");
  const rulerBox = await page.locator("#ruler-x").boundingBox();
  const guideX = rulerBox.x + rulerBox.width * 0.6;
  const guideY = rulerBox.y + rulerBox.height + 140;
  const guideCount = (n) =>
    page.waitForFunction(
      (count) => document.querySelector("#canvas").dataset.guides === count,
      String(n),
      { timeout: 5_000 },
    );
  await page.mouse.move(guideX, rulerBox.y + rulerBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(guideX, guideY, { steps: 5 });
  await page.mouse.up();
  await guideCount(1);
  await page.mouse.move(guideX + 40, guideY);
  await page.mouse.down();
  await page.mouse.move(guideX + 40, rulerBox.y + rulerBox.height / 2, {
    steps: 5,
  });
  await page.mouse.up();
  await guideCount(0);
  await page.keyboard.press("r");

  // F1 shows the sheet of the shortcuts, which Escape closes again.
  await page.keyboard.press("F1");
  await page.waitForSelector("#shortcuts[open] .shortcut-list kbd");
  await page.keyboard.press("Escape");
  await page.waitForSelector("#shortcuts", { state: "hidden" });

  // A drag with the rectangle draws one on the top layer, as a step that undo takes
  // back and redo applies again; the panel of the layers counts the objects.
  const count = () => page.textContent("#layers .layer .count");
  const before = Number(await count());
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 60, y + 30, { steps: 4 });
  // While it draws, the tag beside the pointer shows its size.
  const tag = await page.textContent("#size-tag");
  expect(
    /^\d+\.\d × \d+\.\d mm$/.test(tag) &&
      !(await page.locator("#size-tag").isHidden()),
    `The tag beside the pointer shows "${tag}" while a rectangle is drawn.`,
  );
  await page.mouse.up();
  await page.waitForSelector("#size-tag", { state: "hidden" });
  await page.waitForFunction(
    (n) => document.querySelector("#layers .layer .count")?.textContent === n,
    String(before + 1),
    { timeout: 5_000 },
  );
  const mod = await controlKey(page);
  await page.keyboard.press(`${mod}+z`);
  await page.waitForFunction(
    (n) => document.querySelector("#layers .layer .count")?.textContent === n,
    String(before),
    { timeout: 5_000 },
  );
  await page.keyboard.press(`${mod}+Shift+z`);
  await page.waitForFunction(
    (n) => document.querySelector("#layers .layer .count")?.textContent === n,
    String(before + 1),
    { timeout: 5_000 },
  );

  // The list of the history shows the step at the top, as the current one by the
  // user; a click on the row below goes back before it, and one on it forward again.
  await page.click('[data-panel="history"]');
  await page.waitForSelector('#history .step[aria-current="step"]');
  const newest = await page.$eval(
    '#history .step[aria-current="step"] button',
    (button) => ({
      step: Number(button.dataset.step),
      who: button.querySelector(".who")?.textContent,
    }),
  );
  expect(
    newest.step > 0 && newest.who === "You",
    `The history shows the newest step as ${JSON.stringify(newest)}.`,
  );
  // The names of the steps stand below each other at the left.
  const lefts = await page.$$eval("#history .step .label", (labels) => [
    ...new Set(
      labels.map((label) => Math.round(label.getBoundingClientRect().left)),
    ),
  ]);
  expect(
    lefts.length === 1,
    `The steps of the history start at ${lefts.join(", ")} px.`,
  );
  await page.click(`#history [data-step="${newest.step - 1}"]`);
  await page.waitForFunction(
    (n) => document.querySelector("#layers .layer .count")?.textContent === n,
    String(before),
    { timeout: 5_000 },
  );
  await page.waitForSelector(
    `#history .step.undone [data-step="${newest.step}"]`,
  );
  await page.click(`#history [data-step="${newest.step}"]`);
  await page.waitForFunction(
    (n) => document.querySelector("#layers .layer .count")?.textContent === n,
    String(before + 1),
    { timeout: 5_000 },
  );
  // The feature tree shows the parametric objects, or what would stand there.
  await page.click('[data-panel="features"]');
  await page.waitForSelector("#features .feature, #features .feature-empty", {
    timeout: 5_000,
  });
  await page.click('[data-panel="layers"]');
  const drawnAfter = await page.evaluate(
    () => document.querySelector("#canvas").dataset.objects,
  );
  expect(
    drawnAfter === "5",
    `The canvas drew ${drawnAfter} shapes after the rectangle by hand, not 5.`,
  );

  // The select tool picks the rectangle by its outline, moves it by a drag, and
  // Delete removes it, as a step that undo takes back. The canvas marks the ids of
  // what it selected.
  const selected = () =>
    page.evaluate(() => document.querySelector("#canvas").dataset.selected);
  await page.keyboard.press("v");
  await page.mouse.click(x, y + 15);
  const rectangle = await selected();
  expect(
    /^rect-\d+$/.test(rectangle),
    `A click on the outline of the rectangle selected "${rectangle}".`,
  );
  // The drag starts on the outline away from the handles, which scale instead.
  const placeOf = (id) =>
    page.evaluate(
      async (id) =>
        (await window.app.document()).objects[id]?.transform.join(","),
      id,
    );
  const placed = await placeOf(rectangle);
  await page.mouse.move(x + 15, y);
  await page.mouse.down();
  await page.mouse.move(x + 55, y + 10, { steps: 4 });
  await page.mouse.up();
  // The move is a step of the history in the main process, which the window gets a
  // moment later: a click before it would still find the rectangle where it was, as
  // on a slow runner.
  for (
    let tries = 0;
    tries < 50 && (await placeOf(rectangle)) === placed;
    tries += 1
  ) {
    await page.waitForTimeout(100);
  }
  await page.mouse.click(x, y + 15);
  expect(
    (await selected()) !== rectangle,
    "The rectangle is still where it was after the drag that should move it.",
  );
  await page.mouse.click(x + 40, y + 25);
  expect(
    (await selected()) === rectangle,
    "The moved rectangle isn't where the drag left it.",
  );
  await page.keyboard.press("Delete");
  await page.waitForFunction(
    (n) => document.querySelector("#layers .layer .count")?.textContent === n,
    String(before),
    { timeout: 5_000 },
  );
  await page.keyboard.press(`${mod}+z`);
  await page.waitForFunction(
    (n) => document.querySelector("#layers .layer .count")?.textContent === n,
    String(before + 1),
    { timeout: 5_000 },
  );

  // The inspector shows the width of the selected rectangle, and takes a new one with
  // a comma, as a German keyboard types it.
  await page.mouse.click(x + 40, y + 25);
  await page.click('[data-panel="inspector"]');
  const width = 'input[name="width"]';
  await page.fill(width, "12,5");
  await page.press(width, "Enter");
  await page.waitForFunction(
    (selector) => document.querySelector(selector)?.value === "12.5",
    width,
    { timeout: 5_000 },
  );
  // Alone, the rectangle lines up on the artboard: its left edge on 0; undo puts it back.
  const xField = 'input[name="x"]';
  const xBefore = await page.inputValue(xField);
  await page.click('#panel-inspector [data-act="align:left"]');
  await page.waitForFunction(
    (selector) => document.querySelector(selector)?.value === "0",
    xField,
    { timeout: 5_000 },
  );
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    ([selector, value]) => document.querySelector(selector)?.value === value,
    [xField, xBefore],
    { timeout: 5_000 },
  );
  // Repeat makes a row of three, two copies as one step; undo takes them back.
  const objects = () =>
    page.evaluate(() =>
      [...document.querySelectorAll("#layers .layer .count")].reduce(
        (sum, cell) => sum + Number(cell.textContent),
        0,
      ),
    );
  const single = await objects();
  await page.click('#panel-inspector [data-act="repeat:grid"]');
  await layersList(page, single + 2);
  await page.evaluate(() => window.app.undo());
  await layersList(page, single);
  // The rectangle alone is selected again, for the steps that follow.
  await page.mouse.click(x + 40, y + 25);

  // Outline stroke puts the area that the stroke covers in the place of the
  // rectangle, which CanvasKit computes; undo brings the rectangle back.
  await page.click('#panel-inspector [data-act="outline-stroke"]');
  await page.waitForFunction(
    () =>
      !document.querySelector('#panel-inspector input[name="cornerRadius"]'),
    null,
    { timeout: 5_000 },
  );
  const outlined = await page.evaluate(() => window.app.undo());
  expect(
    outlined === "Outline the stroke of 1 object(s)",
    `Outline stroke made "${outlined}".`,
  );
  // The rectangle is back; the tree selects it again for the steps that follow.
  await page.click('[data-panel="layers"]');
  await page.click('#layers .node[data-object^="rect"] .name');
  await page.click('[data-panel="inspector"]');
  await page.waitForSelector('#panel-inspector input[name="cornerRadius"]', {
    timeout: 5_000,
  });

  // The swatch of the fill opens the picker of colours, and a colour of its palette
  // fills the rectangle, as one step.
  await page.click('[data-pick="fill"]');
  await page.click('[data-choose="#e03131"]');
  await page.waitForFunction(
    () => document.querySelector('input[name="fill"]')?.value === "#e03131",
    null,
    { timeout: 5_000 },
  );
  expect(
    (await page.$(".color-picker")) === null,
    "The picker of colours stayed open after the choice.",
  );

  // A linear gradient starts from the red fill, in the picker of the fill; a click on
  // its bar adds a colour, a drag moves it, and the angle turns it. Undo takes the
  // four steps back.
  const markers = () => page.$$eval(".gradient-bar .stop", (all) => all.length);
  expect(
    (await page.$("#panel-inspector .gradient")) === null,
    "A fill without a gradient shows the editor of one.",
  );
  await page.click('#panel-inspector [data-pick="fill"]');
  await page.click(
    '#panel-inspector .color-picker .fill-kind [data-act="gradient:linear"]',
  );
  await page.waitForSelector(".gradient-bar");
  expect((await markers()) === 2, "A new gradient doesn't have two colours.");
  const bar = await page.locator(".gradient-bar").boundingBox();
  await page.mouse.click(bar.x + bar.width / 2, bar.y + bar.height / 2);
  await page.waitForFunction(
    () => document.querySelectorAll(".gradient-bar .stop").length === 3,
    null,
    { timeout: 5_000 },
  );
  const middle = await page
    .locator('.gradient-bar .stop[data-stop="1"]')
    .boundingBox();
  await page.mouse.move(
    middle.x + middle.width / 2,
    middle.y + middle.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    bar.x + bar.width * 0.25,
    middle.y + middle.height / 2,
    {
      steps: 4,
    },
  );
  await page.mouse.up();
  await page.waitForFunction(
    () => {
      const offset = Number(
        document.querySelector('.gradient-bar .stop[data-stop="1"]')?.dataset
          .offset,
      );
      return offset > 0.2 && offset < 0.3;
    },
    null,
    { timeout: 5_000 },
  );
  await page.fill('input[name="gradientAngle"]', "45");
  await page.press('input[name="gradientAngle"]', "Enter");
  await page.waitForFunction(
    () => document.querySelector('input[name="gradientAngle"]')?.value === "45",
    null,
    { timeout: 5_000 },
  );
  // By the keyboard: Tab goes to a colour, the arrows move it, which keeps the focus,
  // and Enter chooses the next one.
  const doneSteps = () =>
    page.evaluate(async () => (await window.app.history()).done.length);
  const stepsOfGradient = await doneSteps();
  const offsetOf = () =>
    page.$eval('.gradient-bar .stop[data-stop="1"]', (stop) =>
      Number(stop.dataset.offset),
    );
  const stopBefore = await offsetOf();
  const stopMoved = (hundredths) =>
    page.waitForFunction(
      (offset) => {
        const stop = document.querySelector(
          '.gradient-bar .stop[data-stop="1"]',
        );
        return (
          stop !== null &&
          stop === document.activeElement &&
          Math.abs(Number(stop.dataset.offset) - offset) < 0.002
        );
      },
      stopBefore + hundredths / 100,
      { timeout: 5_000 },
    );
  await page.focus('.gradient-bar .stop[data-stop="0"]');
  await page.keyboard.press("Tab");
  await page.keyboard.press("ArrowRight");
  await stopMoved(1);
  await page.keyboard.press("Shift+ArrowRight");
  await stopMoved(11);
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await page.waitForFunction(
    () => {
      const stop = document.querySelector('.gradient-bar .stop[data-stop="2"]');
      return (
        stop === document.activeElement &&
        stop?.getAttribute("aria-pressed") === "true"
      );
    },
    null,
    { timeout: 5_000 },
  );
  const byKeys = (await doneSteps()) - stepsOfGradient;
  for (let step = 0; step < 4 + byKeys; step += 1) {
    await page.evaluate(() => window.app.undo());
  }
  await page.waitForFunction(
    () =>
      document.querySelector("#panel-inspector .gradient") === null &&
      document.querySelector('input[name="fill"]')?.value === "#e03131",
    null,
    { timeout: 5_000 },
  );

  // The handle at the bottom left corner of the frame scales the rectangle from its
  // top right corner: dragged 30 pixels down, it is twice as high. The angle typed
  // into the inspector turns it. Undo takes both back.
  const field = (name) => page.inputValue(`input[name="${name}"]`);
  const high = Number((await field("height")).replace(",", "."));
  await page.mouse.move(x + 40, y + 40);
  const cursor = await page.evaluate(
    () => document.querySelector("#canvas").style.cursor,
  );
  expect(
    cursor === "nesw-resize",
    `Over the corner the cursor is "${cursor}".`,
  );
  await page.mouse.down();
  await page.mouse.move(x + 40, y + 70, { steps: 4 });
  await page.mouse.up();
  await page.waitForFunction(
    (before) =>
      Math.abs(
        Number(
          document
            .querySelector('input[name="height"]')
            ?.value.replace(",", "."),
        ) -
          2 * before,
      ) < 0.2,
    high,
    { timeout: 5_000 },
  );
  await page.fill('input[name="rotation"]', "45");
  await page.press('input[name="rotation"]', "Enter");
  await page.waitForFunction(
    () => document.querySelector('input[name="rotation"]')?.value === "45",
    null,
    { timeout: 5_000 },
  );
  await page.evaluate(() => window.app.undo());
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    () => document.querySelector('input[name="rotation"]')?.value === "0",
    null,
    { timeout: 5_000 },
  );
}

/**
 * Shapes made one, a contour, weeding, the check with its list, and how many more parts fit.
 */
export async function combineSteps(page) {
  const mod = await controlKey(page);
  // Everything selected, half as wide: the star, a path, scales through CanvasKit,
  // which moves its points, and the canvas still draws every shape.
  const shapesBefore = await page.evaluate(
    () => document.querySelector("#canvas").dataset.objects,
  );
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press(`${mod}+a`);
  await page.click('[data-panel="inspector"]');
  const allWide = Number(
    (await page.inputValue('input[name="width"]')).replace(",", "."),
  );
  await page.fill('input[name="width"]', String(allWide / 2));
  await page.press('input[name="width"]', "Enter");
  await page.waitForFunction(
    (half) =>
      Math.abs(
        Number(
          document
            .querySelector('input[name="width"]')
            ?.value.replace(",", "."),
        ) - half,
      ) < 0.1,
    allWide / 2,
    { timeout: 5_000 },
  );
  const shapesAfter = await page.evaluate(
    () => document.querySelector("#canvas").dataset.objects,
  );
  expect(
    shapesAfter === shapesBefore,
    `The canvas drew ${shapesAfter} shapes after the scale, not ${shapesBefore}.`,
  );
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    (wide) =>
      Math.abs(
        Number(
          document
            .querySelector('input[name="width"]')
            ?.value.replace(",", "."),
        ) - wide,
      ) < 0.1,
    allWide,
    { timeout: 5_000 },
  );

  // Still everything selected: Unite makes one path of the shapes, the text aside;
  // a contour outside adds one around each. CanvasKit computes both; undo takes them back.
  await page.click('#panel-inspector [data-act="boolean:union"]');
  await page.waitForFunction(
    () => document.querySelector("#canvas").dataset.objects === "1",
    null,
    { timeout: 5_000 },
  );
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    (n) => document.querySelector("#canvas").dataset.objects === n,
    shapesBefore,
    { timeout: 5_000 },
  );
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press(`${mod}+a`);
  await page.fill('input[name="offset"]', "3");
  await page.press('input[name="offset"]', "Tab");
  await page.click('#panel-inspector [data-act="contour:out"]');
  await page.waitForFunction(
    (n) =>
      document.querySelector("#canvas").dataset.objects ===
      String(2 * Number(n)),
    shapesBefore,
    { timeout: 5_000 },
  );
  expect(
    (await page.inputValue('input[name="offset"]')) === "3",
    "The field of the contour forgot its distance.",
  );
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    (n) => document.querySelector("#canvas").dataset.objects === n,
    shapesBefore,
    { timeout: 5_000 },
  );

  // Weeding… opens its sheet, which in German holds each label on one line; its Add
  // puts a frame around everything selected as one group on the layer that cuts, as
  // one step that undo takes back.
  await page.evaluate(() => window.app.setSettings({ language: "de" }));
  await page.waitForFunction(() => document.documentElement.lang === "de");
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press(`${mod}+a`);
  await page.click('#panel-inspector [data-act="weeding"]');
  await page.waitForSelector("#weeding-sheet[open]");
  const weedingCrowded = await page.evaluate(() => {
    const sheet = document
      .querySelector("#weeding-form")
      .getBoundingClientRect();
    return [
      ...document.querySelectorAll(
        "#weeding-sheet button, #weeding-sheet label > span:first-child",
      ),
    ]
      .filter(
        (element) =>
          element.getClientRects().length > 1 ||
          element.scrollHeight > element.clientHeight + 1 ||
          element.getBoundingClientRect().right > sheet.right + 1,
      )
      .map((element) => element.textContent);
  });
  expect(
    weedingCrowded.length === 0,
    `Labels of the sheet of weeding break or overflow: ${weedingCrowded.join(", ")}`,
  );
  await page.fill('#weeding-form input[name="margin"]', "2,5");
  await page.click('#weeding-form button[type="submit"]');
  await page.waitForSelector("#weeding-sheet[open]", { state: "detached" });
  await page.waitForFunction(
    (n) =>
      Number(document.querySelector("#canvas").dataset.objects) > Number(n),
    shapesBefore,
    { timeout: 5_000 },
  );
  const weeded = await page.evaluate(async () =>
    Object.values((await window.app.document()).groups ?? {}).find(
      (group) => group.weeding !== undefined,
    ),
  );
  expect(
    weeded?.name === "Entgittern" && weeded.weeding.margin === 2.5,
    `The weeding made ${JSON.stringify(weeded)}.`,
  );
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    (n) => document.querySelector("#canvas").dataset.objects === n,
    shapesBefore,
    { timeout: 5_000 },
  );
  await page.evaluate(() => window.app.setSettings({ language: "en" }));
  await page.waitForFunction(() => document.documentElement.lang === "en");

  // The check in the status bar is green while all is ready; with the circle beyond
  // the artboard it counts an error, its list names it, and a click selects it. It
  // comes from a worker, a moment after the last change.
  await page
    .waitForFunction(
      () => document.querySelector("#check")?.className === "ok",
      null,
      { timeout: 5_000 },
    )
    .catch(() => {});
  expect(
    (await page.getAttribute("#check", "class")) === "ok" &&
      (await page.textContent("#check .count")) === "",
    `The check shows "${await page.getAttribute("#check", "class")}" with "${await page.textContent("#check .count")}".`,
  );
  await page.evaluate(() =>
    window.app.edit("Beyond", [
      {
        type: "update-object",
        id: "circle",
        patch: { transform: [1, 0, 0, 1, 605, 100] },
      },
    ]),
  );
  await page.waitForFunction(
    () => document.querySelector("#check")?.className === "error",
    null,
    { timeout: 5_000 },
  );
  await page.click("#check");
  await page.waitForSelector("#check-list:not([hidden]) .finding.error");
  const finding = await page.textContent("#check-list .finding");
  expect(
    finding.includes("1 object reaches beyond the artboard"),
    `The check lists "${finding}".`,
  );
  // The list stays open while the canvas shows the place of the finding.
  await page.click("#check-list .finding");
  expect(
    (await page.isVisible("#check-list")) &&
      (await page.evaluate(
        () => document.querySelector("#canvas").dataset.selected,
      )) === "circle",
    "A click on the finding didn't select the circle.",
  );
  await page.keyboard.press("Escape");
  await page.waitForSelector("#check-list", { state: "hidden" });
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    () => document.querySelector("#check")?.className === "ok",
    null,
    { timeout: 5_000 },
  );

  // How many more fit: one part selected, the inspector counts the copies that fit
  // beside what lies on the artboard, the frame and its inside taken, and Place puts
  // them there as one step, after which no more fit.
  await page.evaluate(() =>
    window.app.edit("Add a square", [
      {
        type: "add-object",
        layer: "layer-1",
        index: 1,
        object: {
          id: "fit-square",
          kind: "rect",
          name: "Fit square",
          transform: [1, 0, 0, 1, 5, 5],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: null,
          width: 50,
          height: 50,
          cornerRadius: 0,
        },
      },
    ]),
  );
  await page.click('[data-panel="layers"]');
  await page.click('#layers .node[data-object="fit-square"]');
  await page.click('[data-panel="inspector"]');
  await page.waitForSelector(
    '#panel-inspector [data-act="fits:place"]:not([disabled])',
    { timeout: 20_000 },
  );
  const fitWords = await page.textContent("#panel-inspector .fits-count");
  const fitCount = Number(/^(\d+)× more fit$/.exec(fitWords)?.[1]);
  expect(fitCount > 0, `The inspector says "${fitWords}".`);
  const beforeFits = Number(
    await page.evaluate(
      () => document.querySelector("#canvas").dataset.objects,
    ),
  );
  await page.click('#panel-inspector [data-act="fits:place"]');
  await page.waitForFunction(
    (n) => Number(document.querySelector("#canvas").dataset.objects) === n,
    beforeFits + fitCount,
    { timeout: 5_000 },
  );
  await page.waitForFunction(
    () =>
      document.querySelector("#panel-inspector .fits-count")?.textContent ===
      "No more fit",
    null,
    { timeout: 20_000 },
  );
  await page.evaluate(() => window.app.undo());
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    (n) => Number(document.querySelector("#canvas").dataset.objects) === n,
    beforeFits - 1,
    { timeout: 5_000 },
  );
  await page.keyboard.press("Escape");
}

/**
 * Unites eight detailed stars through the MCP server, as an agent does: the workers
 * combine them off the page, the bar above the canvas counts the pairs combined while
 * the window keeps drawing frames, and the step makes the bottom star one path in the
 * place of them all, which undo takes back.
 */
export async function combineProgressSteps(page, client) {
  const count = 8;
  // Enough for the workers and the bar, about a second of work: with 500 it took seven.
  const spikes = 300;
  const star = (cx, cy, phase) =>
    `${Array.from({ length: 2 * spikes }, (_, i) => {
      const angle = (Math.PI * i) / spikes + phase;
      const r = i % 2 === 0 ? 14 : 11;
      return `${i === 0 ? "M" : "L"}${(cx + r * Math.cos(angle)).toFixed(3)} ${(cy + r * Math.sin(angle)).toFixed(3)}`;
    }).join(" ")} Z`;
  const before = await page.evaluate(() => window.app.document());
  const layer = before.layers.find((each) => !each.locked && each.visible);
  const ids = Array.from({ length: count }, (_, i) => `e2e-star-${i}`);
  const refused = await page.evaluate(
    (operations) => window.app.edit("Stars", operations),
    ids.map((id, i) => ({
      type: "add-object",
      layer: layer.id,
      index: layer.objects.length + i,
      object: {
        id,
        kind: "path",
        name: `Star ${i}`,
        transform: [1, 0, 0, 1, 0, 0],
        style: { fill: null, stroke: "#ff0000", strokeWidth: 0.1 },
        process: null,
        // A grid of three columns, each star over its neighbours.
        d: star(40 + (i % 3) * 18, 40 + Math.floor(i / 3) * 18, i * 0.37),
      },
    })),
  );
  expect(refused === null, `The stars weren't added: ${refused}`);
  // What the window shows while the workers combine: the bar, and its frames.
  await page.evaluate(() => {
    const watch = { bars: [], frames: 0, gap: 0, done: false };
    window.combineWatch = watch;
    let last = performance.now();
    const frame = () => {
      const now = performance.now();
      watch.gap = Math.max(watch.gap, now - last);
      last = now;
      watch.frames += 1;
      if (!watch.done) {
        requestAnimationFrame(frame);
      }
    };
    requestAnimationFrame(frame);
    watch.observer = new MutationObserver(() => {
      const bar = document.querySelector("#nest-look");
      if (bar && !bar.hidden && bar.textContent) {
        watch.bars.push(bar.textContent);
      }
    });
    watch.observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      characterData: true,
    });
  });
  const started = Date.now();
  const made = await callTool(client, "combine_shapes", { ids, op: "union" });
  const took = Date.now() - started;
  const watched = await page.evaluate(() => {
    const watch = window.combineWatch;
    watch.done = true;
    watch.observer.disconnect();
    return {
      bars: [...new Set(watch.bars)],
      frames: watch.frames,
      gap: watch.gap,
      shown: document.querySelector("#nest-look")?.hidden === false,
    };
  });
  expect(
    watched.bars.some((bar) => bar.includes(`of ${count - 1} pairs`)) &&
      !watched.shown,
    `The bar of the combination showed ${JSON.stringify(watched)}.`,
  );
  expect(
    watched.frames >= 3 && watched.gap < took / 2,
    `The window drew ${watched.frames} frames in ${took} ms, the longest gap ${Math.round(watched.gap)} ms.`,
  );
  const after = await page.evaluate(() => window.app.document());
  const [path] = made.added ?? [];
  expect(
    made.added?.length === 1 &&
      path === ids[0] &&
      after.objects[path]?.kind === "path" &&
      after.objects[path]?.name === "Star 0" &&
      ids.slice(1).every((id) => !after.objects[id]) &&
      Math.abs(made.box.x - 26) < 0.5 &&
      Math.abs(made.box.y - 26) < 0.5 &&
      Math.abs(made.box.width - 64) < 0.5 &&
      Math.abs(made.box.height - 64) < 0.5,
    `combine_shapes made ${JSON.stringify(made)}.`,
  );
  // One undo brings the stars back, a second takes them away.
  await page.evaluate(() => window.app.undo());
  const undone = await page.evaluate(() => window.app.document());
  expect(
    ids.every((id) => undone.objects[id]) &&
      undone.objects[path]?.d !== after.objects[path]?.d,
    "Undo didn't bring the stars back.",
  );
  await page.evaluate(() => window.app.undo());
}
