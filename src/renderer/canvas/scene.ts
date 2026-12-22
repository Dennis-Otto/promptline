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
 * How long the panels may take at most to follow a drag now and then, in ms: those of
 * a selection of thousands, which take a second, follow once the drag ends, as each
 * time they followed held the canvas for as long.
 */
export const PANELS_MOST = 100;

/**
 * Whether the panels follow this frame of a drag: always where they draw quickly, as
 * for a few objects; a large selection, whose inspector takes long, a few times a
 * second, so that the canvas follows the pointer meanwhile; a very large one not.
 */
export function panelsDue(now: number, last: number, took: number): boolean {
  return (
    took <= PANELS_BUDGET || (took <= PANELS_MOST && now - last >= PANELS_GAP)
  );
}

/**
 * How long the panels that a frame of a drag skipped wait before they look again, in
 * ms: until they are due, or, where they follow only once the drag ends, a gap.
 */
export function panelsWait(now: number, last: number, took: number): number {
  return took <= PANELS_MOST
    ? Math.max(0, PANELS_GAP - (now - last))
    : PANELS_GAP;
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
  /** The tab that it was drawn for, whose picture stays where another tab draws. */
  readonly of?: unknown;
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
 * each frame of the drag draws over it. And the picture of the drawing before it, of
 * another document, which a tab chosen again shows at once instead of drawing it.
 */
export class Scenes {
  #scene: Scene | null = null;
  #under: Scene | null = null;
  #other: Scene | null = null;
  #took = 0;

  /**
   * After a drawing of the whole canvas, which took so many ms: keeps a picture of the
   * surface as it is now, where the drawing was slow; none where it was quick. The
   * picture before it stays where it was drawn for another tab, by default of another
   * document: not where the same tab drew another document of its own, as the parts of
   * a project that opens, which would push out the picture of the tab before.
   */
  drew(
    surface: Surface,
    view: View,
    drawn: Drawn,
    shows: readonly unknown[],
    took: number,
    of: unknown = shows[0],
  ): void {
    const last = this.#scene;
    this.#scene = null;
    if (last && last.of !== of) {
      this.#other?.image.delete();
      this.#other = last;
    } else {
      last?.image.delete();
    }
    this.#under?.image.delete();
    this.#under = null;
    this.#took = took;
    if (took > SLOW_DRAWING) {
      this.#scene = {
        image: surface.makeImageSnapshot(),
        view,
        drawn,
        surface,
        shows,
        of,
      };
    }
  }

  /**
   * The picture of the drawing before a step, for a frame that shows all as it did but
   * the document, in the same view on the same surface, which draws anew only what the
   * step changed over it; null where there is none.
   */
  before(
    surface: Surface,
    shows: readonly unknown[],
    view: View,
  ): Scene | null {
    const scene = this.#scene;
    return scene !== null &&
      scene.surface === surface &&
      sameView(scene.view, view) &&
      scene.shows[0] !== shows[0] &&
      same(scene.shows.slice(1), shows.slice(1))
      ? scene
      : null;
  }

  /**
   * After a part of the drawing was drawn anew over the picture before it: keeps the
   * picture of the surface as it is now in its place, as slow as the drawing of the
   * whole that it stands for, with what it counts now, by default as before.
   */
  redrew(
    surface: Surface,
    shows: readonly unknown[],
    drawn: Drawn = (this.#scene as Scene).drawn,
  ): void {
    const scene = this.#scene as Scene;
    this.#under?.image.delete();
    this.#under = null;
    scene.image.delete();
    this.#scene = {
      ...scene,
      image: surface.makeImageSnapshot(),
      shows,
      drawn,
    };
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
    const fitting = (scene: Scene | null): scene is Scene =>
      fits(scene, surface, shows) &&
      (view === null || sameView(scene.view, view));
    if (fitting(this.#scene)) {
      return this.#scene;
    }
    // The drawing before, as of a tab chosen again: the picture of now goes before it.
    const other = this.#other;
    if (!fitting(other)) {
      return null;
    }
    this.#other = this.#scene;
    this.#scene = other;
    this.#took = SLOW_DRAWING + 1;
    this.#under?.image.delete();
    this.#under = null;
    return other;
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

  /**
   * The picture of the last drawing where it shows the same in the same view on the
   * same surface, such as the drawing as it was when a drag begins; else null.
   */
  shown(surface: Surface, shows: readonly unknown[], view: View): Scene | null {
    const scene = this.#scene;
    return fits(scene, surface, shows) && sameView(scene.view, view)
      ? scene
      : null;
  }

  /** The picture of the last drawing on a surface, whatever it shows and in whatever view; null for none. */
  latest(surface: Surface): Scene | null {
    return this.#scene?.surface === surface ? this.#scene : null;
  }

  /** Lets the picture of the last drawing go, as of one that was drawn in part and won't be whole; that of another tab stays. */
  forgetLatest(): void {
    this.#scene?.image.delete();
    this.#scene = null;
    this.#under?.image.delete();
    this.#under = null;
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
    this.#other = null;
  }

  /**
   * Lets the picture of another tab go, as after pictures came decoded that it may
   * show faintly; the one of the drawing shown stays, which they are drawn over.
   */
  forgetOther(): void {
    this.#other?.image.delete();
    this.#other = null;
  }

  /** Lets the pictures go, such as when the surface goes. */
  forget(): void {
    for (const scene of [this.#scene, this.#under, this.#other]) {
      scene?.image.delete();
    }
    this.#scene = null;
    this.#under = null;
    this.#other = null;
  }
}

/**
 * Copies a picture onto a canvas of its size that CanvasKit draws in software, pixel by
 * pixel; false where it can't. Such a canvas keeps its colours apart from how clear they
 * are, so that drawing the picture reckons both for every pixel: 140 ms for a window of
 * 1600 × 1000 where the copy takes 3, to the same bytes.
 */
function copied(kit: Kit, canvas: Canvas, image: KitImage): boolean {
  const info = {
    width: image.width(),
    height: image.height(),
    colorType: kit.ColorType.RGBA_8888,
    alphaType: kit.AlphaType.Unpremul,
    colorSpace: kit.ColorSpace.SRGB,
  };
  const pixels = image.readPixels(0, 0, info);
  return (
    pixels instanceof Uint8Array &&
    canvas.writePixels?.(
      pixels,
      info.width,
      info.height,
      0,
      0,
      info.alphaType,
      info.colorType,
      info.colorSpace,
    ) === true
  );
}

/**
 * Draws the picture of a drawing where the view shows it now, smoothly scaled, on the
 * colour of the canvas where the picture doesn't reach, as a pan shows the edge of it.
 * The frame that the drawing left clear, as for the live video under the canvas, stays
 * clear under the picture, which brings what it drew over the frame. In software, a
 * picture that the view shows as it was is copied.
 */
export function drawScene(
  kit: Kit,
  canvas: Canvas,
  scene: Pick<Scene, "image" | "view">,
  view: View,
  background: string,
  hole: Hole | null = null,
  software = false,
): void {
  if (
    software &&
    sameView(scene.view, view) &&
    copied(kit, canvas, scene.image)
  ) {
    return;
  }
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
