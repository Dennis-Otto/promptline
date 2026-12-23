/**
 * The sheet that marks the region of a picture for the picture model to change.
 */

import type { MessageKey } from "../../../shared/i18n.ts";
import { askPage } from "../../alerts/index.ts";
import { canvasFile } from "../../canvas-file/index.ts";
import { text } from "../../language.ts";
import { openRegionPad, type RegionPad } from "../../region/index.ts";
import { regionSheetHtml } from "../../region-sheet.ts";
import { showPanel } from "../panels/index.ts";

// "Change only this" under a chosen picture of the chat: the user marks the spot and
// says what changes there; a job of the picture model remakes that spot alone, and the
// rest of the picture stays exactly as it was.
const regionSheet = document.querySelector(
  "#region-sheet",
) as HTMLDialogElement;

const regionForm = regionSheet.querySelector("form") as HTMLFormElement;

let regionPad: RegionPad | null = null;

let regionFile = "";

export async function openRegion(file: string, url: string) {
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
  } catch {
    return;
  }
  regionFile = file;
  regionForm.innerHTML = regionSheetHtml(text);
  const send = regionForm.querySelector(
    '[data-region="send"]',
  ) as HTMLButtonElement;
  const field = regionForm.querySelector(
    ".region-prompt",
  ) as HTMLTextAreaElement;
  const ready = () => {
    send.disabled = !regionPad || regionPad.empty() || !field.value.trim();
  };
  regionPad?.close();
  regionPad = null;
  regionPad = openRegionPad(regionForm, {
    picture: image,
    width: image.naturalWidth,
    height: image.naturalHeight,
    room: {
      width: Math.min(680, innerWidth - 96),
      height: Math.max(200, innerHeight - 340),
    },
    changed: ready,
    write: canvasFile,
  });
  field.addEventListener("input", ready);
  regionSheet.showModal();
}

function closeRegion() {
  regionPad?.close();
  regionPad = null;
  regionSheet.close();
}

regionForm.addEventListener("click", (event) => {
  if ((event.target as Element).closest('[data-region="cancel"]')) {
    closeRegion();
  }
});

regionForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const pad = regionPad;
  const send = regionForm.querySelector(
    '[data-region="send"]',
  ) as HTMLButtonElement | null;
  const field = regionForm.querySelector(
    ".region-prompt",
  ) as HTMLTextAreaElement | null;
  const problem = regionForm.querySelector(
    ".region-problem",
  ) as HTMLElement | null;
  if (!(pad && send && field && problem)) {
    return;
  }
  send.disabled = true;
  const say = (why: string) => {
    problem.textContent = text(`region.${why}` as MessageKey);
    problem.hidden = false;
    send.disabled = false;
  };
  void pad.mask().then(async (mask) => {
    if (!mask) {
      say("empty");
      return;
    }
    const started = await window.app.regionEdit({
      file: regionFile,
      mask,
      prompt: field.value,
    });
    if ("problem" in started) {
      say(started.problem);
      return;
    }
    closeRegion();
    showPanel("chat");
  });
});

// Escape beside a painted part asks first, as in the sketch pad.
regionSheet.addEventListener("cancel", (event) => {
  if (!regionPad || regionPad.empty()) {
    return;
  }
  event.preventDefault();
  void askPage(
    text("region.dropAsk"),
    text("region.dropDetail"),
    text("sketch.drop"),
  ).then((drop) => {
    if (drop) {
      closeRegion();
    }
  });
});

regionSheet.addEventListener("close", () => {
  regionPad?.close();
  regionPad = null;
});
