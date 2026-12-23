/**
 * Models of 3D as xTool Studio takes them for engraving inside a crystal, read and
 * written: STL, OBJ, PLY, 3MF, AMF and GLB. A model is a mesh of triangles, or a cloud
 * of points where a PLY has no faces. Lengths come in mm: 3MF and AMF say their unit,
 * GLB is in metres, the others are taken as mm. Plain functions in TypeScript with the
 * zip of fflate, for the main process, the thread of the work and the tests alike.
 */
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { polygonTriangles, type Vec3 } from "../papercraft/mesh.ts";

/** A mesh of triangles, or a cloud of points without any. */
export interface Mesh {
  /** x, y and z of each vertex, in mm: x to the right, y up and z towards the eye. */
  readonly positions: Float32Array;
  /** Three vertices of each triangle, counted from 0; none for a cloud of points. */
  readonly triangles: Uint32Array;
  /**
   * The objects that the file names, such as the parts of a kit, in their order; none
   * where it names none, as an STL. The triangles from `from` on, counted from 0, are of
   * the object, up to those of the next.
   */
  readonly objects?: readonly MeshObject[];
}

/** An object of a file: its name, empty where it has none, and its first triangle. */
export interface MeshObject {
  readonly name: string;
  readonly from: number;
}

/** The formats of models that xTool Studio takes for engraving inside a crystal. */
export const MODEL_FORMATS = [
  "stl",
  "obj",
  "ply",
  "3mf",
  "amf",
  "glb",
] as const;

export type ModelFormat = (typeof MODEL_FORMATS)[number];

/** The most vertices of a model that Promptline reads, so that a file can't ask for gigabytes. */
export const MOST_VERTICES = 8_000_000;

/** Why a model can't be read, said to the user. */
export class ModelError extends Error {}

const decoder = new TextDecoder();

/** The decoder of a header, which gives a character for each byte, whatever its text is written in. */
const byteDecoder = new TextDecoder("latin1");

/** A ModelError where a model would have more vertices than MOST_VERTICES. */
function roomFor(vertices: number): void {
  if (vertices > MOST_VERTICES) {
    throw new ModelError(
      `The model has more than ${MOST_VERTICES.toLocaleString("en")} vertices.`,
    );
  }
}

/**
 * The most times that a GLB places its nodes, or a 3MF its objects, so that a file whose
 * parts place each other again and again can't hold the work for hours.
 */
export const MOST_PLACES = 100_000;

/** A counter of the places of nodes or objects, a ModelError past MOST_PLACES. */
function placesOf(what: string): () => void {
  let places = 0;
  return () => {
    places += 1;
    if (places > MOST_PLACES) {
      throw new ModelError(
        `The ${what} places its parts more than ${MOST_PLACES.toLocaleString("en")} times.`,
      );
    }
  };
}

/**
 * A model of vertices and triangles as they were collected, without the vertices that a
 * file left without a number, such as the empty points of a scan, and without the
 * triangles of those or of vertices that it hasn't.
 */
function meshOf(
  positions: number[],
  triangles: number[],
  objects: readonly MeshObject[] = [],
): Mesh {
  roomFor(positions.length / 3);
  const count = positions.length / 3;
  const kept = new Int32Array(count).fill(-1);
  const clean: number[] = [];
  for (let at = 0; at < count; at += 1) {
    const x = positions[at * 3] as number;
    const y = positions[at * 3 + 1] as number;
    const z = positions[at * 3 + 2] as number;
    if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) {
      kept[at] = clean.length / 3;
      clean.push(x, y, z);
    }
  }
  if (clean.length === 0) {
    throw new ModelError("The model holds no vertices.");
  }
  const whole: number[] = [];
  const corner = (index: number) =>
    index >= 0 && index < count ? (kept[index] as number) : -1;
  // Where each object begins among the triangles that are kept.
  const begins: MeshObject[] = [];
  for (let at = 0; at + 2 < triangles.length; at += 3) {
    while ((objects[begins.length]?.from ?? Infinity) <= at / 3) {
      const { name } = objects[begins.length] as MeshObject;
      begins.push({ name, from: whole.length / 3 });
    }
    const a = corner(triangles[at] as number);
    const b = corner(triangles[at + 1] as number);
    const c = corner(triangles[at + 2] as number);
    if (a >= 0 && b >= 0 && c >= 0) {
      whole.push(a, b, c);
    }
  }
  return {
    positions: Float32Array.from(clean),
    triangles: Uint32Array.from(whole),
    ...(begins.some(({ name }) => name !== "") ? { objects: begins } : {}),
  };
}

/** The box of a mesh: its least and its most x, y and z. */
export function meshBox(mesh: Mesh): {
  readonly min: readonly [number, number, number];
  readonly max: readonly [number, number, number];
} {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let at = 0; at < mesh.positions.length; at += 1) {
    const axis = at % 3;
    const value = mesh.positions[at] as number;
    min[axis] = Math.min(min[axis] as number, value);
    max[axis] = Math.max(max[axis] as number, value);
  }
  return {
    min: min as [number, number, number],
    max: max as [number, number, number],
  };
}

/** The format of a model by the ending of its name; null for any other. */
export function modelFormatOf(name: string): ModelFormat | null {
  const ending = name.slice(name.lastIndexOf(".") + 1).toLowerCase();
  return (MODEL_FORMATS as readonly string[]).includes(ending)
    ? (ending as ModelFormat)
    : null;
}

