/** How sure the photo of the X1's bed is of the edges of the material, on made-up photos. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { gleamsOf } from "../src/main/x1/ipc.ts";
import {
  laserSheetHtml,
  laserSheetState,
  shotText,
} from "../src/renderer/laser-sheet.ts";
import {
  edgeSeen,
  gleams,
  runsOf,
  UNSURE_LENGTH,
} from "../src/shared/camera/edge-sure.ts";
import { foundAgain, onBed, onBoard } from "../src/shared/camera/found.ts";
import type { Rgba } from "../src/shared/camera/lens.ts";
import {
  bedProblem,
  movedBed,
  photographedBed,
  photoRemoval,
  unsurePieces,
} from "../src/shared/document/bed.ts";
import {
  bedPhoto,
  type Colour,
  disc,
  PHOTO_SCALE,
  POPLAR,
  rectangle,
  SLATE,
  shadowed,
  type Thing,
} from "./bed-photos.ts";

const thing = (shape: Thing["shape"], colour: Colour, texture = 0): Thing => ({
  shape,
  colour,
  texture,
});
const BOARD = rectangle(60, 50, 150, 90);
const BLACK: Colour = [40, 40, 42];

/** What a photo of a bed of 300 × 200 mm shows. */
const seenOn = (photo: Rgba) =>
  onBed(photo, PHOTO_SCALE, [0, 0], { x: 0, y: 0, width: 300, height: 200 });

