import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createDocument,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { smoothEdit } from "../src/shared/document/smooth-path.ts";
import {
  DEFAULT_STICKER_SHEET,
  stickerSheetEdit,
} from "../src/shared/document/sticker-sheet.ts";
import { documentXs } from "../src/shared/document/xs.ts";
import { readXs } from "../src/shared/document/xs-import.ts";

/** A flower of many petals round a centre, as path data of so many points. */
function flower(centre: number, radius: number, petals: number, count: number) {
  const points = Array.from({ length: count }, (_, at) => {
    const angle = (at / count) * 2 * Math.PI;
    const reach = radius * (1 + 0.2 * Math.sin(petals * angle));
    return `${(centre + reach * Math.cos(angle)).toFixed(4)} ${(centre + reach * Math.sin(angle)).toFixed(4)}`;
  });
  return `M${points.join("L")}Z`;
}

/** A drawing on the C1 of one path that is cut. */
const cutting = (d: string): Document =>
  applyAll(createDocument({ width: 304.8, height: 304.8, machine: "c1" }), [
    { type: "update-layer", id: "layer-1", patch: { process: "cut" } },
    {
      type: "add-object",
      layer: "layer-1",
      index: 0,
      object: {
        id: "flower",
        kind: "path",
        name: "Flower",
        transform: [1, 0, 0, 1, 0, 0],
        style: { fill: null, stroke: "#ff0000", strokeWidth: 0.1 },
        process: null,
        d,
      } as DrawObject,
    },
  ]).document;

// Handed to Math.min all at once, some hundred thousand numbers overflow the stack.
describe("an outline of very many points", () => {
  it("is made smooth where it is several metres long", () => {
    const document = cutting(flower(150, 60, 40, 2000));
    const made = smoothEdit(document, ["flower"], 0.05);
    assert.ok(made);
    assert.equal(made.done.smoothed, 1);
    assert.ok(made.done.points.after < 1000);
  });

  it("goes to xTool Studio, and onto a sticker sheet", () => {
    const document = cutting(flower(30, 20, 5, 130_000));
    let ids = 0;
    const { bytes, skipped } = documentXs(document, "Flower", 0, () => {
      ids += 1;
      return `id-${ids}`;
    });
    assert.deepEqual(skipped, []);
    const [back] = Object.values(readXs(bytes).document.objects);
    assert.ok(back?.kind === "path" && back.d.length > 1_000_000);
    const sheet = stickerSheetEdit(document, ["flower"], {
      ...DEFAULT_STICKER_SHEET,
      size: "a5",
      peel: "none",
      marks: false,
    });
    assert.ok(sheet.count > 1);
  });
});
