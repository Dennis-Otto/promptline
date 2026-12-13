/**
 * The zoom of the viewer of the phone: two fingers spread a picture, a double tap
 * takes it in close where it was tapped and back whole, one finger moves it around
 * while it is large, and a wheel zooms where it points. A picture large never leaves
 * an edge of the stage free while it covers it, and one smaller than the stage stays
 * in its middle. The zoom stays while an animation plays, as it belongs to the stage,
 * not to the frames; a new picture comes whole. Unzoomed, a swipe goes to the next
 * picture, as before.
 */

/** A point on the stage, in CSS pixels from its top left. */
export interface Point {
  readonly x: number;
  readonly y: number;
}

/** A size, in CSS pixels. */
export interface Size {
  readonly width: number;
  readonly height: number;
}

/** A box on the stage, in CSS pixels from its top left. */
export interface Box extends Point, Size {}

/** The zoom of a picture: its scale, then how far it moved, from the top left of the stage. */
export interface Zoom {
  readonly scale: number;
  readonly x: number;
  readonly y: number;
}

/** A picture whole, as it comes. */
export const UNZOOMED: Zoom = { scale: 1, x: 0, y: 0 };

/** The largest that a picture goes, eight times. */
export const MOST_ZOOM = 8;

/** How close a double tap takes a picture in. */
export const TAP_ZOOM = 2.5;

/** How far a finger goes before a tap is a move, in CSS pixels. */
const TAP_SLOP = 10;

/** How far a swipe goes before it is one, in CSS pixels, as before. */
const SWIPE = 40;

/** How long and how far apart two taps make a double tap, in ms and CSS pixels. */
const DOUBLE_TAP_TIME = 300;
const DOUBLE_TAP_DISTANCE = 30;

/** A scale this near to whole ends whole, so that a swipe works again. */
const NEAR_WHOLE = 1.03;

/** How much a wheel of one CSS pixel zooms: 300 pixels make e. */
const WHEEL_PIXELS = 300;

/** A scale from whole to the largest. */
function scaleOf(scale: number): number {
  return Math.min(MOST_ZOOM, Math.max(1, scale));
}

/** The box that a picture of a size takes on the stage, whole and in its middle, as object-fit contain draws it. */
export function containedBox(picture: Size, stage: Size): Box {
  if (picture.width <= 0 || picture.height <= 0) {
    return { x: 0, y: 0, ...stage };
  }
  const fit = Math.min(
    stage.width / picture.width,
    stage.height / picture.height,
  );
  const width = picture.width * fit;
  const height = picture.height * fit;
  return {
    x: (stage.width - width) / 2,
    y: (stage.height - height) / 2,
    width,
    height,
  };
}

/** How far a picture of a span at a place moves on one axis: no edge free, or in the middle. */
function placed(
  moved: number,
  scale: number,
  start: number,
  span: number,
  stage: number,
): number {
  const large = scale * span;
  if (large <= stage) {
    return (stage - large) / 2 - scale * start;
  }
  return Math.min(
    -scale * start,
    Math.max(stage - scale * (start + span), moved),
  );
}

/** A zoom as the stage holds it: whole at the least, no edge of the picture free while it covers the stage. */
export function clampZoom(zoom: Zoom, picture: Box, stage: Size): Zoom {
  const scale = scaleOf(zoom.scale);
  if (scale === 1) {
    return UNZOOMED;
  }
  return {
    scale,
    x: placed(zoom.x, scale, picture.x, picture.width, stage.width),
    y: placed(zoom.y, scale, picture.y, picture.height, stage.height),
  };
}

/** A zoom to a scale, the point of the picture under `at` staying there. */
export function zoomAround(zoom: Zoom, scale: number, at: Point): Zoom {
  const next = scaleOf(scale);
  const ratio = next / zoom.scale;
  return {
    scale: next,
    x: at.x - ratio * (at.x - zoom.x),
    y: at.y - ratio * (at.y - zoom.y),
  };
}

