import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  MAX_FILE_TRIANGLES,
  modelFormat,
  objLibraries,
  readMtl,
  readObj,
  readStl,
} from "../src/shared/papercraft/formats.ts";
import {
  boundsOf,
  cleanMesh,
  cross,
  dot,
  edgeKey,
  edgesOf,
  facesOf,
  length,
  type Mesh,
  meshReport,
  minus,
  newell,
  orientMesh,
  plus,
  polygonTriangles,
  scaled,
  sizeOf,
  times,
  unit,
  type Vec3,
} from "../src/shared/papercraft/mesh.ts";
import {
  MAX_DETAIL,
  MAX_RINGS,
  MAX_SHAPE,
  MAX_SIDES,
  SHAPE_KINDS,
  shapeMesh,
  shapeName,
  shapeOf,
  shapeProblem,
} from "../src/shared/papercraft/shapes.ts";
import { simplifyMesh } from "../src/shared/papercraft/simplify.ts";

/** The volume of a closed model, positive where its triangles turn outward. */
function volume(mesh: Mesh): number {
  return mesh.triangles.reduce((sum, { corners }) => {
    const [a, b, c] = corners.map((at) => mesh.positions[at] as Vec3) as [
      Vec3,
      Vec3,
      Vec3,
    ];
    return sum + dot(a, cross(b, c)) / 6;
  }, 0);
}

/** A binary STL of triangles. */
function binaryStl(triangles: readonly (readonly Vec3[])[]): Uint8Array {
  const bytes = new Uint8Array(84 + 50 * triangles.length);
  const view = new DataView(bytes.buffer);
  view.setUint32(80, triangles.length, true);
  triangles.forEach((corners, at) => {
    corners.forEach((point, corner) => {
      point.forEach((value, axis) => {
        view.setFloat32(
          84 + at * 50 + 12 + corner * 12 + axis * 4,
          value,
          true,
        );
      });
    });
  });
  return bytes;
}

/** The triangles of a mesh as their points. */
function trianglesOf(mesh: Mesh): Vec3[][] {
  return mesh.triangles.map(({ corners }) =>
    corners.map((at) => mesh.positions[at] as Vec3),
  );
}

describe("the vectors of papercraft", () => {
  it("adds, takes, scales and measures", () => {
    assert.deepEqual(plus([1, 2, 3], [1, 1, 1]), [2, 3, 4]);
    assert.deepEqual(minus([1, 2, 3], [1, 1, 1]), [0, 1, 2]);
    assert.deepEqual(times([1, 2, 3], 2), [2, 4, 6]);
    assert.equal(dot([1, 2, 3], [1, 1, 1]), 6);
    assert.deepEqual(cross([1, 0, 0], [0, 1, 0]), [0, 0, 1]);
    assert.equal(length([3, 4, 0]), 5);
    assert.deepEqual(unit([0, 0, 2]), [0, 0, 1]);
    assert.deepEqual(unit([0, 0, 0]), [0, 0, 0]);
    assert.deepEqual(
      boundsOf([
        [1, 5, 2],
        [3, 0, -1],
      ]),
      {
        min: [1, 0, -1],
        max: [3, 5, 2],
      },
    );
    assert.deepEqual(
      sizeOf([
        [1, 5, 2],
        [3, 0, -1],
      ]),
      [2, 5, 3],
    );
    assert.deepEqual(sizeOf([]), [0, 0, 0]);
    assert.deepEqual(
      unit(
        newell([
          [0, 0, 0],
          [1, 0, 0],
          [1, 1, 0],
          [0, 1, 0],
        ]),
      ),
      [0, 0, 1],
    );
    assert.equal(edgeKey(3, 1), edgeKey(1, 3));
    const mesh = shapeMesh({ kind: "box" });
    assert.deepEqual(
      scaled(mesh, 2).positions[1],
      times(mesh.positions[1] as Vec3, 2),
    );
  });
});

