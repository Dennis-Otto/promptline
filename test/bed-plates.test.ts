import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { laserPlatesHtml } from "../src/renderer/laser-sheet.ts";
import { layerTransform, liveHole } from "../src/renderer/live-view.ts";
import { stepLabel } from "../src/renderer/step-labels.ts";
import {
  type Bed,
  type BedPhoto,
  bedOnPlate,
  bedProblem,
  movedBed,
  movedLoops,
  photographedBed,
} from "../src/shared/document/bed.ts";
import {
  freeHolders,
  keepHoldersFreeEdit,
  pieceAt,
  pieceOutlinesEdit,
} from "../src/shared/document/bed-shapes.ts";
import { checkDocument } from "../src/shared/document/check.ts";
import { freeRectangle } from "../src/shared/document/measure.ts";
import {
  bedPlate,
  canvasBed,
  canvasZone,
  createDocument,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import {
  materialDesign,
  onMaterialEdit,
  piecesOnBed,
} from "../src/shared/document/pieces.ts";
import {
  plateDocument,
  plateOf,
  removePlateEdit,
} from "../src/shared/document/plates.ts";
import { fillEdit } from "../src/shared/document/svg-files.ts";
import type { LivePlace } from "../src/shared/live.ts";
import { phoneCanvas } from "../src/shared/phone.ts";

/** A square of 100 mm plates lies 120 mm from the one before it, with the space between. */
const STRIDE = 120;
/** How far the second row of plates lies under the first. */
const DOWN = 140;

/** A photo of the bed of 100 × 100 mm at the corner of the artboard. */
const PHOTO: BedPhoto = {
  src: "data:image/png;base64,AAAA",
  x: -5,
  y: -5,
  width: 110,
  height: 110,
  taken: "2026-12-10T12:00:00Z",
  camera: "far",
  thickness: 3,
};

/** A square loop of a side from a corner. */
function square(x: number, y: number, side: number): [number, number][] {
  return [
    [x, y],
    [x + side, y],
    [x + side, y + side],
    [x, y + side],
  ];
}

/** A rectangle object of a side at a place on the canvas. */
function rect(id: string, x: number, y: number, side: number): DrawObject {
  return {
    id,
    kind: "rect",
    name: id,
    transform: [1, 0, 0, 1, x, y],
    style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
    process: null,
    width: side,
    height: side,
    cornerRadius: 0,
  } as DrawObject;
}

/** The bed of a photo with a piece of 40 mm at 10, 10 and a clamp, its heights too. */
const BED: Bed = {
  shown: true,
  kept: false,
  photo: PHOTO,
  zone: [square(10, 10, 40)],
  pieces: [[square(10, 10, 40)]],
  holders: [[square(60, 60, 10)]],
  heights: [{ x: 30, y: 30, height: 49.3 }],
};

/** Three plates of 100 × 100 mm with objects as given and the bed under a plate. */
function platesWith(
  plate: number,
  objects: readonly DrawObject[] = [],
  bed: Bed = BED,
): Document {
  const blank = createDocument({ width: 100, height: 100 });
  const layer = blank.layers[0]?.id as string;
  return applyAll(blank, [
    { type: "set-plates", plates: 3 },
    { type: "update-layer", id: layer, patch: { process: "cut" } },
    ...objects.map(
      (object, index) =>
        ({ type: "add-object", layer, index, object }) as Operation,
    ),
    { type: "set-bed", bed: bedOnPlate(bed, plate) },
  ]).document;
}

describe("the photo of the bed under any plate", () => {
  it("says which plate it lies under, the first where it says none", () => {
    assert.equal(bedProblem({ ...BED, plate: 2 }), null);
    for (const plate of [-1, 1.5, "2"]) {
      assert.equal(
        bedProblem({ ...BED, plate }),
        "the plate of the bed is a whole number from 0",
      );
    }
    assert.equal(bedPlate(createDocument()), 0);
    assert.equal(bedPlate(platesWith(0)), 0);
    assert.equal(bedPlate(platesWith(2)), 2);
    // Fewer plates now: the last.
    const fewer = applyAll(platesWith(2), [
      { type: "set-plates", plates: 2 },
    ]).document;
    assert.equal(bedPlate(fewer), 1);
  });

  it("lays a new photo under the plate given, and one made again where it was", () => {
    const first = photographedBed(undefined, PHOTO, []);
    assert.equal(first.plate, undefined);
    const second = photographedBed(first, PHOTO, [], undefined, undefined, 2);
    assert.equal(second.plate, 2);
    // Made straight again, it stays under its plate.
    assert.equal(photographedBed(second, PHOTO, []).plate, 2);
    assert.equal(
      photographedBed(second, PHOTO, [], [], undefined, 0).plate,
      undefined,
    );
    assert.deepEqual(bedOnPlate({ ...BED, plate: 2 }, 0), BED);
    assert.deepEqual(bedOnPlate(BED, 1), { ...BED, plate: 1 });
  });

  it("moves the photo and all it found across together", () => {
    assert.deepEqual(movedLoops([square(0, 0, 1)], 5, 0), [square(5, 0, 1)]);
    const moved = movedBed(BED, STRIDE, DOWN);
    assert.equal(moved.photo?.x, PHOTO.x + STRIDE);
    assert.equal(moved.photo?.y, PHOTO.y + DOWN);
    assert.deepEqual(moved.zone, [square(10 + STRIDE, 10 + DOWN, 40)]);
    assert.deepEqual(moved.pieces, [[square(10 + STRIDE, 10 + DOWN, 40)]]);
    assert.deepEqual(moved.holders, [[square(60 + STRIDE, 60 + DOWN, 10)]]);
    assert.deepEqual(moved.heights, [
      { x: 30 + STRIDE, y: 30 + DOWN, height: 49.3 },
    ]);
    // The pieces that the heights were measured on with them.
    const on = { height: 49.3, material: null, thickness: 3 };
    assert.deepEqual(
      movedBed(
        {
          ...BED,
          measuredOn: {
            ...on,
            pieces: [{ x: 10, y: 10, width: 40, height: 40 }],
          },
        },
        STRIDE,
        DOWN,
      ).measuredOn,
      {
        ...on,
        pieces: [{ x: 10 + STRIDE, y: 10 + DOWN, width: 40, height: 40 }],
      },
    );
    // A bed of heights alone has nothing else to move.
    assert.deepEqual(movedBed({ shown: true, kept: false }, STRIDE, DOWN), {
      shown: true,
      kept: false,
    });
  });

  it("lies on the canvas under its plate, the same bed while nothing changes", () => {
    assert.equal(canvasBed(createDocument()), undefined);
    const first = platesWith(0);
    assert.equal(canvasBed(first), first.bed);
    const third = platesWith(2);
    const lying = canvasBed(third) as Bed;
    assert.equal(lying.photo?.x, PHOTO.x + 2 * STRIDE);
    assert.equal(canvasBed(third), lying);
    assert.deepEqual(canvasZone(third), [square(10 + 2 * STRIDE, 10, 40)]);
    // A wider artboard moves it further.
    const wider = applyAll(third, [
      { type: "set-artboard", artboard: { width: 200, height: 100 } },
    ]).document;
    assert.equal(canvasBed(wider)?.photo?.x, PHOTO.x + 2 * 220);
    assert.equal(canvasZone(createDocument()), undefined);
  });

  it("goes into xTool Studio with its plate, and no other", () => {
    const document = platesWith(1, [rect("a", STRIDE + 20, 20, 10)]);
    const second = plateDocument(document, 1);
    assert.deepEqual(second.bed, BED);
    assert.equal(plateDocument(document, 0).bed, undefined);
    assert.equal(plateDocument(document, 2).bed, undefined);
    assert.equal(plateDocument(createDocument(), 0).bed, undefined);
  });

  it("moves with its plate where an empty plate before it goes", () => {
    const document = platesWith(2);
    const removed = removePlateEdit(document, 0);
    assert.ok(removed);
    const after = applyAll(document, removed.operations).document;
    assert.equal(bedPlate(after), 1);
    // A plate after it leaves it where it is.
    const later = removePlateEdit(platesWith(1), 2);
    assert.ok(later);
    assert.equal(
      bedPlate(applyAll(platesWith(1), later.operations).document),
      1,
    );
    assert.ok(
      (removePlateEdit(platesWith(0), 1)?.operations ?? []).every(
        (operation) => operation.type !== "set-bed",
      ),
    );
  });

  it("checks what lies off the material on its plate only", () => {
    const off = [rect("off", 70, 70, 10), rect("there", STRIDE + 70, 70, 10)];
    const offMaterial = (document: Document) =>
      checkDocument(document)
        .filter((finding) => finding.kind === "off-material")
        .flatMap((finding) => finding.ids);
    assert.deepEqual(offMaterial(platesWith(0, off)), ["off"]);
    assert.deepEqual(offMaterial(platesWith(1, off)), ["there"]);
    // On the material of its plate, nothing.
    const on = [rect("on", STRIDE + 20, 20, 10)];
    assert.deepEqual(offMaterial(platesWith(1, on)), []);
  });

  it("finds the free rest of its plate in the zone", () => {
    const document = platesWith(1);
    const there = freeRectangle(document, 1);
    assert.ok(there);
    assert.ok(there.x >= STRIDE + 10 && there.x + there.width <= STRIDE + 50);
    // The first plate has no material zone now: all of it is free.
    const first = freeRectangle(document, 0);
    assert.ok(first && first.width > 90 && first.height > 90);
  });

  it("places the design of a plate onto the material of its photo", () => {
    const design = [
      rect("first", 5, 5, 10),
      rect("third", 2 * STRIDE + 5, 5, 10),
    ];
    const document = platesWith(2, design);
    assert.deepEqual(materialDesign(document, []), ["first", "third"]);
    assert.deepEqual(materialDesign(document, [], 2), ["third"]);
    assert.deepEqual(materialDesign(document, ["first"], 2), ["first"]);
    assert.equal(piecesOnBed(document).length, 1);
    const laid = onMaterialEdit(document, ["third"]);
    assert.ok(laid.fits);
    const after = applyAll(document, laid.operations).document;
    assert.equal(plateOf(after, "third"), 2);
    const [, , , , x, y] = (after.objects.third as DrawObject).transform;
    // Onto the middle of the piece, under the third plate.
    assert.ok(Math.abs(x - (2 * STRIDE + 25)) < 0.5, String(x));
    assert.ok(Math.abs(y - 25) < 0.5, String(y));
  });

  it("outlines the pieces and keeps the holders free where they lie on the canvas", () => {
    const document = platesWith(1);
    assert.equal(pieceAt(canvasBed(document), [STRIDE + 30, 30]), 1);
    assert.equal(pieceAt(canvasBed(document), [30, 30]), null);
    const outlined = pieceOutlinesEdit(document);
    const after = applyAll(document, outlined.operations).document;
    assert.ok(
      outlined.ids.every((id) => plateOf(after, id) === 1),
      "the outline lies on the second plate",
    );
    assert.deepEqual(freeHolders(document), [1]);
    const kept = keepHoldersFreeEdit(document);
    const free = applyAll(document, kept.operations).document;
    assert.ok(kept.ids.every((id) => plateOf(free, id) === 1));
    assert.deepEqual(freeHolders(free), []);
  });

  it("fills SVG files onto the plate whose material the zone is", () => {
    const file = {
      name: "dot.svg",
      markup:
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" width="10mm" height="10mm"><rect width="10" height="10"/></svg>',
    };
    const document = platesWith(2);
    const laid: number[] = [];
    const made = fillEdit(document, [file], 10, {}, (shown) =>
      laid.push(
        Object.keys(shown.objects).filter((id) => plateOf(shown, id) === 2)
          .length,
      ),
    );
    assert.ok(laid.length > 0 && laid.every((count) => count > 0));
    const after = applyAll(document, made.operations).document;
    assert.ok(made.members.every((id) => plateOf(after, id) === 2));
    // On the first plate, where the photo lies, it stays there.
    const first = platesWith(0);
    const there = fillEdit(first, [file], 10);
    const placed = applyAll(first, there.operations).document;
    assert.ok(there.members.every((id) => plateOf(placed, id) === 0));
  });

  it("shows on the phone under its plate", () => {
    assert.equal(phoneCanvas(platesWith(1)).photo?.x, PHOTO.x + STRIDE);
    assert.equal(phoneCanvas(platesWith(0)).photo?.x, PHOTO.x);
    // The toggle Photo/Scan of the window hides it, not what an older drawing said.
    assert.equal(phoneCanvas(platesWith(1), false).photo, null);
    assert.equal(
      phoneCanvas(platesWith(1, [], { ...BED, shown: false })).photo?.x,
      PHOTO.x + STRIDE,
    );
  });

  it("lays the live video under the plate shown", () => {
    const place = {
      camera: "far",
      x: -5,
      y: 0,
      width: 110,
      height: 100,
      columns: 1,
      rows: 1,
      points: [0, 0, 110, 0, 0, 100, 110, 100],
      uv: [0, 0, 1, 0, 0, 1, 1, 1],
    } as LivePlace;
    const view = { scale: 2, offsetX: 10, offsetY: 4 } as Parameters<
      typeof layerTransform
    >[1];
    assert.equal(
      layerTransform(place, view, 1, [STRIDE, DOWN]),
      layerTransform(
        { ...place, x: place.x + STRIDE, y: place.y + DOWN },
        view,
        1,
      ),
    );
    const status = { state: "live", camera: "far", place } as const;
    assert.deepEqual(liveHole(true, status, "far", [STRIDE, DOWN]), {
      x: STRIDE - 5,
      y: DOWN,
      width: 110,
      height: 100,
    });
    assert.equal(liveHole(true, status, "far")?.x, -5);
  });

  it("offers to lay the photo under the plate shown where it lies under another", () => {
    const plate = { at: 1, of: 3, what: "2 objects" };
    const elsewhere = laserPlatesHtml({ ...plate, bed: 0 }, "de");
    assert.match(elsewhere, /Das Foto des Betts liegt unter Platte 1\./);
    assert.match(
      elsewhere,
      /data-laser="bed-here" class="laser-step-button">Unter Platte 2 legen</,
    );
    assert.doesNotMatch(
      laserPlatesHtml({ ...plate, bed: 1 }, "de"),
      /bed-here/,
    );
    assert.equal(
      stepLabel("Move the bed photo to plate 2", "de"),
      "Bettfoto unter Platte 2 legen",
    );
    assert.doesNotMatch(laserPlatesHtml(plate, "en"), /bed-here/);
    assert.match(
      laserPlatesHtml({ ...plate, bed: 2 }, "en", " disabled"),
      /data-laser="bed-here" class="laser-step-button" disabled>Move It Under Plate 2</,
    );
  });
});
