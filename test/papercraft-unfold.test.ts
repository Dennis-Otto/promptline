import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  convexHull3d,
  hullPoints,
  plateMesh,
} from "../src/shared/papercraft/hull.ts";
import {
  boundsOf,
  cleanMesh,
  cross,
  dot,
  edgesOf,
  facesOf,
  type Mesh,
  meshReport,
  minus,
  orientMesh,
  type Solid,
  unit,
  type Vec3,
} from "../src/shared/papercraft/mesh.ts";
import {
  labelBox,
  labelWidth,
  NET_DEFAULTS,
  type Net,
  netOf,
  withoutSlits,
} from "../src/shared/papercraft/net.ts";
import {
  convexHull,
  cornerAngle,
  crossing,
  distanceToSegment,
  earTriangles,
  fitScale,
  fits,
  inside,
  overlaps,
  type Point,
  rightOf,
  shapeOf,
  signedArea,
} from "../src/shared/papercraft/plane.ts";
import { type Shape, shapeMesh } from "../src/shared/papercraft/shapes.ts";
import {
  FLAT_FOLD,
  faceFrame,
  foldError,
  foldOf,
  foldPiece,
  Grid,
  hinged,
  type Unfolded,
  unfold,
} from "../src/shared/papercraft/unfold.ts";

/** A model made ready to unfold, as unfoldModel makes it. */
function solidOf(mesh: Mesh): Solid {
  return facesOf(orientMesh(cleanMesh(mesh, 1e-6)), 1e-6);
}

function shapeSolid(shape: Shape): Solid {
  return solidOf(shapeMesh(shape));
}

/** Whether no two faces or tabs of a piece overlap. */
function overlapping(net: Net): number {
  let found = 0;
  for (const piece of net.pieces) {
    const shapes = [
      ...piece.faces.map((face) => shapeOf(face.points)),
      ...piece.tabs.map((tab) => shapeOf(tab.points)),
    ];
    for (let i = 0; i < shapes.length; i += 1) {
      for (let j = i + 1; j < shapes.length; j += 1) {
        if (overlaps(shapes[i] as never, shapes[j] as never, 1e-4)) {
          found += 1;
        }
      }
    }
  }
  return found;
}

/** Checks a model's net: every face once, nothing overlaps, each seam glued once, and it folds back. */
function checked(solid: Solid, unfolded: Unfolded, net: Net): void {
  const laid = unfolded.pieces.flatMap((piece) =>
    piece.faces.map((face) => face.face),
  );
  assert.deepEqual(
    [...laid].sort((a, b) => a - b),
    solid.faces.map((_, at) => at),
  );
  assert.equal(overlapping(net), 0);
  // Each seam has exactly one tab, and its number on both sides.
  const tabs = net.pieces.flatMap((piece) => piece.tabs.map((tab) => tab.seam));
  assert.deepEqual(
    [...tabs].sort((a, b) => a - b),
    unfolded.seams.map((_, at) => at + 1),
  );
  const labels = net.pieces.flatMap((piece) =>
    piece.labels.map((label) => label.text),
  );
  for (const [at] of unfolded.seams.entries()) {
    assert.equal(labels.filter((text) => text === String(at + 1)).length, 2);
  }
  // A fold of each piece joins two faces; a seam joins what is left, once.
  const folds = unfolded.pieces.reduce(
    (sum, piece) => sum + piece.folds.length,
    0,
  );
  const edges = solid.faces.reduce((sum, face) => sum + face.corners.length, 0);
  assert.equal(
    2 * (folds + unfolded.seams.length) + unfolded.open.length,
    edges,
  );
  assert.ok(foldError(solid, unfolded) < 1e-6);
}