describe("the shapes of papercraft", () => {
  it("makes each kind closed and turned outward, with the numbers it starts with", () => {
    for (const kind of SHAPE_KINDS) {
      const mesh = shapeMesh({ kind });
      const report = meshReport(mesh);
      assert.equal(report.open, 0, kind);
      assert.equal(report.crowded, 0, kind);
      assert.ok(volume(mesh) > 0, kind);
      assert.equal(orientMesh(mesh).triangles.length, mesh.triangles.length);
    }
    assert.equal(shapeName("icosphere"), "Icosphere");
    assert.equal(shapeOf({ kind: "box", width: 10 }).width, 10);
    assert.equal(shapeOf({ kind: "box" }).depth, 40);
  });

  it("sizes a box, a cone with a point and a frustum, a ball and an icosphere", () => {
    assert.deepEqual(
      sizeOf(
        shapeMesh({ kind: "box", width: 10, depth: 20, height: 30 }).positions,
      ),
      [10, 20, 30],
    );
    const cone = shapeMesh({
      kind: "cone",
      sides: 8,
      diameter: 40,
      top: 0,
      height: 50,
    });
    assert.equal(cone.positions.length, 9);
    assert.equal(shapeMesh({ kind: "prism", sides: 3 }).positions.length, 6);
    const frustum = shapeMesh({
      kind: "cone",
      sides: 8,
      diameter: 40,
      top: 20,
      height: 50,
    });
    assert.equal(frustum.positions.length, 16);
    const ball = shapeMesh({ kind: "ball", diameter: 80, sides: 8, rings: 4 });
    assert.ok(Math.abs(sizeOf(ball.positions)[2] - 80) < 1e-9);
    const ico = shapeMesh({ kind: "icosphere", diameter: 80, detail: 0 });
    assert.equal(ico.triangles.length, 20);
    assert.equal(
      shapeMesh({ kind: "icosphere", detail: 2 }).triangles.length,
      320,
    );
  });

  it("refuses numbers that make no shape", () => {
    assert.equal(shapeProblem({ kind: "box" }), null);
    assert.match(shapeProblem({ kind: "prism", sides: 2 }) as string, /3 to/);
    assert.match(shapeProblem({ kind: "prism", sides: 3.5 }) as string, /3 to/);
    assert.match(
      shapeProblem({ kind: "prism", sides: MAX_SIDES + 1 }) as string,
      /3 to/,
    );
    assert.match(shapeProblem({ kind: "ball", rings: 1 }) as string, /rings/);
    assert.match(shapeProblem({ kind: "ball", rings: 2.5 }) as string, /rings/);
    assert.match(
      shapeProblem({ kind: "ball", rings: MAX_RINGS + 1 }) as string,
      /rings/,
    );
    assert.match(
      shapeProblem({ kind: "icosphere", detail: -1 }) as string,
      /split/,
    );
    assert.match(
      shapeProblem({ kind: "icosphere", detail: 0.5 }) as string,
      /split/,
    );
    assert.match(
      shapeProblem({ kind: "icosphere", detail: MAX_DETAIL + 1 }) as string,
      /split/,
    );
    assert.match(shapeProblem({ kind: "box", width: 0 }) as string, /width/);
    assert.match(shapeProblem({ kind: "box", width: -1 }) as string, /width/);
    assert.match(
      shapeProblem({ kind: "box", width: Number.NaN }) as string,
      /width/,
    );
    assert.match(
      shapeProblem({ kind: "box", width: MAX_SHAPE + 1 }) as string,
      /width/,
    );
    assert.equal(shapeProblem({ kind: "cone", top: 0 }), null);
    assert.throws(() => shapeMesh({ kind: "box", height: 0 }), RangeError);
  });
});

