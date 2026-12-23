// The alerts of the window, those of the main process and those of the page, one after the
// other in one sheet: a question that the user answers, or a note with OK. The browser
// alone runs it, so the end-to-end test covers it.
import { alertHtml } from "../alert.ts";
import { AlertTurns } from "../alert-turns.ts";
import { text } from "../language.ts";

// An alert of the main process, as a sheet of the page: a button answers it, Escape
// answers Cancel, Enter the default button, which has the focus.
const alertSheet = document.querySelector("#alert") as HTMLDialogElement;
// The questions of the main process and those of the page take turns in it, each until
// it is answered; the main process asking anew answers its question before with Cancel.
const alertTurns = new AlertTurns((request) => {
  if (!request) {
    alertSheet.close();
    return;
  }
  alertSheet.innerHTML = alertHtml(request);
  if (!alertSheet.open) {
    alertSheet.showModal();
  }
  alertSheet.querySelector<HTMLButtonElement>("button.default")?.focus();
});
alertSheet.addEventListener("click", (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>(
    "button[data-answer]",
  );
  if (button) {
    alertTurns.answered(Number(button.dataset.answer));
  }
});
alertSheet.addEventListener("cancel", (event) => {
  event.preventDefault();
  alertTurns.answered();
});
// Chromium may close it on Escape without a cancel event: that answers Cancel too. The
// event of a sheet closed here comes later, when it may show the next alert already.
alertSheet.addEventListener("close", () => {
  if (!alertSheet.open) {
    alertTurns.answered();
  }
});
// One that came just as the page began to listen comes twice, and is asked once.
let newest = 0;
window.app.onAlert((alert) => {
  if (alert.id > newest) {
    newest = alert.id;
    alertTurns.ask(
      alert,
      (response) => window.app.answerAlert(alert.id, response),
      true,
    );
  }
});

/**
 * A question of the page as an alert: what, why, and the button that does it beside
 * Cancel; true where the user chose it.
 */
export function askPage(
  message: string,
  detail: string,
  button: string,
): Promise<boolean> {
  return new Promise((resolve) =>
    alertTurns.ask(
      {
        kind: "warning",
        message,
        detail,
        buttons: [button, text("file.cancel")],
        defaultId: 0,
        cancelId: 1,
      },
      (response) => resolve(response === 0),
    ),
  );
}

/** A note of the page that what it was asked can't be done, as an alert with OK. */
export function tell(message: string, detail: string) {
  alertTurns.ask(
    {
      kind: "error",
      message,
      detail,
      buttons: [text("file.ok")],
      defaultId: 0,
      cancelId: 0,
    },
    () => {},
  );
}
