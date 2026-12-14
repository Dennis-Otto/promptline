/**
 * How much material holds between two cuts. One rule serves both places that need it:
 * the check of a drawing, which finds webs too thin, and the hinges and locks that
 * Promptline draws, which keep at least that much.
 *
 * The kits keep the web that the check asks for at the widest kerf of the materials
 * that Promptline knows, so that the check finds no web of a kit thin, whatever
 * material cuts it.
 */
/** The share of the thickness of the material that a web of it between two cuts keeps at least. */
export const WEB_SHARE = 0.8;

/** The narrowest web of material in mm between two cuts that holds in any material, before the kerf. */
export const WEB_LEAST = 1.5;

/**
 * The narrowest web of material between two cuts of a part that holds, in mm, such as
 * between a hole and the edge of its part or between two holes. It is WEB_SHARE of the
 * thickness of the material, at least WEB_LEAST, plus the kerf that the laser burns
 * away. A narrower web breaks as the part is put together or used, or burns through.
 */
export function webWidth(thickness: number, kerf: number): number {
  return (
    Math.round((Math.max(WEB_LEAST, WEB_SHARE * thickness) + kerf) * 100) / 100
  );
}

/**
 * The widest kerf of the materials that Promptline knows, in mm, which a test keeps
 * equal to theirs. Outlines that make up for a kerf overlap by as much where they press
 * into each other, and a kit's web keeps that much besides. It is a plain number, as the
 * materials come from modules that load the check, which loads this one.
 */
export const KERF_WIDEST = 0.2;
