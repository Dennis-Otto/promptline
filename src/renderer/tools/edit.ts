/**
 * The commands of the menu Edit and of the context menu on the selection: duplicate,
 * copy and paste, the order of the objects in their layer, and select all, each as one
 * step of the history. As plain functions, so that the tests run them without a page.
 */
import {
  type Document,
  type DrawObject,
  type Id,
  type Layer,
  newId,
  processOf,
  topOpenLayer,
} from "../../shared/document/model.ts";
import { apply, type Operation } from "../../shared/document/operations.ts";
import { documentSvg } from "../../shared/document/svg.ts";
import type { ImportedShape } from "../../shared/document/svg-import.ts";
import { freeName } from "./groups.ts";
import { stillThere } from "./select.ts";
import type { Edit } from "./shapes.ts";

/** How far a duplicate or a pasted copy lies from its original, in mm, so that it shows. */
export const COPY_OFFSET = 5;

/** What copy keeps of an object: the object, and the layer that held it. */
export interface Copied {
  readonly object: DrawObject;
  readonly layer: Id;
}

function named(count: number, single: string): string {
  return count === 1 ? single : `${count} objects`;
}

function moved(object: DrawObject, dx: number, dy: number): DrawObject {
  const [a, b, c, d, e, f] = object.transform;
  return { ...object, transform: [a, b, c, d, e + dx, f + dy] };
}

/**
 * The step that adds copies of the objects, each on its layer where that is open and
 * on the top open layer otherwise, or all on the layer named, moved by dx, dy, each
 * with an id of its own; null
 * without objects or without an open layer. It also gives the ids of the copies, which
 * become the selection.
 */
export function copiesEdit(
  document: Document,
  copied: readonly Copied[],
  dx: number,
  dy: number,
  verb: string,
  into?: Id,
): { edit: Edit; ids: Id[] } | null {
  if (copied.length === 0 || !topOpenLayer(document)) {
    return null;
  }
  let working = document;
  const operations: Operation[] = [];
  const ids: Id[] = [];
  // A group whose every object is copied is copied as a group of its own, the numbers
  // of a box with it; the copies of some of a group, or of one that is gone, are loose.
  const groups = new Map<Id, Id | null>();
  const groupOf = (group: Id | null | undefined): Id | null => {
    if (!group) {
      return null;
    }
    const known = groups.get(group);
    if (known !== undefined) {
      return known;
    }
    const kept = working.groups?.[group];
    const members = Object.values(working.objects).filter(
      (each) => each.group === group,
    ).length;
    let made: Id | null = null;
    if (
      kept &&
      members === copied.filter((each) => each.object.group === group).length
    ) {
      made = newId(working, "group");
      const { id: _id, ...rest } = kept;
      const operation: Operation = {
        type: "add-group",
        group: {
          ...rest,
          id: made,
          name: freeName(working, kept.name.replace(/ \d+$/, "")),
        },
      };
      working = apply(working, operation).document;
      operations.push(operation);
    }
    groups.set(group, made);
    return made;
  };
  for (const { object: original, layer } of copied) {
    const { group: _group, ...loose } = original;
    const group = groupOf(original.group);
    const object: DrawObject = group ? { ...loose, group } : loose;
    // The layer of the original while it is open, else the top open one, which
    // exists, since the locks don't change here.
    const own = working.layers.find((each) => each.id === (into ?? layer));
    const target = own && !own.locked ? own : (topOpenLayer(working) as Layer);
    const id = newId(working, object.kind);
    const operation: Operation = {
      type: "add-object",
      object: { ...moved(object, dx, dy), id, name: id },
      layer: target.id,
      index: target.objects.length,
    };
    working = apply(working, operation).document;
    operations.push(operation);
    ids.push(id);
  }
  return {
    edit: {
      label: `${verb} ${named(copied.length, (copied[0] as Copied).object.name)}`,
      operations,
    },
    ids,
  };
}

