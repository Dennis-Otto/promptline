/**
 * Files that are dropped on the window beside the chat.
 */

import { openFlatSheet } from "../papercraft/index.ts";
import { filesComing, setFilesComing } from "../state/index.ts";

/** Waits for a file of the user that comes into the drawing, whose objects are then selected. */
export async function comingIn<T>(file: () => Promise<T>): Promise<T> {
  setFilesComing(filesComing + 1);
  try {
    return await file();
  } finally {
    setFilesComing(filesComing - 1);
  }
}

/** Takes files dropped onto the window or pasted into it, one after the other. */
export async function takeFiles(
  files: readonly (() => ReturnType<typeof window.app.dropFile>)[],
) {
  for (const take of files) {
    const taken = await comingIn(take);
    // A model of 3D waits in its sheet for how it comes apart.
    if (typeof taken === "object") {
      await openFlatSheet(taken.model);
    }
  }
}

export function wireDroppedFiles(): void {
  // Files dropped anywhere else in the window, which Electron would show in place of the
  // page: a project, of Promptline or of xTool Studio, opens; a drawing or a picture
  // comes into the document, one after the other.
  window.addEventListener("dragover", (event) => {
    if (
      !event.defaultPrevented &&
      event.dataTransfer?.types.includes("Files")
    ) {
      event.preventDefault();
      event.dataTransfer.dropEffect = "copy";
    }
  });
  window.addEventListener("drop", (event) => {
    const files = [...(event.dataTransfer?.files ?? [])];
    if (event.defaultPrevented || files.length === 0) {
      return;
    }
    event.preventDefault();
    void takeFiles(files.map((file) => () => window.app.dropFile(file)));
  });
}
