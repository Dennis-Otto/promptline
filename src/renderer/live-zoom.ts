/**
 * Zoom and pan inside a live picture, apart from the page, so that the tests run it: the
 * window's picture of the sheet and the phone's video zoom about the pointer, or the
 * middle between two fingers, from as large as they fit (1×) to 8×, move while zoomed,
 * never leave their frame, and keep their factor and their middle as the frame changes
 * its size, as on entering or leaving full screen or turning the phone. The page shows
 * a zoom as a CSS transform of the picture, so that no picture is drawn again for it.
 * zoomable/index.ts wires it to a page, the window's and the phone's.
 */
import { formatNumber, type Locale } from "../shared/i18n.ts";

export interface Size {
  readonly width: number;
  readonly height: number;
}

/** A rectangle in the pixels of the frame, from its top left. */
export interface Box extends Size {
  readonly x: number;
  readonly y: number;
}

export interface Point {
  readonly x: number;
  readonly y: number;
}

/**
 * How a picture lies zoomed in its frame: its factor over its fit, and where the top
 * left corner of what fills the frame went, in the frame's pixels; as the transform
 * translate(x, y) scale(scale) about the top left.
 */
export interface Zoom {
  readonly scale: number;
  readonly x: number;
  readonly y: number;
}

/** As large as the picture fits, in the middle of its frame. */
export const FIT: Zoom = { scale: 1, x: 0, y: 0 };

/** The largest factor, that of a double click or tap, and that of a step of + or −. */
export const ZOOM = { max: 8, double: 2.5, step: 1.5 } as const;

/** A frame of a size, and where its picture lies in it at its fit. */
export interface Frame {
  readonly size: Size;
  readonly content: Box;
}

/** A picture of a size as large as it fits in a box, in its middle; one of no size fills the box. */
export function containBox(size: Size, box: Box): Box {
  if (!(size.width > 0 && size.height > 0)) {
    return box;
  }
  const scale = Math.min(box.width / size.width, box.height / size.height);
  const width = size.width * scale;
  const height = size.height * scale;
  return {
    x: box.x + (box.width - width) / 2,
    y: box.y + (box.height - height) / 2,
    width,
    height,
  };
}

/** A frame of a size whose picture of a size lies as large as it fits in its middle. */
export function frameOf(size: Size, picture: Size): Frame {
  return {
    size,
    content: containBox(picture, { x: 0, y: 0, ...size }),
  };
}

/** Whether a zoom shows the picture larger than its fit. */
export function zoomed(zoom: Zoom): boolean {
  return zoom.scale > 1.001;
}

/**
 * Where the picture may lie along one side: in the middle while it is smaller than the
 * frame, else with no edge inside the frame.
 */
function along(
  at: number,
  scale: number,
  frame: number,
  start: number,
  length: number,
): number {
  const shown = length * scale;
  if (shown <= frame) {
    return (frame - shown) / 2 - start * scale;
  }
  return Math.min(
    -start * scale,
    Math.max(frame - (start + length) * scale, at),
  );
}

/** A zoom kept within its bounds: 1× to 8×, and the picture over its frame. */
export function clampZoom(zoom: Zoom, frame: Frame): Zoom {
  const scale = Math.min(ZOOM.max, Math.max(1, zoom.scale));
  const { size, content } = frame;
  return {
    scale,
    x: along(zoom.x, scale, size.width, content.x, content.width),
    y: along(zoom.y, scale, size.height, content.y, content.height),
  };
}

/** The zoom at another factor about a point of the frame, which stays where it is. */
export function zoomAt(
  zoom: Zoom,
  scale: number,
  at: Point,
  frame: Frame,
): Zoom {
  const to = Math.min(ZOOM.max, Math.max(1, scale));
  const kept = to / zoom.scale;
  return clampZoom(
    {
      scale: to,
      x: at.x - (at.x - zoom.x) * kept,
      y: at.y - (at.y - zoom.y) * kept,
    },
    frame,
  );
}

/** The zoom moved by a distance in the frame's pixels. */
export function panZoom(zoom: Zoom, by: Point, frame: Frame): Zoom {
  return clampZoom({ ...zoom, x: zoom.x + by.x, y: zoom.y + by.y }, frame);
}