/** Reads a model of a format; a ModelError where it can't. */
export function readModel(bytes: Uint8Array, format: ModelFormat): Mesh {
  switch (format) {
    case "stl":
      return readStl(bytes);
    case "obj":
      return readObj(decoder.decode(bytes));
    case "ply":
      return readPly(bytes);
    case "3mf":
      return read3mf(bytes);
    case "amf":
      return readAmf(bytes);
    case "glb":
      return readGlb(bytes);
  }
}

/** An STL, in binary or in text. */
function readStl(bytes: Uint8Array): Mesh {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = bytes.length >= 84 ? view.getUint32(80, true) : 0;
  // Some programs write more after the triangles; text has a count beyond any file there.
  const end = 84 + count * 50;
  const binary = end === bytes.length || (count > 0 && end < bytes.length);
  const positions: number[] = [];
  const triangles: number[] = [];
  if (binary) {
    for (let face = 0; face < count; face += 1) {
      const at = 84 + face * 50 + 12;
      for (let corner = 0; corner < 9; corner += 1) {
        positions.push(view.getFloat32(at + corner * 4, true));
      }
      triangles.push(face * 3, face * 3 + 1, face * 3 + 2);
    }
    return meshOf(positions, triangles);
  }
  const text = decoder.decode(bytes);
  if (!/^\s*solid/.test(text)) {
    throw new ModelError("The STL is neither binary nor text.");
  }
  for (const match of text.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)) {
    positions.push(Number(match[1]), Number(match[2]), Number(match[3]));
  }
  for (let at = 0; at + 2 < positions.length / 3; at += 3) {
    triangles.push(at, at + 1, at + 2);
  }
  return meshOf(positions, triangles);
}

/** An OBJ: its vertices and its faces, each cut into triangles. */
function readObj(text: string): Mesh {
  const positions: number[] = [];
  const triangles: number[] = [];
  const objects: MeshObject[] = [];
  for (const line of text.split(/\r?\n/)) {
    const words = line.trim().split(/\s+/);
    if (words[0] === "o" || words[0] === "g") {
      const name = words.slice(1).join(" ");
      objects.push({ name, from: triangles.length / 3 });
    } else if (words[0] === "v" && words.length >= 4) {
      positions.push(Number(words[1]), Number(words[2]), Number(words[3]));
    } else if (words[0] === "f" && words.length >= 4) {
      const count = positions.length / 3;
      const corners = words.slice(1).map((word) => {
        const index = Number.parseInt(word.split("/")[0] as string, 10);
        return index < 0 ? count + index : index - 1;
      });
      cutUp(corners, positions, triangles);
    }
  }
  return meshOf(positions, triangles, objects);
}

/** The bytes of each type of a property of a PLY, and how to read it. */
const PLY_TYPES: Readonly<
  Record<
    string,
    readonly [number, (view: DataView, at: number, little: boolean) => number]
  >
> = {
  char: [1, (view, at) => view.getInt8(at)],
  int8: [1, (view, at) => view.getInt8(at)],
  uchar: [1, (view, at) => view.getUint8(at)],
  uint8: [1, (view, at) => view.getUint8(at)],
  short: [2, (view, at, little) => view.getInt16(at, little)],
  int16: [2, (view, at, little) => view.getInt16(at, little)],
  ushort: [2, (view, at, little) => view.getUint16(at, little)],
  uint16: [2, (view, at, little) => view.getUint16(at, little)],
  int: [4, (view, at, little) => view.getInt32(at, little)],
  int32: [4, (view, at, little) => view.getInt32(at, little)],
  uint: [4, (view, at, little) => view.getUint32(at, little)],
  uint32: [4, (view, at, little) => view.getUint32(at, little)],
  float: [4, (view, at, little) => view.getFloat32(at, little)],
  float32: [4, (view, at, little) => view.getFloat32(at, little)],
  double: [8, (view, at, little) => view.getFloat64(at, little)],
  float64: [8, (view, at, little) => view.getFloat64(at, little)],
};

interface PlyProperty {
  readonly name: string;
  readonly type: string;
  /** The type of the count of a list. */
  readonly count?: string;
}

