// The design in 3D in the walk: the model, the crystal, and SolidCraft, for which a
// stand-in answers. test/e2e.mjs walks them.

import {
  chmodSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  callTool,
  coloursAt,
  expect,
  mcpClient,
  menuCommand,
  pairPhone,
  unpairPhone,
} from "./e2e-help.mjs";
import { lookSteps } from "./e2e-look.mjs";
import { stillsSteps } from "./e2e-stills.mjs";
import { removeFolder } from "./remove-folder.mjs";

/**
 * A block of K9 crystal in the window: the chat makes the artboard its front, puts a
 * ring into it as a body, and shows it in 3D, where the sheet says the size of the
 * block and its points, a drag turns it freely, a double click brings back its view and
 * an arrow key turns it; the file for xTool Studio holds the points. Without WebGL the
 * sheet shows no view and says why, and keeps the facts and the export.
 */
export async function crystalSteps(page) {
  const client = await mcpClient(page, "e2e-crystal");
  if (!client) {
    return;
  }
  const call = (name, input) => callTool(client, name, input);
  const before = await page.evaluate(() => window.app.document());
  try {
    await page.evaluate(async () => {
      const shown = await window.app.document();
      return window.app.edit(
        "Empty for the crystal",
        Object.keys(shown.objects).map((id) => ({ type: "remove-object", id })),
      );
    });
    const set = await call("set_crystal", { block: "rectangle-50x80" });
    expect(
      set.block.width === 50 &&
        set.block.height === 80 &&
        set.block.depth === 50,
      `set_crystal made ${JSON.stringify(set.block)}.`,
    );
    const ring = await call("add_shape", {
      kind: "ellipse",
      x: 25,
      y: 40,
      radiusX: 10,
      radiusY: 10,
    });
    const placed = await call("place_in_crystal", {
      ids: [ring.id],
      form: "solid",
      fill: "shell",
    });
    expect(
      placed.objects?.[0]?.form === "solid",
      `place_in_crystal answered ${JSON.stringify(placed).slice(0, 300)}.`,
    );
    await call("show_crystal", { view: "angle" });
    const stage = "#crystal-sheet .crystal3d-stage";
    await page.waitForSelector("#crystal-sheet[open] .crystal3d-facts", {
      timeout: 30_000,
    });
    const facts = await page.textContent("#crystal-sheet .crystal3d-facts");
    expect(
      /50 × 80 × 50 mm/.test(facts) &&
        /[1-9][\d.,]* (points|Punkte)/.test(facts),
      `The sheet of the crystal says ${facts}.`,
    );
    // A system without WebGL, as a server of the CI without a graphics card, shows no
    // view, says why, and keeps the facts and the export, which need none.
    const webgl = await page.evaluate(() =>
      Boolean(document.createElement("canvas").getContext("webgl2")),
    );
    if (!webgl) {
      const sheet = await page.evaluate(() => {
        const at = document.querySelector("#crystal-sheet");
        return {
          note: at.querySelector(".crystal3d-note")?.textContent ?? "",
          views: at.querySelectorAll(".crystal3d-view").length,
          canvas: at.querySelectorAll("canvas").length,
          stage: at.querySelector(".crystal3d-stage").hidden,
          export: Boolean(at.querySelector("[data-crystal-export]")),
        };
      });
      expect(
        /WebGL/.test(sheet.note) &&
          sheet.views === 0 &&
          sheet.canvas === 0 &&
          sheet.stage &&
          sheet.export,
        `The sheet of the crystal without WebGL shows ${JSON.stringify(sheet)}.`,
      );
      const file = await call("export_crystal", {});
      expect(
        file.points > 0 && /Keep size/.test(file.place),
        `export_crystal answered ${JSON.stringify(file).slice(0, 300)}.`,
      );
      console.log("Crystal: this system has no WebGL, and the sheet says so.");
      await page.click("#crystal-sheet .sheet-buttons button");
      await page.waitForSelector("#crystal-sheet", { state: "hidden" });
      return;
    }
    const chosen = () =>
      page.locator("#crystal-sheet .crystal3d-view.chosen").count();
    expect((await chosen()) === 1, "The sheet shows the crystal from a view.");
    // A drag turns it freely, and no view is chosen any more.
    const box = await page.locator(stage).boundingBox();
    const middle = [box.x + box.width / 2, box.y + box.height / 2];
    const shot = () => page.locator(stage).screenshot();
    const first = await shot();
    await page.mouse.move(middle[0], middle[1] - 60);
    await page.mouse.down();
    await page.mouse.move(middle[0] + 80, middle[1] + 90, { steps: 12 });
    await page.mouse.up();
    await page.waitForTimeout(200);
    const turned = await shot();
    expect(
      !first.equals(turned) && (await chosen()) === 0,
      "A drag turns the crystal freely.",
    );
    // A double click brings its view back; an arrow key turns it by 15°.
    await page.mouse.dblclick(middle[0], middle[1]);
    await page.waitForTimeout(200);
    expect((await chosen()) === 1, "A double click brings back the view.");
    await page.locator(`${stage} canvas`).focus();
    await page.keyboard.press("ArrowLeft");
    await page.waitForTimeout(200);
    expect(!(await shot()).equals(first), "An arrow key turns the crystal.");
    // A view chosen by the keyboard keeps it, also where a change draws the buttons anew.
    const held = () =>
      page.evaluate(() => [
        document.activeElement?.dataset.crystalView,
        document.activeElement?.getAttribute("aria-pressed"),
      ]);
    await page.focus('#crystal-sheet [data-crystal-view="side"]');
    await page.keyboard.press("Enter");
    const pressed = await held();
    await call("set_crystal", { pitch: 0.5 });
    await page.waitForFunction(
      (was) =>
        document.querySelector("#crystal-sheet .crystal3d-facts")
          ?.textContent !== was,
      facts,
      { timeout: 30_000 },
    );
    const kept = await held();
    expect(
      pressed.join() === "side,true" && kept.join() === "side,true",
      `The keyboard on the view of the side came to ${pressed}, and after a change to ${kept}.`,
    );
    // The file for xTool Studio holds the points that the sheet shows.
    const file = await call("export_crystal", {});
    expect(
      file.points > 0 && /Keep size/.test(file.place),
      `export_crystal answered ${JSON.stringify(file).slice(0, 300)}.`,
    );
    await page.click("#crystal-sheet .sheet-buttons button");
    await page.waitForSelector("#crystal-sheet", { state: "hidden" });
  } finally {
    await page.evaluate(async (artboard) => {
      const shown = await window.app.document();
      return window.app.edit("Back from the crystal", [
        ...Object.keys(shown.objects).map((id) => ({
          type: "remove-object",
          id,
        })),
        { type: "set-artboard", artboard },
      ]);
    }, before.artboard);
    await client.close();
  }
}

