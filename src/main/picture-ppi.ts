/**
 * Pictures kept at 500 pixels per inch of the size that they lie at: after a step that
 * places a generated picture or makes one another size, the window makes it again from
 * the picture that it came as, in the background, while the chat and the window go on,
 * as the bar above the canvas shows. First by Lanczos, in a moment, so that the picture
 * has its 500 pixels per inch at once; then, where it grew, by the model that makes
 * pictures sharp, which takes minutes and makes up its detail. Each change becomes part
 * of the step that asked for it, so that undo takes them back as one; where another
 * step came between, it is a step of its own. Nothing is made while the user undoes,
 * and an export waits until every picture has its 500 pixels per inch.
 *
 * A picture that was engraved is engraved again the same way where a step changed its
 * size: its dots would grow or shrink with it otherwise, and lie farther apart or closer
 * than the lines of the machine, so that the laser burns it pale or all black.
 */
import type { DepthLook } from "../shared/depth-look.ts";
import type { Raster } from "../shared/document/dither.ts";
import type { Transaction } from "../shared/document/history.ts";
import { pictureSize } from "../shared/document/image.ts";
import {
  type Document,
  type Picture,
  withOnly,
} from "../shared/document/model.ts";
import type { Operation } from "../shared/document/operations.ts";
import {
  engravingStale,
  modelWorth,
  ppiSize,
  ppiStale,
  ppiWay,
  sharpLabel,
} from "../shared/document/ppi.ts";
import { srcPixels } from "../shared/document/sharpness.ts";
import type { GeometryRequest } from "../shared/geometry-request.ts";
import { DepthModelError } from "./depth-model.ts";
import type { AskGeometry } from "./geometry.ts";

/** How long after the last step the window starts on the pictures, in ms: a drag of many steps makes them once. */
export const PPI_SETTLE = 300;

/**
 * How long an export waits for the pictures being brought to 500 pixels per inch, in
 * ms: longer than the window may take for one, so that only a window that hangs
 * lets it go on without them.
 */
export const PPI_EXPORT_WAIT = 120_000;

/** What keeping pictures at 500 pixels per inch needs of the app. */
export interface PpiHost {
  readonly history: {
    readonly document: Document;
    readonly steps: readonly Transaction[];
    readonly canRedo: boolean;
    commit(transaction: Transaction): Document;
    extend(step: Transaction, operations: readonly Operation[]): boolean;
  };
  /** The window, which makes the pixels; none where it isn't open. */
  readonly geometry?: AskGeometry | undefined;
  /** The model that makes pictures sharp, downloaded at its first use; without it, Lanczos alone. */
  readonly upscaleModel?:
    | {
        bytes(
          progress: (received: number, total: number) => void,
        ): Promise<unknown>;
      }
    | undefined;
  /** The lines per mm of the machine of a document, which an engraving takes; none where no machine is named. */
  readonly lines?: ((document: Document) => number | undefined) | undefined;
  /** Shows the window how it comes along, in the bar above the canvas. */
  readonly showDepth?: ((look: DepthLook | null) => void) | undefined;
  /** Tells the windows of the document after a change. */
  readonly changed: (document: Document) => void;
  readonly wait?: ((run: () => void, ms: number) => unknown) | undefined;
  readonly forget?: ((timer: unknown) => void) | undefined;
}

/** Where a picture stands: brought to 500 pixels per inch soon, made sharp by the model, or neither. */
export type PpiState = "making" | "sharpening" | null;

/** The keeper of the pictures at 500 pixels per inch. */
export interface PpiKeeper {
  /** Hears of a step that the history committed: the pictures that it left with other pixels are made soon. */
  committed(step: Transaction): void;
  /**
   * Resolves once every picture has its 500 pixels per inch, true; false where `most`
   * ms passed first. The model may still make one sharper after; a picture that the
   * window can't make doesn't hold it up.
   */
  settled(most?: number): Promise<boolean>;
  /** Whether a picture is being brought to 500 pixels per inch, or waits for it: what settled waits for. */
  busy(): boolean;
  /** Where a picture stands. */
  state(id: string): PpiState;
}

/** The pixels of a data URL, by its header. */
const pixelsOf = (src: string) => srcPixels(src, pictureSize);

/** A picture that the model makes sharp once Lanczos made it: what it is made from, at which pixels, and the step that it joins. */
interface Sharpen {
  readonly unscaled: string;
  readonly width: number;
  readonly height: number;
  readonly joins: Transaction | undefined;
}

