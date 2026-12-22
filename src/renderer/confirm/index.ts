// The page of the window that asks before the X1 moves its head: the question in the
// look of the app's alerts, its default button focused; Enter presses it, Escape
// cancels. It answers once, with the number of the button pressed. The E2E test
// covers it.
import type { ConfirmRequest } from "../../main/confirm.ts";
import { accentProperties } from "../accent.ts";
import { alertHtml } from "../alert.ts";

declare global {
  interface Window {
    readonly confirmation: {
      request(): Promise<ConfirmRequest | null>;
      fit(height: number): void;
      answer(response: number): void;
    };
  }
}

const box = document.querySelector("#confirm") as HTMLElement;
const request = await window.confirmation.request();
if (request) {
  if (request.accent) {
    for (const [name, value] of Object.entries(
      accentProperties(request.accent),
    )) {
      document.documentElement.style.setProperty(name, value);
    }
  }
  document.documentElement.lang = request.locale;
  document.title = request.message;
  box.innerHTML = alertHtml(request);
  let answered = false;
  const answer = (response: number) => {
    if (!answered) {
      answered = true;
      window.confirmation.answer(response);
    }
  };
  box.addEventListener("click", (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>(
      "button[data-answer]",
    );
    if (button) {
      answer(Number(button.dataset.answer));
    }
  });
  addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      answer(request.cancelId);
    } else if (
      event.key === "Enter" &&
      !(document.activeElement instanceof HTMLButtonElement)
    ) {
      event.preventDefault();
      answer(request.defaultId);
    }
  });
  box.querySelector<HTMLButtonElement>("button.default")?.focus();
  // As high as the question, not the window: the body fills the window as it opened.
  // Again whenever the question's height changes, as when its font has come, so that
  // the window never cuts it off.
  const fit = () =>
    window.confirmation.fit(Math.ceil(box.getBoundingClientRect().height));
  fit();
  new ResizeObserver(fit).observe(box);
}
