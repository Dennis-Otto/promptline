/**
 * The sheet of a picture that goes all the way round a cup: its form, the picture made
 * beside the main process, the cup with the picture rolled round it, which the pointer
 * and the arrow keys turn, and the picture twice side by side.
 */

import type { Picture } from "../../../shared/document/model.ts";
import { asItCame } from "../../../shared/document/ppi.ts";
import { pictureWhy } from "../../../shared/picture-why.ts";
import type { Pixels } from "../../../shared/png.ts";
import type { WrapLook } from "../../../shared/wrap/look.ts";
import type { CupLook, CupShape } from "../../cup-view.ts";
import { locale, text } from "../../language.ts";
import { chatEventHtml } from "../../page.ts";
import { redrawn } from "../../redraw-form.ts";
import type { OwnPicture, WrapSheetState } from "../../wrap-sheet.ts";
import { show } from "../chat/index.ts";
import { wrap, wrapLoaded } from "../later/index.ts";
import { current, selection, settings } from "../state/index.ts";

const wrapSheet = document.querySelector("#wrap-sheet") as HTMLDialogElement;
const wrapForm = document.querySelector("#wrap-form") as HTMLFormElement;
const wrapFile = document.querySelector("#wrap-file") as HTMLInputElement;
const cupCanvas = document.querySelector("#wrap-cup") as HTMLCanvasElement;
const flatCanvas = document.querySelector("#wrap-flat") as HTMLCanvasElement;
const flatBox = wrapSheet.querySelector(".wrap-flat") as HTMLElement;
const said = wrapSheet.querySelector(".wrap-said") as HTMLElement;
const placing = wrapSheet.querySelector(".wrap-place") as HTMLElement;
const back = wrapSheet.querySelector('[data-wrap="join"]') as HTMLElement;

let state: WrapSheetState | null = null;

/** What the main process told last of a picture round a cup. */
let heard: WrapLook | null = null;

/** The longest side of the user's own picture, in pixels, and that of the picture on the cup. */
const OWN_PIXELS = 3072;
const CUP_PIXELS = 1600;

/** The pixels across that the view of the cup is drawn with: about twice as many as it shows, so that its rim comes out smooth, and few enough that it turns smoothly. */
const VIEW_PIXELS = 640;

// The cup: how it is turned and tilted, the picture on it, and how the view sees it.
let front = 0;
let tilt = 14;
let picture: Pixels | null = null;
let shownUrl = "";
let shape: CupShape = { top: 82, bottom: 82, length: 90, handle: 0 };
let look: CupLook | null = null;
let lookOf = "";
let drawing = 0;

function drawCup() {
  drawing = 0;
  const size = Math.min(VIEW_PIXELS, cupCanvas.clientWidth * 2);
  if (size === 0) {
    return;
  }
  const key = JSON.stringify([shape, size, tilt]);
  if (!look || lookOf !== key) {
    look = wrap.cupLook(shape, size, size, tilt);
    lookOf = key;
  }
  cupCanvas.width = size;
  cupCanvas.height = size;
  (cupCanvas.getContext("2d") as CanvasRenderingContext2D).putImageData(
    new ImageData(wrap.paintedCup(look, picture, front), size, size),
    0,
    0,
  );
  const degrees = Math.round(front * 360) % 360;
  cupCanvas.setAttribute("aria-valuenow", String(degrees));
  cupCanvas.setAttribute("aria-valuetext", text("wrap.turn", { degrees }));
}

/** Draws the cup before the next frame, once for all that changed. */
function showCup() {
  if (drawing === 0) {
    drawing = requestAnimationFrame(drawCup);
  }
}