describe("the edges of the material on a photo of the bed", () => {
  it("are sure all round a sheet on the honeycomb, light, dark or coarse, and on another board", () => {
    for (const [name, things] of [
      ["poplar", [thing(BOARD, POPLAR)]],
      ["black acrylic", [thing(BOARD, BLACK)]],
      ["a round slate", [thing(disc(130, 100, 50), SLATE, 8)]],
      [
        "poplar on grey",
        [
          thing(rectangle(20, 20, 260, 160), [140, 140, 140]),
          thing(BOARD, POPLAR),
        ],
      ],
      [
        "aluminium on white",
        [
          thing(rectangle(20, 20, 260, 160), [245, 245, 245]),
          thing(BOARD, [175, 176, 178]),
        ],
      ],
    ] as const) {
      const { pieces, outlines } = seenOn(bedPhoto(300, 200, things));
      assert.ok(pieces.length > 0, name);
      assert.ok(
        pieces.every((piece) => piece.sure === true && !("edge" in piece)),
        name,
      );
      assert.equal("unsure" in outlines, false, name);
    }
  });

  it("are unsure where a shadow parts a board, a soft one or a hard one", () => {
    const board = bedPhoto(300, 200, [thing(BOARD, POPLAR)]);
    for (const soft of [1, 4, 10]) {
      const { pieces, outlines } = seenOn(shadowed(board, 130, soft));
      assert.equal(pieces.length, 2, String(soft));
      for (const piece of pieces) {
        assert.equal(piece.sure, false);
        assert.ok(
          (piece.edge as number) > 0.55 && (piece.edge as number) < 0.85,
          String(piece.edge),
        );
      }
      // The guessed edges run down the board where the shadow lies.
      const points = outlines.unsure?.flat() ?? [];
      const across = points.filter(([x]) => Math.abs(x - 130) < 6).length;
      assert.ok(across / points.length > 0.8, `${across} of ${points.length}`);
    }
    // In the light all over, or so soft that the board stays whole, it is sure.
    assert.ok(
      seenOn(shadowed(board, 130, 25)).pieces.every((piece) => piece.sure),
    );
  });

  it("take a gleam on a shiny sheet for no sure holder", () => {
    const shiny = (colour: Colour) =>
      seenOn(
        bedPhoto(300, 200, [
          thing(BOARD, BLACK),
          thing(disc(140, 90, 14), colour),
        ]),
      ).holders;
    assert.deepEqual(
      shiny([255, 255, 255]).map((each) => each.sure),
      [false],
    );
    assert.deepEqual(
      shiny([236, 236, 234]).map((each) => each.sure),
      [true],
    );
    // How many of a photo's holders the window hears of.
    const holders = shiny([255, 255, 255]);
    assert.deepEqual(gleamsOf(holders), { gleams: 1 });
    assert.deepEqual(gleamsOf([]), {});
    // Beyond the photo there is nothing to see.
    const photo = bedPhoto(20, 20, []);
    const beyond = [
      [30, 30],
      [40, 30],
      [40, 40],
    ] as const;
    assert.equal(gleams(photo, PHOTO_SCALE, beyond as never), false);
  });

  it("say nothing where the photo ends, or on a scan", () => {
    const whole = bedPhoto(80, 60, [thing(rectangle(0, 0, 80, 60), POPLAR)]);
    const round = [
      [0, 0],
      [80, 0],
      [80, 60],
      [0, 60],
    ] as const;
    assert.deepEqual(edgeSeen(whole, PHOTO_SCALE, round as never), {
      share: 1,
      unsure: [],
    });
    // An outline with a point twice, on a photo clear where the bed is cut off.
    const clear = {
      ...whole,
      data: whole.data.map((value, at) => (at % 4 === 3 ? 0 : value)),
    };
    const inside = [
      [20, 20],
      [20, 20],
      [60, 20],
      [60, 40],
      [20, 40],
    ] as const;
    assert.deepEqual(edgeSeen(clear, PHOTO_SCALE, inside as never), {
      share: 1,
      unsure: [],
    });
    const scan = onBoard(
      bedPhoto(300, 200, [thing(BOARD, POPLAR)]),
      PHOTO_SCALE,
    );
    assert.ok(scan.pieces.every((piece) => !("sure" in piece)));
    assert.equal("unsure" in scan.outlines, false);
  });

  it("are the same whichever way the outline runs, and none where it is a point", () => {
    const image = shadowed(bedPhoto(300, 200, [thing(BOARD, POPLAR)]), 130, 4);
    const half = [
      [60, 50],
      [130, 50],
      [130, 140],
      [60, 140],
    ] as [number, number][];
    const shares = [half, [...half].reverse()].map(
      (outline) => edgeSeen(image, PHOTO_SCALE, outline).share,
    ) as [number, number];
    assert.ok(shares[0] < 0.85, String(shares[0]));
    assert.ok(Math.abs(shares[0] - shares[1]) < 0.03, shares.join(" "));
    const point = [
      [100, 100],
      [100, 100],
      [100, 100],
    ] as [number, number][];
    assert.deepEqual(edgeSeen(image, PHOTO_SCALE, point).unsure, []);
  });

  it("lie where the photo lies under the drawing", () => {
    const image = shadowed(bedPhoto(300, 200, [thing(BOARD, POPLAR)]), 130, 4);
    const again = foundAgain(
      {
        src: "",
        x: 10,
        y: 20,
        width: 300,
        height: 200,
        taken: "",
        camera: "far",
        thickness: 3,
      } as never,
      () => image,
      { width: 400, height: 400 },
    );
    const xs = (again?.outlines.unsure ?? []).flat().map(([x]) => x);
    const middle = xs.reduce((sum, x) => sum + x, 0) / xs.length;
    assert.ok(Math.abs(middle - 140) < 4, String(middle));
  });
});

