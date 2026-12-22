/**
 * The surface that CanvasKit draws the canvas on, as CanvasKit means it to be used:
 * one drawing context of WebGL for the canvas, and one surface that each drawing
 * reuses until the canvas changes its size. A new context for every drawing leaked
 * one context of Skia each time, until the system took WebGL away from the canvas.
 *
 * Where the system gives the canvas no context of WebGL, the canvas is still free,
 * and CanvasKit draws on it in software on the CPU, as on a computer without a GPU,
 * in a virtual machine or over a remote desktop. Chromium may play WebGL on the CPU
 * there, by its SwiftShader, which the canvas doesn't take: a path of a megabyte, as a
 * traced photo brings, took it two to three seconds, CanvasKit's software 0.4 s.
 *
 * Where the system takes the context away, such as when its GPU resets, the canvas
 * draws on in software at once, on a layer of its own above it: a canvas bound to WebGL
 * takes no other drawing, and the system may never give the context back.
 */
import type { Surface, Value } from "./kit.ts";

/** A context of Skia for WebGL, which its surfaces share. */
export interface GrContext {
  delete(): void;
}

/** The part of CanvasKit that makes contexts and surfaces of a canvas. */
export interface SurfaceKit {
  /** The handle of a context of WebGL of the canvas; 0 or less where there is none. */
  GetWebGLContext(
    canvas: HTMLCanvasElement,
    /** 1 for no context where Chromium would play WebGL on the CPU, without a GPU. */
    options: { readonly failIfMajorPerformanceCaveat: 0 | 1 },
  ): number;
  MakeWebGLContext(handle: number): GrContext | null;
  MakeOnScreenGLSurface(
    context: GrContext,
    width: number,
    height: number,
    colorSpace: Value,
  ): Surface | null;
  MakeSWCanvasSurface(canvas: HTMLCanvasElement): Surface | null;
  ColorSpace: { SRGB: Value };
}

export type Renderer = "webgl" | "software";

export interface Surfaces {
  /** How the canvas draws: with WebGL, or in software where the system has none. */
  readonly renderer: Renderer;
  /**
   * The surface of the canvas at its size in pixels, which sets the size of the canvas;
   * the same surface for each drawing while the size stays. The caller flushes it, and
   * never deletes it.
   */
  surface(canvas: HTMLCanvasElement, width: number, height: number): Surface;
  /** The system took the context of WebGL away: the canvas draws on in software. */
  lost(): void;
  /**
   * CanvasKit was made anew: the next surface comes of it, of a new context of Skia
   * for the same context of WebGL, which the CanvasKit before held, else in software
   * on the layer above; nothing of the CanvasKit before is freed, which went with it.
   */
  renewed(): void;
}

/** The handle of the context of WebGL of the canvas, or 0 where the system gives none that a GPU draws. */
function handleOf(kit: SurfaceKit, canvas: HTMLCanvasElement): number {
  try {
    return kit.GetWebGLContext(canvas, { failIfMajorPerformanceCaveat: 1 });
  } catch {
    return 0;
  }
}

/**
 * Whether a canvas still takes a drawing context of 2D, which software draws with: not
 * where a context of WebGL bound it on the way to failing, as a context that the
 * system loses while CanvasKit sets it up.
 */
function free(canvas: HTMLCanvasElement): boolean {
  const get = canvas.getContext as ((kind: string) => unknown) | undefined;
  return get?.call(canvas, "2d") !== null;
}

/**
 * The surfaces of the canvas of the page.
 *
 * @param layer makes the canvas above the canvas of the page that software draws on
 *   once the system took WebGL away; it lets the pointer through to the canvas below.
 */
export function surfaces(
  kit: SurfaceKit,
  layer: () => HTMLCanvasElement,
): Surfaces {
  let renderer: Renderer = "webgl";
  let context: GrContext | null = null;
  /** The canvas that software draws on: the page's, or the layer after a loss. */
  let target: HTMLCanvasElement | null = null;
  let current: { surface: Surface; width: number; height: number } | null =
    null;
  return {
    get renderer() {
      return renderer;
    },
    surface(canvas, wide, high) {
      // A canvas that the page gives no room for a moment still has a pixel.
      const width = Math.max(1, wide);
      const height = Math.max(1, high);
      if (current && current.width === width && current.height === height) {
        return current.surface;
      }
      current?.surface.delete();
      current = null;
      canvas.width = width;
      canvas.height = height;
      if (renderer === "webgl" && !context) {
        const handle = handleOf(kit, canvas);
        // Without a context, the canvas draws in software: on itself where WebGL left
        // it free, else on the layer above it, as after a loss.
        if (handle <= 0) {
          renderer = "software";
          target = free(canvas) ? canvas : layer();
        } else {
          context = kit.MakeWebGLContext(handle);
        }
      }
      if (target && target !== canvas) {
        target.width = width;
        target.height = height;
      }
      let made =
        renderer === "software"
          ? kit.MakeSWCanvasSurface(target as HTMLCanvasElement)
          : context &&
            kit.MakeOnScreenGLSurface(
              context,
              width,
              height,
              kit.ColorSpace.SRGB,
            );
      if (!made && renderer === "webgl") {
        // CanvasKit can't draw with the context of WebGL: one that the system took away a
        // moment ago, before it said so, as where its GPU resets while the window changes
        // its size, or one that the CanvasKit before held. It draws in software on the
        // layer above, as after a loss.
        renderer = "software";
        context = null;
        target = layer();
        target.width = width;
        target.height = height;
        made = kit.MakeSWCanvasSurface(target);
      }
      if (!made) {
        throw new Error(
          "CanvasKit could make no software surface of the canvas.",
        );
      }
      current = { surface: made, width, height };
      return made;
    },
    renewed() {
      current = null;
      context = null;
    },
    lost() {
      // The surface and the context went with the context of WebGL; nothing to delete.
      current = null;
      context = null;
      if (renderer === "webgl") {
        renderer = "software";
        target = layer();
      }
    },
  };
}