describe("the files of models", () => {
  it("knows STL and OBJ by their names", () => {
    assert.equal(modelFormat("Ball.STL"), "stl");
    assert.equal(modelFormat("a/b.obj"), "obj");
    assert.equal(modelFormat("picture.png"), null);
    assert.equal(modelFormat("noextension"), null);
  });

  it("reads a binary STL and an STL of text alike", () => {
    const box = shapeMesh({ kind: "box", width: 10, depth: 10, height: 10 });
    const binary = readStl(binaryStl(trianglesOf(box)));
    assert.equal(binary.triangles.length, 12);
    const text = `solid box\n${trianglesOf(box)
      .map(
        (corners) =>
          `facet normal 0 0 0\nouter loop\n${corners.map((point) => `vertex ${point.join(" ")}`).join("\n")}\nendloop\nendfacet`,
      )
      .join("\n")}\nendsolid box\n`;
    const read = readStl(new TextEncoder().encode(text));
    assert.equal(read.triangles.length, 12);
    assert.deepEqual(read.positions[3], binary.positions[3]);
    assert.equal(meshReport(cleanMesh(read, 1e-6)).open, 0);
  });

  it("reads a binary STL that has more after its triangles, and text with its words in capitals", () => {
    const box = shapeMesh({ kind: "box", width: 10, depth: 10, height: 10 });
    const bytes = binaryStl(trianglesOf(box));
    const longer = new Uint8Array(bytes.length + 7);
    longer.set(bytes);
    assert.deepEqual(readStl(longer), readStl(bytes));
    assert.equal(
      readStl(
        new TextEncoder().encode(
          "SOLID\nVERTEX 0 0 0\nVERTEX 1 0 0\nVERTEX 0 1 0\nENDSOLID",
        ),
      ).triangles.length,
      1,
    );
    // Cut short, it is no binary STL, and no text either.
    assert.throws(() => readStl(bytes.slice(0, -1)), /no triangles/);
  });

  it("cuts a polygon with a dent into triangles within it, whichever way it turns", () => {
    // The side of an L, whose fan from its first corner would reach outside it.
    const bend: [number, number][] = [
      [40, 0],
      [40, 10],
      [10, 10],
      [10, 40],
      [0, 40],
      [0, 0],
    ];
    const places = [
      ([x, y]: readonly number[]) => [x, y, 5],
      ([x, y]: readonly number[]) => [x, 5, y],
      ([x, y]: readonly number[]) => [5, x, y],
    ] as ((point: readonly number[]) => Vec3)[];
    for (const place of places) {
      for (const points of [bend.map(place), bend.map(place).reverse()]) {
        const normal = newell(points);
        const parts = polygonTriangles(points).map((part) =>
          newell(part.map((at) => points[at] as Vec3)),
        );
        assert.equal(parts.length, 4);
        // Each turns as the polygon does, and together they are as large as it.
        assert.ok(parts.every((part) => dot(part, normal) > 0));
        assert.ok(
          Math.abs(
            parts.reduce((sum, part) => sum + length(part), 0) - 2 * 700,
          ) < 1e-6,
        );
      }
    }
    assert.deepEqual(polygonTriangles([]), []);
  });

  it("unfolds an L written as an OBJ of whole sides, each side one face", () => {
    const corners = [
      [0, 0],
      [40, 0],
      [40, 10],
      [10, 10],
      [10, 40],
      [0, 40],
    ];
    const obj = [
      ...[0, 5].flatMap((z) => corners.map(([x, y]) => `v ${x} ${y} ${z}`)),
      "f 6 5 4 3 2 1",
      "f 9 10 11 12 7 8",
      ...corners.map((_, at) => {
        const next = (at + 1) % 6;
        return `f ${at + 1} ${next + 1} ${next + 7} ${at + 7}`;
      }),
    ].join("\n");
    const solid = facesOf(orientMesh(cleanMesh(readObj(obj), 1e-6)), 1e-6);
    assert.equal(solid.faces.length, 8);
    assert.deepEqual(
      solid.faces.slice(0, 2).map((face) => Math.round(face.area)),
      [700, 700],
    );
  });

  it("refuses an STL without triangles, or with too many", () => {
    assert.throws(
      () => readStl(new TextEncoder().encode("solid nothing")),
      /no triangles/,
    );
    assert.throws(() => readStl(binaryStl([])), /no triangles/);
    assert.throws(
      () =>
        readStl(
          new TextEncoder().encode("vertex 0 0 x\nvertex 1 0 0\nvertex 0 1 0"),
        ),
      /no triangles/,
    );
    // As many as the file says, each of 50 bytes: too many to read.
    const count = MAX_FILE_TRIANGLES + 1;
    const many = new Uint8Array(84 + 50 * count);
    new DataView(many.buffer).setUint32(80, count, true);
    assert.throws(() => readStl(many), /more than/);
    assert.throws(
      () =>
        readStl(
          new TextEncoder().encode(
            "vertex 0 0 0\nvertex 1 0 0\nvertex 0 1 0\n".repeat(count),
          ),
        ),
      /more than/,
    );
  });

  it("keeps the names of materials and pictures whole, with their spaces, numbers and #", () => {
    const picture = (words: string) =>
      readMtl(`newmtl wood\nmap_Kd ${words}\n`).get("wood")?.texture;
    assert.equal(picture("Old oak 2.png"), "Old oak 2.png");
    assert.equal(picture("-s 2 2 2 -o 0.5 Old oak.png"), "Old oak.png");
    assert.equal(picture("-clamp on -bm 0.2 7 oaks.png"), "7 oaks.png");
    assert.equal(picture("-s 1 1 1 7 oaks.png"), "7 oaks.png");
    assert.equal(picture("-odd oak.png"), "-odd oak.png");
    // An option without its word or its picture keeps what there is.
    assert.equal(picture("-clamp on"), "on");
    assert.equal(picture("-s 2"), "2");
    const paints = readMtl(
      "# paints\nnewmtl Paint#1\nKd 1 0 0 # red\nnewmtl Paint#2\nKd 0 0 1\n",
    );
    assert.deepEqual(paints.get("Paint#1"), { color: "#ff0000" });
    assert.deepEqual(paints.get("Paint#2"), { color: "#0000ff" });
    const mesh = readObj(
      "v 0 0 0\nv 1 0 0\nv 0 1 0\nusemtl Paint#1\nf 1 2 3\nusemtl Paint#2\nf 1 2 3\n",
      paints,
    );
    assert.deepEqual(
      mesh.triangles.map((triangle) => triangle.color),
      ["#ff0000", "#0000ff"],
    );
  });

  it("reads an OBJ with its materials: colours, pictures, polygons and negative numbers", () => {
    const mtl = readMtl(
      "# materials\nnewmtl red\nKd 1 0 0\nnewmtl wood\nKd 0.5 0.5 0.5\nmap_Kd -s 1 1 wood.png\nKd 1\nnewmtl plain\n",
    );
    assert.deepEqual(mtl.get("red"), { color: "#ff0000" });
    assert.deepEqual(mtl.get("wood"), {
      color: "#808080",
      texture: "wood.png",
    });
    assert.deepEqual(mtl.get("plain"), {});
    const text = [
      "mtllib box.mtl",
      "mtllib more.mtl",
      "v 0 0 0",
      "v 1 0 0",
      "v 1 1 0",
      "v 0 1 0",
      "vt 0 0",
      "vt 1 0",
      "vt 1 1",
      "vt 0 1",
      "vt 0.5",
      "usemtl red",
      "f 1 2 3 4",
      "usemtl wood",
      "f -4/-4 -3/-3 -2/-2",
      "f 1/1/1 3/3/1 4",
      "usemtl unknown",
      "f 1 2 3",
      "g ignored",
    ].join("\n");
    assert.deepEqual(objLibraries(text), ["box.mtl", "more.mtl"]);
    const mesh = readObj(text, mtl);
    assert.equal(mesh.triangles.length, 5);
    assert.equal(mesh.triangles[0]?.color, "#ff0000");
    assert.equal(mesh.triangles[2]?.texture, 0);
    // Counted back from the last place, which has its second number missing.
    assert.deepEqual(mesh.triangles[2]?.uv, [
      [1, 0],
      [1, 1],
      [0, 1],
    ]);
    // A corner without its place on the picture: the colour alone.
    assert.equal(mesh.triangles[3]?.texture, undefined);
    assert.equal(mesh.triangles[3]?.color, "#808080");
    assert.equal(mesh.triangles[4]?.color, undefined);
    assert.deepEqual(mesh.textures, ["wood.png"]);
    assert.equal(
      readObj("v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3").textures,
      undefined,
    );
  });

  it("refuses an OBJ without triangles, with a face of points it lacks, or with too many", () => {
    assert.throws(() => readObj("v 0 0 0"), /no triangles/);
    assert.throws(
      () => readObj("v 0 0 0\nv 1 0 x\nv 0 1 0\nf 1 2 3"),
      /no triangles/,
    );
    assert.throws(() => readObj("v 0 0 0\nf 1 2 3"), /lacks/);
    assert.throws(() => readObj("v 0 0 0\nv 1 0 0\nf 1 2 -5"), /lacks/);
    assert.throws(
      () =>
        readObj(
          `v 0 0 0\nv 1 0 0\nv 0 1 0\nf ${"1 2 3 ".repeat(Math.ceil(MAX_FILE_TRIANGLES / 3) + 2)}`,
        ),
      /more than/,
    );
  });
});

