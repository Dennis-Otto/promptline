/**
 * The types of gifenc, a GIF encoder in plain JavaScript, as far as Promptline uses it.
 * Node finds no names in its CommonJS, so it comes as one object, its default.
 */
declare module "gifenc" {
  export type Palette = number[][];
  export interface Encoder {
    writeFrame(
      index: Uint8Array,
      width: number,
      height: number,
      options?: {
        palette?: Palette;
        delay?: number;
        repeat?: number;
        transparent?: boolean;
        transparentIndex?: number;
        dispose?: number;
      },
    ): void;
    finish(): void;
    bytes(): Uint8Array;
  }
  const gifenc: {
    quantize(
      rgba: Uint8Array,
      colors: number,
      options?: { format?: "rgb565" | "rgb444" | "rgba4444" },
    ): Palette;
    applyPalette(
      rgba: Uint8Array,
      palette: Palette,
      format?: "rgb565" | "rgb444" | "rgba4444",
    ): Uint8Array;
    GIFEncoder(): Encoder;
  };
  export default gifenc;
}
