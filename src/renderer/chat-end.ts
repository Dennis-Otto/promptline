// The arrow to the end of a chat, in the window and on the phone: it shows once the
// chat is read further up than a little, and jumps back to the newest message.

/** How far above its end, in pixels, a chat shows the arrow to its end. */
export const TO_END_AFTER = 160;

/** Where a list stands as it scrolls: how high it is, how far scrolled and how tall shown. */
export interface Scrolled {
  readonly scrollHeight: number;
  readonly scrollTop: number;
  readonly clientHeight: number;
}

/** Whether a chat is read far enough above its end for the arrow to its end. */
export function awayFromEnd(list: Scrolled): boolean {
  return list.scrollHeight - list.scrollTop - list.clientHeight > TO_END_AFTER;
}

/** How the chat goes to its end: smoothly, unless the system asks for less motion. */
export function toEndBehavior(lessMotion: boolean): ScrollBehavior {
  return lessMotion ? "auto" : "smooth";
}
