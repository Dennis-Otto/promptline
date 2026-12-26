/**
 * The steps that a button makes of a picture: cropped, cut out, without its background,
 * as lines.
 */

import type { SamPart } from "../../../shared/crystal/segment.ts";
import {
  BACKGROUND_TOLERANCE,
  type BackgroundMethod,
} from "../../../shared/document/background.ts";
import { bleedEdit, bleeds } from "../../../shared/document/bleed.ts";
import { clipEdit } from "../../../shared/document/clip.ts";
import { frameMatters } from "../../../shared/document/frame-matters.ts";
import {
  backgroundEdit,
  type CropArea,
  cropArea,
  cropEdit,
  linesEdit,
  objectEdit,
} from "../../../shared/document/image.ts";
import type { Document, Picture } from "../../../shared/document/model.ts";
import type { ObjectPatch } from "../../../shared/document/operations.ts";
import type { GeometryRequest } from "../../../shared/geometry-request.ts";
import {
  cutterFileOf,
  maskOf,
  samFilesOf,
  segmentOf,
  type WorkerLike,
} from "../../image3d.ts";
import { drawnBy, lineDrawingOf, linesFileOf } from "../../line-drawing.ts";
import { segmentedBy } from "../../segment.ts";
import { MOVED_TRIES } from "../../slider-steps.ts";
import { clearedBy } from "../../subject.ts";
import type { Edit } from "../../tools/shapes.ts";
import { showDepthLook } from "../depth/index.ts";
import { canvas } from "../elements/index.ts";
import { pictureJobs } from "../kit/index.ts";
import { machineLines } from "../paths/index.ts";
import { cropping, current, currentTab, putCropping } from "../state/index.ts";
import { commit, repaint } from "../view/index.ts";

export function setCropping(id: string | null) {
  putCropping(id);
  if (id) {
    canvas.dataset.cropping = id;
  } else {
    delete canvas.dataset.cropping;
  }
  repaint();
}

/**
 * A step of a picture of the window whose pixels a worker works on, off the page: made
 * from the drawing as it is now, and taken where the picture is still as it was once
 * the work is done; of one that was moved or changed meanwhile, made again from the
 * picture as it is then. `made` hears of it before, `none` where nothing came of it. The
 * step once taken, null where none was, or where the picture or its tab went.
 */
export async function pictureStep<Made extends Edit>(
  id: string,
  make: (shown: Document, picture: Picture) => Promise<Made | null>,
  made: (step: Made) => void,
  none: () => void,
): Promise<Made | null> {
  const tab = currentTab;
  for (let tries = 1; ; tries += 1) {
    const shown = current;
    const picture = shown?.objects[id];
    const step =
      shown && picture?.kind === "image" ? await make(shown, picture) : null;
    const now = currentTab === tab ? current?.objects[id] : undefined;
    if (!now) {
      return null;
    }
    if (!step) {
      none();
      return null;
    }
    if (now === picture) {
      made(step);
      await commit(step);
      return step;
    }
    if (tries === MOVED_TRIES) {
      return null;
    }
  }
}

/** The step of a picture alone; null where a model said why there is none, as the bar above the canvas shows. */
export function stepOf(
  made: Edit | { readonly unavailable: string } | null,
): Edit | null {
  return made && "unavailable" in made ? null : made;
}

/** The step that cuts a picture to a part in its own mm, engraved again where it was engraved, off the page; null where CanvasKit can't. */
export async function cropStep(
  shown: Document,
  id: string,
  area: CropArea,
): Promise<Edit | null> {
  const picture = shown.objects[id];
  // An engraved picture is engraved again from its part as it came.
  const cropped =
    picture?.kind === "image"
      ? await pictureJobs({
          kind: "crop",
          picture,
          area,
          lines: machineLines(shown),
        })
      : null;
  return cropped
    ? cropEdit(shown, id, area, cropped.src, cropped.engraved)
    : null;
}

/**
 * The step that makes the background of a picture clear, as the method says: a plain
 * one from the edges inwards, the subject of any other cut out by ISNet in a worker of
 * its own, as one black silhouette on white where asked; made larger first where
 * asked, engraved again where it was engraved, off the page. Why not where ISNet didn't
 * come or found nothing; null where there is no plain background or CanvasKit can't.
 */
export async function backgroundStep(
  shown: Document,
  id: string,
  tolerance: number,
  upscale: number,
  method: BackgroundMethod = "auto",
  silhouette = false,
): Promise<Edit | { readonly unavailable: string } | null> {
  const picture = shown.objects[id];
  if (picture?.kind !== "image") {
    return null;
  }
  const lines = machineLines(shown);
  // Where its frame means nothing, the picture is what it shows: the clear rim goes.
  const trim = !frameMatters(shown, picture);
  const cleared = await clearedBy(silhouette ? "subject" : method, {
    kept: () => pictureJobs({ kind: "kept", picture, silhouette, lines, trim }),
    plain: () =>
      pictureJobs({
        kind: "background",
        picture,
        tolerance,
        upscale,
        lines,
        trim,
      }),
    mask: () =>
      maskOf(picture.original ?? picture.src, {
        worker: () => new Worker("image3d-worker.js") as unknown as WorkerLike,
        cutter: async () => cutterFileOf(await window.app.image3dCutter()),
        cutting: (gpu) => showDepthLook({ kind: "cutout", gpu }),
      }),
    subject: (mask) =>
      pictureJobs({
        kind: "background",
        picture,
        tolerance,
        upscale,
        lines,
        mask,
        silhouette,
        trim,
      }),
    shown: showDepthLook,
  });
  if (cleared && "why" in cleared) {
    return { unavailable: cleared.why };
  }
  if (cleared && "kept" in cleared) {
    // Clear already, as SAM or ISNet left it: nothing to change, and no step.
    return {
      label: `Remove the background of ${picture.name}`,
      operations: [],
    };
  }
  if (!cleared) {
    return null;
  }
  const { src, engraved, area } = cleared.made;
  return backgroundEdit(shown, id, src, engraved, area);
}