describe("a model made ready to unfold", () => {
  it("refuses a face that names no point of the model, such as __proto__", () => {
    const positions: Mesh["positions"] = [
      [0, 0, 0],
      [1, 0, 0],
      [0, 1, 0],
    ];
    for (const corner of ["__proto__", "constructor", 3, -1, 0.5]) {
      const mesh = {
        positions,
        triangles: [{ corners: [0, 1, corner] }],
      } as unknown as Mesh;
      assert.throws(
        () => cleanMesh(mesh, 1e-6),
        /A face of the model names a point it lacks/,
      );
    }
    assert.equal(Object.hasOwn(Array.prototype, "0"), false);
  });

  it("makes points one that lie on each other, and drops triangles without area or twice", () => {
    const mesh: Mesh = {
      positions: [
        [0, 0, 0],
        [1, 0, 0],
        [0, 1, 0],
        [1e-9, 0, 0],
        [5, 5, 5],
        [2, 0, 0],
      ],
      triangles: [
        { corners: [0, 1, 2] },
        { corners: [3, 1, 2] },
        { corners: [0, 3, 2] },
        { corners: [0, 1, 5] },
      ],
    };
    const clean = cleanMesh(mesh, 1e-6);
    assert.equal(clean.triangles.length, 1);
    assert.equal(clean.positions.length, 3);
  });

  it("makes each point one with the first within the tolerance, in its cell of the grid or the next", () => {
    // The grid has cells of twice the tolerance: 0.1 and 1.7 share one, yet lie apart;
    // 1.9 lies within the tolerance of 1.7 alone, and 2.3, in the next cell, too.
    const mesh: Mesh = {
      positions: [
        [0.1, 0, 0],
        [1.7, 0, 0],
        [1.9, 0, 0],
        [2.3, 0, 0],
        [0, 3, 0],
        [0, -3, 0],
        [-3, 0, 5],
      ],
      triangles: [
        { corners: [0, 4, 6] },
        { corners: [1, 4, 6] },
        { corners: [2, 5, 6] },
        { corners: [3, 5, 4] },
      ],
    };
    const clean = cleanMesh(mesh, 1);
    assert.deepEqual(clean.positions, [
      [0.1, 0, 0],
      [0, 3, 0],
      [-3, 0, 5],
      [1.7, 0, 0],
      [0, -3, 0],
    ]);
    assert.deepEqual(
      clean.triangles.map((triangle) => triangle.corners),
      [
        [0, 1, 2],
        [3, 1, 2],
        [3, 4, 2],
        [3, 4, 1],
      ],
    );
  });

  it("turns all triangles one way and outward, also a model turned inside out", () => {
    const box = shapeMesh({ kind: "box" });
    const inside: Mesh = {
      ...box,
      triangles: box.triangles.map(({ corners: [a, b, c] }, at) => ({
        corners: (at % 2 === 0 ? [a, c, b] : [a, b, c]) as [
          number,
          number,
          number,
        ],
        color: "#ff0000",
        texture: 0,
        uv: [
          [0, 0],
          [1, 0],
          [0, 1],
        ] as const,
      })),
    };
    const turned = orientMesh(inside);
    assert.ok(Math.abs(volume(turned) - volume(box)) < 1e-6);
    assert.equal(turned.triangles[0]?.color, "#ff0000");
    const flippedAll: Mesh = {
      ...box,
      triangles: box.triangles.map(({ corners: [a, b, c] }) => ({
        corners: [a, c, b] as [number, number, number],
      })),
    };
    assert.ok(volume(orientMesh(flippedAll)) > 0);
  });

  it("makes the triangles of one flat side one face, apart by colour", () => {
    const box = orientMesh(shapeMesh({ kind: "box" }));
    const solid = facesOf(box, 1e-6);
    assert.equal(solid.faces.length, 6);
    assert.ok(solid.faces.every((face) => face.corners.length === 4));
    const coloured: Mesh = {
      ...box,
      triangles: box.triangles.map((triangle, at) => ({
        ...triangle,
        ...(at === 0 ? { color: "#ff0000" } : {}),
      })),
    };
    const split = facesOf(coloured, 1e-6);
    assert.equal(split.faces.length, 7);
    assert.equal(split.faces.find((face) => face.color)?.color, "#ff0000");
  });

  it("keeps a face round a hole as two, so that each face is a disk", () => {
    // A flat square with a square hole in it, of eight triangles.
    const positions: Vec3[] = [
      [0, 0, 0],
      [3, 0, 0],
      [3, 3, 0],
      [0, 3, 0],
      [1, 1, 0],
      [2, 1, 0],
      [2, 2, 0],
      [1, 2, 0],
    ];
    const ring: [number, number, number][] = [];
    for (let side = 0; side < 4; side += 1) {
      const o = side;
      const o2 = (side + 1) % 4;
      ring.push([o, o2, 4 + o2], [o, 4 + o2, 4 + o]);
    }
    const solid = facesOf(
      {
        positions,
        triangles: ring.map((corners) => ({ corners })),
        textures: ["a.png"],
      },
      1e-6,
    );
    assert.ok(solid.faces.length >= 2);
    assert.deepEqual(solid.textures, ["a.png"]);
    for (const face of solid.faces) {
      assert.equal(new Set(face.corners).size, face.corners.length);
    }
    const area = solid.faces.reduce((sum, face) => sum + face.area, 0);
    assert.ok(Math.abs(area - 8) < 1e-9);
  });

  it("tells open edges and edges of more than two triangles", () => {
    const open: Mesh = {
      positions: [
        [0, 0, 0],
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
        [0, 0, -1],
      ],
      triangles: [
        { corners: [0, 1, 2] },
        { corners: [0, 1, 3] },
        { corners: [0, 1, 4] },
      ],
    };
    assert.equal(orientMesh(open).triangles.length, 3);
    assert.equal(facesOf(open, 1e-6).faces.length, 3);
    const report = meshReport(open);
    assert.equal(report.triangles, 3);
    assert.ok(report.open > 0);
    assert.equal(report.crowded, 1);
    assert.equal(edgesOf([[0, 1, 2]]).size, 3);
  });
});

