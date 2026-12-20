// The 3D pictures of render_3d, which the window draws itself with three.js, lit with
// shadows, for the steps of an assembly guide: test/e2e.mjs runs these steps with its
// own helpers, on the five boxes of its 3D view. With PROMPTLINE_E2E_STILLS set to a
// folder, the pictures go there as well, to look at.

import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";

/**
 * What a JPEG shows, as shares of its pixels: the blue of the new parts, the grey of
 * the shadows on the white floor, and anything other than white; with its size.
 */
function looked(page, bytes) {
  return page.evaluate(async (base64) => {
    const image = new Image();
    image.src = `data:image/jpeg;base64,${base64}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext("2d");
    context.drawImage(image, 0, 0);
    const { data } = context.getImageData(0, 0, image.width, image.height);
    let [accent, shadow, drawn] = [0, 0, 0];
    for (let at = 0; at < data.length; at += 4) {
      const [r, g, b] = [data[at], data[at + 1], data[at + 2]];
      // The muted blue of a new part, lit or in shade: bluer than any wood or shadow.
      if (b > 110 && b - r > 40 && b >= g) {
        accent += 1;
      }
      // A shadow is grey on white: as light in red, green and blue, darker than white.
      if (Math.max(r, g, b) - Math.min(r, g, b) < 10 && r > 120 && r < 236) {
        shadow += 1;
      }
      if (r + g + b < 735) {
        drawn += 1;
      }
    }
    const pixels = data.length / 4;
    return {
      width: image.width,
      height: image.height,
      accent: accent / pixels,
      shadow: shadow / pixels,
      drawn: drawn / pixels,
    };
  }, Buffer.from(bytes).toString("base64"));
}

/**
 * The steps of a guide of the first two of the five boxes drawn in one call: the first
 * box, the lid of the second lifted in blue with its arrows, and the first box apart;
 * each a JPEG of its own in the chat, each with shadows on the floor. Without WebGL,
 * as on a server of the CI without a graphics card, the tool says why.
 */
export async function stillsSteps(page, { client, expect, webgl }) {
  const started = Date.now();
  const answer = await client.callTool({
    name: "render_3d",
    arguments: {
      title: "Five boxes, step by step",
      pictures: [
        { parts: 6 },
        { parts: 12, focus: [12] },
        { parts: 6, apart: true },
      ],
      pixels: 960,
    },
  });
  const text = answer.content.find((each) => each.type === "text")?.text ?? "";
  if (!webgl) {
    expect(
      answer.isError && /WebGL/.test(text),
      `render_3d without WebGL answered ${text.slice(0, 300)}.`,
    );
    console.log("3D pictures: this system has no WebGL, and the tool says so.");
    return;
  }
  expect(!answer.isError, `render_3d failed: ${text}`);
  const took = Date.now() - started;
  const sheet = answer.content.find((each) => each.type === "image");
  expect(
    sheet?.mimeType === "image/jpeg",
    "render_3d showed no sheet of its pictures.",
  );
  const drawn = JSON.parse(text);
  expect(
    drawn.pictures.length === 3 &&
      drawn.pictures[1].new?.length === 1 &&
      drawn.pictures.every((picture) => typeof picture.file === "string"),
    `render_3d answered ${text.slice(0, 400)}.`,
  );
  const out = process.env.PROMPTLINE_E2E_STILLS;
  if (out) {
    mkdirSync(out, { recursive: true });
  }
  const looks = [];
  for (const [at, picture] of drawn.pictures.entries()) {
    const bytes = readFileSync(picture.file);
    looks.push(await looked(page, bytes));
    if (out) {
      copyFileSync(picture.file, path.join(out, `still-${at + 1}.jpg`));
    }
  }
  const [first, lifted, apart] = looks;
  expect(
    looks.every(
      (look) =>
        look.width === 960 &&
        look.height === 720 &&
        look.drawn > 0.1 &&
        look.shadow > 0.01,
    ),
    `The pictures show too little or no shadow: ${JSON.stringify(looks)}.`,
  );
  // Only the step that adds a part shows it in blue.
  expect(
    lifted.accent > 0.003 && first.accent < 0.0005 && apart.accent < 0.0005,
    `The new lid shows no blue: ${JSON.stringify(looks)}.`,
  );
  // The parts fill the picture, as a guide shows each step large.
  expect(
    first.drawn > 0.2,
    `The first box fills too little of its picture: ${JSON.stringify(first)}.`,
  );
  console.log(
    `3D pictures: 3 of 960 × 720 in ${took} ms, shadows on ${Math.round(first.shadow * 100)} % of the first.`,
  );

  // A guide draws the views of its steps itself, in the same call, each the first
  // picture of its step, and makes its PDF of them.
  const guideStarted = Date.now();
  const guided = await client.callTool({
    name: "make_assembly_guide",
    arguments: {
      title: "Five boxes",
      steps: [
        { text: "Lay the first box down.", view: { parts: 6 } },
        {
          text: "Put the lid of the second on.",
          view: { parts: 12, focus: [12] },
        },
      ],
    },
  });
  const guideText =
    guided.content.find((each) => each.type === "text")?.text ?? "";
  expect(
    !guided.isError,
    `make_assembly_guide with views failed: ${guideText}`,
  );
  const guide = JSON.parse(guideText);
  expect(
    typeof guide.file === "string" &&
      guide.file.endsWith(".pdf") &&
      guide.pictures?.length === 2 &&
      guide.pictures[1].new?.length === 1,
    `make_assembly_guide with views answered ${guideText.slice(0, 400)}.`,
  );
  console.log(
    `A guide with 2 views of its own: its PDF in ${Date.now() - guideStarted} ms.`,
  );
}
