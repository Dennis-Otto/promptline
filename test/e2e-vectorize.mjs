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

/** A badge of a red disc and a blue bar on white paper, 10 pixels a mm. */
function badge() {
  const canvas = document.createElement("canvas");
  canvas.width = 400;
  canvas.height = 300;
  const context = canvas.getContext("2d");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, 400, 300);
  context.fillStyle = "#c92a2a";
  context.beginPath();
  context.arc(130, 150, 80, 0, 2 * Math.PI);
  context.fill();
  context.fillStyle = "#1864ab";
  context.fillRect(250, 60, 100, 180);
  context.fillStyle = "#2b8a3e";
  context.fillRect(270, 120, 60, 60);
  return canvas.toDataURL("image/png");
}

/**
 * Trace in colours opens the sheet with the colours of the picture over it, each named
 * by a swatch: three for the badge, and with fewer asked for fewer; the rows for one
 * drawing are gone meanwhile and come back with its result. The button lays one drawing
 * for each colour, and without the picture where its box is off.
 */
export async function traceColorsSteps(page, { expect }) {
  const src = await page.evaluate(badge);
  await page.evaluate(async (src) => {
    const shown = await window.app.document();
    await window.app.edit("A badge", [
      {
        type: "add-object",
        layer: shown.layers[0].id,
        index: 0,
        object: {
          id: "badge",
          kind: "image",
          name: "Badge",
          transform: [1, 0, 0, 1, 20, 20],
          style: { fill: null, stroke: null, strokeWidth: 0 },
          process: null,
          width: 40,
          height: 30,
          src,
        },
      },
    ]);
  }, src);
  await page.waitForFunction(
    () => document.querySelector("#canvas").dataset.objects === "1",
    null,
    { timeout: 10_000 },
  );
  await page.click("#canvas");
  await page.keyboard.press("ControlOrMeta+a");
  const act = '#panel-inspector [data-act="trace:colors"]';
  await page.waitForSelector(act, { state: "attached", timeout: 10_000 });
  await page.$eval(act, (button) => button.click());
  /** Waits until the sheet names so many colours, and gives them with the rows that show. */
  const colours = async (count) => {
    await page.waitForFunction(
      (count) =>
        document.querySelectorAll("#vector-sheet[open] .vector-swatches li")
          .length === count &&
        document.querySelectorAll("#vector-sheet .vector-drawing .colors")
          .length === count,
      count,
      { timeout: 20_000 },
    );
    return page.evaluate(() => ({
      names: [
        ...document.querySelectorAll("#vector-sheet .vector-swatches li"),
      ].map((each) => each.textContent),
      rows: [
        ...document.querySelectorAll(
          "#vector-form .setting :is(input, select)",
        ),
      ].flatMap((each) => (each.closest(".setting").hidden ? [] : [each.name])),
    }));
  };
  const all = await colours(3);
  expect(
    all.names.join(" ") === "#c92a2a #1864ab #2b8a3e" &&
      all.rows.join(" ") === "mode colors speck keepPicture svg",
    `The sheet shows ${JSON.stringify(all)}.`,
  );
  // Two colours and the paper, by the keyboard.
  await page.focus('#vector-form [name="colors"]');
  for (const key of ["Home", "ArrowRight"]) {
    await page.keyboard.press(key);
  }
  await colours(2);
  await page.keyboard.press("End");
  await colours(3);
  // One drawing takes the other rows, and colours come back.
  await page.selectOption('#vector-form [name="mode"]', "outline");
  await page.waitForSelector("#vector-sheet .vector-drawing .outline", {
    state: "attached",
    timeout: 20_000,
  });
  expect(
    await page.isHidden('#vector-form [name="colors"]'),
    "The row of the colours stayed for one drawing.",
  );
  await page.selectOption('#vector-form [name="mode"]', "colors");
  await colours(3);
  if (process.env.PROMPTLINE_E2E_STILLS) {
    await page.screenshot({
      path: `${process.env.PROMPTLINE_E2E_STILLS}/trace-colours.png`,
    });
  }
  await page.uncheck('#vector-form [name="keepPicture"]');
  await page.click('#vector-form [type="submit"]');
  await page.waitForFunction(
    async () => {
      const { objects } = await window.app.document();
      const fills = Object.values(objects).map(({ style }) => style.fill);
      return (
        !document.querySelector("#vector-sheet").open &&
        fills.sort().join(" ") === "#1864ab #2b8a3e #c92a2a"
      );
    },
    null,
    { timeout: 20_000 },
  );
  await page.evaluate(async () => {
    const shown = await window.app.document();
    await window.app.edit(
      "Clear the badge",
      Object.keys(shown.objects).map((id) => ({ type: "remove-object", id })),
    );
  });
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
        shown: form.elements.namedItem("threshold").nextElementSibling.value,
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
  // The preview gives way in a small window, so that the buttons below it stay in sight,
  // and stands beside the settings where the window is wide enough for both.
  const [whole, seen, high, beside] = await page.$eval(
    "#vector-sheet",
    (sheet) => [
      sheet.scrollHeight,
      sheet.clientHeight,
      innerHeight,
      sheet.querySelector(".vector-look").getBoundingClientRect().right <=
        sheet.querySelector(".settings-group").getBoundingClientRect().left,
    ],
  );
  expect(
    whole <= seen || high < 700,
    `The sheet of ${whole} px shows ${seen} of them in a window of ${high}.`,
  );
  expect(beside, "The preview doesn't stand beside the settings.");
  if (process.env.PROMPTLINE_E2E_STILLS) {
    await page.screenshot({
      path: `${process.env.PROMPTLINE_E2E_STILLS}/vectorize-sheet.png`,
    });
  }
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
