/**
 * What a split starts with, as the drawing says it: the thickness of its material, the
 * kerf of that material on the laser module that cuts the part, the joint that suits it,
 * and the machine that an artboard without one is for. So the sheet of the window, the
 * button of the check and the chat split alike. Also the parts that are too large, which
 * the inspector, the chat and the note on the canvas ask for. Plain functions.
 */
import { materialThickness } from "../solid/parts.ts";
import { boxOf, checkThickness, largerThan } from "./check.ts";
import { kerfOfMaterial } from "./kerf-apply.ts";
import { type Machine, machineOf, sizesItself } from "./machines.ts";
import { chosenMaterial } from "./material-library.ts";
import type { Material, ProcessModules } from "./materials.ts";
import {
  type Document,
  type DrawObject,
  type Id,
  plateArtboard,
  processOf,
} from "./model.ts";
import { plateOf } from "./plate-objects.ts";
import { boundsOf, outlinesOf } from "./region.ts";
import type { SplitAsk } from "./split-part.ts";
import { usualJoint } from "./split-part.ts";

/** What the split of a part starts with. */
export function splitStart(
  document: Document,
  library: readonly Material[],
  modules: ProcessModules,
  own: readonly Machine[],
  machine: Machine,
): SplitAsk {
  const material = chosenMaterial(document, library)?.material;
  const thickness =
    materialThickness(document, library) ?? checkThickness(document);
  const kerfOf = material ? kerfOfMaterial(material, modules) : () => 0;
  return {
    joint: usualJoint(thickness),
    thickness,
    // Of an estimate as well as of a measured one, so never without an answer.
    kerf: (layer) => kerfOf(layer) as number,
    own,
    machine,
  };
}

/** Whether an object cuts out a part that is larger than its plate and its machine, whichever way it lies there. */
function tooLarge(
  document: Document,
  object: DrawObject,
  own: readonly Machine[],
): boolean {
  const box = object.helper ? null : boxOf(object);
  if (!box || processOf(document, object.id) !== "cut") {
    return false;
  }
  const artboard = plateArtboard(document, plateOf(document, object.id));
  const machine = machineOf(artboard, own);
  const area = machine && !sizesItself(machine) ? machine : artboard;
  const bed = {
    width: Math.min(artboard.width, area.width),
    height: Math.min(artboard.height, area.height),
  };
  return (
    largerThan(box, bed) &&
    outlinesOf(object).loops.some((loop) => {
      const each = boundsOf([loop]);
      return each !== null && largerThan(each, bed);
    })
  );
}

/** Of objects, those that cut out a part larger than the machine takes, in their order. */
export function largeParts(
  document: Document,
  ids: readonly Id[],
  own: readonly Machine[] = [],
): Id[] {
  return ids.filter((id) => {
    const object = document.objects[id];
    return object !== undefined && tooLarge(document, object, own);
  });
}
