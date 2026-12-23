/**
 * The fonts that the page has read for the texts of its drawings, by their families,
 * each read once: asks that come while it is read share it, and one that neither the
 * document nor the computer has is asked for once, not again each time that the
 * inspector shows a text of it.
 */
export class FontCache<Font> {
  /** Reads a font, from what a document keeps of it where it does; null where there is none. */
  readonly #read: (family: string, own: string | null) => Promise<Font | null>;
  readonly #fonts = new Map<string, Font>();
  /** The fonts being read, each with what the document that asked first keeps of it. */
  readonly #reading = new Map<
    string,
    { readonly own: string | null; readonly font: Promise<Font | null> }
  >();
  /** The families that there was no font of, each with what the document kept of it then. */
  readonly #missing = new Map<string, string | null>();

  constructor(
    read: (family: string, own: string | null) => Promise<Font | null>,
  ) {
    this.#read = read;
  }

  /** The font of a family that was read already. */
  get(family: string): Font | undefined {
    return this.#fonts.get(family);
  }

  has(family: string): boolean {
    return this.#fonts.has(family);
  }

  set(family: string, font: Font): void {
    this.#missing.delete(family);
    this.#fonts.set(family, font);
  }

  /**
   * The font of a family, read where it wasn't yet: `own` is what the document keeps of
   * it, a data URL, or null for a font of this computer. Null for one that there isn't.
   */
  async read(family: string, own: string | null): Promise<Font | null> {
    const known = this.#fonts.get(family);
    if (known !== undefined) {
      return known;
    }
    // Another document may keep the font that this one lacks.
    if (this.#missing.get(family) === own) {
      return null;
    }
    const running = this.#reading.get(family);
    if (running && running.own !== own) {
      // Read for another document, which may lack the font that this one keeps.
      await running.font.catch(() => null);
      return this.read(family, own);
    }
    const reading =
      running?.font ??
      this.#read(family, own).finally(() => this.#reading.delete(family));
    this.#reading.set(family, { own, font: reading });
    const font = await reading;
    if (font === null) {
      this.#missing.set(family, own);
    } else {
      this.set(family, font);
    }
    return font;
  }

  /** Asks for the missing ones again, as the user may have installed one since. */
  forgetMissing(): void {
    this.#missing.clear();
  }
}
