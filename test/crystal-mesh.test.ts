import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import {
  type Mesh,
  MODEL_FORMATS,
  MOST_PLACES,
  MOST_UNPACKED,
  MOST_VERTICES,
  ModelError,
  meshBox,
  modelFormatOf,
  readModel,
  writeModel,
} from "../src/shared/crystal/mesh.ts";

/** A cube of 10 mm from the origin, each triangle counter-clockwise seen from outside. */
const CUBE: Mesh = {
  positions: Float32Array.from({ length: 24 }, (_, at) => {
    const vertex = Math.floor(at / 3);
    return ((vertex >> (at % 3)) & 1) * 10;
  }),
  triangles: Uint32Array.from([
    0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6, 0, 1, 4, 1, 5, 4, 2, 6, 3, 3, 6, 7, 0,
    4, 2, 2, 4, 6, 1, 3, 5, 3, 7, 5,
  ]),
};

/** One triangle in the plane of z = 0. */
const TRIANGLE: Mesh = {
  positions: Float32Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0]),
  triangles: Uint32Array.from([0, 1, 2]),
};

/** A number to a thousandth, without a negative zero. */
const thousandth = (value: number) => Math.round(value * 1000) / 1000 + 0;

/** The corners of each triangle of a mesh, to a thousandth of a mm, as the formats in text write them. */
function cornersOf(mesh: Mesh): number[][] {
  const corners: number[][] = [];
  for (let at = 0; at < mesh.triangles.length; at += 3) {
    corners.push(
      [0, 1, 2].flatMap((corner) => {
        const vertex = mesh.triangles[at + corner] as number;
        return [0, 1, 2].map((axis) =>
          thousandth(mesh.positions[vertex * 3 + axis] as number),
        );
      }),
    );
  }
  return corners;
}

/** The positions of a mesh as plain numbers, each to a thousandth. */
function positionsOf(mesh: Mesh): number[] {
  return [...mesh.positions].map(thousandth);
}

/** Asserts that a function throws a ModelError with the message. */
function refuses(run: () => unknown, message: string | RegExp): void {
  assert.throws(run, (error: unknown) => {
    assert.ok(error instanceof ModelError, String(error));
    if (typeof message === "string") {
      assert.equal(error.message, message);
    } else {
      assert.match(error.message, message);
    }
    return true;
  });
}

/** A file in text as bytes. */
const text = (lines: readonly string[], end = "\n") => strToU8(lines.join(end));

const JSON_CHUNK = 0x4e4f534a;
const BIN_CHUNK = 0x004e4942;

/** A GLB of chunks, each padded to 4 bytes as glTF asks: the JSON with spaces, the rest with zeros. */
function glbOf(chunks: readonly (readonly [number, Uint8Array])[]): Uint8Array {
  const padded = chunks.map(([type, data]) => {
    const copy = new Uint8Array(Math.ceil(data.length / 4) * 4).fill(
      type === JSON_CHUNK ? 0x20 : 0,
    );
    copy.set(data);
    return [type, copy] as const;
  });
  const total = padded.reduce((sum, [, data]) => sum + 8 + data.length, 12);
  const bytes = new Uint8Array(total);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, total, true);
  let at = 12;
  for (const [type, data] of padded) {
    view.setUint32(at, data.length, true);
    view.setUint32(at + 4, type, true);
    bytes.set(data, at + 8);
    at += 8 + data.length;
  }
  return bytes;
}

/** A GLB of its JSON and its binary chunk. */
function glb(json: object, bin: Uint8Array = new Uint8Array(0)): Uint8Array {
  return glbOf([
    [JSON_CHUNK, strToU8(JSON.stringify(json))],
    [BIN_CHUNK, bin],
  ]);
}

/** Bytes of numbers, each of a type, little-endian as glTF has them. */
function binOf(
  values: readonly (readonly ["f" | "u8" | "u16" | "u32", number])[],
): Uint8Array {
  const sizes = { f: 4, u8: 1, u16: 2, u32: 4 };
  const bytes = new Uint8Array(
    values.reduce((sum, [type]) => sum + sizes[type], 0),
  );
  const view = new DataView(bytes.buffer);
  let at = 0;
  for (const [type, value] of values) {
    if (type === "f") {
      view.setFloat32(at, value, true);
    } else if (type === "u8") {
      view.setUint8(at, value);
    } else if (type === "u16") {
      view.setUint16(at, value, true);
    } else {
      view.setUint32(at, value, true);
    }
    at += sizes[type];
  }
  return bytes;
}

/** Floats of 4 bytes, little-endian. */
function floats(...values: number[]): Uint8Array {
  return binOf(values.map((value) => ["f", value] as const));
}

/** The JSON of a GLB. */
function glbJson(bytes: Uint8Array): Record<string, unknown> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return JSON.parse(
    strFromU8(bytes.subarray(20, 20 + view.getUint32(12, true))),
  );
}

/** How to write each type of a property of a PLY, and its bytes. */
const PLY_WRITERS: Readonly<
  Record<
    string,
    readonly [
      number,
      (view: DataView, at: number, value: number, little: boolean) => void,
    ]
  >
> = {
  char: [1, (view, at, value) => view.setInt8(at, value)],
  int8: [1, (view, at, value) => view.setInt8(at, value)],
  uchar: [1, (view, at, value) => view.setUint8(at, value)],
  uint8: [1, (view, at, value) => view.setUint8(at, value)],
  short: [2, (view, at, value, little) => view.setInt16(at, value, little)],
  int16: [2, (view, at, value, little) => view.setInt16(at, value, little)],
  ushort: [2, (view, at, value, little) => view.setUint16(at, value, little)],
  uint16: [2, (view, at, value, little) => view.setUint16(at, value, little)],
  int: [4, (view, at, value, little) => view.setInt32(at, value, little)],
  int32: [4, (view, at, value, little) => view.setInt32(at, value, little)],
  uint: [4, (view, at, value, little) => view.setUint32(at, value, little)],
  uint32: [4, (view, at, value, little) => view.setUint32(at, value, little)],
  float: [4, (view, at, value, little) => view.setFloat32(at, value, little)],
  float32: [4, (view, at, value, little) => view.setFloat32(at, value, little)],
  double: [8, (view, at, value, little) => view.setFloat64(at, value, little)],
  float64: [8, (view, at, value, little) => view.setFloat64(at, value, little)],
};

/** A value of each type of PLY that reads back right only in its own size and sign. */
const PLY_SAMPLES: Readonly<Record<string, number>> = {
  char: -100,
  int8: -100,
  uchar: 200,
  uint8: 200,
  short: -30000,
  int16: -30000,
  ushort: 60000,
  uint16: 60000,
  int: -2e9,
  int32: -2e9,
  uint: 4e9,
  uint32: 4e9,
  float: 1.5,
  float32: -2.25,
  double: 0.1,
  float64: -0.3,
};

