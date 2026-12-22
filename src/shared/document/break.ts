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
  layerHolding,
  stacked,
} from "./model.ts";
import { newIds } from "./new-ids.ts";
import type { Operation } from "./operations.ts";
import { type Draft, parsePath, toPathData } from "./path-data.ts";
import { partOf, type Subpath, subpathsOf } from "./subpaths.ts";

/** A step of the history, as the window and the chat commit it. */
interface Edit {
  readonly label: string;
  readonly operations: Operation[];
}

/** Whether a part is a hole of the one right around it, not a shape of its own. */
const isHole = (part: Subpath) => part.depth % 2 === 1;

/**
 * The parts of a path or a text as shapes of their own, as path data, each with its
 * holes, or each hole a shape of its own too where `holes` says so; null for an object
 * that is one shape as it is.
 */
export function pieces(object: DrawObject, holes = false): string[] | null {
  const parts = subpathsOf(object) ?? [];
  const shapes = holes ? parts : parts.filter((part) => !isHole(part));
  if (shapes.length < 2) {
    return null;
  }
  // The data reads, as its parts were read from it.
  const drafts = parsePath((object as { d: string }).d) as Draft[];
  // The holes of each shape by the place of the part around them.
  const inside = new Map<number, Draft[]>();
  for (const part of holes ? [] : parts.filter(isHole)) {
    const around = inside.get(part.holder);
    const draft = drafts[part.index] as Draft;
    if (around) {
      around.push(draft);
    } else {
      inside.set(part.holder, [draft]);
    }
  }
  return shapes.map(({ index }) =>
    toPathData([drafts[index] as Draft, ...(inside.get(index) ?? [])]),
  );
}

/**
 * Whether a selection has a path or a text of several shapes to break apart: by the
 * parts that subpaths.ts keeps of each object, as every right click asks.
 */
export function breakable(document: Document, ids: readonly Id[]): boolean {
  return ids.some((id) => {
    const object = document.objects[id];
    const parts = object ? (subpathsOf(object) ?? []) : [];
    return parts.filter((part) => !isHole(part)).length > 1;
  });
}

/**
 * The step that breaks the selected paths and texts apart, each piece in the place of
 * the object, and each hole a piece too where `holes` says so; null where none has
 * several shapes. It also gives the ids of the pieces, which become the selection.
 */
export function breakApartEdit(
  document: Document,
  ids: readonly Id[],
  holes = false,
): { edit: Edit; ids: Id[] } | null {
  const fresh = newIds(document);
  const operations: Operation[] = [];
  const made: Id[] = [];
  let broken = 0;
  // How many objects more each layer holds than it did, below the next object there.
  const grown = new Map<Id, number>();
  for (const id of stacked(document, ids)) {
    const object = document.objects[id] as DrawObject;
    const shapes = pieces(object, holes);
    if (!shapes) {
      continue;
    }
    broken += 1;
    const layer = layerHolding(document, id);
    const more = grown.get(layer.id) ?? 0;
    const index = layer.objects.indexOf(id) + more;
    grown.set(layer.id, more + shapes.length - 1);
    operations.push({ type: "remove-object", id });
    fresh.free(id);
    shapes.forEach((piece, at) => {
      const pieceId = fresh.next("path");
      operations.push({
        type: "add-object",
        layer: layer.id,
        index: index + at,
        object: {
          ...partOf(object, piece),
          id: pieceId,
          name: `${object.name} ${at + 1}`,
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
