/**
 * The picture of the drawing that the canvas keeps while its view moves. A drawing of
 * thousands of paths takes longer to draw than a frame lasts, so a zoom or a pan of it
 * shows the picture of its last drawing, scaled and moved, in a millisecond a frame,
 * and the canvas draws it sharp again once the view rests. A drag of some objects of
 * such a drawing keeps the picture of the others, and each frame draws only the ones
 * it moves over it. A drawing that draws within a few milliseconds keeps no picture:
 * each frame draws it anew, as before.
 */
import type { Matrix } from "../../shared/document/model.ts";
import { clearHole, type Drawn, type Hole } from "./draw.ts";
import type { Canvas, Kit, KitImage, Surface } from "./kit.ts";
import type { View } from "./view.ts";

/** How long a drawing may take before the canvas keeps its picture for a moving view, in ms. */
export const SLOW_DRAWING = 8;

/** How long the view rests before the canvas draws the drawing sharp again, in ms. */
export const REST = 120;

/**
 * How long the inspector and the panels beside the canvas may take while a drag goes
 * on before they follow it only now and then, and how often then, in ms.
 */
export const PANELS_BUDGET = 8;
export const PANELS_GAP = 100;

/**
 * Whether the panels follow this frame of a drag: always where they draw quickly, as
 * for a few objects; a large selection, whose inspector takes long, a few times a
 * second, so that the canvas follows the pointer meanwhile.
 */
export function panelsDue(now: number, last: number, took: number): boolean {
  return took <= PANELS_BUDGET || now - last >= PANELS_GAP;
}

/** The picture of a drawing, the view it was drawn in, and what it drew. */
export interface Scene {
  readonly image: KitImage;
  readonly view: View;
  readonly drawn: Drawn;
  /** The surface that it was taken from, whose context of drawing it belongs to. */
  readonly surface: Surface;
  /** What it shows, such as the document and the way it was drawn, each by its identity. */
  readonly shows: readonly unknown[];
}

/** The matrix that moves what was drawn in one view to where another view shows it. */
export function shiftOf(from: View, to: View): Matrix {
  const factor = to.scale / from.scale;
  return [
    factor,
    0,
    0,
    factor,
    to.offsetX - factor * from.offsetX,
    to.offsetY - factor * from.offsetY,
  ];
}

/** Whether two views show the artboard at the same place and size. */
export function sameView(one: View, other: View): boolean {
  return (
    one.scale === other.scale &&
    one.offsetX === other.offsetX &&
    one.offsetY === other.offsetY
  );
}

/** Whether two lists show the same, item by item. */
function same(one: readonly unknown[], other: readonly unknown[]): boolean {
  return (
    one.length === other.length && one.every((item, at) => item === other[at])
  );
}

/** Whether a picture was taken on the surface of what the canvas shows now. */
function fits(
  scene: Scene | null,
  surface: Surface,
  shows: readonly unknown[],
): scene is Scene {
  return (
    scene !== null && scene.surface === surface && same(scene.shows, shows)
  );
}

/**
 * The pictures that the canvas keeps of its last drawing, where that was slow: of the
 * whole of it, for a moving view; and of all but the objects that a drag moves, which
 * each frame of the drag draws over it.
 */
export class Scenes {
  #scene: Scene | null = null;
  #under: Scene | null = null;
  #took = 0;

  /**
   * After a drawing of the whole canvas, which took so many ms: keeps a picture of the
   * surface as it is now, where the drawing was slow; none where it was quick.
   */
  drew(
    surface: Surface,
    view: View,
    drawn: Drawn,
    shows: readonly unknown[],
    took: number,
  ): void {
    this.forget();
    this.#took = took;
    if (took > SLOW_DRAWING) {
      this.#scene = {
        image: surface.makeImageSnapshot(),
        view,
        drawn,
        surface,
        shows,
      };
    }
  }

  /** Whether the last drawing of the whole canvas was slow, so that a drag keeps a picture. */
  slow(): boolean {
    return this.#took > SLOW_DRAWING;
  }

  /**
   * The picture for a frame that shows the same as the drawing it was taken of, on the
   * same surface: of a moving view, scaled; of the same view, as it was, such as when
   * only the selection changes. Null where the canvas draws anew.
   */
  usable(
    surface: Surface,
    shows: readonly unknown[],
    view: View | null = null,
  ): Scene | null {
    const scene = this.#scene;
    return fits(scene, surface, shows) &&
      (view === null || sameView(scene.view, view))
      ? scene
      : null;
  }

  /**
   * After a drawing of all but the objects that a drag moves: keeps the picture of the
   * surface as it is now, for the next frames of the drag.
   */
  drewUnder(
    surface: Surface,
    view: View,
    drawn: Drawn,
    shows: readonly unknown[],
  ): Scene {
    this.#under?.image.delete();
    this.#under = {
      image: surface.makeImageSnapshot(),
      view,
      drawn,
      surface,
      shows,
    };
    return this.#under;
  }

  /** The picture of all but the objects that a drag moves, where it shows the same; else null. */
  under(surface: Surface, shows: readonly unknown[]): Scene | null {
    return fits(this.#under, surface, shows) ? this.#under : null;
  }

  /**
   * Drops the pictures without freeing them, as after CanvasKit was made anew: they
   * went with the CanvasKit before.
   */
  drop(): void {
    this.#scene = null;
    this.#under = null;
  }

  /** Lets the pictures go, such as when the surface goes. */
  forget(): void {
    this.#scene?.image.delete();
    this.#scene = null;
    this.#under?.image.delete();
    this.#under = null;
  }
}

/**
 * Draws the picture of a drawing where the view shows it now, smoothly scaled, on the
 * colour of the canvas where the picture doesn't reach, as a pan shows the edge of it.
 * The frame that the drawing left clear, as for the live video under the canvas, stays
 * clear under the picture, which brings what it drew over the frame.
 */
export function drawScene(
  kit: Kit,
  canvas: Canvas,
  scene: Scene,
  view: View,
  background: string,
  hole: Hole | null = null,
): void {
  canvas.clear(kit.parseColorString(background));
  if (hole) {
    clearHole(kit, canvas, hole, view);
  }
  const [factor, , , , left, top] = shiftOf(scene.view, view);
  const width = scene.image.width();
  const height = scene.image.height();
  const smooth = new kit.Paint();
  smooth.setAntiAlias(true);
  const from = kit.XYWHRect(0, 0, width, height);
  const to = kit.XYWHRect(left, top, width * factor, height * factor);
  if (canvas.drawImageRectOptions && kit.FilterMode && kit.MipmapMode) {
    canvas.drawImageRectOptions(
      scene.image,
      from,
      to,
      kit.FilterMode.Linear,
      kit.MipmapMode.None,
      smooth,
    );
  } else {
    canvas.drawImageRect(scene.image, from, to, smooth);
  }
  smooth.delete();
}