describe("the geometry of the flat net", () => {
  it("measures polygons and segments", () => {
    const square: Point[] = [
      [0, 0],
      [2, 0],
      [2, 2],
      [0, 2],
    ];
    assert.equal(signedArea(square), 4);
    assert.equal(signedArea([...square].reverse()), -4);
    assert.equal(rightOf([0, 0], [1, 0], [0, -2]), 2);
    assert.equal(distanceToSegment([1, 1], [0, 0], [2, 0]), 1);
    assert.equal(distanceToSegment([3, 0], [0, 0], [2, 0]), 1);
    assert.ok(inside([1, 1], square, 0.1));
    assert.ok(!inside([1, 0.05], square, 0.1));
    assert.ok(!inside([3, 1], square, 0));
    assert.ok(crossing([0, 0], [2, 2], [0, 2], [2, 0], 0));
    assert.ok(!crossing([0, 0], [2, 0], [0, 1], [2, 1], 0));
    assert.ok(!crossing([0, 0], [1, 1], [0, 2], [2, 0], 0.01));
    assert.ok(Math.abs(cornerAngle(square, 0) - Math.PI / 2) < 1e-12);
    const notch: Point[] = [
      [0, 0],
      [2, 0],
      [1, 1],
      [2, 2],
      [0, 2],
    ];
    assert.ok(Math.abs(cornerAngle(notch, 2) - 1.5 * Math.PI) < 1e-12);
  });

  it("cuts polygons into triangles, the other way round and all but flat too", () => {
    const notch: Point[] = [
      [0, 0],
      [2, 0],
      [1, 1],
      [2, 2],
      [0, 2],
    ];
    const triangles = earTriangles(notch);
    assert.equal(triangles.length, 3);
    const area = triangles.reduce(
      (sum, [i, j, k]) =>
        sum +
        Math.abs(
          signedArea([notch[i], notch[j], notch[k]] as [Point, Point, Point]),
        ),
      0,
    );
    assert.ok(Math.abs(area - signedArea(notch)) < 1e-12);
    assert.equal(earTriangles([...notch].reverse()).length, 3);
    // Four points in a line have no ear: a fan of what is left.
    assert.equal(
      earTriangles([
        [0, 0],
        [1, 0],
        [2, 0],
        [3, 0],
      ]).length,
      2,
    );
  });

  it("tells polygons that overlap from those that only touch", () => {
    const a = shapeOf([
      [0, 0],
      [2, 0],
      [2, 2],
      [0, 2],
    ]);
    const touching = shapeOf([
      [2, 0],
      [4, 0],
      [4, 2],
      [2, 2],
    ]);
    const crossingOne = shapeOf([
      [1, -1],
      [3, -1],
      [3, 3],
      [1, 3],
    ]);
    const within = shapeOf([
      [0.5, 0.5],
      [1.5, 0.5],
      [1.5, 1.5],
      [0.5, 1.5],
    ]);
    const far = shapeOf([
      [0, 5],
      [1, 5],
      [1, 6],
    ]);
    assert.ok(!overlaps(a, touching, 1e-6));
    assert.ok(overlaps(a, crossingOne, 1e-6));
    assert.ok(overlaps(a, within, 1e-6));
    assert.ok(overlaps(within, a, 1e-6));
    assert.ok(!overlaps(a, far, 1e-6));
    assert.ok(!overlaps(far, a, 1e-6));
    assert.ok(
      !overlaps(
        a,
        shapeOf([
          [5, 0],
          [6, 0],
          [6, 1],
        ]),
        1e-6,
      ),
    );
    assert.ok(
      !overlaps(
        shapeOf([
          [5, 0],
          [6, 0],
          [6, 1],
        ]),
        a,
        1e-6,
      ),
    );
    // Boxes that overlap, polygons that don't: an L round a square.
    const corner = shapeOf([
      [2.5, 0],
      [5, 0],
      [5, 5],
      [0, 5],
      [0, 2.5],
      [2.5, 2.5],
    ]);
    assert.ok(!overlaps(a, corner, 1e-6));
    const grid = new Grid(1);
    grid.add(a);
    grid.add(touching);
    assert.ok(grid.hits(within, 1e-6));
    assert.ok(!grid.hits(far, 1e-6));
  });

  it("fits points onto a sheet, turned as best", () => {
    const long: Point[] = [
      [0, 0],
      [10, 10],
      [9, 11],
      [-1, 1],
    ];
    assert.equal(convexHull(long).length, 4);
    assert.equal(convexHull([...long, [5, 5]]).length, 4);
    const fit = fitScale(long, 15, 2);
    assert.ok(fit.scale > 1);
    assert.ok(fits(long, 15, 2));
    assert.ok(fits(long, 12, 12));
    assert.ok(!fits(long, 5, 5));
  });

  it("fits points as fitScale finds it, at once where they are too large or too long", () => {
    let seed = 5;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let at = 0; at < 400; at += 1) {
      const corners = 3 + Math.floor(random() * 8);
      const [width, height] = [5 + random() * 30, 5 + random() * 30];
      const points = Array.from({ length: corners }, (): Point => {
        const turn = random() * Math.PI * 2;
        const reach = random() * 25;
        return [Math.cos(turn) * reach * 1.6, Math.sin(turn) * reach * 0.4];
      });
      assert.equal(
        fits(points, width, height),
        fitScale(points, width, height).scale >= 1,
        JSON.stringify({ points, width, height }),
      );
    }
    // Larger than the sheet, and longer than its diagonal though thin.
    assert.ok(
      !fits(
        [
          [0, 0],
          [10, 0],
          [10, 10],
          [0, 10],
        ],
        11,
        9,
      ),
    );
    assert.ok(
      !fits(
        [
          [0, 0],
          [30, 30],
          [30, 30.1],
        ],
        20,
        20,
      ),
    );
  });
});

