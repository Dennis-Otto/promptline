/**
 * The field of the chat, with the files that are pasted and dropped into it.
 */

import { admitted, leftOutLine } from "../../../shared/attachments.ts";
import type { SketchNote } from "../../../shared/sketch.ts";
import { text } from "../../language.ts";
import { chatEventHtml } from "../../page.ts";
import {
  filesOf,
  type Pending,
  pending,
  pendingList,
  referenceOf,
  showPending,
  thumbnailOf,
} from "../attachments/index.ts";
import { show } from "../chat/index.ts";
import { composer, input } from "../elements/index.ts";
import { showPanel } from "../panels/index.ts";

// The agent starts for the next message as the user starts to write it: Claude Code
// takes seconds to start and to list the tools, which the message then needn't wait
// for. The main process starts it only where none that fits waits, and no turn runs;
// typing asks again now and then, as after the stop button, where the field kept focus.
const WARM_AGAIN = 5_000;

let warmed = Number.NEGATIVE_INFINITY;

function warmChat(): void {
  warmed = performance.now();
  window.app.warmChat(filesOf(pending).length > 0);
}

export const fileInput = composer.querySelector(
  'input[name="files"]',
) as HTMLInputElement;

const chatPanel = document.querySelector("#panel-chat") as HTMLElement;

/** Objects or groups of the document for the next message, each once, and the chat to write it in. */
export function refer(ids: readonly string[]) {
  for (const id of ids) {
    const reference = referenceOf(id);
    if (
      reference &&
      !pending.some((item) => "object" in item && item.object.id === id)
    ) {
      pending.push({ object: reference });
    }
  }
  showPending();
  showPanel("chat");
  input.focus();
}

/**
 * Files for the next message, a sketch with its note; those that can't go say so in
 * one line of the chat, with why, however many there were.
 */
export function addFiles(files: Iterable<File>, sketch?: SketchNote) {
  const chosen = [...files];
  const waiting = filesOf(pending);
  const { taken, left } = admitted(chosen, {
    count: waiting.length,
    bytes: waiting.reduce((sum, file) => sum + file.size, 0),
  });
  for (const at of taken) {
    const file = chosen[at] as File;
    const item: Pending = sketch ? { file, sketch } : { file };
    pending.push(item);
    void thumbnailOf(file).then((thumb) => {
      if (thumb) {
        item.thumb = thumb;
        showPending();
      }
    });
  }
  const why = leftOutLine(left, text);
  if (why) {
    // An error always has its line in the chat.
    show(chatEventHtml({ type: "error", message: why }, text) as string);
  }
  showPending();
}

fileInput.addEventListener("change", () => {
  addFiles(fileInput.files ?? []);
  fileInput.value = "";
});

chatPanel.addEventListener("dragover", (event) => {
  if (event.dataTransfer?.types.includes("Files")) {
    event.preventDefault();
    chatPanel.classList.add("dropping");
  }
});

chatPanel.addEventListener("dragleave", (event) => {
  if (!chatPanel.contains(event.relatedTarget as Node | null)) {
    chatPanel.classList.remove("dropping");
  }
});

chatPanel.addEventListener("drop", (event) => {
  chatPanel.classList.remove("dropping");
  if (event.dataTransfer?.files.length) {
    event.preventDefault();
    addFiles(event.dataTransfer.files);
  }
});

export function wireComposer(): void {
  input.addEventListener("focus", warmChat);
  input.addEventListener("input", () => {
    if (performance.now() - warmed >= WARM_AGAIN) {
      warmChat();
    }
  });
  // Enter sends, Shift+Enter starts a new line; Enter that finishes a composed character
  // of an input method only finishes it.
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      composer.requestSubmit();
    }
  });
  (composer.querySelector(".attach") as HTMLElement).addEventListener(
    "click",
    () => fileInput.click(),
  );
  pendingList.addEventListener("click", (event) => {
    const remove = (event.target as Element).closest<HTMLElement>(
      "[data-remove]",
    );
    if (remove) {
      pending.splice(Number(remove.dataset.remove), 1);
      showPending();
      input.focus();
    }
  });
  input.addEventListener("paste", (event) => {
    const files = event.clipboardData?.files;
    if (files && files.length > 0) {
      event.preventDefault();
      addFiles(files);
    }
  });
}
