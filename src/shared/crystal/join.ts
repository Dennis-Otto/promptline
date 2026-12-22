/**
 * Models of 3D of the drawing joined with the shapes of a solid into one closed body,
 * as add_3d_model makes it: each shape model of the chat names a model of the crystal,
 * such as one that a picture became or one of a file, which becomes a mesh of the
 * solid, as large as it lies in the drawing unless the shape gives its size; a model
 * that is itself a solid comes with its shapes, and one mesh of it alone by its number.
 * Plain functions of the document, for the main process and the tests.
 */
import {
  type Document,
  DocumentError,
  type DrawObject,
  type Id,
  type Picture,
} from "../document/model.ts";
import { objectRef } from "../document/refs.ts";
import { type Mesh, writeModel } from "./mesh.ts";
import {
  bytesUrl,
  CLOUD_URL,
  MESH_URL,
  model3dOf,
  modelDepth,
  modelSize,
} from "./model3d.ts";
import { MOST_MESHES, rotation, type SolidNode } from "./solid.ts";

type Triple = readonly [number, number, number];

/** A solid that joins models of the drawing, as the document keeps it. */
export interface Joined {
  readonly solid: SolidNode;
  /** The meshes that it joins, by their number, each a GLB in a data URL. */
  readonly meshes: readonly string[];
  /** The models of the drawing that it takes, by their id, the first named first. */
  readonly used: readonly Id[];
}

/** A shape model as the chat gives it, before it names a mesh of the solid. */
interface ModelShape {
  readonly shape: "model";
  readonly model?: unknown;
  readonly mesh?: unknown;
  readonly size?: unknown;
}

/** The size of a model of the drawing in mm, as it lies: the width and height of its frame, and its depth. */
function drawnSize(picture: Picture): Triple {
  const model = picture.model as NonNullable<Picture["model"]>;
  return [
    picture.width,
    picture.height,
    picture.crystal?.depth ?? modelDepth(model3dOf(model), picture),
  ];
}

/** The size that a shape gives: three mm, or its largest side with the proportions of `drawn`. */
function sizeOf(given: unknown, drawn: Triple): Triple {
  if (typeof given === "number") {
    const largest = Math.max(...drawn);
    return drawn.map((side) => (side * given) / largest) as unknown as Triple;
  }
  return (given as Triple | undefined) ?? drawn;
}

/** The first shape model of a solid whose mesh is `mesh`, or null. */
function meshShape(
  node: SolidNode,
  mesh: number,
): Extract<SolidNode, { shape: "model" }> | null {
  if (node.shape === "model") {
    return node.mesh === mesh
      ? node
      : node.solid
        ? meshShape(node.solid, mesh)
        : null;
  }
  for (const each of "of" in node ? node.of : []) {
    const found = meshShape(each, mesh);
    if (found) {
      return found;
    }
  }
  return null;
}

/** A solid with each number of a mesh given anew by `renumber`. */
function renumbered(
  node: SolidNode,
  renumber: (mesh: number) => number,
): SolidNode {
  if (node.shape === "model") {
    return node.mesh === undefined
      ? { ...node, solid: renumbered(node.solid as SolidNode, renumber) }
      : { ...node, mesh: renumber(node.mesh) };
  }
  return "of" in node
    ? { ...node, of: node.of.map((each) => renumbered(each, renumber)) }
    : node;
}

/**
 * The solid of the chat with each shape model naming a mesh of its own: a DocumentError
 * where a shape names no model of 3D, a cloud of points, or a mesh that its model has
 * not. Its other fields, such as at and turn, stay as they are.
 */
