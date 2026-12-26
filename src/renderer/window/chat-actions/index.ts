/**
 * What a click in a message of the chat does.
 */

import { text } from "../../language.ts";
import {
  closeLimit,
  continueWith,
  lastMessage,
  limitStop,
  send,
  setLimitStop,
  undoAnswer,
} from "../chat/index.ts";
import {
  downloadFrom,
  showSlide,
  slideshowOf,
  smallPicture,
} from "../chat-pictures/index.ts";
import { openFold, setPinned } from "../chat-rows/index.ts";
import { messages } from "../elements/index.ts";
import { showPanel } from "../panels/index.ts";
import { openRegion } from "../region/index.ts";
import { openSetup } from "../setup/index.ts";

/**
 * The user's choice of a picture of a slideshow: the slideshow folds to it, and the
 * chat goes on at once with the message that names it, which the agent carries on
 * with, or with another message about it, such as to make it a drawing.
 */
export async function chooseSlide(file: string, prompt?: string) {
  const slideshow = slideshowOf(file);
  const files = slideshow
    ? [...slideshow.querySelectorAll<HTMLElement>(".slide-files [data-path]")]
    : [];
  const at = files.findIndex((each) => each.dataset.path === file);
  const shown = files[at];
  if (!slideshow || !shown) {
    return;
  }
  showSlide(slideshow, at);
  slideshow.dataset.chosen = String(at);
  slideshow.classList.remove("open");
  const others = slideshow.querySelector<HTMLElement>(".slide-others");
  others?.setAttribute("aria-expanded", "false");
  if (others) {
    others.textContent = others.dataset.label ?? "";
  }
  const said = slideshow.querySelector(".slide-chosen-text");
  if (said && files.length > 1) {
    said.textContent = text("chat.slideChosen", { number: at + 1 });
  }
  const thumb = await smallPicture(shown.dataset.url ?? "");
  showPanel("chat");
  void send(
    prompt ??
      (files.length > 1
        ? text("chat.choicePrompt", { number: at + 1 })
        : text("chat.choicePromptOne")),
    [],
    thumb ? { path: file, thumb } : { path: file },
  );
}

