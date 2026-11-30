/**
 * The part of CanvasKit that Promptline draws with, described here rather than taken
 * from the types of canvaskit-wasm, which bring @webgpu/types along, whose names clash
 * with those of the DOM of TypeScript itself. scripts/bundle.mjs bundles the real
 * CanvasKit under the name "canvaskit", which canvaskit.d.ts declares.
 */

/** An opaque value of CanvasKit, such as a colour or a rectangle. */
export type Value = unknown;

export interface Paint {
  setAntiAlias(on: boolean): void;
  setColor(color: Value): void;
  setStyle(style: Value): void;
  setStrokeWidth(width: number): void;
  delete(): void;
}

export interface Path {
  delete(): void;
}

export interface Canvas {
  clear(color: Value): void;
  save(): number;
  restore(): void;
  concat(matrix: number[]): void;
  drawRect(rect: Value, paint: Paint): void;
  drawRRect(rrect: Value, paint: Paint): void;
  drawOval(oval: Value, paint: Paint): void;
  drawPath(path: Path, paint: Paint): void;
}

export interface Kit {
  Paint: new () => Paint;
  PaintStyle: { Fill: Value; Stroke: Value };
  parseColorString(color: string): Value;
  XYWHRect(x: number, y: number, width: number, height: number): Value;
  RRectXY(rect: Value, rx: number, ry: number): Value;
  Path: { MakeFromSVGString(d: string): Path | null };
}

export interface Surface {
  getCanvas(): Canvas;
  flush(): void;
  delete(): void;
}

/** CanvasKit as its loader gives it, with the surfaces of a canvas. */
export interface CanvasKit extends Kit {
  MakeWebGLCanvasSurface(canvas: HTMLCanvasElement): Surface | null;
  MakeSWCanvasSurface(canvas: HTMLCanvasElement): Surface | null;
}
