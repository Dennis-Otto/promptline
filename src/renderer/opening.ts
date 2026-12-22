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

/**
 * How long a part of the drawing may take at most where the frame around it takes long, as
 * where a canvas without a graphics card puts the picture of the parts before under it: a
 * part of twice that time, so that the drawing doesn't take much longer than at once.
 */
export const PART_MOST = 100;

/** How long what follows the drawing waits at most for what the thread that read the project works out, in ms. */
export const AHEAD_LONGEST = 3000;

/** How long each bit of the rest of the work takes, once the panels show the project, in ms: a scroll or a drag finds its frame between them. */
export const REST_MS = 8;

/** What a step says where the next needs what the thread that read the project worked out. */
export const AHEAD = "ahead";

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
  /** Draws the next part, as long as part() lets it, and says drew() with the last. One that waits, as for a drag to end, draws nothing. */
  draw(): void;
  /** What follows once all is drawn, a bit for each step of what it returns; a step that says AHEAD waits for what the thread worked out. */
  follow(): Iterator<typeof AHEAD | undefined>;
  /** Shows the drawing in the panels too, once all of it is known. */
  settle(): void;
  /** What a step of all objects would ask of each, worked out while the user looks on, a bit for each step. */
  rest(): Iterator<undefined>;
}

/** An opening that goes on. */
interface Run {
  readonly work: OpeningWork;
}

/** What follows a drawing, bit by bit. */
type Follows = ReturnType<OpeningWork["follow"]>;

export class Opening {
  readonly #pace: OpeningPace;
  /** The opening that goes on, which ends one that another took the place of. */
  #run: Run | null = null;
  /** The rest of its work, once it settled. */
  #rest: Iterator<undefined> | null = null;
  #drawing = false;
  #ahead = false;
  /** How long the frame around the last part took beyond the part, in ms. */
  #around = 0;
  /** How long the last part took so far. */
  #took = 0;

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
    const run: Run = { work };
    this.#run = run;
    this.#rest = null;
    this.#drawing = true;
    this.#ahead = false;
    this.#around = 0;
    this.#next(run);
  }

  /** What the thread worked out came, or won't come: nothing waits for it any longer. */
  aheadCame(): void {
    this.#ahead = true;
  }

  /** All is drawn. */
  drew(): void {
    this.#drawing = false;
  }

  /** Ends without what is left, as another drawing takes its place, which shows whole at once. */
  end(): void {
    this.#run = null;
    this.#rest = null;
    this.#drawing = false;
  }

  /** Says whether a part that starts now has taken long enough. */
  part(): () => boolean {
    const started = this.#pace.now();
    const most = Math.min(PART_MOST, Math.max(PART_MS, 2 * this.#around));
    return () => {
      this.#took = this.#pace.now() - started;
      return this.#took >= most;
    };
  }

  /** The next part once the frame of the one before is on the screen: drawn within that frame, it would hold it back. */
  #next(run: Run): void {
    this.#pace.frame(() => this.#pace.soon(() => this.#draw(run)));
  }

  #draw(run: Run): void {
    if (this.#run !== run) {
      return;
    }
    if (this.#drawing) {
      const started = this.#pace.now();
      this.#took = 0;
      run.work.draw();
      this.#around = this.#pace.now() - started - this.#took;
      this.#next(run);
    } else {
      this.#around = 0;
      this.#follow(run, run.work.follow());
    }
  }

  #follow(run: Run, follows: Follows): void {
    if (this.#run !== run) {
      return;
    }
    const enough = this.part();
    do {
      const step = follows.next();
      if (step.done) {
        this.#run = null;
        run.work.settle();
        const rest = run.work.rest();
        this.#rest = rest;
        this.#pace.frame(() => this.#resting(rest));
        return;
      }
      if (step.value === AHEAD) {
        this.#wait(run, follows, this.#pace.now());
        return;
      }
    } while (!enough());
    this.#pace.soon(() => this.#follow(run, follows));
  }

  /** The next bit of the rest, a little each time that the page is free. */
  #resting(rest: Iterator<undefined>): void {
    const started = this.#pace.now();
    while (this.#rest === rest) {
      if (rest.next().done) {
        this.#rest = null;
      } else if (this.#pace.now() - started >= REST_MS) {
        this.#pace.soon(() => this.#resting(rest));
        return;
      }
    }
  }

  /** Goes on once what the thread worked out came, or doesn't come for too long. */
  #wait(run: Run, follows: Follows, since: number): void {
    if (this.#ahead || this.#pace.now() - since >= AHEAD_LONGEST) {
      this.#follow(run, follows);
    } else {
      this.#pace.frame(() => this.#wait(run, follows, since));
    }
  }
}
