/**
 * The pictures and the files that the chat shows, with the slideshow of new ones.
 */

import { editGuide } from "../../guide-sheet/index.ts";
import { text } from "../../language.ts";
import type { ChatChip, ChosenSlide } from "../../page.ts";
import { chatRows, drawnFrom, rowOfEntry } from "../chat-rows/index.ts";
import { animate, messages } from "../elements/index.ts";

// The slideshow of new pictures: the arrows, the thumbnails, the arrow keys and the
// digits show another; Use This One sends it to the agent as the user's choice, and the
// quieter buttons keep it in the chat, or put it onto the drawing as it is.
/** Shows the picture of a slideshow at its place, from 0. */
export function showSlide(slideshow: HTMLElement, next: number) {
  const files = [
    ...slideshow.querySelectorAll<HTMLElement>(".slide-files [data-path]"),
  ];
  slideshow.dataset.index = String(next);
  const image = slideshow.querySelector<HTMLImageElement>(".slide");
  if (image) {
    image.src = files[next]?.dataset.url ?? "";
    image.alt = text("chat.picture", {
      number: next + 1,
      count: files.length,
    });
    animate(image, "enter");
  }
  const count = slideshow.querySelector(".slide-count");
  if (count) {
    count.textContent = `${next + 1} / ${files.length}`;
  }
  for (const thumb of slideshow.querySelectorAll("[data-slide-to]")) {
    thumb.setAttribute(
      "aria-pressed",
      String(Number((thumb as HTMLElement).dataset.slideTo) === next),
    );
  }
}

/** A picture as a PNG of 40 pixels in a data URL, for the chip of the message. */
export async function smallPicture(src: string): Promise<string | undefined> {
  try {
    const image = new Image();
    image.src = src;
    await image.decode();
    const scale = 40 / Math.max(image.naturalWidth, image.naturalHeight, 1);
    const shown = document.createElement("canvas");
    shown.width = Math.max(1, Math.round(image.naturalWidth * scale));
    shown.height = Math.max(1, Math.round(image.naturalHeight * scale));
    shown.getContext("2d")?.drawImage(image, 0, 0, shown.width, shown.height);
    return shown.toDataURL("image/png");
  } catch {
    return undefined;
  }
}

/** The chip of a picture chosen, by its number in its slideshow. */
export function choiceChip(choice: ChosenSlide): ChatChip {
  const slideshow = slideshowOf(choice.path);
  const files = slideshow
    ? [...slideshow.querySelectorAll<HTMLElement>(".slide-files [data-path]")]
    : [];
  const number =
    files.findIndex((file) => file.dataset.path === choice.path) + 1;
  return {
    name: text("chat.choiceChip", { number: Math.max(1, number) }),
    thumb: choice.thumb,
  };
}

/**
 * The newest slideshow that shows the file: of the rows drawn, else of the part of the
 * chat not drawn yet, which is drawn then, as a phone may choose from it.
 */
export function slideshowOf(file: string): HTMLElement | null {
  const shows = [...messages.querySelectorAll<HTMLElement>(".slideshow")];
  const shown = shows
    .reverse()
    .find((show) =>
      [...show.querySelectorAll<HTMLElement>(".slide-files [data-path]")].some(
        (each) => each.dataset.path === file,
      ),
    );
  const older = chatRows?.slideshowWith(file, drawnFrom) ?? -1;
  return shown ?? (older >= 0 ? rowOfEntry(older) : null);
}

/**
 * Downloads a file of the chat from its button, which then says for a moment that it
 * is saved, or for good that the chat holds it no more.
 */
export async function downloadFrom(
  button: HTMLButtonElement,
  asked: { file?: string; url?: string; name?: string },
) {
  // A disabled button lets the focus go, so it takes it back when it is enabled again:
  // the keys of the sheet of pictures would otherwise not reach the sheet.
  const focused = document.activeElement === button;
  button.disabled = true;
  // An alert says why it couldn't be saved: the button stays for another try.
  const done = await window.app.downloadFile(asked).catch(() => "failed");
  button.disabled = done === "gone";
  if (
    focused &&
    !button.disabled &&
    (document.activeElement === null ||
      document.activeElement === document.body)
  ) {
    button.focus();
  }
  if (done === "cancelled" || done === "failed") {
    return;
  }
  const label = button.getAttribute("aria-label");
  const words =
    button.lastChild?.nodeType === Node.TEXT_NODE ? button.lastChild : null;
  const before = words?.textContent ?? "";
  const said = text(done === "saved" ? "chat.downloaded" : "chat.downloadGone");
  button.dataset.done = done;
  button.title = said;
  if (label) {
    button.setAttribute("aria-label", said);
  }
  if (words) {
    words.textContent = said;
  }
  if (done === "saved") {
    setTimeout(() => {
      delete button.dataset.done;
      button.title = label ?? "";
      if (label) {
        button.setAttribute("aria-label", label);
      }
      if (words) {
        words.textContent = before;
      }
    }, 2500);
  }
}

export function wireChatPictures(): void {
  // A file that the chat offers, such as an assembly guide, downloaded or opened from its
  // card; a picture chosen in the chat downloaded from its button.
  messages.addEventListener("click", (event) => {
    const target = event.target as Element;
    const save = target.closest<HTMLButtonElement>(".download-save");
    if (save) {
      void downloadFrom(save, {
        file: save.dataset.file ?? "",
        name: save.dataset.name ?? "",
      });
      return;
    }
    const open = target.closest<HTMLButtonElement>(".download-open");
    if (open) {
      void window.app.openFile(open.dataset.file ?? "");
      return;
    }
    const edit = target.closest<HTMLButtonElement>(".download-edit");
    if (edit) {
      void editGuide(edit.dataset.file ?? "", edit);
      return;
    }
    const picture = target.closest<HTMLButtonElement>(".picture-download");
    if (picture) {
      void downloadFrom(picture, {
        url: picture.parentElement?.querySelector("img")?.src ?? "",
        name: text("chat.pictureFile"),
      });
    }
  });
}