describe("the hull and the plates of the 3D view", () => {
  it("makes a closed hull round points, those inside left out", () => {
    const corners: Vec3[] = [];
    for (const x of [0, 10]) {
      for (const y of [0, 20]) {
        for (const z of [0, 30]) {
          corners.push([x, y, z]);
        }
      }
    }
    const hull = convexHull3d([[5, 5, 5], ...corners, [5, 10, 15]]);
    const solid = solidOf(hull);
    assert.equal(solid.faces.length, 6);
    // The other way round: the fourth point below the first three.
    const below = convexHull3d([
      [0, 0, 0],
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, -1],
      [0.1, 0.1, -0.1],
    ]);
    assert.equal(below.triangles.length, 4);
  });

  it("holds every point of a design of large wheels, closed, however many points they have", () => {
    // 30 wheels of 800 points, front and back: more numbers than one call takes.
    const points: Vec3[] = [];
    for (let wheel = 0; wheel < 30; wheel += 1) {
      const [x, y] = [90 * Math.cos(wheel), 90 * Math.sin(2 * wheel)];
      for (const z of [wheel, wheel + 3]) {
        for (let at = 0; at < 800; at += 1) {
          const angle = (at * Math.PI) / 400;
          points.push([x + 20 * Math.cos(angle), y + 20 * Math.sin(angle), z]);
        }
      }
    }
    // Only the points on the outside of each count: the hull of the few is that of all.
    const thinned = points.filter((_, at) => at % 40 === 0);
    const hull = convexHull3d(thinned);
    assert.equal(meshReport(cleanMesh(hull, 1e-6)).open, 0);
    for (const { corners } of hull.triangles) {
      const [a, b, c] = corners.map((at) => thinned[at] as Vec3) as [
        Vec3,
        Vec3,
        Vec3,
      ];
      const normal = unit(cross(minus(b, a), minus(c, a)));
      assert.ok(
        thinned.every((point) => dot(normal, minus(point, a)) < 1e-6),
        "a point lies outside",
      );
    }
    const whole = convexHull3d(points);
    assert.equal(whole.positions, points);
    assert.ok(whole.triangles.length > hull.triangles.length);
    const { min, max } = boundsOf(
      whole.triangles.flatMap(({ corners }) =>
        corners.map((at) => points[at] as Vec3),
      ),
    );
    assert.deepEqual({ min, max }, boundsOf(points));
  });

  it("holds points all over a ball, each a corner of the hull", () => {
    // A spiral from pole to pole, whose every point stands out.
    const points = Array.from({ length: 300 }, (_, at): Vec3 => {
      const z = 1 - (2 * at + 1) / 300;
      const round = Math.sqrt(1 - z * z);
      const angle = at * Math.PI * (3 - Math.sqrt(5));
      return [round * Math.cos(angle), round * Math.sin(angle), z];
    });
    const hull = convexHull3d(points);
    // A closed net of n corners has 2 n - 4 triangles.
    assert.equal(hull.triangles.length, 596);
    assert.equal(meshReport(cleanMesh(hull, 1e-9)).open, 0);
    assert.equal(
      new Set(hull.triangles.flatMap(({ corners }) => [...corners])).size,
      300,
    );
  });

  it("takes of an outline the points that a hull can touch, a curve of short lines as fewer", () => {
    // The notch of an L lies inside its hull.
    const corner: Point[] = [
      [0, 0],
      [30, 0],
      [30, 10],
      [10, 10],
      [10, 30],
      [0, 30],
    ];
    assert.deepEqual(
      hullPoints(corner).sort((a, b) => a[0] - b[0] || a[1] - b[1]),
      [
        [0, 0],
        [0, 30],
        [10, 30],
        [30, 0],
        [30, 10],
      ],
    );
    const wheel = Array.from({ length: 2000 }, (_, at): Point => {
      const angle = (at * Math.PI) / 1000;
      return [30 * Math.cos(angle), 30 * Math.sin(angle)];
    });
    const fewer = hullPoints(wheel);
    assert.ok(fewer.length < 200, `${fewer.length}`);
    // No point of the wheel lies farther outside it than a hundredth of a mm.
    fewer.forEach((from, at) => {
      const to = fewer[(at + 1) % fewer.length] as Point;
      assert.ok(wheel.every((point) => rightOf(from, to, point) < 0.0101));
    });
  });

  it("refuses points that make no body", () => {
    assert.throws(
      () =>
        convexHull3d([
          [0, 0, 0],
          [1, 0, 0],
          [0, 1, 0],
        ]),
      /flat/,
    );
    assert.throws(
      () =>
        convexHull3d([
          [0, 0, 0],
          [1, 0, 0],
          [2, 0, 0],
          [3, 0, 0],
        ]),
      /flat/,
    );
    assert.throws(
      () =>
        convexHull3d([
          [0, 0, 0],
          [1, 0, 0],
          [0, 1, 0],
          [1, 1, 0],
        ]),
      /flat/,
    );
  });

  it("makes a plate a closed prism of its outline", () => {
    const outline: Point[] = [
      [0, 0],
      [40, 0],
      [40, 10],
      [10, 10],
      [10, 30],
      [0, 30],
    ];
    const mesh = plateMesh(outline, 3, {
      origin: [0, 0, 0],
      x: [1, 0, 0],
      down: [0, -1, 0],
      normal: [0, 0, 1],
    });
    const solid = solidOf(mesh);
    assert.equal(solid.faces.length, 8);
  });
});

