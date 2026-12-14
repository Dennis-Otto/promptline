/**
 * What the hands do to the camera of the 3D view, from the pointers on it: with a
 * mouse, a left drag turns the model, a right or middle drag moves it, and the wheel
 * zooms; on a phone one finger turns it, and two fingers zoom by pinching and move it
 * together. Plain state, which the page feeds with its events and the tests with
 * numbers.
 */

/** What a gesture does to the camera. */
export type Gesture =
  | { readonly kind: "turn"; readonly dx: number; readonly dy: number }
  | { readonly kind: "pan"; readonly dx: number; readonly dy: number }
  | { readonly kind: "zoom"; readonly factor: number };

/** A pointer on the view: where it is, and whether it moves the model or turns it. */
interface Held {
  x: number;
  y: number;
  readonly touch: boolean;
  readonly pans: boolean;
}

/** How much a pixel of the wheel zooms, as a power of e. */
export const WHEEL_RATE = 0.0015;

/** The zoom of a turn of the wheel, by its delta in pixels, or in lines of 16 pixels each. */
export function wheelGesture(deltaY: number, lines: boolean): Gesture {
  return {
    kind: "zoom",
    factor: Math.exp(deltaY * (lines ? 16 : 1) * WHEEL_RATE),
  };
}

/** The pointers on the view, and what their moves do. */
export class Gestures {
  private readonly held = new Map<number, Held>();

  /** How many pointers are on the view. */
  get count(): number {
    return this.held.size;
  }

  /** A pointer comes down: a mouse by its button, 0 the left one, or a finger. */
  down(id: number, x: number, y: number, button: number, touch: boolean) {
    this.held.set(id, { x, y, touch, pans: !touch && button !== 0 });
  }

  /** A pointer leaves the view, or lifts. */
  up(id: number): void {
    this.held.delete(id);
  }

  /** A pointer moves: what that does, none for a pointer that isn't down. */
  move(id: number, x: number, y: number): Gesture[] {
    const held = this.held.get(id);
    if (!held) {
      return [];
    }
    const fingers = [...this.held.entries()].filter(([, each]) => each.touch);
    if (held.touch && fingers.length >= 2) {
      const [first, second] = [
        (fingers[0] as [number, Held])[1],
        (fingers[1] as [number, Held])[1],
      ];
      if (held !== first && held !== second) {
        // A finger beyond the first two moves nothing.
        held.x = x;
        held.y = y;
        return [];
      }
      const before = pair(first, second);
      held.x = x;
      held.y = y;
      const after = pair(first, second);
      return [
        { kind: "zoom", factor: before.apart / Math.max(after.apart, 1) },
        { kind: "pan", dx: after.x - before.x, dy: after.y - before.y },
      ];
    }
    const [dx, dy] = [x - held.x, y - held.y];
    held.x = x;
    held.y = y;
    return [{ kind: held.pans ? "pan" : "turn", dx, dy }];
  }
}

/** The middle of two fingers and how far apart they are. */
function pair(
  first: Held,
  second: Held,
): { x: number; y: number; apart: number } {
  return {
    x: (first.x + second.x) / 2,
    y: (first.y + second.y) / 2,
    apart: Math.hypot(first.x - second.x, first.y - second.y),
  };
}
