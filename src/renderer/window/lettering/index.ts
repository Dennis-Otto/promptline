/**
 * The sheet of the name in a design: marks where it stands, has another drawn in its
 * place and keeps the design as a template that asks for the name.
 */

import type { Lettering } from "../../../shared/document/lettering.ts";
import {
  markAreaEdit,
  outlineBox,
} from "../../../shared/document/lettering-edit.ts";
import type { Bounds } from "../../../shared/document/region.ts";
import { askPage } from "../../alerts/index.ts";
import { locale, text } from "../../language.ts";
import {
  areaBetween,
  areaNudged,
  FIRST_AREA,
  frameOf,
  letteringSheetHtml,
  letteringValues,
} from "../../lettering-sheet.ts";
import { note } from "../elements/index.ts";
import { showPanel } from "../panels/index.ts";
import { current } from "../state/index.ts";
import { commit } from "../view/index.ts";

const sheet = document.querySelector("#lettering-sheet") as HTMLDialogElement;

const form = document.querySelector("#lettering-form") as HTMLFormElement;

/** The outline that the sheet shows, its box and the frame round its name. */
let shown: { id: string; box: Bounds; area: Lettering["area"] } | null = null;

/** Opens the sheet for the outline of an object; a word where it is none. */
export function openLetteringSheet(id: string | undefined): void {
  const object = id === undefined ? undefined : current?.objects[id];
  const box = object?.kind === "path" ? outlineBox(object.d) : null;
  if (object?.kind !== "path" || !box) {
    note(text("lettering.none"));
    return;
  }
  const area = object.lettering?.area ?? FIRST_AREA;
  shown = { id: object.id, box, area };
  form.innerHTML = letteringSheetHtml(
    {
      d: object.d,
      box,
      text: object.lettering?.text ?? "",
      area,
      marked: Boolean(object.lettering),
    },
    locale,
  );
  sheet.showModal();
  form
    .querySelector<HTMLInputElement>(
      `input[name="${object.lettering ? "lettering-new" : "lettering-text"}"]`,
    )
    ?.focus();
  showDone();
}

/** The frame as it is now, over the outline. */
function showFrame() {
  const rect = form.querySelector("rect");
  if (!shown || !rect) {
    return;
  }
  for (const [name, value] of Object.entries(frameOf(shown.area, shown.box))) {
    rect.setAttribute(name, String(value));
  }
}

/** The button says what it does: draws another name, or keeps the mark. */
function showDone() {
  const { next } = letteringValues((name) => new FormData(form).get(name));
  const done = form.querySelector('[data-lettering="done"]') as HTMLElement;
  done.textContent = text(next ? "lettering.draw" : "lettering.keep");
}

function refuse(why: string) {
  const refusal = form.querySelector(".refusal") as HTMLElement;
  refusal.textContent = why;
  refusal.hidden = why === "";
}

/** The point of the outline under the pointer, in its own mm. */
function pointAt(svg: SVGSVGElement, event: PointerEvent): [number, number] {
  const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(
    (svg.getScreenCTM() as DOMMatrix).inverse(),
  );
  return [x, y];
}

/**
 * Another name asked for in a design, whose pictures the chat shows; whether it is on
 * its way, with why not as a word on the canvas.
 */
export async function drawAnotherName(
  id: string,
  name: string,
): Promise<boolean> {
  const asked = await window.app.changeName(id, name);
  if ("refused" in asked) {
    note(asked.refused);
    return false;
  }
  showPanel("chat");
  return true;
}

/** Keeps the design as a template, where the user agrees to replace one of its name. */
async function keepTemplate(name: string, id: string): Promise<boolean> {
  const same = (await window.app.templates()).find(
    (each) => each.name.toLowerCase() === name.toLowerCase(),
  );
  if (
    same &&
    !(await askPage(
      text("templates.replaceAsk", { name: same.name }),
      text("templates.replaceDetail"),
      text("templates.replace"),
    ))
  ) {
    return false;
  }
  // What belongs to the design stays with it, such as the engraving of a group.
  const group = current?.objects[id]?.group;
  const ids = group
    ? Object.values(current?.objects ?? {}).flatMap((object) =>
        object.group === group ? [object.id] : [],
      )
    : [id];
  const saved = await window.app.saveTemplate(name, ids);
  if (!Array.isArray(saved)) {
    refuse(saved.refused);
    return false;
  }
  note(text("lettering.saved", { name }));
  return true;
}

async function finish() {
  if (!(shown && current)) {
    return;
  }
  const { id, area } = shown;
  const values = letteringValues((name) => new FormData(form).get(name));
  if (!values.text) {
    refuse(text("lettering.textFirst"));
    form
      .querySelector<HTMLInputElement>('input[name="lettering-text"]')
      ?.focus();
    return;
  }
  const edit = markAreaEdit(current, id, { text: values.text, area });
  if (edit) {
    await commit(edit);
  }
  if (values.template && !(await keepTemplate(values.template, id))) {
    return;
  }
  sheet.close();
  if (values.next) {
    await drawAnotherName(id, values.next);
  }
}

export function wireLettering(): void {
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    void finish();
  });
  form.addEventListener("input", showDone);
  form.addEventListener("click", (event) => {
    const act = (event.target as Element).closest<HTMLElement>(
      "[data-lettering]",
    )?.dataset.lettering;
    if (act === "cancel") {
      sheet.close();
    } else if (act === "remove" && shown && current) {
      void commit(markAreaEdit(current, shown.id, null));
      sheet.close();
    }
  });
  form.addEventListener("pointerdown", (event) => {
    const svg = (event.target as Element).closest<SVGSVGElement>("svg");
    if (!svg || !shown || event.button !== 0) {
      return;
    }
    event.preventDefault();
    svg.focus();
    svg.setPointerCapture(event.pointerId);
    const from = pointAt(svg, event);
    const move = (moved: PointerEvent) => {
      if (shown) {
        shown.area = areaBetween(from, pointAt(svg, moved), shown.box);
        showFrame();
      }
    };
    svg.addEventListener("pointermove", move);
    svg.addEventListener(
      "lostpointercapture",
      () => svg.removeEventListener("pointermove", move),
      { once: true },
    );
  });
  form.addEventListener("keydown", (event) => {
    const area =
      shown && (event.target as Element).matches("svg")
        ? areaNudged(shown.area, event.key, event.shiftKey)
        : null;
    if (shown && area) {
      event.preventDefault();
      shown.area = area;
      showFrame();
    }
  });
  sheet.addEventListener("close", () => {
    shown = null;
  });
}
