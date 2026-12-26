/**
 * The sheet of the pictures and the PDFs that the chat made.
 */

import { webLink } from "../../../shared/web-address.ts";
import { askPage } from "../../alerts/index.ts";
import {
  type ChatMedia,
  isPdf,
  mediaHtml,
  mediaViewHtml,
  pictureName,
} from "../../chat-find.ts";
import { gifTempo } from "../../gif-tempo/index.ts";
import { locale, text } from "../../language.ts";
import { pictureFile } from "../../sent-files.ts";
import { thumbnailOf } from "../attachments/index.ts";
import { chatMedia, send } from "../chat/index.ts";
import { downloadFrom, showSlide } from "../chat-pictures/index.ts";
import { chatTools, rowOfEntry, stepFound } from "../chat-rows/index.ts";
import { mediaBody, mediaSheet, messages } from "../elements/index.ts";
import { showPanel } from "../panels/index.ts";
import { openSketch, stillOf } from "../sketch/index.ts";
import {
  type ChatMediaRow,
  media,
  mediaPictures,
  mediaShown,
  setMedia,
  setMediaShown,
} from "../state/index.ts";

/**
 * A view of the 3D model large in the sheet of the pictures, by a click or Enter on it,
 * or on the canvas that plays it at the tempo of its bar (gif-tempo/index.ts).
 */
function openView(event: Event) {
  const view = (event.target as Element).closest<HTMLElement>(".view");
  if (!view) {
    return;
  }
  if (event instanceof KeyboardEvent && event.key !== "Enter") {
    return;
  }
  event.preventDefault();
  openMediaSheet();
  const at = mediaPictures().findIndex(
    (each) =>
      each.item.kind === "picture" && each.item.file === view.dataset.path,
  );
  if (at >= 0) {
    showMediaPicture(at);
  }
}

// An animation plays at the tempo of the slider under it, in the chat and large in the
// sheet of the pictures, one tempo for both; docs/mcp.md.
const gifTexts = { text: () => text, locale: () => locale };

/** Opens the sheet with each picture and PDF of the chat as it is now. */
export function openMediaSheet() {
  setMedia(chatMedia());
  showMediaGrid();
  if (!mediaSheet.open) {
    mediaSheet.showModal();
  }
}

/** Shows all of them; back from one large, with the focus on its tile. */
function showMediaGrid() {
  const was = mediaShown === null ? undefined : mediaPictures()[mediaShown];
  setMediaShown(null);
  mediaBody.innerHTML = mediaHtml(
    media.map((each) => each.item),
    text,
  );
  if (was) {
    mediaBody
      .querySelector<HTMLElement>(
        `[data-media="${media.indexOf(was)}"] .media-view`,
      )
      ?.focus();
  }
}

/** Shows a picture large, at once as the chat has it, then whole as its file is. */
function showMediaPicture(at: number) {
  const pictures = mediaPictures();
  const shown = pictures[at]?.item;
  if (shown?.kind !== "picture") {
    return;
  }
  setMediaShown(at);
  // The focus stays in the sheet, for its keys: on the arrow that was clicked, else
  // on Download.
  const step =
    document.activeElement instanceof HTMLElement
      ? document.activeElement.dataset.mediaStep
      : undefined;
  mediaBody.innerHTML = mediaViewHtml(shown.src, at, pictures.length, text);
  mediaBody
    .querySelector<HTMLElement>(
      step ? `[data-media-step="${step}"]` : '[data-media-act="download"]',
    )
    ?.focus();
  if (shown.file) {
    void window.app.chatPicture(shown.file).then((whole) => {
      const big = mediaBody.querySelector<HTMLImageElement>(".media-big");
      if (whole && big && mediaShown === at) {
        big.src = whole;
      }
    });
  }
}

/** Saves a picture or a file of the chat where the user chooses, from its button. */
function downloadMedia(button: HTMLButtonElement, item: ChatMedia) {
  return item.kind === "picture"
    ? downloadFrom(button, {
        file: item.file,
        url: item.src,
        name: pictureName(item.file, text),
      })
    : downloadFrom(button, { file: item.file, name: item.name });
}

/** Sends a picture of the sheet with the message that makes it a drawing, here on the computer. */
async function vectorizeMedia({ file, src }: ChatMedia & { kind: "picture" }) {
  const whole = (file && (await window.app.chatPicture(file))) || src;
  const picture = pictureFile(whole, pictureName(file, text));
  mediaSheet.close();
  showPanel("chat");
  const thumb = await thumbnailOf(picture);
  void send(text("quick.vector.prompt"), [
    thumb ? { file: picture, thumb } : { file: picture },
  ]);
}

