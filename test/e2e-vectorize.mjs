// The sheet that makes a picture into a drawing for the laser, as the user works with it:
// test/e2e.mjs runs these steps on an empty drawing with its own helpers, and leaves it
// empty again.

const PICTURE = "faint-sketch";

/**
 * A faint pencil sketch on a sheet in the light of a room, as a phone takes it: a frame
 * and a line of a pen 6 pixels wide, a speck beside them, with 10 pixels a mm.
 */
function sketch() {
  const canvas = document.createElement("canvas");
  canvas.width = 400;
  canvas.height = 300;
  const context = canvas.getContext("2d");
  const light = context.createLinearGradient(0, 0, 400, 300);
  light.addColorStop(0, "#f4f2ee");
  light.addColorStop(1, "#c9c6c0");
  context.fillStyle = light;
  context.fillRect(0, 0, 400, 300);
  context.strokeStyle = "#8b8a88";
  context.lineWidth = 6;
  context.strokeRect(60, 50, 180, 200);
  context.beginPath();
  context.moveTo(300, 60);
  context.lineTo(300, 250);
  context.stroke();
  context.fillStyle = "#8b8a88";
  context.fillRect(350, 140, 6, 6);
  return canvas.toDataURL("image/png");
}

/**
 * The drawing shows over the picture as the sheet opens, by the threshold that the faint
 * picture gives itself, with how many shapes it has; the slider takes a threshold of its
 * own, under which nothing is dark, and Automatic brings the picture's back; an area
 * leaves the speck out; the middle lines show as lines; and the button, clicked twice,
 * lays one drawing beside the picture kept, that of the preview.
 */
export async function vectorizeSheetSteps(page, { expect }) {
  const src = await page.evaluate(sketch);
  const refused = await page.evaluate(
    async ([id, src]) => {
      const shown = await window.app.document();
      return window.app.edit("A faint sketch", [
        {
          type: "add-object",
          layer: shown.layers[0].id,
          index: 0,
          object: {
            id,
            kind: "image",
            name: "Sketch",
            transform: [1, 0, 0, 1, 20, 20],
            style: { fill: null, stroke: null, strokeWidth: 0 },
            process: null,
            width: 40,
            height: 30,
            src,
          },
        },
      ]);
    },
    [PICTURE, src],
  );
  expect(!refused, `The sketch was refused: ${refused}.`);
  await page.waitForFunction(
    () => document.querySelector("#canvas").dataset.objects === "1",
    null,
    { timeout: 10_000 },
  );
  await page.click("#canvas");
  await page.keyboard.press("ControlOrMeta+a");
  await page.waitForSelector('#panel-inspector [data-act="vectorize"]', {
    state: "attached",
    timeout: 10_000,
  });
  await page.$eval('#panel-inspector [data-act="vectorize"]', (button) =>
    button.click(),
  );
  await page.waitForSelector("#vector-sheet[open]", { timeout: 10_000 });
  /** Waits until the sheet says what it should, and gives what it shows. */
  const says = async (pattern) => {
    await page
      .waitForFunction(
        (pattern) =>
          new RegExp(pattern).test(
            document.querySelector("#vector-sheet .vector-size").textContent,
          ),
        pattern,
        { timeout: 20_000 },
      )
      .catch(async () => {
        const text = await page.textContent("#vector-sheet .vector-size");
        throw new Error(`The sheet says "${text}", not ${pattern}.`);
      });
    return page.evaluate(() => {
      const form = document.querySelector("#vector-form");
      return {
        threshold: Number(form.elements.namedItem("threshold").value),
        shown: form.querySelector("output").value,
        automatic: form
          .querySelector('[value="automatic"]')
          .getAttribute("aria-pressed"),
        d: form.querySelector(".vector-drawing path").getAttribute("d"),
        of: form.querySelector(".vector-drawing path").getAttribute("class"),
      };
    });
  };
  // The frame with its inside, the line and the speck.
  const first = await says("^4 shapes, ");
  expect(
    first.automatic === "true" &&
      first.threshold > 150 &&
      first.threshold < 200 &&
      first.shown === String(first.threshold),
    `The faint sketch gave the threshold ${JSON.stringify(first)}.`,
  );
  // The preview gives way in a small window, so that the buttons below it stay in sight.
  const [whole, seen, high] = await page.$eval("#vector-sheet", (sheet) => [
    sheet.scrollHeight,
    sheet.clientHeight,
    innerHeight,
  ]);
  expect(
    whole <= seen || high < 700,
    `The sheet of ${whole} px shows ${seen} of them in a window of ${high}.`,
  );
  await page.focus('#vector-form [name="threshold"]');
  await page.keyboard.press("Home");
  await says("^Nothing in the picture is dark enough");
  expect(
    (await page.getAttribute(
      '#vector-form [value="automatic"]',
      "aria-pressed",
    )) === "false",
    "Automatic stayed on after the slider moved.",
  );
  await page.click('#vector-form [value="automatic"]');
  const again = await says("^4 shapes, ");
  expect(
    again.threshold === first.threshold && again.d === first.d,
    `Automatic gave ${again.threshold} after ${first.threshold}.`,
  );
  await page.fill('#vector-form [name="speck"]', "0,5");
  await says("^3 shapes, ");
  await page.selectOption('#vector-form [name="mode"]', "centerline");
  const lines = await says("^2 shapes, ");
  expect(
    lines.of === "centerline" && !lines.d.includes("C"),
    `The middle lines of the frame and the line are ${lines.d}.`,
  );
  await page.check('#vector-form [name="keepPicture"]');
  await page.$eval('#vector-form [type="submit"]', (button) => {
    button.click();
    button.click();
  });
  await page.waitForFunction(
    async () =>
      !document.querySelector("#vector-sheet").open &&
      Object.keys((await window.app.document()).objects).length > 1,
    null,
    { timeout: 20_000 },
  );
  await page.waitForTimeout(300);
  const made = await page.evaluate(async () => {
    const shown = await window.app.document();
    return Object.values(shown.objects)
      .filter((object) => object.kind === "path")
      .map(({ d }) => d);
  });
  // The preview has the corner of the picture at 0, 0, the drawing at 20, 20.
  const moved = lines.d.replace(
    /(-?[\d.]+) (-?[\d.]+)/g,
    (_, x, y) =>
      `${Math.round((Number(x) + 20) * 1000) / 1000} ${Math.round((Number(y) + 20) * 1000) / 1000}`,
  );
  expect(
    made.length === 1 && made[0] === moved,
    `The sheet made ${made.length} drawings, ${made[0]}, not ${moved}.`,
  );
  await page.evaluate(async () => {
    const shown = await window.app.document();
    await window.app.edit(
      "Clear the sketch",
      Object.keys(shown.objects).map((id) => ({ type: "remove-object", id })),
    );
  });
}
