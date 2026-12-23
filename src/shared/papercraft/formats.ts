/**
 * The files of 3D models that papercraft reads: STL, binary or as text, and OBJ with
 * the colours and the pictures that its library of materials (MTL) gives its faces.
 * The numbers stay in the units of the file, which papercraft takes as mm.
 */
import {
  type Mesh,
  PaperError,
  polygonTriangles,
  type Triangle,
  type Uv,
  type Vec3,
} from "./mesh.ts";

/** The kinds of files of models, by their extension. */
export const MODEL_EXTENSIONS = ["stl", "obj"] as const;
export type ModelFormat = (typeof MODEL_EXTENSIONS)[number];

/** The most triangles that a file may hold, so that a scan of millions doesn't hold up the app. */
export const MAX_FILE_TRIANGLES = 500_000;

/** The kind of a model file by its name, or null for another. */
export function modelFormat(name: string): ModelFormat | null {
  const extension = name.toLowerCase().split(".").pop() as string;
  return (MODEL_EXTENSIONS as readonly string[]).includes(extension)
    ? (extension as ModelFormat)
    : null;
}

/** Why a file or a model of so many triangles makes no paper. */
export function tooMany(count: number): PaperError {
  return new PaperError(
    `The file holds ${count} triangles, more than the ${MAX_FILE_TRIANGLES} that papercraft reads.`,
    {
      key: "papercraft.why.many",
      values: { count, most: MAX_FILE_TRIANGLES },
    },
  );
}

/** Why a file without a triangle, or with points at no place, makes no paper. */
const none = () =>
  new PaperError("The file holds no triangles.", {
    key: "papercraft.why.empty",
  });

/** A model of an STL file, binary or as text. A RangeError where it holds none. */
export function readStl(bytes: Uint8Array): Mesh {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = bytes.byteLength >= 84 ? view.getUint32(80, true) : -1;
  const positions: Vec3[] = [];
  const triangles: Triangle[] = [];
  // Some programs write more after the triangles, such as a table of colours. The four
  // letters that text has in the place of the count stand for more than any file holds.
  if (count > 0 && bytes.byteLength >= 84 + 50 * count) {
    if (count > MAX_FILE_TRIANGLES) {
      throw tooMany(count);
    }
    for (let at = 0; at < count; at += 1) {
      const start = 84 + 50 * at + 12;
      for (let corner = 0; corner < 3; corner += 1) {
        const from = start + corner * 12;
        positions.push([
          view.getFloat32(from, true),
          view.getFloat32(from + 4, true),
          view.getFloat32(from + 8, true),
        ]);
      }
      const first = 3 * at;
      triangles.push({ corners: [first, first + 1, first + 2] });
    }
  } else {
    const text = new TextDecoder().decode(bytes);
    const numbers = /vertex\s+(\S+)\s+(\S+)\s+(\S+)/gi;
    for (const found of text.matchAll(numbers)) {
      positions.push([Number(found[1]), Number(found[2]), Number(found[3])]);
    }
    const whole = Math.floor(positions.length / 3);
    if (whole > MAX_FILE_TRIANGLES) {
      throw tooMany(whole);
    }
    for (let at = 0; at < whole; at += 1) {
      triangles.push({ corners: [3 * at, 3 * at + 1, 3 * at + 2] });
    }
  }
  if (
    triangles.length === 0 ||
    positions.some((point) => point.some((value) => !Number.isFinite(value)))
  ) {
    throw none();
  }
  return { positions, triangles };
}

/** A material of an OBJ file: its colour as #rrggbb and the file of its picture, each where it has one. */
export interface ObjMaterial {
  readonly color?: string;
  readonly texture?: string;
}