/** A PLY, in text or binary: its vertices, and its faces where it has any. */
function readPly(bytes: Uint8Array): Mesh {
  // A character for each byte, so that the data starts where the header says: a comment
  // with an umlaut, which takes two bytes, would shift it.
  const head = byteDecoder.decode(bytes.subarray(0, 4096));
  const end = head.indexOf("end_header");
  if (!head.startsWith("ply") || end < 0) {
    throw new ModelError("The PLY has no header.");
  }
  const lines = head.slice(0, end).split(/\r?\n/);
  const format = (lines.find((line) => line.startsWith("format")) ?? "").split(
    /\s+/,
  )[1];
  const elements: { name: string; count: number; properties: PlyProperty[] }[] =
    [];
  for (const line of lines) {
    const words = line.trim().split(/\s+/);
    if (words[0] === "element") {
      elements.push({
        name: words[1] as string,
        count: Number(words[2]),
        properties: [],
      });
    } else if (words[0] === "property") {
      const last = elements[elements.length - 1];
      last?.properties.push(
        words[1] === "list"
          ? {
              name: words[4] as string,
              type: words[3] as string,
              count: words[2] as string,
            }
          : { name: words[2] as string, type: words[1] as string },
      );
    }
  }
  const vertices = elements.find((element) => element.name === "vertex");
  if (!vertices || vertices.count > MOST_VERTICES) {
    throw new ModelError("The PLY has no vertices, or too many.");
  }
  // Each element, as a face, takes a few times as many as the vertices at most.
  if (
    elements.some(
      (element) =>
        !Number.isInteger(element.count) ||
        element.count < 0 ||
        element.count > 4 * MOST_VERTICES,
    )
  ) {
    throw new ModelError(
      "The PLY names an element a count that it can't have.",
    );
  }
  const axes = ["x", "y", "z"].map((name) =>
    vertices.properties.findIndex((property) => property.name === name),
  );
  if (axes.some((axis) => axis < 0)) {
    throw new ModelError("The vertices of the PLY have no x, y and z.");
  }
  const positions: number[] = [];
  const triangles: number[] = [];
  let start = head.indexOf("\n", end) + 1;
  if (format === "ascii") {
    const words = decoder
      .decode(bytes.subarray(start))
      .split(/\s+/)
      .filter(Boolean);
    let at = 0;
    for (const element of elements) {
      for (let item = 0; item < element.count; item += 1) {
        const values: number[] = [];
        const lists: number[][] = [];
        for (const property of element.properties) {
          if (property.count) {
            const n = Number(words[at]);
            lists.push(words.slice(at + 1, at + 1 + n).map(Number));
            at += 1 + n;
          } else {
            values.push(Number(words[at]));
            at += 1;
          }
        }
        if (element === vertices) {
          positions.push(...axes.map((axis) => values[axis] as number));
        } else if (element.name === "face" && lists[0]) {
          cutUp(lists[0], positions, triangles);
        }
      }
    }
    return meshOf(positions, triangles);
  }
  if (format !== "binary_little_endian" && format !== "binary_big_endian") {
    throw new ModelError(`The PLY is of an unknown format, ${format}.`);
  }
  const little = format === "binary_little_endian";
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const read = (type: string) => {
    const known = PLY_TYPES[type];
    if (!known) {
      throw new ModelError(
        `The PLY has a property of an unknown type, ${type}.`,
      );
    }
    if (start + known[0] > bytes.length) {
      throw new ModelError("The PLY ends before its data does.");
    }
    const value = known[1](view, start, little);
    start += known[0];
    return value;
  };
  for (const element of elements) {
    for (let item = 0; item < element.count; item += 1) {
      const values: number[] = [];
      let list: number[] | null = null;
      for (const property of element.properties) {
        if (property.count) {
          const n = read(property.count);
          const items: number[] = [];
          for (let index = 0; index < n; index += 1) {
            items.push(read(property.type));
          }
          list ??= items;
        } else {
          values.push(read(property.type));
        }
      }
      if (element === vertices) {
        positions.push(...axes.map((axis) => values[axis] as number));
      } else if (element.name === "face" && list) {
        cutUp(list, positions, triangles);
      }
    }
  }
  return meshOf(positions, triangles);
}

/** A polygon cut into triangles, also one with a dent; meshOf leaves out those of a point it lacks. */
function cutUp(
  corners: readonly number[],
  positions: readonly number[],
  triangles: number[],
): void {
  const points = corners.map(
    (corner): Vec3 => [
      positions[corner * 3] ?? Number.NaN,
      positions[corner * 3 + 1] ?? Number.NaN,
      positions[corner * 3 + 2] ?? Number.NaN,
    ],
  );
  for (const part of polygonTriangles(points)) {
    triangles.push(...part.map((at) => corners[at] as number));
  }
}

/** The factor of a unit of 3MF and AMF to mm. */
const UNITS: Readonly<Record<string, number>> = {
  micron: 0.001,
  millimeter: 1,
  centimeter: 10,
  inch: 25.4,
  foot: 304.8,
  meter: 1000,
};

