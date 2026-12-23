/**
 * The part of CanvasKit that Promptline draws with, described here rather than taken
 * from the types of canvaskit-wasm, which bring @webgpu/types along, whose names clash
 * with those of the DOM of TypeScript itself. scripts/bundle.mjs bundles the real
 * CanvasKit under the name "canvaskit", which canvaskit.d.ts declares.
 */

import type { SurfaceKit } from "./surface.ts";

/** An opaque value of CanvasKit, such as a colour or a rectangle. */
export type Value = unknown;

/** A shader of CanvasKit, such as a gradient, which a paint takes. */
export interface Shader {
  delete(): void;
}

/** What changes the colours of a picture as a paint draws it. */
export interface ColorFilter {
  delete(): void;
}

export interface Paint {
  /** The opacity of the colour of the paint, from 0 to 1. */
  setAlphaf(alpha: number): void;
  setShader(shader: Shader | null): void;
  setAntiAlias(on: boolean): void;
  setColor(color: Value): void;
  setStyle(style: Value): void;
  setStrokeWidth(width: number): void;
  setColorFilter(filter: ColorFilter | null): void;
  /** How the line of a stroke is broken, such as into dashes. */
  setPathEffect(effect: Value | null): void;
  delete(): void;
}

export interface Path {
  /** The bounds of the path, left, top, right and bottom. */
  computeTightBounds(): ArrayLike<number>;
  /** The path as SVG path data. */
  toSVGString(): string;
  /** A new path of the outline of the stroke of this one. */
  makeStroked(options: {
    width: number;
    join?: Value;
    cap?: Value;
  }): Path | null;
  isEmpty(): boolean;
  /**
   * A new path of the same area to fill by the winding number, its holes turned the
   * other way round; null where its parts cross so that it can't be.
   */
  makeAsWinding(): Path | null;
  delete(): void;
}

/** What builds a path of CanvasKit, whose paths themselves never change. */
export interface PathBuilder {
  addRect(rect: Value): PathBuilder;
  addRRect(rrect: Value): PathBuilder;
  addOval(oval: Value): PathBuilder;
  /** Moves the points by a matrix of three rows, scaleX, skewX, transX first. */
  transform(matrix: readonly number[]): PathBuilder;
  /** The path built, after which the builder is gone. */
  detachAndDelete(): Path;
}

/** What pixels are: their size, and how their bytes say a colour. */
export interface ImageInfo {
  readonly width: number;
  readonly height: number;
  readonly colorType: Value;
  readonly alphaType: Value;
  readonly colorSpace: Value;
}

/** A picture that CanvasKit decoded. */
export interface KitImage {
  width(): number;
  height(): number;
  /** The picture encoded, as PNG unless asked otherwise, or null where that fails. */
  encodeToBytes(): Uint8Array | null;
  /** The pixels of a part of the picture, as the info says them. */
  readPixels(
    x: number,
    y: number,
    info: ImageInfo,
  ): Uint8Array | Float32Array | null;
  /** A copy with mipmaps, for drawing it smaller smoothly. */
  makeCopyWithDefaultMipmaps?(): KitImage;
  delete(): void;
}

export interface Canvas {
  /** Puts pixels onto the canvas as they are, from its corner on where told, whatever its clip; whether it could. */
  writePixels?(
    pixels: Uint8Array | number[],
    width: number,
    height: number,
    x: number,
    y: number,
    alphaType: Value,
    colorType: Value,
    colorSpace: Value,
  ): boolean;
  drawImageRect(image: KitImage, from: Value, to: Value, paint: Paint): void;
  /** Draws a part of a picture with a filter and mipmaps. */
  drawImageRectOptions?(
    image: KitImage,
    from: Value,
    to: Value,
    filter: Value,
    mipmap: Value,
    paint: Paint,
  ): void;
  clear(color: Value): void;
  save(): number;
  restore(): void;
  concat(matrix: number[]): void;
  drawRect(rect: Value, paint: Paint): void;
  drawRRect(rrect: Value, paint: Paint): void;
  drawOval(oval: Value, paint: Paint): void;
  drawPath(path: Path, paint: Paint): void;
  drawLine(x0: number, y0: number, x1: number, y1: number, paint: Paint): void;
  /** Draws only inside a rectangle until the next restore. */
  clipRect(rect: Value, op: Value, antialias: boolean): void;
  /** Where the canvas draws, in its pixels: left, top, right and bottom. */
  getDeviceClipBounds(): Int32Array;
}

export interface Kit {
  Paint: new () => Paint;
  PaintStyle: { Fill: Value; Stroke: Value };
  /** A line broken into dashes and the gaps between them, from a phase on. */
  PathEffect: {
    MakeDash(intervals: readonly number[], phase: number): ColorFilter;
  };
  ColorFilter: {
    /**
     * The red, green, blue and alpha of a pixel, each from 0 to 1 and without its alpha
     * multiplied in, by four rows of five numbers, the last of which is added.
     */
    MakeMatrix(rows: readonly number[]): ColorFilter;
  };
  ClipOp: { Intersect: Value; Difference: Value };
  FilterMode?: { Linear: Value; Nearest: Value };
  MipmapMode?: { Linear: Value; None: Value };
  parseColorString(color: string): Value;
  Color4f(red: number, green: number, blue: number, alpha: number): Value;
  XYWHRect(x: number, y: number, width: number, height: number): Value;
  RRectXY(rect: Value, rx: number, ry: number): Value;
  Path: {
    MakeFromSVGString(d: string): Path | null;
    /** A path of commands, as path-commands.ts reads them from path data. */
    MakeFromCmds(commands: Float32Array): Path | null;
    /** A new path of two combined by an operation, or null where that fails. */
    MakeFromOp(one: Path, two: Path, op: Value): Path | null;
  };
  PathBuilder: new (path?: Path) => PathBuilder;
  PathOp: {
    Union: Value;
    Difference: Value;
    Intersect: Value;
    XOR: Value;
  };
  StrokeJoin: { Round: Value; Miter: Value };
  Shader: {
    MakeLinearGradient(
      start: number[],
      end: number[],
      colors: Value[],
      offsets: number[],
      mode: Value,
    ): Shader;
    MakeRadialGradient(
      centre: number[],
      radius: number,
      colors: Value[],
      offsets: number[],
      mode: Value,
    ): Shader;
  };
  TileMode: { Clamp: Value };
  MakeImageFromEncoded(bytes: Uint8Array): KitImage | null;
  /** A surface in memory, off the screen, or null where it can't be made. */
  MakeSurface(width: number, height: number): Surface | null;
  /** A picture of pixels, as the info says them, rows of a number of bytes. */
  MakeImage(
    info: ImageInfo,
    bytes: Uint8Array,
    bytesPerRow: number,
  ): KitImage | null;
  ColorType: { RGBA_8888: Value };
  AlphaType: { Unpremul: Value };
  ColorSpace: { SRGB: Value };
  StrokeCap: { Round: Value; Butt: Value };
}

export interface Surface {
  getCanvas(): Canvas;
  flush(): void;
  /** What the surface shows now, as a picture. */
  makeImageSnapshot(): KitImage;
  delete(): void;
}

/** CanvasKit as its loader gives it, with the surfaces of a canvas. */
export interface CanvasKit extends Kit, SurfaceKit {}
