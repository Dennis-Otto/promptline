/**
 * Break apart: a path of several parts, such as the outline of a text, a drawing that
 * came from DXF or a traced picture, becomes one path for each of its parts, in its
 * place, so that each can be moved, nested or engraved on its own. A part that lies
 * inside another, as the hole of an O, stays with the part around it: a part inside an
 * odd number of others is a hole of the one right around it. As plain functions, so
 * that the tests run them without a page.
 */
import {
  type Document,
  type DrawObject,
  type Id,
  newId,
  stacked,
} from "./model.ts";
import { apply, type Operation } from "./operations.ts";

/** A step of the history, as the window and the chat commit it. */
interface Edit {
  readonly label: string;
  readonly operations: Operation[];
}

import { type Draft, parsePath, toPathData } from "./path-data.ts";

interface Bounds {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/** The box around the points and handles of a part. */
function boundsOf(part: Draft): Bounds {
  const points = part.anchors.flatMap((anchor) => [
    anchor.at,
    ...(anchor.in ? [anchor.in] : []),
    ...(anchor.out ? [anchor.out] : []),
  ]);
  return {
    left: Math.min(...points.map(([x]) => x)),
    top: Math.min(...points.map(([, y]) => y)),
    right: Math.max(...points.map(([x]) => x)),
    bottom: Math.max(...points.map(([, y]) => y)),
  };
}

function inside(inner: Bounds, outer: Bounds): boolean {
  return (
    inner.left >= outer.left &&
    inner.top >= outer.top &&
    inner.right <= outer.right &&
    inner.bottom <= outer.bottom &&
    (inner.right - inner.left) * (inner.bottom - inner.top) <
      (outer.right - outer.left) * (outer.bottom - outer.top)
  );
}

/**
 * The parts of a path as shapes of their own, each with its holes, or each hole a shape
 * of its own too where `holes` says so; null for one part.
 */
export function pieces(d: string, holes = false): string[] | null {
  const parts = (parsePath(d) ?? []).filter((part) => part.anchors.length > 0);
  if (parts.length < 2) {
    return null;
  }
  if (holes) {
    return parts.map((part) => toPathData([part]));
  }
  const bounds = parts.map(boundsOf);
  // Each part's depth, and the part right around it: the smallest that holds it.
  const around = bounds.map((box, at) => {
    const holders = bounds
      .map((other, index) => ({ other, index }))
      .filter(({ other, index }) => index !== at && inside(box, other));
    const nearest = holders.sort(
      (one, two) =>
        (one.other.right - one.other.left) *
          (one.other.bottom - one.other.top) -
        (two.other.right - two.other.left) * (two.other.bottom - two.other.top),
    )[0];
    return { depth: holders.length, holder: nearest?.index ?? -1 };
  });
  const depthOf = (index: number) => (around[index] as { depth: number }).depth;
  return parts.flatMap((part, at) =>
    depthOf(at) % 2 === 0
      ? [
          toPathData([
            part,
            ...parts.filter(
              (_, index) =>
                (around[index] as { holder: number }).holder === at &&
                depthOf(index) % 2 === 1,
            ),
          ]),
        ]
      : [],
  );
}

/** Whether a selection has a path or a text of several parts to break apart. */
export function breakable(document: Document, ids: readonly Id[]): boolean {
  return ids.some((id) => {
    const object = document.objects[id];
    const d =
      object?.kind === "path" || object?.kind === "text" ? object.d : undefined;
    return d !== undefined && pieces(d) !== null;
  });
}

/**
 * The step that breaks the selected paths and texts apart, each piece in the place of
 * the object, and each hole a piece too where `holes` says so; null where none has
 * several parts. It also gives the ids of the pieces, which become the selection.
 */
export function breakApartEdit(
  document: Document,
  ids: readonly Id[],
  holes = false,
): { edit: Edit; ids: Id[] } | null {
  let running = document;
  const operations: Operation[] = [];
  const made: Id[] = [];
  let broken = 0;
  for (const id of stacked(document, ids)) {
    const object = document.objects[id] as DrawObject;
    const d =
      object.kind === "path" || object.kind === "text" ? object.d : undefined;
    const shapes = d === undefined ? null : pieces(d, holes);
    if (!shapes) {
      continue;
    }
    broken += 1;
    const layer = running.layers.find((each) =>
      each.objects.includes(id),
    ) as Document["layers"][number];
    const index = layer.objects.indexOf(id);
    const run = (operation: Operation) => {
      running = apply(running, operation).document;
      operations.push(operation);
    };
    run({ type: "remove-object", id });
    shapes.forEach((piece, at) => {
      const pieceId = newId(running, "path");
      run({
        type: "add-object",
        layer: layer.id,
        index: index + at,
        object: {
          id: pieceId,
          kind: "path",
          name: `${object.name} ${at + 1}`,
          transform: object.transform,
          style: object.style,
          process: object.process,
          ...(object.group ? { group: object.group } : {}),
          d: piece,
        },
      });
      made.push(pieceId);
    });
  }
  if (operations.length === 0) {
    return null;
  }
  return {
    edit: { label: `Break apart ${broken} object(s)`, operations },
    ids: made,
  };
}
