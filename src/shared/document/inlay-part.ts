/**
 * The part of an inlay that a group holds: a pocket of the base plate or an insert of
 * the second material, its number, and the kerf that its outline makes up for already,
 * so that no export makes up for it again. Apart from inlay.ts, which makes inlays, so
 * that the operations check a group without the rest of it.
 */
import { MAX_KERF } from "./model.ts";

/** The loosest and the tightest fit of an insert, in mm on each side either way. */
export const MAX_FIT = 0.3;

/** A pocket or an insert of an inlay, as its group keeps it. */
export interface InlayPart {
  readonly part: "pocket" | "insert";
  /** The number that the pocket and its insert share, from 1. */
  readonly number: number;
  /** The kerf in mm that the outline makes up for already. */
  readonly kerf: number;
  /** How much smaller the insert is on each side, in mm: loose above 0, tight below. */
  readonly fit?: number;
}

/** Why the part of an inlay is wrong, or null for one that is right. */
export function inlayPartProblem(raw: unknown): string | null {
  const part = (raw ?? {}) as Record<string, unknown>;
  return (part.part === "pocket" || part.part === "insert") &&
    Number.isInteger(part.number) &&
    (part.number as number) >= 1 &&
    typeof part.kerf === "number" &&
    part.kerf >= 0 &&
    part.kerf <= MAX_KERF &&
    (part.fit === undefined ||
      (typeof part.fit === "number" && Math.abs(part.fit) <= MAX_FIT))
    ? null
    : `it is a pocket or an insert, its number from 1, the kerf of 0 to ${MAX_KERF} mm that its outline makes up for, and a fit of at most ${MAX_FIT} mm either way`;
}