/** A binary PLY of its header lines and its values, each of a type, in a byte order. */
function binaryPly(
  header: readonly string[],
  values: readonly (readonly [string, number])[],
  little: boolean,
): Uint8Array {
  const head = text([
    "ply",
    `format ${little ? "binary_little_endian" : "binary_big_endian"} 1.0`,
    ...header,
    "end_header",
    "",
  ]);
  const writers = values.map(([type]) => PLY_WRITERS[type]);
  const bytes = new Uint8Array(
    writers.reduce((sum, writer) => sum + (writer?.[0] as number), head.length),
  );
  bytes.set(head);
  const view = new DataView(bytes.buffer);
  let at = head.length;
  values.forEach(([, value], index) => {
    const [length, write] = writers[index] as NonNullable<
      (typeof writers)[number]
    >;
    write(view, at, value, little);
    at += length;
  });
  return bytes;
}

/** A 3MF of model files, each by its path in the zip. */
function threeMf(files: Readonly<Record<string, string>>): Uint8Array {
  return zipSync(
    Object.fromEntries(
      Object.entries(files).map(([name, xml]) => [name, strToU8(xml)]),
    ),
  );
}

/** A 3MF object of a mesh, its vertices as [x, y, z] and its triangles as [v1, v2, v3]. */
function meshObject(
  id: string,
  vertices: readonly (readonly number[])[],
  triangles: readonly (readonly number[])[],
  more = "",
): string {
  return `<object id="${id}" type="model"><mesh><vertices>${vertices
    .map(([x, y, z]) => `<vertex x="${x}" y="${y}" z="${z}"/>`)
    .join("")}</vertices><triangles>${triangles
    .map(([a, b, c]) => `<triangle v1="${a}" v2="${b}" v3="${c}"/>`)
    .join("")}</triangles></mesh>${more}</object>`;
}

describe("the formats of models", () => {
  it("knows a format by the ending of a name, in any case, and no other", () => {
    assert.deepEqual(MODEL_FORMATS, ["stl", "obj", "ply", "3mf", "amf", "glb"]);
    assert.equal(modelFormatOf("Cat.STL"), "stl");
    assert.equal(modelFormatOf("the.cat.glb"), "glb");
    assert.equal(modelFormatOf("Cat.3MF"), "3mf");
    assert.equal(modelFormatOf("cat.png"), null);
    assert.equal(modelFormatOf("cat"), null);
  });

  it("measures the box of a mesh by its least and its most x, y and z", () => {
    assert.deepEqual(meshBox(CUBE), { min: [0, 0, 0], max: [10, 10, 10] });
    assert.deepEqual(
      meshBox({
        positions: Float32Array.from([-1, 5, 2, 3, -4, 0.5]),
        triangles: new Uint32Array(0),
      }),
      { min: [-1, -4, 0.5], max: [3, 5, 2] },
    );
  });
});

