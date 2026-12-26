import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { inlineWork, type JobName } from "../src/main/work/jobs.ts";
import type { Capture } from "../src/main/x1/laser.ts";
import { HOLDER_COLOR } from "../src/renderer/canvas/draw.ts";
import {
  laserSheetHtml,
  laserSheetState,
} from "../src/renderer/laser-sheet.ts";
import { contextMenu, MENU_COMMANDS } from "../src/renderer/menu.ts";
import { stepLabel } from "../src/renderer/step-labels.ts";
import {
  boundedPieces,
  boundedZone,
  foundAgain,
  onBed,
} from "../src/shared/camera/found.ts";
import type { Rgba } from "../src/shared/camera/lens.ts";
import type { Piece } from "../src/shared/camera/material.ts";
import {
  type Bed,
  type BedPhoto,
  type BedShape,
  bedProblem,
  inZone,
  MAX_BED_SHAPES,
  MAX_ZONE_LOOPS,
  MAX_ZONE_POINTS,
  type Point,
  photographedBed,
  readingOrder,
} from "../src/shared/document/bed.ts";
import {
  BED_SHAPE_NAMES,
  freeHolders,
  HOLDER_MARGIN,
  keepHoldersFreeEdit,
  noHoldersEdit,
  pieceAt,
  pieceOutlinesEdit,
} from "../src/shared/document/bed-shapes.ts";
import { checkReport, reservedOutlines } from "../src/shared/document/check.ts";
import { History } from "../src/shared/document/history.ts";
import { MACHINES } from "../src/shared/document/machines.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import {
  bedPhoto,
  CLAMP,
  disc,
  PHOTO_SCALE,
  POPLAR,
  rectangle,
  shadowed,
} from "./bed-photos.ts";

/** A square from its top left corner in mm. */
const square = (x: number, y: number, size: number): Point[] => [
  [x, y],
  [x + size, y],
  [x + size, y + size],
  [x, y + size],
];

/** A rectangle of a width and a height around its middle, turned by degrees. */
function turned(
  cx: number,
  cy: number,
  width: number,
  height: number,
  degrees: number,
): Point[] {
  const angle = (degrees * Math.PI) / 180;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([u, v]): Point => {
    const [x, y] = [((u as number) * width) / 2, ((v as number) * height) / 2];
    return [cx + x * cos - y * sin, cy + x * sin + y * cos];
  });
}

/**
 * A bed with two pieces, the second with a hole, and two holders: a clamp turned by
 * 20° at the top edge of the first, and a square weight at the right of the second.
 */
const BED: Bed = {
  shown: true,
  kept: false,
  pieces: [[square(10, 20, 80)], [square(120, 20, 60), square(140, 40, 20)]],
  holders: [[turned(50, 20, 20, 10, 20)], [square(176, 40, 10)]],
};

/** A drawing on a bed, BED unless another is given; none for null. */
const documentOn = (bed: Bed | null = BED): Document => ({
  ...createDocument({ width: 300, height: 200 }),
  ...(bed ? { bed } : {}),
});

/** A board of poplar, held by white clamps at two edges and a white magnet on it. */
const CLAMPED = bedPhoto(400, 250, [
  { shape: rectangle(60, 50, 250, 160), colour: POPLAR },
  { shape: rectangle(120, 40, 20, 30), colour: CLAMP },
  { shape: rectangle(300, 120, 30, 20), colour: CLAMP },
  { shape: disc(200, 130, 9), colour: CLAMP },
]);

/** The photo of CLAMPED under a drawing, its corner at a point of the artboard. */
const clampedPhoto = (x: number, y: number): BedPhoto => ({
  src: "data:image/jpeg;base64,AAAA",
  x,
  y,
  width: 400,
  height: 250,
  taken: "2026-12-09T09:00:00.000Z",
  camera: "far",
  thickness: 3,
});

/** The box of a summary in whole mm. */
const boxOf = (found: {
  box: Record<"x" | "y" | "width" | "height", number>;
}) =>
  [found.box.x, found.box.y, found.box.width, found.box.height].map(Math.round);

/** Whether each number lies within 2 of the one expected. */
const near = (found: readonly number[], expected: readonly number[]) =>
  found.every((value, at) => Math.abs(value - (expected[at] as number)) <= 2);

