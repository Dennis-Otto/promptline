/**
 * The pictures that CanvasKit decoded for the drawings of the window, each at the size
 * that a drawing shows it, as docs/decisions/0532-pictures-at-the-size-the-view-shows.md
 * decides. A picture of 500 PPI has millions of pixels, of which the canvas shows a few
 * hundred thousand: kept whole, forty of them took more than the bytes that the window
 * kept, so that every drawing decoded every one of them again, and CanvasKit's memory
 * of at most 2 GB ran out. Each picture comes at a level instead, its pixels halved as
 * often as it still shows no larger than them, decoded off the page by a worker; only
 * a drawing that shows it at its own pixels or larger, or an export, takes it whole.
 *
 * As many levels stay as fit into PICTURE_BYTES; those that the last drawing didn't
 * show go first, the one shown longest ago first, and none that it showed, so that a
 * drawing never pushes out what it needs itself and decodes it again and again.
 */
import type { KitImage } from "./kit.ts";

/** How many bytes of pixels the decoded pictures take at most, together. */
export const PICTURE_BYTES = 192 * 1024 * 1024;

/** The longer side, in pixels, below which a picture isn't halved any further. */
export const LEAST_SIDE = 256;

/**
 * How many times a picture is halved for a drawing that shows its longer side at
 * `drawn` pixels: as often as its longer side stays at least as long as drawn, and as
 * LEAST_SIDE; 0 for its pixels whole.
 */
export function levelOf(side: number, drawn: number): number {
  const least = Math.max(drawn, LEAST_SIDE);
  let level = 0;
  while (side / 2 ** (level + 1) >= least) {
    level += 1;
  }
  return level;
}

/** The pixels of a picture halved `level` times, at least one on each side. */
export function levelSize(
  width: number,
  height: number,
  level: number,
): { width: number; height: number } {
  const share = 2 ** level;
  return {
    width: Math.max(1, Math.round(width / share)),
    height: Math.max(1, Math.round(height / share)),
  };
}

/** The bytes of a picture's pixels with its mipmaps, a third more. */
export function imageBytes(image: KitImage): number {
  return Math.ceil((image.width() * image.height() * 4 * 4) / 3);
}

/** A level of a picture kept: its picture, its bytes, and the drawing that showed it last. */
interface Level {
  readonly image: KitImage;
  readonly bytes: number;
  shown: number;
}

/** What is kept of one picture: its levels, or null for data that doesn't decode. */
type Kept = Map<number, Level> | null;

/** The decoded pictures, by their data, the one shown last last. */
export class PictureCache {
  readonly #budget: number;
  readonly #kept = new Map<string, Kept>();
  #bytes = 0;
  /** The drawing now, counted; a level that it shows stays. */
  #drawing = 1;

  constructor(budget = PICTURE_BYTES) {
    this.#budget = budget;
  }

  /** How many bytes the pictures kept take now. */
  get bytes(): number {
    return this.#bytes;
  }

  /** How many levels are kept, and pictures that didn't decode. */
  get size(): number {
    let size = 0;
    for (const levels of this.#kept.values()) {
      size += levels ? levels.size : 1;
    }
    return size;
  }

  /** A new drawing starts: the levels that the one before showed may go from now on. */
  drawing(): void {
    this.#drawing += 1;
  }

  /** Whether a picture's data is known not to decode. */
  failed(src: string): boolean {
    return this.#kept.get(src) === null;
  }

  /** Whether a picture is kept at a level, or didn't decode, without showing it. */
  has(src: string, level: number): boolean {
    const levels = this.#kept.get(src);
    return levels === null || levels?.has(level) === true;
  }

  /**
   * A picture at a level, which the drawing now shows, so that it stays while the
   * drawing lasts; `keep` false for a drawing that holds on to nothing, as one for an
   * export. Null for data that didn't decode; undefined where it isn't kept so.
   */
  level(src: string, level: number, keep = true): KitImage | null | undefined {
    const levels = this.#kept.get(src);
    if (levels === null) {
      return null;
    }
    const found = levels?.get(level);
    if (!found) {
      return undefined;
    }
    this.#shown(src, levels as Map<number, Level>, found, keep);
    return found.image;
  }