/**
 * The step that cuts out the object at a point of a picture here by SAM, the rest made
 * clear, engraved again where it was engraved; why not where it can't.
 */
export async function objectStep(
  shown: Document,
  id: string,
  point: readonly [number, number],
  part: SamPart,
): Promise<Edit | { readonly unavailable: string } | null> {
  const picture = shown.objects[id];
  if (picture?.kind !== "image") {
    return null;
  }
  const lines = machineLines(shown);
  const cut = await segmentedBy({
    mask: () =>
      segmentOf(picture.original ?? picture.src, point, part, {
        worker: () => new Worker("image3d-worker.js") as unknown as WorkerLike,
        files: async () => samFilesOf(await window.app.samModel()),
        cutting: (gpu) => showDepthLook({ kind: "segment", gpu }),
      }),
    cut: (mask) =>
      pictureJobs({
        kind: "background",
        picture,
        tolerance: BACKGROUND_TOLERANCE,
        upscale: 1,
        lines,
        mask,
        trim: !frameMatters(shown, picture),
      }),
    shown: showDepthLook,
  });
  if ("why" in cut) {
    return { unavailable: cut.why };
  }
  const { src, engraved, area } = cut.made;
  return objectEdit(shown, id, src, engraved, area);
}

/**
 * The step that puts a picture's line drawing in its place, drawn here by the model of
 * line drawings and engraved again where it was engraved; why not where it can't.
 */
export async function linesStep(
  shown: Document,
  id: string,
): Promise<Edit | { readonly unavailable: string } | null> {
  const picture = shown.objects[id];
  if (picture?.kind !== "image") {
    return null;
  }
  const drawn = await drawnBy({
    lines: () =>
      lineDrawingOf(picture.original ?? picture.src, {
        worker: () => new Worker("image3d-worker.js") as unknown as WorkerLike,
        model: async () => linesFileOf(await window.app.linesModel()),
        drawing: (gpu) => showDepthLook({ kind: "lines", gpu }),
      }),
    made: (pixels) =>
      pictureJobs({
        kind: "drawn",
        picture,
        pixels,
        lines: machineLines(shown),
      }),
    shown: showDepthLook,
  });
  return "why" in drawn
    ? { unavailable: drawn.why }
    : linesEdit(shown, id, drawn.made.src, drawn.made.engraved);
}

/**
 * The step that lets the printed pictures of a sticker bleed: their edge pixels carried
 * outward by the reach in mm, beyond what each shows, on pictures grown by as much;
 * null where none takes a bleed, or CanvasKit can't read one.
 */
export async function bleedStep(
  shown: Document,
  ids: readonly string[],
  reach: number,
): Promise<Edit | null> {
  const patches = new Map<string, ObjectPatch>();
  for (const id of ids) {
    const picture = shown.objects[id];
    // Its edge pixels carried outward off the page.
    const patch =
      picture?.kind === "image" && bleeds(picture)
        ? await pictureJobs({ kind: "bleed", picture, reach })
        : null;
    if (patch) {
      patches.set(id, patch);
    }
  }
  return bleedEdit(shown, patches);
}

/**
 * The step that cuts a picture to the outlines of a part or a shape, engraved again
 * where it was engraved, off the page; null where nothing of it would be left, or
 * CanvasKit can't.
 */
export async function clipStep(
  shown: Document,
  request: Extract<GeometryRequest, { kind: "clip" }>,
): Promise<Edit | null> {
  const id = request.ids[0] as string;
  const picture = shown.objects[id];
  const clipped =
    picture?.kind === "image"
      ? await pictureJobs({
          kind: "clip",
          picture,
          loops: request.loops,
          lines: machineLines(shown),
        })
      : null;
  return clipped
    ? clipEdit(shown, id, request, clipped.src, clipped.engraved)
    : null;
}

export async function cropTo(from: [number, number], to: [number, number]) {
  const shown = current;
  const id = cropping;
  const picture = shown && id ? shown.objects[id] : undefined;
  const area = picture?.kind === "image" ? cropArea(picture, from, to) : null;
  setCropping(null);
  const edit = shown && id && area ? await cropStep(shown, id, area) : null;
  // Nothing where the picture changed while it was cut.
  await commit(
    edit && current?.objects[id as string] === picture ? edit : null,
  );
}