describe("the pieces and holders of the bed", () => {
  it("keeps them with the bed, and refuses wrong ones", () => {
    assert.equal(bedProblem(BED), null);
    const loop = (points: number): Point[] =>
      Array.from({ length: points }, (_, at) => [at, at % 7]);
    for (const [bed, problem] of [
      [
        { ...BED, pieces: "none" },
        /pieces of the bed are a list of at most 200/,
      ],
      [
        {
          ...BED,
          holders: Array.from({ length: MAX_BED_SHAPES + 1 }, () => [
            square(0, 0, 1),
          ]),
        },
        /holders of the bed are a list/,
      ],
      [{ ...BED, holders: [[]] }, /it has a loop or more/],
      [{ ...BED, holders: [5] }, /it has a loop or more/],
      [{ ...BED, pieces: [[loop(2)]] }, /3 points or more/],
      [
        {
          ...BED,
          pieces: [
            [loop(MAX_ZONE_POINTS / 2 + 1)],
            [loop(MAX_ZONE_POINTS / 2 + 1)],
          ],
        },
        /pieces of the bed have at most 50000 points/,
      ],
    ] as const) {
      assert.match(bedProblem(bed) ?? "", problem);
    }
  });

  it("takes the pieces and holders of a new photo, never those of an older one", () => {
    const photo = clampedPhoto(0, 0);
    const outlines = {
      pieces: BED.pieces ?? [],
      holders: BED.holders ?? [],
    };
    const taken = photographedBed(undefined, photo, [], undefined, outlines);
    assert.deepEqual(taken.pieces, BED.pieces);
    assert.deepEqual(taken.holders, BED.holders);
    for (const again of [
      photographedBed(taken, photo, []),
      photographedBed(taken, photo, [], undefined, {
        pieces: [],
        holders: [],
      }),
    ]) {
      assert.equal(again.pieces, undefined);
      assert.equal(again.holders, undefined);
    }
  });

  it("keeps a zone set by hand while the same material lies there, and takes the zone found for another", () => {
    const photo = clampedPhoto(0, 0);
    const sheet = [square(100, 100, 100)];
    const found = [square(10, 10, 5)];
    const byHand: Bed = {
      shown: true,
      kept: false,
      photo,
      zone: sheet,
      zoneBy: "user",
      pieces: [[square(20, 20, 40)]],
    };
    const taken = (
      before: Bed,
      pieces: readonly BedShape[] | undefined,
      plate?: number,
      on = photo,
    ) => {
      const bed = photographedBed(
        before,
        on,
        found,
        undefined,
        pieces && { pieces, holders: [] },
        plate,
      );
      assert.equal(bedProblem(bed), null);
      return bed.zoneBy === "user" ? "by hand" : "found";
    };
    // The bed is as it was: what the photo shows of it lies where it lay.
    assert.equal(taken(byHand, [[square(21, 20, 40)]]), "by hand");
    // Clear acrylic, which no photo shows, before a photo and after it.
    const { pieces: _pieces, photo: _photo, ...clear } = byHand;
    assert.equal(taken(clear, []), "by hand");
    assert.equal(taken({ ...clear, photo }, undefined), "by hand");
    // The zone corrected on a board that each photo finds a little otherwise.
    assert.equal(
      taken(byHand, [[square(97, 96, 110)], [square(300, 10, 20)]]),
      "by hand",
    );
    // Other material: none under the zone, a far larger board, one that it hangs over.
    assert.equal(taken(byHand, []), "found");
    assert.equal(taken(byHand, [[square(300, 20, 40)]]), "found");
    assert.equal(taken(byHand, [[square(0, 0, 300)]]), "found");
    for (const [x, y] of [
      [120, 100],
      [100, 120],
      [80, 100],
      [100, 80],
    ] as const) {
      assert.equal(taken(byHand, [[square(x, y, 100)]]), "found");
    }
    // Under another plate, and on the bed of another machine.
    assert.equal(taken(byHand, byHand.pieces, 1), "found");
    assert.equal(
      taken(byHand, byHand.pieces, 0, { ...photo, camera: "scan" }),
      "found",
    );
    assert.equal(
      taken(byHand, byHand.pieces, 0, { ...photo, camera: "near" }),
      "by hand",
    );
    // A zone that was found never stays.
    const { zoneBy: _zoneBy, ...was } = byHand;
    assert.equal(taken(was, byHand.pieces), "found");
    assert.match(
      bedProblem({ ...byHand, zoneBy: "camera" }) ?? "",
      /says user where it was set by hand/,
    );
  });

  it("orders them as a reader goes: rows from the top, each from the left", () => {
    const box = (x: number, y: number) => ({ x, y, width: 10, height: 10 });
    const things = [box(50, 100), box(0, 4), box(80, 0), box(30, 95)];
    assert.deepEqual(
      readingOrder(things, (each) => each),
      [box(0, 4), box(80, 0), box(30, 95), box(50, 100)],
    );
  });

  it("finds them on a photo onto the artboard, numbered alike for the window, the chat and the document", () => {
    const found = onBed(CLAMPED, PHOTO_SCALE, [-10, 20]);
    assert.equal(found.pieces.length, 1);
    assert.ok(near(boxOf(found.pieces[0] as never), [50, 70, 250, 160]));
    // The clamp at the top first, then the magnet and the clamp at the right.
    assert.ok(near(boxOf(found.holders[0] as never), [110, 60, 20, 30]));
    assert.ok(near(boxOf(found.holders[1] as never), [181, 141, 18, 18]));
    assert.ok(near(boxOf(found.holders[2] as never), [290, 140, 30, 20]));
    assert.equal(found.outlines.holders.length, 3);
    // The outlines lie where the summaries say, on the artboard.
    assert.ok(inZone(found.outlines.holders[1] ?? [], [190, 150]));
    assert.ok(inZone(found.outlines.pieces[0] ?? [], [100, 100]));
    assert.ok(!inZone(found.outlines.pieces[0] ?? [], [190, 150]));
    assert.ok(inZone(found.zone, [100, 100]));
    // The largest piece first in what was found, from the photo's corner.
    assert.equal(Math.round(found.found.pieces[0]?.box.x ?? 0), 60);
  });

  it("finds them again on the photo under the drawing, an X1's within its reach and a C1's without the mat", () => {
    const x1 = MACHINES[0] as { width: number; height: number };
    assert.equal(
      foundAgain(clampedPhoto(0, 0), () => null, x1),
      null,
    );
    const again = foundAgain(clampedPhoto(-10, -5), () => CLAMPED, x1);
    assert.ok(again);
    assert.equal(again.pieces.length, 1);
    assert.equal(again.holders.length, 3);
    // Only within the laser's reach from the artboard's corner: the reach cuts nothing here.
    assert.ok(near(boxOf(again.pieces[0] as never), [50, 45, 250, 160]));
    const narrow = foundAgain(clampedPhoto(-10, -5), () => CLAMPED, {
      width: 200,
      height: 300,
    });
    assert.ok(narrow);
    assert.ok((narrow.pieces[0]?.box.width ?? 0) <= 151);
    // A scan of the C1: a card on the mat, where its grid shows, and a card covering all.
    const scan = (paint: (x: number, y: number) => readonly number[]): Rgba => {
      const [width, height] = [400, 320];
      const data = new Uint8ClampedArray(width * height * 4);
      for (let at = 0; at < width * height; at += 1) {
        data.set(
          [
            ...paint(
              ((at % width) + 0.5) / 2,
              (Math.floor(at / width) + 0.5) / 2,
            ),
            255,
          ],
          at * 4,
        );
      }
      return { data, width, height };
    };
    const line = (t: number) =>
      t > 1 && Math.abs(t - Math.round(t / 25.4) * 25.4) < 0.3;
    const card = (x: number, y: number) =>
      x > 20 && x < 180 && y > 20 && y < 140;
    const scanPhoto: BedPhoto = {
      ...clampedPhoto(0, 0),
      width: 200,
      height: 160,
      camera: "scan",
      thickness: 0,
    };
    const onMat = foundAgain(
      scanPhoto,
      () =>
        scan((x, y) =>
          card(x, y)
            ? [220, 215, 195]
            : line(x) || line(y)
              ? [200, 200, 215]
              : [140, 140, 170],
        ),
      x1,
    );
    assert.equal(onMat?.pieces.length, 1);
    assert.ok(near(boxOf(onMat?.pieces[0] as never), [20, 20, 160, 120]));
    assert.deepEqual(onMat?.holders, []);
    const covered = foundAgain(
      scanPhoto,
      () => scan(() => [220, 215, 195]),
      x1,
    );
    assert.equal(covered?.pieces.length, 1);
  });
});

