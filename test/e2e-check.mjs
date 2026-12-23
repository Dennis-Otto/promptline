// The check of the machine in the walk: what it finds, the places that it names, and
// what the user lets stand. test/e2e.mjs walks them.

import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  callTool,
  clearProbes,
  expect,
  mcpClient,
  probeLayers,
  probeRect,
  useFakeClaude,
} from "./e2e-help.mjs";
import { removeFolder } from "./remove-folder.mjs";

/**
 * The check with its places, as a user and an agent go: a plate to cut and a sign to
 * engrave on another layer lie on each other, which the list names; a click selects
 * both and rings the place where they meet, while the list stays open; Leave as it is
 * lets the finding stand, and Show again brings it back. In a turn of a stand-in for
 * Claude Code, a third part laid on the sign is the only finding that the agent hears
 * of, and only once, even where it comes again. A clamp made an area kept free in the
 * inspector keeps the parts off it, which the agent finds with its place over MCP and
 * lets stand.
 */
export async function reviewSteps(page) {
  const started = Date.now();
  const layers = await probeLayers(page);
  const refused = await page.evaluate(
    (operations) => window.app.edit("Probe parts", operations),
    [
      probeRect("probe-a", "Probe A", layers.cut, 20, 20, 40, 30),
      { type: "add-group", group: { id: "probe-sign", name: "Sample sign" } },
      probeRect("probe-b", "Probe B", layers.engrave, 40, 30, 40, 30, {
        group: "probe-sign",
      }),
    ],
  );
  expect(!refused, `The parts of the check were refused: ${refused}.`);
  // Across the layers, the plate and the sign lie on each other.
  await page.waitForFunction(
    () => document.querySelector("#check")?.className === "warning",
    null,
    { timeout: 5_000 },
  );
  await page.click("#check");
  await page.waitForSelector("#check-list:not([hidden]) .finding.warning");
  // The check runs a moment after the last change: until then the list may still
  // name what the steps before left.
  await page
    .waitForFunction(
      () =>
        document.querySelector("#check-list .finding")?.textContent ===
        "2 parts lie on each other: move them apart.",
      null,
      { timeout: 5_000 },
    )
    .catch(() => {});
  const listed = await page.textContent("#check-list .finding");
  const lying =
    listed === "2 parts lie on each other: move them apart."
      ? []
      : await page.evaluate(async () => {
          const shown = await window.app.document();
          return shown.layers.flatMap((layer) =>
            layer.objects.map(
              (id) =>
                `${id} (${shown.objects[id]?.kind}, ${layer.process}, plate count ${shown.plates ?? 1})`,
            ),
          );
        });
  expect(
    listed === "2 parts lie on each other: move them apart.",
    `The check lists "${listed}"; the drawing holds ${JSON.stringify(lying)}.`,
  );
  await page.click("#check-list .finding");
  await page.waitForFunction(
    () => document.querySelector("#canvas")?.dataset.finding,
  );
  const place = await page.evaluate(() => ({
    selected: document.querySelector("#canvas").dataset.selected,
    finding: document.querySelector("#canvas").dataset.finding,
    open: !document.querySelector("#check-list").hidden,
  }));
  const [x, y] = place.finding.split(",").map(Number);
  expect(
    place.open &&
      place.selected.split(" ").sort().join() === "probe-a,probe-b" &&
      [
        [60, 30],
        [40, 50],
      ].some(([px, py]) => Math.hypot(px - x, py - y) < 0.01),
    `The place of the finding: ${JSON.stringify(place)}.`,
  );
  // Leave as it is: the finding goes, a line counts it, and Show again brings it back.
  await page.click('#check-list .accept[data-accept="0"]');
  await page.waitForSelector("#check-list .accepted");
  const standing = await page.evaluate(async () => ({
    check: document.querySelector("#check").className,
    line: document.querySelector("#check-list .accepted").textContent,
    accepted: (await window.app.document()).check?.accepted,
  }));
  expect(
    standing.check === "ok" &&
      standing.line.startsWith("1 finding left as it is.") &&
      standing.accepted?.join() === "overlap:probe-a+probe-sign",
    `After Leave as it is: ${JSON.stringify(standing)}.`,
  );
  await page.click("#check-list .restore");
  await page.waitForSelector("#check-list .finding.warning");
  await page.click('#check-list .accept[data-accept="0"]');
  await page.waitForSelector("#check-list .accepted");
  // A shape twice in one place goes by the button of its finding, by the keyboard too,
  // which stays in the list as that is drawn anew.
  await page.evaluate(
    (operations) => window.app.edit("Probe twice", operations),
    [
      // Above the first one, which stays.
      {
        ...probeRect("probe-twice", "Probe twice", layers.cut, 20, 20, 40, 30),
        index: 1,
      },
    ],
  );
  const doubles = await page.waitForSelector("#check-list .fix");
  const fixing = await doubles.textContent();
  await page.press("#check-list .fix", "Enter");
  await page.waitForSelector("#check-list .fix", { state: "detached" });
  const fixed = await page.evaluate(async () => ({
    ids: Object.keys((await window.app.document()).objects),
    held: document.activeElement?.closest("#check-list") !== null,
  }));
  expect(
    fixing === "Remove Doubles" &&
      fixed.held &&
      fixed.ids.includes("probe-a") &&
      !fixed.ids.includes("probe-twice"),
    `After "${fixing}": ${JSON.stringify(fixed)}.`,
  );
  await page.keyboard.press("Escape");
  await page.waitForSelector("#check-list", { state: "hidden" });

  // A turn of a stand-in for Claude Code, in which a third part comes onto the sign:
  // the check after it names that one only, as the agent answers.
  const done = await useFakeClaude(page, { selfCheck: true });
  await page.click('[data-panel="chat"]');
  const prompt = '.composer textarea[name="prompt"]';
  const third = probeRect("probe-c", "Probe C", layers.cut, 70, 40, 30, 30);
  const count = (selector) => page.$$eval(selector, (all) => all.length);
  /** A turn in which the drawing changes while the agent's tool runs. */
  const turn = async (message, operations) => {
    const answered = await count("#messages .message.agent");
    const tools = await count("#messages .tool");
    await page.fill(prompt, message);
    await page.press(prompt, "Enter");
    await page.waitForFunction(
      (tools) => document.querySelectorAll("#messages .tool").length > tools,
      tools,
      { timeout: 20_000 },
    );
    await page.evaluate(
      (operations) => window.app.edit("Probe C", operations),
      operations,
    );
    await page.fill(prompt, "Go on");
    await page.press(prompt, "Enter");
    await page.waitForFunction(
      (answered) =>
        document.querySelectorAll("#messages .message.agent").length >
          answered && !document.body.classList.contains("thinking"),
      answered,
      { timeout: 20_000 },
    );
  };
  const notes = await count("#messages .message.note");
  await turn("Lay a third part", [third]);
  const reviewed = await page.evaluate(() => ({
    notes: document.querySelectorAll("#messages .message.note").length,
    answers: [...document.querySelectorAll("#messages .message.agent")]
      .map((reply) => reply.dataset.text)
      .filter((text) => text?.startsWith("Reviewed:")),
  }));
  expect(
    reviewed.notes === notes + 1 &&
      reviewed.answers.join() === "Reviewed: overlap:probe-c+probe-sign",
    `The check after the turn: ${JSON.stringify(reviewed)}.`,
  );
  // Gone and back in a later turn, the agent doesn't hear of it again.
  await page.evaluate(() =>
    window.app.edit("Remove Probe C", [
      { type: "remove-object", id: "probe-c" },
    ]),
  );
  await turn("Once more", [third]);
  const again = await count("#messages .message.note");
  expect(
    again === notes + 1,
    `The check gave the agent the same finding again: ${again - notes} notes.`,
  );

  // A clamp kept free in the inspector keeps the parts off it.
  await page.evaluate(
    (operations) => window.app.edit("Probe clamp", operations),
    [
      probeRect("probe-clamp", "Probe clamp", layers.cut, 100, 90, 20, 20),
      probeRect("probe-d", "Probe D", layers.cut, 110, 100, 30, 20),
    ],
  );
  await page.click('[data-panel="layers"]');
  await page.click('#layers .node[data-object="probe-clamp"]');
  await page.click('[data-panel="inspector"]');
  await page.click('#panel-inspector input[data-act="reserved"]');
  await page.waitForFunction(
    () => document.querySelector("#check")?.className === "error",
    null,
    { timeout: 5_000 },
  );
  const clamped = await page.evaluate(
    async () => (await window.app.document()).objects["probe-clamp"],
  );
  expect(
    clamped?.reserved === true && clamped.helper === true,
    `The clamp kept free is ${JSON.stringify(clamped)}.`,
  );
  await page.click("#check");
  await page.waitForSelector("#check-list:not([hidden]) .finding.error");
  const kept = await page.textContent("#check-list .finding.error");
  expect(
    kept ===
      "1 object lies on an area kept free, or nearer to it than 1 mm: move it away.",
    `The check of the clamp lists "${kept}".`,
  );
  await page.keyboard.press("Escape");

  // Over MCP: the place of the clamp, which the agent lets stand.
  const client = await mcpClient(page, "Check walk");
  if (client) {
    const call = async (name, args = {}) => {
      const answer = await client.callTool({ name, arguments: args });
      return JSON.parse(answer.content[0].text);
    };
    const checked = await call("check_document");
    const clamp = checked.findings.find((each) => each.kind === "reserved");
    expect(
      clamp?.places.length === 1 &&
        typeof clamp.places[0].x === "number" &&
        typeof clamp.places[0].y === "number" &&
        clamp.places[0].key === "reserved:probe-clamp+probe-d",
      `check_document names the clamp: ${JSON.stringify(checked.findings)}.`,
    );
    const left = await call("acknowledge_findings", { kind: "reserved" });
    const listedLeft = await call("check_document", { accepted: true });
    expect(
      left.keys.join() === "reserved:probe-clamp+probe-d" &&
        !listedLeft.findings.some((each) => each.kind === "reserved") &&
        listedLeft.accepted.some((each) => each.kind === "reserved"),
      `The clamp let stand: ${JSON.stringify({ left, listedLeft })}.`,
    );
    await client.close();
  }

  // A file dropped in whose two outlines cross: once its layer is cut, the check marks
  // the crossing as the template's.
  const folder = mkdtempSync(path.join(tmpdir(), "promptline-template-"));
  const template = path.join(folder, "Sample A.svg");
  writeFileSync(
    template,
    '<svg xmlns="http://www.w3.org/2000/svg" width="60mm" height="40mm" viewBox="0 0 60 40"><rect x="2" y="2" width="30" height="30" fill="none" stroke="#000"/><rect x="20" y="20" width="30" height="16" fill="none" stroke="#000"/></svg>',
  );
  await page.evaluate(() => {
    const input = document.createElement("input");
    input.type = "file";
    input.id = "template-drop";
    input.hidden = true;
    document.body.append(input);
  });
  await page.setInputFiles("#template-drop", template);
  const dropped = await page.evaluate(async () => {
    const input = document.querySelector("#template-drop");
    const put = await window.app.dropFile(input.files[0]);
    input.remove();
    return put;
  });
  await removeFolder(folder);
  const brought = await page.evaluate(async () => {
    const shown = await window.app.document();
    const layer = shown.layers.find((each) => each.name === "Sample A");
    await window.app.edit("Cut Sample A", [
      { type: "update-layer", id: layer.id, patch: { process: "cut" } },
    ]);
    return { layer: layer.id, source: shown.check?.source };
  });
  await page.click("#check");
  await page.waitForSelector("#check-list:not([hidden]) .source");
  const tag = await page.textContent("#check-list .source");
  expect(
    dropped &&
      tag === "In the template" &&
      brought.source?.length === 1 &&
      brought.source[0].startsWith("crossing:"),
    `The template's finding: ${JSON.stringify({ dropped, tag, brought })}.`,
  );
  await page.keyboard.press("Escape");
  await done();
  await clearProbes(page, { made: [...layers.made, brought.layer] });
  console.log(`The check walk took ${Date.now() - started} ms.`);
}