/**
 * The 3D view of Promptline itself, without SolidCraft, as a user turns a box: an agent
 * draws five boxes of six panels, 30 parts, a mark engraved on the first lid, places
 * them with hinged lids and offers the model in the chat. In the window its entry opens
 * the view: the engraving shows on top of the lid, where its plate has it, not mirrored;
 * a drag turns, the wheel zooms, Reset brings the view back, the slider takes the parts
 * apart with the engraving on its lid, and the lid's slider opens it, its back to the
 * front, its engraving to the back. On a phone of 375 × 812 the entry opens the same
 * model, its code loaded only then; a finger turns, two zoom, the slider takes it apart.
 * Both measure how fast it turns, the phone also with a CPU four times as slow.
 */
export async function model3dSteps(page, app) {
  const client = await mcpClient(page, "e2e-3d");
  if (!client) {
    return;
  }
  const call = (name, input) => callTool(client, name, input);
  const layers = [];
  try {
    await page.evaluate(async () => {
      const shown = await window.app.document();
      return window.app.edit(
        "Empty for 3D",
        Object.keys(shown.objects).map((id) => ({ type: "remove-object", id })),
      );
    });
    await call("place_parts", { clear: true });
    const cut = await call("add_layer", { name: "3D cut", process: "cut" });
    const engrave = await call("add_layer", {
      name: "3D engrave",
      process: "engrave-raster",
    });
    layers.push(cut.id, engrave.id);
    // Five boxes of six panels each, 30 parts, as a typical box of many parts.
    const boxes = [];
    for (let at = 0; at < 5; at += 1) {
      boxes.push(
        await call("add_finger_box", {
          width: 40,
          depth: 30,
          height: 25,
          thickness: 3,
          lid: true,
          outer: true,
          x: 10,
          y: 10 + at * 40,
          name: `3D box ${at + 1}`,
          layer: cut.id,
        }),
      );
    }
    const listed = await call("list_parts", {});
    const partOf = (panel) =>
      listed.parts.find((part) => part.id.split(":")[0] === panel);
    expect(
      listed.parts.length === 30 &&
        boxes.every((box) => box.panels.every((panel) => partOf(panel))),
      `The boxes make ${listed.parts.length} parts.`,
    );
    const [bottom0, front0] = boxes[0].panels.map(partOf);
    const [W, D, H] = [bottom0.width, bottom0.height, front0.height];
    const GAP = 20;
    const parts = [];
    const joints = [];
    boxes.forEach((box, at) => {
      const [bottom, front, back, left, right, lid] = box.panels.map(partOf);
      const x0 = at * (W + GAP);
      parts.push(
        { id: bottom.id, at: [x0, 0, 0], facing: "down" },
        { id: front.id, at: [x0, 0, H], facing: "front" },
        { id: back.id, at: [x0 + W, D, H], facing: "back" },
        { id: left.id, at: [x0, D, H], facing: "left" },
        { id: right.id, at: [x0 + W, 0, H], facing: "right" },
        { id: lid.id, at: [x0, D, H], facing: "up" },
      );
      joints.push({
        name: `Lid ${at + 1}`,
        kind: "hinge",
        part: lid.id,
        from: [x0 + W, D, H],
        to: [x0, D, H],
        min: 0,
        max: 110,
      });
    });
    // A mark engraved at the back left of the first lid, as its plate shows it.
    const lid = partOf(boxes[0].panels[5]);
    await call("add_shape", {
      kind: "rect",
      x: lid.x + lid.width * 0.1,
      y: lid.y + lid.height * 0.1,
      width: lid.width * 0.3,
      height: lid.height * 0.3,
      fill: "#000000",
      stroke: "#000000",
      strokeWidth: 0,
      layer: engrave.id,
    });
    // A blue picture engraved on the second lid, which the view takes from the document
    // in the window and from the phone's server by its key, not from the model.
    const lid2 = partOf(boxes[1].panels[5]);
    const pictured = await page.evaluate(
      async ({ layer, x, y, width, height }) => {
        const canvas = document.createElement("canvas");
        canvas.width = 64;
        canvas.height = 64;
        const context = canvas.getContext("2d");
        context.fillStyle = "#1030e0";
        context.fillRect(0, 0, 64, 64);
        return window.app.edit("A blue picture on the second lid", [
          {
            type: "add-object",
            layer,
            index: 0,
            object: {
              id: "lid-picture",
              kind: "image",
              name: "Blue",
              transform: [1, 0, 0, 1, x, y],
              style: { fill: null, stroke: null, strokeWidth: 0 },
              process: null,
              width,
              height,
              src: canvas.toDataURL("image/png"),
            },
          },
        ]);
      },
      {
        layer: engrave.id,
        x: lid2.x + lid2.width * 0.2,
        y: lid2.y + lid2.height * 0.2,
        width: lid2.width * 0.6,
        height: lid2.height * 0.6,
      },
    );
    expect(
      !pictured,
      `The picture on the second lid was refused: ${pictured}.`,
    );
    await call("place_parts", { parts, thickness: 3 });
    await call("set_joints", { joints });
    const offered = await call("offer_3d_view", { title: "Five boxes" });
    expect(
      offered.offered === "Five boxes" &&
        offered.parts === 30 &&
        offered.assembled === true &&
        offered.joints.length === 5 &&
        offered.marked.some(
          (mark) => mark.face === "laser side" && mark.facing === "up",
        ),
      `offer_3d_view answered ${JSON.stringify(offered).slice(0, 400)}.`,
    );
    // The engraving in the world: at its middle, and where a mirror would put it.
    const mark = [W * 0.25, D - lid.height * 0.25, H];
    const mirror = [W * 0.75, D - lid.height * 0.25, H];
    const dark = ([r, g, b]) => r + g + b < 200;
    const wood = ([r, , b]) => r > 140 && r > b + 30;
    // The middle of the picture on the second lid, which lies as the first does.
    const picture = [W + GAP + lid2.width * 0.5, D - lid2.height * 0.5, H];
    // Blue as it is in the document, the laser burns it brown.
    const burnt = ([r, g, b]) => r > b + 30 && r > g && r + g + b < 330;
    // The middle of the third lid, plain wood, which the view draws with the other plain
    // parts in one batch.
    const plainLid = [
      2 * (W + GAP) + lid2.width * 0.5,
      D - lid2.height * 0.5,
      H,
    ];

    // The window: the entry of the chat opens the view.
    await page.click('[data-panel="chat"]');
    const entry = page.locator("#messages .model3d-entry").last();
    await entry.waitFor({ timeout: 10_000 });
    await entry.locator(".model3d-open").click();
    // A system without WebGL, as a server of the CI without a graphics card, says why.
    const webgl = await page.evaluate(() =>
      Boolean(document.createElement("canvas").getContext("webgl2")),
    );
    // The pictures of a guide, which the window draws itself, with shadows.
    await stillsSteps(page, { client, expect, webgl });
    if (!webgl) {
      await page.waitForFunction(
        () =>
          /WebGL/.test(
            document.querySelector("#model-sheet .model3d-note")?.textContent ??
              "",
          ),
        null,
        { timeout: 20_000 },
      );
      console.log("3D view: this system has no WebGL, and the view says so.");
      await page.click('#model-sheet .sheet-buttons [type="submit"]');
      await page.waitForSelector("#model-sheet", { state: "hidden" });
      return;
    }
    const sheet = "#model-sheet .model3d-stage";
    const ready = (target, selector) =>
      target.waitForFunction(
        (selector) => {
          const stage = document.querySelector(selector);
          const state = stage?.model3d?.state();
          return (
            stage?.dataset.parts === "30" &&
            state?.loading === 0 &&
            state.pictures > 0 &&
            state.frames > 0
          );
        },
        selector,
        { timeout: 20_000 },
      );
    await ready(page, sheet);
    const frame = (target) =>
      target.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve)),
          ),
      );
    await frame(page);

    const state = (target, selector) =>
      target.evaluate(
        (s) => document.querySelector(s).model3d.state(),
        selector,
      );
    /** The colours of the view at points of the world. */
    const sample = async (target, selector, points) => {
      await frame(target);
      const element = target.locator(selector);
      const box = await element.boundingBox();
      const png = (await element.screenshot()).toString("base64");
      const at = await target.evaluate(
        ({ selector, points }) =>
          points.map((point) =>
            document.querySelector(selector).model3d.project(point),
          ),
        { selector, points },
      );
      return coloursAt(
        target,
        png,
        at.map(([x, y]) => [x / box.width, y / box.height]),
      );
    };
    const [onMark, onMirror, onPicture, onPlain] = await sample(page, sheet, [
      mark,
      mirror,
      picture,
      plainLid,
    ]);
    expect(
      dark(onMark) && wood(onMirror),
      `The engraving shows on top of the first lid, not mirrored: ${onMark} at it, ${onMirror} across.`,
    );
    expect(
      burnt(onPicture),
      `The picture on the second lid shows ${onPicture} in the window.`,
    );
    expect(
      wood(onPlain) && Math.abs(onPlain[0] - onMirror[0]) < 30,
      `The plain third lid shows ${onPlain}, the wood of the first ${onMirror}.`,
    );
    await lookSteps(page, {
      expect,
      sample: (points) => sample(page, sheet, points),
      places: [mark, plainLid],
    });
    // A drag turns the model, the wheel zooms, Reset brings the view back.
    const first = await state(page, sheet);
    const stage = await page.locator(sheet).boundingBox();
    const [cx, cy] = [stage.x + stage.width / 2, stage.y + stage.height / 2];
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    for (let step = 1; step <= 10; step += 1) {
      await page.mouse.move(cx + step * 10, cy + step * 2);
    }
    await page.mouse.up();
    await page.mouse.wheel(0, -300);
    await frame(page);
    const turned = await state(page, sheet);
    expect(
      Math.abs(turned.yaw - first.yaw - 100 * 0.008) < 0.02 &&
        Math.abs(turned.pitch - first.pitch - 20 * 0.008) < 0.02 &&
        turned.distance < first.distance,
      `A drag and the wheel left the view at ${JSON.stringify(turned)}, from ${JSON.stringify(first)}.`,
    );
    await page.click("#model-sheet [data-reset]");
    await page.waitForFunction(
      ({ selector, yaw, distance }) => {
        const now = document.querySelector(selector).model3d.state();
        return (
          Math.abs(now.yaw - yaw) < 1e-6 &&
          Math.abs(now.distance - distance) < 1e-6
        );
      },
      { selector: sheet, yaw: first.yaw, distance: first.distance },
      { timeout: 5_000 },
    );
    // Straight from above by its button, which shows the engraving of the lid, then
    // turned and nearer by the keys.
    await page.click('#model-sheet [data-view="top"]');
    const [fromAbove] = await sample(page, sheet, [mark]);
    const above = await state(page, sheet);
    await page.focus(`${sheet} canvas`);
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("+");
    await frame(page);
    const keyed = await state(page, sheet);
    expect(
      dark(fromAbove) &&
        above.pitch > 1.5 &&
        Math.abs(keyed.yaw - above.yaw - Math.PI / 12) < 1e-6 &&
        Math.abs(keyed.distance * 1.2 - above.distance) < 1e-6,
      `From above, the lid shows ${fromAbove}, at ${JSON.stringify(above)}, and after the keys the view is at ${JSON.stringify(keyed)}.`,
    );
    // The graphics card started again: the view draws itself anew without a turn.
    const again = await page.evaluate(async (selector) => {
      const stage = document.querySelector(selector);
      const canvas = stage.querySelector("canvas");
      const lose = canvas
        .getContext("webgl2")
        .getExtension("WEBGL_lose_context");
      const { frames } = stage.model3d.state();
      const back = new Promise((resolve) => {
        canvas.addEventListener("webglcontextrestored", resolve, {
          once: true,
        });
      });
      lose.loseContext();
      await new Promise((resolve) => setTimeout(resolve, 100));
      lose.restoreContext();
      await back;
      await new Promise((resolve) => requestAnimationFrame(resolve));
      await new Promise((resolve) => requestAnimationFrame(resolve));
      return stage.model3d.state().frames - frames;
    }, sheet);
    expect(again > 0, "The 3D view stayed empty once its context came back.");
    await page.click("#model-sheet [data-reset]");
    await frame(page);
    // The slider takes the model apart, every part of each box the way it comes off: the
    // lid goes up, its engraving on it.
    const slide = (target, selector, value) =>
      target.evaluate(
        ({ selector, value }) => {
          const input = document.querySelector(selector);
          input.value = String(value);
          input.dispatchEvent(new Event("input", { bubbles: true }));
          return input.parentElement.querySelector("output")?.textContent ?? "";
        },
        { selector, value },
      );
    await slide(page, "#model-sheet [data-apart]", 100);
    const apartMark = [
      mark[0],
      mark[1],
      mark[2] + (Math.max(W, D, H) / 2) * 1.2,
    ];
    const [apartOn] = await sample(page, sheet, [apartMark]);
    const apartState = await state(page, sheet);
    expect(
      apartState.apart === 1 && dark(apartOn),
      `Taken apart, the lid shows ${apartOn} where its engraving went.`,
    );
    expect(
      apartState.drawn === 30 && apartState.moved === apartState.drawn,
      `Taken apart, ${apartState.moved} of the ${apartState.drawn} parts moved.`,
    );
    await slide(page, "#model-sheet [data-apart]", 0);
    // The lid opens by its joint: from the front, its back shows, without the engraving;
    // turned round, the engraving shows on its laser side.
    const said = await slide(page, '#model-sheet [data-joint="Lid 1"]', 90);
    const opened = [W * 0.25, D, H + lid.height * 0.25];
    const [fromFront] = await sample(page, sheet, [opened]);
    const turnStart = await state(page, sheet);
    await page.mouse.move(cx - 200, cy);
    await page.mouse.down();
    for (let step = 1; step <= 20; step += 1) {
      await page.mouse.move(cx - 200 + step * (Math.PI / 0.008 / 20), cy);
    }
    await page.mouse.up();
    const [fromBack] = await sample(page, sheet, [opened]);
    const turnedRound = await state(page, sheet);
    expect(
      said === "90°" &&
        wood(fromFront) &&
        dark(fromBack) &&
        Math.abs(turnedRound.yaw - turnStart.yaw - Math.PI) < 0.02,
      `The open lid shows ${fromFront} from the front and ${fromBack} from the back (${said}).`,
    );
    // How fast it turns, for the log: a turn at each frame for half a second.
    const speed = (target, selector, touch) =>
      target.evaluate(
        async ({ selector, touch }) => {
          const stage = document.querySelector(selector);
          const canvas = stage.querySelector("canvas");
          const box = canvas.getBoundingClientRect();
          const pointerType = touch ? "touch" : "mouse";
          const before = stage.model3d.state();
          const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
          canvas.dispatchEvent(
            new PointerEvent("pointerdown", {
              pointerId: 71,
              pointerType,
              button: 0,
              clientX: x,
              clientY: y,
              bubbles: true,
            }),
          );
          const started = performance.now();
          let ticks = 0;
          await new Promise((resolve) => {
            const tick = (now) => {
              ticks += 1;
              canvas.dispatchEvent(
                new PointerEvent("pointermove", {
                  pointerId: 71,
                  pointerType,
                  clientX: x + Math.sin(ticks / 10) * 100,
                  clientY: y,
                  bubbles: true,
                }),
              );
              if (now - started < 500) {
                requestAnimationFrame(tick);
              } else {
                resolve();
              }
            };
            requestAnimationFrame(tick);
          });
          canvas.dispatchEvent(
            new PointerEvent("pointerup", {
              pointerId: 71,
              pointerType,
              bubbles: true,
            }),
          );
          const after = stage.model3d.state();
          const seconds = (performance.now() - started) / 1000;
          const frames = after.frames - before.frames;
          return {
            fps: Math.round((frames / seconds) * 10) / 10,
            ticks: Math.round((ticks / seconds) * 10) / 10,
            drawMs:
              Math.round(((after.drawMs - before.drawMs) / frames) * 100) / 100,
            width: Math.round(box.width),
            height: Math.round(box.height),
            ratio: window.devicePixelRatio,
          };
        },
        { selector, touch },
      );
    const windowSpeed = await speed(page, sheet, false);
    console.log(`3D view in the window: ${JSON.stringify(windowSpeed)}`);
    expect(windowSpeed.fps > 0, "The window drew no frame while turning.");
    // The five boxes are the same: a worker beside the page makes the shape of each of
    // their panels once, and the view draws every copy with it.
    const shaped = await state(page, sheet);
    expect(
      shaped.offPage &&
        shaped.meshes > 0 &&
        shaped.meshes <= 12 &&
        shaped.shown === 30,
      `The view made ${shaped.meshes} shapes for 30 parts, off the page: ${shaped.offPage}, and shows ${shaped.shown}.`,
    );
    /** Waits for the view to show the design after an edit, and how long it took. */
    const changed = async (edit) => {
      const before = await state(page, sheet);
      const started = Date.now();
      await edit();
      await page.waitForFunction(
        ({ selector, builds }) => {
          const now = document.querySelector(selector).model3d.state();
          return now.builds > builds && now.loading === 0;
        },
        { selector: sheet, builds: before.builds },
        { timeout: 20_000 },
      );
      await frame(page);
      return {
        before,
        after: await state(page, sheet),
        ms: Date.now() - started,
      };
    };
    // The camera back where it started, which shows the lids from above.
    await page.click("#model-sheet [data-reset]");
    await page.waitForFunction(
      ({ selector, yaw }) =>
        Math.abs(document.querySelector(selector).model3d.state().yaw - yaw) <
        1e-6,
      { selector: sheet, yaw: first.yaw },
      { timeout: 5_000 },
    );
    // A change of one part makes its shape alone again: the bottom of the third box drawn
    // smaller on its plate, all else as it was.
    const smaller = boxes[2].panels[0];
    const reshaped = await changed(() =>
      page.evaluate(async (id) => {
        const shown = await window.app.document();
        const [a, b, c, d, e, f] = shown.objects[id].transform;
        return window.app.edit("A smaller bottom", [
          {
            type: "update-object",
            id,
            patch: { transform: [a * 0.9, b, c, d * 0.9, e, f] },
          },
        ]);
      }, smaller),
    );
    console.log(`3D view after a change of one part: ${reshaped.ms} ms`);
    expect(
      reshaped.after.meshes === reshaped.before.meshes + 1 &&
        reshaped.after.shown === 30,
      `A change of one part made ${reshaped.after.meshes - reshaped.before.meshes} shapes again, and the view shows ${reshaped.after.shown} parts.`,
    );
    // A part placed elsewhere keeps its shape and only moves: the plain third lid, lifted.
    const lifted = await changed(() =>
      call("place_parts", {
        parts: [
          {
            id: partOf(boxes[2].panels[5]).id,
            at: [2 * (W + GAP), D, H + 30],
            facing: "up",
          },
        ],
      }),
    );
    const [onLifted] = await sample(page, sheet, [
      [plainLid[0], plainLid[1], H + 30],
    ]);
    expect(
      lifted.after.meshes === lifted.before.meshes &&
        lifted.after.shown === 30 &&
        wood(onLifted),
      `The lid placed elsewhere made ${lifted.after.meshes - lifted.before.meshes} shapes again and shows ${onLifted} where it went.`,
    );
    // Back as it was, the bottom takes the shape of the others again, made already.
    await changed(() => page.evaluate(() => window.app.undo()));
    const undone = await changed(() => page.evaluate(() => window.app.undo()));
    expect(
      undone.after.meshes === undone.before.meshes && undone.after.shown === 30,
      `Undone, the view made ${undone.after.meshes - undone.before.meshes} shapes again and shows ${undone.after.shown} parts.`,
    );
    await page.click('#model-sheet .sheet-buttons [type="submit"]');
    await page.waitForSelector("#model-sheet", { state: "hidden" });
    // The view goes as the sheet's close event comes, a moment after it hides.
    await page.waitForFunction(
      () =>
        document.querySelector("#model-sheet .model3d-stage").model3d ===
        undefined,
      null,
      { timeout: 5_000 },
    );

    // The phone, as large as a phone: the entry opens the same model, one finger turns
    // it, two zoom, the slider takes it apart; and it turns fast with a phone's CPU.
    const phone = await pairPhone(page, app, { width: 375, height: 812 });
    if (phone) {
      try {
        const phoneEntry = phone.locator("#messages .model3d-entry").last();
        await phoneEntry.waitFor({ timeout: 10_000 });
        const scriptBefore = await phone.evaluate(() =>
          performance
            .getEntriesByType("resource")
            .some((entry) => entry.name.includes("/model3d.js")),
        );
        await phoneEntry.locator(".model3d-open").click();
        const phoneStage = "#model3d .model3d-stage";
        await ready(phone, phoneStage);
        const phoneOpened = await state(phone, phoneStage);
        expect(
          phoneOpened.offPage && phoneOpened.meshes <= 12,
          `On the phone the view made ${phoneOpened.meshes} shapes, off the page: ${phoneOpened.offPage}.`,
        );
        const scriptAfter = await phone.evaluate(() =>
          performance
            .getEntriesByType("resource")
            .some((entry) => entry.name.includes("/model3d.js")),
        );
        expect(
          !scriptBefore && scriptAfter,
          `The phone loaded the 3D code ${scriptBefore ? "before" : "not even after"} it opened.`,
        );
        const [phoneMark, phoneMirror, phonePicture] = await sample(
          phone,
          phoneStage,
          [mark, mirror, picture],
        );
        expect(
          dark(phoneMark) && wood(phoneMirror),
          `On the phone the engraving shows ${phoneMark}, across ${phoneMirror}.`,
        );
        expect(
          burnt(phonePicture),
          `On the phone the picture on the second lid shows ${phonePicture}.`,
        );
        const touches = (moves) =>
          phone.evaluate(
            ({ selector, moves }) => {
              const canvas = document.querySelector(`${selector} canvas`);
              const box = canvas.getBoundingClientRect();
              for (const [type, id, x, y] of moves) {
                canvas.dispatchEvent(
                  new PointerEvent(type, {
                    pointerId: id,
                    pointerType: "touch",
                    clientX: box.x + x,
                    clientY: box.y + y,
                    bubbles: true,
                  }),
                );
              }
            },
            { selector: phoneStage, moves },
          );
        const phoneFirst = await state(phone, phoneStage);
        await touches([
          ["pointerdown", 1, 100, 150],
          ["pointermove", 1, 130, 150],
          ["pointermove", 1, 160, 150],
          ["pointerup", 1, 160, 150],
        ]);
        await frame(phone);
        const phoneTurned = await state(phone, phoneStage);
        await touches([
          ["pointerdown", 1, 100, 200],
          ["pointerdown", 2, 200, 200],
          ["pointermove", 2, 300, 200],
          ["pointerup", 2, 300, 200],
          ["pointerup", 1, 100, 200],
        ]);
        await frame(phone);
        const phoneZoomed = await state(phone, phoneStage);
        await slide(phone, "#model3d [data-apart]", 100);
        await frame(phone);
        const phoneApart = await state(phone, phoneStage);
        expect(
          Math.abs(phoneTurned.yaw - phoneFirst.yaw - 60 * 0.008) < 0.02 &&
            Math.abs(phoneZoomed.distance / phoneTurned.distance - 0.5) <
              0.01 &&
            phoneApart.apart === 1,
          `On the phone a finger, two fingers and the slider left ${JSON.stringify({ phoneFirst, phoneTurned, phoneZoomed, phoneApart })}.`,
        );
        await slide(phone, "#model3d [data-apart]", 0);
        const phoneSpeed = await speed(phone, phoneStage, true);
        console.log(`3D view on the phone: ${JSON.stringify(phoneSpeed)}`);
        expect(phoneSpeed.fps > 0, "The phone drew no frame while turning.");
        // With the CPU four times as slow, as a phone of the middle class.
        let session = null;
        try {
          session = await phone.context().newCDPSession(phone);
          await session.send("Emulation.setCPUThrottlingRate", { rate: 4 });
          const slowSpeed = await speed(phone, phoneStage, true);
          console.log(
            `3D view on the phone, CPU 4× slower: ${JSON.stringify(slowSpeed)}`,
          );
        } catch (error) {
          console.log(
            `The CPU of the phone can't be slowed here: ${error.message}`,
          );
        } finally {
          await session
            ?.send("Emulation.setCPUThrottlingRate", { rate: 1 })
            .catch(() => {});
        }
        await phone.click("#model3d .model3d-close");
        await phone.waitForSelector("#model3d", { state: "hidden" });
      } finally {
        await unpairPhone(page, phone);
      }
    }
  } finally {
    await page.evaluate(() => {
      const sheet = document.querySelector("#model-sheet");
      if (sheet.open) {
        sheet.close();
      }
    });
    await call("place_parts", { clear: true }).catch(() => {});
    for (const id of layers) {
      await call("remove_layer", { id, objects: "delete" }).catch(() => {});
    }
    await client.close();
  }
}

