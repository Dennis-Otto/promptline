/**
 * A name within the outline of a design, such as that of a family in a round sign, that
 * another can take the place of: what it says, and where in the outline it stands. The
 * picture model draws another name there by the same hand, and the rest of the design
 * stays as it is (lettering-picture.ts), so that no font has to look like it. A path
 * keeps it, and a template with it asks for the name. Plain values and functions, for
 * the window, the chat and the check of a document.
 */
import type { RegionShare } from "../region-edit.ts";
import type { Id } from "./model.ts";

/** A name within the outline of a path. */
export interface Lettering {
  /** What it says now. */
  readonly text: string;
  /** The room that a name has there, as shares of the box of the path's own points. */
  readonly area: RegionShare;
}

/** The longest name, in characters. */
export const MAX_LETTERING = 60;

/** The least side of the room of a name, as a share. */
export const LEAST_AREA = 0.02;

/** A text with its spaces tidied. */
const spaced = (text: string) => text.trim().replace(/\s+/g, " ");

/**
 * A name as it is kept: its spaces tidied, and each letter with its accent as the one
 * character that a keyboard writes, so that "Zoë" of a table of a Mac is the same name.
 */
export function letteringText(text: string): string {
  return spaced(text).normalize("NFC");
}

/** A room of a name in shares, to a millionth of the outline. */
export function tidyArea({ x, y, width, height }: RegionShare): RegionShare {
  const tidy = (value: number) => Math.round(value * 1e6) / 1e6;
  return { x: tidy(x), y: tidy(y), width: tidy(width), height: tidy(height) };
}

/** Why a name within an outline is wrong, or null for one that is right. */
export function letteringProblem(raw: unknown): string | null {
  const { text, area } = (raw ?? {}) as Record<string, unknown>;
  const { x, y, width, height } = (area ?? {}) as Record<string, unknown>;
  const share = (value: unknown, least: number) =>
    typeof value === "number" && value >= least && value <= 1;
  return typeof text === "string" &&
    text.length > 0 &&
    text.length <= MAX_LETTERING &&
    // A drawing may hold a letter and its accent as two characters.
    text === spaced(text) &&
    share(x, 0) &&
    share(y, 0) &&
    share(width, LEAST_AREA) &&
    share(height, LEAST_AREA) &&
    (x as number) + (width as number) <= 1.00001 &&
    (y as number) + (height as number) <= 1.00001
    ? null
    : `it has a name of 1 to ${MAX_LETTERING} characters and the box of its room in shares of the outline, from 0 to 1`;
}

/** A box in mm. */
export interface LetteringBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * What a new picture of a design is for: the object whose outline it draws with another
 * name, that name, and where the room of the name and the picture lay in the path's own
 * mm as it was asked for. The room says where the picture lies later too, where the
 * object was made another size since.
 */
export interface LetteringDraft {
  readonly id: Id;
  readonly text: string;
  readonly area: LetteringBox;
  readonly frame: LetteringBox;
}

/** A box of a chat of a file, checked; null for none. */
export function letteringBoxFrom(raw: unknown): LetteringBox | null {
  const { x, y, width, height } = (raw ?? {}) as Record<string, unknown>;
  const all = [x, y, width, height];
  return all.every(
    (value) => typeof value === "number" && Number.isFinite(value),
  ) &&
    (width as number) > 0 &&
    (height as number) > 0
    ? ({ x, y, width, height } as LetteringBox)
    : null;
}

/** What a picture of the chat is for, as a file keeps it, checked; null for none. */
export function letteringDraftOf(raw: unknown): LetteringDraft | null {
  const { id, text, area, frame } = (raw ?? {}) as Record<string, unknown>;
  const room = letteringBoxFrom(area);
  const place = letteringBoxFrom(frame);
  return typeof id === "string" &&
    id.length > 0 &&
    typeof text === "string" &&
    text.length > 0 &&
    text.length <= MAX_LETTERING &&
    room &&
    place
    ? { id, text, area: room, frame: place }
    : null;
}