export function wireChatActions(): void {
  messages.addEventListener("click", (event) => {
    const target = event.target as Element;
    const slideshow = target.closest<HTMLElement>(".slideshow");
    if (!slideshow) {
      return;
    }
    const files = [
      ...slideshow.querySelectorAll<HTMLElement>(".slide-files [data-path]"),
    ];
    const step = target.closest<HTMLElement>("[data-slide]");
    const to = target.closest<HTMLElement>("[data-slide-to]");
    const pick = target.closest<HTMLElement>("[data-pick]");
    const others = target.closest<HTMLElement>(".slide-others");
    const now = Number(slideshow.dataset.index);
    if (step || to) {
      showSlide(
        slideshow,
        to
          ? Number(to.dataset.slideTo)
          : (now + Number(step?.dataset.slide) + files.length) % files.length,
      );
    } else if (others) {
      const open = slideshow.classList.toggle("open");
      others.setAttribute("aria-expanded", String(open));
      others.textContent =
        (open ? others.dataset.fold : others.dataset.label) ?? "";
    } else if (pick) {
      const file = files[now]?.dataset.path;
      if (!file) {
        return;
      }
      // A picture of the slideshow downloaded, which stays to choose from.
      if (pick.dataset.pick === "download") {
        void downloadFrom(pick as HTMLButtonElement, {
          file,
          url: files[now]?.dataset.url ?? "",
          name: file.split(/[\\/]/).pop() ?? "",
        });
        return;
      }
      if (pick.dataset.pick === "choose") {
        void chooseSlide(file);
        return;
      }
      // The picture made into a drawing, here on the computer.
      if (pick.dataset.pick === "vector") {
        void chooseSlide(file, text("quick.vector.prompt"));
        return;
      }
      // One spot of the picture changed, the rest kept.
      if (pick.dataset.pick === "region") {
        void openRegion(file, files[now]?.dataset.url ?? "");
        return;
      }
      // The picture as the style of the project, which new pictures take.
      if (pick.dataset.pick === "style") {
        void window.app.styleReference({ file }).then((done) => {
          if (done) {
            pick.dataset.done = "";
            const label = pick.lastChild;
            if (label) {
              label.textContent = text("chat.styleReference");
            }
          }
        });
        return;
      }
      slideshow.classList.add("picked");
      void window.app.pickPicture(file, pick.dataset.pick === "place");
    }
  });
  // A job of pictures cancelled from its row: its runs end, and the chat says so.
  messages.addEventListener("click", (event) => {
    const cancel = (event.target as Element).closest<HTMLButtonElement>(
      "[data-cancel-job]",
    );
    if (cancel?.dataset.cancelJob) {
      cancel.disabled = true;
      void window.app.cancelPictures(cancel.dataset.cancelJob);
    }
  });
  messages.addEventListener("keydown", (event) => {
    const slideshow = (event.target as Element).closest<HTMLElement>(
      ".slideshow",
    );
    const count = slideshow?.querySelectorAll(
      ".slide-files [data-path]",
    ).length;
    if (!slideshow || !count || count < 2) {
      return;
    }
    const now = Number(slideshow.dataset.index);
    const digit = Number(event.key);
    const next =
      event.key === "ArrowLeft"
        ? (now + count - 1) % count
        : event.key === "ArrowRight"
          ? (now + 1) % count
          : Number.isInteger(digit) && digit >= 1 && digit <= count
            ? digit - 1
            : null;
    if (next !== null) {
      // The key is the slideshow's: it neither nudges the selection nor runs a command.
      event.preventDefault();
      event.stopPropagation();
      showSlide(slideshow, next);
    }
  });
  messages.addEventListener("click", (event) => {
    const target = event.target as Element;
    const copy = target.closest<HTMLElement>(".copy");
    const message = copy?.closest<HTMLElement>("[data-text], [data-prompt]");
    if (copy && message) {
      const words = message.dataset.text ?? message.dataset.prompt ?? "";
      void window.app.copyText(words).then((copied) => {
        copy.dataset.copied = String(copied);
        setTimeout(() => delete copy.dataset.copied, 1500);
      });
      return;
    }
    // The steps of an answer, folded or shown, where they are.
    const fold = target.closest(".step-fold button");
    if (fold) {
      openFold(
        fold.closest(".step-fold") as Element,
        fold.getAttribute("aria-expanded") !== "true",
      );
      setPinned(false);
      return;
    }
    // The steps of an answer of the agent taken back as one, or brought back.
    const turn = target.closest<HTMLElement>(".turn-row")?.dataset.turn;
    if (turn && target.closest(".undo-answer")) {
      void undoAnswer(turn);
      return;
    }
    if (turn && target.closest(".redo-answer")) {
      void window.app.redoTurn(turn);
      return;
    }
    // A task that a limit stopped: it no longer goes on by itself, or the other agent
    // takes over now.
    if (target.closest(".limit-cancel")) {
      if (limitStop) {
        setLimitStop({ ...limitStop, resume: false });
      }
      closeLimit(true);
      void window.app.cancelChatResume();
      return;
    }
    const other = target.closest<HTMLElement>(".limit-switch")?.dataset.agent;
    if (other === "claude" || other === "codex") {
      void continueWith(other);
      return;
    }
    // The agent isn't there, isn't signed in or is too old.
    if (target.closest(".chat-setup")) {
      openSetup();
      return;
    }
    // A turn that hangs goes again, or stops.
    if (target.closest(".stall-retry")) {
      target.closest(".stall-row")?.remove();
      void window.app.retryChat();
      return;
    }
    if (target.closest(".stall-stop")) {
      target.closest(".stall-row")?.remove();
      void window.app.stopChat();
      return;
    }
    if (target.closest(".retry") && lastMessage) {
      for (const row of messages.querySelectorAll(".retry-row")) {
        row.remove();
      }
      void send(lastMessage.prompt, lastMessage.items, lastMessage.choice);
    }
  });
}