/**
 * A build in SolidCraft again, of only what changed, as the chat and the window go, with
 * a stand-in for SolidCraft that serves its tools as SolidCraft's command line does and
 * notes each call: the chat builds a design of three parts in a project of its own, makes
 * one part wider and builds again, which builds that part alone in the tab of the last
 * build and keeps the two others as built; then the window builds from its menu after
 * another part grew, and says above the canvas what it built anew and what it kept. No
 * SolidCraft starts, and its port is never asked.
 */
export async function incrementalSolidcraftSteps(page, app) {
  const client = await mcpClient(page, "e2e-solidcraft");
  if (!client) {
    console.log(
      "The build in SolidCraft goes untested here: another Promptline holds the port of MCP.",
    );
    return;
  }
  const call = (name, input) => callTool(client, name, input);
  const folder = mkdtempSync(
    path.join(tmpdir(), "promptline-fake-solidcraft-"),
  );
  const log = path.join(folder, "calls.jsonl");
  const script = fileURLToPath(
    new URL("./fixtures/fake-solidcraft.mjs", import.meta.url),
  );
  // SolidCraft's MCP server gets none of the app's variables but a few, such as PATH:
  // the stand-in learns where its log goes from its own command.
  const standIn = path.join(
    folder,
    process.platform === "win32" ? "fake-solidcraft.cmd" : "fake-solidcraft",
  );
  writeFileSync(
    standIn,
    process.platform === "win32"
      ? `@set "PROMPTLINE_FAKE_SOLIDCRAFT_LOG=${log}"\r\n@node "${script}" %*\r\n`
      : `#!/bin/sh\nexport PROMPTLINE_FAKE_SOLIDCRAFT_LOG="${log}"\nexec node "${script}" "$@"\n`,
  );
  chmodSync(standIn, 0o755);
  /** The parts that the builds sent to SolidCraft, by their names, in order. */
  const partsSent = () =>
    existsSync(log)
      ? readFileSync(log, "utf8")
          .split("\n")
          .filter(Boolean)
          .map((line) => JSON.parse(line))
          .filter(
            (each) =>
              each.tool === "batch" && each.commands[0] === "component.create",
          )
          .map((each) => each.first?.name)
      : [];
  // The project of its own, saved where the test says, as the model goes beside it.
  await page.evaluate(() => window.app.project("new-tab"));
  const { active: tab } = await page.evaluate(() => window.app.tabs());
  const before = await app.evaluate(
    ({ dialog }, { program, project }) => {
      globalThis.solidcraftSaveKept = dialog.showSaveDialog;
      dialog.showSaveDialog = async () => ({
        canceled: false,
        filePath: project,
      });
      const was = process.env.PROMPTLINE_SOLIDCRAFT_STAND_IN ?? null;
      process.env.PROMPTLINE_SOLIDCRAFT_STAND_IN = program;
      return was;
    },
    { program: standIn, project: path.join(folder, "Incremental.promptline") },
  );
  try {
    const cut = await call("add_layer", {
      name: "SolidCraft cut",
      process: "cut",
    });
    await call("set_material", { material: "plywood-3" });
    for (const [at, name] of ["Side A", "Side B", "Side C"].entries()) {
      await call("add_shape", {
        kind: "rect",
        x: 10 + at * 60,
        y: 10,
        width: 50,
        height: 40,
        name,
        layer: cut.id,
      });
    }
    const first = await call("build_in_solidcraft", {});
    expect(
      first.parts === 3 &&
        first.rebuilt === 3 &&
        first.kept === 0 &&
        first.incremental === false &&
        first.problems?.length === 0 &&
        first.file?.endsWith("Incremental.sc"),
      `The first build in SolidCraft answered ${JSON.stringify(first).slice(0, 600)}.`,
    );
    expect(
      partsSent().length === 3,
      `The first build sent the parts ${JSON.stringify(partsSent())} to SolidCraft.`,
    );
    // One part wider: the build again builds it alone, in the tab of the last build.
    await call("update_object", { id: "Side B", width: 54 });
    const second = await call("build_in_solidcraft", {});
    expect(
      second.parts === 3 &&
        second.rebuilt === 1 &&
        second.kept === 2 &&
        second.incremental === true &&
        second.summary === "Rebuilt 1 part, kept 2 as built." &&
        second.problems?.length === 0,
      `The build again in SolidCraft answered ${JSON.stringify(second).slice(0, 600)}.`,
    );
    expect(
      JSON.stringify(partsSent()) ===
        JSON.stringify(["Side A", "Side B", "Side C", "Side B"]),
      `The build again sent the parts ${JSON.stringify(partsSent())} to SolidCraft, not Side B alone.`,
    );
    // The window, from its menu, after another part grew: it says what it did.
    await call("update_object", { id: "Side C", height: 44 });
    await menuCommand(app, "solidcraft");
    await page
      .waitForFunction(
        () => {
          const bar = document.querySelector("#solid-built");
          return (
            bar !== null &&
            !bar.hidden &&
            bar.textContent === "Rebuilt 1 part, kept 2 as built."
          );
        },
        null,
        { timeout: 15_000 },
      )
      .catch(async () => {
        const said = await page.evaluate(() => ({
          built: document.querySelector("#solid-built")?.textContent ?? null,
          alert: document.querySelector("#alert[open]")?.textContent ?? null,
        }));
        throw new Error(
          `After its build in SolidCraft the window says ${JSON.stringify(said)}.`,
        );
      });
    expect(
      JSON.stringify(partsSent().slice(4)) === JSON.stringify(["Side C"]),
      `The build of the window sent the parts ${JSON.stringify(partsSent())} to SolidCraft, not Side C alone.`,
    );
    expect(
      !(await page.evaluate(() => document.querySelector("#alert")?.open)),
      "The build of the window found the model different from the plates.",
    );
  } finally {
    await app.evaluate(({ dialog }, was) => {
      dialog.showSaveDialog = globalThis.solidcraftSaveKept;
      if (was === null) {
        delete process.env.PROMPTLINE_SOLIDCRAFT_STAND_IN;
      } else {
        process.env.PROMPTLINE_SOLIDCRAFT_STAND_IN = was;
      }
    }, before);
    await client.close();
    // The tab goes again, its changes since the build with it.
    await page.evaluate((id) => {
      void window.app.closeTab(id);
    }, tab);
    await page.waitForFunction(
      (id) =>
        !document.querySelector(`#doc-tabs [data-tab="${id}"]`) ||
        document.querySelector("#alert")?.open,
      tab,
      { timeout: 15_000 },
    );
    if (await page.evaluate(() => document.querySelector("#alert")?.open)) {
      await page.click('#alert button[data-answer="1"]');
    }
    await page.waitForFunction(
      (id) => !document.querySelector(`#doc-tabs [data-tab="${id}"]`),
      tab,
      { timeout: 15_000 },
    );
    try {
      await removeFolder(folder);
    } catch {
      // The stand-in runs on until the app ends, and its command may hold the folder.
    }
  }
}