describe("what a bed keeps of a photo of any material", () => {
  /** A square loop from its corner, its side in mm, with as many points as asked. */
  const square = (x: number, y: number, side: number, points = 4): Point[] =>
    Array.from({ length: points }, (_, at): Point => {
      const along = (at / points) * 4;
      const [edge, part] = [Math.floor(along), along % 1];
      const corners: Point[] = [
        [x, y],
        [x + side, y],
        [x + side, y + side],
        [x, y + side],
      ];
      const [from, to] = [corners[edge], corners[(edge + 1) % 4]] as [
        Point,
        Point,
      ];
      return [
        from[0] + (to[0] - from[0]) * part,
        from[1] + (to[1] - from[1]) * part,
      ];
    });
  const pieceOf = (loops: Point[][], area = 100): Piece => ({
    loops,
    area,
    box: { x: 0, y: 0, width: 10, height: 10 },
    grey: 200,
  });

  it("keeps the largest loops of a zone, in their order, and none of fewer than 3 points", () => {
    const many = Array.from({ length: MAX_ZONE_LOOPS + 100 }, (_, at) =>
      square(at, 0, 1 + at / 1000),
    );
    const kept = boundedZone([
      [
        [0, 0],
        [1, 1],
      ],
      ...many,
    ]);
    assert.equal(kept.length, MAX_ZONE_LOOPS);
    // The 100 smallest, the first ones, are left out; the rest keep their order.
    assert.deepEqual(kept[0], many[100]);
    assert.deepEqual(kept.at(-1), many.at(-1));
    // Of loops too many points for one zone, the largest that still fit.
    const large = square(0, 0, 100, 30_000);
    const larger = square(0, 0, 200, 30_000);
    const small = square(0, 0, 1, 10_000);
    assert.deepEqual(boundedZone([large, small, larger]), [small, larger]);
  });

  it("keeps of each piece its outline and its largest holes, the largest pieces first", () => {
    const outline = square(0, 0, 500, 40);
    const holes = Array.from({ length: MAX_ZONE_LOOPS + 200 }, (_, at) =>
      square(1 + (at % 400), 1 + Math.floor(at / 400) * 2, 0.5 + at / 10_000),
    );
    const [cheese] = boundedPieces([
      pieceOf([...holes.slice(0, 50), outline, ...holes.slice(50)]),
    ]);
    assert.equal(cheese?.loops.length, MAX_ZONE_LOOPS);
    assert.ok(cheese?.loops.includes(outline));
    // The 201 smallest holes go, the first ones.
    assert.ok(!cheese?.loops.includes(holes[200] as Point[]));
    assert.ok(cheese?.loops.includes(holes[201] as Point[]));
    // A piece without a loop of 3 points is none; of more pieces than a bed keeps, the first.
    const pieces = Array.from({ length: MAX_BED_SHAPES + 5 }, (_, at) =>
      pieceOf([square(at * 20, 0, 10)]),
    );
    const kept = boundedPieces([
      pieceOf([
        [
          [0, 0],
          [1, 1],
        ],
      ]),
      ...pieces,
    ]);
    assert.equal(kept.length, MAX_BED_SHAPES - 1);
    assert.deepEqual(kept[0], pieces[0]);
    // Of more points than a bed keeps: the outlines that fit, then the holes that do.
    const huge = pieceOf([square(0, 0, 900, 45_000)]);
    const wide = pieceOf([square(0, 0, 800, 10_000)]);
    const holed = pieceOf([
      square(0, 0, 50, 3_000),
      square(1, 1, 5, 3_000),
      square(2, 2, 1, 1_000),
      [
        [3, 3],
        [4, 4],
      ],
    ]);
    assert.deepEqual(
      boundedPieces([huge, wide, holed]).map((piece) => piece.loops.length),
      [1, 2],
    );
  });

  it("takes a photo of a material of any grain under the drawing", () => {
    const cheese = pieceOf([
      square(0, 0, 500, 40),
      ...Array.from({ length: 900 }, (_, at) =>
        square(1 + (at % 300), 1 + Math.floor(at / 300) * 2, 0.5),
      ),
    ]);
    const [kept] = boundedPieces([cheese]);
    const outlines = { pieces: [kept?.loops ?? []], holders: [] };
    assert.equal(
      bedProblem(
        photographedBed(
          undefined,
          clampedPhoto(0, 0),
          boundedZone(cheese.loops),
          [],
          outlines,
        ),
      ),
      null,
    );
  });
});

