/**
 * What lies on the bed, in the words of an answer, and the laser that sees it.
 */

import {
  BED_SHOWN,
  type Point as BedPoint,
  type BedShape,
  bedFound,
  unsurePieces,
  zoneArea,
} from "../../shared/document/bed.ts";
import { freeHolders } from "../../shared/document/bed-shapes.ts";
import { X1_ROTARY } from "../../shared/document/cup.ts";
import {
  bedPlate,
  canvasBed,
  type Document,
  DocumentError,
} from "../../shared/document/model.ts";
import { leastBox } from "../../shared/document/region.ts";
import { simplified } from "../../shared/document/trace.ts";
import { tenth } from "./tool-help.ts";
import type { BedLaser, Workspace } from "./workspace.ts";

/** The X1 of the workspace, paired; a DocumentError says what is missing. */
export function pairedLaser(workspace: Workspace): BedLaser {
  if (!workspace.laser) {
    throw new DocumentError(
      "This takes the window of Promptline, which links to the X1.",
    );
  }
  if (!workspace.laser.status().paired) {
    throw new DocumentError(
      "No X1 is paired yet: the user pairs it in the window, by the button X1 of the toolbar.",
    );
  }
  return workspace.laser;
}

/**
 * The X1 of the workspace for a picture or a measurement of its bed; a DocumentError says
 * what is missing, also where the artboard is the surface of a cup, under which nothing of
 * the flat bed lies.
 */
export function bedLaser(workspace: Workspace): BedLaser {
  if (workspace.history.document.artboard.machine === X1_ROTARY) {
    throw new DocumentError(
      "The artboard is the surface of a cup unrolled, so no photo and no height of the flat bed fits under it: xTool Studio measures the cup on the RA3 itself. set_artboard with the machine x1 makes it the bed.",
    );
  }
  return pairedLaser(workspace);
}

/** An outline of the bed as a short view: its number from 1, box and area in mm, and outline to 0.5 mm. */
function shapeSummary(shape: BedShape, index: number) {
  const outline = shape[0] as BedPoint[];
  const xs = outline.map(([x]) => x);
  const ys = outline.map(([, y]) => y);
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  return {
    number: index + 1,
    box: {
      x: tenth(left),
      y: tenth(top),
      width: tenth(Math.max(...xs) - left),
      height: tenth(Math.max(...ys) - top),
    },
    area: Math.round(zoneArea(shape)),
    holes: shape.length - 1,
    outline: simplified([...outline, outline[0] as BedPoint], 0.5)
      .slice(0, -1)
      .map(([x, y]) => [tenth(x), tenth(y)]),
  };
}

/**
 * The bed of a document as a short view: its photo, whether the canvas shows it and
 * what was found on it, as the toggles of the status bar, and whether the project
 * keeps it, its zone, the pieces of material found on the photo, and the holders,
 * each whether an area kept free covers it.
 */
export function bedSummary(
  workspace: Workspace,
  document: Document = workspace.history.document,
) {
  // In mm on the canvas, as the objects are, under the plate that the photo lies under.
  const bed = canvasBed(document);
  const photo = bed?.photo;
  const open = freeHolders(document);
  const view = workspace.bedView?.get() ?? BED_SHOWN;
  return {
    photo: photo
      ? {
          camera: photo.camera,
          taken: photo.taken,
          thickness: photo.thickness,
          x: photo.x,
          y: photo.y,
          width: photo.width,
          height: photo.height,
        }
      : null,
    // What the canvas shows, as the toggles of the status bar: only what there is.
    shown: photo !== undefined && view.photo,
    found: bedFound(bed) && view.found,
    kept: bed?.kept ?? false,
    plate: bedPlate(document) + 1,
    // Straight within half a mm, as the pieces: the steps of the pixels of a zone found
    // on a photo made its outlines 56 kB of an answer.
    zone: bed?.zone
      ? {
          area: Math.round(zoneArea(bed.zone)),
          // Set by hand, as the user said where the material lies: the next photo keeps it.
          ...(bed.zoneBy ? { byHand: true } : {}),
          outlines: bed.zone.map((loop) =>
            simplified([...loop, loop[0] as BedPoint], 0.5)
              .slice(0, -1)
              .map(([x, y]) => [tenth(x), tenth(y)]),
          ),
        }
      : null,
    // Each piece also with the angle that it lies at, which place_on_material turns by.
    pieces: (bed?.pieces ?? []).map((piece, index) => ({
      ...shapeSummary(piece, index),
      // Only where the photo guesses a stretch of its edge, as capture_bed said.
      ...(bed && unsurePieces(bed).has(index) ? { sure: false } : {}),
      angle: tenth(leastBox(piece[0] as BedPoint[]).angle),
    })),
    holders: (bed?.holders ?? []).map((holder, index) => ({
      ...shapeSummary(holder, index),
      keptFree: !open.includes(index + 1),
    })),
  };
}