/** What copy keeps of the selection, from the bottom up as the canvas stacks it. */
export function copyOf(document: Document, selection: readonly Id[]): Copied[] {
  const chosen = new Set(stillThere(document, selection));
  return document.layers.flatMap((layer) =>
    layer.objects
      .filter((id) => chosen.has(id))
      .map((id) => ({
        object: document.objects[id] as DrawObject,
        layer: layer.id,
      })),
  );
}

/** The step that duplicates the selection, a little beside it. */
export function duplicateEdit(
  document: Document,
  selection: readonly Id[],
  offset = COPY_OFFSET,
): { edit: Edit; ids: Id[] } | null {
  return copiesEdit(
    document,
    copyOf(document, selection),
    offset,
    offset,
    "Duplicate",
  );
}

/** The step that pastes what copy kept, a little beside where it was. */
export function pasteEdit(
  document: Document,
  copied: readonly Copied[],
  offset = COPY_OFFSET,
): { edit: Edit; ids: Id[] } | null {
  return copiesEdit(document, copied, offset, offset, "Paste");
}

export type Arrangement = "front" | "forward" | "backward" | "back";

const ARRANGED: Record<Arrangement, string> = {
  front: "Bring {} to the front",
  forward: "Bring {} forward",
  backward: "Send {} backward",
  back: "Send {} to the back",
};

/** The order of a layer from the bottom up after an arrangement of its chosen objects. */
export function arranged(
  order: readonly Id[],
  chosen: ReadonlySet<Id>,
  how: Arrangement,
): Id[] {
  const picked = order.filter((id) => chosen.has(id));
  const rest = order.filter((id) => !chosen.has(id));
  if (how === "front") {
    return [...rest, ...picked];
  }
  if (how === "back") {
    return [...picked, ...rest];
  }
  // One step: each chosen object swaps with the next one that isn't chosen.
  const result = [...order];
  const up = how === "forward";
  const indices = result.map((_, index) => index);
  for (const index of up ? indices.reverse() : indices) {
    const next = up ? index + 1 : index - 1;
    const id = result[index] as Id;
    const other = result[next];
    if (chosen.has(id) && other !== undefined && !chosen.has(other)) {
      result[index] = other;
      result[next] = id;
    }
  }
  return result;
}

/** The step that arranges the selection within each of its layers; null when nothing moves. */
export function arrangeEdit(
  document: Document,
  selection: readonly Id[],
  how: Arrangement,
): Edit | null {
  const ids = stillThere(document, selection);
  const chosen = new Set(ids);
  const operations: Operation[] = [];
  for (const layer of document.layers) {
    const order = arranged(layer.objects, chosen, how);
    if (order.some((id, index) => id !== layer.objects[index])) {
      order.forEach((id, index) => {
        operations.push({ type: "move-object", id, layer: layer.id, index });
      });
    }
  }
  if (operations.length === 0) {
    return null;
  }
  const first = document.objects[ids[0] as Id] as DrawObject;
  return {
    label: ARRANGED[how].replace("{}", named(ids.length, first.name)),
    operations,
  };
}

/** Every object that a click could select: on the layers that are visible and not locked. */
export function selectAll(document: Document): Id[] {
  return document.layers
    .filter((layer) => layer.visible && !layer.locked)
    .flatMap((layer) =>
      layer.objects.filter((id) => !document.objects[id]?.locked),
    );
}

/** What Select Same compares: the colours of fill and stroke, or the process. */
export type Sameness = "color" | "process";

/**
 * The objects that a click could select which match the first of the selection: in
 * the colours of its fill, its gradient and its stroke, or in what the machine does
 * with it; the selection as it is without one.
 */
