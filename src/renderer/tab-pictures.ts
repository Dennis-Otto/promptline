/**
 * The pictures of the tabs with large drawings: what the canvas showed of each after
 * its last drawing, which shows at once when its tab is chosen again, while the drawing
 * itself follows a moment later. A picture shows only the document as it was, in a
 * canvas of the same size and look; any other way the tab draws as before.
 */

/** How many objects a drawing has before its tab keeps a picture: smaller ones draw at once. */
export const PICTURE_FROM = 500;

/** How many tabs keep a picture, the last drawn; each takes the memory of a screen. */
export const MAX_PICTURES = 4;

/** What a picture was taken of: the step of the history, the size of the canvas and its look. */
export interface PictureOf {
  readonly revision: number | undefined;
  readonly width: number;
  readonly height: number;
  readonly dark: boolean;
}

export class TabPictures<Picture> {
  readonly #make: () => Picture;
  readonly #copy: (into: Picture, of: PictureOf) => void;
  /** The pictures by their tab, the one drawn last at the end. */
  readonly #kept = new Map<number, { picture: Picture; of: PictureOf }>();

  /**
   * @param make makes the canvas of a picture.
   * @param copy copies what the canvas shows now into a picture, at its size.
   */
  constructor(
    make: () => Picture,
    copy: (into: Picture, of: PictureOf) => void,
  ) {
    this.#make = make;
    this.#copy = copy;
  }

  /**
   * Keeps what the canvas shows now as the picture of a tab, right after a drawing of
   * its document with as many objects; a small drawing keeps none.
   */
  keep(tab: number, of: PictureOf, objects: number): void {
    const kept = this.#kept.get(tab);
    this.#kept.delete(tab);
    if (objects < PICTURE_FROM) {
      return;
    }
    const picture = kept?.picture ?? this.#make();
    this.#copy(picture, of);
    this.#kept.set(tab, { picture, of });
    for (const old of this.#kept.keys()) {
      if (this.#kept.size <= MAX_PICTURES) {
        break;
      }
      this.#kept.delete(old);
    }
  }

  /** Forgets the picture of a tab that closed. */
  forget(tab: number): void {
    this.#kept.delete(tab);
  }

  /** The picture of a tab that shows what the canvas would draw now; else null. */
  picture(tab: number, now: PictureOf): Picture | null {
    const kept = this.#kept.get(tab);
    return kept &&
      kept.of.revision === now.revision &&
      kept.of.width === now.width &&
      kept.of.height === now.height &&
      kept.of.dark === now.dark
      ? kept.picture
      : null;
  }
}
