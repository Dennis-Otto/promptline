/**
 * A drawing that the canvas draws in parts, each over the picture of those before it. A
 * change on the way, such as a zoom or a step, begins it anew, as it changes what every
 * part draws; the picture of the drawing before then shows until the new one has caught
 * up with it, so that nothing that showed goes away again.
 */
import type { DrawingRun, Drawn } from "./draw.ts";
import type { KitImage, Surface } from "./kit.ts";
import { type Scene, type Scenes, sameView } from "./scene.ts";
import type { View } from "./view.ts";

/** A drawing in parts: where it draws, what it shows, and what is left of it. */
interface Going {
  readonly surface: Surface;
  readonly view: View;
  readonly shows: readonly unknown[];
  readonly run: DrawingRun;
  /** The picture of its parts while the drawing before it shows; null once its own does. */
  behind: KitImage | null;
  took: number;
}

/** What a part drew: how much of the drawing, whether all, and the picture to show instead. */
export interface PartDrawn {
  readonly drawn: Drawn;
  readonly done: boolean;
  /** The picture of the drawing before, which shows more than the parts so far; null for none. */
  readonly over: Scene | null;
}

export class Parts {
  #going: Going | null = null;
  /** Whether the scenes have a picture of the parts, or of a change of it, to show. */
  #shown = false;
  readonly #now: () => number;

  /** @param now the time in ms, for how long the parts took. */
  constructor(now: () => number = () => performance.now()) {
    this.#now = now;
  }

  /**
   * Draws the next part onto the surface: of the drawing before this part where it
   * shows the same in the same view on the same surface, else of one that `begin` begins.
   *
   * @param enough says when the part has taken long enough
   * @param put draws the picture of the parts before onto the surface
   * @param of the tab that is drawn, whose picture the scenes keep
   * @param flush how long the last drawing took to reach the screen, in ms
   */
  next(
    scenes: Scenes,
    surface: Surface,
    view: View,
    shows: readonly unknown[],
    begin: () => DrawingRun,
    enough: () => boolean,
    put: (image: KitImage) => void,
    of: unknown,
    flush = 0,
  ): PartDrawn {
    const started = this.#now();
    const own = scenes.shown(surface, shows, view);
    const picture = this.#fits(surface, view, shows)
      ? (this.#going?.behind ?? own?.image)
      : undefined;
    let going = this.#going;
    if (going && picture) {
      put(picture);
    } else {
      going?.run.stop();
      going?.behind?.delete();
      going = { surface, view, shows, run: begin(), behind: null, took: 0 };
      this.#going = going;
    }
    const done = going.run.go(enough);
    const { drawn } = going.run;
    going.took += this.#now() - started;
    going.behind?.delete();
    going.behind = null;
    // The picture of the drawing before the change that began it anew.
    const before = this.#shown && !own ? scenes.latest(surface) : null;
    if (!done && before && before.drawn.objects > drawn.objects) {
      going.behind = surface.makeImageSnapshot();
      return { drawn: before.drawn, done, over: before };
    }
    scenes.drew(
      surface,
      view,
      drawn,
      shows,
      done ? going.took + flush : Number.POSITIVE_INFINITY,
      of,
    );
    this.#shown = !done;
    if (done) {
      this.#going = null;
    }
    return { drawn, done, over: null };
  }

  /** Whether the next part goes on with the parts before it. */
  #fits(surface: Surface, view: View, shows: readonly unknown[]): boolean {
    const going = this.#going;
    return (
      going !== null &&
      going.surface === surface &&
      sameView(going.view, view) &&
      going.shows.every((each, at) => each === shows[at])
    );
  }

  /** Gives up the drawing in parts, as for another drawing or one that is drawn at once. */
  drop(): void {
    this.#going?.run.stop();
    this.#going?.behind?.delete();
    this.forget();
  }

  /** Forgets it without freeing anything, as after CanvasKit was made anew. */
  forget(): void {
    this.#going = null;
    this.#shown = false;
  }
}
