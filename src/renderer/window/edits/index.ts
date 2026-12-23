/**
 * The steps that several parts of the window make, and why a locked object takes none.
 */

import { photoRemoval } from "../../../shared/document/bed.ts";
import {
  type BedShapeNames,
  keepHoldersFreeEdit,
} from "../../../shared/document/bed-shapes.ts";
import {
  constrainEdit,
  type SideConstraint,
} from "../../../shared/document/constraints.ts";
import { valuesOfProcess } from "../../../shared/document/material-library.ts";
import type { Process } from "../../../shared/document/model.ts";
import { locale, text } from "../../language.ts";
import { type Locked, openLayerEdit, unlockEdit } from "../../locked.ts";
import { shownName } from "../../object-name.ts";
import { freeName } from "../../tools/groups.ts";
import { parsePath } from "../../tools/points.ts";
import { stillThere } from "../../tools/select.ts";
import { workEdit } from "../../tools/work.ts";
import { processName } from "../../work-row.ts";
import { note } from "../elements/index.ts";
import {
  current,
  library,
  modulesHere,
  points,
  selection,
  solver,
} from "../state/index.ts";
import { commit } from "../view/index.ts";

/** Keeps a side of the path whose points are edited as the constraint says; why not, or null. */
export function constrain(constraint: SideConstraint): string | null {
  if (!(points && current && solver)) {
    return text("constraints.loading");
  }
  const made = constrainEdit(current, points.id, constraint, solver);
  if (typeof made === "string") {
    return made;
  }
  const d = (made.operations[0] as unknown as { patch: { d: string } }).patch.d;
  points.d = d;
  points.parts = parsePath(d) ?? points.parts;
  void commit(made);
  return null;
}

/** Says that every layer is locked, so that nothing new has a place, with a button that opens one. */
export function noteLockedLayers() {
  note(text("note.allLocked"), {
    label: text("note.unlockLayer"),
    run: () => {
      if (current) {
        void commit(openLayerEdit(current));
      }
    },
  });
}

/** Says that what was clicked is locked, or its layer, with a button that unlocks it. */
export function noteLocked(locked: Locked) {
  note(
    locked.layer
      ? text("note.layerLocked", { name: locked.layer.name })
      : text("note.locked", { name: shownName(locked.object, text) }),
    {
      label: text("note.unlock"),
      run: () => {
        if (current) {
          void commit(unlockEdit(current, locked));
        }
      },
    },
  );
}

/** Removes the photo or the scan of the bed with all that was found on it, as one step that undo brings back. */
export async function removePhoto(): Promise<void> {
  const removal = current ? photoRemoval(current.bed) : null;
  if (removal) {
    await commit({
      label: removal.label,
      operations: [{ type: "set-bed", bed: removal.bed }],
    });
  }
}

/** Has the machine cut, score or engrave the selection, on a layer that does so. */
export async function setWork(process: Process) {
  if (current) {
    await commit(
      workEdit(
        current,
        stillThere(current, selection),
        process,
        freeName(current, processName(process, current, locale)),
        valuesOfProcess(
          current,
          null,
          process,
          modulesHere(),
          library.materials,
        ),
      ),
    );
  }
}

/** The names of the areas and paths of the photo of the bed, in the language of the window. */
export function bedShapeNames(): BedShapeNames {
  return { holder: text("bed.holderName"), outline: text("bed.outlineName") };
}

/**
 * Keeps the holders that the photo of the bed found free, those that no area keeps
 * free yet, as one step that undo takes back; how many areas it added.
 */
export async function keepHolders(): Promise<number> {
  if (!current?.bed?.holders?.length) {
    return 0;
  }
  const made = keepHoldersFreeEdit(
    current,
    undefined,
    undefined,
    bedShapeNames(),
  );
  if (made.ids.length > 0) {
    await commit(made);
  }
  return made.ids.length;
}