describe("a model unfolded", () => {
  it("lays every shape as one piece without overlap, glued once, folding back", () => {
    for (const shape of [
      { kind: "box" },
      { kind: "prism", sides: 5 },
      { kind: "pyramid" },
      { kind: "cylinder", sides: 12 },
      { kind: "cone", sides: 10, top: 15 },
      { kind: "icosphere", detail: 1 },
      { kind: "ball", sides: 12, rings: 6 },
    ] as const) {
      const solid = shapeSolid(shape);
      const unfolded = unfold(solid);
      assert.equal(unfolded.pieces.length, 1, shape.kind);
      const net = netOf(solid, unfolded, NET_DEFAULTS);
      assert.equal(net.crowded, 0, shape.kind);
      checked(solid, unfolded, net);
    }
  });

  it("tells mountain folds from valley folds, and faces in one plane from both", () => {
    const outline: Point[] = [
      [0, 0],
      [40, 0],
      [40, 10],
      [10, 10],
      [10, 30],
      [0, 30],
    ];
    // Deep enough that the paper folds along the inner corner too.
    const solid = solidOf(
      plateMesh(outline, 60, {
        origin: [0, 0, 0],
        x: [1, 0, 0],
        down: [0, -1, 0],
        normal: [0, 0, 1],
      }),
    );
    // Scored by the tabs that find no room, as unfoldModel does.
    const unfolded = unfold(solid, {
      worse: (each) => netOf(solid, each, NET_DEFAULTS).crowded,
    });
    const kinds = new Set(
      unfolded.pieces.flatMap((piece) => piece.folds.map((fold) => fold.kind)),
    );
    assert.ok(kinds.has("mountain"));
    assert.ok(kinds.has("valley"));
    const net = netOf(solid, unfolded, NET_DEFAULTS);
    assert.equal(net.crowded, 0);
    assert.equal(net.pieces[0]?.valley.length, 1);
    checked(solid, unfolded, net);
    // The inner corner of the L folds the other way: one valley, all else mountains.
    const kindsOf = [
      ...edgesOf(solid.faces.map((face) => face.corners)).values(),
    ].map(([one, two]) =>
      foldOf(
        solid,
        { face: one?.polygon as number, at: one?.at as number },
        { face: two?.polygon as number, at: two?.at as number },
      ),
    );
    assert.equal(kindsOf.filter((fold) => fold.kind === "valley").length, 1);
    assert.ok(
      kindsOf.every(
        (fold) => Math.abs(Math.abs(fold.angle) - Math.PI / 2) < 1e-9,
      ),
    );
    // A side of two colours is two faces with a flat fold between them.
    const box = shapeMesh({ kind: "box" });
    const coloured = solidOf({
      ...box,
      triangles: box.triangles.map((triangle, index) => ({
        ...triangle,
        ...(index === 0 ? { color: "#ff0000" } : {}),
      })),
    });
    const two = unfold(coloured);
    assert.ok(
      two.pieces.some((piece) =>
        piece.folds.some(
          (each) => each.kind === "flat" && Math.abs(each.angle) < FLAT_FOLD,
        ),
      ),
    );
    checked(coloured, two, netOf(coloured, two, NET_DEFAULTS));
  });

  it("splits a net that the sheet can't take into pieces, each within it", () => {
    const solid = shapeSolid({ kind: "box", width: 60, depth: 60, height: 60 });
    const room = { width: 130, height: 130 };
    const unfolded = unfold(solid, { room, tries: 3 });
    assert.ok(unfolded.pieces.length > 1);
    for (const piece of unfolded.pieces) {
      assert.ok(
        fits(
          piece.faces.flatMap((face) => face.points),
          room.width,
          room.height,
        ),
      );
    }
    checked(solid, unfolded, netOf(solid, unfolded, NET_DEFAULTS));
    assert.throws(
      () => unfold(solid, { room: { width: 50, height: 50 } }),
      /face 1/,
    );
  });

  it("scores the ways by what the caller counts worse, each once, where they have as many pieces, and tries once at least", () => {
    const solid = shapeSolid({ kind: "icosphere", detail: 1 });
    const asked: Unfolded[] = [];
    const worse = (each: Unfolded) => {
      asked.push(each);
      return each.seams.length;
    };
    // One way alone: nothing to weigh it against.
    const unfolded = unfold(solid, { tries: 0, worse });
    assert.equal(asked.length, 0);
    assert.equal(unfolded.pieces.length, 1);
    // Ways of one piece each: each asked once, and the best by it kept.
    const all = unfold(solid, { tries: 40, worse });
    assert.equal(all.pieces.length, 1);
    assert.ok(asked.length > 1);
    assert.equal(new Set(asked).size, asked.length);
    assert.ok(asked.includes(all));
    assert.equal(
      all.seams.length,
      Math.min(...asked.map((each) => each.seams.length)),
    );
  });

  it("leaves the open edges of an open model uncut and unglued", () => {
    const box = shapeMesh({ kind: "box" });
    const open = solidOf({ ...box, triangles: box.triangles.slice(2) });
    const unfolded = unfold(open);
    assert.equal(unfolded.open.length, 4);
    checked(open, unfolded, netOf(open, unfolded, NET_DEFAULTS));
  });

  it("folds a piece up the whole way, and half", () => {
    const solid = shapeSolid({ kind: "box" });
    const unfolded = unfold(solid);
    const piece = unfolded.pieces[0] as Unfolded["pieces"][number];
    const flat = foldPiece(solid, piece, 0);
    const z = flat.flat().map((point) => point[2]);
    // Unfolded, all of it lies in the plane of the first face.
    const frame = faceFrame(solid, piece.faces[0]?.face as number);
    assert.equal(frame.points.length, 4);
    assert.ok(z.every((value) => Math.abs(value - (z[0] as number)) < 1e-9));
    // Half way, each side stands at half of its right angle to the face it folds from.
    const half = foldPiece(solid, piece, 0.5);
    assert.equal(half.length, 6);
    const facing = (face: number) => {
      const at = piece.faces.findIndex((each) => each.face === face);
      const [a, b, c] = half[at] as [Vec3, Vec3, Vec3];
      return unit(cross(minus(b, a), minus(c, b)));
    };
    assert.equal(piece.folds.length, 5);
    for (const { from, to } of piece.folds) {
      assert.ok(
        Math.abs(dot(facing(from.face), facing(to.face)) - Math.SQRT1_2) < 1e-9,
      );
    }
  });

  it("hinges a face to an edge exactly", () => {
    const moved = hinged(
      [
        [0, 0],
        [3, 0],
        [0, 4],
      ],
      0,
      [10, 10],
      [10, 7],
    );
    assert.deepEqual(moved[0], [10, 7]);
    assert.deepEqual(moved[1], [10, 10]);
  });
});