/** The attributes of a tag of XML, by their names. */
function attributes(tag: string): Record<string, string> {
  return Object.fromEntries(
    [...tag.matchAll(/([\w:]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map(
      (match) => [match[1] as string, (match[2] ?? match[3]) as string],
    ),
  );
}

/** The most bytes that the files of a zipped model unpack to, so that a small file can't take all the memory. */
export const MOST_UNPACKED = 500 * 1024 * 1024;

/** The files of a zipped model whose names `wanted` takes, unpacked; a ModelError where it can't be. */
function unpacked(
  bytes: Uint8Array,
  what: string,
  wanted: (name: string) => boolean = () => true,
): Record<string, Uint8Array> {
  let size = 0;
  let files: Record<string, Uint8Array> = {};
  try {
    files = unzipSync(bytes, {
      filter: ({ name, originalSize }) => {
        const take = wanted(name);
        size += take ? originalSize : 0;
        return take && size <= MOST_UNPACKED;
      },
    });
  } catch {
    throw new ModelError(`The ${what} is no zip.`);
  }
  if (size > MOST_UNPACKED) {
    throw new ModelError(
      `The ${what} unpacks to more than ${MOST_UNPACKED / 1024 / 1024} MB.`,
    );
  }
  return files;
}

/** A matrix of 3MF, 12 numbers: the 3 × 3 rotation by columns and the shift. */
type Affine = readonly number[];

const IDENTITY: Affine = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];

/** Two matrices of 3MF one after the other: first `inner`, then `outer`. */
function after(outer: Affine, inner: Affine): Affine {
  const o = (row: number, column: number) => outer[column * 3 + row] as number;
  const i = (row: number, column: number) => inner[column * 3 + row] as number;
  const result: number[] = [];
  for (let column = 0; column < 4; column += 1) {
    for (let row = 0; row < 3; row += 1) {
      let sum = column === 3 ? (outer[9 + row] as number) : 0;
      for (let k = 0; k < 3; k += 1) {
        sum +=
          o(row, k) * (column === 3 ? (inner[9 + k] as number) : i(k, column));
      }
      result.push(sum);
    }
  }
  return result;
}

/** A point moved by a matrix of 3MF. */
function moved(
  matrix: Affine,
  x: number,
  y: number,
  z: number,
): [number, number, number] {
  const m = (at: number) => matrix[at] as number;
  return [
    m(0) * x + m(3) * y + m(6) * z + m(9),
    m(1) * x + m(4) * y + m(7) * z + m(10),
    m(2) * x + m(5) * y + m(8) * z + m(11),
  ];
}

/** An object of a 3MF: its mesh, and the objects that it is made of. */
interface Object3mf {
  readonly name: string;
  readonly positions: number[];
  readonly triangles: number[];
  readonly parts: readonly Placed3mf[];
}

/** An object that a 3MF places, by its id and the file of the 3MF that has it, and where. */
interface Placed3mf {
  readonly file: string;
  readonly id: string;
  readonly matrix: Affine;
}

/** The name of a file of a 3MF as its other files name it: without the slash at its front, in any case. */
const file3mf = (name: string) => name.replace(/^\//, "").toLowerCase();

/**
 * An object that a tag of a 3MF places: one of its own file, or of the one that it names,
 * as the programs that slice for a printer keep each object in a file of its own.
 */
function placed3mf(tag: string, own: string): Placed3mf {
  const at = attributes(tag);
  const path = Object.entries(at).find(([name]) => /(?:^|:)path$/.test(name));
  return {
    file: path ? file3mf(path[1]) : own,
    id: at.objectid as string,
    matrix: matrixOf(at.transform),
  };
}

/** The objects of a file of a 3MF, by their ids, which count within that file alone. */
function objects3mf(xml: string, file: string): Map<string, Object3mf> {
  const objects = new Map<string, Object3mf>();
  for (const match of xml.matchAll(/<object\b([^>]*)>([\s\S]*?)<\/object>/g)) {
    const own = attributes(match[1] as string);
    const id = own.id as string;
    const name = xmlRead(own.name ?? "");
    const body = match[2] as string;
    const positions = [...body.matchAll(/<vertex\b([^>]*)\/?>/g)].flatMap(
      (vertex) => {
        const at = attributes(vertex[1] as string);
        return [Number(at.x), Number(at.y), Number(at.z)];
      },
    );
    const triangles = [...body.matchAll(/<triangle\b([^>]*)\/?>/g)].flatMap(
      (triangle) => {
        const at = attributes(triangle[1] as string);
        return [Number(at.v1), Number(at.v2), Number(at.v3)];
      },
    );
    const parts = [...body.matchAll(/<component\b([^>]*)\/?>/g)].map(
      (component) => placed3mf(component[1] as string, file),
    );
    objects.set(id, { name, positions, triangles, parts });
  }
  return objects;
}

/** A 3MF: the meshes of the objects that its build places, each where it places it. */
function read3mf(bytes: Uint8Array): Mesh {
  const files = Object.entries(
    unpacked(bytes, "3MF", (name) => /\.model$/i.test(name)),
  ).map(([name, data]) => ({ name: file3mf(name), xml: strFromU8(data) }));
  const objects = new Map(
    files.map(({ name, xml }) => [name, objects3mf(xml, name)]),
  );
  /** An object by its file, or, of a file that names it wrongly, the one of its id in any. */
  const objectOf = (file: string, id: string) =>
    objects.get(file)?.get(id) ??
    [...objects.values()].find((each) => each.has(id))?.get(id);
  const items = files.flatMap(({ name, xml }) =>
    [...xml.matchAll(/<item\b([^>]*)\/?>/g)].map((item) =>
      placed3mf(item[1] as string, name),
    ),
  );
  // The unit of the file that builds the piece.
  const main = files.find(({ xml }) => /<item\b/.test(xml)) ?? files[0];
  const unit =
    UNITS[
      attributes(/<model\b[^>]*>/.exec(main?.xml ?? "")?.[0] ?? "").unit ??
        "millimeter"
    ] ?? 1;
  const positions: number[] = [];
  const triangles: number[] = [];
  const named: MeshObject[] = [];
  const placed = placesOf("3MF");
  const place = (
    { file, id }: Pick<Placed3mf, "file" | "id">,
    matrix: Affine,
    depth: number,
    of: string,
  ) => {
    const object = objectOf(file, id);
    if (!object || depth > 16) {
      return;
    }
    placed();
    // A mesh without a name of its own has that of the object that it is a part of.
    const name = object.name || of;
    if (object.triangles.length > 0) {
      named.push({ name, from: triangles.length / 3 });
    }
    const base = positions.length / 3;
    roomFor(base + object.positions.length / 3);
    for (let at = 0; at < object.positions.length; at += 3) {
      positions.push(
        ...moved(
          matrix,
          object.positions[at] as number,
          object.positions[at + 1] as number,
          object.positions[at + 2] as number,
        ).map((value) => value * unit),
      );
    }
    // One by one, as the call of a function takes no more than some 100,000 numbers.
    for (const index of object.triangles) {
      triangles.push(index + base);
    }
    for (const part of object.parts) {
      place(part, after(matrix, part.matrix), depth + 1, name);
    }
  };
  for (const item of items.length > 0
    ? items
    : [...objects].flatMap(([file, own]) =>
        [...own.keys()].map((id) => ({ file, id, matrix: IDENTITY })),
      )) {
    place(item, item.matrix, 0, "");
  }
  return meshOf(positions, triangles, named);
}

/** The characters that XML writes by names, in the value of an attribute. */
const XML_NAMES: Readonly<Record<string, string>> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
};

/** The value of an attribute of XML as it reads, such as "Front & back", its characters written by names or by numbers. */
function xmlRead(value: string): string {
  return value.replace(
    /&(?:(amp|lt|gt|quot|apos)|#(\d{1,7})|#x([\da-f]{1,6}));/gi,
    (whole, name?: string, decimal?: string, hex?: string) => {
      if (name !== undefined) {
        return XML_NAMES[name.toLowerCase()] as string;
      }
      const code = decimal === undefined ? `0x${hex}` : decimal;
      return Number(code) > 0x10ffff
        ? whole
        : String.fromCodePoint(Number(code));
    },
  );
}

/** A matrix of 3MF from its attribute; the identity without one. */
function matrixOf(transform: string | undefined): Affine {
  const numbers = (transform ?? "").trim().split(/\s+/).map(Number);
  return numbers.length === 12 && numbers.every(Number.isFinite)
    ? numbers
    : IDENTITY;
}

/** An AMF, plain or zipped: the vertices and the triangles of each of its objects. */
function readAmf(bytes: Uint8Array): Mesh {
  let xml: string;
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    const files = unpacked(bytes, "AMF");
    xml = strFromU8(files[Object.keys(files)[0] as string] as Uint8Array);
  } else {
    xml = decoder.decode(bytes);
  }
  const unit =
    UNITS[
      attributes(/<amf\b[^>]*>/.exec(xml)?.[0] ?? "").unit ?? "millimeter"
    ] ?? 1;
  const positions: number[] = [];
  const triangles: number[] = [];
  for (const object of xml.matchAll(/<object\b[^>]*>([\s\S]*?)<\/object>/g)) {
    const body = object[1] as string;
    const base = positions.length / 3;
    for (const coordinates of body.matchAll(
      /<coordinates>([\s\S]*?)<\/coordinates>/g,
    )) {
      const axis = (name: string) =>
        Number(
          new RegExp(`<${name}>\\s*([^<]+)<`).exec(
            coordinates[1] as string,
          )?.[1],
        );
      positions.push(axis("x") * unit, axis("y") * unit, axis("z") * unit);
    }
    for (const triangle of body.matchAll(/<triangle>([\s\S]*?)<\/triangle>/g)) {
      const corner = (name: string) =>
        Number(
          new RegExp(`<${name}>\\s*(\\d+)`).exec(triangle[1] as string)?.[1],
        ) + base;
      triangles.push(corner("v1"), corner("v2"), corner("v3"));
    }
  }
  return meshOf(positions, triangles);
}

/** The numbers of an accessor of a GLB, each item as many as its type has. */
function accessorOf(
  json: GltfJson,
  bin: Uint8Array,
  index: number,
): { values: number[]; size: number } {
  const accessor = json.accessors?.[index];
  const viewOf = accessor && json.bufferViews?.[accessor.bufferView ?? -1];
  if (!accessor || !viewOf) {
    throw new ModelError("The GLB names data that it hasn't.");
  }
  const size = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[accessor.type] ?? 1;
  // The bytes of each kind of number, how to read it, and what stands for 1 where the
  // numbers are shares, as a program that makes a file small writes its points.
  const float = [
    4,
    (view: DataView, at: number) => view.getFloat32(at, true),
    1,
  ] as const;
  const component: Readonly<
    Record<
      number,
      readonly [number, (view: DataView, at: number) => number, number]
    >
  > = {
    5120: [1, (view, at) => view.getInt8(at), 127],
    5121: [1, (view, at) => view.getUint8(at), 255],
    5122: [2, (view, at) => view.getInt16(at, true), 32_767],
    5123: [2, (view, at) => view.getUint16(at, true), 65_535],
    5125: [4, (view, at) => view.getUint32(at, true), 1],
    5126: float,
  };
  const [bytes, get, whole] = component[accessor.componentType] ?? float;
  const share = accessor.normalized === true ? whole : 1;
  // A stride of less than an item, which glTF doesn't allow, as none, so that no accessor
  // reads more numbers than its file holds.
  const given = viewOf.byteStride ?? 0;
  const stride =
    Number.isInteger(given) && given >= bytes * size ? given : bytes * size;
  const view = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
  const start = (viewOf.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const values: number[] = [];
  try {
    for (let item = 0; item < accessor.count; item += 1) {
      for (let at = 0; at < size; at += 1) {
        const value = get(view, start + item * stride + at * bytes);
        // Of a share, the least number stands for -1 as well as the one above it.
        values.push(share === 1 ? value : Math.max(value / share, -1));
      }
    }
  } catch {
    // An accessor that reaches past the binary chunk, as in a file cut short.
    throw new ModelError("The GLB names data that it hasn't.");
  }
  return { values, size };
}

/** What Promptline reads of the JSON of a GLB. */
interface GltfJson {
  readonly extensionsRequired?: readonly string[];
  readonly scene?: number;
  readonly scenes?: readonly { readonly nodes?: readonly number[] }[];
  readonly nodes?: readonly {
    readonly name?: string;
    readonly mesh?: number;
    readonly children?: readonly number[];
    readonly matrix?: readonly number[];
    readonly translation?: readonly number[];
    readonly rotation?: readonly number[];
    readonly scale?: readonly number[];
  }[];
  readonly meshes?: readonly {
    readonly name?: string;
    readonly primitives: readonly {
      readonly attributes: { readonly POSITION?: number };
      readonly indices?: number;
      readonly mode?: number;
    }[];
  }[];
  readonly accessors?: readonly {
    readonly bufferView?: number;
    readonly byteOffset?: number;
    readonly componentType: number;
    readonly normalized?: boolean;
    readonly count: number;
    readonly type: string;
  }[];
  readonly bufferViews?: readonly {
    readonly byteOffset?: number;
    readonly byteStride?: number;
  }[];
}

/** A matrix of glTF, 16 numbers by columns, of a node. */
function nodeMatrix(node: NonNullable<GltfJson["nodes"]>[number]): number[] {
  if (node.matrix?.length === 16) {
    return [...node.matrix];
  }
  const [x, y, z, w] = (node.rotation ?? [0, 0, 0, 1]) as [
    number,
    number,
    number,
    number,
  ];
  const [sx, sy, sz] = (node.scale ?? [1, 1, 1]) as [number, number, number];
  const [tx, ty, tz] = (node.translation ?? [0, 0, 0]) as [
    number,
    number,
    number,
  ];
  return [
    (1 - 2 * (y * y + z * z)) * sx,
    2 * (x * y + z * w) * sx,
    2 * (x * z - y * w) * sx,
    0,
    2 * (x * y - z * w) * sy,
    (1 - 2 * (x * x + z * z)) * sy,
    2 * (y * z + x * w) * sy,
    0,
    2 * (x * z + y * w) * sz,
    2 * (y * z - x * w) * sz,
    (1 - 2 * (x * x + y * y)) * sz,
    0,
    tx,
    ty,
    tz,
    1,
  ];
}

/** Two matrices of glTF one after the other: first `inner`, then `outer`. */
function times(outer: readonly number[], inner: readonly number[]): number[] {
  const result: number[] = [];
  for (let column = 0; column < 4; column += 1) {
    for (let row = 0; row < 4; row += 1) {
      let sum = 0;
      for (let k = 0; k < 4; k += 1) {
        sum +=
          (outer[k * 4 + row] as number) * (inner[column * 4 + k] as number);
      }
      result.push(sum);
    }
  }
  return result;
}

/** The extensions of glTF that compress the points of a model, by Draco or by meshopt. */
const COMPRESSED: readonly string[] = [
  "KHR_draco_mesh_compression",
  "EXT_meshopt_compression",
];

/** A GLB, binary glTF: the triangles of every mesh of its scene, each where its nodes place it, in mm. */
function readGlb(bytes: Uint8Array): Mesh {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 20 || view.getUint32(0, true) !== 0x46546c67) {
    throw new ModelError("The GLB is no binary glTF.");
  }
  let json: GltfJson | null = null;
  let bin: Uint8Array = new Uint8Array(0);
  for (let at = 12; at + 8 <= bytes.length; ) {
    const length = view.getUint32(at, true);
    const type = view.getUint32(at + 4, true);
    const chunk = bytes.subarray(at + 8, at + 8 + length);
    if (type === 0x4e4f534a) {
      try {
        json = JSON.parse(decoder.decode(chunk)) as GltfJson;
      } catch {
        throw new ModelError("The JSON of the GLB is broken.");
      }
    } else if (type === 0x004e4942) {
      bin = chunk;
    }
    at += 8 + length;
  }
  if (!json) {
    throw new ModelError("The GLB has no JSON.");
  }
  const gltf = json;
  const packed = gltf.extensionsRequired?.find((name) =>
    COMPRESSED.includes(name),
  );
  if (packed) {
    throw new ModelError(
      `The GLB is compressed (${packed}), which Promptline doesn't read: export it without compression.`,
    );
  }
  const positions: number[] = [];
  const triangles: number[] = [];
  const objects: MeshObject[] = [];
  const placed = placesOf("GLB");
  const walk = (index: number, parent: readonly number[], depth: number) => {
    const node = gltf.nodes?.[index];
    if (!node || depth > 32) {
      return;
    }
    placed();
    const matrix = times(parent, nodeMatrix(node));
    const mesh = gltf.meshes?.[node.mesh ?? -1];
    if (mesh) {
      objects.push({
        name: String(node.name ?? mesh.name ?? ""),
        from: triangles.length / 3,
      });
    }
    for (const primitive of mesh?.primitives ?? []) {
      if (
        (primitive.mode ?? 4) !== 4 ||
        primitive.attributes.POSITION === undefined
      ) {
        continue;
      }
      const base = positions.length / 3;
      // Before its numbers are read, as many nodes can place one mesh.
      roomFor(
        base + (gltf.accessors?.[primitive.attributes.POSITION]?.count ?? 0),
      );
      const { values } = accessorOf(gltf, bin, primitive.attributes.POSITION);
      for (let at = 0; at < values.length; at += 3) {
        const [x, y, z] = [values[at], values[at + 1], values[at + 2]] as [
          number,
          number,
          number,
        ];
        for (let row = 0; row < 3; row += 1) {
          positions.push(
            ((matrix[row] as number) * x +
              (matrix[4 + row] as number) * y +
              (matrix[8 + row] as number) * z +
              (matrix[12 + row] as number)) *
              1000,
          );
        }
      }
      const count = values.length / 3;
      const indices =
        primitive.indices === undefined
          ? Array.from({ length: count }, (_, at) => at)
          : accessorOf(gltf, bin, primitive.indices).values;
      for (const index of indices) {
        triangles.push(index + base);
      }
    }
    for (const child of node.children ?? []) {
      walk(child, matrix, depth + 1);
    }
  };
  const roots =
    gltf.scenes?.[gltf.scene ?? 0]?.nodes ??
    (gltf.nodes ?? []).map((_, at) => at);
  const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  for (const root of roots) {
    walk(root, identity, 0);
  }
  return meshOf(positions, triangles, objects);
}

/** Writes a model in a format, in mm, a GLB in metres; a cloud of points only as a PLY. */
export function writeModel(
  mesh: Mesh,
  format: ModelFormat,
  name = "Promptline",
): Uint8Array {
  switch (format) {
    case "stl":
      return writeStl(mesh);
    case "obj":
      return strToU8(writeObj(mesh, name));
    case "ply":
      return writePly(mesh);
    case "3mf":
      return write3mf(mesh, name);
    case "amf":
      return strToU8(writeAmf(mesh, name));
    case "glb":
      return writeGlb(mesh);
  }
}

/** A number of mm in text, to a thousandth. */
const mm = (value: number) => String(Math.round(value * 1000) / 1000);

/** A binary STL, each triangle with its normal. */
function writeStl(mesh: Mesh): Uint8Array {
  const count = mesh.triangles.length / 3;
  const bytes = new Uint8Array(84 + count * 50);
  bytes.set(strToU8("Promptline crystal, mm"));
  const view = new DataView(bytes.buffer);
  view.setUint32(80, count, true);
  const p = mesh.positions;
  for (let face = 0; face < count; face += 1) {
    const corners = [0, 1, 2].map(
      (corner) => (mesh.triangles[face * 3 + corner] as number) * 3,
    );
    const [a, b, c] = corners as [number, number, number];
    const u = [0, 1, 2].map(
      (axis) => (p[b + axis] as number) - (p[a + axis] as number),
    );
    const v = [0, 1, 2].map(
      (axis) => (p[c + axis] as number) - (p[a + axis] as number),
    );
    const n = [
      (u[1] as number) * (v[2] as number) - (u[2] as number) * (v[1] as number),
      (u[2] as number) * (v[0] as number) - (u[0] as number) * (v[2] as number),
      (u[0] as number) * (v[1] as number) - (u[1] as number) * (v[0] as number),
    ];
    const length = Math.hypot(...n) || 1;
    const at = 84 + face * 50;
    n.forEach((value, axis) => {
      view.setFloat32(at + axis * 4, value / length, true);
    });
    corners.forEach((corner, index) => {
      for (let axis = 0; axis < 3; axis += 1) {
        view.setFloat32(
          at + 12 + index * 12 + axis * 4,
          p[corner + axis] as number,
          true,
        );
      }
    });
  }
  return bytes;
}

/** An OBJ of the vertices and the triangles. */
function writeObj(mesh: Mesh, name: string): string {
  const lines = [`# ${name}, in mm`, `o ${name.replace(/\s+/g, "_")}`];
  for (let at = 0; at < mesh.positions.length; at += 3) {
    lines.push(
      `v ${mm(mesh.positions[at] as number)} ${mm(mesh.positions[at + 1] as number)} ${mm(mesh.positions[at + 2] as number)}`,
    );
  }
  for (let at = 0; at < mesh.triangles.length; at += 3) {
    lines.push(
      `f ${(mesh.triangles[at] as number) + 1} ${(mesh.triangles[at + 1] as number) + 1} ${(mesh.triangles[at + 2] as number) + 1}`,
    );
  }
  return `${lines.join("\n")}\n`;
}

/** A binary PLY of the vertices and, where there are any, the triangles. */
function writePly(mesh: Mesh): Uint8Array {
  const vertices = mesh.positions.length / 3;
  const faces = mesh.triangles.length / 3;
  const head = strToU8(
    [
      "ply",
      "format binary_little_endian 1.0",
      "comment Promptline, in mm",
      `element vertex ${vertices}`,
      "property float x",
      "property float y",
      "property float z",
      ...(faces > 0
        ? [`element face ${faces}`, "property list uchar int vertex_indices"]
        : []),
      "end_header",
      "",
    ].join("\n"),
  );
  const bytes = new Uint8Array(head.length + vertices * 12 + faces * 13);
  bytes.set(head);
  const view = new DataView(bytes.buffer, head.length);
  mesh.positions.forEach((value, at) => {
    view.setFloat32(at * 4, value, true);
  });
  for (let face = 0; face < faces; face += 1) {
    const at = vertices * 12 + face * 13;
    view.setUint8(at, 3);
    for (let corner = 0; corner < 3; corner += 1) {
      view.setInt32(
        at + 1 + corner * 4,
        mesh.triangles[face * 3 + corner] as number,
        true,
      );
    }
  }
  return bytes;
}

/** A 3MF of one object, in mm. */
function write3mf(mesh: Mesh, name: string): Uint8Array {
  const vertices: string[] = [];
  for (let at = 0; at < mesh.positions.length; at += 3) {
    vertices.push(
      `<vertex x="${mm(mesh.positions[at] as number)}" y="${mm(mesh.positions[at + 1] as number)}" z="${mm(mesh.positions[at + 2] as number)}"/>`,
    );
  }
  const triangles: string[] = [];
  for (let at = 0; at < mesh.triangles.length; at += 3) {
    triangles.push(
      `<triangle v1="${mesh.triangles[at]}" v2="${mesh.triangles[at + 1]}" v3="${mesh.triangles[at + 2]}"/>`,
    );
  }
  const model = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">
<resources><object id="1" name="${xmlText(name)}" type="model"><mesh><vertices>${vertices.join("")}</vertices><triangles>${triangles.join("")}</triangles></mesh></object></resources>
<build><item objectid="1"/></build>
</model>`;
  return zipSync({
    "[Content_Types].xml": strToU8(`<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>`),
    "_rels/.rels": strToU8(`<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>`),
    "3D/3dmodel.model": strToU8(model),
  });
}

/** Text for XML, its special characters written as entities. */
function xmlText(text: string): string {
  return text.replace(
    /[<>&"]/g,
    (character) => `&#${character.charCodeAt(0)};`,
  );
}

/** An AMF of one object, in mm. */
function writeAmf(mesh: Mesh, name: string): string {
  const vertices: string[] = [];
  for (let at = 0; at < mesh.positions.length; at += 3) {
    vertices.push(
      `<vertex><coordinates><x>${mm(mesh.positions[at] as number)}</x><y>${mm(mesh.positions[at + 1] as number)}</y><z>${mm(mesh.positions[at + 2] as number)}</z></coordinates></vertex>`,
    );
  }
  const triangles: string[] = [];
  for (let at = 0; at < mesh.triangles.length; at += 3) {
    triangles.push(
      `<triangle><v1>${mesh.triangles[at]}</v1><v2>${mesh.triangles[at + 1]}</v2><v3>${mesh.triangles[at + 2]}</v3></triangle>`,
    );
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<amf unit="millimeter" version="1.1"><metadata type="name">${xmlText(name)}</metadata><object id="0"><mesh><vertices>${vertices.join("")}</vertices><volume>${triangles.join("")}</volume></mesh></object></amf>
`;
}

/** A GLB of one mesh, in metres as glTF is. */
function writeGlb(mesh: Mesh): Uint8Array {
  const vertices = mesh.positions.length / 3;
  const metres = Float32Array.from(mesh.positions, (value) => value / 1000);
  const { min, max } = meshBox({
    positions: metres,
    triangles: mesh.triangles,
  });
  const indexBytes = mesh.triangles.length * 4;
  const json = {
    asset: { version: "2.0", generator: "Promptline" },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [
      {
        primitives: [
          {
            attributes: { POSITION: 0 },
            ...(mesh.triangles.length > 0 ? { indices: 1 } : {}),
            mode: mesh.triangles.length > 0 ? 4 : 0,
          },
        ],
      },
    ],
    accessors: [
      {
        bufferView: 0,
        componentType: 5126,
        count: vertices,
        type: "VEC3",
        min,
        max,
      },
      ...(mesh.triangles.length > 0
        ? [
            {
              bufferView: 1,
              componentType: 5125,
              count: mesh.triangles.length,
              type: "SCALAR",
            },
          ]
        : []),
    ],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: metres.byteLength },
      ...(mesh.triangles.length > 0
        ? [{ buffer: 0, byteOffset: metres.byteLength, byteLength: indexBytes }]
        : []),
    ],
    buffers: [{ byteLength: metres.byteLength + indexBytes }],
  };
  const pad = (length: number) => (4 - (length % 4)) % 4;
  let text = JSON.stringify(json);
  text += " ".repeat(pad(text.length));
  const jsonBytes = strToU8(text);
  const binLength = metres.byteLength + indexBytes;
  const bytes = new Uint8Array(12 + 8 + jsonBytes.length + 8 + binLength);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, bytes.length, true);
  view.setUint32(12, jsonBytes.length, true);
  view.setUint32(16, 0x4e4f534a, true);
  bytes.set(jsonBytes, 20);
  const binAt = 20 + jsonBytes.length;
  view.setUint32(binAt, binLength, true);
  view.setUint32(binAt + 4, 0x004e4942, true);
  bytes.set(new Uint8Array(metres.buffer), binAt + 8);
  bytes.set(
    new Uint8Array(
      mesh.triangles.buffer,
      mesh.triangles.byteOffset,
      indexBytes,
    ),
    binAt + 8 + metres.byteLength,
  );
  return bytes;
}