describe("keeping the holders free", () => {
  it("covers each holder with an area kept free, turned with it, as one step", () => {
    const document = documentOn();
    assert.deepEqual(freeHolders(document), [1, 2]);
    assert.deepEqual(freeHolders(documentOn(null)), []);
    const edit = keepHoldersFreeEdit(document);
    assert.equal(edit.label, "Keep the holders free");
    assert.equal(stepLabel(edit.label, "de"), "Halter freihalten");
    assert.equal(stepLabel("Keep the holder free", "de"), "Halter freihalten");
    assert.equal(edit.ids.length, 2);
    const kept = applyAll(document, edit.operations).document;
    const [clamp, weight] = edit.ids.map((id) => kept.objects[id]);
    assert.equal(clamp?.name, "Holder 1");
    assert.equal(weight?.name, "Holder 2");
    assert.equal(clamp?.reserved, true);
    assert.equal(clamp?.helper, true);
    // Turned with the clamp, its middle on the clamp's, larger by the margin.
    assert.ok(clamp?.kind === "rect");
    assert.ok(Math.abs(Math.abs(clamp.width - clamp.height) - 10) < 0.01);
    assert.equal(Math.max(clamp.width, clamp.height), 20 + 2 * HOLDER_MARGIN);
    const areas = reservedOutlines(kept)
      .filter((line) => line.part === clamp.id)
      .map((line) => line.points);
    for (const corner of BED.holders?.[0]?.[0] ?? []) {
      assert.ok(inZone(areas, corner));
    }
    assert.ok(!inZone(areas, [50, 20 - 5 - HOLDER_MARGIN - 2]));
    // Every holder is covered now: nothing more to do.
    assert.deepEqual(freeHolders(kept), []);
    assert.deepEqual(keepHoldersFreeEdit(kept).ids, []);
    // A part on a holder is what the check finds.
    const cut = applyAll(kept, [
      {
        type: "add-layer",
        layer: {
          id: "cut",
          name: "Cut",
          visible: true,
          locked: false,
          process: "cut",
          objects: [],
        },
        index: 1,
      },
      {
        type: "add-object",
        layer: "cut",
        index: 0,
        object: {
          id: "part",
          name: "Sample A",
          kind: "rect",
          transform: [1, 0, 0, 1, 40, 15],
          width: 20,
          height: 20,
          cornerRadius: 0,
          style: DEFAULT_STYLE,
          process: null,
        },
      },
    ] as Operation[]).document;
    assert.ok(
      checkReport(cut).findings.some((finding) => finding.kind === "reserved"),
    );
  });

  it("counts each area by itself, so that no holder is covered twice where the areas overlap", () => {
    // Three clamps side by side, nearer to each other than twice the margin: the middle
    // of none lies in two areas, but that of the slim one between them does once the
    // areas of its neighbours reach over it.
    const upright = (x: number, width: number): BedShape => [
      [
        [x, 20],
        [x + width, 20],
        [x + width, 40],
        [x, 40],
      ],
    ];
    const document = documentOn({
      ...BED,
      holders: [upright(50, 10), upright(61, 1), upright(63, 10)],
    });
    const edit = keepHoldersFreeEdit(document);
    assert.equal(edit.ids.length, 3);
    const kept = applyAll(document, edit.operations).document;
    assert.deepEqual(freeHolders(kept), []);
    // Nor by its number, which the user may give again.
    assert.deepEqual(keepHoldersFreeEdit(kept, [2]).ids, []);
    // A holder far away stays open.
    assert.deepEqual(
      freeHolders(applyAll(document, edit.operations.slice(0, 1)).document)
        .length,
      1,
    );
  });

  it("takes away what is no holder, with the area kept free round it", () => {
    const document = documentOn();
    const kept = applyAll(document, keepHoldersFreeEdit(document).operations);
    const areas = Object.values(kept.document.objects);
    assert.equal(areas.length, 2);
    const edit = noHoldersEdit(kept.document, [1]);
    assert.equal(
      stepLabel(edit.label, "de"),
      "Fälschlich erkannte Halter entfernen",
    );
    const after = applyAll(kept.document, edit.operations).document;
    assert.deepEqual(after.bed?.holders, [BED.holders?.[1]]);
    assert.deepEqual(
      Object.values(after.objects).map(({ name }) => name),
      ["Holder 2"],
    );
    // All of them: the bed has none then.
    const none = applyAll(after, noHoldersEdit(after, [1]).operations).document;
    assert.equal(none.bed?.holders, undefined);
    assert.deepEqual(none.objects, {});
    assert.throws(() => noHoldersEdit(none, [1]), /1 is no number of a holder/);
    assert.throws(
      () => noHoldersEdit(documentOn(null), [1]),
      /1 is no number of a holder/,
    );
  });

  it("covers the holders asked for by number, on the layer asked for, named in the language of the window", () => {
    const document = documentOn();
    const edit = keepHoldersFreeEdit(document, [2, 2], "layer-1", {
      holder: "Halter",
      outline: "Umriss Stück",
    });
    assert.equal(edit.label, "Keep the holder free");
    const kept = applyAll(document, edit.operations).document;
    assert.equal(kept.objects[edit.ids[0] as string]?.name, "Halter 2");
    assert.deepEqual(freeHolders(kept), [1]);
    for (const [numbers, problem] of [
      [[3], /3 is no number of a holder on the photo of the bed, which has 2/],
      [[0], /0 is no number/],
      [[1.5], /1.5 is no number/],
    ] as const) {
      assert.throws(() => keepHoldersFreeEdit(document, numbers), problem);
    }
    assert.throws(
      () => keepHoldersFreeEdit(document, [1], "layer-9"),
      /layer-9 is no layer/,
    );
    const locked = applyAll(document, [
      { type: "update-layer", id: "layer-1", patch: { locked: true } },
    ]).document;
    assert.throws(() => keepHoldersFreeEdit(locked), /Every layer is locked/);
    // Without a layer named, on one that shows, as nobody sees what lands on a hidden one.
    const hidden = applyAll(document, [
      {
        type: "add-layer",
        layer: {
          id: "hidden",
          name: "Hidden",
          visible: false,
          locked: false,
          process: "none",
          objects: [],
        },
        index: 1,
      },
    ]).document;
    const [placed] = keepHoldersFreeEdit(hidden).operations;
    assert.equal(placed?.type === "add-object" && placed.layer, "layer-1");
    assert.throws(
      () => keepHoldersFreeEdit(documentOn({ shown: true, kept: false })),
      /found no holders/,
    );
  });
});

