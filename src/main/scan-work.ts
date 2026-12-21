/**
 * What a scan or a photo under the drawing shows of its print and of its free sheet,
 * found in the thread of the work: a second and more for a sheet over all of a mat or a
 * board, in which the window would stand still. The main process only reads the picture.
 */
import type { Rgba } from "../shared/camera/lens.ts";
import type { PrintKinds } from "../shared/camera/scan-cut.ts";
import type { Bed, BedPhoto, Point } from "../shared/document/bed.ts";
import type { Work } from "./work/jobs.ts";

/** Reads the pixels of a picture by its data URL; null where it can't. */
type ReadPixels = (src: string) => Rgba | null;

/** A photo without the bytes of its picture, whose pixels go to the thread beside it. */
const bare = (photo: BedPhoto): BedPhoto => ({ ...photo, src: "" });

/** The outlines to cut around the print on a scan or a photo, as scanLoops finds them. */
export async function loopsOf(
  work: Work,
  photo: BedPhoto,
  pixels: ReadPixels,
  margin: number,
  kinds: PrintKinds = {},
): Promise<Point[][]> {
  const image = pixels(photo.src);
  return image
    ? work.run("scanLoops", { photo: bare(photo), image, margin, kinds })
    : [];
}

/** The zone of the free sheet on the scan of the C1 under the drawing, as scanFreeZone finds it. */
export async function freeZoneOf(
  work: Work,
  bed: Bed | undefined,
  pixels: ReadPixels,
  margin: number,
): Promise<Point[][] | null> {
  const photo = bed?.photo;
  const image = photo?.camera === "scan" ? pixels(photo.src) : null;
  return photo && image
    ? work.run("scanFreeZone", { photo: bare(photo), image, margin })
    : null;
}
