// The product pictures of what is sold beside the plates put together, and the page that
// a customer approves: the sheets of the window, their files, and the tools of the agent.
// test/e2e.mjs runs these steps with its own helpers. With PROMPTLINE_E2E_STILLS set to
// a folder, they leave pictures there.
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import opentype from "opentype.js";
import { removeFolder } from "./remove-folder.mjs";
import { hasWebgl } from "./webgl.mjs";

const IDENTITY = [1, 0, 0, 1, 0, 0];

const filled = (id, d, fill, process) => ({
  id,
  name: id,
  kind: "path",
  transform: IDENTITY,
  style: { fill, stroke: null, strokeWidth: 0 },
  process,
  d,
});

const cut = (id, d) => ({
  id,
  name: id,
  kind: "path",
  transform: IDENTITY,
  style: { fill: null, stroke: "#ff0000", strokeWidth: 0.2 },
  process: "cut",
  d,
});

/** Inter, whose outlines the step draws itself, as an agent's own text would have them. */
const inter = opentype.parse(
  new Uint8Array(
    readFileSync(
      new URL(
        "../node_modules/@fontsource/inter/files/inter-latin-600-normal.woff",
        import.meta.url,
      ),
    ),
  ).buffer,
);

/** A text around a middle on its line. */
const words = (id, text, x, y, size, fill) => ({
  id,
  name: id,
  kind: "text",
  text,
  fontFamily: "Inter",
  fontSize: size,
  d: inter.getPath(text, 0, 0, size).toPathData(2),
  transform: [1, 0, 0, 1, x - inter.getAdvanceWidth(text, size) / 2, y],
  style: { fill, stroke: null, strokeWidth: 0 },
  process: "engrave-raster",
});

const circle = (x, y, r) =>
  `M${x - r} ${y}A${r} ${r} 0 1 1 ${x + r} ${y}A${r} ${r} 0 1 1 ${x - r} ${y}Z`;

/** A heart around its middle. */
const heart = (x, y, s) =>
  `M${x} ${y + s * 0.9}C${x - s * 1.5} ${y - s * 0.1} ${x - s * 0.9} ${y - s} ${x} ${y - s * 0.35}C${x + s * 0.9} ${y - s} ${x + s * 1.5} ${y - s * 0.1} ${x} ${y + s * 0.9}Z`;

/** The crescent of a night light. */
const moon = "M112 40A34 34 0 1 0 122 92A28 28 0 1 1 112 40Z";

/** What each drawing holds: its artboard, its material and its objects. */
const DRAWINGS = {
  mug: {
    artboard: {
      width: 207.5,
      height: 92,
      machine: "o1-rotary",
      cup: { top: 82, bottom: 82, handle: 70 },
    },
    material: null,
    objects: [
      words("name", "Emma", 103.75, 44, 22, "#1f4e79"),
      words("year", "Beste Tante 2026", 103.75, 56, 8, "#1f4e79"),
      filled("heart", heart(103.75, 69, 7), "#c0392b", "engrave-raster"),
    ],
  },
  "night-light": {
    artboard: { width: 200, height: 230, machine: "x1" },
    material: { id: "own", name: "Acryl klar 5 mm" },
    objects: [
      cut("plate", "M20 200V80A70 70 0 0 1 160 80V200Z"),
      filled("moon", moon, "#000000", "engrave-raster"),
      words("name", "Jonathan", 90, 142, 22, "#000000"),
      words("born", "14.03.2026 · 3520 g · 52 cm", 90, 158, 6, "#000000"),
    ],
  },
  sign: {
    artboard: { width: 260, height: 160, machine: "x1" },
    material: { id: "own", name: "Birke 4 mm" },
    objects: [
      {
        ...cut(
          "board",
          `M30 20H230A10 10 0 0 1 240 30V120A10 10 0 0 1 230 130H30A10 10 0 0 1 20 120V30A10 10 0 0 1 30 20Z${circle(34, 34, 3)}${circle(226, 34, 3)}`,
        ),
      },
      words("name", "Familie Sommer", 130, 78, 22, "#000000"),
      words("who", "Anna · Ben · {Name}", 130, 100, 9, "#000000"),
    ],
  },
};

/**
 * How far the top left of a page differs from what stands about half its width to the
 * right of it, as a share of its own ink: next to nothing where a picture shows the same
 * part twice.
 */
