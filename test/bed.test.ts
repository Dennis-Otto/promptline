import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  type Bed,
  type BedHeight,
  bedChange,
  bedFound,
  bedProblem,
  inZone,
  MAX_HEIGHTS,
  MAX_ZONE_LOOPS,
  MAX_ZONE_POINTS,
  meanHeight,
  newPhoto,
  type Point,
  photographedBed,
  photoRemoval,
  REMOVE_PHOTO_LABEL,
  REMOVE_SCAN_LABEL,
  SAME_BED_MM,
  shownArea,
  zoneArea,
  zoneCells,
  zoneProblem,
  zoneTest,
  zoneTestOf,
} from "../src/shared/document/bed.ts";
import { boxOf, checkDocument, offZone } from "../src/shared/document/check.ts";
import {
  documentFrom,
  packProject,
  unpackProject,
} from "../src/shared/document/file.ts";
import {
  createDocument,
  type Document,
  DocumentError,
  type DrawObject,
  type Matrix,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { shapeNestEdit } from "../src/shared/document/shape-nest.ts";

const PNG = "data:image/png;base64,iVBORw0KGgo=";

/** A square from a corner, its side, turning one way or the other. */
const square = (x: number, y: number, side: number, back = false): Point[] => {
  const loop: Point[] = [
    [x, y],
    [x + side, y],
    [x + side, y + side],
    [x, y + side],
  ];
  return back ? loop.reverse() : loop;
};

/** A sheet of 100 mm with a hole of 20 mm in its middle. */
const RING = [square(0, 0, 100), square(40, 40, 20)];

const photo = {
  src: PNG,
  x: 0,
  y: 0,
  width: 615,
  height: 320,
  taken: "2026-12-05T10:00:00.000Z",
  camera: "far",
  thickness: 3,
} as const;

/** A document of a cutting layer with the objects on it, and a bed. */
function plate(
  objects: readonly Partial<DrawObject>[],
  bed?: Bed,
  artboard = { width: 200, height: 150 },
): Document {
  const operations: Operation[] = [
    { type: "update-layer", id: "layer-1", patch: { process: "cut" } },
    ...objects.map(
      (object, index): Operation => ({
        type: "add-object",
        layer: "layer-1",
        index,
        object: {
          id: `p${index}`,
          name: `Part ${index}`,
          transform: [1, 0, 0, 1, 1000, 1000] as Matrix,
          style: { fill: null, stroke: "#ff0000", strokeWidth: 0.1 },
          process: null,
          kind: "path",
          d: "M0 0 L10 0 L10 10 L0 10 Z",
          ...object,
        } as DrawObject,
      }),
    ),
    ...(bed ? [{ type: "set-bed", bed } as Operation] : []),
  ];
  return applyAll(createDocument(artboard), operations).document;
}

describe("the bed of the laser", () => {
  it("says what is wrong with a zone", () => {
    assert.match(zoneProblem("no") as string, /list of at most/);
    assert.match(
      zoneProblem(
        Array.from({ length: MAX_ZONE_LOOPS + 1 }, () => square(0, 0, 1)),
      ) as string,
      /list of at most/,
    );
    assert.match(zoneProblem([[[0, 0]]]) as string, /3 points or more/);
    assert.match(zoneProblem(["abc"]) as string, /3 points or more/);
    assert.match(
      zoneProblem([
        [
          [0, 0],
          [1, 0],
          [1, Number.NaN],
        ],
      ]) as string,
      /\[x, y\] in mm/,
    );
    assert.match(
      zoneProblem([[[0, 0], [1, 0], [1]]]) as string,
      /\[x, y\] in mm/,
    );
    assert.match(
      zoneProblem([[[0, 0], [1, 0], "1,1"]]) as string,
      /\[x, y\] in mm/,
    );
    const many = Array.from({ length: 2 }, () =>
      Array.from(
        { length: MAX_ZONE_POINTS / 2 + 1 },
        (_, at): Point => [at, at % 2],
      ),
    );
    assert.match(zoneProblem(many) as string, /at most 50000 points/);
    assert.equal(zoneProblem(RING), null);
  });

  it("says what is wrong with a bed", () => {
    assert.match(bedProblem(null) as string, /is an object/);
    assert.match(bedProblem("bed") as string, /is an object/);
    assert.match(bedProblem({ shown: true }) as string, /whether the canvas/);
    const bed = { shown: true, kept: false };
    assert.equal(bedProblem(bed), null);
    assert.match(bedProblem({ ...bed, photo: null }) as string, /data URL/);
    assert.match(
      bedProblem({
        ...bed,
        photo: { ...photo, src: "https://example.com/bed.jpg" },
      }) as string,
      /data URL/,
    );
    assert.match(
      bedProblem({ ...bed, photo: { ...photo, thickness: "3" } }) as string,
      /its place, its size/,
    );
    assert.match(
      bedProblem({ ...bed, photo: { ...photo, width: 0 } }) as string,
      /its place, its size/,
    );
    assert.match(
      bedProblem({ ...bed, photo: { ...photo, height: -1 } }) as string,
      /its place, its size/,
    );
    assert.match(
      bedProblem({ ...bed, photo: { ...photo, camera: "side" } }) as string,
      /what took it, far, near, scan, board, and when/,
    );
    assert.match(
      bedProblem({ ...bed, photo: { ...photo, taken: 5 } }) as string,
      /and when it was taken/,
    );
    assert.equal(
      bedProblem({ ...bed, photo: { ...photo, camera: "near" } }),
      null,
    );
    // The C1's scan of its mat.
    assert.equal(
      bedProblem({
        ...bed,
        photo: { ...photo, camera: "scan", thickness: 0 },
      }),
      null,
    );
    assert.match(bedProblem({ ...bed, zone: [[]] }) as string, /3 points/);
    assert.equal(bedProblem({ ...bed, photo, zone: RING }), null);
  });

  it("says what is wrong with the heights that the red dot measured", () => {
    const bed = { shown: true, kept: false };
    const height: BedHeight = { x: 150, y: 100, height: 49.31 };
    assert.equal(bedProblem({ ...bed, heights: [height] }), null);
    assert.equal(
      bedProblem({
        ...bed,
        photo,
        zone: RING,
        heights: Array.from({ length: MAX_HEIGHTS }, () => height),
      }),
      null,
    );
    for (const heights of [
      null,
      "49.31",
      { 0: height, length: 1 },
      [],
      Array.from({ length: MAX_HEIGHTS + 1 }, () => height),
      [null],
      [49.31],
      [[150, 100, 49.31]],
      [height, { x: 150, y: 100 }],
      [{ ...height, height: "49.31" }],
      [{ ...height, x: Number.NaN }],
      [{ ...height, y: Number.POSITIVE_INFINITY }],
    ]) {
      assert.match(
        bedProblem({ ...bed, heights }) as string,
        /^the heights of the bed are 1 to 9 points, each with x, y and its height in mm$/,
        JSON.stringify(heights),
      );
    }
    // Right heights don't hide a wrong zone.
    assert.match(
      bedProblem({ ...bed, heights: [height], zone: [[]] }) as string,
      /3 points/,
    );
  });

  it("says what is wrong with what the heights were measured on, which a file of an older Promptline lacks", () => {
    const bed = {
      shown: true,
      kept: false,
      heights: [{ x: 150, y: 100, height: 49.31 }],
    };
    const on = {
      height: 49.31,
      material: "plywood-3",
      thickness: 3,
      pieces: [{ x: 10, y: 20, width: 100, height: 50 }],
    };
    assert.equal(bedProblem(bed), null);
    assert.equal(bedProblem({ ...bed, measuredOn: on }), null);
    assert.equal(
      bedProblem({
        ...bed,
        measuredOn: { ...on, material: null, thickness: null, pieces: [] },
      }),
      null,
    );
    for (const measuredOn of [
      null,
      "49.31",
      { ...on, height: "49.31" },
      { ...on, material: 3 },
      { ...on, thickness: Number.NaN },
      { ...on, pieces: null },
      { ...on, pieces: Array.from({ length: 201 }, () => on.pieces[0]) },
      { ...on, pieces: [null] },
      { ...on, pieces: [{ x: 10, y: 20, width: 100 }] },
    ]) {
      assert.match(
        bedProblem({ ...bed, measuredOn }) as string,
        /^what the heights of the bed were measured on is their mean height, the id of a material or null, a thickness in mm or null, and the boxes of at most 200 pieces$/,
        JSON.stringify(measuredOn),
      );
    }
  });

  it("tells the same pieces of material on a bed from others", () => {
    const box = { x: 10, y: 20, width: 100, height: 50 };
    assert.equal(SAME_BED_MM, 2);
    assert.equal(bedChange([], []), null);
    assert.equal(bedChange([box], [box]), null);
    // Each edge within 2 mm, as two photos find it.
    assert.equal(
      bedChange([box], [{ x: 12, y: 18, width: 98, height: 54 }]),
      null,
    );
    assert.equal(
      bedChange([box], [{ ...box, x: 12.5 }]),
      "a piece of material lies up to 2.5 mm from where it lay",
    );
    assert.equal(
      bedChange([box], [{ ...box, height: 53.04 }]),
      "a piece of material lies up to 3 mm from where it lay",
    );
    assert.equal(
      bedChange([box, box], [{ ...box, y: 17.5 }, box]),
      "a piece of material lies up to 2.5 mm from where it lay",
    );
    assert.equal(
      bedChange([box, box], [{ ...box, width: 97.5 }, box]),
      "a piece of material lies up to 2.5 mm from where it lay",
    );
    assert.equal(
      bedChange([box], [box, box]),
      "the photo shows 2 piece(s) of material, the one that it was measured with 1",
    );
  });

  it("takes the mean of the heights that the red dot measured, to 0.01 mm", () => {
    assert.equal(meanHeight(undefined), null);
    assert.equal(meanHeight([]), null);
    assert.equal(meanHeight([{ x: 0, y: 0, height: 49.31 }]), 49.31);
    assert.equal(
      meanHeight([
        { x: 0, y: 0, height: 49.31 },
        { x: 10, y: 0, height: 51.31 },
      ]),
      50.31,
    );
    assert.equal(
      meanHeight([
        { x: 0, y: 0, height: 1 },
        { x: 10, y: 0, height: 2 },
        { x: 20, y: 0, height: 2 },
      ]),
      1.67,
    );
  });

  it("makes the bed of a new photo, with the heights that it lies at", () => {
    const heights: BedHeight[] = [{ x: 150, y: 100, height: 49.31 }];
    // No bed before, no zone found, no heights: shown, not kept.
    assert.deepEqual(photographedBed(undefined, photo, []), {
      shown: true,
      kept: false,
      photo,
    });
    // Kept as before, shown again; the zone and heights of the new photo only.
    const before: Bed = {
      shown: false,
      kept: true,
      photo,
      zone: RING,
      heights,
    };
    assert.deepEqual(photographedBed(before, photo, []), {
      shown: true,
      kept: true,
      photo,
    });
    assert.deepEqual(photographedBed(before, photo, RING, []), {
      shown: true,
      kept: true,
      photo,
      zone: RING,
    });
    const made = photographedBed(undefined, photo, RING, heights);
    assert.deepEqual(made, {
      shown: true,
      kept: false,
      photo,
      zone: RING,
      heights,
    });
    assert.equal(bedProblem(made), null);
    // What the heights were measured on stays with them, and goes with other heights.
    const measuredOn = {
      height: 49.31,
      material: null,
      thickness: 3,
      pieces: [],
    };
    const measured: Bed = { ...made, measuredOn };
    assert.deepEqual(
      photographedBed(measured, photo, RING, heights).measuredOn,
      measuredOn,
    );
    assert.equal(
      photographedBed(measured, photo, RING, [
        { ...heights[0], height: 50 },
      ] as BedHeight[]).measuredOn,
      undefined,
    );
    assert.equal(photographedBed(measured, photo, RING).measuredOn, undefined);
  });

  it("knows what lies in a zone and how large it is", () => {
    assert.equal(inZone(RING, [10, 10]), true);
    assert.equal(inZone(RING, [50, 50]), false);
    assert.equal(inZone(RING, [150, 50]), false);
    assert.equal(zoneArea(RING), 100 * 100 - 20 * 20);
    // Whichever way the loops turn.
    assert.equal(
      zoneArea([square(0, 0, 100, true), square(40, 40, 20, true)]),
      9600,
    );
    assert.equal(zoneArea([]), 0);
  });

  it("tells what lies in a zone as inZone does, by bands, for many points", () => {
    // A wheel of many short edges with a square hole, a star that crosses itself, a
    // loop with level edges and points on its edges and corners.
    const wheel: Point[] = Array.from({ length: 2000 }, (_, at) => {
      const angle = (at / 2000) * 2 * Math.PI;
      const radius = 40 + 3 * Math.sin(at / 7);
      return [50 + radius * Math.cos(angle), 50 + radius * Math.sin(angle)];
    });
    const star: Point[] = Array.from({ length: 5 }, (_, at) => {
      const angle = (at * 4 * Math.PI) / 5;
      return [50 + 30 * Math.cos(angle), 50 + 30 * Math.sin(angle)];
    });
    const zones: Point[][][] = [
      [wheel, square(40, 40, 20)],
      [star],
      RING,
      [
        [
          [0, 0],
          [10, 0],
          [10, 10],
          [20, 10],
          [20, 20],
          [0, 20],
        ],
      ],
      [square(0, 0, 100), square(10, 10, 10), square(80, 80, 10)],
    ];
    let seed = 7;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (const zone of zones) {
      const test = zoneTest(zone);
      const corners = zone.flat();
      const points: Point[] = [
        ...corners,
        ...corners.map(([x, y]): Point => [x + 1e-9, y - 1e-9]),
        ...Array.from(
          { length: 4000 },
          (): Point => [-10 + 120 * random(), -10 + 120 * random()],
        ),
      ];
      for (const point of points) {
        assert.equal(test(point), inZone(zone, point), `${point}`);
      }
    }
  });

  it("keeps the zoneTest of a zone with it, and makes one for a new zone", () => {
    const test = zoneTestOf(RING);
    assert.equal(zoneTestOf(RING), test);
    for (const point of [
      [10, 10],
      [50, 50],
      [150, 50],
    ] as Point[]) {
      assert.equal(test(point), inZone(RING, point));
    }
    // A changed zone is a new one, with a test of its own.
    const moved = RING.map((loop) => loop.map(([x, y]): Point => [x + 200, y]));
    assert.notEqual(zoneTestOf(moved), test);
    assert.equal(zoneTestOf(moved)([210, 10]), true);
    assert.equal(test([210, 10]), false);
  });

  it("tells that nothing lies in a zone without an edge, and asks inZone of one that isn't finite", () => {
    for (const zone of [
      [],
      [[]],
      [[[5, 5]]],
      [
        [
          [0, 5],
          [10, 5],
        ],
      ],
    ] as Point[][][]) {
      assert.equal(zoneTest(zone)([5, 5]), false);
    }
    const broken: Point[][] = [
      [
        [0, 0],
        [10, Number.NaN],
        [10, 10],
        [0, 10],
      ],
    ];
    for (const point of [
      [5, 5],
      [5, 9],
      [-1, 5],
    ] as Point[]) {
      assert.equal(zoneTest(broken)(point), inZone(broken, point));
    }
  });

  it("removes the photo or the scan with all that was found on it, the heights kept", () => {
    const photo = {
      src: "data:image/png;base64,AAAA",
      x: 0,
      y: 0,
      width: 40,
      height: 40,
      taken: "2026-12-13T10:00:00.000Z",
      camera: "far" as const,
      thickness: 3,
    };
    const zone: Point[][] = [
      [
        [5, 5],
        [35, 5],
        [35, 35],
      ],
    ];
    const bed: Bed = {
      shown: true,
      kept: true,
      plate: 1,
      photo,
      zone,
      pieces: [zone],
      holders: [zone],
    };
    assert.equal(bedFound(bed), true);
    assert.equal(bedFound({ shown: true, kept: false, photo }), false);
    assert.equal(bedFound({ shown: true, kept: false, pieces: [zone] }), true);
    assert.equal(bedFound({ shown: true, kept: false, holders: [zone] }), true);
    assert.equal(bedFound(undefined), false);
    // Nothing else stays: the bed goes.
    assert.deepEqual(photoRemoval(bed), {
      label: REMOVE_PHOTO_LABEL,
      bed: null,
    });
    // The heights stay with their plate, which the next photo lies at.
    const heights = [{ x: 10, y: 10, height: 49.3 }];
    assert.deepEqual(photoRemoval({ ...bed, heights }), {
      label: REMOVE_PHOTO_LABEL,
      bed: { shown: true, kept: true, plate: 1, heights },
    });
    for (const camera of ["scan", "board"] as const) {
      assert.equal(
        photoRemoval({ ...bed, photo: { ...photo, camera } })?.label,
        REMOVE_SCAN_LABEL,
      );
    }
    // A zone left from a photo that the project didn't keep goes too.
    assert.deepEqual(photoRemoval({ shown: true, kept: false, zone }), {
      label: REMOVE_PHOTO_LABEL,
      bed: null,
    });
    assert.equal(photoRemoval({ shown: true, kept: false, heights }), null);
    assert.equal(photoRemoval(undefined), null);
  });

  it("knows a photo that a drawing didn't have before, by when it was taken", () => {
    const photo = {
      src: "data:image/png;base64,AAAA",
      x: 0,
      y: 0,
      width: 40,
      height: 40,
      taken: "2026-12-13T10:00:00.000Z",
      camera: "scan" as const,
      thickness: 0,
    };
    const bed: Bed = { shown: true, kept: false, photo };
    assert.equal(newPhoto(undefined, bed), true);
    assert.equal(newPhoto("2026-12-12T10:00:00.000Z", bed), true);
    assert.equal(newPhoto(photo.taken, bed), false);
    assert.equal(newPhoto(photo.taken, undefined), false);
    assert.equal(newPhoto(undefined, { shown: true, kept: false }), false);
  });

  it("fits the view to the artboard and the photo that the canvas shows", () => {
    const artboard = { width: 615, height: 320 };
    const photo = {
      src: "data:image/jpeg;base64,AAAA",
      x: -67,
      y: -33,
      width: 782,
      height: 360,
      taken: "2026-12-06T00:00:00.000Z",
      camera: "far" as const,
      thickness: 3,
    };
    assert.deepEqual(shownArea(artboard, undefined), {
      x: 0,
      y: 0,
      width: 615,
      height: 320,
    });
    // The toggle of the status bar hides the photo, whatever an older drawing said.
    assert.deepEqual(
      shownArea(artboard, { shown: true, kept: false, photo }, false),
      { x: 0, y: 0, width: 615, height: 320 },
    );
    assert.deepEqual(
      shownArea(artboard, { shown: false, kept: false, photo }),
      { x: -67, y: -33, width: 782, height: 360 },
    );
    assert.deepEqual(shownArea(artboard, { shown: true, kept: false }), {
      x: 0,
      y: 0,
      width: 615,
      height: 320,
    });
    assert.deepEqual(shownArea(artboard, { shown: true, kept: false, photo }), {
      x: -67,
      y: -33,
      width: 782,
      height: 360,
    });
    // A small photo within the artboard leaves it as it is.
    assert.deepEqual(
      shownArea(artboard, {
        shown: true,
        kept: false,
        photo: { ...photo, x: 10, y: 10, width: 150, height: 130 },
      }),
      { x: 0, y: 0, width: 615, height: 320 },
    );
  });

  it("finds the cells of a grid wholly in a zone", () => {
    // A grid of 10 mm from -10 mm: the sheet's cells from 0 to 100 are in it, less
    // those at its edges and round its hole.
    const cells = zoneCells(RING, 14, 14, 10, -10, -10);
    const at = (x: number, y: number) => cells[(y / 10 + 1) * 14 + x / 10 + 1];
    assert.equal(at(-10, -10), 0);
    assert.equal(at(0, 0), 0);
    assert.equal(at(10, 10), 1);
    assert.equal(at(80, 80), 1);
    assert.equal(at(90, 90), 0);
    assert.equal(at(30, 50), 0);
    assert.equal(at(20, 50), 1);
    assert.equal(at(50, 50), 0);
    // A sliver thinner than a cell holds none; a zone beyond the grid fills it to its edges.
    const sliver = zoneCells(
      [
        [
          [0, 0],
          [2, 0],
          [2, 50],
          [0, 50],
        ],
      ],
      10,
      10,
      10,
      -3,
      0,
    );
    assert.equal(
      sliver.reduce((sum, on) => sum + on, 0),
      0,
    );
    // One between the middles of two cells reaches neither.
    const between = zoneCells(
      [
        [
          [12, 0],
          [14, 0],
          [14, 50],
          [12, 50],
        ],
      ],
      10,
      10,
      10,
      0,
      0,
    );
    assert.equal(
      between.reduce((sum, on) => sum + on, 0),
      0,
    );
    const all = zoneCells([square(-50, -50, 500)], 5, 5, 10, 0, 0);
    assert.equal(
      all.reduce((sum, on) => sum + on, 0),
      9,
    );
  });
});

describe("the bed in the document", () => {
  it("is set as one step, which a step undoes, and refused where it is wrong", () => {
    const empty = createDocument();
    const bed: Bed = { shown: true, kept: true, photo, zone: RING };
    const set = applyAll(empty, [{ type: "set-bed", bed }]);
    assert.deepEqual(set.document.bed, bed);
    const undone = applyAll(set.document, set.inverses);
    assert.equal("bed" in undone.document, false);
    const cleared = applyAll(set.document, [{ type: "set-bed", bed: null }]);
    assert.equal("bed" in cleared.document, false);
    assert.deepEqual(
      applyAll(cleared.document, cleared.inverses).document.bed,
      bed,
    );
    assert.throws(
      () => applyAll(empty, [{ type: "set-bed", bed: { shown: true } as Bed }]),
      (error: unknown) =>
        error instanceof DocumentError &&
        /The bed is wrong: the bed says/.test(error.message),
    );
  });

  it("keeps the photo in the project only where the user keeps it", () => {
    const kept = plate([], { shown: true, kept: true, photo, zone: RING });
    assert.deepEqual(unpackProject(packProject(kept, "test")).bed, kept.bed);
    const dropped = plate([], { shown: false, kept: false, photo, zone: RING });
    assert.deepEqual(unpackProject(packProject(dropped, "test")).bed, {
      shown: false,
      kept: false,
      zone: RING,
    });
    const bare = plate([], { shown: true, kept: false });
    assert.deepEqual(unpackProject(packProject(bare, "test")).bed, bare.bed);
    assert.equal("bed" in unpackProject(packProject(plate([]), "test")), false);
    const raw = JSON.parse(JSON.stringify(kept));
    assert.throws(
      () => documentFrom({ ...raw, bed: { ...raw.bed, zone: "everywhere" } }),
      /The bed is wrong/,
    );
  });

  it("warns of objects beyond the material, and keeps quiet without a zone", () => {
    const objects: Partial<DrawObject>[] = [
      { transform: [1, 0, 0, 1, 10, 10] },
      // Over the hole in the middle.
      { transform: [1, 0, 0, 1, 45, 45] },
      // Across the right edge of the material.
      { transform: [1, 0, 0, 1, 95, 10] },
      {
        kind: "image",
        width: 10,
        height: 10,
        src: PNG,
        transform: [1, 0, 0, 1, 20, 70],
        d: undefined,
      } as never,
      {
        kind: "image",
        width: 10,
        height: 10,
        src: PNG,
        transform: [1, 0, 0, 1, 120, 70],
        d: undefined,
      } as never,
      // An open line that ends beyond the material.
      { d: "M0 0 L120 0", transform: [1, 0, 0, 1, 5, 30] },
      { d: "M0 0 L20 0", transform: [1, 0, 0, 1, 5, 35] },
    ];
    const on = plate(objects, { shown: true, kept: false, zone: RING });
    const finding = checkDocument(on).find(
      ({ kind }) => kind === "off-material",
    );
    assert.deepEqual(finding?.ids, ["p1", "p2", "p4", "p5"]);
    assert.equal(finding?.severity, "warning");
    const without = plate(objects, { shown: true, kept: false });
    assert.equal(
      checkDocument(without).some(({ kind }) => kind === "off-material"),
      false,
    );
    assert.equal(offZone(on.objects.p0 as DrawObject, RING), false);
    assert.equal(
      offZone({ ...(on.objects.p0 as DrawObject), d: "M" } as DrawObject, RING),
      false,
    );
  });
});

describe("a part beside the material that the photo found", () => {
  /** The objects that the check finds off the material, of a drawing of a material on a bed. */
  const off = (
    name: string | undefined,
    bed: Partial<Bed>,
    ...objects: Partial<DrawObject>[]
  ) =>
    checkDocument({
      ...plate(objects, {
        shown: true,
        kept: false,
        zone: RING,
        pieces: [RING],
        ...bed,
      }),
      ...(name ? { material: { id: "acrylic-3", name } } : {}),
    })
      .filter(({ kind }) => kind === "off-material")
      .flatMap(({ ids }) => ids);
  const beside = { transform: [1, 0, 0, 1, 130, 10] as Matrix };
  const across = { transform: [1, 0, 0, 1, 95, 10] as Matrix };

  it("lies on the sheet that no camera sees, where the material may be clear", () => {
    for (const name of ["Acrylglas gegossen 3 mm", "Clear glass"]) {
      assert.deepEqual(off(name, {}, beside, across), ["p1"]);
      assert.deepEqual(off(name, { pieces: undefined }, beside), []);
    }
    assert.deepEqual(off("Poplar plywood 3 mm", {}, beside), ["p0"]);
    assert.deepEqual(off(undefined, {}, beside), ["p0"]);
    // The user said where the sheet lies: a part beside it is found, clear or not.
    assert.deepEqual(
      off("Clear acrylic", { zoneBy: "user" }, beside, {
        transform: [1, 0, 0, 1, 5, 5],
      }),
      ["p0"],
    );
  });

  it("is a print without a margin, where it covers a whole blank and hardly more", () => {
    const picture = (x: number, y: number, side: number) =>
      ({
        kind: "image",
        width: side,
        height: side,
        src: PNG,
        transform: [1, 0, 0, 1, x, y],
        d: undefined,
      }) as never;
    const blank = [square(20, 20, 50)];
    const printed = (machine: string, ...objects: never[]) => {
      const drawing = plate(objects, {
        shown: true,
        kept: false,
        zone: [square(23, 23, 44)],
        pieces: [blank],
      });
      return checkDocument({
        ...drawing,
        artboard: { ...drawing.artboard, machine },
        layers: drawing.layers.map((layer) => ({
          ...layer,
          process: "engrave-raster" as const,
        })),
      })
        .filter(({ kind }) => kind === "off-material")
        .flatMap(({ ids }) => ids);
    };
    assert.deepEqual(printed("o1", picture(18, 18, 54)), []);
    // Far beyond it, or over a part of it: the user looks at that.
    assert.deepEqual(printed("o1", picture(10, 10, 70)), ["p0"]);
    assert.deepEqual(printed("o1", picture(18, 18, 30)), ["p0"]);
    // A laser burns what lies beside the blank.
    assert.deepEqual(printed("x1", picture(18, 18, 54)), ["p0"]);
  });
});

describe("a part over a hole of the material", () => {
  /** The places off the material of parts to cut on a sheet with a hole at 40, 40. */
  const off = (...objects: Partial<DrawObject>[]) =>
    checkDocument(plate(objects, { shown: true, kept: false, zone: RING }))
      .filter(({ kind }) => kind === "off-material")
      .flatMap(({ places }) => places);
  const at = (x: number, y: number, side: number) => ({
    d: `M0 0 h${side} v${side} h${-side} Z`,
    transform: [1, 0, 0, 1, x, y] as Matrix,
  });

  it("is found though its outline lies on the material all round", () => {
    assert.deepEqual(off(at(30, 30, 40)), [
      { key: "off-material:p0", ids: ["p0"], x: 40, y: 40 },
    ]);
    // Once, where its outline crosses the hole or the edge as well.
    assert.equal(off(at(45, 45, 20)).length, 1);
    assert.equal(off(at(-5, 30, 60)).length, 1);
    assert.deepEqual(off(at(5, 5, 30)), []);
  });

  it("is none where the hole lies in a hole of the part, but is the part in that", () => {
    const holed = at(30, 30, 40);
    assert.deepEqual(off(holed, at(38, 38, 24)), []);
    assert.deepEqual(
      off({ ...holed, d: `${holed.d} M8 8 h24 v24 h-24 Z` }),
      [],
    );
    // In whatever order the three were drawn.
    const rings = [at(20, 20, 60), at(30, 30, 40), at(35, 35, 30)];
    assert.deepEqual(
      off(...rings).map(({ ids }) => ids),
      [["p2"]],
    );
    assert.deepEqual(
      off(...rings.reverse()).map(({ ids }) => ids),
      [["p0"]],
    );
  });

  it("is none where the drawing engraved or printed itself before the photo", () => {
    /** Whether the part is off the material, with something drawn in the hole. */
    const under = (...marks: Partial<DrawObject>[]) =>
      off(at(20, 20, 60), ...marks).some(({ ids }) => ids[0] === "p0");
    assert.equal(under(), true);
    for (const process of [
      "engrave-vector",
      "engrave-raster",
      "print-and-cut",
    ] as const) {
      assert.equal(under({ ...at(42, 42, 16), process }), false, process);
    }
    // A smaller mark burnt no hole as large, and a line to draw by burns none.
    assert.equal(under({ ...at(52, 52, 2), process: "engrave-vector" }), true);
    assert.equal(under({ ...at(42, 42, 16), process: "none" }), true);
    // A text without its outline yet has no place.
    const text = { kind: "text", text: "Name", fontFamily: "Inter" };
    assert.equal(
      under({
        ...text,
        fontSize: 9,
        d: undefined,
        process: "engrave-vector",
      } as unknown as Partial<DrawObject>),
      true,
    );
  });

  it("is one part for several holes", () => {
    const zone = [
      square(0, 0, 100),
      square(20, 20, 5),
      square(40, 40, 5),
      square(80, 80, 5),
    ];
    const found = checkDocument(
      plate([at(10, 10, 50)], { shown: true, kept: false, zone }),
    ).filter(({ kind }) => kind === "off-material");
    assert.deepEqual(
      found.map(({ places }) => places.length),
      [1],
    );
  });
});

describe("nesting onto the material", () => {
  it("keeps the parts on the zone, round its holes, from its corner", () => {
    const zone = [square(50, 30, 100), square(90, 70, 20)];
    const parts = plate(
      Array.from({ length: 6 }, () => ({ d: "M0 0 L25 0 L25 25 L0 25 Z" })),
      { shown: true, kept: false, zone },
    );
    const made = shapeNestEdit(parts, Object.keys(parts.objects), boxOf, 2);
    assert.equal(made?.left, 0);
    const nested = applyAll(parts, made?.operations ?? []).document;
    for (const object of Object.values(nested.objects)) {
      assert.equal(offZone(object, zone), false, object.id);
    }
    assert.equal(
      checkDocument(nested).some(({ kind }) => kind === "off-material"),
      false,
    );
    // Without the zone, given as none, they nest from the corner of the artboard.
    const free = shapeNestEdit(
      parts,
      Object.keys(parts.objects),
      boxOf,
      2,
      false,
      null,
    );
    const first = applyAll(parts, free?.operations ?? []).document;
    const corner = Object.values(first.objects).map(
      (object) => boxOf(object) as { x: number; y: number },
    );
    assert.ok(corner.some(({ x, y }) => x < 5 && y < 5));
  });

  it("leaves over what the material can't hold, turned or not", () => {
    const zone = [square(10, 10, 40)];
    const parts = plate(
      [
        { d: "M0 0 L30 0 L30 30 L0 30 Z" },
        { d: "M0 0 L30 0 L30 30 L0 30 Z" },
        { d: "M0 0 L60 0 L60 5 L0 5 Z" },
      ],
      { shown: true, kept: false, zone },
    );
    const made = shapeNestEdit(
      parts,
      Object.keys(parts.objects),
      boxOf,
      2,
      true,
    );
    assert.equal(made?.left, 2);
    const nowhere = plate([{}], {
      shown: true,
      kept: false,
      zone: [square(500, 500, 30)],
    });
    assert.equal(shapeNestEdit(nowhere, ["p0"], boxOf)?.left, 1);
  });
});