export function joinModels(document: Document, raw: SolidNode): Joined {
  const meshes: string[] = [];
  const used: Id[] = [];
  const meshOf = (url: string) => {
    const known = meshes.indexOf(url);
    if (known >= 0) {
      return known;
    }
    if (meshes.length === MOST_MESHES) {
      throw new DocumentError(
        `A solid joins at most ${MOST_MESHES} meshes of models.`,
      );
    }
    meshes.push(url);
    return meshes.length - 1;
  };
  const join = (node: SolidNode): SolidNode => {
    if (node.shape !== "model") {
      return "of" in node ? { ...node, of: node.of.map(join) } : node;
    }
    const {
      model: ref,
      mesh,
      size,
      box: _box,
      ...rest
    } = node as unknown as ModelShape & Record<string, unknown>;
    if (typeof ref !== "string") {
      throw new DocumentError(
        "A shape model names a model of 3D of the drawing in model, by its id or name.",
      );
    }
    const id = objectRef(document, ref);
    const object = document.objects[id] as DrawObject;
    if (object.kind !== "image" || !object.model) {
      throw new DocumentError(
        `${object.name} is no model of 3D: a shape model takes one of the crystal.`,
      );
    }
    if (!used.includes(id)) {
      used.push(id);
    }
    const model = object.model;
    const drawn = drawnSize(object);
    if (model.solid) {
      const own = model.meshes ?? [];
      if (mesh === undefined) {
        const solid = renumbered(model.solid, (each) =>
          meshOf(own[each] as string),
        );
        return {
          ...rest,
          shape: "model",
          size: sizeOf(size, drawn),
          solid: model.turn
            ? { shape: "union", of: [solid], turn: model.turn }
            : solid,
          // What its frame shows, which the size stretches.
          ...(model.box ? { box: model.box } : {}),
        } as SolidNode;
      }
      const shape =
        typeof mesh === "number" ? meshShape(model.solid, mesh) : null;
      if (!shape) {
        throw new DocumentError(
          `${object.name} joins ${own.length} meshes: give mesh as the number of one, counted from 0.`,
        );
      }
      // The mesh as large as it lies in the drawing: its size in the solid, as the solid is
      // drawn; of a turned one, whose sides are not those of its frame, by as much on all.
      const framed = modelSize(model3dOf(model));
      const factors = drawn.map(
        (side, axis) => side / (framed[axis] as number),
      );
      const [x, y, z] = factors as [number, number, number];
      const even = Math.cbrt(x * y * z);
      const turned = model.turn?.some((degrees) => degrees !== 0);
      const lying = shape.size.map(
        (side, axis) => side * (turned ? even : (factors[axis] as number)),
      ) as unknown as Triple;
      return {
        ...rest,
        shape: "model",
        size: sizeOf(size, lying),
        mesh: meshOf(own[mesh as number] as string),
      } as SolidNode;
    }
    if (mesh !== undefined) {
      throw new DocumentError(
        `${object.name} is one mesh: mesh takes one of the meshes that a solid joins.`,
      );
    }
    const src = model.src as string;
    if (src.startsWith(CLOUD_URL)) {
      throw new DocumentError(
        `${object.name} is a cloud of points, which has no surface to join.`,
      );
    }
    // A mesh as it lies, turned as its model says.
    const url = model.turn?.some((degrees) => degrees !== 0)
      ? bytesUrl(MESH_URL, writeModel(model3dOf(model).mesh as Mesh, "glb"))
      : src;
    return {
      ...rest,
      shape: "model",
      size: sizeOf(size, drawn),
      mesh: meshOf(url),
    } as SolidNode;
  };
  const solid = join(raw);
  return { solid, meshes, used };
}

/** Where the middle of the first shape model of a solid lies, in its mm, or null where it has none. */
export function firstModelMiddle(node: SolidNode): Triple | null {
  const found =
    node.shape === "model"
      ? ([0, 0, 0] as Triple)
      : ("of" in node ? node.of : []).reduce<Triple | null>(
          (first, each) => first ?? firstModelMiddle(each),
          null,
        );
  if (!found) {
    return null;
  }
  const turned = node.turn ? rotation(node.turn).forward(...found) : found;
  const at = node.at ?? [0, 0, 0];
  return turned.map(
    (value, axis) => value + (at[axis] as number),
  ) as unknown as Triple;
}
