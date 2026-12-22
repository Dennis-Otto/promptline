// The generators of hinges and locks, stretching, scaling that keeps the slots and the
// assembly in 3D, walked as the user does in the window and as the chat agent calls
// them: test/e2e.mjs runs these steps with its own helpers.

import { slotFeatures } from "../src/shared/document/keep-slots.ts";

/** The parts of a path as numbers: its box in its own coordinates. */
function boxOfPath(d) {
  const numbers = [...d.matchAll(/-?\d+(?:\.\d+)?(?:e-?\d+)?/g)].map(Number);
  const xs = numbers.filter((_, at) => at % 2 === 0);
  const ys = numbers.filter((_, at) => at % 2 === 1);
  return {
    width: Math.max(...xs) - Math.min(...xs),
    height: Math.max(...ys) - Math.min(...ys),
  };
}

/**
 * The four items, each in the window and by the chat: a number lock from the +, its
 * code changed from the inspector, too little play refused in the sheet as by the chat;
 * a living hinge for the bend of a part; a rod stretched shorter from its context
 * menu, and the stakes of a cake topper by the chat; a plate scaled to half with its
 * slot as wide as the material; a box with a hinged lid and its hinge assembled in 3D,
 * the parts coming together in the view, and the same by one call of the chat.
 */
