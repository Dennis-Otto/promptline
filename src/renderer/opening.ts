/**
 * A project that was just opened, until the window shows all of it. Drawn at once with
 * all its panels, a drawing of 10,000 paths held up a laptop for five seconds before
 * anything showed, and no click was answered meanwhile. Here the canvas draws it in
 * parts, each as much as a frame may take, so that the first show at once and the page
 * answers between them; then what the panels and the clicks ask of every object is
 * worked out, a bit at a time, and last the panels show the drawing, once and whole.
 * Nothing that is still to come is needed for a step: whatever asks for it before works
 * it out itself, as it did when nothing came before it.
 */

/** How long one part of the work may hold up the page, in ms. */
export const PART_MS = 40;

/** How long the page waits at most, once all is drawn, for what the thread that read the project works out, in ms. */
export const AHEAD_LONGEST = 3000;

/** When the parts come: the time, the next frame, and the next moment that the page is free. */
export interface OpeningPace {
  now(): number;
  frame(run: () => void): void;
  soon(run: () => void): void;
}

/** The pace of the page, whose hidden window draws no frame, but goes on. */
export function pagePace(
  frame: (run: () => void) => void,
  now: () => number = () => performance.now(),
): OpeningPace {
  return { now, frame, soon: (run) => setTimeout(run) };
}

/** What an opening does. */
export interface OpeningWork {
  /** Draws the next part, as long as part() lets it; whether all is drawn. One that waits, as for a drag to end, draws nothing. */
  draw(): boolean;
  /** What follows once all is drawn, each step until `enough` says so; whether it is done. */
  readonly follow: readonly ((enough: () => boolean) => boolean)[];
  /** Shows the drawing in the panels too, once all of it is known. */
  settle(): void;
}

/** An opening that goes on, and how many of the steps that follow it did. */
interface Run {
  readonly work: OpeningWork;
  follows: number;
}

export class Opening {
  readonly #pace: OpeningPace;
  /** The opening that goes on, which ends one that another took the place of. */
  #run: Run | null = null;
  #drawing = false;
  #ahead = false;
  #drawn = 0;

  constructor(pace: OpeningPace) {
    this.#pace = pace;
  }

  /** Whether some of the drawing is still to be drawn. */
  get drawing(): boolean {
    return this.#drawing;
  }

  /** Whether the panels still wait for the drawing. */
  get settling(): boolean {
    return this.#run !== null;
  }

  /** Begins with a drawing: the caller draws its first part right after. */
  begin(work: OpeningWork): void {
    const run = { work, follows: 0 };
    this.#run = run;
    this.#drawing = true;
    this.#ahead = false;
    this.#next(run);
  }

  /** What the thread worked out came, or won't come: what follows the drawing needn't wait for it. */
  aheadCame(): void {
    this.#ahead = true;
  }

  /** The drawing drew all of itself, as in one part. */
  drew(): void {
    this.#drawing = false;
  }

  /** Ends without what is left, as another drawing takes its place, which shows whole at once. */
  end(): void {
    this.#run = null;
    this.#drawing = false;
  }

  /** Says whether a part that starts now has taken long enough. */
  part(): () => boolean {
    const started = this.#pace.now();
    return () => this.#pace.now() - started >= PART_MS;
  }

  /** The next part once the frame of the one before is on the screen: drawn within that frame, it would hold it back. */
  #next(run: Run): void {
    this.#pace.frame(() => this.#pace.soon(() => this.#draw(run)));
  }

  #draw(run: Run): void {
    if (this.#run !== run) {
      return;
    }
    if (this.#drawing && run.work.draw()) {
      this.#drawing = false;
    }
    if (this.#drawing) {
      this.#next(run);
    } else {
      this.#drawn = this.#pace.now();
      this.#pace.soon(() => this.#follow(run));
    }
  }

  #follow(run: Run): void {
    if (this.#run !== run) {
      return;
    }
    if (!this.#ahead && this.#pace.now() - this.#drawn < AHEAD_LONGEST) {
      this.#pace.frame(() => this.#follow(run));
      return;
    }
    const next = run.work.follow[run.follows];
    if (!next) {
      this.#run = null;
      run.work.settle();
      return;
    }
    if (next(this.part())) {
      run.follows += 1;
    }
    this.#pace.soon(() => this.#follow(run));
  }
}