const repeats = (page, jpeg) =>
  page.evaluate(
    async (source) => {
      const image = new Image();
      image.src = source;
      await image.decode();
      const width = 200;
      const height = 80;
      const canvas = document.createElement("canvas");
      Object.assign(canvas, { width, height });
      const context = canvas.getContext("2d");
      context.drawImage(
        image,
        0,
        0,
        width,
        (width / image.naturalWidth) * image.naturalHeight,
      );
      const { data } = context.getImageData(0, 0, width, height);
      const ink = (x, y) => 255 - data[(y * width + x) * 4 + 1];
      const over = 90;
      let all = 0;
      const apart = Array.from({ length: width - 2 * over + 1 }, () => 0);
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < over; x += 1) {
          all += ink(x, y);
          for (const at of apart.keys()) {
            apart[at] += Math.abs(ink(x, y) - ink(x + over + at, y));
          }
        }
      }
      return Math.min(...apart) / all;
    },
    `data:image/jpeg;base64,${jpeg.toString("base64")}`,
  );

/**
 * A mug, a night light and a sign, each drawn on an artboard of its own: the sheet of the
 * product picture says what the design is made into, shows the fields of it alone and a
 * small picture that follows them, and Make puts the large one onto a card of the chat.
 * The page to approve shows the names of the design in plain letters and what is still
 * open, takes what the user types, and goes to a file as a PDF and as a picture. Without
 * WebGL, as on a server of the CI without a graphics card, both sheets and the tool say why.
 */
