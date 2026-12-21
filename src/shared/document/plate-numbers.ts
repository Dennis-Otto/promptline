/**
 * What of a drawing names its plates by their numbers, and so moves along where a plate
 * goes or a new one comes between, beside the names, the machines and the backs that the
 * step of the plates takes itself: the plate under the photo of the bed, the plates that
 * the assembly takes the engravings of the backs from, and which device cuts a plate and
 * how far the user got with its steps. One place for every step that changes the number
 * of a plate, so that none forgets one of them: a print cut on the C1 went to the X1 once
 * a plate before it was removed.
 */
import type { BackSide, Placement } from "./assembly.ts";
import { bedOnPlate } from "./bed.ts";
import { bedPlate, type Document } from "./model.ts";
import type { Operation } from "./operations.ts";
import { workflowMoved } from "./steps.ts";

/** The new number of a plate, counted from 0; null for one that goes. */
export type NewNumber = (plate: number) => number | null;

/** The numbers of the plates once one goes, those after it one less. */
export const without =
  (gone: number): NewNumber =>
  (plate) =>
    plate === gone ? null : plate > gone ? plate - 1 : plate;

/** A placement whose back names its plate by the new number, and none where that plate goes. */
function backMoved(placement: Placement, to: NewNumber): Placement {
  if (!placement.back) {
    return placement;
  }
  const { back, ...front } = placement;
  const plate = to(back.plate);
  return plate === null
    ? front
    : { ...front, back: { ...(back as BackSide), plate } };
}

/** The steps that give the plates their new numbers wherever the drawing names them by one. */
export function renumbered(document: Document, to: NewNumber): Operation[] {
  const { bed, assembly } = document;
  const under = bedPlate(document);
  // The photo of a plate that goes stays where it lies, under the plate that takes its place.
  const now = to(under) ?? under;
  const moves = Object.values(assembly?.parts ?? {}).some(
    ({ back }) => back !== undefined && to(back.plate) !== back.plate,
  );
  return [
    ...(bed && now !== under
      ? [{ type: "set-bed" as const, bed: bedOnPlate(bed, now) }]
      : []),
    ...(assembly && moves
      ? [
          {
            type: "set-assembly" as const,
            assembly: {
              ...assembly,
              parts: Object.fromEntries(
                Object.entries(assembly.parts).map(([id, placement]) => [
                  id,
                  backMoved(placement, to),
                ]),
              ),
            },
          },
        ]
      : []),
    ...workflowMoved(document, to),
  ];
}
