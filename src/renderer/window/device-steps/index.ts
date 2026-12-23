/**
 * The steps of a project on several devices: aligned, opened, and the offset between two
 * devices.
 */

import {
  OFFSET_PAIRS,
  type OffsetPair,
  offsetsWith,
} from "../../../shared/document/device-offset.ts";
import {
  cutterEdit,
  matEdit,
  projectSteps,
  stepStateEdit,
} from "../../../shared/document/steps.ts";
import { locale, text } from "../../language.ts";
import { laserProblemText } from "../../laser-sheet.ts";
import { offsetKept, offsetSheetState } from "../../offset-sheet.ts";
import {
  offsetForm,
  offsetSheet,
  offsetState,
  setOffsetState,
  setStepSaid,
  showOffsetSheet,
  showSteps,
  stepBar,
} from "../device-bar/index.ts";
import { generatorsLoaded } from "../later/index.ts";
import { sheetThickness } from "../sheet-parts/index.ts";
import { current, selection, settings } from "../state/index.ts";
import { commit, showPlate } from "../view/index.ts";

/**
 * Lays the cut of a step onto the print of the O1 by its marks, where it lies in the X1
 * or the C1, as the sheet of the devices does on the plate of the step, and says on the
 * bar what came of it. The X1's photo lies for the thickness of the drawing's material.
 */
async function alignStep(key: string) {
  const step = current
    ? projectSteps(current).find((each) => each.key === key)
    : undefined;
  if (!(current && step)) {
    return;
  }
  showPlate(step.plate);
  setStepSaid({ message: text("laser.aligningMarks"), failed: false });
  showSteps();
  // The thickness of the drawing's material comes from the module of the generators.
  await generatorsLoaded();
  const answer = await window.app.laser.alignMarks(
    sheetThickness(current),
    selection,
  );
  setStepSaid(
    answer.ok
      ? { message: answer.value.message, failed: false }
      : {
          message: laserProblemText(
            answer,
            locale,
            step.device === "c1" ? "c1" : "x1",
          ),
          failed: true,
        },
  );
  showSteps();
}

/** Opens the sheet of the offset on a pair: the one asked, else the pair of the steps, else the O1 and the X1. */
export function openOffsetSheet(pair?: OffsetPair) {
  offsetForm.innerHTML = "";
  setOffsetState(
    offsetSheetState(
      pair ??
        (current && projectSteps(current).some((step) => step.device === "c1")
          ? "o1>c1"
          : "o1>x1"),
    ),
  );
  showOffsetSheet();
  if (!offsetSheet.open) {
    offsetSheet.showModal();
  }
}

export function wireDeviceSteps(): void {
  stepBar.addEventListener("click", (event) => {
    const target = event.target as HTMLElement;
    const open = target.closest<HTMLElement>("[data-step-open]");
    const offset = target.closest<HTMLElement>("[data-step-offset]");
    const align = target.closest<HTMLElement>("[data-step-align]");
    if (open || offset) {
      setStepSaid(undefined);
      showSteps();
    }
    if (align) {
      void alignStep(align.dataset.stepAlign as string);
    } else if (open) {
      // The main process asks first where a step before it on its material isn't done.
      void window.app.workflow({
        type: "open-step",
        key: open.dataset.stepOpen as string,
      });
    } else if (offset) {
      openOffsetSheet(offset.dataset.stepOffset as OffsetPair);
    }
  });
  stepBar.addEventListener("change", (event) => {
    const target = event.target as HTMLElement;
    const done = target.closest<HTMLInputElement>("[data-step-done]");
    const cutter = target.closest<HTMLSelectElement>("[data-step-cutter]");
    const mat = target.closest<HTMLSelectElement>("[data-step-mat]");
    if (!current) {
      return;
    }
    if (done) {
      const step = projectSteps(current).find(
        (each) => each.key === done.dataset.stepDone,
      );
      if (step) {
        void commit(
          stepStateEdit(current, step, done.checked ? "done" : "open"),
        );
      }
    } else if (cutter) {
      void commit(
        cutterEdit(
          current,
          Number(cutter.dataset.stepCutter),
          cutter.value === "c1" ? "c1" : "x1",
        ),
      );
    } else if (mat) {
      void commit(
        matEdit(
          current,
          mat.value === "electrostatic" ? "electrostatic" : "adhesive-12",
        ),
      );
    }
  });
  offsetForm.addEventListener("change", (event) => {
    const target = event.target as HTMLSelectElement;
    if (
      target.name === "pair" &&
      OFFSET_PAIRS.includes(target.value as OffsetPair)
    ) {
      showOffsetSheet({
        pair: target.value as OffsetPair,
        x: "",
        y: "",
        message: "",
        failed: false,
      });
    }
  });
  offsetForm.addEventListener("click", (event) => {
    const target = event.target as HTMLElement;
    const open = target.closest<HTMLElement>("[data-offset-open]");
    if (open) {
      const part = open.dataset.offsetOpen === "cut" ? "cut" : "print";
      void window.app
        .workflow({ type: "offset-test", pair: offsetState.pair, part })
        .then((went) => {
          const answer = went as { file?: string; refused?: string } | null;
          showOffsetSheet(
            answer?.file
              ? {
                  message: text("offset.opened", {
                    name: answer.file.split(/[\\/]/).pop() as string,
                  }),
                  failed: false,
                }
              : {
                  message: text("offset.notOpened", {
                    reason: answer?.refused ?? "",
                  }),
                  failed: true,
                },
          );
        });
    } else if (target.closest("[data-offset-forget]")) {
      void window.app.setSettings({
        deviceOffsets: offsetsWith(
          settings.deviceOffsets,
          offsetState.pair,
          null,
        ),
      });
      showOffsetSheet({ message: text("offset.forgotten"), failed: false });
    } else if (target.closest("[data-offset-close]")) {
      offsetSheet.close();
    }
  });
  // The numbers read make the offset, by the button or by Enter in their fields.
  offsetForm.addEventListener("submit", (event) => {
    event.preventDefault();
    showOffsetSheet();
    const kept = offsetKept(offsetState, settings.deviceOffsets, locale);
    if (kept.offset) {
      void window.app.setSettings({
        deviceOffsets: offsetsWith(
          settings.deviceOffsets,
          offsetState.pair,
          kept.offset,
        ),
      });
    }
    showOffsetSheet({
      x: kept.offset ? "" : offsetState.x,
      y: kept.offset ? "" : offsetState.y,
      message: kept.message,
      failed: kept.offset === null,
    });
    if (!kept.offset) {
      offsetForm.querySelector<HTMLInputElement>('input[name="x"]')?.select();
    }
  });
}
