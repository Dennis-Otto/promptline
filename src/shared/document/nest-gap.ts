/**
 * How near to each other a nesting may lay parts: each cut runs beside its part, moved
 * out by half of the kerf that the export makes up for, and burns that far on again, so
 * it takes a kerf of the material beside each part. Parts nearer than two kerfs would cut
 * into each other. Plain functions, so that the window, the chat and the worker of the
 * nesting keep the same.
 */
import type { Document, Id } from "./model.ts";

/** The least gap between the parts in mm, from the widest kerf of their layers to cut; 0 where none has one. */
export function leastGap(document: Document, ids: Iterable<Id>): number {
  const parts = new Set(ids);
  const kerf = document.layers.reduce(
    (widest, layer) =>
      layer.process === "cut" &&
      (layer.kerf ?? 0) > widest &&
      layer.objects.some((id) => parts.has(id))
        ? (layer.kerf as number)
        : widest,
    0,
  );
  return Math.round(2 * kerf * 1000) / 1000;
}
