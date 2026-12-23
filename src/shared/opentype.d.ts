// opentype.js, which reads the font that Promptline brings, with the part of its
// interface that src/shared/document/text.ts takes; the package has no types.
declare module "opentype.js" {
  interface Glyph {
    readonly advanceWidth?: number;
    getPath(
      x: number,
      y: number,
      fontSize: number,
    ): { toPathData(decimals: number): string };
  }
  interface Font {
    readonly unitsPerEm: number;
    readonly ascender: number;
    charToGlyph(character: string): Glyph;
    getKerningValue(left: Glyph, right: Glyph): number;
    /** Its names, such as its family, by the system that they are for and by their language. */
    readonly names: Readonly<
      Record<
        string,
        | Readonly<Record<string, Readonly<Record<string, string>> | undefined>>
        | undefined
      >
    >;
  }
  export function parse(
    buffer: ArrayBuffer,
    options?: { readonly lowMemory?: boolean },
  ): Font;
  const opentype: { parse: typeof parse };
  export default opentype;
}
