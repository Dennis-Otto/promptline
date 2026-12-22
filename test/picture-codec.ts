// A codec of pictures in place of Electron's nativeImage, for the tests that only ask
// whether a small picture was made: each comes as the same few bytes of a JPEG.
import type { PictureCodec } from "../src/main/chat-pictures.ts";

/**
 * A codec whose small pictures are a JPEG that ends in `mark`, opaque ones, of pictures
 * of `width` by `height` pixels; it reads what `readable` says.
 */
export function smallCodec(
  mark: number,
  readable: (bytes: Uint8Array) => boolean = () => true,
  { width, height } = { width: 20, height: 10 },
): PictureCodec {
  const toJPEG = () => Buffer.from([0xff, 0xd8, mark]);
  return {
    createFromBuffer: (bytes) => ({
      isEmpty: () => !readable(bytes),
      getSize: () => ({ width, height }),
      resize: () => ({ toBitmap: () => Buffer.alloc(4, 255), toJPEG }),
    }),
    createFromBitmap: () => ({ toJPEG }),
  };
}
