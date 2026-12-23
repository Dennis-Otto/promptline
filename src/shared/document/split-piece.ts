/**
 * What a group keeps of the part that it is a piece of: its name, which piece of how many
 * it is, how the pieces join, and the kerf that its seams make up for already, so that no
 * export makes up for it again and a new kerf says which pieces to split anew. Apart from
 * split-part.ts, which splits, so that the operations check a group without the rest of it.
 */
import { MAX_KERF } from "./model.ts";
import { SEAM_JOINTS, type SeamJoint } from "./seam.ts";

/** A piece of a part that was split, as its group keeps it. */
export interface PieceOf {
  /** The name of the part. */
  readonly of: string;
  /** Which piece it is, from 1, as one reads the part, and how many there are. */
  readonly number: number;
  readonly count: number;
  readonly joint: SeamJoint;
  /** The kerf in mm that its seams make up for already; 0 for none. */
  readonly kerf: number;
}

/** Why the piece of a group is wrong, or null for one that is right. */
export function pieceProblem(raw: unknown): string | null {
  const piece = (raw ?? {}) as Record<string, unknown>;
  const { of, number, count, joint, kerf } = piece as unknown as PieceOf;
  return typeof of === "string" &&
    of.trim() !== "" &&
    Number.isInteger(number) &&
    Number.isInteger(count) &&
    number >= 1 &&
    number <= count &&
    SEAM_JOINTS.includes(joint) &&
    typeof kerf === "number" &&
    kerf >= 0 &&
    kerf <= MAX_KERF
    ? null
    : `it names the part that it is of, its number from 1 of how many, how it joins, one of ${SEAM_JOINTS.join(", ")}, and the kerf of 0 to ${MAX_KERF} mm that its seams make up for`;
}