function middle(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Two fingers from where they began to where they are: the picture grows as they
 * spread and goes along with their middle, as from the zoom at their start.
 */
export function pinched(
  start: Zoom,
  from: readonly [Point, Point],
  to: readonly [Point, Point],
): Zoom {
  const scale = scaleOf(
    (start.scale * distance(...to)) / Math.max(1, distance(...from)),
  );
  const began = middle(...from);
  const now = middle(...to);
  return {
    scale,
    x: now.x - (scale / start.scale) * (began.x - start.x),
    y: now.y - (scale / start.scale) * (began.y - start.y),
  };
}

/**
 * Which way a finger swiped from where it went down: 1 to the next, as it went left,
 * -1 to the one before, as it went right; 0 for a move too short or too steep.
 */
export function swipeDirection(from: Point, to: Point): 1 | -1 | 0 {
  const x = to.x - from.x;
  if (Math.abs(x) <= SWIPE || Math.abs(x) <= Math.abs(to.y - from.y)) {
    return 0;
  }
  return x < 0 ? 1 : -1;
}

/** A double tap: a picture whole goes in close where it was tapped, one zoomed goes whole. */
export function tapZoom(zoom: Zoom, at: Point): Zoom {
  return zoom.scale > 1 ? UNZOOMED : zoomAround(zoom, TAP_ZOOM, at);
}

/** A wheel at a point: up zooms in, down zooms out, by how far it turned in CSS pixels. */
export function wheelZoom(zoom: Zoom, delta: number, at: Point): Zoom {
  return zoomAround(zoom, zoom.scale * Math.exp(-delta / WHEEL_PIXELS), at);
}

/** What the gesture of the viewer asks of its page. */
export interface ZoomPlace {
  /** The size of the stage now. */
  stage(): Size;
  /** The size of the picture that it shows now, as it is drawn; 0 by 0 while it loads. */
  picture(): Size;
  /** The zoom, shown. */
  show(zoom: Zoom): void;
  /** The next picture, 1, or the one before, -1, as a swipe goes. */
  step(direction: 1 | -1): void;
  /** The time now, in ms. */
  now(): number;
}

/** A finger, the mouse or a pen on the stage: where it began and where it is. */
interface Pointer {
  readonly from: Point;
  at: Point;
}

/**
 * The fingers on the stage of the viewer, as zoom, move and swipe: the page hands it
 * where each pointer went down, moved and went up, and the wheel.
 */
export class ZoomGesture {
  #zoom: Zoom = UNZOOMED;
  readonly #pointers = new Map<number, Pointer>();
  /** The zoom when the fingers began, and where the first of them went down. */
  #began: { readonly zoom: Zoom; readonly at: Point } = {
    zoom: UNZOOMED,
    at: { x: 0, y: 0 },
  };
  /** The zoom and the two fingers when a pinch began. */
  #pinch: { readonly zoom: Zoom; readonly from: [Point, Point] } | null = null;
  /** Whether the fingers of this gesture moved or pinched, which makes no tap of it. */
  #moved = false;
  #pinched = false;
  /** The last tap, for a double tap. */
  #tapped: { readonly time: number; readonly at: Point } | null = null;
  readonly #place: ZoomPlace;

  constructor(place: ZoomPlace) {
    this.#place = place;
  }

  /** The zoom now. */
  get zoom(): Zoom {
    return this.#zoom;
  }

  /** Whether a pointer is down on the stage. */
  get active(): boolean {
    return this.#pointers.size > 0;
  }

  #show(zoom: Zoom) {
    const stage = this.#place.stage();
    this.#zoom = clampZoom(
      zoom,
      containedBox(this.#place.picture(), stage),
      stage,
    );
    this.#place.show(this.#zoom);
  }

  /** The two fingers of a pinch, as they are now. */
  #two(): [Point, Point] {
    const [a, b] = [...this.#pointers.values()];
    return [(a as Pointer).at, (b as Pointer).at];
  }

  /** A pointer down; a second one begins a pinch, a third does nothing more. */
  down(id: number, at: Point): void {
    if (this.#pointers.size === 0) {
      this.#began = { zoom: this.#zoom, at };
      this.#moved = false;
      this.#pinched = false;
    }
    if (this.#pointers.size >= 2) {
      return;
    }
    this.#pointers.set(id, { from: at, at });
    if (this.#pointers.size === 2) {
      this.#pinch = { zoom: this.#zoom, from: this.#two() };
      this.#pinched = true;
    }
  }

  /** A pointer moved: two of them zoom, one moves a picture that is large. */
  move(id: number, at: Point): void {
    const pointer = this.#pointers.get(id);
    if (!pointer) {
      return;
    }
    const last = pointer.at;
    pointer.at = at;
    if (distance(pointer.from, at) > TAP_SLOP) {
      this.#moved = true;
    }
    if (this.#pinch && this.#pointers.size === 2) {
      this.#show(pinched(this.#pinch.zoom, this.#pinch.from, this.#two()));
      return;
    }
    if (this.#zoom.scale > 1) {
      this.#show({
        ...this.#zoom,
        x: this.#zoom.x + at.x - last.x,
        y: this.#zoom.y + at.y - last.y,
      });
    }
  }

  /** A pointer up: the end of a pinch, a swipe, a tap or a double tap. */
  up(id: number, at: Point): void {
    if (!this.#pointers.delete(id)) {
      return;
    }
    this.#pinch = null;
    if (this.#pointers.size > 0) {
      return;
    }
    const began = this.#began;
    if (this.#pinched) {
      if (this.#zoom.scale < NEAR_WHOLE) {
        this.#show(UNZOOMED);
      }
      return;
    }
    const swiped = swipeDirection(began.at, at);
    if (began.zoom.scale === 1 && swiped !== 0) {
      this.#tapped = null;
      this.#place.step(swiped);
      return;
    }
    if (this.#moved) {
      return;
    }
    const time = this.#place.now();
    const tapped = this.#tapped;
    if (
      tapped &&
      time - tapped.time <= DOUBLE_TAP_TIME &&
      distance(tapped.at, at) <= DOUBLE_TAP_DISTANCE
    ) {
      this.#tapped = null;
      this.#show(tapZoom(this.#zoom, at));
      return;
    }
    this.#tapped = { time, at };
  }

  /** A pointer the system took back, which ends no swipe and no tap. */
  cancel(id: number): void {
    this.#pointers.delete(id);
    this.#pinch = null;
  }

  /** A wheel or a pinch of a trackpad at a point. */
  wheel(delta: number, at: Point): void {
    this.#show(wheelZoom(this.#zoom, delta, at));
  }

  /** The stage resized: the zoom held to it. */
  fit(): void {
    this.#show(this.#zoom);
  }

  /** A new picture, or the viewer closed: whole, the fingers forgotten. */
  reset(): void {
    this.#pointers.clear();
    this.#pinch = null;
    this.#tapped = null;
    this.#zoom = UNZOOMED;
    this.#place.show(UNZOOMED);
  }
}
