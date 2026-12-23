/**
 * The print passes of the picture that is selected, on an O1, and the picture of each
 * pass.
 */

import { dataUrlBytes } from "../../../shared/base64.ts";
import type { Pixels } from "../../../shared/document/compare.ts";
import {
  canvasBed,
  type Document,
  type DrawObject,
} from "../../../shared/document/model.ts";
import { smallerSize } from "../../../shared/document/pass-mask.ts";
import { onO1Plate } from "../../../shared/document/plate-passes.ts";
import { PASS_UI, type PassUi } from "../../pass-stack.ts";
import { stillThere } from "../../tools/select.ts";
import {
  current,
  deviceMarks,
  passUi,
  selection,
  setPassUi,
} from "../state/index.ts";

export let passUiOf = "";

// The prints of a picture on the O1 (pass-stack.ts): the stack in the inspector, the
// tools of the mask of the pass being edited on the canvas, its mask as a tint over the
// picture or the prints on the material of the board's scan, and a print opened in
// xTool Studio or the picture laid onto its print, through the main process.
/** The one picture selected on a plate of the O1, whose prints the inspector shows. */
export function passTarget(
  shown = current,
): (DrawObject & { kind: "image" }) | null {
  if (!shown) {
    return null;
  }
  const only = stillThere(shown, selection);
  const picture =
    only.length === 1 ? shown.objects[only[0] as string] : undefined;
  return picture?.kind === "image" && onO1Plate(shown, picture)
    ? picture
    : null;
}

/** The stack's state for the picture selected now: anew for another picture. */
export function passUiNow(): PassUi {
  const id = passTarget()?.id ?? "";
  if (id !== passUiOf) {
    passUiOf = id;
    setPassUi(PASS_UI);
  }
  return passUi;
}

/** The inspection with the stack's state of the page. */
export function withPassUi<T extends { readonly passes?: unknown } | null>(
  inspection: T,
): T {
  return inspection?.passes
    ? ({
        ...inspection,
        passes: {
          ...(inspection.passes as object),
          ui: { ...passUiNow(), marks: deviceMarks },
        },
      } as T)
    : inspection;
}

/** The longer side of the pictures that the canvas shows the masks on, in pixels. */
const PASS_SIDE = 768;

/** The small copies of pictures that the masks show on, by their data, the last few. */
const passPictures = new Map<string, Promise<Pixels | null>>();

/** A small copy of a picture, decoded by the page, of at most a side. */
export function passPicture(
  src: string,
  side = PASS_SIDE,
): Promise<Pixels | null> {
  const key = `${side} ${src}`;
  const kept = passPictures.get(key);
  if (kept) {
    return kept;
  }
  const made = (async () => {
    try {
      const bytes = dataUrlBytes(src) as Uint8Array<ArrayBuffer>;
      const bitmap = await createImageBitmap(
        new Blob([bytes], { type: src.slice(5, src.indexOf(";")) }),
      );
      const size = smallerSize(bitmap.width, bitmap.height, side);
      const page = new OffscreenCanvas(size.width, size.height);
      const context = page.getContext("2d");
      context?.drawImage(bitmap, 0, 0, size.width, size.height);
      bitmap.close();
      const data = context?.getImageData(0, 0, size.width, size.height).data;
      return data ? { ...size, rgba: new Uint8Array(data.buffer) } : null;
    } catch {
      return null;
    }
  })();
  passPictures.set(key, made);
  if (passPictures.size > 4) {
    passPictures.delete(passPictures.keys().next().value as string);
  }
  return made;
}

/** What the canvas shows over the picture selected, by what it depends on. */
export function passKey(
  shown: Document,
  picture: DrawObject & { kind: "image" },
): string {
  const photo = passUi.look ? canvasBed(shown)?.photo : undefined;
  return JSON.stringify([
    picture.id,
    picture.src.length,
    picture.src.slice(-48),
    picture.transform,
    picture.width,
    picture.height,
    picture.passes,
    passUi.active,
    passUi.look,
    photo
      ? [photo.src.length, photo.x, photo.y, photo.width, photo.height]
      : null,
  ]);
}