export function selectSame(
  document: Document,
  selection: readonly Id[],
  by: Sameness,
): Id[] {
  const first = stillThere(document, selection)[0];
  if (first === undefined) {
    return [...selection];
  }
  const key = (id: Id) => {
    const style = (document.objects[id] as DrawObject).style;
    return by === "color"
      ? JSON.stringify([style.fill, style.gradient ?? null, style.stroke])
      : processOf(document, id);
  };
  const wanted = key(first);
  return selectAll(document).filter((id) => key(id) === wanted);
}

/** The look and the process of an object, which Copy Style takes and Paste Style gives. */
export interface CopiedStyle {
  readonly style: DrawObject["style"];
  readonly process: DrawObject["process"];
}

/** The style of the first of the selection, or null without one. */
export function copiedStyle(
  document: Document,
  selection: readonly Id[],
): CopiedStyle | null {
  const first = stillThere(document, selection)[0];
  const object = first === undefined ? undefined : document.objects[first];
  return object ? { style: object.style, process: object.process } : null;
}

/**
 * The step that gives the selection a copied style: the fill, the gradient, the stroke
 * and its width, and the process; a picture takes the process alone. Null where
 * nothing changes.
 */
export function pasteStyleEdit(
  document: Document,
  selection: readonly Id[],
  copied: CopiedStyle,
): Edit | null {
  const operations: Operation[] = stillThere(document, selection).flatMap(
    (id) => {
      const object = document.objects[id] as DrawObject;
      const patch = {
        ...(object.kind === "image" ? {} : { style: copied.style }),
        process: copied.process,
      };
      const same =
        JSON.stringify([
          object.kind === "image" ? null : object.style,
          object.process,
        ]) ===
        JSON.stringify([
          object.kind === "image" ? null : copied.style,
          copied.process,
        ]);
      return same ? [] : [{ type: "update-object", id, patch } as Operation];
    },
  );
  return operations.length === 0
    ? null
    : {
        label: `Paste the style onto ${operations.length} object(s)`,
        operations,
      };
}

/** The selection as SVG, as other drawing programs paste it, in mm on its artboard. */
export function clipboardSvg(
  document: Document,
  selection: readonly Id[],
): string {
  const chosen = new Set(stillThere(document, selection));
  return documentSvg({
    ...document,
    layers: document.layers
      .map((layer) => ({
        ...layer,
        objects: layer.objects.filter((id) => chosen.has(id)),
      }))
      .filter((layer) => layer.objects.length > 0),
  }).svg;
}

/**
 * The step that pastes what another program copied onto the top open layer: shapes
 * where they lay in it, or a picture at the corner of the artboard; null without an
 * open layer or anything to paste. It also gives the ids, which become the selection.
 */
export function pastedEdit(
  document: Document,
  pasted: {
    readonly shapes: readonly ImportedShape[];
    readonly picture?: {
      readonly src: string;
      readonly width: number;
      readonly height: number;
    } | null;
  },
): { edit: Edit; ids: Id[] } | null {
  const layer = topOpenLayer(document);
  const objects: Omit<DrawObject, "id">[] = pasted.picture
    ? [
        {
          kind: "image",
          name: "Picture",
          transform: [1, 0, 0, 1, 0, 0],
          style: { fill: null, stroke: null, strokeWidth: 0 },
          process: null,
          ...pasted.picture,
        },
      ]
    : pasted.shapes.map((shape) => ({ ...shape, process: null }));
  if (!layer || objects.length === 0) {
    return null;
  }
  let working = document;
  const operations: Operation[] = [];
  const ids: Id[] = [];
  for (const object of objects) {
    const id = newId(working, object.kind);
    const operation: Operation = {
      type: "add-object",
      object: { ...object, id } as DrawObject,
      layer: layer.id,
      index: layer.objects.length + ids.length,
    };
    working = apply(working, operation).document;
    operations.push(operation);
    ids.push(id);
  }
  return {
    edit: {
      label: `Paste ${named(ids.length, (objects[0] as { name: string }).name)}`,
      operations,
    },
    ids,
  };
}