describe("writing a model and reading it back", () => {
  for (const format of MODEL_FORMATS) {
    it(`keeps every triangle of a cube in place as ${format.toUpperCase()}`, () => {
      const mesh = readModel(writeModel(CUBE, format), format);
      assert.deepEqual(cornersOf(mesh), cornersOf(CUBE));
      assert.deepEqual(meshBox(mesh), meshBox(CUBE));
    });
  }

  it("keeps a triangle whichever of its corners is the first vertex", () => {
    for (const triangles of [
      [0, 1, 2],
      [2, 0, 1],
      [1, 2, 0],
    ]) {
      const mesh = readModel(
        writeModel(
          { ...TRIANGLE, triangles: Uint32Array.from(triangles) },
          "obj",
        ),
        "obj",
      );
      assert.deepEqual([...mesh.triangles], triangles);
    }
  });

  it("keeps the vertices shared in all but an STL, which has three of its own to each triangle", () => {
    for (const format of ["obj", "ply", "3mf", "amf", "glb"] as const) {
      const mesh = readModel(writeModel(CUBE, format), format);
      assert.equal(mesh.positions.length, 24, format);
      assert.deepEqual([...mesh.triangles], [...CUBE.triangles], format);
    }
    assert.equal(
      readModel(writeModel(CUBE, "stl"), "stl").positions.length,
      12 * 9,
    );
  });

  it("reads an STL with more after its triangles, and a side with a dent without a triangle outside it", () => {
    const stl = writeModel(CUBE, "stl");
    const longer = new Uint8Array(stl.length + 3);
    longer.set(stl);
    assert.deepEqual(readModel(longer, "stl"), readModel(stl, "stl"));
    // The side of an L as one face of an OBJ and of a PLY: its area is that of the L.
    const bend = [
      [40, 0],
      [40, 10],
      [10, 10],
      [10, 40],
      [0, 40],
      [0, 0],
    ];
    const ply = `ply\nformat ascii 1.0\nelement vertex 6\nproperty float x\nproperty float y\nproperty float z\nelement face 1\nproperty list uchar int vertex_indices\nend_header\n${bend.map(([x, y]) => `${x} ${y} 0`).join("\n")}\n6 0 1 2 3 4 5\n`;
    const obj = `${bend.map(([x, y]) => `v ${x} ${y} 0`).join("\n")}\nf 1 2 3 4 5 6\n`;
    for (const mesh of [
      readModel(strToU8(ply), "ply"),
      readModel(strToU8(obj), "obj"),
    ]) {
      let area = 0;
      for (let at = 0; at < mesh.triangles.length; at += 3) {
        const [a, b, c] = [0, 1, 2].map((corner) => {
          const from = (mesh.triangles[at + corner] as number) * 3;
          return [mesh.positions[from], mesh.positions[from + 1]];
        }) as [number, number][] as [
          [number, number],
          [number, number],
          [number, number],
        ];
        const twice =
          (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
        assert.ok(twice > 0, "each triangle turns as the side does");
        area += twice / 2;
      }
      assert.equal(area, 700);
    }
  });

  it("writes the lengths of the formats in text to a thousandth of a mm", () => {
    const mesh: Mesh = {
      positions: Float32Array.from([12.3456, -0.0004, 7, 1, 0, 0, 0, 1, 0]),
      triangles: Uint32Array.from([0, 1, 2]),
    };
    assert.match(strFromU8(writeModel(mesh, "obj")), /^v 12\.346 0 7$/m);
    for (const format of ["obj", "3mf", "amf"] as const) {
      const read = readModel(writeModel(mesh, format), format);
      assert.deepEqual(
        [...read.positions.slice(0, 3)],
        [Math.fround(12.346), 0, 7],
        format,
      );
    }
  });

  it("names the model in an OBJ, a 3MF and an AMF, Promptline where it has no name, with the special characters of XML as entities", () => {
    const name = 'Cat <"one"> & co';
    const obj = strFromU8(writeModel(TRIANGLE, "obj", name));
    assert.match(obj, /^# Cat <"one"> & co, in mm$/m);
    assert.match(obj, /^o Cat_<"one">_&_co$/m);
    assert.match(strFromU8(writeModel(TRIANGLE, "obj")), /^o Promptline$/m);
    const files = unzipSync(writeModel(TRIANGLE, "3mf", name));
    assert.deepEqual(Object.keys(files).sort(), [
      "3D/3dmodel.model",
      "[Content_Types].xml",
      "_rels/.rels",
    ]);
    const model = strFromU8(files["3D/3dmodel.model"] as Uint8Array);
    assert.match(model, /<model unit="millimeter"/);
    assert.match(model, /name="Cat &#60;&#34;one&#34;&#62; &#38; co"/);
    assert.match(model, /<build><item objectid="1"\/><\/build>/);
    assert.match(
      strFromU8(writeModel(TRIANGLE, "amf", name)),
      /<amf unit="millimeter" version="1\.1"><metadata type="name">Cat &#60;&#34;one&#34;&#62; &#38; co<\/metadata>/,
    );
  });

  it("writes a binary STL with the unit normal of each triangle, and none for a triangle of no area", () => {
    const cube = writeModel(CUBE, "stl");
    assert.equal(cube.length, 84 + 12 * 50);
    assert.equal(strFromU8(cube.subarray(0, 22)), "Promptline crystal, mm");
    const view = new DataView(cube.buffer);
    assert.equal(view.getUint32(80, true), 12);
    const normal = (at: DataView, face: number) =>
      [0, 1, 2].map(
        (axis) => at.getFloat32(84 + face * 50 + axis * 4, true) + 0,
      );
    // The first two triangles lie on the bottom of the cube, the last two on its right.
    assert.deepEqual(normal(view, 0), [0, 0, -1]);
    assert.deepEqual(normal(view, 11), [1, 0, 0]);
    // One that leans every way: along (1, 2, 3) by the right hand.
    const leaning: Mesh = {
      positions: Float32Array.from([6, 0, 0, 0, 3, 0, 0, 0, 2]),
      triangles: Uint32Array.from([0, 1, 2]),
    };
    assert.deepEqual(
      normal(new DataView(writeModel(leaning, "stl").buffer), 0),
      [1, 2, 3].map((value) => Math.fround(value / Math.sqrt(14))),
    );
    const point: Mesh = {
      positions: Float32Array.from([1, 1, 1, 1, 1, 1, 1, 1, 1]),
      triangles: Uint32Array.from([0, 1, 2]),
    };
    assert.deepEqual(
      normal(new DataView(writeModel(point, "stl").buffer), 0),
      [0, 0, 0],
    );
  });

  it("writes a binary PLY, little-endian, with its faces where it has any", () => {
    const head = strFromU8(writeModel(CUBE, "ply").subarray(0, 200));
    assert.match(head, /^ply\nformat binary_little_endian 1\.0\n/);
    assert.match(head, /\nelement vertex 8\n/);
    assert.match(
      head,
      /\nelement face 12\nproperty list uchar int vertex_indices\nend_header\n/,
    );
  });

  it("writes a cloud of points as a PLY that reads back as the same cloud, as an OBJ, a 3MF and an AMF do", () => {
    const cloud: Mesh = {
      positions: Float32Array.from([1, 2, 3, -4, 5.5, 6, 0, 0, 0.25]),
      triangles: new Uint32Array(0),
    };
    const ply = writeModel(cloud, "ply");
    assert.doesNotMatch(strFromU8(ply.subarray(0, 120)), /element face/);
    const read = readModel(ply, "ply");
    assert.deepEqual([...read.positions], [...cloud.positions]);
    assert.equal(read.triangles.length, 0);
    for (const format of ["obj", "3mf", "amf"] as const) {
      const back = readModel(writeModel(cloud, format), format);
      assert.deepEqual(positionsOf(back), positionsOf(cloud), format);
      assert.equal(back.triangles.length, 0, format);
    }
  });

  it("writes a cloud of points into a GLB as points, of which it reads no triangles back, as an STL has none", () => {
    const cloud: Mesh = {
      positions: Float32Array.from([1, 2, 3, 4, 5, 6]),
      triangles: new Uint32Array(0),
    };
    const bytes = writeModel(cloud, "glb");
    const json = glbJson(bytes) as {
      meshes: { primitives: { mode: number; indices?: number }[] }[];
      accessors: unknown[];
      bufferViews: unknown[];
    };
    assert.equal(json.meshes[0]?.primitives[0]?.mode, 0);
    assert.equal(json.meshes[0]?.primitives[0]?.indices, undefined);
    assert.equal(json.accessors.length, 1);
    assert.equal(json.bufferViews.length, 1);
    refuses(() => readModel(bytes, "glb"), "The model holds no vertices.");
    refuses(
      () => readModel(writeModel(cloud, "stl"), "stl"),
      "The model holds no vertices.",
    );
  });

  it("writes a GLB in metres, its JSON padded to four bytes, with the box of its positions", () => {
    const bytes = writeModel(CUBE, "glb");
    const view = new DataView(bytes.buffer);
    assert.equal(view.getUint32(0, true), 0x46546c67);
    assert.equal(view.getUint32(4, true), 2);
    assert.equal(view.getUint32(8, true), bytes.length);
    const length = view.getUint32(12, true);
    assert.equal(length % 4, 0);
    assert.equal(view.getUint32(16, true), JSON_CHUNK);
    assert.equal(view.getUint32(20 + length, true), 8 * 12 + 36 * 4);
    assert.equal(view.getUint32(20 + length + 4, true), BIN_CHUNK);
    const json = glbJson(bytes) as {
      accessors: { min?: number[]; max?: number[]; count: number }[];
    };
    assert.deepEqual(json.accessors[0]?.min, [0, 0, 0]);
    assert.deepEqual(
      json.accessors[0]?.max,
      [0.01, 0.01, 0.01].map(Math.fround),
    );
    assert.equal(json.accessors[1]?.count, 36);
  });

  it("writes the triangles of a mesh that lie inside a larger buffer", () => {
    const larger = new Uint32Array([7, 7, ...CUBE.triangles]);
    const mesh: Mesh = {
      positions: CUBE.positions,
      triangles: larger.subarray(2),
    };
    const read = readModel(writeModel(mesh, "glb"), "glb");
    assert.deepEqual([...read.triangles], [...CUBE.triangles]);
  });
});

describe("reading an STL", () => {
  it("reads one in text, its vertices three to a triangle, after any space before solid", () => {
    const mesh = readModel(
      text([
        "  solid cat",
        "facet normal 0 0 1",
        "  outer loop",
        "    vertex 0 0 0",
        "    vertex 1.5 0 0",
        "    vertex 0 1 -2e1",
        "  endloop",
        "endfacet",
        "facet normal 0 0 1",
        " outer loop",
        "  vertex\t1 0 0",
        "  vertex 1 1 0",
        "  vertex 0 1 0",
        " endloop",
        "endfacet",
        "endsolid cat",
      ]),
      "stl",
    );
    assert.deepEqual(
      [...mesh.positions],
      [0, 0, 0, 1.5, 0, 0, 0, 1, -20, 1, 0, 0, 1, 1, 0, 0, 1, 0],
    );
    assert.deepEqual([...mesh.triangles], [0, 1, 2, 3, 4, 5]);
  });

  it("reads one in binary by its length, even where its header starts with solid, as some programs write it", () => {
    const bytes = writeModel(TRIANGLE, "stl");
    bytes.set(strToU8("solid made by another program"));
    const mesh = readModel(bytes, "stl");
    assert.deepEqual([...mesh.positions], [...TRIANGLE.positions]);
    assert.deepEqual([...mesh.triangles], [0, 1, 2]);
  });

  it("reads one in binary with more after its last triangle, as some programs append it", () => {
    const stl = writeModel(CUBE, "stl");
    const longer = new Uint8Array(stl.length + 5);
    longer.set(stl);
    assert.deepEqual(cornersOf(readModel(longer, "stl")), cornersOf(CUBE));
  });

  it("reads one in binary that lies inside a larger buffer", () => {
    const stl = writeModel(CUBE, "stl");
    const larger = new Uint8Array(stl.length + 7);
    larger.set(stl, 3);
    const mesh = readModel(larger.subarray(3, 3 + stl.length), "stl");
    assert.deepEqual(cornersOf(mesh), cornersOf(CUBE));
  });

  it("refuses a file that is neither, short or long", () => {
    refuses(
      () => readModel(strToU8("cat"), "stl"),
      "The STL is neither binary nor text.",
    );
    const long = new Uint8Array(200);
    long.set(strToU8("not a model"));
    refuses(
      () => readModel(long, "stl"),
      "The STL is neither binary nor text.",
    );
  });
});

describe("reading an OBJ", () => {
  it("reads its vertices and fans each face into triangles, from the first corner, whatever else the file has", () => {
    const mesh = readModel(
      text(
        [
          "# A square, a triangle and a pentagon, in mm",
          "mtllib cat.mtl",
          "o Cat",
          "",
          "v 0 0 0",
          "v 10 0 0",
          "  v 10 10 0  ",
          "v 0 10 0 1.0",
          "vn 0 0 1",
          "vt 0.5 0.5",
          "v 1 2",
          "f 1/1/1 2/2/1 3/3/1 4/4/1",
          "f -4 -3 -1",
          "f 1//1 2//1",
          "v -5 5 0",
          "f 1 2 3 4 5",
          "s off",
        ],
        "\r\n",
      ),
      "obj",
    );
    // The vertex of only two numbers is none, and a face of two corners none either.
    assert.equal(mesh.positions.length, 15);
    assert.deepEqual([...mesh.positions.slice(6, 12)], [10, 10, 0, 0, 10, 0]);
    assert.deepEqual(
      [...mesh.triangles],
      [0, 1, 2, 0, 2, 3, 0, 1, 3, 0, 1, 2, 0, 2, 3, 0, 3, 4],
    );
  });

  it("refuses an OBJ of no vertices", () => {
    refuses(
      () => readModel(text(["# nothing", "o Empty"]), "obj"),
      "The model holds no vertices.",
    );
  });
});

describe("reading a PLY", () => {
  it("reads one in text, its faces fanned into triangles, and leaves out what it doesn't need", () => {
    const mesh = readModel(
      text(
        [
          "ply",
          "format ascii 1.0",
          "comment made by hand",
          "property float stray",
          "element vertex 4",
          "property float x",
          "property float y",
          "property float z",
          "property uchar red",
          "element face 3",
          "property uchar flags",
          "property list uchar int vertex_indices",
          "property list uchar float texcoord",
          "element edge 1",
          "property list uchar int vertices",
          "element material 1",
          "property float shine",
          "end_header",
          "0 0 0 255",
          "10 0 0 0",
          "10 10 0.5 0",
          "-1 10 0 0",
          "1 4 0 1 2 3 2 0.5 0.5",
          "0 3 0 2 3 0",
          "0 0 0",
          "2 0 1",
          "0.5",
        ],
        "\r\n",
      ),
      "ply",
    );
    assert.deepEqual(
      [...mesh.positions],
      [0, 0, 0, 10, 0, 0, 10, 10, 0.5, -1, 10, 0],
    );
    assert.deepEqual([...mesh.triangles], [0, 1, 2, 0, 2, 3, 0, 2, 3]);
  });

  it("finds the data after a header with a comment in any language", () => {
    const plain = writeModel(TRIANGLE, "ply");
    const line = strToU8("comment Büste von Jörg, 日本\n");
    const at = strFromU8(plain, true).indexOf("comment");
    const named = Uint8Array.from([
      ...plain.subarray(0, at),
      ...line,
      ...plain.subarray(at),
    ]);
    assert.deepEqual(readModel(named, "ply"), readModel(plain, "ply"));
  });

  it("reads a cloud of points in text, a PLY without faces", () => {
    const mesh = readModel(
      text([
        "ply",
        "format ascii 1.0",
        "element vertex 2",
        "property float z",
        "property float y",
        "property float x",
        "end_header",
        "3 2 1",
        "6 5 4",
        "",
      ]),
      "ply",
    );
    assert.deepEqual([...mesh.positions], [1, 2, 3, 4, 5, 6]);
    assert.equal(mesh.triangles.length, 0);
  });

  for (const little of [true, false]) {
    it(`reads each type of number of a PLY in binary, ${little ? "little" : "big"}-endian`, () => {
      for (const [type, value] of Object.entries(PLY_SAMPLES)) {
        const mesh = readModel(
          binaryPly(
            [
              "element vertex 1",
              `property ${type} x`,
              "property float y",
              "property float z",
            ],
            [
              [type, value],
              ["float", 2],
              ["float", 3],
            ],
            little,
          ),
          "ply",
        );
        assert.deepEqual([...mesh.positions], [Math.fround(value), 2, 3], type);
      }
    });
  }

  it("reads a PLY in binary, big-endian, with its faces from their first list, and every other element passed over", () => {
    const vertex = (x: number, y: number, z: number) =>
      [
        ["uchar", 7],
        ["double", x],
        ["float", y],
        ["int", z],
      ] as const;
    const mesh = readModel(
      binaryPly(
        [
          "comment a vertex has its colour before its place",
          "element vertex 4",
          "property uchar red",
          "property double x",
          "property float y",
          "property int z",
          "element face 2",
          "property list uint8 uint32 vertex_indices",
          "property list uchar float texcoord",
          "element edge 1",
          "property int vertex1",
          "property int vertex2",
        ],
        [
          ...vertex(0.5, -1.5, -3),
          ...vertex(2, 0, 0),
          ...vertex(2, 2, 0),
          ...vertex(0, 2, 0),
          ["uint8", 4],
          ["uint32", 0],
          ["uint32", 1],
          ["uint32", 2],
          ["uint32", 3],
          ["uchar", 2],
          ["float", 0.5],
          ["float", 0.25],
          ["uint8", 3],
          ["uint32", 3],
          ["uint32", 2],
          ["uint32", 1],
          ["uchar", 0],
          ["int", 0],
          ["int", 1],
        ],
        false,
      ),
      "ply",
    );
    assert.deepEqual(
      [...mesh.positions],
      [0.5, -1.5, -3, 2, 0, 0, 2, 2, 0, 0, 2, 0],
    );
    assert.deepEqual([...mesh.triangles], [0, 1, 2, 0, 2, 3, 3, 2, 1]);
  });

  it("finds the end of a header within the first 4096 bytes of a long PLY", () => {
    const many: Mesh = {
      positions: Float32Array.from({ length: 3000 }, (_, at) => at % 17),
      triangles: new Uint32Array(0),
    };
    const ply = writeModel(many, "ply");
    assert.ok(ply.length > 4096);
    assert.deepEqual([...readModel(ply, "ply").positions], [...many.positions]);
  });

  it("refuses a PLY that names an element a count that it can't have", () => {
    for (const count of ["1000000000000", "-1", "1.5", "many"]) {
      refuses(
        () =>
          readModel(
            text([
              "ply",
              "format ascii 1.0",
              "element vertex 1",
              "property float x",
              "property float y",
              "property float z",
              `element camera ${count}`,
              "end_header",
              "0 0 0",
            ]),
            "ply",
          ),
        "The PLY names an element a count that it can't have.",
      );
    }
  });

  it("refuses a PLY without its header, its vertices, their place or a format that it knows", () => {
    refuses(
      () => readModel(text(["plz", "end_header", ""]), "ply"),
      "The PLY has no header.",
    );
    refuses(
      () =>
        readModel(text(["ply", "format ascii 1.0", "element vertex 1"]), "ply"),
      "The PLY has no header.",
    );
    refuses(
      () =>
        readModel(
          text(["ply", "format ascii 1.0", "element face 0", "end_header", ""]),
          "ply",
        ),
      "The PLY has no vertices, or too many.",
    );
    refuses(
      () =>
        readModel(
          text([
            "ply",
            "format binary_little_endian 1.0",
            `element vertex ${MOST_VERTICES + 1}`,
            "property float x",
            "property float y",
            "property float z",
            "end_header",
            "",
          ]),
          "ply",
        ),
      "The PLY has no vertices, or too many.",
    );
    refuses(
      () =>
        readModel(
          text([
            "ply",
            "format ascii 1.0",
            "element vertex 1",
            "property float x",
            "property float y",
            "end_header",
            "1 2",
          ]),
          "ply",
        ),
      "The vertices of the PLY have no x, y and z.",
    );
    const head = (format: string) =>
      text([
        "ply",
        ...(format ? [`format ${format} 1.0`] : []),
        "element vertex 1",
        "property float x",
        "property float y",
        "property float z",
        "end_header",
        "1 2 3",
      ]);
    refuses(
      () => readModel(head("binary_middle_endian"), "ply"),
      "The PLY is of an unknown format, binary_middle_endian.",
    );
    refuses(
      () => readModel(head(""), "ply"),
      "The PLY is of an unknown format, undefined.",
    );
  });

  it("refuses a binary PLY of a type that it doesn't know, or that ends before its data does", () => {
    refuses(
      () =>
        readModel(
          binaryPly(
            [
              "element vertex 1",
              "property int128 x",
              "property float y",
              "property float z",
            ],
            [["float", 1]],
            true,
          ),
          "ply",
        ),
      "The PLY has a property of an unknown type, int128.",
    );
    const ply = writeModel(CUBE, "ply");
    refuses(
      () => readModel(ply.subarray(0, ply.length - 5), "ply"),
      "The PLY ends before its data does.",
    );
  });
});

describe("reading a 3MF", () => {
  it("reads one of 50,000 triangles, more numbers than a call takes", () => {
    const side = 160;
    const positions = Array.from({ length: (side + 1) ** 2 }, (_, at) => [
      at % (side + 1),
      Math.floor(at / (side + 1)),
      0,
    ]).flat();
    const triangles = Array.from({ length: side ** 2 }, (_, at) => {
      const corner = Math.floor(at / side) * (side + 1) + (at % side);
      const [right, up] = [corner + 1, corner + side + 1];
      return [corner, right, up, right, up + 1, up];
    }).flat();
    const large = {
      positions: Float32Array.from(positions),
      triangles: Uint32Array.from(triangles),
    };
    const read = readModel(writeModel(large, "3mf"), "3mf");
    assert.equal(read.triangles.length, 153_600);
    assert.deepEqual(read, {
      ...large,
      objects: [{ name: "Promptline", from: 0 }],
    });
  });

  it("places each object of its build, its components inside it first, in the unit of the model", () => {
    const mesh = readModel(
      threeMf({
        "3D/3dmodel.model": `<?xml version="1.0" encoding="UTF-8"?>
<model unit="centimeter" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">
<resources>
${meshObject(
  "1",
  [
    [0, 0, 0],
    [1, 0, 0],
    [0, 1, 0],
  ],
  [[0, 1, 2]],
)}
<object id="2" type="model"><components><component objectid="1" transform="2 0 0 0 2 0 0 0 2 1 0 0"/><component objectid="3"/></components></object>
</resources>
<build>
<item objectid="2" transform="0 1 0 -1 0 0 0 0 1 10 0 0"/>
<item objectid="1"/>
<item objectid="9"/>
</build>
</model>`,
        // An object of a model file of its own, as 3MF's production extension keeps them.
        "3D/Objects/part.model": `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter"><resources>${meshObject(
          "3",
          [
            [1, 2, 3],
            [2, 2, 3],
            [1, 3, 3],
          ],
          [[0, 1, 2]],
        )}</resources></model>`,
        "Metadata/thumbnail.png": "not a model",
      }),
      "3mf",
    );
    // Object 1 scaled by 2 and moved by 1 cm, then turned a quarter round z and moved
    // 10 cm by the item; object 3 only by the item; object 1 once more as it is.
    assert.deepEqual(
      positionsOf(mesh),
      [
        100, 10, 0, 100, 30, 0, 80, 10, 0, 80, 10, 30, 80, 20, 30, 70, 10, 30,
        0, 0, 0, 10, 0, 0, 0, 10, 0,
      ],
    );
    assert.deepEqual([...mesh.triangles], [0, 1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it("places every object as it is where the 3MF has no build, in mm where it names no unit", () => {
    const objects = `${meshObject(
      "1",
      [
        [0, 0, 0],
        [1, 0, 0],
        [0, 1, 0],
      ],
      [[0, 1, 2]],
    )}${meshObject("2", [[5, 5, 5]], [])}`;
    for (const xml of [
      `<model><resources>${objects}</resources></model>`,
      `<resources>${objects}</resources>`,
      `<model unit="parsec"><resources>${objects}</resources></model>`,
    ]) {
      const mesh = readModel(threeMf({ "3D/3dmodel.model": xml }), "3mf");
      assert.deepEqual(positionsOf(mesh), [0, 0, 0, 1, 0, 0, 0, 1, 0, 5, 5, 5]);
      assert.deepEqual([...mesh.triangles], [0, 1, 2]);
    }
    const inches = readModel(
      threeMf({
        "3D/3dmodel.model": `<model unit="inch"><resources>${objects}</resources></model>`,
      }),
      "3mf",
    );
    assert.deepEqual(positionsOf(inches).slice(3, 6), [25.4, 0, 0]);
  });

  it("moves a point by every number of a transform, that of a part before that of its item", () => {
    const mesh = readModel(
      threeMf({
        "3D/3dmodel.model": `<model><resources>${meshObject("1", [[1, 10, 100]], [])}<object id="2"><components><component objectid="1" transform="0 1 0 0 0 1 1 0 0 1 2 3"/></components></object></resources><build><item objectid="2" transform="1 2 3 4 5 6 7 8 9 20 30 40"/></build></model>`,
      }),
      "3mf",
    );
    // The part's: x to y, y to z, z to x, moved by (1, 2, 3): (101, 3, 13). The item's
    // then takes a row for each of these.
    const [x, y, z] = [100 + 1, 1 + 2, 10 + 3];
    assert.deepEqual(
      [...mesh.positions],
      [
        x + 4 * y + 7 * z + 20,
        2 * x + 5 * y + 8 * z + 30,
        3 * x + 6 * y + 9 * z + 40,
      ],
    );
  });

  it("takes a transform of other than twelve numbers as none", () => {
    for (const transform of ["1 0 0", "a b c d e f g h i j k l", ""]) {
      const mesh = readModel(
        threeMf({
          "3D/3dmodel.model": `<model><resources>${meshObject("1", [[1, 2, 3]], [])}</resources><build><item objectid="1" transform="${transform}"/></build></model>`,
        }),
        "3mf",
      );
      assert.deepEqual([...mesh.positions], [1, 2, 3], transform);
    }
  });

  it("stops an object that holds itself after sixteen levels", () => {
    const mesh = readModel(
      threeMf({
        "3D/3dmodel.model": `<model><resources>${meshObject(
          "1",
          [
            [0, 0, 0],
            [1, 0, 0],
            [0, 1, 0],
          ],
          [[0, 1, 2]],
          '<components><component objectid="1" transform="1 0 0 0 1 0 0 0 1 0 0 1"/></components>',
        )}</resources><build><item objectid="1"/></build></model>`,
      }),
      "3mf",
    );
    assert.equal(mesh.positions.length / 3, 17 * 3);
    assert.equal(mesh.positions[mesh.positions.length - 1], 16);
    assert.deepEqual([...mesh.triangles.slice(-3)], [48, 49, 50]);
  });

  it("refuses a 3MF whose objects place each other more than MOST_PLACES times", () => {
    refuses(
      () =>
        readModel(
          threeMf({
            "3D/3dmodel.model": `<model><resources>${meshObject(
              "1",
              [
                [0, 0, 0],
                [1, 0, 0],
                [0, 1, 0],
              ],
              [[0, 1, 2]],
              '<components><component objectid="1"/><component objectid="1"/></components>',
            )}</resources><build><item objectid="1"/></build></model>`,
          }),
          "3mf",
        ),
      `The 3MF places its parts more than ${MOST_PLACES.toLocaleString("en")} times.`,
    );
  });

  it("tells the objects of its files apart where each counts them from 1, as the programs that slice write them", () => {
    const corner = (x: number, id = "1") =>
      `<model unit='millimeter'><resources>${meshObject(
        id,
        [
          [x, 0, 0],
          [x + 1, 0, 0],
          [x, 1, 0],
        ],
        [[0, 1, 2]],
      )}</resources></model>`;
    const mesh = readModel(
      threeMf({
        "3D/Objects/object_1.model": corner(10),
        "3D/Objects/object_2.model": corner(20),
        "3D/3dmodel.model": `<model unit="centimeter"><resources>
<object id="1" type="model"><components><component p:path="/3D/Objects/object_2.model" objectid="1"/></components></object>
<object id='2' type='model'><components><component p:path='/3D/objects/object_1.model' objectid='1'/></components></object>
</resources><build><item objectid="1"/><item objectid="2"/><item p:path="/3D/Objects/object_1.model" objectid="1"/></build></model>`,
      }),
      "3mf",
    );
    // In the cm of the file that builds the piece.
    assert.deepEqual(
      cornersOf(mesh).map(([x]) => x),
      [200, 100, 100],
    );
  });

  it("refuses a small zip that unpacks to more than MOST_UNPACKED", () => {
    // Bytes that hardly shrink, so that their size in the zip has room for what it claims.
    const noise = Uint8Array.from({ length: 600_000 }, (_, at) =>
      Math.floor(Math.abs(Math.sin(at + 1)) * 2 ** 28),
    );
    const bytes = zipSync({ "3D/3dmodel.model": noise });
    // The size that the list of the zip gives its file, which unpacking would make.
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
    let listed = -1;
    for (let at = 0; at + 4 <= bytes.length; at += 1) {
      listed = view.getUint32(at, true) === 0x02014b50 ? at : listed;
    }
    view.setUint32(listed + 24, MOST_UNPACKED + 1, true);
    refuses(
      () => readModel(bytes, "3mf"),
      "The 3MF unpacks to more than 500 MB.",
    );
  });

  it("refuses a 3MF that is no zip, or whose zip has no model", () => {
    refuses(
      () => readModel(strToU8("PK but no zip"), "3mf"),
      "The 3MF is no zip.",
    );
    refuses(
      () => readModel(threeMf({ "readme.txt": "nothing" }), "3mf"),
      "The model holds no vertices.",
    );
  });
});

describe("reading an AMF", () => {
  const amf = `<?xml version="1.0" encoding="UTF-8"?>
<amf unit="inch" version="1.1">
<metadata type="name">Cat</metadata>
<object id="0"><mesh><vertices>
<vertex><coordinates><x> 0 </x><y>0</y><z>0</z></coordinates></vertex>
<vertex><coordinates><x>1</x><y>0</y><z>0</z></coordinates></vertex>
<vertex><coordinates><x>0</x><y>1</y><z>0</z></coordinates></vertex>
</vertices><volume><triangle><v1>0</v1><v2>1</v2><v3>2</v3></triangle></volume></mesh></object>
<object id="1"><mesh><vertices>
<vertex><coordinates><x>0</x><y>0</y><z>1</z></coordinates></vertex>
<vertex><coordinates><x>1</x><y>0</y><z>1</z></coordinates></vertex>
<vertex><coordinates><x>0</x><y>1</y><z>1</z></coordinates></vertex>
</vertices><volume><triangle><v1> 2 </v1><v2>1</v2><v3>0</v3></triangle></volume></mesh></object>
</amf>`;

  it("reads the vertices and the triangles of each object, in its unit, plain or zipped", () => {
    for (const bytes of [strToU8(amf), zipSync({ "cat.amf": strToU8(amf) })]) {
      const mesh = readModel(bytes, "amf");
      assert.deepEqual(
        positionsOf(mesh),
        [
          0, 0, 0, 25.4, 0, 0, 0, 25.4, 0, 0, 0, 25.4, 25.4, 0, 25.4, 0, 25.4,
          25.4,
        ],
      );
      assert.deepEqual([...mesh.triangles], [0, 1, 2, 5, 4, 3]);
    }
  });

  it("reads mm where it names no unit or one that it doesn't know", () => {
    for (const head of ["<amf>", '<amf unit="parsec">', ""]) {
      const xml = amf.replace('<amf unit="inch" version="1.1">', head);
      assert.deepEqual(
        positionsOf(readModel(strToU8(xml), "amf")).slice(0, 6),
        [0, 0, 0, 1, 0, 0],
        head,
      );
    }
  });

  it("leaves out a vertex without all its coordinates and the triangles of it or of a vertex that it hasn't", () => {
    const vertex = (x: number, y: number, z?: number) =>
      `<vertex><coordinates><x>${x}</x><y>${y}</y>${z === undefined ? "" : `<z>${z}</z>`}</coordinates></vertex>`;
    const triangle = (a: number, b: number, c: number) =>
      `<triangle><v1>${a}</v1><v2>${b}</v2><v3>${c}</v3></triangle>`;
    const mesh = readModel(
      strToU8(
        `<amf><object><mesh><vertices>${vertex(1, 2)}${vertex(0, 0, 0)}${vertex(1, 0, 0)}${vertex(0, 1, 0)}</vertices><volume>${triangle(0, 1, 2)}${triangle(1, 2, 3)}${triangle(1, 2, 9)}</volume></mesh></object></amf>`,
      ),
      "amf",
    );
    assert.deepEqual([...mesh.positions], [0, 0, 0, 1, 0, 0, 0, 1, 0]);
    assert.deepEqual([...mesh.triangles], [0, 1, 2]);
    // Of none but such vertices, the model holds none.
    refuses(
      () =>
        readModel(
          strToU8(
            `<amf><object><mesh><vertices>${vertex(1, 2)}</vertices></mesh></object></amf>`,
          ),
          "amf",
        ),
      "The model holds no vertices.",
    );
  });

  it("refuses a zipped AMF whose zip is broken", () => {
    refuses(
      () => readModel(Uint8Array.from([0x50, 0x4b, 1, 2, 3, 4]), "amf"),
      "The AMF is no zip.",
    );
  });
});

describe("reading a GLB", () => {
  // Three positions in metres, each followed by its normal, as one view of 24 bytes a vertex.
  const interleaved = [
    [0, 0, 0],
    [0.5, 0, 0],
    [0, 0.5, 0],
  ].flatMap(([x, y, z]) => [
    ["f", x],
    ["f", y],
    ["f", z],
    ["f", 0],
    ["f", 0],
    ["f", 1],
  ]) as ["f", number][];
  const bin = binOf([
    ...interleaved,
    // At 72: indices of 2 bytes, and two of padding.
    ["u16", 0],
    ["u16", 1],
    ["u16", 2],
    ["u16", 0],
    // At 80: indices of 1 byte, and one of padding.
    ["u8", 0],
    ["u8", 2],
    ["u8", 1],
    ["u8", 0],
    // At 84: indices of 4 bytes, the first of them not the accessor's.
    ["u32", 9],
    ["u32", 2],
    ["u32", 1],
    ["u32", 0],
  ]);
  const json = {
    asset: { version: "2.0" },
    scene: 1,
    scenes: [{ nodes: [] }, { nodes: [0, 3, 99] }],
    nodes: [
      // Twice the size and 0.25 m to the right, by a matrix by columns.
      {
        matrix: [2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 2, 0, 0.25, 0, 0, 1],
        mesh: 0,
        children: [1, 2],
      },
      // A quarter turn round z, then 0.5 m towards the eye, inside the node above.
      {
        translation: [0, 0, 0.5],
        rotation: [0, 0, Math.SQRT1_2, Math.SQRT1_2],
        scale: [1, 1, 1],
        mesh: 1,
      },
      // A matrix of other than 16 numbers is none.
      { matrix: [1, 0, 0], mesh: 2 },
      // A node without a mesh, and one whose mesh isn't there.
      { children: [4] },
      { mesh: 7 },
    ],
    meshes: [
      { primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] },
      {
        primitives: [
          { attributes: { POSITION: 0 }, indices: 2, mode: 4 },
          { attributes: { POSITION: 0 }, mode: 0 },
          { attributes: {} },
        ],
      },
      {
        primitives: [
          { attributes: { POSITION: 4 } },
          { attributes: { POSITION: 0 }, indices: 3 },
        ],
      },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 3, type: "VEC3" },
      { bufferView: 1, componentType: 5123, count: 3, type: "SCALAR" },
      { bufferView: 2, componentType: 5121, count: 3, type: "SCALAR" },
      { bufferView: 3, byteOffset: 4, componentType: 5125, count: 3 },
      // A type of component that it doesn't know reads as floats.
      { bufferView: 4, componentType: 5130, count: 3, type: "VEC3" },
    ],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: 72, byteStride: 24 },
      { buffer: 0, byteOffset: 72, byteLength: 6 },
      { buffer: 0, byteOffset: 80, byteLength: 3 },
      { buffer: 0, byteOffset: 84, byteLength: 16 },
      { buffer: 0, byteLength: 72, byteStride: 24 },
    ],
  };

  it("places the triangles of each mesh of its scene where its nodes put them, in mm", () => {
    const mesh = readModel(glb(json, bin), "glb");
    const below = [250, 0, 0, 1250, 0, 0, 250, 1000, 0];
    assert.deepEqual(positionsOf(mesh), [
      ...below,
      250,
      0,
      1000,
      250,
      1000,
      1000,
      -750,
      0,
      1000,
      ...below,
      ...below,
    ]);
    assert.deepEqual(
      [...mesh.triangles],
      [0, 1, 2, 3, 5, 4, 6, 7, 8, 11, 10, 9],
    );
  });

  it("passes over a chunk that it doesn't know", () => {
    const bytes = glbOf([
      [0x12345678, strToU8("something else")],
      [JSON_CHUNK, strToU8(JSON.stringify(json))],
      [BIN_CHUNK, bin],
    ]);
    assert.equal(readModel(bytes, "glb").positions.length, 12 * 3);
  });

  it("takes every node as a root where its scene names none, or it has no scene", () => {
    const one = {
      nodes: [{ mesh: 0 }],
      meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
      accessors: [
        { bufferView: 0, componentType: 5126, count: 3, type: "VEC3" },
      ],
      bufferViews: [{ byteOffset: 0 }],
    };
    const points = floats(0, 0, 0, 0.001, 0, 0, 0, 0.001, 0);
    for (const scenes of [{}, { scenes: [{}] }, { scene: 0 }]) {
      const mesh = readModel(glb({ ...one, ...scenes }, points), "glb");
      assert.deepEqual(positionsOf(mesh), [0, 0, 0, 1, 0, 0, 0, 1, 0]);
      assert.deepEqual([...mesh.triangles], [0, 1, 2]);
    }
    for (const empty of [
      { asset: { version: "2.0" } },
      { nodes: [{ mesh: 0 }] },
    ]) {
      refuses(
        () => readModel(glb(empty), "glb"),
        "The model holds no vertices.",
      );
    }
  });

  it("refuses a GLB whose nodes place each other more than MOST_PLACES times", () => {
    // Twenty levels of nodes, each placing the next twice: a million places.
    const nodes = Array.from({ length: 20 }, (_, at) => ({
      children: at < 19 ? [at + 1, at + 1] : [],
    }));
    refuses(
      () => readModel(glb({ nodes, scenes: [{ nodes: [0] }] }), "glb"),
      `The GLB places its parts more than ${MOST_PLACES.toLocaleString("en")} times.`,
    );
  });

  it("stops a node that holds itself after 32 levels", () => {
    const mesh = readModel(
      glb(
        {
          nodes: [{ mesh: 0, children: [0], translation: [0, 0, 0.001] }],
          meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
          accessors: [
            { bufferView: 0, componentType: 5126, count: 3, type: "VEC3" },
          ],
          bufferViews: [{}],
        },
        floats(0, 0, 0, 0.001, 0, 0, 0, 0.001, 0),
      ),
      "glb",
    );
    assert.equal(mesh.positions.length / 3, 33 * 3);
    assert.equal(
      thousandth(mesh.positions[mesh.positions.length - 1] as number),
      33,
    );
  });

  it("reads points that a program made small, as shares of whole numbers with a sign or without", () => {
    const small = (
      componentType: number,
      kind: "u8" | "u16",
      values: readonly number[],
      normalized: boolean,
    ) =>
      positionsOf(
        readModel(
          glb(
            {
              nodes: [{ mesh: 0 }],
              meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
              accessors: [
                {
                  bufferView: 0,
                  componentType,
                  normalized,
                  count: 3,
                  type: "VEC3",
                },
              ],
              // A stride of less than a point is none.
              bufferViews: [{ byteStride: 0.5 }],
            },
            binOf(values.map((value) => [kind, value] as const)),
          ),
          "glb",
        ),
      );
    const zeros = [0, 0, 0, 0, 0, 0];
    // -32768 and -32767 both stand for -1, 32767 for 1.
    assert.deepEqual(
      small(5122, "u16", [32_768, 32_769, 32_767, ...zeros], true),
      [-1000, -1000, 1000, ...zeros],
    );
    assert.deepEqual(small(5123, "u16", [65_535, 0, 0, ...zeros], true), [
      1000,
      0,
      0,
      ...zeros,
    ]);
    assert.deepEqual(small(5120, "u8", [129, 127, 0, ...zeros], true), [
      -1000,
      1000,
      0,
      ...zeros,
    ]);
    // Without being shares, as whole metres.
    assert.deepEqual(small(5122, "u16", [65_535, 2, 0, ...zeros], false), [
      -1000,
      2000,
      0,
      ...zeros,
    ]);
  });

  it("says that a GLB is compressed, or its JSON broken", () => {
    refuses(
      () =>
        readModel(
          glb({ extensionsRequired: ["KHR_draco_mesh_compression"] }),
          "glb",
        ),
      "The GLB is compressed (KHR_draco_mesh_compression), which Promptline doesn't read: export it without compression.",
    );
    refuses(
      () => readModel(glbOf([[JSON_CHUNK, strToU8('{"nodes": ')]]), "glb"),
      "The JSON of the GLB is broken.",
    );
  });

  it("refuses a file that is no binary glTF, or has no JSON", () => {
    refuses(
      () => readModel(new Uint8Array(10), "glb"),
      "The GLB is no binary glTF.",
    );
    const other = glb({});
    other.set(strToU8("glTX"));
    refuses(() => readModel(other, "glb"), "The GLB is no binary glTF.");
    refuses(
      () => readModel(glbOf([[BIN_CHUNK, floats(1, 2, 3)]]), "glb"),
      "The GLB has no JSON.",
    );
  });

  it("refuses a GLB that names data that it hasn't", () => {
    const primitive = {
      meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    };
    const accessor = { componentType: 5126, count: 3, type: "VEC3" };
    for (const parts of [
      {},
      { accessors: [] },
      { accessors: [accessor], bufferViews: [{}] },
      { accessors: [{ ...accessor, bufferView: 0 }] },
      { accessors: [{ ...accessor, bufferView: 1 }], bufferViews: [{}] },
    ]) {
      refuses(
        () =>
          readModel(
            glb({ nodes: [{ mesh: 0 }], ...primitive, ...parts }),
            "glb",
          ),
        "The GLB names data that it hasn't.",
      );
    }
    // A binary chunk cut short.
    refuses(
      () =>
        readModel(
          glb(
            {
              nodes: [{ mesh: 0 }],
              ...primitive,
              accessors: [{ ...accessor, bufferView: 0 }],
              bufferViews: [{}],
            },
            floats(0, 0, 0, 1, 0),
          ),
          "glb",
        ),
      "The GLB names data that it hasn't.",
    );
  });

  it("refuses a GLB of more vertices than MOST_VERTICES before it reads them", () => {
    refuses(
      () =>
        readModel(
          glb(
            {
              nodes: [{ mesh: 0 }],
              meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
              accessors: [
                {
                  bufferView: 0,
                  componentType: 5126,
                  count: MOST_VERTICES + 1,
                  type: "VEC3",
                },
              ],
              bufferViews: [{ byteStride: 0 }],
            },
            floats(0, 0, 0),
          ),
          "glb",
        ),
      `The model has more than ${MOST_VERTICES.toLocaleString("en")} vertices.`,
    );
  });

  it("reads no more numbers of an accessor than its file holds, a stride of 0 as none", () => {
    // Read again and again from the same place, these indices would ask for gigabytes.
    refuses(
      () =>
        readModel(
          glb(
            {
              nodes: [{ mesh: 0 }],
              meshes: [
                { primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] },
              ],
              accessors: [
                { bufferView: 0, componentType: 5126, count: 3, type: "VEC3" },
                {
                  bufferView: 1,
                  componentType: 5125,
                  count: 1e9,
                  type: "SCALAR",
                },
              ],
              bufferViews: [{}, { byteOffset: 36, byteStride: 0 }],
            },
            binOf([
              ...[0, 0, 0, 0.001, 0, 0, 0, 0.001, 0].map(
                (value) => ["f", value] as const,
              ),
              ["u32", 0],
              ["u32", 1],
              ["u32", 2],
            ]),
          ),
          "glb",
        ),
      "The GLB names data that it hasn't.",
    );
  });
});

describe("the objects that a file names", () => {
  const TRIANGLE_3MF = (id: string, name: string) =>
    `<object id="${id}"${name ? ` name="${name}"` : ""} type="model"><mesh><vertices><vertex x="0" y="0" z="0"/><vertex x="1" y="0" z="0"/><vertex x="0" y="1" z="0"/></vertices><triangles><triangle v1="0" v2="1" v3="2"/></triangles></mesh></object>`;

  it("keep their names in a 3MF, as those of the object that they are a part of", () => {
    const model = `<?xml version="1.0"?><model unit="millimeter"><resources>${TRIANGLE_3MF("1", "Front &amp; back")}${TRIANGLE_3MF("2", "")}<object id="3" name="Frame"><components><component objectid="1"/><component objectid="2"/></components></object></resources><build><item objectid="3"/></build></model>`;
    const mesh = readModel(
      zipSync({ "3D/3dmodel.model": strToU8(model) }),
      "3mf",
    );
    assert.deepEqual(mesh.objects, [
      { name: "Front & back", from: 0 },
      { name: "Frame", from: 1 },
    ]);
    // Characters written by their numbers, as Promptline and others write them.
    for (const [written, name] of [
      ["Rad &#38; Tr&#xE4;ger", "Rad & Träger"],
      ["&#x1F3E0; &#9999999;", "🏠 &#9999999;"],
    ] as const) {
      const one = `<model><resources>${TRIANGLE_3MF("1", written)}</resources></model>`;
      assert.equal(
        readModel(zipSync({ "a.model": strToU8(one) }), "3mf").objects?.[0]
          ?.name,
        name,
      );
    }
    assert.deepEqual(
      readModel(writeModel(TRIANGLE, "3mf", 'A & "B"'), "3mf").objects,
      [{ name: 'A & "B"', from: 0 }],
    );
  });

  it("keep them in an OBJ, without the triangles that name a vertex it lacks, and none where it names none", () => {
    const vertices = "v 0 0 0\nv 1 0 0\nv 0 1 0\n";
    assert.deepEqual(
      readModel(
        strToU8(
          `${vertices}o Left side\nf 1 2 9\nf 1 2 3\ng\ng Right\nf 1 2 3\n`,
        ),
        "obj",
      ).objects,
      [
        { name: "Left side", from: 0 },
        { name: "", from: 1 },
        { name: "Right", from: 1 },
      ],
    );
    assert.ok(
      !("objects" in readModel(strToU8(`${vertices}g\nf 1 2 3\n`), "obj")),
    );
  });
});