describe("the outline of a piece as a path", () => {
  it("draws each piece's outline with its holes, as one step, the piece under a point by its number", () => {
    const document = documentOn();
    assert.equal(pieceAt(BED, [50, 50]), 1);
    assert.equal(pieceAt(BED, [125, 25]), 2);
    // In the hole of the second piece, and beside both.
    assert.equal(pieceAt(BED, [150, 50]), null);
    assert.equal(pieceAt(undefined, [50, 50]), null);
    const all = pieceOutlinesEdit(document);
    assert.equal(all.label, "Outlines as paths");
    assert.equal(stepLabel(all.label, "de"), "Umrisse als Pfade");
    const drawn = applyAll(document, all.operations).document;
    const [first, second] = all.ids.map((id) => drawn.objects[id]);
    assert.ok(first?.kind === "path" && second?.kind === "path");
    assert.equal(first.name, `${BED_SHAPE_NAMES.outline} 1`);
    assert.equal(first.d, "M10 20 L90 20 L90 100 L10 100 Z");
    assert.equal(second.d.match(/M/g)?.length, 2);
    const one = pieceOutlinesEdit(document, [2], "layer-1", {
      holder: "Halter",
      outline: "Umriss Stück",
    });
    assert.equal(one.label, "Outline of a piece as path");
    assert.equal(stepLabel(one.label, "de"), "Umriss als Pfad");
    assert.equal(
      applyAll(document, one.operations).document.objects[one.ids[0] as string]
        ?.name,
      "Umriss Stück 2",
    );
    assert.throws(
      () => pieceOutlinesEdit(document, [3]),
      /3 is no number of a piece/,
    );
    assert.throws(
      () => pieceOutlinesEdit(documentOn({ shown: true, kept: false })),
      /found no pieces/,
    );
  });
});

