/**
 * What is engraved on the back of a clear sheet and read through it has to be mirrored,
 * which one easily sees only on the finished piece. Whether a sheet is clear, and which
 * side is engraved, no drawing says, so this only finds where the question is worth a
 * word; nothing is mirrored by itself.
 */
import { mayBeClear } from "./clear-material.ts";
import { isRotary } from "./cup.ts";
import type { Document, Id, Process } from "./model.ts";

/** The work that writes letters onto a sheet rather than cutting them out. */
const WRITES: ReadonlySet<Process> = new Set<Process>([
  "engrave-vector",
  "engrave-raster",
  "score",
]);

/**
 * Whether the texts of a drawing, or those of a selection, may have to be mirrored: some
 * are engraved the right way round on a flat sheet that may be clear. Not round a cup,
 * whose outside is engraved, nor inside a crystal.
 */
export function mayNeedMirror(
  document: Document,
  selection: readonly Id[] = [],
): boolean {
  const { artboard, material, layers, objects } = document;
  if (
    !mayBeClear(material?.name) ||
    artboard.cup ||
    artboard.crystal ||
    isRotary(artboard.machine)
  ) {
    return false;
  }
  const chosen = new Set(selection);
  return layers.some(
    (layer) =>
      layer.visible &&
      layer.objects.some((id) => {
        const object = objects[id];
        if (object?.kind !== "text" || object.helper) {
          return false;
        }
        const [a, b, c, d] = object.transform;
        return (
          (chosen.size === 0 || chosen.has(id)) &&
          WRITES.has(object.process ?? layer.process) &&
          a * d - b * c > 0
        );
      }),
  );
}
