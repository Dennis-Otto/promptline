/**
 * What a click on a plate or a variant does, and how a plate gets its name.
 */

import { plateNameOf } from "../../../shared/document/model.ts";
import {
  addPlateEdit,
  namePlateEdit,
  platesOf,
  removePlateEdit,
} from "../../../shared/document/plates.ts";
import {
  pickVariantEdit,
  type VariantName,
} from "../../../shared/document/variants.ts";
import { locale } from "../../language.ts";
import { plateNameFieldHtml } from "../../plate-bar.ts";
import {
  plateBar,
  plateShown,
  plateTags,
  plateTrack,
  showPlates,
  variantPicks,
} from "../plates/index.ts";
import { current, currentTab, setSelection, view } from "../state/index.ts";
import { commit, setPlateComing, showPlate } from "../view/index.ts";

/**
 * Names a plate in place of its button, in the bar or over the canvas, to tell it
 * apart: Enter or leaving the field keeps the name, an empty one takes it away, and
 * Escape keeps the old one.
 */
function namePlateIn(button: HTMLElement, holder: HTMLElement) {
  if (!current) {
    return;
  }
  const at = Number(button.dataset.plate);
  const template = document.createElement("template");
  template.innerHTML = plateNameFieldHtml(at, plateNameOf(current, at), locale);
  const field = template.content.firstElementChild as HTMLInputElement;
  field.style.left = button.style.left;
  field.style.top = button.style.top;
  button.replaceWith(field);
  field.focus();
  field.select();
  const tab = currentTab;
  let done = false;
  const end = (keep: boolean) => {
    if (done) {
      return;
    }
    done = true;
    const value = field.value;
    // The bar and the names anew, with the name or without.
    delete holder.dataset.shown;
    field.remove();
    if (current) {
      // Another tab chosen meanwhile has a plate of its own there.
      const edit =
        keep && currentTab === tab ? namePlateEdit(current, at, value) : null;
      if (edit) {
        void commit(edit);
      } else if (view) {
        showPlates(view, current);
      }
    }
  };
  field.addEventListener("keydown", (key) => {
    key.stopPropagation();
    if (key.key === "Enter") {
      end(true);
    } else if (key.key === "Escape") {
      end(false);
    }
  });
  field.addEventListener("blur", () => end(true));
}

export function wirePlateActions(): void {
  variantPicks.addEventListener("click", (event) => {
    const name = (event.target as Element).closest<HTMLElement>(
      "[data-variant]",
    )?.dataset.variant;
    const made =
      current && name && pickVariantEdit(current, name as VariantName);
    if (made && typeof made !== "string") {
      setSelection(made.ids);
      void commit(made);
    }
  });
  // The arrow keys show the plate before or after the one shown, as the bar is a toolbar.
  plateBar.addEventListener("keydown", (event) => {
    if (
      !(event.key === "ArrowLeft" || event.key === "ArrowRight") ||
      !(event.target as Element).closest(".plate-track")
    ) {
      return;
    }
    // The plates' alone: the arrow keys move no object that is selected meanwhile.
    event.preventDefault();
    event.stopPropagation();
    showPlate(plateShown + (event.key === "ArrowLeft" ? -1 : 1));
  });
  window.app.onPlateShown((at) => {
    if (current && at < platesOf(current)) {
      setPlateComing(null);
      showPlate(at, true, true);
    } else {
      setPlateComing(at);
    }
  });
  plateBar.addEventListener("click", (event) => {
    const button = (event.target as Element).closest<HTMLElement>("button");
    if (button?.dataset.plateScroll !== undefined) {
      // An arrow scrolls the plates by most of what the track shows.
      const track = plateTrack() as HTMLElement;
      track.scrollBy({
        left: Number(button.dataset.plateScroll) * track.clientWidth * 0.8,
        behavior: "smooth",
      });
      return;
    }
    if (!(button && current)) {
      return;
    }
    if (button.dataset.plate !== undefined) {
      showPlate(Number(button.dataset.plate));
      return;
    }
    void commit(
      button.dataset.plateRemove === undefined
        ? addPlateEdit(current)
        : removePlateEdit(current, Number(button.dataset.plateRemove)),
    );
  });
  plateBar.addEventListener("dblclick", (event) => {
    const button = (event.target as Element).closest<HTMLElement>(
      "button[data-plate]",
    );
    if (button) {
      namePlateIn(button, plateBar);
    }
  });
  // The name of a plate over the canvas: a click makes it the plate shown, a double
  // click names it there.
  plateTags.addEventListener("click", (event) => {
    const tag = (event.target as Element).closest<HTMLElement>(
      "button[data-plate]",
    );
    if (tag) {
      showPlate(Number(tag.dataset.plate), false);
    }
  });
  plateTags.addEventListener("dblclick", (event) => {
    const tag = (event.target as Element).closest<HTMLElement>(
      "button[data-plate]",
    );
    if (tag) {
      namePlateIn(tag, plateTags);
    }
  });
}