/** A colour of three shares from 0 to 1 as #rrggbb. */
function hexOf(shares: readonly number[]): string {
  return `#${shares
    .map((share) =>
      Math.round(Math.min(1, Math.max(0, share)) * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

/**
 * The lines of a text, each split into its words, without comments and empty lines. A
 * comment starts a line or follows a space: the # of a name such as Paint#2 is part of it.
 */
function wordsOf(text: string): string[][] {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/(^|\s)#.*/, "").trim())
    .filter(Boolean)
    .map((line) => line.split(/\s+/));
}

/** The options of a picture of an MTL that take one word, and how many numbers the others take at most. */
const WORD_OPTIONS = /^-(blendu|blendv|cc|clamp|imfchan|type)$/;
const NUMBER_OPTIONS: ReadonlyMap<string, number> = new Map([
  ["-bm", 1],
  ["-boost", 1],
  ["-texres", 1],
  ["-mm", 2],
  ["-o", 3],
  ["-s", 3],
  ["-t", 3],
]);

/** The file of a picture of an MTL: what follows its options, a name that may have spaces. */
function pictureFile(words: readonly string[]): string {
  let at = 0;
  const last = words.length - 1;
  while (at < last) {
    const option = words[at] as string;
    const numbers = NUMBER_OPTIONS.get(option);
    if (WORD_OPTIONS.test(option)) {
      at += 2;
    } else if (numbers !== undefined) {
      const end = Math.min(last, at + 1 + numbers);
      at += 1;
      while (at < end && Number.isFinite(Number(words[at]))) {
        at += 1;
      }
    } else {
      break;
    }
  }
  return words.slice(Math.min(at, last)).join(" ");
}

/** The materials of a library of materials (MTL), by their names. */
export function readMtl(text: string): Map<string, ObjMaterial> {
  const materials = new Map<string, ObjMaterial>();
  let name: string | null = null;
  for (const [word, ...rest] of wordsOf(text)) {
    if (word === "newmtl") {
      name = rest.join(" ");
      materials.set(name, {});
    } else if (name !== null && word === "Kd" && rest.length >= 3) {
      materials.set(name, {
        ...materials.get(name),
        color: hexOf(rest.slice(0, 3).map(Number)),
      });
    } else if (name !== null && word === "map_Kd" && rest.length > 0) {
      materials.set(name, {
        ...materials.get(name),
        texture: pictureFile(rest),
      });
    }
  }
  return materials;
}

/** The libraries of materials that an OBJ file names, in order. */
export function objLibraries(text: string): string[] {
  return wordsOf(text).flatMap(([word, ...rest]) =>
    word === "mtllib" && rest.length > 0 ? [rest.join(" ")] : [],
  );
}

/**
 * A model of an OBJ file, each polygon cut into triangles, with the colour of its
 * material and, where the material has a picture and the polygon its places on it,
 * that picture. A RangeError where it holds no triangles.
 */
export function readObj(
  text: string,
  materials: ReadonlyMap<string, ObjMaterial> = new Map(),
): Mesh {
  const positions: Vec3[] = [];
  const places: Uv[] = [];
  const triangles: Triangle[] = [];
  const textures: string[] = [];
  let material: ObjMaterial = {};
  // An index of the file counts from 1, or back from the end where it is negative.
  const indexOf = (word: string, count: number) => {
    const value = Number(word);
    return value < 0 ? count + value : value - 1;
  };
  for (const [word, ...rest] of wordsOf(text)) {
    if (word === "v") {
      positions.push(rest.slice(0, 3).map(Number) as unknown as Vec3);
    } else if (word === "vt") {
      places.push([Number(rest[0]), Number(rest[1] ?? 0)]);
    } else if (word === "usemtl") {
      material = materials.get(rest.join(" ")) ?? {};
    } else if (word === "f" && rest.length >= 3) {
      const corners = rest.map((each) => {
        const [point, place] = each.split("/");
        return {
          point: indexOf(point as string, positions.length),
          place: place ? indexOf(place, places.length) : -1,
        };
      });
      if (
        corners.some(
          (corner) => corner.point < 0 || corner.point >= positions.length,
        )
      ) {
        throw new PaperError("A face of the file names a point it lacks.", {
          key: "papercraft.why.broken",
        });
      }
      const mapped =
        material.texture !== undefined &&
        corners.every(
          (corner) => corner.place >= 0 && corner.place < places.length,
        );
      let texture = -1;
      if (mapped) {
        texture = textures.indexOf(material.texture as string);
        if (texture < 0) {
          texture = textures.length;
          textures.push(material.texture as string);
        }
      }
      const parts = polygonTriangles(
        corners.map((corner) => positions[corner.point] as Vec3),
      );
      for (const part of parts) {
        const three = part.map((at) => corners[at]) as {
          point: number;
          place: number;
        }[];
        triangles.push({
          corners: three.map((corner) => corner.point) as unknown as readonly [
            number,
            number,
            number,
          ],
          ...(material.color ? { color: material.color } : {}),
          ...(mapped
            ? {
                texture,
                uv: three.map(
                  (corner) => places[corner.place] as Uv,
                ) as unknown as readonly [Uv, Uv, Uv],
              }
            : {}),
        });
      }
      if (triangles.length > MAX_FILE_TRIANGLES) {
        throw tooMany(triangles.length);
      }
    }
  }
  if (
    triangles.length === 0 ||
    positions.some((point) => point.some((value) => !Number.isFinite(value)))
  ) {
    throw none();
  }
  return { positions, triangles, ...(textures.length ? { textures } : {}) };
}