/**
 * A region up close, as the agent looks at a place of the check: render_preview of 30
 * mm around the corner of a plate to cut, in 600 pixels as outlines, shows it at 20
 * pixels per mm with its cut line in red.
 */
export async function previewSteps(page) {
  const layers = await probeLayers(page);
  await page.evaluate(
    (operations) => window.app.edit("Probe plate", operations),
    [probeRect("probe-a", "Probe A", layers.cut, 20, 20, 40, 30)],
  );
  const client = await mcpClient(page, "Preview walk");
  if (client) {
    const preview = await client.callTool({
      name: "render_preview",
      arguments: {
        region: { x: 15, y: 15, width: 30, height: 30 },
        pixels: 600,
        mode: "outline",
      },
    });
    await client.close();
    const words = preview.content.find((each) => each.type === "text")?.text;
    const png = preview.content.find((each) => each.type === "image")?.data;
    const bytes = Buffer.from(png ?? "", "base64");
    const size = [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
    // The cut line of Probe A in red, at x 20 mm, 5 mm into the region.
    const red = await page.evaluate(async (png) => {
      const image = new Image();
      image.src = `data:image/png;base64,${png}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext("2d");
      context.drawImage(image, 0, 0);
      const { data } = context.getImageData(90, 150, 20, 300);
      let count = 0;
      for (let at = 0; at < data.length; at += 4) {
        // Red, or red smoothed with the white beside it.
        if (
          data[at] > 200 &&
          data[at] - data[at + 1] > 60 &&
          data[at] - data[at + 2] > 60
        ) {
          count += 1;
        }
      }
      return count;
    }, png);
    expect(
      size.join() === "600,600" &&
        words ===
          "The region from 15, 15 mm of 30 × 30 mm at 508 dpi, 20 pixels per mm, as outline." &&
        red > 50,
      `render_preview of a region: ${JSON.stringify({ size, words, red })}.`,
    );
  }
  await clearProbes(page, layers);
}

/**
 * The drawing over a large photo of the bed, as the agent looks at it: the photo of the
 * overview camera, 782 × 360 mm at 4 pixels per mm with a blue square of 10 mm at 100,
 * 100 mm, lies in render_preview of the mode material where it lies on the canvas, as
 * the main process cuts out the part that each picture shows: up close at 10 pixels per
 * mm, the square's edges within half a mm, and at 1 pixel per mm, made smaller.
 */
export async function previewPhotoSteps(page) {
  const layers = await probeLayers(page);
  const bed = await page.evaluate(
    async (operation) => {
      const shown = await window.app.document();
      const canvas = document.createElement("canvas");
      canvas.width = 3128;
      canvas.height = 1440;
      const context = canvas.getContext("2d");
      // Wood with noise, so that the photo is as large as one of the camera.
      const wood = context.createImageData(canvas.width, canvas.height);
      for (let at = 0; at < wood.data.length; at += 4) {
        const noise = (Math.imul(at, 2654435761) >>> 24) / 16 - 8;
        wood.data.set([180 + noise, 140 + noise, 100 + noise, 255], at);
      }
      context.putImageData(wood, 0, 0);
      context.fillStyle = "#0000ff";
      context.fillRect((92 + 100) * 4, (13 + 100) * 4, 40, 40);
      const refused = await window.app.edit("Probe photo", [
        operation,
        {
          type: "set-bed",
          bed: {
            shown: true,
            kept: false,
            photo: {
              src: canvas.toDataURL("image/jpeg", 0.85),
              x: -92,
              y: -13,
              width: 782,
              height: 360,
              taken: new Date().toISOString(),
              camera: "far",
              thickness: 3,
            },
          },
        },
      ]);
      return { before: shown.bed ?? null, refused };
    },
    probeRect("probe-photo", "Probe photo", layers.cut, 300, 150, 10, 10),
  );
  expect(!bed.refused, `The photo wasn't laid: ${bed.refused}.`);
  const client = await mcpClient(page, "Photo preview walk");
  if (client) {
    const looks = [];
    for (const [region, pixels] of [
      [{ x: 90, y: 90, width: 30, height: 30 }, 300],
      [{ x: 0, y: 0, width: 400, height: 200 }, 400],
    ]) {
      const preview = await client.callTool({
        name: "render_preview",
        arguments: { ids: ["probe-photo"], region, pixels, mode: "material" },
      });
      looks.push({
        words: preview.content.find((each) => each.type === "text")?.text,
        png: preview.content.find((each) => each.type === "image")?.data,
      });
    }
    await client.close();
    // Whether the pixels at places of each picture are the blue of the square.
    const blue = await page.evaluate(
      async ({ looks, places }) => {
        const blueAt = async (png, spots) => {
          const image = new Image();
          image.src = `data:image/png;base64,${png}`;
          await image.decode();
          const canvas = document.createElement("canvas");
          canvas.width = image.width;
          canvas.height = image.height;
          const context = canvas.getContext("2d");
          context.drawImage(image, 0, 0);
          return spots.map(([x, y]) => {
            const [red, green, blue] = context.getImageData(x, y, 1, 1).data;
            return blue > 150 && red < 100 && green < 100;
          });
        };
        return [
          await blueAt(looks[0].png, places[0]),
          await blueAt(looks[1].png, places[1]),
        ];
      },
      {
        looks,
        // Inside the square and half a mm beside each edge, up close; then at its
        // middle and beside it.
        places: [
          [
            [150, 150],
            [104, 150],
            [96, 150],
            [196, 150],
            [204, 150],
            [150, 104],
            [150, 96],
            [150, 196],
            [150, 204],
          ],
          [
            [105, 105],
            [97, 105],
            [113, 105],
            [105, 97],
            [105, 113],
          ],
        ],
      },
    );
    expect(
      looks[0].words ===
        "The region from 90, 90 mm of 30 × 30 mm at 254 dpi, 10 pixels per mm, only probe-photo, as material." &&
        blue[0].join() === "true,true,false,true,false,true,false,true,false" &&
        blue[1].join() === "true,false,false,false,false",
      `render_preview over the photo of the bed: ${JSON.stringify({ words: looks.map((each) => each.words), blue })}.`,
    );
  }
  await page.evaluate(
    (before) =>
      window.app.edit("Take the probe photo away", [
        { type: "set-bed", bed: before },
      ]),
    bed.before,
  );
  await clearProbes(page, layers);
}

/**
 * A finding let stand stays so where the part is drawn anew, the way the user and the
 * agent go: the user leaves a part beyond the artboard as it is in the list of the
 * check, the agent draws the part again in the same place, and the check still says
 * nothing; a part moved farther shows the finding again, which acknowledge_findings
 * lets stand by its place too, and restore shows again. Undo takes it all back.
 */
export async function standByPlaceSteps(page) {
  const client = await mcpClient(page, "e2e-stand-by-place");
  if (!client) {
    return;
  }
  const call = (name, input = {}) => callTool(client, name, input);
  const before = await page.evaluate(async () => {
    const shown = await window.app.document();
    const json = JSON.stringify(shown);
    const steps = (await window.app.history()).done.length;
    await window.app.edit(
      "Empty to let stand",
      Object.keys(shown.objects).map((id) => ({ type: "remove-object", id })),
    );
    return { json, steps };
  });
  const outside = async () =>
    (await call("check_document")).findings.filter(
      (finding) => finding.kind === "outside",
    );
  // The places let stand of the parts beyond the artboard here; those of steps before
  // may stand beside them.
  const outsidePlaces = async () =>
    (
      (await page.evaluate(() => window.app.document())).check?.places ?? []
    ).filter(
      (place) => place.kind === "outside" && place.y >= 15 && place.y <= 45,
    );
  try {
    const { width } = (await page.evaluate(() => window.app.document()))
      .artboard;
    const layer = await call("add_layer", {
      name: "Stand cut",
      process: "cut",
    });
    const beyond = (x) =>
      call("add_shape", {
        kind: "rect",
        x,
        y: 20,
        width: 20,
        height: 20,
        name: "Beyond",
        layer: layer.id,
      });
    const first = await beyond(width - 10);
    expect(
      (await outside()).length === 1,
      "check_document doesn't name the part beyond the artboard.",
    );
    // The user leaves it as it is in the list of the check.
    await page.click("#check");
    await page.waitForSelector("#check-list:not([hidden])");
    await page
      .locator("#check-list li", {
        hasText: /beyond the artboard|über die Arbeitsfläche hinaus/,
      })
      .locator(".accept")
      .click();
    await page.waitForSelector("#check-list .accepted");
    await page.keyboard.press("Escape");
    await page.waitForSelector("#check-list", { state: "hidden" });
    const marks = (await page.evaluate(() => window.app.document())).check;
    const [kept] = await outsidePlaces();
    expect(
      marks?.accepted?.includes(`outside:${first.id}`) &&
        (await outsidePlaces()).length === 1 &&
        kept.x > width - 15,
      `Leave as it is kept ${JSON.stringify(marks)}.`,
    );
    // The agent draws the part anew, in the same place, and removes the old one: the
    // finding still stands.
    const second = await beyond(width - 10);
    await call("remove_objects", { ids: [first.id] });
    const listed = await call("check_document", { accepted: true });
    expect(
      (await outside()).length === 0 &&
        listed.accepted.some((finding) => finding.kind === "outside"),
      `The part drawn anew shows again: ${JSON.stringify(listed)}.`,
    );
    await page.waitForFunction(
      () => document.querySelector("#check")?.className === "ok",
      null,
      { timeout: 15_000 },
    );
    // Moved farther than the tolerance, it shows; the agent lets it stand there too.
    await call("update_object", { id: second.id, x: width - 4 });
    expect(
      (await outside()).length === 1,
      "The part moved farther still stands.",
    );
    await call("acknowledge_findings", { kind: "outside" });
    const both = await outsidePlaces();
    expect(
      (await outside()).length === 0 && both.length === 2,
      `acknowledge_findings kept ${JSON.stringify(both)}.`,
    );
    // All shown again: no key and no place stands.
    await call("acknowledge_findings", { restore: true });
    const shown = (await page.evaluate(() => window.app.document())).check;
    expect(
      (await outside()).length === 1 && !shown?.accepted && !shown?.places,
      `Show again left ${JSON.stringify(shown)}.`,
    );
  } finally {
    const done = async () =>
      (await page.evaluate(() => window.app.history())).done.length;
    for (let left = 30; left > 0 && (await done()) > before.steps; left -= 1) {
      await page.evaluate(() => window.app.undo());
    }
    await client.close();
  }
  const after = await page.evaluate(async () =>
    JSON.stringify(await window.app.document()),
  );
  expect(
    after === before.json,
    "Undo didn't bring the drawing back from the findings let stand.",
  );
}

/**
 * Thin webs and pins that don't fit, as an agent goes over MCP: on a layer that cuts
 * 3 mm birch plywood, a plate of 40 × 20 mm with a hole of 4 mm whose edge lies 1 mm
 * from the plate's edge; check_document names the thin web at its place, and the check
 * list of the window shows it, a click ringing the place. The agent moves the hole
 * inward, and the web is gone from both. Two discs then go on a square axle with
 * place_parts: the round hole too large is loose on it, the one too small tight.
 * Undo takes it all back, to the drawing as it was.
 */
export async function thinWebSteps(page) {
  const client = await mcpClient(page, "e2e-thin-web");
  if (!client) {
    return;
  }
  const call = (name, input = {}) => callTool(client, name, input);
  const before = await page.evaluate(async () => {
    const shown = await window.app.document();
    const json = JSON.stringify(shown);
    const steps = (await window.app.history()).done.length;
    await window.app.edit(
      "Empty for thin webs",
      Object.keys(shown.objects).map((id) => ({ type: "remove-object", id })),
    );
    return { json, steps };
  });
  /** The findings of a kind that check_document names. */
  const named = async (kind) =>
    (await call("check_document")).findings.filter(
      (finding) => finding.kind === kind,
    );
  /** Waits until a line of the open check list does or doesn't hold a text. */
  const listed = (words, shown = true) =>
    page.waitForFunction(
      ({ words, shown }) =>
        [...document.querySelectorAll("#check-list .finding")].some((each) =>
          each.textContent.includes(words),
        ) === shown,
      { words, shown },
      { timeout: 15_000 },
    );
  try {
    const layer = await call("add_layer", { name: "Web cut", process: "cut" });
    await call("set_material", { material: "plywood-3" });
    const plate = await call("add_shape", {
      kind: "rect",
      x: 20,
      y: 20,
      width: 40,
      height: 20,
      name: "Web plate",
      layer: layer.id,
    });
    // Its edge 1 mm from the top edge of the plate: a web of 1 mm, where 80 % of the
    // 3 mm and the kerf of 0.15 mm hold.
    const hole = await call("add_shape", {
      kind: "ellipse",
      x: 26,
      y: 23,
      radiusX: 2,
      radiusY: 2,
      name: "Web hole",
      layer: layer.id,
    });
    const [web] = await named("thin-web");
    const [place] = web?.places ?? [];
    expect(
      web?.severity === "warning" &&
        web.size === 2.55 &&
        web.places.length === 1 &&
        place.ids.slice().sort().join() === [hole.id, plate.id].sort().join() &&
        Math.hypot(place.x - 26, place.y - 20.5) < 0.1,
      `check_document names the thin web as ${JSON.stringify(web)}.`,
    );
    // The window: the list of the check names the web, a click rings it.
    await page.click("#check");
    await page.waitForSelector("#check-list:not([hidden])");
    await listed("web of material");
    const line = page.locator("#check-list .finding", {
      hasText: "web of material",
    });
    const text = await line.textContent();
    expect(
      text ===
        "1 web of material between the cuts of a part is narrower than 2.55 mm, as between a hole and the edge: it breaks or burns through. Move the cuts apart, or make the hole smaller.",
      `The check list names the web as "${text}".`,
    );
    await line.click();
    await page.waitForFunction(
      () => document.querySelector("#canvas")?.dataset.finding,
      null,
      { timeout: 15_000 },
    );
    const ringed = await page.evaluate(() => ({
      selected: document.querySelector("#canvas").dataset.selected,
      finding: document.querySelector("#canvas").dataset.finding,
    }));
    const [x, y] = ringed.finding.split(",").map(Number);
    expect(
      ringed.selected.split(" ").sort().join() ===
        [hole.id, plate.id].sort().join() && Math.hypot(x - 26, y - 20.5) < 0.1,
      `The click on the web rings ${JSON.stringify(ringed)}.`,
    );
    // The agent moves the hole to the middle of the plate: the web holds.
    await call("update_object", { id: hole.id, x: 40, y: 30 });
    expect(
      (await named("thin-web")).length === 0,
      "check_document still names a thin web with the hole in the middle.",
    );
    await listed("web of material", false);
    await page.keyboard.press("Escape");
    await page.waitForSelector("#check-list", { state: "hidden" });

    // Two discs of 20 mm on a square axle of 3 mm, one over the other: a round hole of
    // 4.3 mm that the axle touches with its corners, and one of 3 mm, smaller than it.
    const disc = (x, name) =>
      call("add_shape", {
        kind: "ellipse",
        x,
        y: 70,
        radiusX: 10,
        radiusY: 10,
        name,
        layer: layer.id,
      });
    const round = await disc(90, "Loose disc");
    const roundHole = await call("add_shape", {
      kind: "ellipse",
      x: 90,
      y: 70,
      radiusX: 2.15,
      radiusY: 2.15,
      name: "Loose hole",
      layer: layer.id,
    });
    const small = await disc(120, "Tight disc");
    const smallHole = await call("add_shape", {
      kind: "ellipse",
      x: 120,
      y: 70,
      radiusX: 1.5,
      radiusY: 1.5,
      name: "Tight hole",
      layer: layer.id,
    });
    const axle = await call("add_shape", {
      kind: "rect",
      x: 150,
      y: 55,
      width: 3,
      height: 30,
      name: "Square axle",
      layer: layer.id,
    });
    const { parts } = await call("list_parts");
    const partOf = (object) =>
      parts.find((part) => part.id.split(":")[0] === object.id)?.id;
    expect(
      [round, small, axle].every(partOf),
      `list_parts lists ${JSON.stringify(parts.map((part) => part.id))}.`,
    );
    // The discs face up, the middles of their holes at 10, 10; the axle stands upright
    // through them, 3 mm square across, from 10 mm below the floor to 20 mm above.
    await call("place_parts", {
      parts: [
        { id: partOf(round), at: [0, 20, 3], facing: "up" },
        { id: partOf(small), at: [0, 20, 8], facing: "up" },
        { id: partOf(axle), at: [8.5, 8.5, 20], facing: "front" },
      ],
      thickness: 3,
    });
    const [tight] = await named("pin-tight");
    const [loose] = await named("pin-loose");
    const at = (finding, x, y) =>
      finding?.places.length === 1 &&
      Math.hypot(finding.places[0].x - x, finding.places[0].y - y) < 0.1;
    expect(
      tight?.places[0].ids.join() === [smallHole.id, axle.id].join() &&
        at(tight, 120, 70) &&
        tight.size > 0.2 &&
        tight.size < 1,
      `check_document names the tight hole as ${JSON.stringify(tight)}.`,
    );
    expect(
      loose?.places[0].ids.join() === [roundHole.id, axle.id].join() &&
        at(loose, 90, 70) &&
        loose.size > 50 &&
        loose.size < 85,
      `check_document names the loose hole as ${JSON.stringify(loose)}.`,
    );
    await page.click("#check");
    await page.waitForSelector("#check-list:not([hidden])");
    await listed("hole or slot is smaller than the part through it");
    await listed(`hole is only ${loose.size} % filled`);
    await page.keyboard.press("Escape");
    await page.waitForSelector("#check-list", { state: "hidden" });
  } finally {
    // Undo, step by step, to before the drawing was emptied.
    const done = async () =>
      (await page.evaluate(() => window.app.history())).done.length;
    for (let left = 30; left > 0 && (await done()) > before.steps; left -= 1) {
      await call("undo");
    }
    await client.close();
  }
  const after = await page.evaluate(async () =>
    JSON.stringify(await window.app.document()),
  );
  expect(
    after === before.json,
    "Undo didn't bring the drawing back from the webs.",
  );
}
