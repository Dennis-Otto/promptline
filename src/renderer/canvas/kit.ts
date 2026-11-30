/**
 * The part of CanvasKit that Promptline draws with, described here rather than taken
 * from the types of canvaskit-wasm, which bring @webgpu/types along, whose names clash
 * with those of the DOM of TypeScript itself. scripts/bundle.mjs bundles the real
 * CanvasKit under the name "canvaskit", which canvaskit.d.ts declares.
 */

import type { SurfaceKit } from "./surface.ts";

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
  /** The bounds of the path, left, top, right and bottom. */
  computeTightBounds(): ArrayLike<number>;
  /** The path as SVG path data. */
  toSVGString(): string;
  delete(): void;
}

/** What builds a path of CanvasKit, whose paths themselves never change. */
export interface PathBuilder {
  /** Moves the points by a matrix of three rows, scaleX, skewX, transX first. */
  transform(matrix: readonly number[]): PathBuilder;
  /** The path built, after which the builder is gone. */
  detachAndDelete(): Path;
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
  drawLine(x0: number, y0: number, x1: number, y1: number, paint: Paint): void;
}

export interface Kit {
  Paint: new () => Paint;
  PaintStyle: { Fill: Value; Stroke: Value };
  parseColorString(color: string): Value;
  Color4f(red: number, green: number, blue: number, alpha: number): Value;
  XYWHRect(x: number, y: number, width: number, height: number): Value;
  RRectXY(rect: Value, rx: number, ry: number): Value;
  Path: { MakeFromSVGString(d: string): Path | null };
  PathBuilder: new (path: Path) => PathBuilder;
}

export interface Surface {
  getCanvas(): Canvas;
  flush(): void;
  delete(): void;
}

/** CanvasKit as its loader gives it, with the surfaces of a canvas. */
export interface CanvasKit extends Kit, SurfaceKit {}