/** A picture on a canvas at most so large, made smaller in high quality. */
function drawnAt(
  source: HTMLImageElement | ImageBitmap,
  longest: number,
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, longest / Math.max(source.width, source.height));
  canvas.width = Math.max(1, Math.round(source.width * scale));
  canvas.height = Math.max(1, Math.round(source.height * scale));
  const context = canvas.getContext("2d") as CanvasRenderingContext2D;
  context.imageSmoothingQuality = "high";
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** Shows a new picture on the cup, and twice side by side, its ends meeting in the middle. */
async function showPicture(url: string, handle: number) {
  const image = new Image();
  image.src = url;
  await image.decode();
  if (url !== shownUrl) {
    return;
  }
  const small = drawnAt(image, CUP_PIXELS);
  const { data } = (
    small.getContext("2d") as CanvasRenderingContext2D
  ).getImageData(0, 0, small.width, small.height);
  picture = {
    width: small.width,
    height: small.height,
    rgba: new Uint8Array(data.buffer),
  };
  front = wrap.wrapFront({ handle });
  showCup();
  // Whole columns side by side, as a browser that scales two pictures leaves a line between.
  const times = handle > 0 ? 1 : 2;
  flatCanvas.width = small.width * times;
  flatCanvas.height = small.height;
  const flat = flatCanvas.getContext("2d") as CanvasRenderingContext2D;
  for (let at = 0; at < times; at += 1) {
    flat.drawImage(small, at * small.width, 0);
  }
  flatCanvas.setAttribute(
    "aria-label",
    text(handle > 0 ? "wrap.flatHandle" : "wrap.flat"),
  );
  flatBox.hidden = false;
  flatBox.scrollLeft = (flatBox.scrollWidth - flatBox.clientWidth) / 2;
}

/** Shows the sheet as it is now: its form, the cup, and what comes of the picture. */
function showSheet(now: WrapSheetState) {
  state = now;
  const { made, stage, why } = now;
  redrawn(
    wrapForm,
    () => {
      wrapForm.innerHTML = wrap.wrapSheetHtml(
        now,
        settings.pictureModel !== "off",
        locale,
      );
    },
    document.activeElement,
  );
  // The cup of the picture, as long as the sheet asks for the same.
  shape = wrap.wrapShape(now, shape);
  back.textContent = text(now.handle ? "wrap.showHandle" : "wrap.showJoin");
  said.textContent = why
    ? text("wrap.failed", { why: pictureWhy(why, text) })
    : stage
      ? text(`wrap.stage.${stage}`)
      : made
        ? wrap.joinText(made.join, made.cup.handle, text)
        : text("wrap.waiting");
  said.classList.toggle("busy", stage !== null);
  said.classList.toggle("open", made?.join.visible === true && !stage && !why);
  placing.hidden = made === null || stage !== null;
  if (made && made.url !== shownUrl) {
    shownUrl = made.url;
    void showPicture(made.url, made.cup.handle);
  }
  showCup();
}

/** The state of the sheet as its fields are now. */
function now(): WrapSheetState {
  const values: Record<string, string> = {};
  for (const field of wrapForm.querySelectorAll<
    HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
  >("input, select, textarea")) {
    values[field.name] =
      field instanceof HTMLInputElement && field.type === "checkbox"
        ? String(field.checked)
        : field.value;
  }
  return wrap.wrapSheetState(state as WrapSheetState, values, locale);
}

/** The picture of the drawing that is selected, which the sheet offers to join. */
function chosenPicture(): Picture | null {
  const ids = [...selection];
  const object = ids.length === 1 ? current?.objects[ids[0] as string] : null;
  return object?.kind === "image" && !object.wraps ? object : null;
}

/** Opens the sheet, with the cup of the artboard and the picture that is selected. */
export async function openWrapSheet() {
  await wrapLoaded();
  if (!current) {
    return;
  }
  const { artboard } = current;
  const before = state ?? wrap.wrapSheetStart(artboard, locale);
  const chosen = chosenPicture();
  if (!wrapSheet.open) {
    wrapSheet.showModal();
  }
  showSheet({
    // What is being made, or was, keeps its cup.
    ...(before.job || before.made
      ? before
      : wrap.withCup(before, artboard, locale)),
    ...(chosen && !before.job
      ? {
          source: "own" as const,
          own: {
            name: chosen.name,
            src: asItCame(chosen),
            id: chosen.id,
          },
        }
      : {}),
  });
}

/** Says why not at the bottom of the form. */
function refuse(why: string) {
  const refusal = wrapForm.querySelector(".refusal") as HTMLElement;
  refusal.textContent = why;
  refusal.hidden = false;
}

