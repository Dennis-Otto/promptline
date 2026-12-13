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

/** How close to its end, in pixels, a chat counts as at its end. */
export const AT_END = 4;

/**
 * Whether the chat follows its newest message after it scrolled to `list.scrollTop`
 * from `before`: at its end, or where it followed and wasn't moved up. The list may have
 * got shorter between the scroll and its event, as when the answers to send next show
 * below it in the same moment as the end of a turn: it still follows, and goes to its
 * new end as it resizes.
 */
export function followsEnd(
  list: Scrolled,
  before: number,
  following: boolean,
): boolean {
  if (list.scrollHeight - list.scrollTop - list.clientHeight < AT_END) {
    return true;
  }
  return following && list.scrollTop >= before;
}

/** How the chat goes to its end: smoothly, unless the system asks for less motion. */
export function toEndBehavior(lessMotion: boolean): ScrollBehavior {
  return lessMotion ? "auto" : "smooth";
}