export function ppiKeeper(host: PpiHost): PpiKeeper {
  const wait =
    host.wait ?? ((run: () => void, ms: number) => setTimeout(run, ms));
  const forget =
    host.forget ??
    ((timer: unknown) => clearTimeout(timer as ReturnType<typeof setTimeout>));
  const history = host.history;
  let timer: unknown = null;
  let running = false;
  // Whether a picture is being brought to 500 pixels per inch now, which an export waits for.
  let making = false;
  let committing = false;
  // The newest step that the history committed, which a change joins where it is still the newest.
  let cause: Transaction | null = null;
  // What the window couldn't make, by picture, its pixels and what it is made from: not tried again.
  const failed = new Set<string>();
  const sharpen = new Map<string, Sharpen>();
  let waiters: (() => void)[] = [];
  const keyOf = (picture: Picture, how: string) => {
    const aim = ppiSize(picture);
    return `${how} ${picture.id} ${aim.width}x${aim.height} ${(picture.unscaled as string).length}`;
  };
  // A picture that keeps its 500 pixels per inch, by its id; undefined where the user
  // deleted it or put another in its place meanwhile.
  const picture = (id: string) => {
    const object = history.document.objects[id];
    return object?.kind === "image" && object.unscaled !== undefined
      ? object
      : undefined;
  };
  const waiting = () =>
    ppiStale(history.document, pixelsOf).filter(
      (id) => !failed.has(keyOf(picture(id) as Picture, "local")),
    );
  // An engraving that the window couldn't make isn't tried again for the same size.
  const dotsOf = (id: string) => {
    const { width, height } = history.document.objects[id] as Picture;
    return `dots ${id} ${width}x${height}`;
  };
  // The engravings whose dots a step stretched, which the window engraves again.
  const stretched = () =>
    engravingStale(
      history.document,
      pixelsOf,
      host.lines?.(history.document),
    ).filter((id) => !failed.has(dotsOf(id)));
  // A picture that the model makes sharp still, as Lanczos left it; others are forgotten.
  const sharpening = (id: string, entry: Sharpen) => {
    const now = picture(id);
    const aim = now && ppiSize(now);
    return (
      now !== undefined &&
      now.unscaled === entry.unscaled &&
      aim?.width === entry.width &&
      aim.height === entry.height &&
      !failed.has(keyOf(now, "model"))
    );
  };
  // What the window couldn't make isn't tried again for the same pixels, and the bar says
  // so; a picture deleted meanwhile failed nothing, and the bar goes.
  const gaveUp = (id: string, how: "local" | "model") => {
    const now = picture(id);
    if (now) {
      failed.add(keyOf(now, how));
    }
    host.showDepth?.(now ? { kind: "failed", reason: "window" } : null);
  };
  // Whether a picture waits for its 500 pixels per inch, which a window will make.
  const pending = () =>
    host.geometry !== undefined &&
    !history.canRedo &&
    (waiting().length > 0 || stretched().length > 0);
  const busy = () => timer !== null || making || pending();
  const release = () => {
    if (!busy()) {
      const told = waiters;
      waiters = [];
      for (const resolve of told) {
        resolve();
      }
    }
  };
  const schedule = () => {
    if (timer !== null) {
      forget(timer);
    }
    timer = wait(() => {
      timer = null;
      void run();
    }, PPI_SETTLE);
  };

  /**
   * Asks the window for a picture made anew, and commits it where the picture is still
   * the one asked, as part of the step that it joins where that is still the newest. The
   * label that the window gave it; undefined where it changed nothing.
   */
  const ask = async (
    asked: Picture,
    request: GeometryRequest,
    joins: Transaction | undefined | null,
  ): Promise<string | undefined> => {
    const answer = await (host.geometry as AskGeometry)(
      request,
      // The picture alone, not the megabytes of every other picture of the document.
      withOnly(history.document, [asked.id]),
    );
    if (!answer || "unavailable" in answer) {
      throw new Error("the window made no picture");
    }
    // A picture changed meanwhile, or undone, waits for the next round, as it is then.
    if (history.document.objects[asked.id] !== asked || history.canRedo) {
      host.showDepth?.(null);
      return undefined;
    }
    committing = true;
    try {
      if (
        !(
          joins &&
          history.steps.at(-1) === joins &&
          history.extend(joins, answer.operations)
        )
      ) {
        history.commit({
          label: answer.label,
          author: { kind: "user" },
          operations: answer.operations,
        });
      }
    } finally {
      committing = false;
    }
    host.changed(history.document);
    return answer.label;
  };

  /**
   * Has the window bring a picture to 500 pixels per inch, one way. The step that the
   * change is part of, and whether the model made it sharp, which the window does at
   * once where it has what the model made of it before; undefined where it changed
   * nothing.
   */
  const make = async (
    asked: Picture,
    method: "model" | "local",
    joins: Transaction | undefined | null,
  ): Promise<{ step: Transaction; sharp: boolean } | undefined> => {
    const aim = ppiSize(asked);
    const label = await ask(
      asked,
      {
        kind: "ppi",
        ids: [asked.id],
        width: aim.width,
        height: aim.height,
        method,
      },
      joins,
    );
    if (label === undefined) {
      return undefined;
    }
    const sharp = label === sharpLabel(asked.name);
    host.showDepth?.({
      kind: "ppi-done",
      name: asked.name,
      method: sharp ? "model" : "local",
    });
    return { step: history.steps.at(-1) as Transaction, sharp };
  };

  /** Brings a picture to 500 pixels per inch by Lanczos, and has the model make it sharp after where it grew. */
  const bring = async (id: string) => {
    const asked = picture(id) as Picture;
    const joins = cause;
    host.showDepth?.({ kind: "ppi", name: asked.name, done: 0, total: 0 });
    const made = await make(asked, "local", joins);
    const own = pixelsOf(asked.unscaled as string);
    const aim = ppiSize(asked);
    if (
      made !== undefined &&
      !made.sharp &&
      host.upscaleModel &&
      own &&
      ppiWay(own, aim) === "model" &&
      modelWorth(asked)
    ) {
      sharpen.set(id, {
        unscaled: asked.unscaled as string,
        ...aim,
        joins: made.step,
      });
    }
  };

  /** Makes a picture sharp by the model, where the model comes. */
  const sharp = async (id: string, entry: Sharpen) => {
    try {
      await (host.upscaleModel as NonNullable<PpiHost["upscaleModel"]>).bytes(
        (received, total) =>
          host.showDepth?.({ kind: "upscale-download", received, total }),
      );
    } catch (error) {
      if (!(error instanceof DepthModelError)) {
        throw error;
      }
      // Offline: the picture keeps what Lanczos made.
      sharpen.delete(id);
      host.showDepth?.(null);
      return;
    }
    // The first download takes a while, in which the user may have deleted the picture
    // or made it another size: the next round forgets it, and goes on with the others.
    if (!sharpening(id, entry)) {
      host.showDepth?.(null);
      return;
    }
    const asked = picture(id) as Picture;
    host.showDepth?.({ kind: "ppi", name: asked.name, done: 0, total: 0 });
    if ((await make(asked, "model", entry.joins)) !== undefined) {
      sharpen.delete(id);
    }
  };

  /** Engraves a picture again as it is engraved, at the size that it has now. */
  const engraveAgain = async (id: string) => {
    const asked = history.document.objects[id] as Picture;
    let made: string | undefined;
    try {
      made = await ask(
        asked,
        { kind: "engrave", ids: [id], raster: asked.raster as Raster },
        cause,
      );
    } catch {
      // The picture keeps the engraving that it has.
      made = asked.name;
    }
    // Neither an engraving that failed nor one of other dots than asked is asked again.
    if (made !== undefined && stretched().includes(id)) {
      failed.add(dotsOf(id));
    }
  };

  /**
   * Brings the pictures that wait to 500 pixels per inch, one after the other, and
   * engraves again those whose dots a step stretched, then has the model make them
   * sharp, until none waits or the user undoes.
   */
  const run = async () => {
    if (running) {
      return;
    }
    running = true;
    try {
      while (host.geometry && !history.canRedo) {
        const next = waiting()[0];
        if (next !== undefined) {
          making = true;
          try {
            await bring(next);
          } catch {
            gaveUp(next, "local");
          }
          continue;
        }
        const dots = stretched()[0];
        if (dots !== undefined) {
          making = true;
          await engraveAgain(dots);
          continue;
        }
        making = false;
        release();
        const [id, entry] = [...sharpen].find(([each, wanted]) => {
          if (sharpening(each, wanted)) {
            return true;
          }
          sharpen.delete(each);
          return false;
        }) ?? [undefined, undefined];
        if (id === undefined) {
          break;
        }
        try {
          await sharp(id, entry as Sharpen);
        } catch {
          gaveUp(id, "model");
          sharpen.delete(id);
        }
      }
    } finally {
      running = false;
      making = false;
      release();
    }
  };

  return {
    committed(step) {
      if (committing) {
        return;
      }
      cause = step;
      if (waiting().length > 0 || stretched().length > 0 || sharpen.size > 0) {
        schedule();
      }
    },
    busy,
    settled(most) {
      if (!busy()) {
        return Promise.resolve(true);
      }
      // A picture that waits with no round to come, as in a project just opened.
      if (timer === null && !running) {
        void run();
      }
      return new Promise((resolve) => {
        const later =
          most === undefined ? null : wait(() => resolve(false), most);
        waiters.push(() => {
          if (later !== null) {
            forget(later);
          }
          resolve(true);
        });
      });
    },
    state(id) {
      if (waiting().includes(id)) {
        return "making";
      }
      const entry = sharpen.get(id);
      return entry && sharpening(id, entry) ? "sharpening" : null;
    },
  };
}