  /**
   * The kept level of a picture nearest to one, a finer one first, which a drawing
   * shows while the level that it asked for comes; undefined for none.
   */
  nearest(
    src: string,
    level: number,
  ): { readonly level: number; readonly image: KitImage } | undefined {
    const levels = this.#kept.get(src);
    if (!levels) {
      return undefined;
    }
    const order = [...levels.keys()].sort(
      (one, other) =>
        Math.abs(one - level) - Math.abs(other - level) || one - other,
    );
    const at = order[0] as number;
    const found = levels.get(at) as Level;
    this.#shown(src, levels, found, true);
    return { level: at, image: found.image };
  }

  /**
   * The coarsest of the kept levels of a picture that are no coarser than one, which
   * draws it as sharp as that level or sharper; undefined for none.
   */
  finer(src: string, level: number, keep = true): KitImage | undefined {
    const levels = this.#kept.get(src);
    const at = Math.max(
      ...[...(levels?.keys() ?? [])].filter((each) => each <= level),
    );
    const found = levels?.get(at);
    if (!found) {
      return undefined;
    }
    this.#shown(src, levels as Map<number, Level>, found, keep);
    return found.image;
  }

  /**
   * Keeps a picture at a level, as shown by the drawing now, or null for data that
   * doesn't decode; then lets the levels go that the drawing now doesn't show, beyond
   * the budget.
   */
  set(src: string, level: number, image: KitImage | null): void {
    const before = this.#kept.get(src);
    if (image === null) {
      this.#drop(src);
      this.#kept.set(src, null);
      return;
    }
    const levels = before ?? new Map<number, Level>();
    const old = levels.get(level);
    if (old) {
      this.#bytes -= old.bytes;
      if (old.image !== image) {
        old.image.delete();
      }
    }
    const bytes = imageBytes(image);
    levels.set(level, { image, bytes, shown: this.#drawing });
    this.#kept.delete(src);
    this.#kept.set(src, levels);
    this.#bytes += bytes;
    this.#fit(src, level);
  }

  /**
   * Forgets every picture, as after CanvasKit was made anew: what the CanvasKit before
   * held went with it, so nothing of it is freed.
   */
  forget(): void {
    this.#kept.clear();
    this.#bytes = 0;
  }

  /** Frees every picture but those of some data, as once a tab closed. */
  keepOnly(srcs: ReadonlySet<string>): void {
    for (const src of [...this.#kept.keys()]) {
      if (!srcs.has(src)) {
        this.#drop(src);
      }
    }
  }

  #shown(src: string, levels: Map<number, Level>, found: Level, keep: boolean) {
    // Shown last: the last to go.
    this.#kept.delete(src);
    this.#kept.set(src, levels);
    if (keep) {
      found.shown = this.#drawing;
    }
  }

  #drop(src: string): void {
    for (const each of this.#kept.get(src)?.values() ?? []) {
      this.#bytes -= each.bytes;
      each.image.delete();
    }
    this.#kept.delete(src);
  }

  /**
   * Lets the levels go that the drawing now doesn't show, beyond the budget, those of
   * the picture shown longest ago first; never the level just kept.
   */
  #fit(keptSrc: string, keptLevel: number): void {
    for (const [src, levels] of [...this.#kept]) {
      if (this.#bytes <= this.#budget) {
        return;
      }
      if (levels === null) {
        continue;
      }
      for (const [level, each] of [...levels]) {
        const just = src === keptSrc && level === keptLevel;
        if (!just && each.shown < this.#drawing && this.#bytes > this.#budget) {
          levels.delete(level);
          this.#bytes -= each.bytes;
          each.image.delete();
        }
      }
      if (levels.size === 0) {
        this.#kept.delete(src);
      }
    }
  }
}
