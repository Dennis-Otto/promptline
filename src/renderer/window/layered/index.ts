/**
 * The sheet that makes a picture into layers of plywood to stack.
 */

import type { LayeredOptions } from "../../../shared/document/layered.ts";
import { lookOf } from "../../../shared/document/look.ts";
import { documentLook } from "../../../shared/document/own-look.ts";
import { locale, text } from "../../language.ts";
import { layeredStep } from "../answers/index.ts";
import { pictureJobs } from "../kit/index.ts";
import {
  LAYERED_DEFAULTS,
  layeredSheetHtml,
  readLayeredSheet,
  sheetsLoaded,
  stackedPreviewSvg,
} from "../later/index.ts";
import { pictureStep } from "../picture-steps/index.ts";
import { current, setSelection } from "../state/index.ts";

// The sheet that makes a picture into sheets of plywood to stack, with a picture of
// the stack that follows each change, drawn at a lower density than the sheets.
export const layeredSheet = document.querySelector(
  "#layered-sheet",
) as HTMLDialogElement;

const layeredForm = document.querySelector("#layered-form") as HTMLFormElement;

let layeredPicture = "";

/** The density in pixels per mm of the picture of the stack, which is quick to draw. */
const PREVIEW_PER_MM = 3;

function layeredChoice(): LayeredOptions | string {
  const values: Record<string, string> = {};
  for (const field of layeredForm.querySelectorAll<
    HTMLInputElement | HTMLSelectElement
  >("input, select")) {
    values[field.name] = field.value;
  }
  return readLayeredSheet(values, locale);
}

/** The preview that the sheet shows now, so that one made for numbers before shows not. */
let layeredShown = 0;

async function showLayeredPreview() {
  const picture = current?.objects[layeredPicture];
  const choice = layeredChoice();
  const refusal = layeredForm.querySelector(".refusal") as HTMLElement;
  const preview = layeredForm.querySelector(".layered-preview") as HTMLElement;
  layeredShown += 1;
  const shown = layeredShown;
  const outlines =
    picture?.kind === "image" && typeof choice !== "string"
      ? await pictureJobs({
          kind: "layers",
          picture,
          options: choice,
          perMm: PREVIEW_PER_MM,
        })
      : null;
  if (shown !== layeredShown) {
    return;
  }
  refusal.hidden = outlines !== null;
  refusal.textContent =
    typeof choice === "string" ? choice : text("layered.oneTone");
  preview.innerHTML =
    outlines && picture?.kind === "image" && typeof choice !== "string"
      ? stackedPreviewSvg(
          outlines,
          picture.width + 2 * choice.frame,
          picture.height + 2 * choice.frame,
          current ? documentLook(current) : lookOf(null),
        )
      : "";
}

export async function openLayeredSheet(id: string) {
  await sheetsLoaded();
  layeredPicture = id;
  layeredForm.innerHTML = layeredSheetHtml(LAYERED_DEFAULTS, locale);
  layeredSheet.showModal();
  await showLayeredPreview();
}

layeredForm.addEventListener("change", () => void showLayeredPreview());

layeredForm.addEventListener("click", (event) => {
  if ((event.target as HTMLElement).closest('[value="cancel"]')) {
    layeredSheet.close();
  }
});

layeredForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const choice = layeredChoice();
  const id = layeredPicture;
  if (typeof choice === "string") {
    void showLayeredPreview();
    return;
  }
  void pictureStep(
    id,
    (shown) => layeredStep(shown, id, choice),
    (made) => {
      layeredSheet.close();
      setSelection(
        made.operations.flatMap((operation) =>
          operation.type === "add-object" ? [operation.object.id] : [],
        ),
      );
    },
    () => void showLayeredPreview(),
  );
});
