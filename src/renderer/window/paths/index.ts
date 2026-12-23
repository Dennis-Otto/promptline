/**
 * The work on shapes that CanvasKit does: outlines and contours, combining, smoothing,
 * tracing, and the adjustments of a picture.
 */

import {
  MAX_RASTER_PIXELS,
  type Raster,
} from "../../../shared/document/dither.ts";
import type { IconGeometry } from "../../../shared/document/icons.ts";
import { machineOf } from "../../../shared/document/machines.ts";
import type { Document, Id } from "../../../shared/document/model.ts";
import { applyAll } from "../../../shared/document/operations.ts";
import { smoothEdit } from "../../../shared/document/smooth-path.ts";
import type { SliderKey } from "../../adjust.ts";
import { rasterEdit } from "../../canvas/engrave.ts";
import { kitGeometry } from "../../canvas/geometry.ts";
import {
  COMBINE_OFF_PAGE,
  type CombineWorker,
  combiners,
  combineWeight,
  combineWorkers,
  OUTLINES_OFF_PAGE,
  outlinesHere,
} from "../../combiner.ts";
import { text } from "../../language.ts";
import { MOVED_TRIES, sliderSteps } from "../../slider-steps.ts";
import {
  type SmoothWorker,
  smoothOffPage,
  stillAsked,
} from "../../smoother.ts";
import {
  type BooleanOp,
  booleanEdit,
  combineLook,
  type Geometry,
  rebasedCombine,
  stickerContours,
} from "../../tools/boolean.ts";
import type { KerfMaker } from "../../tools/kerf.ts";
import type { LettersMaker } from "../../tools/letters.ts";
import { stillThere } from "../../tools/select.ts";
import type { Edit } from "../../tools/shapes.ts";
import type { TransformPath } from "../../tools/transform.ts";
import { inspector } from "../elements/index.ts";
import { keepProblem, kit, pictureJobs } from "../kit/index.ts";
import { showNestLook } from "../nesting/index.ts";
import {
  current,
  currentTab,
  selection,
  setLooking,
  setSelection,
  settings,
  sliderHold,
} from "../state/index.ts";
import { commit, draw, repaint } from "../view/index.ts";

/** CanvasKit moves the points of a path, so that a scale goes into the path itself. */
export const transformPath: TransformPath = (d, [a, b, c, dd, e, f]) => {
  const path = kit.Path.MakeFromSVGString(d);
  if (!path) {
    return null;
  }
  // A path of CanvasKit doesn't change; a builder copies it and moves its points.
  const builder = new kit.PathBuilder(path);
  path.delete();
  builder.transform([a, c, e, b, dd, f, 0, 0, 1]);
  const moved = builder.detachAndDelete();
  const data = moved.toSVGString();
  moved.delete();
  return data;
};

/** Whether the contour of a picture cuts its holes too, as the box beside its buttons says; else as a contour goes by default. */
export function contourHoles(): true | undefined {
  return (
    inspector.querySelector<HTMLInputElement>('input[data-act="contour:holes"]')
      ?.checked || undefined
  );
}

/** The lines per mm of the machine whose working area the artboard is, where it is one. */
export function machineLines(document: Document): number | undefined {
  return machineOf(document.artboard, settings.machines)?.linesPerMm;
}

/**
 * Engraves a picture as the raster says, its dots made off the page, or brings it back
 * as it came, as one step; nothing where the picture changed meanwhile. Whether a step
 * came of it.
 */
async function engraveAs(
  id: string,
  raster: Raster | null,
  joins?: string,
): Promise<boolean> {
  if (!current) {
    return false;
  }
  const picture = current.objects[id];
  const src =
    raster && picture?.kind === "image"
      ? await pictureJobs({
          kind: "engrave",
          picture,
          raster,
          lines: machineLines(current),
          most: MAX_RASTER_PIXELS,
        })
      : null;
  const edit =
    current?.objects[id] === picture
      ? rasterEdit(current, id, raster, src)
      : null;
  await commit(edit && joins ? { ...edit, joins } : edit);
  return edit !== null;
}

/** The last engraving that the user chose for each picture, which one before it doesn't take the place of. */
const engravingChosen = new Map<string, Raster | null>();

/**
 * Engraves a picture as the user chose it, or brings it back; one that was moved or
 * changed while its dots were made, again as it is then, so that the last choice stays.
 */
export async function engraveChosen(id: string, raster: Raster | null) {
  const tab = currentTab;
  engravingChosen.set(id, raster);
  for (
    let tries = 0;
    tries < MOVED_TRIES &&
    currentTab === tab &&
    engravingChosen.get(id) === raster;
    tries += 1
  ) {
    const picture = current?.objects[id];
    if (
      (await engraveAs(id, raster)) ||
      !current?.objects[id] ||
      current.objects[id] === picture
    ) {
      return;
    }
  }
}

