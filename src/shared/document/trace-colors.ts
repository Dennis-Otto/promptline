/**
 * A picture traced in colours, as a color cutter takes it and as each colour is engraved
 * on a layer of its own: each colour but the paper as the outlines of its shapes, and
 * the step that puts them above the picture. Plain functions on pixels in RGBA, so that
 * the tests run them without a page.
 */

import {
  paperOf,
  quantized,
  type Rgb,
  withoutSoftEdges,
} from "./color-areas.ts";
import {
  type Document,
  type DrawObject,
  type Id,
  type Matrix,
  newId,
} from "./model.ts";
import type { Operation } from "./operations.ts";
import {
  leastTurning,
  loopsOf,
  type PixelSize,
  placeOf,
  turning,
} from "./trace.ts";
import { outlinePath, toleranceOf } from "./vectorize.ts";

/** The fewest and the most colours that a picture is traced in. */
export const MIN_TRACE_COLORS = 2;
export const MAX_TRACE_COLORS = 16;

/** A colour as #rrggbb. */
function hex([r, g, b]: Rgb): string {
  return `#${[r, g, b].map((value) => value.toString(16).padStart(2, "0")).join("")}`;
}

/**
 * A picture traced in colours: its pixels in at most a count of colours, each colour
 * but the paper, as paperOf finds it, as the outlines of its shapes with their holes,
 * the soft edges between two shapes given to them and specks left out; the colour of the
 * most pixels first, so that the drawings lie as the picture does. Path data in mm on
 * the artboard, with the colour of each.
 */
export function traceColors(
  rgba: Uint8Array,
  size: PixelSize,
  transform: Matrix,
  options: {
    /** At most so many colours, the paper among them. */
    readonly count: number;
    /** How many of the pixels make one of the picture, 1 unless given. */
    readonly pixel?: number;
    /** An area in mm² below which a shape or a hole is a speck and goes; 0 unless given. */
    readonly speck?: number;
  },
): { color: string; d: string }[] {
  const { width, height } = size;
  const { count, pixel = 1, speck = 0 } = options;
  const areas = quantized(rgba, width, height, count);
  const paper = paperOf(areas, width, height);
  const labels = withoutSoftEdges(areas, rgba, width, height, pixel);
  const pixels = areas.palette.map(() => 0);
  for (const label of labels) {
    if (label >= 0) {
      pixels[label] = (pixels[label] as number) + 1;
    }
  }
  const least = leastTurning(size, transform, speck);
  const place = placeOf(size, transform);
  return areas.palette
    .map((color, label) => ({ color, label, pixels: pixels[label] as number }))
    .filter(({ label }) => !paper.has(label))
    .sort((a, b) => b.pixels - a.pixels)
    .flatMap(({ color, label }) => {
      const mask = new Uint8Array(labels.length);
      for (let at = 0; at < labels.length; at += 1) {
        mask[at] = labels[at] === label ? 1 : 0;
      }
      const loops = loopsOf(mask, width, height).filter(
        (loop) => Math.abs(turning(loop)) >= least,
      );
      return loops.length === 0
        ? []
        : [
            {
              color: hex(color),
              d: outlinePath(loops, toleranceOf("fine", pixel), pixel, place),
            },
          ];
    });
}

/**
 * The step that puts the drawings traced in colours from a picture right above it,
 * each filled in its colour without a stroke, in the process of its layer; null where
 * the picture is gone or nothing was traced. It also gives the ids of the drawings,
 * which become the selection. The picture stays below them, unless `keep` is false.
 */
export function colorTracedEdit(
  document: Document,
  pictureId: Id,
  drawings: readonly { color: string; d: string }[],
  name: string,
  keep = true,
): { label: string; operations: Operation[]; ids: Id[] } | null {
  const picture = document.objects[pictureId];
  const layer = document.layers.find((each) =>
    each.objects.includes(pictureId),
  );
  if (picture?.kind !== "image" || !layer || drawings.length === 0) {
    return null;
  }
  const ids: Id[] = [];
  // The ids taken: those of the document, by the record itself rather than a copy of
  // its 10,000 objects for each colour, and those of the step so far.
  const taken = Object.create(document.objects) as Record<Id, DrawObject>;
  const named = { ...document, objects: taken };
  const operations = drawings.map(({ color, d }, at): Operation => {
    // Each id new beside those taken before it in the same step.
    const id = newId(named, "path");
    taken[id] = picture;
    ids.push(id);
    return {
      type: "add-object",
      layer: layer.id,
      index: layer.objects.indexOf(pictureId) + 1 + at,
      object: {
        id,
        kind: "path",
        name: `${name} ${color}`,
        transform: [1, 0, 0, 1, 0, 0],
        style: { fill: color, stroke: null, strokeWidth: 0 },
        process: null,
        ...(picture.group ? { group: picture.group } : {}),
        d,
      },
    };
  });
  return {
    label: `Trace ${picture.name} in colours`,
    operations: keep
      ? operations
      : [...operations, { type: "remove-object", id: pictureId }],
    ids,
  };
}
