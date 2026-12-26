/**
 * The sheet that traces a picture into paths.
 */

import { BACKGROUND_TOLERANCE } from "../../../shared/document/background.ts";
import type { Picture } from "../../../shared/document/model.ts";
import { applyAll } from "../../../shared/document/operations.ts";
import { colorTracedEdit } from "../../../shared/document/trace-colors.ts";
import { locale, text } from "../../language.ts";
import {
  type ColorsChoice,
  colorsPreviewSvg,
  colorsSizeText,
  oneAtATime,
  readVectorizeSheet,
  rowShows,
  swatchesHtml,
  type VectorResult,
  vectorizeAsk,
  vectorizeSheetHtml,
  vectorPreviewSvg,
  vectorSizeText,
} from "../../vectorize-sheet.ts";
import { vectorizeStep } from "../answers/index.ts";
import { send } from "../chat/index.ts";
import { pictureJobs } from "../kit/index.ts";
import { showPanel } from "../panels/index.ts";
import {
  backgroundStep,
  linesStep,
  pictureStep,
} from "../picture-steps/index.ts";
import { current, setSelection } from "../state/index.ts";

// The sheet that makes a picture into a drawing for the laser: here at once, or by
// the assistant of the chat where the AI prepares the picture first.
export const vectorSheet = document.querySelector(
  "#vector-sheet",
) as HTMLDialogElement;

const vectorForm = document.querySelector("#vector-form") as HTMLFormElement;

let vectorPicture = "";

/** Whether the user said if edges come out exact, else as the picture looks. */
let saidExact = false;

/** What the sheet asks for, from its fields and its button of the threshold. */
function vectorChoice() {
  const values: Record<string, string | boolean> = {
    automatic: saysItself(),
    exactly: saidExact,
  };
  for (const field of vectorForm.querySelectorAll<
    HTMLInputElement | HTMLSelectElement
  >("input, select")) {
    values[field.name] =
      field instanceof HTMLInputElement && field.type === "checkbox"
        ? field.checked
        : field.value;
  }
  return readVectorizeSheet(values, locale);
}

const vectorAutomatic = () =>
  vectorForm.querySelector('[value="automatic"]') as HTMLElement;

/** Whether the picture says itself what is dark. */
const saysItself = () =>
  vectorAutomatic().getAttribute("aria-pressed") === "true";

/** Shows a value on a slider of the sheet and beside it: the threshold, or how many colours. */
function showVectorThreshold(value: number, name = "threshold") {
  const slider = vectorForm.elements.namedItem(name) as HTMLInputElement;
  slider.value = String(value);
  (slider.nextElementSibling as HTMLOutputElement).value = slider.value;
}

/**
 * The drawing over the picture as the sheet asks for it, traced off the page at the
 * pixels of the step itself, so that it is what the button makes, and its size.
 */
const showVectorPreview = oneAtATime(async () => {
  const picture = current?.objects[vectorPicture];
  const choice = vectorChoice();
  if (!vectorSheet.open || picture?.kind !== "image") {
    return;
  }
  const refusal = vectorForm.querySelector(".refusal") as HTMLElement;
  const size = vectorForm.querySelector(".vector-size") as HTMLElement;
  const preview = vectorForm.querySelector(".vector-preview") as HTMLElement;
  const wrong = typeof choice === "string";
  refusal.hidden = !wrong;
  refusal.textContent = wrong ? choice : "";
  if (wrong) {
    return;
  }
  if (choice.mode === "colors") {
    await showVectorColors(picture, choice);
    return;
  }
  const prepared = choice.prepare !== "none";
  preview.hidden = prepared;
  size.textContent = text(
    prepared ? "vectorize.noPreview" : "vectorize.previewing",
  );
  const made = prepared
    ? null
    : await pictureJobs({
        kind: "vectorize",
        picture: { ...picture, transform: [1, 0, 0, 1, 0, 0] },
        options: choice,
      });
  // The sheet may show another picture by now, or none.
  if (!made || !preview.isConnected || !vectorSheet.open) {
    return;
  }
  // The slider stays where the user put it meanwhile.
  if (choice.threshold === null && saysItself() && made.threshold !== null) {
    showVectorThreshold(made.threshold);
  }
  if (!saidExact) {
    (vectorForm.elements.namedItem("exact") as HTMLInputElement).checked =
      made.exact !== undefined;
  }
  (preview.lastElementChild as Element).outerHTML = vectorPreviewSvg(
    made.d ?? "",
    choice.mode === "outline" && choice.work === "cut" ? "cut" : choice.mode,
    picture.width,
    picture.height,
  );
  size.textContent = made.d
    ? vectorSizeText(made.d, locale)
    : text("vectorize.nothing");
});

/** The areas of each colour over the picture as the sheet asks for them, with their swatches. */
async function showVectorColors(picture: Picture, choice: ColorsChoice) {
  const size = vectorForm.querySelector(".vector-size") as HTMLElement;
  const preview = vectorForm.querySelector(".vector-preview") as HTMLElement;
  preview.hidden = false;
  size.textContent = text("vectorize.previewing");
  const made = await pictureJobs({
    kind: "colors",
    picture: { ...picture, transform: [1, 0, 0, 1, 0, 0] },
    count: choice.colors,
    speck: choice.speck,
  });
  if (!preview.isConnected || !vectorSheet.open) {
    return;
  }
  (preview.lastElementChild as Element).outerHTML = colorsPreviewSvg(
    made,
    picture.width,
    picture.height,
  );
  (vectorForm.querySelector(".vector-swatches") as HTMLElement).innerHTML =
    swatchesHtml(made);
  size.textContent =
    made.length > 0
      ? colorsSizeText(made, locale)
      : text("inspector.traceColorsNothing");
}