export async function generatorSteps(
  page,
  app,
  { expect, mcpClient, callTool, recordMenus },
) {
  const started = Date.now();
  const command = (name) =>
    app.evaluate(
      ({ BrowserWindow }, name) =>
        BrowserWindow.getAllWindows()[0]?.webContents.send(
          "menu-command",
          name,
        ),
      name,
    );
  const read = () => page.evaluate(() => window.app.document());
  /** Waits until the document passes a check, and gives it. */
  const until = async (check, what, ms = 10_000) => {
    const end = Date.now() + ms;
    for (;;) {
      const shown = await read();
      if (check(shown)) {
        return shown;
      }
      if (Date.now() > end) {
        throw new Error(`Timed out: ${what}`);
      }
      await page.waitForTimeout(100);
    }
  };
  const groupNamed = (shown, name) =>
    Object.values(shown.groups ?? {}).find((group) => group.name === name);
  const membersOf = (shown, group) =>
    Object.values(shown.objects).filter((object) => object.group === group);
  /** An empty drawing with one layer that cuts, and its id. */
  const empty = async (label) =>
    page.evaluate(async (label) => {
      const shown = await window.app.document();
      await window.app.edit(label, [
        ...Object.keys(shown.objects).map((id) => ({
          type: "remove-object",
          id,
        })),
        { type: "set-assembly", assembly: null },
      ]);
      const now = await window.app.document();
      const open = now.layers.find((layer) => !layer.locked && layer.visible);
      return open?.id ?? null;
    }, label);
  /** Adds a path to cut, by its outline, where it lies, and gives its id. */
  const addPath = (layer, id, name, d, x, y) =>
    page.evaluate(
      async ({ layer, id, name, d, x, y }) => {
        await window.app.edit(`Draw ${name}`, [
          {
            type: "add-object",
            layer,
            index: 0,
            object: {
              id,
              kind: "path",
              name,
              transform: [1, 0, 0, 1, x, y],
              style: { fill: "#cccccc", stroke: "#000000", strokeWidth: 0.1 },
              process: "cut",
              d,
            },
          },
        ]);
        return id;
      },
      { layer, id, name, d, x, y },
    );
  /** Selects an object as a click on its row of the layers does. */
  const select = async (id) => {
    await page.click('[data-panel="layers"]');
    await page.click(`#layers .node[data-object="${id}"]`);
  };
  /** Where a point of the artboard lies on the page. */
  const onPage = async (x, y) => {
    const box = await page.locator("#canvas").boundingBox();
    const [scale, left, top] = (
      await page.evaluate(() => document.querySelector("#canvas").dataset.view)
    )
      .split(",")
      .map(Number);
    return [box.x + left + x * scale, box.y + top + y * scale];
  };
  /** Right-clicks a point of the artboard and chooses an item of its menu by its name. */
  const fromMenu = async (x, y, label) => {
    await command("zoom-selection");
    await page.waitForTimeout(300);
    await recordMenus(app);
    const [px, py] = await onPage(x, y);
    await page.mouse.click(px, py, { button: "right" });
    let labels = [];
    for (let tries = 0; tries < 50 && labels.length === 0; tries += 1) {
      await page.waitForTimeout(100);
      labels = await app.evaluate(() =>
        (globalThis.recordedMenus.at(-1) ?? []).map(
          (item) => item.label ?? "—",
        ),
      );
    }
    expect(
      labels.includes(label),
      `The menu at ${x}, ${y} shows ${labels.join(", ")}, not ${label}.`,
    );
    await app.evaluate(
      (_, label) =>
        globalThis.recordedMenus
          .at(-1)
          .find((item) => item.label === label)
          .click(),
      label,
    );
  };
  const previewing = () =>
    page.waitForFunction(
      () => document.querySelector("#canvas").dataset.previewing === "true",
      null,
      { timeout: 5_000 },
    );
  const refused = (form) =>
    page.waitForFunction(
      (form) => {
        const refusal = document.querySelector(`${form} .refusal`);
        return refusal && !refusal.hidden ? refusal.textContent : false;
      },
      form,
      { timeout: 5_000 },
    );

  // 1. A number lock from the +: its kind, then its code; too little play is refused in
  // the sheet as the chat refuses it, then it comes as a group that keeps its numbers.
  let layer = await empty("Empty for the hinges and locks");
  expect(layer, "The drawing has no open layer for the generators.");
  await page.click('#tools [data-command="add"]');
  await page.waitForSelector("#add-menu:not([hidden])");
  await page.click('#add-menu [data-add="mechanism"]');
  await page.waitForSelector("#mechanism-sheet[open]");
  await previewing();
  await page.selectOption('#mechanism-form select[name="kind"]', "number-lock");
  await page.waitForSelector('#mechanism-form input[name="code"]');
  await page.fill('#mechanism-form input[name="code"]', "042");
  await page.fill('#mechanism-form input[name="clearance"]', "0");
  await page.click('#mechanism-form button[type="submit"]');
  const tight = await refused("#mechanism-form");
  expect(
    /needs 0\.1 mm of play/.test(await tight.jsonValue()),
    `The sheet refused too little play with ${await tight.jsonValue()}.`,
  );
  await page.fill('#mechanism-form input[name="clearance"]', "0.2");
  await page.click('#mechanism-form button[type="submit"]');
  await page.waitForSelector("#mechanism-sheet[open]", { state: "detached" });
  let shown = await until(
    (shown) => groupNamed(shown, "Lock 1")?.mechanism?.code === "042",
    "the number lock of the sheet",
  );
  const lock = groupNamed(shown, "Lock 1");
  const discs = membersOf(shown, lock.id).filter((each) =>
    /disc \d for digit \d$/.test(each.name),
  ).length;
  expect(discs === 3, `The lock 042 has ${discs} discs.`);
  // The inspector says what it is, and its button changes its numbers in its sheet.
  await page.click('[data-panel="inspector"]');
  await page.waitForFunction(
    () =>
      document.querySelector("#panel-inspector .inspect-head span")
        ?.textContent === "Number lock",
    null,
    { timeout: 5_000 },
  );
  await page.click('#panel-inspector [data-act="mechanism:edit"]');
  await page.waitForSelector("#mechanism-sheet[open]");
  const code = await page.inputValue('#mechanism-form input[name="code"]');
  expect(code === "042", `The sheet of the lock shows the code ${code}.`);
  await page.fill('#mechanism-form input[name="code"]', "1234");
  await page.click('#mechanism-form button[type="submit"]');
  await page.waitForSelector("#mechanism-sheet[open]", { state: "detached" });
  shown = await until(
    (shown) => groupNamed(shown, "Lock 1")?.mechanism?.code === "1234",
    "the lock with its new code",
  );
  const more = membersOf(shown, lock.id).filter((each) =>
    /disc \d for digit \d$/.test(each.name),
  ).length;
  expect(more === 4, `The lock 1234 has ${more} discs.`);

  // A living hinge for the bend of a panel, from its context menu.
  layer = await empty("Empty for a living hinge");
  await addPath(layer, "bend-panel", "Panel", "M0 0 H120 V60 H0 Z", 20, 20);
  await select("bend-panel");
  await fromMenu(80, 50, "Living Hinge for a Bend…");
  await page.waitForSelector("#living-sheet[open]");
  await page.fill('#living-form input[name="radius"]', "20");
  await previewing();
  await page.click('#living-form button[type="submit"]');
  await page.waitForSelector("#living-sheet[open]", { state: "detached" });
  await until(
    (shown) =>
      Object.values(shown.objects).some(
        (each) => each.name === "Panel living hinge",
      ),
    "the living hinge of the panel",
  );

  // 2. A rod stretched shorter at a cut, from its context menu.
  layer = await empty("Empty for stretching");
  await addPath(layer, "rod", "Rod", "M0 0 H10 V60 H0 Z", 40, 20);
  await select("rod");
  await fromMenu(45, 50, "Stretch…");
  await page.waitForSelector("#stretch-sheet[open]");
  await page.fill('#stretch-form input[name="by"]', "-20");
  await previewing();
  await page.click('#stretch-form button[type="submit"]');
  await page.waitForSelector("#stretch-sheet[open]", { state: "detached" });
  shown = await until(
    (shown) => boxOfPath(shown.objects.rod?.d ?? "M0 0").height === 40,
    "the rod 20 mm shorter",
  );

  // 3. A plate with a slot scaled to half, its slot as wide as the material.
  layer = await empty("Empty for scaling");
  await addPath(
    layer,
    "slotted",
    "Plate",
    "M0 0 H48.5 V30 H51.5 V0 H100 V60 H0 Z",
    20,
    20,
  );
  await select("slotted");
  await fromMenu(40, 60, "Scale Keeping the Slots…");
  await page.waitForSelector("#slots-sheet[open]");
  await page.fill('#slots-form input[name="scale"]', "50");
  await page.fill('#slots-form input[name="thickness"]', "3");
  await previewing();
  await page.click('#slots-form button[type="submit"]');
  await page.waitForSelector("#slots-sheet[open]", { state: "detached" });
  shown = await until(
    (shown) => boxOfPath(shown.objects.slotted?.d ?? "M0 0").width === 50,
    "the plate at half its size",
  );
  const slots = slotFeatures(shown.objects.slotted.d, 3);
  expect(
    slots.length === 1 && Math.abs(slots[0].width - 3) < 0.01,
    `The plate at half keeps its slots ${JSON.stringify(slots)}.`,
  );

  // 4. A box with a hinged lid from its sheet, a hinge from the +, and both assembled
  // in 3D: the parts come together in the view as the user watches.
  layer = await empty("Empty for assembling");
  await page.click('#tools [data-command="add"]');
  await page.waitForSelector("#add-menu:not([hidden])");
  await page.click('#add-menu [data-add="finger-box"]');
  await page.waitForSelector("#box-sheet[open]");
  await page.check('#box-form input[name="hinged"]');
  await page.click('#box-form button[type="submit"]');
  await page.waitForSelector("#box-sheet[open]", { state: "detached" });
  shown = await until(
    (shown) => groupNamed(shown, "Box 1")?.box?.hinged === true,
    "the box with a hinged lid",
  );
  await page.click('#tools [data-command="add"]');
  await page.waitForSelector("#add-menu:not([hidden])");
  await page.click('#add-menu [data-add="mechanism"]');
  await page.waitForSelector("#mechanism-sheet[open]");
  await page.click('#mechanism-form button[type="submit"]');
  await page.waitForSelector("#mechanism-sheet[open]", { state: "detached" });
  await until(
    (shown) => groupNamed(shown, "Hinge 1")?.mechanism?.kind === "pin-hinge",
    "the pin hinge of the sheet",
  );
  // The 3D view first, its parts flat, whose button assembles them by their joints.
  await command("model3d");
  await page.waitForSelector("#model-sheet[open]");
  const webgl = await page.evaluate(() =>
    Boolean(document.createElement("canvas").getContext("webgl2")),
  );
  if (webgl) {
    await page.waitForSelector("#model-sheet [data-assemble]", {
      timeout: 20_000,
    });
    await page.evaluate(() => {
      globalThis.mostApart = 0;
    });
    await page.click("#model-sheet [data-assemble]");
    await page.waitForFunction(
      () => {
        const state = document
          .querySelector("#model-sheet .model3d-stage")
          ?.model3d?.state();
        if (!state) {
          return false;
        }
        globalThis.mostApart = Math.max(globalThis.mostApart, state.apart);
        return globalThis.mostApart > 0.5 && state.apart === 0;
      },
      null,
      { timeout: 20_000, polling: "raf" },
    );
    const together = await page.evaluate(() => ({
      parts: document.querySelector("#model-sheet .model3d-stage").dataset
        .parts,
      flat: document.querySelector("#model-sheet [data-assemble]") !== null,
      sliders: [...document.querySelectorAll("#model-sheet [data-joint]")].map(
        (each) => each.dataset.joint,
      ),
    }));
    expect(
      !together.flat && together.sliders.includes("Hinge 1 lid"),
      `Assembled, the view shows ${JSON.stringify(together)}.`,
    );
  } else {
    console.log("3D view: this system has no WebGL; the window assembles.");
    await page.click('#model-sheet .sheet-buttons [type="submit"]');
    await page.waitForSelector("#model-sheet", { state: "hidden" });
    await command("assemble");
  }
  shown = await until(
    (shown) => shown.assembly?.joints?.["Hinge 1 lid"] !== undefined,
    "the assembly of the box and its hinge",
  );
  // Every part of the box and of the hinge has its place, a path of two parts both.
  const placed = new Set(
    Object.keys(shown.assembly.parts).map((id) => id.split(":")[0]),
  );
  const box = groupNamed(shown, "Box 1");
  const hinge = groupNamed(shown, "Hinge 1");
  const unplaced = [...membersOf(shown, box.id), ...membersOf(shown, hinge.id)]
    .filter((each) => each.process === "cut" && !placed.has(each.id))
    .map((each) => each.name);
  expect(
    placed.size > 6 && unplaced.length === 0,
    `The assembly leaves ${unplaced.join(", ")} without a place.`,
  );
  await page.evaluate(() => {
    const sheet = document.querySelector("#model-sheet");
    if (sheet.open) {
      sheet.close();
    }
  });
  // Undo takes the assembly back as one step; Assemble in 3D of the menu puts it back,
  // the view opening by itself.
  await page.evaluate(() => window.app.undo());
  await until((shown) => !shown.assembly?.joints, "the assembly undone");
  await command("assemble");
  await page.waitForSelector("#model-sheet[open]");
  await until(
    (shown) => shown.assembly?.joints?.["Hinge 1 lid"] !== undefined,
    "the assembly of the menu",
  );
  await page.click('#model-sheet .sheet-buttons [type="submit"]');
  await page.waitForSelector("#model-sheet", { state: "hidden" });

  // The chat does each of it by its tools, with the same refusals.
  const client = await mcpClient(page, "e2e-generators");
  if (client) {
    const call = (name, input) => callTool(client, name, input);
    try {
      await empty("Empty for the chat's generators");
      const box = await call("add_finger_box", {
        width: 100,
        depth: 70,
        height: 60,
        thickness: 3,
        hinged: true,
        name: "Chest",
      });
      const hinge = await call("add_mechanism", {
        kind: "pin-hinge",
        thickness: 3,
        x: 10,
        y: 220,
      });
      const latch = await call("add_mechanism", {
        kind: "latch",
        thickness: 3,
        x: 400,
        y: 220,
      });
      // The kits by their names, which go on counting after those of the window.
      const named = await read();
      const hingeName = named.groups[hinge.group].name;
      const latchName = named.groups[latch.group].name;
      expect(
        box.panels.length === 6 &&
          hinge.fits.every((fit) => fit.verdict !== "tight") &&
          hinge.web > 0 &&
          latch.parts.length > 0,
        `add_mechanism answered ${JSON.stringify({ hinge, latch }).slice(0, 400)}.`,
      );
      const thin = await client.callTool({
        name: "add_mechanism",
        arguments: { kind: "latch", thickness: 3, clearance: 0 },
      });
      expect(
        thin.isError && /more play/.test(thin.content[0].text),
        `add_mechanism took a latch without play: ${JSON.stringify(thin)}.`,
      );
      const changed = await call("update_mechanism", {
        group: hinge.group,
        knuckles: 5,
      });
      expect(
        changed.parts.length > hinge.parts.length,
        `update_mechanism answered ${JSON.stringify(changed).slice(0, 300)}.`,
      );
      const assembled = await call("assemble_parts", {
        title: "The chest assembled",
      });
      const on = Object.fromEntries(
        assembled.groups.map((group) => [group.name, group.on ?? null]),
      );
      expect(
        on[hingeName] === "Chest" &&
          on[latchName] === "Chest" &&
          assembled.wrong.length === 0 &&
          assembled.loose.length === 0 &&
          assembled.moves.length === 0 &&
          assembled.joints.includes(`${hingeName} lid`) &&
          assembled.model.assembled === true,
        `assemble_parts answered ${JSON.stringify(assembled).slice(0, 600)}.`,
      );
      // The view of the chat opens from its entry, as offer_3d_view's does.
      await page.click('[data-panel="chat"]');
      await page
        .locator("#messages .model3d-entry")
        .last()
        .waitFor({ timeout: 10_000 });
      const apart = await call("assemble_parts", {
        on: [{ kit: latchName, box: null }],
      });
      expect(
        apart.groups.find((group) => group.name === latchName)?.on ===
          undefined,
        `assemble_parts kept the latch on the chest: ${JSON.stringify(apart.groups)}.`,
      );
      // A living hinge for the bend of a panel, by the chat.
      const panel = await call("add_shape", {
        kind: "rect",
        x: 300,
        y: 20,
        width: 120,
        height: 60,
      });
      const bent = await call("add_living_hinge", {
        id: panel.id,
        radius: 20,
        angle: 90,
        thickness: 3,
      });
      expect(
        bent.length > 30 && bent.id,
        `add_living_hinge answered ${JSON.stringify(bent).slice(0, 300)}.`,
      );
      // The stakes of a cake topper 15 mm shorter, its numbers following.
      const topper = await call("add_cake_topper", { text: "Ida", stakes: 2 });
      const before = (await read()).groups[topper.group].topper.stakeLength;
      const stretched = await call("stretch_path", {
        id: topper.path,
        by: -15,
      });
      expect(
        stretched.topper?.stakeLength === before - 15,
        `stretch_path answered ${JSON.stringify(stretched)} for stakes of ${before} mm.`,
      );
      // The chest at 80 %, its fingers as long as the material is thick.
      const scaled = await call("scale_keeping_slots", {
        ids: box.panels,
        scale: 0.8,
      });
      expect(
        scaled.thickness === 3 && scaled.tabs > 0,
        `scale_keeping_slots answered ${JSON.stringify(scaled).slice(0, 300)}.`,
      );
    } finally {
      await client.close();
    }
  }
  await empty("Empty after the generators");
  console.log(`The generators walked in ${Date.now() - started} ms.`);
}
