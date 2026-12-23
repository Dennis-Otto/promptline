/**
 * The models that run in the window for the main process: depth, 3D and text, and the
 * bar that says how far one is.
 */

import { X } from "lucide";
import type { DepthLook } from "../../../shared/depth-look.ts";
import type {
  DepthMethod,
  DrawObject,
} from "../../../shared/document/model.ts";
import { type DepthWorker, depthEstimator } from "../../depth.ts";
import { depthLookText, depthSaid } from "../../depth-bar.ts";
import { escapeHtml } from "../../html.ts";
import {
  cutterFileOf,
  image3dFilesOf,
  makeImage3d,
  type WorkerLike,
} from "../../image3d.ts";
import { locale, text } from "../../language.ts";
import { iconSvg } from "../../layers.ts";
import { pricedLabel } from "../../picture-cost.ts";
import { languagesOf, readTextIn } from "../../read-text.ts";
import { stillThere } from "../../tools/select.ts";
import { announcer, canvas } from "../elements/index.ts";
import { chooseTool } from "../panels/index.ts";
import {
  current,
  selection,
  setSelection,
  settings,
  upscaledLocally,
} from "../state/index.ts";
import { repaint } from "../view/index.ts";

// The depth maps, estimated by a worker off the page with the model that the main
// process downloads once; the worker gives its memory back a while after the last.
export const estimateDepth = depthEstimator(
  () => new Worker("depth-worker.js") as unknown as DepthWorker,
  () => window.app.depthModel(),
  (why) => console.warn("The worker of depth maps failed:", why),
);

/** How the depth map of an object was made, where it is one. */
export function depthOf(
  object: DrawObject | undefined,
): DepthMethod | undefined {
  return object?.kind === "image" ? object.depth?.method : undefined;
}

/**
 * Makes a depth map of the one picture selected, or the depth map selected again the
 * other way, through the main process, which tells how it comes along
 * (onDepthProgress) and selects it once it is there.
 */
export async function makeDepth(method: DepthMethod) {
  const only = current ? stillThere(current, selection) : [];
  if (
    only.length === 1 &&
    current?.objects[only[0] as string]?.kind === "image"
  ) {
    await window.app.depthMap(only[0] as string, method);
  }
}

/** The depth map whose bar shows now, the timer that hides it, and the one that counts the time. */
let depthShown: DepthLook | null = null;

let depthHide = 0;

let depthTick = 0;

/**
 * Shows above the canvas how a depth map comes along: the download of the model with
 * a bar, the estimate or the picture model at work with a ring, then the map with a
 * button that makes it the other way, or why there is none, until a while later.
 */
export function showDepthLook(look: DepthLook | null) {
  depthShown = look;
  clearTimeout(depthHide);
  clearInterval(depthTick);
  let bar = document.querySelector<HTMLElement>("#depth-look");
  if (!bar) {
    bar = document.createElement("div");
    bar.id = "depth-look";
    bar.innerHTML = `<span class="ring" aria-hidden="true"></span><span class="title"></span><span class="depth-detail"></span><progress max="1"></progress><button type="button" class="depth-remake"></button><button type="button" class="depth-close" data-tip="${escapeHtml(text("depth.look.close"))}" aria-label="${escapeHtml(text("depth.look.close"))}">${iconSvg(X).replace('width="24" height="24"', 'width="12" height="12"')}</button>`;
    (bar.querySelector(".depth-remake") as HTMLElement).addEventListener(
      "click",
      () => {
        if (depthShown?.kind === "done") {
          setSelection([depthShown.id]);
          repaint();
          void makeDepth("picture-model");
        }
      },
    );
    (bar.querySelector(".depth-close") as HTMLElement).addEventListener(
      "click",
      () => showDepthLook(null),
    );
    canvas.parentElement?.append(bar);
  }
  const words = look ? depthLookText(look, locale, Date.now(), text) : null;
  bar.hidden = words === null;
  announcer.bar(bar.id, words && depthSaid(words));
  bar.toggleAttribute("data-busy", words?.busy === true);
  (bar.querySelector(".ring") as HTMLElement).hidden = !words?.busy;
  (bar.querySelector(".title") as HTMLElement).textContent = words?.title ?? "";
  (bar.querySelector(".depth-detail") as HTMLElement).textContent =
    words?.detail ?? "";
  const meter = bar.querySelector("progress") as HTMLProgressElement;
  meter.hidden = words?.share === undefined;
  meter.value = words?.share ?? 0;
  const remake = bar.querySelector(".depth-remake") as HTMLElement;
  remake.hidden = words?.remake === undefined;
  remake.textContent = words?.remake
    ? pricedLabel(words.remake, settings.pictureModel, text)
    : "";
  (bar.querySelector(".depth-close") as HTMLElement).hidden =
    !words || words.busy;
  if (look?.kind === "drawing" || look?.kind === "model3d-online") {
    // The time that the picture model or fal.ai takes, counted on.
    depthTick = window.setInterval(() => {
      (bar.querySelector(".depth-detail") as HTMLElement).textContent =
        depthLookText(look, locale, Date.now(), text).detail;
    }, 1000);
  } else if (words && !words.busy) {
    depthHide = window.setTimeout(() => showDepthLook(null), 10_000);
  }
}

export function wireDepth(): void {
  // Models of 3D of pictures for the main process, each by a worker of its own, which the
  // files of ISNet and TripoSR reach from the main process; the page says every few
  // seconds that it is at work, as the worker may run TripoSR for minutes on the processor.
  window.app.onImage3d(({ id, src }) => {
    const alive = window.setInterval(
      () => window.app.image3dProgress(id, null),
      5000,
    );
    void makeImage3d(src, {
      worker: () => new Worker("image3d-worker.js") as unknown as WorkerLike,
      cutter: async () => cutterFileOf(await window.app.image3dCutter()),
      files: async () => image3dFilesOf(await window.app.image3dModel()),
      progress: (stage) => window.app.image3dProgress(id, stage),
    })
      .catch((error: Error) => error.message)
      .then((answer) => {
        clearInterval(alive);
        window.app.answerImage3d(id, answer);
      });
  });
  // The text of a picture for the main process, read by Tesseract.js in a worker of its
  // own, which the page imports at the first text read, with the language data that the
  // main process downloads once; the page says every few seconds that it is at work.
  window.app.onText(({ id, src }) => {
    const alive = window.setInterval(() => window.app.textProgress(id), 5000);
    void readTextIn(src, {
      languages: async () => languagesOf(await window.app.textModel()),
      recognize: async (picture, folder) =>
        (await import("../../tesseract/index.ts")).recognize(picture, folder),
      shown: showDepthLook,
    })
      .catch((error: Error) => error.message)
      .then((answer) => {
        clearInterval(alive);
        window.app.answerText(id, answer);
      });
  });
  // A depth map comes along: the bar says how, and the map is selected once it is there.
  window.app.onDepthProgress((look) => {
    if (look.kind === "done" && current?.objects[look.id]) {
      setSelection([look.id]);
      chooseTool("select");
      repaint();
    }
    // The main process asked for the model; where its tiles failed here, the bar says
    // that Lanczos made the picture larger.
    showDepthLook(
      look.kind === "upscaled" &&
        look.method === "model" &&
        look.id === upscaledLocally
        ? { ...look, method: "local" }
        : look,
    );
  });
}