/** Shows a picture of the sheet where it is in the chat, marked for a moment. */
function findMedia(entry: ChatMediaRow) {
  mediaSheet.close();
  showPanel("chat");
  const { slide } = entry;
  // A row of a part of the chat not drawn yet: that part drawn, and its row there.
  const row = entry.row.isConnected
    ? entry.row
    : rowOfEntry(Number(entry.row.dataset.entry));
  if (!row) {
    return;
  }
  // A slideshow folded to the picture chosen keeps it; one open shows this one.
  if (
    row.classList.contains("slideshow") &&
    (row.dataset.chosen === undefined || row.classList.contains("open"))
  ) {
    showSlide(row, slide);
  }
  row.scrollIntoView({ block: "center" });
  row.classList.remove("media-found");
  void row.offsetWidth;
  row.classList.add("media-found");
  setTimeout(() => row.classList.remove("media-found"), 1700);
}

function stepMedia(step: number) {
  const count = mediaPictures().length;
  if (mediaShown !== null && count > 0) {
    showMediaPicture((mediaShown + step + count) % count);
  }
}

export function wireMedia(): void {
  chatTools.addEventListener("click", (event) => {
    const target = event.target as Element;
    const step = target.closest<HTMLElement>("[data-find]");
    if (step) {
      stepFound(Number(step.dataset.find));
    } else if (target.closest(".chat-media-open")) {
      openMediaSheet();
    }
  });
  // A link of an answer, in the chat or in the notes of a release, opens in the browser of
  // the system once the user has seen where it leads: its address can come from a page that
  // others wrote, and can carry what the chat knows.
  document.addEventListener("click", (event) => {
    const link = (event.target as Element).closest<HTMLAnchorElement>(
      "a.web-link",
    );
    if (!link) {
      return;
    }
    event.preventDefault();
    const site = webLink(link.href)?.site ?? "";
    void askPage(
      text("chat.link.ask", { site }),
      link.href,
      text("chat.link.open"),
    ).then((open) => open && window.app.openLink(link.href));
  });
  messages.addEventListener("click", openView);
  messages.addEventListener("keydown", openView);
  gifTempo(
    messages,
    { pictures: "img.view", key: (view) => view.dataset.path },
    gifTexts,
  );
  gifTempo(
    mediaBody,
    {
      pictures: "img.media-big",
      key: () => {
        const shown =
          mediaShown === null ? undefined : mediaPictures()[mediaShown]?.item;
        return shown?.kind === "picture" && shown.file ? shown.file : undefined;
      },
      bar: (bar, canvas) => canvas.closest(".media-stage")?.after(bar),
    },
    gifTexts,
  );
  mediaBody.addEventListener("click", (event) => {
    const target = event.target as Element;
    const download = target.closest<HTMLButtonElement>("[data-media-download]");
    if (download) {
      const entry = media[Number(download.dataset.mediaDownload)];
      if (entry) {
        void downloadMedia(download, entry.item);
      }
      return;
    }
    const view = target.closest<HTMLButtonElement>(".media-view");
    if (view) {
      const entry =
        media[Number(view.closest<HTMLElement>("[data-media]")?.dataset.media)];
      if (entry?.item.kind === "picture") {
        showMediaPicture(mediaPictures().indexOf(entry));
      } else if (entry && isPdf(entry.item.name)) {
        void window.app.openFile(entry.item.file);
      } else if (entry) {
        void downloadMedia(view, entry.item);
      }
      return;
    }
    const step = target.closest<HTMLElement>("[data-media-step]");
    if (step) {
      stepMedia(Number(step.dataset.mediaStep));
      return;
    }
    const act = target.closest<HTMLButtonElement>("[data-media-act]");
    const shown = mediaShown === null ? undefined : mediaPictures()[mediaShown];
    if (act?.dataset.mediaAct === "all") {
      showMediaGrid();
    } else if (act?.dataset.mediaAct === "download" && shown) {
      void downloadMedia(act, shown.item);
    } else if (act?.dataset.mediaAct === "find" && shown) {
      findMedia(shown);
    } else if (
      act?.dataset.mediaAct === "draw" &&
      shown?.item.kind === "picture"
    ) {
      // Draw on It: the pad over this picture, of an animation the frame shown now.
      const { file } = shown.item;
      void stillOf(file).then((still) => {
        mediaSheet.close();
        void openSketch({ file, still });
      });
    } else if (
      act?.dataset.mediaAct === "vector" &&
      shown?.item.kind === "picture"
    ) {
      void vectorizeMedia(shown.item);
    }
  });
  // The keys of the sheet stay in it: the arrows show the picture before or after, and
  // Escape goes back to all of them before it closes the sheet.
  mediaSheet.addEventListener("keydown", (event) => {
    if (mediaShown !== null && event.key === "ArrowLeft") {
      stepMedia(-1);
    } else if (mediaShown !== null && event.key === "ArrowRight") {
      stepMedia(1);
    } else if (mediaShown !== null && event.key === "Escape") {
      event.preventDefault();
      showMediaGrid();
    }
    if (!(event.ctrlKey || event.metaKey)) {
      event.stopPropagation();
    }
  });
  // Escape while a picture is shown goes back to all of them also when the focus has
  // left the sheet, as it does while its Download button is disabled.
  mediaSheet.addEventListener("cancel", (event) => {
    if (mediaShown !== null) {
      event.preventDefault();
      showMediaGrid();
    }
  });
}