/** A slider of the adjustments let go, and the step that it joins. */
interface SliderStep {
  readonly id: string;
  readonly key: SliderKey;
  readonly value: number;
  readonly joins: string;
  /** The tab of the picture, as another drawing has another object of its id. */
  readonly tab: number | undefined;
}

/**
 * Engraves a picture as a slider was let go, as one step, on top of the step of the
 * slider before once that is done, so that none is lost while the dots are made;
 * where it moves on meanwhile, only its last value. A step whose picture changed
 * while its dots were made, as when the document of the step before came only then,
 * is engraved again on the picture as it is now.
 */
export const commitSlider = sliderSteps<SliderStep>(
  async ({ id, key, value, joins, tab }) => {
    const picture = currentTab === tab ? current?.objects[id] : undefined;
    if (!(picture?.kind === "image" && picture.raster)) {
      return "nothing";
    }
    engravingChosen.delete(id);
    if (await engraveAs(id, { ...picture.raster, [key]: value }, joins)) {
      return "made";
    }
    return current?.objects[id] === picture ? "nothing" : "moved";
  },
  // Where nothing came of it, the canvas shows the picture as it is again.
  () => repaint(),
);

/** The most dots that the canvas shows of a picture while a slider of its adjustments moves, so that it follows the slider. */
const ADJUSTING_PIXELS = 1_500_000;

/** The adjustment that the canvas shows next while a slider moves, and whether one is being engraved now. */
let adjustNext: { readonly id: string; readonly raster: Raster } | null = null;

let adjustBusy = false;

/**
 * Shows the picture on the canvas adjusted as a slider stands, its dots made off the
 * page at fewer of them where it is large, the last position only where the slider
 * moves faster than the dots come; no step until the slider is let go.
 */
export async function showAdjusted(id: string, raster: Raster) {
  adjustNext = { id, raster };
  if (adjustBusy) {
    return;
  }
  adjustBusy = true;
  while (adjustNext && sliderHold.held && current) {
    const next = adjustNext;
    adjustNext = null;
    const picture = current.objects[next.id];
    const src =
      picture?.kind === "image"
        ? await pictureJobs({
            kind: "engrave",
            picture,
            raster: next.raster,
            lines: machineLines(current),
            most: ADJUSTING_PIXELS,
          }).catch((error: unknown) => {
            // One that failed holds up none of the positions after it.
            keepProblem(error);
            return null;
          })
        : null;
    if (src && sliderHold.held && current?.objects[next.id] === picture) {
      draw(
        applyAll(current, [
          {
            type: "update-object",
            id: next.id,
            patch: { src, raster: next.raster },
          },
        ]).document,
      );
    }
  }
  adjustBusy = false;
}

/** The geometry that CanvasKit does, its results with their holes kept as holes. */
export const geometry: Geometry = kitGeometry(kit);

/** The geometry of an icon: its lines with round ends and corners, its filled parts united with them. */
export const iconGeometry: IconGeometry = {
  stroke: (d, width) => geometry.stroke(d, width, true),
  unite: (a, b) => geometry.combine(a, b, "union"),
};

/**
 * The geometry in which a picture's outline is what it shows, traced from its pixels
 * off the page, with its holes where asked: the outlines of the pictures among `ids`
 * traced first, as a contour asks them.
 */
export async function tracingOf(
  document: Document,
  ids: readonly Id[],
  holes: boolean | undefined,
): Promise<Geometry> {
  const outlines = new Map<Id, string | null>();
  for (const id of ids) {
    const picture = document.objects[id];
    if (picture?.kind === "image") {
      outlines.set(
        id,
        await pictureJobs({ kind: "outline", picture, holes: holes === true }),
      );
    }
  }
  return {
    ...geometry,
    outline: (object) =>
      object.kind === "image"
        ? (outlines.get(object.id) ?? null)
        : geometry.outline(object),
  };
}

/** The contours that stickers of objects are cut along, those of many shapes united off the page. */
export function contoursOf(
  document: Document,
  ids: readonly Id[],
  distance: number,
  tracing: Geometry,
  holes: boolean | undefined,
): Promise<Edit | null> {
  return stickerContours(
    document,
    ids,
    distance,
    tracing,
    combineWeight(document, ids) < COMBINE_OFF_PAGE ? geometry : combining,
    (name) => text("inspector.contourOf", { name }),
    holes,
  );
}

