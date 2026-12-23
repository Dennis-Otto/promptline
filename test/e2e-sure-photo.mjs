// How sure the photo of the X1's bed is of the material, as the window shows it: a board
// in the shadow of the lid, whose guessed edges the canvas dashes; no sheet of the devices
// opens, which would look for them. test/e2e.mjs runs these steps with its own helpers;
// with PROMPTLINE_E2E_STILLS set to a folder, they leave a picture there.

import { mkdirSync } from "node:fs";
import path from "node:path";
import { onBed } from "../src/shared/camera/found.ts";
import { photographedBed } from "../src/shared/document/bed.ts";
import {
  bedPhoto,
  PHOTO_SCALE,
  POPLAR,
  rectangle,
  shadowed,
} from "./bed-photos.ts";

/** The bed with a photo of 300 × 200 mm of a board of poplar, half of it in a shadow. */
export async function shadowedBed(page) {
  const board = [{ shape: rectangle(60, 50, 150, 90), colour: POPLAR }];
  const photo = shadowed(bedPhoto(300, 200, board), 130, 6);
  const src = await page.evaluate(
    ({ width, height, bytes }) => {
      const canvas = document.createElement("canvas");
      [canvas.width, canvas.height] = [width, height];
      const data = Uint8ClampedArray.from(atob(bytes), (each) =>
        each.charCodeAt(0),
      );
      canvas
        .getContext("2d")
        .putImageData(new ImageData(data, width, height), 0, 0);
      return canvas.toDataURL("image/png");
    },
    {
      width: photo.width,
      height: photo.height,
      bytes: Buffer.from(photo.data.buffer).toString("base64"),
    },
  );
  const found = onBed(photo, PHOTO_SCALE, [0, 0], {
    x: 0,
    y: 0,
    width: 300,
    height: 200,
  });
  return photographedBed(
    undefined,
    {
      src,
      x: 0,
      y: 0,
      width: 300,
      height: 200,
      taken: "2026-12-23T08:00:00.000Z",
      camera: "far",
      thickness: 3,
    },
    found.zone,
    undefined,
    found.outlines,
  );
}

export async function surePhotoSteps(page, { expect, fitView }) {
  const started = Date.now();
  const bed = await shadowedBed(page);
  expect(
    bed.pieces?.length === 2 && bed.unsure?.length > 0,
    `The photo shows ${bed.pieces?.length} pieces and ${bed.unsure?.length} unsure edges.`,
  );
  await page.evaluate(async (bed) => {
    const shown = await window.app.document();
    await window.app.edit("A photo of a board in a shadow", [
      ...Object.keys(shown.objects).map((id) => ({
        type: "remove-object",
        id,
      })),
      {
        type: "set-artboard",
        artboard: { width: 300, height: 200, machine: "x1" },
      },
      { type: "set-bed", bed },
    ]);
  }, bed);
  // The dashes of the guessed edges show on the canvas in a colour that nothing else has.
  await page.waitForFunction(
    () => document.querySelector("#canvas").dataset.objects === "0",
  );
  // Nothing is drawn yet, and still the photo shows, not the start page over it.
  await page.waitForSelector("#start-page", {
    state: "hidden",
    timeout: 5_000,
  });
  await fitView();
  const shot = await page.locator("#canvas").screenshot();
  const red = await page.evaluate(
    async (src) => {
      const picture = new Image();
      picture.src = src;
      await picture.decode();
      const canvas = document.createElement("canvas");
      [canvas.width, canvas.height] = [picture.width, picture.height];
      const context = canvas.getContext("2d");
      context.drawImage(picture, 0, 0);
      const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
      let count = 0;
      for (let at = 0; at < data.length; at += 4) {
        count += Number(
          data[at] > 200 && data[at + 1] < 110 && data[at + 2] < 100,
        );
      }
      return count;
    },
    `data:image/png;base64,${shot.toString("base64")}`,
  );
  expect(red > 100, `The guessed edges show ${red} red pixels.`);
  const out = process.env.PROMPTLINE_E2E_STILLS;
  if (out) {
    mkdirSync(out, { recursive: true });
    await page.screenshot({ path: path.join(out, "sure-photo.png") });
  }
  // Removed, the photo takes its guesses with it.
  await page.evaluate(() =>
    window.app.edit("Remove the bed photo", [{ type: "set-bed", bed: null }]),
  );
  console.log(`The unsure edges walked in ${Date.now() - started} ms.`);
}
