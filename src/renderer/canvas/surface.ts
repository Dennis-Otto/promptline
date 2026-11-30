/**
 * The surface that CanvasKit draws the canvas on, as CanvasKit means it to be used:
 * one drawing context of WebGL for the canvas, and one surface that each drawing
 * reuses until the canvas changes its size. A new context for every drawing leaked
 * one context of Skia each time, until the system took WebGL away from the canvas.
 *
 * Whether the system has WebGL is tried once, on a canvas of its own, so that the
 * canvas of the page is bound to WebGL only where it works; without it, CanvasKit
 * draws in software on the CPU, as on a computer without a GPU, in a virtual machine
 * or over a remote desktop. A context that the system takes away is made anew once
 * it gives it back.
 */
import type { Surface, Value } from "./kit.ts";

/** A context of Skia for WebGL, which its surfaces share. */
export interface GrContext {
  delete(): void;
}

/** The part of CanvasKit that makes contexts and surfaces of a canvas. */
export interface SurfaceKit {
  /** The handle of a context of WebGL of the canvas; 0 or less where there is none. */
  GetWebGLContext(canvas: HTMLCanvasElement): number;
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
  /** The system took the context of WebGL away: the next drawing makes it anew. */
  lost(): void;
}

/** A context of Skia for the canvas, or null where the system gives no WebGL. */
function webgl(kit: SurfaceKit, canvas: HTMLCanvasElement): GrContext | null {
  try {
    const handle = kit.GetWebGLContext(canvas);
    return handle > 0 ? kit.MakeWebGLContext(handle) : null;
  } catch {
    return null;
  }
}

/**
 * The surfaces of the canvas of the page.
 *
 * @param probe a canvas of its own, which tries WebGL once before the canvas of the page.
 */
export function surfaces(
  kit: SurfaceKit,
  probe: () => HTMLCanvasElement,
): Surfaces {
  let renderer: Renderer | null = null;
  let context: GrContext | null = null;
  let current: { surface: Surface; width: number; height: number } | null =
    null;
  return {
    get renderer() {
      return renderer ?? "webgl";
    },
    surface(canvas, width, height) {
      if (current && current.width === width && current.height === height) {
        return current.surface;
      }
      current?.surface.delete();
      current = null;
      canvas.width = width;
      canvas.height = height;
      if (renderer === null) {
        const tried = webgl(kit, probe());
        renderer = tried ? "webgl" : "software";
        tried?.delete();
      }
      let made: Surface | null = null;
      if (renderer === "webgl") {
        context ??= webgl(kit, canvas);
        made =
          context &&
          kit.MakeOnScreenGLSurface(
            context,
            width,
            height,
            kit.ColorSpace.SRGB,
          );
      }
      made ??= renderer === "software" ? kit.MakeSWCanvasSurface(canvas) : null;
      if (!made) {
        throw new Error(
          renderer === "webgl"
            ? "WebGL worked on a test canvas, but not on the canvas of the page."
            : "CanvasKit could make no software surface of the canvas.",
        );
      }
      current = { surface: made, width, height };
      return made;
    },
    lost() {
      // The surface and the context went with the context of WebGL; nothing to delete.
      current = null;
      context = null;
    },
  };
}
