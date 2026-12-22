/**
 * Models of 3D for the tests of taking them apart into flat parts, made of a few solids of
 * three.js: boards with holes, touching or tilted, blocks and round bodies, each an object
 * of its own as a file names them.
 */
import * as THREE from "three";
import type { Mesh, MeshObject } from "../src/shared/crystal/mesh.ts";
import { frameOf } from "../src/shared/document/assembly.ts";
import type { Point } from "../src/shared/document/path-data.ts";
import { outlinesOfData } from "../src/shared/document/region.ts";
import type { Kit } from "../src/shared/flat/kit.ts";

/** A solid with its name in the file. */
export interface Named {
  readonly geometry: THREE.BufferGeometry;
  readonly name: string;
}

/** The solids as the readers of files give a model: each corner of each triangle anew, as an STL has them. */
export function modelOf(solids: readonly Named[], named = true): Mesh {
  const positions: number[] = [];
  const objects: MeshObject[] = [];
  for (const { geometry, name } of solids) {
    objects.push({ name, from: positions.length / 9 });
    const loose = geometry.index ? geometry.toNonIndexed() : geometry;
    for (const value of loose.getAttribute("position").array) {
      positions.push(value);
    }
  }
  return {
    positions: Float32Array.from(positions),
    triangles: Uint32Array.from(
      { length: positions.length / 3 },
      (_, at) => at,
    ),
    ...(named ? { objects } : {}),
  };
}

/** A block by its size and its lowest corner. */
export function block(
  name: string,
  [width, depth, height]: readonly [number, number, number],
  [x, y, z]: readonly [number, number, number] = [0, 0, 0],
): Named {
  return {
    name,
    geometry: new THREE.BoxGeometry(width, depth, height).translate(
      x + width / 2,
      y + depth / 2,
      z + height / 2,
    ),
  };
}

/** A board lying on the floor by the corners of its outline, with round holes, each its middle and its radius. */
export function board(
  name: string,
  corners: readonly (readonly [number, number])[],
  thickness: number,
  holes: readonly (readonly [number, number, number])[] = [],
): Named {
  const shape = new THREE.Shape(
    corners.map(([x, y]) => new THREE.Vector2(x, y)),
  );
  for (const [x, y, radius] of holes) {
    const hole = new THREE.Path();
    hole.absarc(x, y, radius, 0, 2 * Math.PI, true);
    shape.holes.push(hole);
  }
  return {
    name,
    geometry: new THREE.ExtrudeGeometry(shape, {
      depth: thickness,
      bevelEnabled: false,
      curveSegments: 24,
    }),
  };
}

/** A solid turned about the axes, in degrees, and moved. */
export function put(
  { name, geometry }: Named,
  turn: readonly [number, number, number],
  to: readonly [number, number, number] = [0, 0, 0],
): Named {
  const [x, y, z] = turn.map((degrees) => (degrees * Math.PI) / 180) as [
    number,
    number,
    number,
  ];
  return {
    name,
    geometry: geometry
      .clone()
      .rotateX(x)
      .rotateY(y)
      .rotateZ(z)
      .translate(...(to as [number, number, number])),
  };
}

/** A body turned round the way up, by the points of its profile: how far out, and how high. */
export function turned(
  name: string,
  profile: readonly (readonly [number, number])[],
  sides = 64,
): Named {
  return {
    name,
    geometry: new THREE.LatheGeometry(
      profile.map(([x, y]) => new THREE.Vector2(x, y)),
      sides,
    ).rotateX(Math.PI / 2),
  };
}

/** A shelf of 3 mm: a bottom, two sides that stand on it and a back between them, all of them touching. */
export const SHELF: readonly Named[] = [
  block("Bottom", [100, 60, 3]),
  block("Side", [3, 60, 40], [0, 0, 3]),
  block("Side", [3, 60, 40], [97, 0, 3]),
  block("Back", [94, 3, 40], [3, 57, 3]),
];

/** A vase of 4 mm walls, 80 mm wide and 90 mm high. */
export const VASE: Named = turned("Vase", [
  [0, 0],
  [30, 0],
  [40, 30],
  [25, 70],
  [32, 90],
  [28, 90],
  [21, 70],
  [35, 31],
  [26, 4],
  [0, 4],
]);

/**
 * A block in one piece with cavities from above, each its lowest corner, its size and as
 * asked a floor of its own, down to a floor: a box, or one with dividers.
 */