wrapForm.addEventListener("input", () => {
  (wrapForm.querySelector(".refusal") as HTMLElement).hidden = true;
  // The cup follows its sizes as they are typed.
  shape = wrap.wrapShape(now(), shape);
  showCup();
});

wrapForm.addEventListener("change", (event) => {
  const next = now();
  // A choice that shows other fields draws the form again.
  if ((event.target as HTMLElement).matches("select, [type=checkbox]")) {
    showSheet(next);
  } else {
    state = next;
  }
});

wrapForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const next = now();
  const ask = wrap.wrapSheetAsk(next, locale);
  if (typeof ask === "string") {
    refuse(ask);
    return;
  }
  state = next;
  const started = await window.app.wrapPicture(ask);
  if ("refused" in started) {
    refuse(started.refused);
    return;
  }
  const begun: WrapSheetState = {
    ...now(),
    job: started.job,
    stage: next.source === "own" ? "join" : "draw",
    why: null,
  };
  // What it is at, or why there is none, may have come before the answer.
  showSheet(heard?.job === started.job ? wrap.wrapHeard(begun, heard) : begun);
});

wrapSheet.addEventListener("click", async (event) => {
  const act = (event.target as HTMLElement).closest<HTMLElement>("[data-wrap]")
    ?.dataset.wrap;
  switch (act) {
    case "close":
      state = now();
      wrapSheet.close();
      return;
    case "stop":
      void window.app.cancelPictures(state?.job ?? "");
      return;
    case "file":
      wrapFile.value = "";
      wrapFile.click();
      return;
    case "join":
    case "motif":
      front = act === "join" ? 0 : 0.5;
      showCup();
      return;
    case "place": {
      const placed = await window.app.placeWrap(state?.made?.file ?? "");
      if (!placed) {
        said.textContent = text("wrap.notPlaced");
        return;
      }
      state = now();
      wrapSheet.close();
      show(
        chatEventHtml(
          { type: "note", text: text("wrap.placed") },
          text,
        ) as string,
      );
    }
  }
});

// A picture of the user's, made as large as a cup shows sharp.
wrapFile.addEventListener("change", async () => {
  const file = wrapFile.files?.[0];
  if (!file) {
    return;
  }
  let own: OwnPicture;
  try {
    const bitmap = await createImageBitmap(file);
    own = {
      name: file.name,
      src: drawnAt(bitmap, OWN_PIXELS).toDataURL("image/png"),
    };
    bitmap.close();
  } catch {
    refuse(text("wrap.unread", { name: file.name }));
    return;
  }
  showSheet({ ...now(), own });
});

/** How far a drag of the whole width of the view turns the cup, as a share of the way round. */
const DRAG = 0.55;

cupCanvas.addEventListener("pointerdown", (event) => {
  cupCanvas.setPointerCapture(event.pointerId);
});

cupCanvas.addEventListener("pointermove", (event) => {
  if (!cupCanvas.hasPointerCapture(event.pointerId)) {
    return;
  }
  front = wrap.wrapTurned(
    front,
    (-event.movementX / cupCanvas.clientWidth) * DRAG,
  );
  tilt = Math.max(0, Math.min(60, tilt + event.movementY * 0.2));
  showCup();
});

cupCanvas.addEventListener("keydown", (event) => {
  const by = { ArrowLeft: 1 / 72, ArrowRight: -1 / 72 }[event.key];
  if (by === undefined) {
    return;
  }
  event.preventDefault();
  front = wrap.wrapTurned(front, by);
  showCup();
});

export function wireWrap(): void {
  window.app.onWrapLook(async (told) => {
    heard = told;
    await wrapLoaded();
    if (!state) {
      // The agent made one: the sheet shows it once the user opens it.
      if (!current) {
        return;
      }
      state = wrap.wrapSheetStart(current.artboard, locale);
    }
    const next = wrap.wrapHeard(wrapSheet.open ? now() : state, told);
    if (wrapSheet.open) {
      showSheet(next);
    } else {
      state = next;
    }
  });
}