export async function goodsSteps(
  page,
  app,
  { expect, mcpClient, callTool, menuCommand },
) {
  const stills = process.env.PROMPTLINE_E2E_STILLS;
  if (stills) {
    mkdirSync(stills, { recursive: true });
  }
  const still = async (name) => {
    if (stills) {
      for (const colorScheme of ["light", "dark"]) {
        await page.emulateMedia({ colorScheme });
        await page.waitForTimeout(250);
        await page.screenshot({
          path: path.join(stills, `goods-${name}-${colorScheme}.png`),
        });
      }
      await page.emulateMedia({ colorScheme: null });
    }
  };
  const folder = mkdtempSync(path.join(tmpdir(), "promptline-goods-"));
  const before = await page.evaluate(() => window.app.settings());
  const client = await mcpClient(page, "e2e-goods");
  const tabs = [];
  /** Draws one of the drawings in a tab of its own. */
  const draw = async (name) => {
    await page.evaluate(() => window.app.project("new-tab"));
    tabs.push((await page.evaluate(() => window.app.tabs())).active);
    const refused = await page.evaluate(
      async ({ artboard, material, objects }) => {
        const shown = await window.app.document();
        const layer = shown.layers.find((each) => !each.locked).id;
        return window.app.edit("Something to sell", [
          { type: "set-artboard", artboard },
          { type: "set-material", material },
          ...objects.map((object, index) => ({
            type: "add-object",
            layer,
            index,
            object,
          })),
        ]);
      },
      DRAWINGS[name],
    );
    expect(refused === null, `The drawing was refused: ${refused}`);
  };
  const drawn = () =>
    page
      .waitForFunction(
        () => {
          const form = document.querySelector("#product-form");
          const image = form.querySelector(".product-stage img");
          return (
            form.dataset.waiting === undefined &&
            !image.hidden &&
            image.naturalWidth > 0
          );
        },
        null,
        { timeout: 60_000 },
      )
      .catch(async (error) => {
        throw new Error(
          `${error.message}\nThe sheet of the picture says: ${await page.textContent("#product-form .product-wait")}`,
        );
      });
  /**
   * Chooses in the sheet, whose picture then looks different: that one is waited for, as
   * the preview rests a moment before it follows, and longer on a slow computer.
   */
  const pick = async (name, value) => {
    const picture = "#product-form .product-stage img";
    const before = await page.getAttribute(picture, "src");
    await page.selectOption(`#product-form [name="${name}"]`, value);
    await page
      .waitForFunction(
        ([picture, before]) =>
          document.querySelector(picture).getAttribute("src") !== before,
        [picture, before],
        { timeout: 60_000 },
      )
      .catch((error) => {
        throw new Error(
          `The product picture looks the same with the ${name} "${value}": ${error.message}`,
        );
      });
    await drawn();
  };
  /** The fields that the sheet shows of those that count for some goods alone. */
  const fields = () =>
    page.evaluate(() =>
      [...document.querySelectorAll("#product-form [data-field]")]
        .filter((row) => !row.hidden && row.offsetParent !== null)
        .map((row) => row.dataset.field)
        .join(),
    );
  const open = async (kind, some) => {
    await menuCommand(app, "product-picture");
    await page.waitForSelector("#product-sheet[open]");
    await drawn();
    const first = await page.textContent(
      '#product-form [name="kind"] option:checked',
    );
    expect(first === kind, `The sheet takes the ${kind} for "${first}".`);
    const shown = await fields();
    expect(shown === some, `For ${kind} the sheet shows ${shown}.`);
  };
  const close = async () => {
    await page.click('#product-form [value="cancel"]');
    await page.waitForSelector("#product-sheet", { state: "hidden" });
  };
  /** How often the chat of the drawing names this file. */
  const inChat = (name) =>
    page.evaluate(
      async (name) =>
        JSON.stringify(await window.app.chatLog()).split(name).length - 1,
      name,
    );
  /** Both sheets where the system draws nothing in 3D: why, and nothing to make or save. */
  const saysWhy = async (form, buttons) => {
    await page.waitForFunction(
      (form) => document.querySelector(form).dataset.waiting === undefined,
      form,
      { timeout: 60_000 },
    );
    const said = await page.textContent(`${form} .product-wait`);
    const open = await page.locator(`${form} :is(${buttons}):enabled`).count();
    expect(
      /: this system gives it no WebGL to draw with\.$/.test(said) &&
        open === 0,
      `Without WebGL, ${form} says "${said}", with ${open} buttons to press.`,
    );
  };
  try {
    await draw("mug");
    if (!(await hasWebgl(page))) {
      await menuCommand(app, "product-picture");
      await page.waitForSelector("#product-sheet[open]");
      await saysWhy("#product-form", '[type="submit"]');
      await page.click('#product-form [data-product="approve"]');
      await page.waitForSelector("#approval-sheet[open]");
      await saysWhy(
        "#approval-form",
        '[type="submit"], [data-approval="save"]',
      );
      await page.click('#approval-form [value="cancel"]');
      await page.waitForSelector("#approval-sheet", { state: "hidden" });
      const answer = await client?.callTool({
        name: "render_product",
        arguments: { title: "Mug" },
      });
      expect(
        !answer || (answer.isError && /WebGL/.test(JSON.stringify(answer))),
        `render_product without WebGL answered ${JSON.stringify(answer).slice(0, 300)}.`,
      );
      console.log(
        "Product pictures: this system has no WebGL, and the sheets say so.",
      );
      return;
    }
    await open("Automatic (Mug)", "kind,body,colour,background,motion");
    await still("mug");
    await pick("colour", "black");
    await still("mug-black");
    await pick("colour", "");
    await page.click('#product-form [type="submit"]');
    await page.waitForFunction(
      () =>
        /is in the chat/.test(
          document.querySelector("#product-form .product-status").textContent,
        ),
      null,
      { timeout: 90_000 },
    );
    const made = await page.textContent("#product-form .product-status");
    const file = made.slice(0, made.indexOf(" is in the chat"));
    expect(
      /\.jpg$/.test(file) && (await inChat(file)) > 0,
      `The product picture "${file}" is on no card of the chat.`,
    );
    // On to the page that the customer approves.
    await page.evaluate(() =>
      window.app.setSettings({ workshopName: "", workshopLogo: "" }),
    );
    await page.click('#product-form [data-product="approve"]');
    await page.waitForSelector("#approval-sheet[open]");
    const paper = (test, what) =>
      page
        .waitForFunction(
          ([source, what]) => {
            const form = document.querySelector("#approval-form");
            const shown = form.querySelector(".approval-page").shadowRoot;
            return (
              form.dataset.waiting === undefined &&
              new RegExp(source).test(shown.textContent) &&
              [...shown.querySelectorAll("img")].every(
                (image) => image.complete && image.naturalWidth > 0,
              ) &&
              what !== ""
            );
          },
          [test, what],
          { timeout: 60_000 },
        )
        .catch(async (error) => {
          const says = await page.evaluate(
            () =>
              `${document.querySelector("#approval-form .product-wait").textContent} / ${document.querySelector("#approval-form .approval-page").shadowRoot.textContent}`,
          );
          throw new Error(
            `The page to approve doesn't show ${what}: ${says}. ${error.message}`,
          );
        });
    await paper("Emma[\\s\\S]*Beste Tante 2026", "the names of the mug");
    expect(
      await page.isVisible("#approval-form .approval-workshop"),
      "The sheet doesn't say where the workshop gets its name.",
    );
    await page.fill('#approval-form [name="title"]', "Tasse mit Namen");
    await page.fill('#approval-form [name="customer"]', "Familie Muster");
    await page.fill('#approval-form [name="quantity"]', "2");
    await page.fill('#approval-form [name="texts"]', "Für immer");
    await page.selectOption('#approval-form [name="price"]', "own");
    await page.fill('#approval-form [name="own"]', "39,80");
    await page.selectOption('#approval-form [name="language"]', "de");
    await paper("Für immer[\\s\\S]*39,80", "what was typed");
    await still("approval-mug");
    const target = await app.evaluate(({ dialog }, folder) => {
      const { join } = process.getBuiltinModule("node:path");
      dialog.showSaveDialog = async (...args) => {
        const { defaultPath } = args.at(-1);
        return {
          canceled: false,
          filePath: join(folder, defaultPath.split(/[\\/]/).at(-1)),
        };
      };
      return folder;
    }, folder);
    const saved = async (button, name, head) => {
      await page.click(button);
      await page.waitForFunction(
        (name) =>
          document
            .querySelector("#approval-form .product-status")
            .textContent.includes(name),
        name,
        { timeout: 60_000 },
      );
      const said = await page.textContent("#approval-form .product-status");
      expect(said === `Saved as ${name}.`, `The sheet says: ${said}`);
      const bytes = readFileSync(path.join(target, name));
      expect(
        bytes.subarray(0, head.length).equals(Buffer.from(head, "latin1")) &&
          bytes.length > 20_000,
        `${name} has ${bytes.length} bytes and starts ${bytes.subarray(0, 4).toString("hex")}.`,
      );
      if (stills) {
        copyFileSync(path.join(target, name), path.join(stills, name));
      }
      return bytes;
    };
    await saved(
      '#approval-form [type="submit"]',
      "Vorschau zur Freigabe Tasse mit Namen.pdf",
      "%PDF-",
    );
    // Twice, as the second picture of a hidden window never came, and the first repeated
    // the part of the page that the window would have shown.
    for (const _ of [1, 2]) {
      const jpeg = await saved(
        '#approval-form [data-approval="save"]',
        "Vorschau zur Freigabe Tasse mit Namen.jpg",
        "\xff\xd8\xff",
      );
      const alike = await repeats(page, jpeg);
      expect(
        alike > 0.5,
        `The page of the picture repeats itself: ${alike.toFixed(2)} of its ink differ.`,
      );
    }
    await page.click('#approval-form [value="cancel"]');
    await page.waitForSelector("#approval-sheet", { state: "hidden" });

    // The same page asked in the chat, which makes it here, without the agent, on a card
    // below the message.
    await page.click('[data-panel="chat"]');
    const prompt = '.composer textarea[name="prompt"]';
    await page.fill(prompt, "Make a preview to approve");
    await page.press(prompt, "Enter");
    await page.waitForFunction(
      () =>
        [...document.querySelectorAll("#messages .message.agent")].some(
          (each) =>
            /is above, ready to download.*“Emma”/s.test(each.textContent),
        ),
      null,
      { timeout: 60_000 },
    );
    expect(
      (await inChat("Preview to approve Mug.pdf")) > 0,
      "The page asked in the chat is on no card of it.",
    );
    await still("chat-approval");

    await draw("night-light");
    await open(
      "Automatic (Night light)",
      "kind,stand,light,side,background,motion",
    );
    await still("night-light");
    await pick("light", "blue");
    await still("night-light-blue");
    // Drawn mirrored, for an engraving from behind, it shows its front: this one, whose
    // letters read the right way round, comes out turned over then.
    await pick("side", "behind");
    await still("night-light-behind");
    await close();

    await draw("sign");
    await open(
      "Automatic (Single piece)",
      "kind,colour,side,background,motion",
    );
    await pick("background", "wall");
    await still("sign-wall");
    await close();
    await menuCommand(app, "approval");
    await page.waitForSelector("#approval-sheet[open]");
    await paper("Familie Sommer", "the family of the sign");
    const warned = await page.textContent("#approval-form .approval-warning");
    expect(
      warned.includes("{Name}"),
      `The sheet says of the open name: ${warned}`,
    );
    await still("approval-open");
    await page.click('#approval-form [value="cancel"]');

    if (client) {
      // The same by the tools of the chat, of the sign as it hangs.
      const picture = await callTool(client, "render_product", {
        title: "Sign",
        background: "wall",
        pixels: 800,
      });
      expect(
        picture.made_into === "flat",
        `The tool made ${JSON.stringify(picture)}.`,
      );
      const refused = await client.callTool({
        name: "make_approval_sheet",
        arguments: { title: "Sign", language: "en" },
      });
      expect(
        refused.isError && JSON.stringify(refused).includes("{Name}"),
        `A page with an open name wasn't refused: ${JSON.stringify(refused).slice(0, 400)}`,
      );
    }
  } finally {
    await client?.close();
    await page.evaluate(({ workshopName, workshopLogo }) => {
      // A step that failed leaves its sheet open, under which no tab closes.
      for (const sheet of document.querySelectorAll("dialog[open]")) {
        sheet.close();
      }
      return window.app.setSettings({ workshopName, workshopLogo });
    }, before);
    // The tabs go again, their drawings with them, so that the next step draws on the
    // artboard that was there before.
    for (const tab of tabs) {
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
        await page.waitForFunction(
          (id) => !document.querySelector(`#doc-tabs [data-tab="${id}"]`),
          tab,
          { timeout: 15_000 },
        );
      }
    }
    await removeFolder(folder);
  }
}