/** What the page tells of a turn of the wheel, or of a pinch of the trackpad, which comes as a wheel with Ctrl. */
export interface Wheel {
  readonly deltaY: number;
  /** 0 for pixels, 1 for lines, 2 for pages, as WheelEvent says. */
  readonly deltaMode: number;
  readonly ctrlKey: boolean;
}

/** How far a turn of the wheel zooms at most at once, in pixels of its turn. */
const WHEEL_MOST = 200;

/** The zoom after a turn of the wheel or a pinch of the trackpad, about the pointer. */
export function wheelZoom(
  zoom: Zoom,
  wheel: Wheel,
  at: Point,
  frame: Frame,
): Zoom {
  const unit =
    wheel.deltaMode === 1 ? 16 : wheel.deltaMode === 2 ? frame.size.height : 1;
  const delta = Math.max(
    -WHEEL_MOST,
    Math.min(WHEEL_MOST, wheel.deltaY * unit),
  );
  // A pinch of the trackpad turns by little at a time, the wheel by about 100 a notch.
  const factor = Math.exp(-delta * (wheel.ctrlKey ? 0.01 : 0.002));
  return zoomAt(zoom, zoom.scale * factor, at, frame);
}

/** A double click or tap: from the fit to 2.5× about its point, from any zoom back to the fit. */
export function toggleZoom(zoom: Zoom, at: Point, frame: Frame): Zoom {
  return zoomed(zoom) ? FIT : zoomAt(zoom, ZOOM.double, at, frame);
}

/** A step of + or − about the middle of the frame. */
export function stepZoom(zoom: Zoom, direction: 1 | -1, frame: Frame): Zoom {
  return zoomAt(
    zoom,
    zoom.scale * ZOOM.step ** direction,
    { x: frame.size.width / 2, y: frame.size.height / 2 },
    frame,
  );
}

/**
 * What a key does to the zoom of a picture that has the focus: + and − step, 0 fits,
 * the arrows move a zoomed picture by a tenth of its frame; null where the key does
 * nothing to it, so that it does what it does elsewhere.
 */
export function keyZoom(key: string, zoom: Zoom, frame: Frame): Zoom | null {
  const across = frame.size.width / 10;
  const down = frame.size.height / 10;
  switch (key) {
    case "+":
    case "=":
      return stepZoom(zoom, 1, frame);
    case "-":
    case "_":
      return stepZoom(zoom, -1, frame);
    case "0":
      return FIT;
    default: {
      const by = new Map<string, Point>([
        ["ArrowLeft", { x: across, y: 0 }],
        ["ArrowRight", { x: -across, y: 0 }],
        ["ArrowUp", { x: 0, y: down }],
        ["ArrowDown", { x: 0, y: -down }],
      ]).get(key);
      return by && zoomed(zoom) ? panZoom(zoom, by, frame) : null;
    }
  }
}

/**
 * The zoom of a frame that changed its size, such as on entering or leaving full screen
 * or turning the phone: the same factor, and the point of the picture in the middle of
 * the frame stays in its middle.
 */
export function refit(zoom: Zoom, before: Frame, after: Frame): Zoom {
  const { content } = before;
  if (!zoomed(zoom) || !(content.width > 0 && content.height > 0)) {
    return FIT;
  }
  // The point in the middle, as a share of the picture's width and height.
  const across =
    ((before.size.width / 2 - zoom.x) / zoom.scale - content.x) / content.width;
  const down =
    ((before.size.height / 2 - zoom.y) / zoom.scale - content.y) /
    content.height;
  const to = after.content;
  return clampZoom(
    {
      scale: zoom.scale,
      x: after.size.width / 2 - (to.x + across * to.width) * zoom.scale,
      y: after.size.height / 2 - (to.y + down * to.height) * zoom.scale,
    },
    after,
  );
}

/** Whether two pictures have the same shape, so that a zoom of one suits the other; a picture of no size has none. */
export function sameShape(a: Size, b: Size): boolean {
  const ratio = (size: Size) =>
    size.width > 0 && size.height > 0 ? size.width / size.height : 0;
  return Math.abs(ratio(a) - ratio(b)) < 0.01;
}

/** The CSS transform of what fills the frame, about its top left; none at the fit. */
export function zoomTransform(zoom: Zoom): string {
  return zoomed(zoom)
    ? `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.scale})`
    : "";
}

