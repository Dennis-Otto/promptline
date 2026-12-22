/**
 * The fingers on the canvas of the phone: one moves it, two zoom it about their middle,
 * a tap points at an object, and a double tap fits the canvas and points at nothing. The
 * page hands over where each finger went down, moved and lifted, measured from what the
 * fingers don't move, so that the canvas goes along with them.
 */
import { panView, pinchView, type Spot, type View } from "./view.ts";

/** How far a finger goes before a tap is a move, in CSS pixels. */
const TAP_SLOP = 8;

/** How long a finger may stay down for a tap, in ms. */
const TAP_TIME = 400;

/** How long after a tap, and how far from it, another makes it a double tap, in ms and CSS pixels. */
const DOUBLE_TAP_TIME = 300;
const DOUBLE_TAP_DISTANCE = 30;

/** What the fingers ask of the page. */
export interface FingerPlace {
  /** The view of the canvas now; null while it has none. */
  view(): View | null;
  /** The view as the fingers move it, many times a second. */
  move(view: View): void;
  /** The last finger lifted after the fingers moved the view. */
  rest(): void;
  /** A double tap: the canvas fitted, whose view the fingers go on from. */
  fit(): void;
  /** A tap that no second one followed. */
  tap(at: Spot): void;
  /** The time now, in ms. */
  now(): number;
  /** Runs something later, unless the function that it gives takes it back. */
  later(run: () => void, ms: number): () => void;
}

function apart(a: Spot, b: Spot): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

/** The fingers on the canvas, as the page hands them over. */
export class CanvasFingers {
  readonly #place: FingerPlace;
  /** Where each finger is now, in the order in which they came. */
  readonly #fingers = new Map<number, Spot>();
  /** Where they and the view were as the last of them came or went. */
  #start: { readonly view: View; readonly spots: [number, Spot][] } | null =
    null;
  /** Whether the fingers moved the view since the first of them went down. */
  #moved = false;
  /** When the one finger went down that may still make a tap. */
  #touched: number | null = null;
  /** The last tap, whose object is pointed at once no second tap follows. */
  #tapped: {
    readonly at: Spot;
    readonly time: number;
    readonly forget: () => void;
  } | null = null;

  constructor(place: FingerPlace) {
    this.#place = place;
  }

  #begin() {
    const view = this.#place.view();
    this.#start = view ? { view, spots: [...this.#fingers] } : null;
  }

  /** A finger went down. */
  down(id: number, at: Spot): void {
    this.#fingers.set(id, at);
    this.#touched = null;
    if (this.#fingers.size === 1) {
      this.#moved = false;
      const time = this.#place.now();
      const last = this.#tapped;
      this.#tapped = null;
      if (
        last &&
        time - last.time <= DOUBLE_TAP_TIME &&
        apart(last.at, at) <= DOUBLE_TAP_DISTANCE
      ) {
        last.forget();
        this.#place.fit();
      } else {
        this.#touched = time;
      }
    }
    this.#begin();
  }

  /** A finger moved: one moves the view once it went further than a tap does, two zoom it. */
  move(id: number, at: Spot): void {
    if (!this.#fingers.has(id)) {
      return;
    }
    this.#fingers.set(id, at);
    const start = this.#start;
    if (!start) {
      return;
    }
    const [one, two] = start.spots as [[number, Spot], [number, Spot]?];
    const now = (finger: [number, Spot]) =>
      this.#fingers.get(finger[0]) as Spot;
    if (two) {
      this.#moved = true;
      this.#place.move(
        pinchView(start.view, [one[1], two[1]], [now(one), now(two)]),
      );
    } else if (this.#moved || apart(one[1], at) >= TAP_SLOP) {
      this.#moved = true;
      this.#place.move(panView(start.view, one[1], at));
    }
  }

  /** A finger lifted, which ends a move or makes a tap. */
  up(id: number, at: Spot): void {
    const touched = this.#touched;
    this.cancel(id);
    const time = this.#place.now();
    if (touched !== null && !this.#moved && time - touched < TAP_TIME) {
      this.#tapped = {
        at,
        time,
        forget: this.#place.later(() => this.#place.tap(at), DOUBLE_TAP_TIME),
      };
    }
  }

  /** A finger that the system took, such as for its own gesture: a move ends, no tap. */
  cancel(id: number): void {
    if (!this.#fingers.delete(id)) {
      return;
    }
    this.#touched = null;
    this.#begin();
    if (this.#fingers.size === 0 && this.#moved) {
      this.#place.rest();
    }
  }
}
