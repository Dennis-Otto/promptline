/**
 * The materials that may be clear, told by the name of the material of a drawing: acrylic
 * and glass, whose sheet the camera of the laser and the scan of the O1 often don't see,
 * as the bed shows through it. What a photo of the bed found then says nothing of a part
 * that lies wholly beside it: that part lies on the sheet that the photo missed. Its name
 * doesn't say whether the sheet is clear or black, so any acrylic may be clear. A plain
 * function, for the tests.
 */

/** What such a material is called, also within a longer word, as German writes it: Acrylglas, Klarglas. */
const CLEAR =
  /acryl|plexi|perspex|pmma|glas|crystal|kristall|\bclear\b|\bklar|transparent|durchsichtig/;

/** What holds one of those words and is none: fibre in resin. */
const NOT_CLEAR = /glasfaser|fiberglas|fibreglas|\bglass[ -]fib/;

/** Whether a material may be clear by its name, so that no camera surely sees it. */
export function mayBeClear(name: string | undefined): boolean {
  const low = (name ?? "").toLowerCase();
  return CLEAR.test(low) && !NOT_CLEAR.test(low);
}