describe("the runs of unsure places round an outline", () => {
  const holds = (text: string) => [...text].map((each) => each === "x");
  const long = "x".repeat(UNSURE_LENGTH);
  const clear = ".".repeat(UNSURE_LENGTH);

  it("are those of a length, joined over a short gap, also where the outline begins", () => {
    assert.deepEqual(runsOf(holds(clear + clear)), []);
    assert.deepEqual(
      runsOf(holds(long)).map((run) => run.length),
      [UNSURE_LENGTH],
    );
    assert.deepEqual(runsOf(holds(`${clear}xx${clear}`)), []);
    assert.deepEqual(
      runsOf(holds(`${long}..${long}${clear}${clear}`)).map(
        (run) => run.length,
      ),
      [2 * UNSURE_LENGTH + 2],
    );
    assert.deepEqual(
      runsOf(holds(`${long}${clear}${long}${clear}`)).map((run) => run.length),
      [UNSURE_LENGTH, UNSURE_LENGTH],
    );
    // Across the place where the outline begins, one run.
    const over = runsOf(holds(`xxxxx${clear}${clear}xxxxx`));
    assert.deepEqual(
      over.map((run) => run.length),
      [10],
    );
    assert.deepEqual(over[0]?.slice(4, 6), [2 * UNSURE_LENGTH + 9, 0]);
  });
});

describe("the bed of a drawing", () => {
  const line = [
    [1, 2],
    [3, 4],
    [5, 6],
  ] as const;
  const photo = {
    src: "data:image/png;base64,AA",
    x: 0,
    y: 0,
    width: 10,
    height: 10,
    taken: "2026",
    camera: "far",
    thickness: 3,
  } as const;

  it("keeps the unsure edges with its photo, and moves them with it", () => {
    const bed = photographedBed(undefined, photo, [], undefined, {
      pieces: [[line]],
      holders: [],
      unsure: [line],
    });
    assert.deepEqual(bed.unsure, [line]);
    assert.deepEqual(movedBed(bed, 10, 20).unsure, [
      [
        [11, 22],
        [13, 24],
        [15, 26],
      ],
    ]);
    assert.equal(photographedBed(bed, photo, []).unsure, undefined);
    // Which pieces they are of: the second, whose left edge holds the stretch.
    const square = (x: number) =>
      [
        [x, 0],
        [x + 20, 0],
        [x + 20, 20],
        [x, 20],
        [x, 20],
      ] as const;
    const two = {
      ...bed,
      pieces: [[square(0)], [square(30)]],
      unsure: [
        [
          [30.2, 5],
          [30.2, 9],
          [30.2, 14],
        ],
      ],
    } as const;
    assert.deepEqual([...unsurePieces(two)], [1]);
    assert.equal(unsurePieces({ shown: true, kept: false }).size, 0);
    assert.equal(bedProblem(bed), null);
    assert.match(
      bedProblem({ ...bed, unsure: [[[1, 2]]] }) ?? "",
      /^the unsure edges of the bed are lines/,
    );
    const removed = photoRemoval({
      ...bed,
      heights: [{ x: 1, y: 1, height: 3 }],
    });
    assert.equal(removed?.bed && "unsure" in removed.bed, false);
  });

  it("has the sheet of the X1 say that edges are a guess, and the photo that a holder may be a gleam", () => {
    const shot = { pieces: [{}] as never, loops: 1, area: 13_500 };
    assert.equal(
      shotText({ ...shot, gleams: 1 }),
      "Found 1 piece of material: 135 cm² to place parts on. 1 of the holders is perhaps only a gleam of light.",
    );
    assert.equal(
      shotText(shot),
      "Found 1 piece of material: 135 cm² to place parts on.",
    );
    const paired = {
      paired: true,
      ip: null,
      name: "X1",
      serial: "X",
      busy: false,
    } as never;
    const none = {
      paired: false,
      ip: null,
      name: null,
      serial: null,
      busy: false,
    } as never;
    const state = laserSheetState({ x1: paired, c1: none, o1: none }, null);
    const sheet = (unsure?: (typeof line)[]) =>
      laserSheetHtml(
        state,
        { shown: true, kept: false, photo, ...(unsure ? { unsure } : {}) },
        "en",
        "x1",
      );
    assert.match(
      sheet([line]),
      /1 edge of the material, dashed on the canvas, is only a guess: a shadow across a board looks like an edge\./,
    );
    assert.doesNotMatch(sheet(), /only a guess/);
  });
});
