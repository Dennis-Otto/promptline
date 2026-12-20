/**
 * The kerf of the laser, made up for in the export: a cut burns away a width of the
 * material, half of it on each side of its line, so that a part comes out smaller and a
 * hole larger by the kerf. Where a layer names its kerf, each closed outline that it
 * cuts moves half the kerf outwards, its holes half the kerf inwards, as the offset of
 * its area does. The document keeps its sizes; only the copy for the file changes.
 * Open lines, and what the layer scores or engraves, stay as they are, and so do the
 * panels of a box and the parts of a hinge, a latch or a lock with a kerf of their own,
 * and the pockets and inserts of an inlay, which make up for the kerf in their own
 * outlines, not to do it twice.
 */
import type { Document, DrawObject } from "../../shared/document/model.ts";
import type { Operation } from "../../shared/document/operations.ts";
import { parsePath } from "../../shared/document/path-data.ts";
import type { Geometry } from "./boolean.ts";

const IDENTITY = [1, 0, 0, 1, 0, 0] as const;

/** Whether an object is closed all round: a shape or a text, or a path of closed parts only. */
function closed(object: DrawObject): boolean {
  if (object.kind !== "path") {
    return object.kind !== "image";
  }
  const parts = parsePath(object.d);
  return !!parts && parts.length > 0 && parts.every((part) => part.closed);
}

/**
 * The step that makes up for the kerf in a copy of the document for the export: each
 * closed outline that a layer with a kerf cuts as a path half the kerf further out, in
 * its place; null where nothing changes.
 */
export function kerfEdit(
  document: Document,
  geometry: Geometry,
): { label: string; operations: Operation[] } | null {
  const operations: Operation[] = [];
  for (const layer of document.layers) {
    const kerf = layer.kerf ?? 0;
    layer.objects.forEach((id, index) => {
      const object = document.objects[id] as DrawObject;
      const group = object.group ? document.groups?.[object.group] : undefined;
      if (
        !(kerf > 0 && (object.process ?? layer.process) === "cut") ||
        (group?.box?.kerf ?? group?.mechanism?.kerf ?? 0) > 0 ||
        group?.inlay
      ) {
        return;
      }
      const outline = closed(object) ? geometry.outline(object) : null;
      const d = outline === null ? null : geometry.offset(outline, kerf / 2);
      if (d === null) {
        return;
      }
      operations.push(
        { type: "remove-object", id },
        {
          type: "add-object",
          layer: layer.id,
          index,
          object: {
            id,
            kind: "path",
            name: object.name,
            transform: IDENTITY,
            style: {
              fill: null,
              stroke: object.style.stroke ?? "#000000",
              strokeWidth: object.style.stroke ? object.style.strokeWidth : 0.1,
            },
            process: object.process,
            ...(object.group ? { group: object.group } : {}),
            d,
          },
        },
      );
    });
  }
  return operations.length > 0
    ? { label: "Make up for the kerf", operations }
    : null;
}