export function hollowed(
  name: string,
  [width, depth, height]: readonly [number, number, number],
  floor: number,
  cavities: readonly (readonly [number, number, number, number, number?])[],
): Named {
  const positions: number[] = [];
  /** A rectangle by a corner and two sides, its face the way of the first crossed with the second. */
  const face = (
    [x, y, z]: readonly [number, number, number],
    [a, b, c]: readonly [number, number, number],
    [d, e, f]: readonly [number, number, number],
  ) => {
    const [one, two, three, four] = [
      [x, y, z],
      [x + a, y + b, z + c],
      [x + a + d, y + b + e, z + c + f],
      [x + d, y + e, z + f],
    ] as [number[], number[], number[], number[]];
    positions.push(...one, ...two, ...three, ...one, ...three, ...four);
  };
  face([0, 0, 0], [0, depth, 0], [width, 0, 0]);
  face([0, 0, 0], [width, 0, 0], [0, 0, height]);
  face([width, 0, 0], [0, depth, 0], [0, 0, height]);
  face([width, depth, 0], [-width, 0, 0], [0, 0, height]);
  face([0, depth, 0], [0, -depth, 0], [0, 0, height]);
  const rim = new THREE.Shape([
    new THREE.Vector2(0, 0),
    new THREE.Vector2(width, 0),
    new THREE.Vector2(width, depth),
    new THREE.Vector2(0, depth),
  ]);
  for (const [x, y, w, d, own = floor] of cavities) {
    const deep = height - own;
    rim.holes.push(
      new THREE.Path([
        new THREE.Vector2(x, y),
        new THREE.Vector2(x, y + d),
        new THREE.Vector2(x + w, y + d),
        new THREE.Vector2(x + w, y),
      ]),
    );
    face([x, y, own], [w, 0, 0], [0, d, 0]);
    face([x, y, own], [0, 0, deep], [w, 0, 0]);
    face([x + w, y, own], [0, 0, deep], [0, d, 0]);
    face([x + w, y + d, own], [0, 0, deep], [-w, 0, 0]);
    face([x, y + d, own], [0, 0, deep], [0, -d, 0]);
  }
  const top = new THREE.ShapeGeometry(rim)
    .translate(0, 0, height)
    .toNonIndexed();
  positions.push(...top.getAttribute("position").array);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  return { name, geometry };
}

/**
 * A plate whose lower face is of one size and whose upper face of another, both about one
 * middle, and as asked with a pocket in each, 10 mm wide and so deep, in mm.
 */
export function frustum(
  name: string,
  [width, depth]: readonly [number, number],
  [across, down]: readonly [number, number],
  height: number,
  pockets?: { readonly top: number; readonly bottom: number },
): Named {
  const positions: number[] = [];
  type At = readonly [number, number, number];
  const face = (a: At, b: At, c: At, d: At) =>
    positions.push(...a, ...b, ...c, ...a, ...c, ...d);
  const round = (w: number, d: number, z: number): [At, At, At, At] => [
    [-w / 2, -d / 2, z],
    [w / 2, -d / 2, z],
    [w / 2, d / 2, z],
    [-w / 2, d / 2, z],
  ];
  const [a, b, c, d] = round(width, depth, 0);
  const [e, f, g, h] = round(across, down, height);
  face(a, b, f, e);
  face(b, c, g, f);
  face(c, d, h, g);
  face(d, a, e, h);
  // A face, whole or a frame about a pocket with its walls and its floor; up looks up.
  const end = (
    outer: readonly [At, At, At, At],
    z: number,
    deep: number,
    up: boolean,
  ) => {
    const put = (p: At, q: At, r: At, s: At) =>
      up ? face(p, q, r, s) : face(s, r, q, p);
    if (deep === 0) {
      put(...outer);
      return;
    }
    const inner = round(10, 10, z);
    const floor = round(10, 10, up ? z - deep : z + deep);
    for (let at = 0; at < 4; at += 1) {
      const next = (at + 1) % 4;
      put(
        outer[at] as At,
        outer[next] as At,
        inner[next] as At,
        inner[at] as At,
      );
      put(
        inner[at] as At,
        inner[next] as At,
        floor[next] as At,
        floor[at] as At,
      );
    }
    put(...floor);
  };
  end([a, b, c, d], 0, pockets?.bottom ?? 0, false);
  end([e, f, g, h], height, pockets?.top ?? 0, true);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  return { name, geometry };
}

/** Boards standing on the floor in one piece: what an outline leaves of a rectangle, as high as asked. */
export function walls(
  name: string,
  [width, depth]: readonly [number, number],
  room: readonly (readonly [number, number])[],
  height: number,
): Named {
  const shape = new THREE.Shape([
    new THREE.Vector2(0, 0),
    new THREE.Vector2(width, 0),
    new THREE.Vector2(width, depth),
    new THREE.Vector2(0, depth),
  ]);
  shape.holes.push(
    new THREE.Path(room.map(([x, y]) => new THREE.Vector2(x, y))),
  );
  return {
    name,
    geometry: new THREE.ExtrudeGeometry(shape, {
      depth: height,
      bevelEnabled: false,
    }),
  };
}

/** The parts of a kit as solids where they lie, as someone models a kit with its joints. */
export function solidsOf({ parts }: Kit): Named[] {
  return parts.map(({ name, d, placement, thickness }) => {
    const [outline, ...holes] = outlinesOfData(d).loops as [
      Point[],
      ...Point[][],
    ];
    const path = (loop: readonly Point[]) =>
      loop.map(([x, y]) => new THREE.Vector2(x, -y));
    const shape = new THREE.Shape(path(outline));
    shape.holes.push(...holes.map((hole) => new THREE.Path(path(hole))));
    const { x, down, normal, origin } = frameOf(placement);
    return {
      name,
      geometry: new THREE.ExtrudeGeometry(shape, {
        depth: thickness,
        bevelEnabled: false,
      })
        .translate(0, 0, -thickness)
        .applyMatrix4(
          new THREE.Matrix4()
            .makeBasis(
              new THREE.Vector3(...x),
              new THREE.Vector3(...down).negate(),
              new THREE.Vector3(...normal),
            )
            .setPosition(...origin),
        ),
    };
  });
}
