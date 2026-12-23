/**
 * Where the note that says why a field refused its value goes: beside the panel or the
 * sheet that the field is in, at its height, so that it covers no other field; without
 * room there, below the field. As a plain function, so that the tests run it without a
 * page.
 */

/** A box on the page, in pixels. */
export interface PageBox {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/** The space between the note and what it stands beside, and the edge of the window. */
export const NOTE_GAP = 8;

/** The top left corner of the note, and at which side of the field it stands. */
export function notePlace(
  field: PageBox,
  panel: PageBox,
  note: { readonly width: number; readonly height: number },
  window: { readonly width: number; readonly height: number },
): {
  readonly left: number;
  readonly top: number;
  readonly side: "beside" | "below";
} {
  const within = (at: number, size: number, room: number) =>
    Math.max(NOTE_GAP, Math.min(at, room - size - NOTE_GAP));
  const left = panel.left - note.width - NOTE_GAP;
  if (left >= NOTE_GAP) {
    const middle = (field.top + field.bottom - note.height) / 2;
    return {
      left,
      top: within(middle, note.height, window.height),
      side: "beside",
    };
  }
  return {
    left: within(field.left, note.width, window.width),
    top: within(field.bottom + NOTE_GAP / 2, note.height, window.height),
    side: "below",
  };
}