// The shapes of a large combination, outlined and combined by workers off the page,
// each with CanvasKit of its own, so that the window stays to be used meanwhile.
const combining = combiners(
  () => new Worker("combine.js") as unknown as CombineWorker,
  combineWorkers(navigator.hardwareConcurrency),
  geometry,
  (why) => console.warn("A worker that combines shapes failed:", why),
);

const outlinesOnPage = outlinesHere(geometry);

/** What makes the outlines of objects for a kerf, a stencil or a weld: the page for a few small ones, else the workers. */
export function outlinesFor(
  document: Document,
  ids: readonly Id[],
): KerfMaker & LettersMaker {
  return combineWeight(document, ids) < OUTLINES_OFF_PAGE
    ? outlinesOnPage
    : combining;
}

/**
 * How often the canvas draws the shapes that a combination has so far, at most, in ms;
 * shapes that take long to draw wait four times as long as they took, so that the
 * window spends most of its time on the user.
 */
const COMBINE_FRAME = 250;

/** How often the page tells the main process that a combination is still at work, in ms. */
const COMBINE_BEAT = 5_000;

/**
 * The step that combines shapes into one path: a few small ones at once on the page,
 * as before; many detailed ones by the workers, while the bar above the canvas, and
 * for the chat the row of its tool, count the pairs combined, and the canvas shows the
 * shapes that it has so far. `alive` hears that it is still at work: after each pair,
 * and every few seconds while a long pair runs. Where nothing comes of it, the canvas
 * shows the drawing as it was; otherwise the last shapes stay until the step comes.
 */
export async function combineShown(
  asked: Document,
  ids: readonly string[],
  op: BooleanOp,
  chat: boolean,
  alive: () => void = () => {},
): Promise<Edit | null> {
  if (combineWeight(asked, ids) < COMBINE_OFF_PAGE) {
    return booleanEdit(asked, ids, op, geometry);
  }
  const tab = currentTab;
  let next = Number.NEGATIVE_INFINITY;
  let edit: Edit | null = null;
  const beat = window.setInterval(alive, COMBINE_BEAT);
  try {
    edit = await booleanEdit(asked, ids, op, combining, (made) => {
      alive();
      showNestLook(
        { kind: "combining", document: asked, done: made.done, of: made.total },
        chat,
      );
      const now = performance.now();
      // Another tab chosen meanwhile shows its own drawing.
      if ((made.done < made.total && now < next) || currentTab !== tab) {
        return;
      }
      const look = combineLook(asked, made.order, made.shapes);
      setLooking(look);
      // The canvas alone: the inspector keeps showing the selection as it is.
      draw(look, "sharp");
      const end = performance.now();
      next = end + Math.max(COMBINE_FRAME, 4 * (end - now));
    });
  } finally {
    clearInterval(beat);
    if (currentTab === tab) {
      setLooking(null);
    }
    showNestLook(null, chat);
    if (!edit) {
      repaint();
    }
  }
  return edit;
}

/** Whether a worker makes paths smooth now, which a second command then leaves be. */
let smoothing = false;

/**
 * Makes the paths among ids smooth, as one step: a few on the page at once, many by a
 * worker off it, while the canvas says so; those that changed meanwhile stay.
 */
export async function smoothPaths(asked: Document, ids: readonly string[]) {
  if (combineWeight(asked, ids) < COMBINE_OFF_PAGE) {
    await commit(smoothEdit(asked, ids));
    return;
  }
  if (smoothing) {
    return;
  }
  smoothing = true;
  showNestLook(
    { kind: "smoothing", document: asked, count: ids.length },
    false,
  );
  try {
    const made = await smoothOffPage(
      () => new Worker("smooth.js") as unknown as SmoothWorker,
      asked,
      ids,
    );
    if (made && current) {
      await commit({
        ...made,
        operations: stillAsked(made.operations, asked, current),
      });
    }
  } finally {
    smoothing = false;
    showNestLook(null, false);
  }
}

/** Whether the window combines shapes now, which a second Combine then leaves be. */
let combiningShapes = false;

/**
 * Combines the selection into one path, which becomes the selection; where the drawing
 * changed meanwhile, the path goes where the shapes lie now, unless one of them changed.
 */
export async function combine(op: BooleanOp) {
  if (!current || combiningShapes) {
    return;
  }
  combiningShapes = true;
  const start = current;
  try {
    const made = await combineShown(
      start,
      stillThere(start, selection),
      op,
      false,
    );
    const edit = made
      ? rebasedCombine(made, op, start, current ?? start)
      : null;
    const added = edit?.operations.at(-1);
    if (added?.type === "add-object") {
      setSelection([added.object.id]);
    }
    if (made && !edit) {
      repaint();
    }
    await commit(edit);
  } finally {
    combiningShapes = false;
  }
}
