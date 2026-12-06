/**
 * The O1 as Promptline will reach it, prepared from what xTool Studio does and not yet
 * tested on an O1 (0231): it finds, pairs and sends files as the X1 does, over the same
 * link. Its scanner sweeps over the plate with the gantry; the O1 keeps the last strip
 * that it scanned as a file, which Promptline reads without a new scan, so that nothing
 * moves.
 */
import { FILE_TYPE, type X1Link } from "./link.ts";

/** The code of the O1 in the answers of its discovery. */
export const O1_CODE = "DT002";
/** The file of the O1 that holds its last scan, a JPEG. */
export const O1_SCAN = "cis_photo_proc.jpeg";

/** The last scan of the O1, as it keeps it: no new scan, and nothing moves. */
export function lastO1Scan(
  link: Pick<X1Link, "download">,
): Promise<Uint8Array> {
  return link.download(FILE_TYPE.config, O1_SCAN);
}
