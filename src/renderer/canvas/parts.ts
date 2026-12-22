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

/** A drawing in parts: where it draws, what it shows, what is left of it and the picture of its parts so far. */
interface Going {
  readonly surface: Surface;
  readonly view: View;
  readonly shows: readonly unknown[];
  readonly run: DrawingRun;
  readonly picture: KitImage;
  /** The scene that has the picture, which shows it; null while the drawing before it shows. */
  readonly scene: Scene | null;
  readonly took: number;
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
   * @param start starts the part once the picture of those before lies there, and gives what says when it has taken long enough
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
    start: () => () => boolean,
    put: (image: KitImage) => void,
    of: unknown,
    flush = 0,
  ): PartDrawn {
    const started = this.#now();
    const going = this.#fitting(scenes, surface, view, shows);
    if (going) {
      put(going.picture);
    } else {
      this.#free();
    }
    const run = going?.run ?? begin();
    const done = run.go(start());
    const { drawn } = run;
    const took = (going?.took ?? 0) + this.#now() - started;
    if (going && !going.scene) {
      going.picture.delete();
    }
    // The picture of the drawing before the change that began it anew.
    const before = this.#shown && !going?.scene ? scenes.latest(surface) : null;
    const on = { surface, view, shows, run, took };
    if (!done && before && before.drawn.objects > drawn.objects) {
      const picture = surface.makeImageSnapshot();
      this.#going = { ...on, picture, scene: null };
      return { drawn: before.drawn, done, over: before };
    }
    scenes.drew(
      surface,
      view,
      drawn,
      shows,
      done ? took + flush : Number.POSITIVE_INFINITY,
      of,
    );
    const scene = scenes.latest(surface);
    this.#shown = !done;
    this.#going =
      !scene || done ? null : { ...on, picture: scene.image, scene };
    return { drawn, done, over: null };
  }

  /** What goes on where the next part shows the same in the same view on the same surface, and its picture is still there; else null. */
  #fitting(
    scenes: Scenes,
    surface: Surface,
    view: View,
    shows: readonly unknown[],
  ): Going | null {
    const going = this.#going;
    return going &&
      going.surface === surface &&
      sameView(going.view, view) &&
      going.shows.every((each, at) => each === shows[at]) &&
      (!going.scene || going.scene === scenes.latest(surface))
      ? going
      : null;
  }

  /** Gives up what goes on, and frees what it holds; a scene keeps its picture. */
  #free(): void {
    const going = this.#going;
    this.#going = null;
    going?.run.stop();
    if (going && !going.scene) {
      going.picture.delete();
    }
  }

  /**
   * Gives up the drawing in parts, as for another drawing, and the picture of its parts:
   * a tab chosen again shows the picture kept of it, which has to be whole.
   */
  drop(scenes: Scenes): void {
    this.#free();
    if (this.#shown) {
      scenes.forgetLatest();
    }
    this.forget();
  }

  /** Forgets it without freeing anything, as after CanvasKit was made anew. */
  forget(): void {
    this.#going = null;
    this.#shown = false;
  }
}
