/**
 * The surfaces that CanvasKit draws on: with WebGL where the system has it, and
 * otherwise in software on the CPU, as on a computer without a GPU, in a virtual
 * machine or over a remote desktop. Once WebGL failed, the canvas stays in software.
 */
import type { Surface } from "./kit.ts";

/** The part of CanvasKit that makes surfaces of a canvas. */
export interface SurfaceKit {
  MakeWebGLCanvasSurface(canvas: HTMLCanvasElement): Surface | null;
  MakeSWCanvasSurface(canvas: HTMLCanvasElement): Surface | null;
}

export type Renderer = "webgl" | "software";

export interface Surfaces {
  /** How the canvas draws: with WebGL, or in software since WebGL failed. */
  readonly renderer: Renderer;
  /** A surface of the canvas, which the caller flushes and deletes. */
  make(canvas: HTMLCanvasElement): Surface;
}

export function surfaces(kit: SurfaceKit): Surfaces {
  let renderer: Renderer = "webgl";
  return {
    get renderer() {
      return renderer;
    },
    make(canvas) {
      if (renderer === "webgl") {
        try {
          const surface = kit.MakeWebGLCanvasSurface(canvas);
          if (surface) {
            return surface;
          }
        } catch {
          // CanvasKit throws when the system gives no WebGL context.
        }
        renderer = "software";
      }
      const surface = kit.MakeSWCanvasSurface(canvas);
      if (!surface) {
        throw new Error(
          "CanvasKit could make neither a WebGL nor a software surface of the canvas.",
        );
      }
      return surface;
    },
  };
}