describe("a detailed model simplified", () => {
  it("keeps its shape closed with the triangles asked", () => {
    const fine = orientMesh(shapeMesh({ kind: "icosphere", detail: 3 }));
    const coarse = cleanMesh(simplifyMesh(fine, 200), 1e-6);
    assert.ok(coarse.triangles.length <= 200);
    assert.ok(coarse.triangles.length > 150);
    assert.equal(meshReport(coarse).open, 0);
    const size = sizeOf(coarse.positions);
    assert.ok(Math.abs(size[0] - 80) < 4);
    assert.ok(volume(orientMesh(coarse)) > 0.8 * volume(fine));
  });

  it("simplifies a model of more points than a call takes numbers", () => {
    // A scan of 60,000 points, of which this part of it has a few triangles.
    const ball = shapeMesh({ kind: "icosphere", detail: 1 });
    const more = Array.from({ length: 60_000 }, (_, at): Vec3 => [at, 0, 0]);
    const fewer = simplifyMesh(
      { positions: [...ball.positions, ...more], triangles: ball.triangles },
      40,
    );
    assert.ok(fewer.triangles.length <= 40);
    assert.equal(meshReport(cleanMesh(fewer, 1e-6)).open, 0);
  });

  it("keeps the colours and the border of an open model, and leaves a small one", () => {
    const box = shapeMesh({ kind: "ball", sides: 16, rings: 8 });
    const open: Mesh = {
      positions: box.positions,
      triangles: box.triangles.slice(4).map((triangle) => ({
        ...triangle,
        color: "#00ff00",
      })),
    };
    const fewer = simplifyMesh(cleanMesh(open, 1e-6), 60);
    assert.ok(fewer.triangles.length <= 60);
    assert.ok(
      fewer.triangles.every((triangle) => triangle.color === "#00ff00"),
    );
    const small = shapeMesh({ kind: "box" });
    assert.equal(simplifyMesh(small, 100).triangles.length, 12);
  });

  it("pulls flat sides together, and stops where the surface would pinch or fold", () => {
    // A box whose sides are grids of squares: the points inside a side lie in one plane.
    const positions: Vec3[] = [];
    const triangles: { corners: [number, number, number] }[] = [];
    const steps = 4;
    const at = new Map<string, number>();
    const point = (p: Vec3) => {
      const key = p.join(",");
      let found = at.get(key);
      if (found === undefined) {
        found = positions.length;
        at.set(key, found);
        positions.push(p);
      }
      return found;
    };
    const axes: [Vec3, Vec3, Vec3][] = [
      [
        [0, 0, 0],
        [0, 1, 0],
        [1, 0, 0],
      ],
      [
        [0, 0, 1],
        [1, 0, 0],
        [0, 1, 0],
      ],
      [
        [0, 0, 0],
        [1, 0, 0],
        [0, 0, 1],
      ],
      [
        [0, 1, 0],
        [0, 0, 1],
        [1, 0, 0],
      ],
      [
        [0, 0, 0],
        [0, 0, 1],
        [0, 1, 0],
      ],
      [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ],
    ];
    for (const [origin, u, v] of axes) {
      const at2 = (i: number, j: number) =>
        point(
          plus(
            origin,
            plus(times(u, (i / steps) * 40), times(v, (j / steps) * 40)),
          ),
        );
      for (let i = 0; i < steps; i += 1) {
        for (let j = 0; j < steps; j += 1) {
          triangles.push(
            { corners: [at2(i, j), at2(i + 1, j), at2(i + 1, j + 1)] },
            { corners: [at2(i, j), at2(i + 1, j + 1), at2(i, j + 1)] },
          );
        }
      }
    }
    const grid = orientMesh({ positions, triangles });
    const fewer = simplifyMesh(grid, 12);
    assert.ok(fewer.triangles.length < grid.triangles.length / 4);
    assert.deepEqual(sizeOf(cleanMesh(fewer, 1e-6).positions), [40, 40, 40]);
    // Down to four of the twenty of an icosahedron: it stops before it pinches.
    const tight = simplifyMesh(shapeMesh({ kind: "icosphere", detail: 0 }), 2);
    assert.ok(tight.triangles.length >= 4);
    assert.equal(meshReport(cleanMesh(tight, 1e-6)).crowded, 0);
  });
});