describe("the window", () => {
  it("offers the outlines and the holders in the context menu of the canvas", () => {
    const state = {
      selected: 0,
      canPaste: false,
      gridShown: false,
      snapping: false,
    };
    const ids = (items: ReturnType<typeof contextMenu>) =>
      items.flatMap((item) => ("id" in item ? [item.id] : []));
    assert.ok(
      !ids(contextMenu(state)).some((id) =>
        ["outline-piece", "outline-pieces", "keep-holders"].includes(id),
      ),
    );
    const items = contextMenu(
      { ...state, pieceHere: true, pieces: true, holders: true },
      "de",
    );
    const labels = items.flatMap((item) =>
      "id" in item ? [[item.id, item.label]] : [],
    );
    for (const pair of [
      ["outline-piece", "Umriss als Pfad"],
      ["outline-pieces", "Alle Umrisse als Pfade"],
      ["keep-holders", "Halter freihalten"],
    ]) {
      assert.ok(MENU_COMMANDS.includes(pair[0] as never));
      assert.ok(
        labels.some(([id, label]) => id === pair[0] && label === pair[1]),
      );
    }
    assert.ok(
      ids(contextMenu({ ...state, pieces: true })).includes("outline-pieces"),
    );
  });

  it("shows the holders in the sheet of the X1 with the button that keeps them free", () => {
    const paired = {
      paired: true,
      ip: "192.168.1.20",
      name: "X1",
      serial: "S",
      busy: false,
    };
    const unpaired = { ...paired, paired: false, ip: null, name: null };
    const state = laserSheetState(
      { x1: paired, c1: unpaired, o1: unpaired },
      null,
    );
    const open = laserSheetHtml(state, BED, "de");
    assert.match(open, /2 Halter auf dem Foto/);
    assert.match(open, /data-laser="keep-holders"[^>]*>Halter freihalten</);
    const kept = laserSheetHtml({ ...state, openHolders: 0 }, BED, "en");
    assert.match(kept, /The 2 holders on the photo are kept free\./);
    assert.doesNotMatch(kept, /keep-holders/);
    assert.doesNotMatch(
      laserSheetHtml(state, { shown: true, kept: false }),
      /laser-holders/,
    );
    assert.equal(HOLDER_COLOR, "#ff9f0a");
  });
});