/** Only the rows of the sheet that the result chosen takes. */
function showVectorRows() {
  const { value } = vectorForm.elements.namedItem("mode") as HTMLSelectElement;
  for (const row of vectorForm.querySelectorAll<HTMLElement>("[data-row]")) {
    row.hidden = !rowShows(row.dataset.row, value);
  }
}

export function openVectorSheet(
  id: string,
  threshold: number | null,
  result: VectorResult = "outline",
) {
  const picture = current?.objects[id];
  if (picture?.kind !== "image") {
    return;
  }
  vectorPicture = id;
  saidExact = false;
  vectorForm.innerHTML = vectorizeSheetHtml(threshold, locale, result);
  const preview = vectorForm.querySelector(".vector-preview") as HTMLElement;
  preview.style.aspectRatio = `${picture.width} / ${picture.height}`;
  preview.style.setProperty("--shape", `${picture.width / picture.height}`);
  (preview.firstElementChild as HTMLImageElement).src =
    picture.original ?? picture.src;
  vectorSheet.showModal();
  void showVectorPreview();
}

vectorForm.addEventListener("input", (event) => {
  const field = event.target as HTMLInputElement;
  if (field.name === "threshold") {
    showVectorThreshold(Number(field.value));
    vectorAutomatic().setAttribute("aria-pressed", "false");
  } else if (field.name === "colors") {
    showVectorThreshold(Number(field.value), "colors");
  } else if (field.name === "exact") {
    saidExact = true;
  } else if (field.name === "mode") {
    showVectorRows();
  }
  if (field.name !== "keepPicture" && field.name !== "svg") {
    void showVectorPreview();
  }
});

vectorForm.addEventListener("click", (event) => {
  const button = (event.target as HTMLElement).closest("button")?.value;
  if (button === "cancel") {
    vectorSheet.close();
  } else if (button === "automatic") {
    vectorAutomatic().setAttribute("aria-pressed", "true");
    void showVectorPreview();
  }
});

/** Takes no second click on the button while the first is at work, which would lay two drawings on each other. */
function vectorBusy(busy: boolean) {
  const button = vectorForm.querySelector('[type="submit"]');
  button?.toggleAttribute("disabled", busy);
  vectorForm.setAttribute("aria-busy", String(busy));
}

vectorForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const picture = current?.objects[vectorPicture];
  if (!current || picture?.kind !== "image") {
    vectorSheet.close();
    return;
  }
  const choice = vectorChoice();
  const refusal = vectorForm.querySelector(".refusal") as HTMLElement;
  if (typeof choice === "string") {
    refusal.textContent = choice;
    refusal.hidden = false;
    return;
  }
  vectorBusy(true);
  if (choice.mode === "colors") {
    const id = vectorPicture;
    void pictureStep(
      id,
      async (shown, picture) =>
        colorTracedEdit(
          shown,
          id,
          await pictureJobs({
            kind: "colors",
            picture,
            count: choice.colors,
            speck: choice.speck,
          }),
          text("inspector.tracedOf", { name: picture.name }),
          choice.keepPicture,
        ),
      (made) => {
        vectorSheet.close();
        setSelection(made.ids);
      },
      () => {
        refusal.textContent = text("inspector.traceColorsNothing");
        refusal.hidden = false;
      },
    )
      .finally(() => vectorBusy(false))
      .then((made) =>
        made && choice.svg ? window.app.exportSelection(made.ids) : undefined,
      );
    return;
  }
  if (choice.prepare !== "none") {
    // ISNet makes the silhouette here, the model of line drawings the line drawing, and
    // the drawing follows in the same step; the chat's picture model makes them only
    // where those can't.
    const id = vectorPicture;
    void pictureStep(
      id,
      async (shown) => {
        const cut =
          choice.prepare === "silhouette"
            ? await backgroundStep(
                shown,
                id,
                BACKGROUND_TOLERANCE,
                1,
                "subject",
                true,
              )
            : await linesStep(shown, id);
        if (!cut || "unavailable" in cut) {
          return null;
        }
        const drawn = await vectorizeStep(
          applyAll(shown, [...cut.operations]).document,
          id,
          choice,
        );
        return (
          drawn && {
            ...drawn,
            operations: [...cut.operations, ...drawn.operations],
          }
        );
      },
      (made) => {
        vectorSheet.close();
        setSelection([made.id]);
      },
      () => {
        vectorSheet.close();
        showPanel("chat");
        void send(vectorizeAsk(picture.name, choice, locale), []);
      },
    ).finally(() => vectorBusy(false));
    return;
  }
  const id = vectorPicture;
  void pictureStep(
    id,
    (shown) => vectorizeStep(shown, id, choice),
    (made) => {
      vectorSheet.close();
      setSelection([made.id]);
    },
    () => {
      refusal.textContent = text("vectorize.nothing");
      refusal.hidden = false;
    },
  )
    .finally(() => vectorBusy(false))
    .then((made) =>
      made && choice.svg ? window.app.exportSelection([made.id]) : undefined,
    );
});