describe("the paper of a net", () => {
  it("leaves the tabs and the numbers out where asked", () => {
    const solid = shapeSolid({ kind: "box" });
    const unfolded = unfold(solid);
    const bare = netOf(solid, unfolded, {
      ...NET_DEFAULTS,
      tabs: false,
      numbers: false,
    });
    assert.equal(bare.pieces[0]?.tabs.length, 0);
    assert.equal(bare.pieces[0]?.labels.length, 0);
    assert.equal(bare.seams, unfolded.seams.length);
    // Without tabs, the numbers go onto the faces.
    const numbered = netOf(solid, unfolded, { ...NET_DEFAULTS, tabs: false });
    assert.equal(numbered.pieces[0]?.labels.length, 2 * unfolded.seams.length);
  });

  it("measures a number and its box", () => {
    assert.ok(Math.abs(labelWidth("12", 3) - 5.7) < 1e-9);
    const box = labelBox({ text: "1", at: [0, 0], up: [0, 1], height: 2 });
    assert.equal(box.length, 4);
    assert.ok(Math.abs(signedArea(box) - 2 * 0.95 * 2) < 1e-9);
  });

  it("puts a tab where another part of the piece leaves it no room, and says so", () => {
    const solid = shapeSolid({ kind: "box" });
    // Each face a piece of its own, each seam between two of them.
    const seams: Unfolded["seams"][number][] = [];
    solid.faces.forEach((face, one) => {
      face.corners.forEach((corner, at) => {
        const next = face.corners[(at + 1) % face.corners.length] as number;
        solid.faces.forEach((other, two) => {
          const there = other.corners.indexOf(next);
          if (
            two > one &&
            there >= 0 &&
            other.corners[(there + 1) % other.corners.length] === corner
          ) {
            seams.push({
              sides: [
                { face: one, at, piece: one },
                { face: two, at: there, piece: two },
              ],
              length: 1,
            });
          }
        });
      });
    });
    assert.equal(seams.length, 12);
    // Round each face a frame of other parts, a tenth of a mm away: no tab finds room.
    const framed: Unfolded = {
      seams,
      open: [],
      pieces: solid.faces.map((_, face) => {
        const points = faceFrame(solid, face).points;
        const xs = points.map(([x]) => x);
        const ys = points.map(([, y]) => y);
        const [l, r, b, t] = [
          Math.min(...xs) - 0.1,
          Math.max(...xs) + 0.1,
          Math.min(...ys) - 0.1,
          Math.max(...ys) + 0.1,
        ];
        const box = (x0: number, y0: number, x1: number, y1: number) =>
          [
            [x0, y0],
            [x1, y0],
            [x1, y1],
            [x0, y1],
          ] as Point[];
        return {
          faces: [
            { face, points },
            { face: 100, points: box(l - 50, b - 50, r + 50, b) },
            { face: 101, points: box(l - 50, t, r + 50, t + 50) },
            { face: 102, points: box(l - 50, b, l, t) },
            { face: 103, points: box(r, b, r + 50, t) },
          ],
          folds: [],
        };
      }),
    };
    const net = netOf(solid, framed, NET_DEFAULTS);
    assert.equal(net.crowded, 12);
    assert.equal(
      net.pieces.reduce((sum, piece) => sum + piece.tabs.length, 0),
      12,
    );
  });

  it("takes the slits out of an outline that runs out and back", () => {
    const slits: [Point, Point][] = [];
    const loop = withoutSlits(
      [
        [0, 0],
        [4, 0],
        [4, 4],
        [2, 4],
        [2, 6],
        [2, 4],
        [0, 4],
      ],
      slits,
      1e-9,
    );
    assert.equal(loop.length, 5);
    assert.equal(slits.length, 1);
    const short: [Point, Point][] = [];
    withoutSlits(
      [
        [0, 0],
        [4, 0],
        [4, 4],
        [2, 4],
        [2, 6],
        [2, 5],
        [0, 4],
      ],
      short,
      1e-9,
    );
    assert.deepEqual(short[0], [
      [2, 5],
      [2, 6],
    ]);
  });
});