/** The factor of a zoom as the button between − and + says it, such as 2.5× or 2,5×. */
export function zoomText(zoom: Zoom, locale: Locale): string {
  return `${formatNumber(locale, Math.round(zoom.scale * 10) / 10)}×`;
}

/** A pointer, a finger or the mouse, and where it is in the frame. */
export interface Touch extends Point {
  readonly id: number;
}

/**
 * When two taps or clicks make a double one: the second within this many ms of the
 * first, as near as this many pixels; a tap lifts within `long` ms, having moved at
 * most `moves` pixels.
 */
export const TAP = { gap: 400, near: 30, moves: 10, long: 500 } as const;

const apart = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);
const middleOf = (a: Point, b: Point): Point => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
});

/**
 * The pointers on a picture and what they do: one moves the zoomed picture, two zoom it
 * about the middle between them, which follows them, and two taps or clicks soon after
 * each other toggle the zoom. The page tells it each pointer's down, move and up, with
 * the time, and shows the zoom that it answers.
 */
export class ZoomGesture {
  readonly #down = new Map<number, Point>();
  #pinch: { zoom: Zoom; apart: number; middle: Point } | null = null;
  #tap: { id: number; at: number; point: Point; moved: boolean } | null = null;
  #lastTap: { at: number; point: Point } | null = null;

  /** Whether a pointer is down on the picture. */
  get active(): boolean {
    return this.#down.size > 0;
  }

  /** A pointer went down: the first may be a tap, the second starts a pinch. */
  down(touch: Touch, zoom: Zoom, now: number): void {
    this.#down.set(touch.id, { x: touch.x, y: touch.y });
    if (this.#down.size === 1) {
      this.#tap = { id: touch.id, at: now, point: touch, moved: false };
      this.#pinch = null;
    } else {
      this.#tap = null;
      this.#pinch = this.#pinchOf(zoom);
    }
  }

  /** A pointer moved: the zoom that follows, or null for a pointer that isn't down. */
  move(touch: Touch, zoom: Zoom, frame: Frame): Zoom | null {
    const before = this.#down.get(touch.id);
    if (!before) {
      return null;
    }
    this.#down.set(touch.id, { x: touch.x, y: touch.y });
    const tap = this.#tap;
    if (tap && apart(tap.point, touch) > TAP.moves) {
      tap.moved = true;
    }
    const pinch = this.#pinch;
    if (!pinch) {
      return panZoom(
        zoom,
        { x: touch.x - before.x, y: touch.y - before.y },
        frame,
      );
    }
    const [a, b] = [...this.#down.values()] as [Point, Point];
    const scale = Math.min(
      ZOOM.max,
      Math.max(
        1,
        pinch.zoom.scale * (pinch.apart > 0 ? apart(a, b) / pinch.apart : 1),
      ),
    );
    // The point of the picture under the middle where the fingers touched goes under
    // their middle now.
    const middle = middleOf(a, b);
    const kept = scale / pinch.zoom.scale;
    return clampZoom(
      {
        scale,
        x: middle.x - (pinch.middle.x - pinch.zoom.x) * kept,
        y: middle.y - (pinch.middle.y - pinch.zoom.y) * kept,
      },
      frame,
    );
  }

  /**
   * A pointer went up, or the browser took it over (`cancelled`): the point of a double
   * tap or click, which toggles the zoom, else null.
   */
  up(id: number, zoom: Zoom, now: number, cancelled = false): Point | null {
    if (!this.#down.delete(id)) {
      return null;
    }
    // Two fingers still down pinch on from where they are.
    this.#pinch = this.#down.size >= 2 ? this.#pinchOf(zoom) : null;
    const tap = this.#tap;
    if (tap?.id !== id) {
      return null;
    }
    this.#tap = null;
    if (cancelled || tap.moved || now - tap.at > TAP.long) {
      this.#lastTap = null;
      return null;
    }
    const last = this.#lastTap;
    if (
      last &&
      now - last.at <= TAP.gap &&
      apart(last.point, tap.point) <= TAP.near
    ) {
      this.#lastTap = null;
      return { x: tap.point.x, y: tap.point.y };
    }
    this.#lastTap = { at: now, point: tap.point };
    return null;
  }

  #pinchOf(zoom: Zoom) {
    const [a, b] = [...this.#down.values()] as [Point, Point];
    return { zoom, apart: apart(a, b), middle: middleOf(a, b) };
  }
}
