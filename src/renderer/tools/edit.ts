/**
 * The commands of the menu Edit and of the context menu on the selection: duplicate,
 * copy and paste, the order of the objects in their layer, and select all, each as one
 * step of the history. Those that the agent runs too are in
 * src/shared/document/copies.ts. As plain functions, so that the tests run them
 * without a page.
 */

import type { Pasted } from "../../main/clipboard.ts";
import { named, stillThere } from "../../shared/document/copies.ts";
import {
  type Document,
  type DrawObject,
  type Id,
  topOpenLayer,
} from "../../shared/document/model.ts";
import { newIds } from "../../shared/document/new-ids.ts";
import { applyAll, type Operation } from "../../shared/document/operations.ts";
import { documentSvg } from "../../shared/document/svg.ts";
import type { ImportedShape } from "../../shared/document/svg-import.ts";
import type { Edit } from "./shapes.ts";

export {
  type Arrangement,
  arranged,
  arrangeEdit,
  COPY_OFFSET,
  type Copied,
  copiesEdit,
  copyOf,
  duplicateEdit,
  pasteEdit,
  type Sameness,
  selectAll,
  selectSame,
} from "../../shared/document/copies.ts";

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

/** What tells one content of the clipboard from another; null for nothing that pastes. */
export function clipboardMark(held: Pasted): string | null {
  return (
    held.svg ??
    held.picture?.src ??
    (held.pdf ? "pdf" : held.files.length > 0 ? held.files.join("\n") : null)
  );
}

/**
 * What a paste puts in: files, before what a file manager puts beside them, such as
 * their icon, a PDF, the SVG or the picture that another program copied since, or what Promptline copied itself, as where the clipboard still holds what it
 * held then, by the mark of that: Promptline's own SVG, or what a copy too large for
 * the clipboard left there.
 */
export function pasteSource(
  held: Pasted,
  own: string | null,
): "files" | "pdf" | "svg" | "picture" | "own" {
  if (clipboardMark(held) === own) {
    return "own";
  }
  if (held.files.length > 0) {
    return "files";
  }
  return held.pdf ? "pdf" : held.svg ? "svg" : held.picture ? "picture" : "own";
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
  const { picture } = pasted;
  // No larger than the artboard.
  const shrink = picture
    ? Math.min(
        1,
        document.artboard.width / picture.width,
        document.artboard.height / picture.height,
      )
    : 1;
  const mm = (value: number) => Math.round(value * shrink * 100) / 100;
  const objects: Omit<DrawObject, "id">[] = picture
    ? [
        {
          kind: "image",
          name: "Picture",
          transform: [1, 0, 0, 1, 0, 0],
          style: { fill: null, stroke: null, strokeWidth: 0 },
          process: null,
          ...picture,
          ...{ width: mm(picture.width), height: mm(picture.height) },
        },
      ]
    : pasted.shapes.map((shape) => ({ ...shape, process: null }));
  if (!layer || objects.length === 0) {
    return null;
  }
  // The ids as each would be new after the ones before it, without a drawing of its own
  // for each: thousands of shapes kept the window still for seconds.
  const { next: fresh } = newIds(document);
  const ids = objects.map(({ kind }) => fresh(kind));
  const operations = objects.map(
    (object, at): Operation => ({
      type: "add-object",
      object: { ...object, id: ids[at] } as DrawObject,
      layer: layer.id,
      index: layer.objects.length + at,
    }),
  );
  // A shape that the drawing doesn't take is refused before it goes.
  applyAll(document, operations);
  return {
    edit: {
      label: `Paste ${named(ids.length, (objects[0] as { name: string }).name)}`,
      operations,
    },
    ids,
  };
}