describe("the tools of the chat", () => {
  const call = async (
    workspace: Workspace,
    name: string,
    args: Record<string, unknown> = {},
  ) => {
    const tool = TOOLS.find((each) => each.name === name);
    assert.ok(tool, name);
    return (await tool.run(workspace, args as never)) as Record<string, never>;
  };

  it("hear of every piece and holder of a photo, keep the holders free and draw the outlines", async () => {
    const found = onBed(CLAMPED, PHOTO_SCALE, [0, 0]);
    const capture: Capture = {
      photo: clampedPhoto(0, 0),
      zone: found.zone,
      pieces: found.pieces,
      holders: found.holders,
      outlines: found.outlines,
      material: null,
    };
    const history = new History(documentOn(null));
    const workspace: Workspace = {
      history,
      client: "Test agent",
      changed: () => {},
      laser: {
        status: () => ({
          paired: true,
          ip: "192.168.1.20",
          name: "X1",
          serial: null,
          busy: false,
        }),
        capture: async () => capture,
      } as never,
    };
    const shot = (await call(workspace, "capture_bed", {
      thickness: 3,
      measure: false,
    })) as unknown as { text: string };
    assert.match(
      shot.text,
      /Material found, 1 piece\(s\) in the order that a reader goes/,
    );
    assert.match(shot.text, /Holders found, such as clamps/);
    assert.match(shot.text, /reserve_area with holders: true/);
    assert.equal(history.document.bed?.holders?.length, 3);
    assert.equal(history.document.bed?.pieces?.length, 1);
    const read = (await call(workspace, "read_bed")) as unknown as {
      pieces: {
        number: number;
        area: number;
        holes: number;
        outline: Point[];
      }[];
      holders: { number: number; keptFree: boolean; box: { x: number } }[];
    };
    assert.equal(read.pieces[0]?.number, 1);
    assert.equal(read.pieces[0]?.holes, 1);
    assert.ok((read.pieces[0]?.outline.length ?? 0) >= 8);
    assert.deepEqual(
      read.holders.map(({ number, keptFree }) => [number, keptFree]),
      [
        [1, false],
        [2, false],
        [3, false],
      ],
    );
    assert.deepEqual(await call(workspace, "reserve_area", { holders: [3] }), {
      ids: ["reserved-1"],
    });
    const rest = (await call(workspace, "reserve_area", {
      holders: true,
    })) as unknown as { ids: string[] };
    assert.equal(rest.ids.length, 2);
    assert.equal(history.steps.at(-1)?.label, "Keep the holders free");
    assert.deepEqual(await call(workspace, "reserve_area", { holders: true }), {
      ids: [],
      note: "An area kept free covers every holder already.",
    });
    const after = (await call(workspace, "read_bed")) as unknown as {
      holders: { keptFree: boolean }[];
    };
    assert.ok(after.holders.every(({ keptFree }) => keptFree));
    // set_bed_photo answers in short, with how many were found and kept free.
    assert.deepEqual(
      (await call(workspace, "set_bed_photo", { kept: true })) as unknown as {
        pieces: number;
        holders: number;
        keptFree: number;
      },
      {
        ...((await call(workspace, "set_bed_photo", {})) as object),
        pieces: 1,
        holders: 3,
        keptFree: 3,
      },
    );
    const outlined = (await call(workspace, "outline_pieces")) as unknown as {
      ids: string[];
    };
    assert.equal(outlined.ids.length, 1);
    assert.equal(
      history.document.objects[outlined.ids[0] as string]?.name,
      "Outline of piece 1",
    );
    await assert.rejects(
      async () => call(workspace, "outline_pieces", { pieces: [2] }),
      /2 is no number of a piece/,
    );
    // Onto a layer by its name, as the panel of the layers shows it.
    const top = history.document.layers.at(-1) as { id: string; name: string };
    const named = (await call(workspace, "outline_pieces", {
      layer: ` ${top.name.toUpperCase()} `,
    })) as unknown as { ids: string[] };
    assert.ok(
      history.document.layers
        .find((layer) => layer.id === top.id)
        ?.objects.includes(named.ids[0] as string),
    );
  });

  it("send no job to xTool Studio while a holder isn't kept free or a part lies on one", async () => {
    const opened: number[] = [];
    const base = documentOn();
    // A part to cut right on the clamp at the top edge of the first piece.
    const part: DrawObject = {
      id: "part",
      name: "Lid",
      kind: "rect",
      transform: [1, 0, 0, 1, 40, 12],
      width: 20,
      height: 20,
      cornerRadius: 0,
      style: DEFAULT_STYLE,
      process: null,
    } as DrawObject;
    const history = new History({
      ...base,
      layers: base.layers.map((layer) => ({
        ...layer,
        process: "cut",
        laser: { power: 60, speed: 10, passes: 1 },
        objects: ["part"],
      })),
      objects: { part },
    });
    const workspace: Workspace = {
      history,
      client: "Test agent",
      changed: () => {},
      openInXtool: async (plate) => {
        opened.push(plate);
        return { tab: "Lid" };
      },
    };
    // The clamp under the part, not the weight that lies far from it.
    await assert.rejects(
      async () => call(workspace, "open_in_xtool"),
      /parts lie on one or nearer to it than 3 mm: Lid on holder 1\. Keep the holders free with reserve_area and holders: true, then move/,
    );
    assert.equal(history.document.objects["reserved-1"], undefined);
    await call(workspace, "reserve_area", { holders: true });
    for (const each of [workspace, { ...workspace, machines: () => [] }]) {
      await assert.rejects(
        async () => call(each, "open_in_xtool"),
        /Parts lie on an area kept free, such as a clamp, or nearer to it than 1 mm: Lid\. Move them off first/,
      );
    }
    assert.deepEqual(opened, []);
    // Moved off the clamp, the job goes.
    history.commit({
      label: "Move",
      author: { kind: "user" },
      operations: [
        {
          type: "update-object",
          id: "part",
          patch: { transform: [1, 0, 0, 1, 30, 60] },
        },
      ],
    });
    assert.deepEqual(await call(workspace, "open_in_xtool"), {
      opened: true,
      plate: 1,
      plates: 1,
      tab: "Lid",
    });
    assert.deepEqual(opened, [0]);
  });

  it("send a job that stays away from every holder, and one whose false holder was taken away", async () => {
    const base = documentOn();
    const part = (id: string, name: string, x: number, y: number) =>
      ({
        id,
        name,
        kind: "rect",
        transform: [1, 0, 0, 1, x, y],
        width: 20,
        height: 20,
        cornerRadius: 0,
        style: DEFAULT_STYLE,
        process: null,
      }) as DrawObject;
    const objects = {
      free: part("free", "Sign", 30, 60),
      held: part("held", "Lid", 40, 12),
      lying: part("lying", "Tag", 45, 15),
      mark: {
        ...part("mark", "Mark", 0, 0),
        kind: "path",
        d: "M",
      } as DrawObject,
    };
    const history = new History({
      ...base,
      layers: base.layers.map((layer) => ({
        ...layer,
        locked: true,
        process: "cut",
        laser: { power: 60, speed: 10, passes: 1 },
        objects: Object.keys(objects),
      })),
      objects,
    });
    const sent: (readonly string[] | undefined)[] = [];
    const workspace: Workspace = {
      history,
      client: "Test agent",
      changed: () => {},
      openInXtool: async (_plate, ids) => {
        sent.push(ids);
        return { tab: "Sign" };
      },
    };
    // The holders stand open, and the sign stays away from them: it goes, as does a mark
    // that has no size.
    await call(workspace, "open_in_xtool", { ids: ["free", "mark"] });
    await assert.rejects(
      async () => call(workspace, "open_in_xtool", { ids: ["held", "lying"] }),
      /mm: Lid on holder 1, Tag on holder 1\. Keep/,
    );
    // An area under another part of the drawing holds this job up no more than that.
    const areas = history.commit.bind(history);
    areas({
      label: "Unlock",
      author: { kind: "user" },
      operations: [
        { type: "update-layer", id: "layer-1", patch: { locked: false } },
      ],
    });
    await call(workspace, "reserve_area", { holders: true });
    await call(workspace, "open_in_xtool", { ids: ["free"] });
    await assert.rejects(
      async () => call(workspace, "open_in_xtool", { ids: ["held"] }),
      /Parts lie on an area kept free, .*: Lid\./,
    );
    // The user says that it is no clamp: gone, with its area.
    const after = (await call(workspace, "set_material_zone", {
      not_holders: [1],
    })) as unknown as { holders: unknown[] };
    assert.equal(after.holders.length, 1);
    await call(workspace, "open_in_xtool", { ids: ["held"] });
    assert.equal(sent.length, 3);
    // Together with the sheet, as the user says where it lies.
    const both = (await call(workspace, "set_material_zone", {
      not_holders: [1],
      rectangles: [{ x: 0, y: 0, width: 100, height: 100 }],
    })) as unknown as { holders: unknown[]; zone: { byHand: boolean } };
    assert.equal(both.holders.length, 0);
    assert.equal(both.zone.byHand, true);
  });

  it("find the material again on the photo under the drawing", async () => {
    const workspace = (bed: Bed | undefined, image: Rgba | null | undefined) =>
      ({
        history: new History(documentOn(bed ?? null)),
        client: "Test agent",
        changed: () => {},
        ...(image === undefined
          ? {}
          : {
              cutter: {
                status: () => ({ paired: false }),
                lastScan: async () => {
                  throw new Error("unused");
                },
                picture: () => image,
              },
            }),
      }) as unknown as Workspace;
    const photographed: Bed = { ...BED, photo: clampedPhoto(0, 0) };
    for (const [bed, image] of [
      [undefined, CLAMPED],
      [photographed, undefined],
      [photographed, null],
    ] as const) {
      await assert.rejects(
        async () =>
          call(workspace(bed, image), "set_material_zone", { find: true }),
        /no photo of the bed under it that Promptline reads/,
      );
    }
    const space = workspace(photographed, CLAMPED);
    const found = (await call(space, "set_material_zone", {
      find: true,
    })) as unknown as { pieces: unknown[]; holders: unknown[] };
    assert.equal(found.pieces.length, 1);
    assert.equal(found.holders.length, 3);
    assert.equal(
      space.history.steps.at(-1)?.label,
      "Find the material on the photo",
    );
    assert.equal(
      stepLabel("Find the material on the photo", "de"),
      "Material auf dem Foto finden",
    );
    // A board that a shadow parts: the edges that the photo guesses go with it.
    const half = workspace(
      photographed,
      shadowed(
        bedPhoto(400, 250, [
          { shape: rectangle(100, 50, 200, 100), colour: POPLAR },
        ]),
        200,
        4,
      ),
    );
    const guessed = (await call(half, "set_material_zone", {
      find: true,
    })) as unknown as { pieces: { sure?: boolean }[] };
    assert.deepEqual(
      guessed.pieces.map(({ sure }) => sure),
      [false, false],
    );
    assert.ok((half.history.document.bed?.unsure?.length ?? 0) > 0);
    // Another photo of the bed that comes meanwhile stays, with what was found on it.
    const later = workspace(photographed, CLAMPED);
    const finding = call(later, "set_material_zone", { find: true });
    later.history.commit({
      label: "By hand",
      author: { kind: "user" },
      operations: [{ type: "set-bed", bed: BED }],
    });
    await assert.rejects(
      async () => finding,
      /The photo under the drawing changed while its material was looked for/,
    );
    assert.equal(later.history.document.bed, BED);
    // A bare bed: nothing found, and nothing of the older photo kept.
    const bare = workspace(photographed, bedPhoto(400, 250, []));
    const none = (await call(bare, "set_material_zone", {
      find: true,
    })) as unknown as { zone: unknown; pieces: unknown[]; holders: unknown[] };
    assert.deepEqual([none.zone, none.pieces, none.holders], [null, [], []]);
  });

  it("look for the material in the thread of the work, on the bed as it is by then", async () => {
    const history = new History(
      documentOn({ ...BED, photo: clampedPhoto(0, 0) }),
    );
    const jobs: string[] = [];
    let meanwhile = () => {};
    const space = {
      history,
      client: "Test agent",
      changed: () => {},
      cutter: { status: () => ({ paired: false }), picture: () => CLAMPED },
      work: {
        run: async (name: JobName, input: never) => {
          jobs.push(name);
          const found = await inlineWork.run(name, input);
          meanwhile();
          return found;
        },
      },
    } as unknown as Workspace;
    const putBed = (bed: Bed) =>
      history.commit({
        label: "Bed",
        author: { kind: "user" },
        operations: [{ type: "set-bed", bed }],
      });
    // The user hides the photo while the thread looks at it: it stays hidden.
    meanwhile = () =>
      putBed({ ...(history.document.bed as Bed), shown: false });
    await call(space, "set_material_zone", { find: true });
    assert.deepEqual(jobs, ["foundAgain"]);
    assert.equal(history.document.bed?.shown, false);
    assert.equal(history.document.bed?.pieces?.length, 1);
    // Another photo came meanwhile: what the first showed isn't laid onto it.
    meanwhile = () => putBed({ ...BED, photo: clampedPhoto(5, 5) });
    await assert.rejects(
      async () => call(space, "set_material_zone", { find: true }),
      /photo under the drawing changed while its material was looked for/,
    );
  });
});
