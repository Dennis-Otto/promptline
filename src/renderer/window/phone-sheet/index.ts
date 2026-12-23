/**
 * The sheet that pairs a phone, and the messages that a phone gets.
 */

import type { PhoneStatus } from "../../../shared/phone.ts";
import { locale } from "../../language.ts";
import {
  type NotifySaid,
  phoneNotifyHtml,
  phoneSheetHtml,
  pictureType,
} from "../../phone-sheet.ts";
import {
  type Pending,
  referenceOf,
  thumbnailOf,
} from "../attachments/index.ts";
import { send } from "../chat/index.ts";
import { chooseSlide } from "../chat-actions/index.ts";
import { showPanel } from "../panels/index.ts";
import { formValues } from "../test-grids/index.ts";

// The phone in the home network, as docs/phone.md says: the sheet turns it on, shows
// the QR code that pairs one more phone, and the phones paired; a message of a phone
// goes into the chat as if it were typed here.
const phoneSheet = document.querySelector("#phone-sheet") as HTMLDialogElement;

const phoneForm = document.querySelector("#phone-form") as HTMLFormElement;

const phoneButton = document.querySelector(
  '#titlebar [data-command="phone"]',
) as HTMLElement;

let phoneTimer: number | undefined;

/** The wait for a new code after wrong ones ended the last, one at a time. */
let phonePause: number | undefined;

/** Asks how the phones stand, with a code that pairs one only while the sheet shows it. */
function askPhone() {
  void window.app.phone.status(phoneSheet.open).then(showPhone);
}

function showPhone(status: PhoneStatus) {
  phoneButton.dataset.on = String(status.on);
  phoneButton.dataset.connected = String(status.connected > 0);
  if (phoneSheet.open) {
    // Drawn anew as a phone comes or goes: the keyboard stays at the button where it was,
    // or goes to the switch, where that button is gone or the switch waited for the
    // server, which let the focus go.
    const focused = document.activeElement as HTMLElement;
    const inForm =
      phoneForm.contains(focused) ||
      (phoneForm.dataset.switching === "true" && focused === document.body);
    const id = focused.dataset.remove ?? "";
    phoneForm.innerHTML = phoneSheetHtml(status, locale);
    delete phoneForm.dataset.switching;
    if (inForm) {
      const button =
        phoneForm.querySelector<HTMLElement>(
          `[data-remove="${CSS.escape(id)}"]`,
        ) ?? phoneForm.querySelector<HTMLElement>('input[name="on"]');
      button?.focus();
    }
    // A new code comes a moment after wrong ones ended the last.
    if (status.paused) {
      window.clearTimeout(phonePause);
      phonePause = window.setTimeout(askPhone, 5_000);
    }
  }
}

// The push of Home Assistant, in a form of its own, which the status leaves as it is.
const phoneNotify = document.querySelector("#phone-notify") as HTMLFormElement;

async function showNotify(
  said: NotifySaid | null = null,
  typed?: { url: string; service: string },
) {
  phoneNotify.innerHTML = phoneNotifyHtml(
    await window.app.phone.notify(),
    locale,
    said,
    typed,
  );
}

/** The address and the service as typed in the form, saved or not. */
function typedNotify() {
  const { url = "", service = "" } = formValues(phoneNotify);
  return { url, service };
}

phoneNotify.addEventListener("submit", (event) => {
  event.preventDefault();
  const data = new FormData(phoneNotify);
  const typed = typedNotify();
  void window.app.phone
    .setNotify({ ...typed, token: String(data.get("token") ?? "") })
    .then((saved) =>
      "refused" in saved
        ? showNotify({ kind: "refused", why: saved.refused }, typed)
        : showNotify({ kind: "saved" }),
    );
});

phoneNotify.addEventListener("click", (event) => {
  const act = (event.target as Element).closest<HTMLElement>("[data-notify]")
    ?.dataset.notify;
  if (act === "test") {
    void window.app.phone
      .testNotify()
      .then((problem) =>
        showNotify(
          problem === null
            ? { kind: "sent" }
            : { kind: "failed", message: problem },
          typedNotify(),
        ),
      );
  } else if (act === "remove") {
    void window.app.phone.setNotify(null).then(() => showNotify());
  }
});

export async function openPhoneSheet() {
  const status = await window.app.phone.status();
  if (!phoneSheet.open) {
    phoneSheet.showModal();
  }
  showPhone(status);
  void showNotify();
  // The code to pair with changes after a while: the sheet asks anew while it is open.
  window.clearInterval(phoneTimer);
  phoneTimer = window.setInterval(askPhone, 30_000);
}

phoneSheet.addEventListener("close", () => window.clearInterval(phoneTimer));

phoneForm.addEventListener("change", (event) => {
  const toggle = (event.target as Element).closest<HTMLInputElement>(
    'input[name="on"]',
  );
  if (toggle) {
    toggle.disabled = true;
    phoneForm.dataset.switching = "true";
    void window.app.phone.set(toggle.checked).then(showPhone);
  }
});

phoneForm.addEventListener("click", (event) => {
  const remove = (event.target as Element).closest<HTMLElement>(
    "[data-remove]",
  );
  if (remove?.dataset.remove) {
    void window.app.phone.remove(remove.dataset.remove).then(showPhone);
  }
});

export function wirePhoneSheet(): void {
  window.app.phone.onChanged(askPhone);
  askPhone();
  window.app.phone.onPrompt(async ({ prompt, files, objects, choice }) => {
    // A picture of a slideshow chosen on the phone, as if Use This One was clicked here.
    if (choice) {
      void chooseSlide(choice);
      return;
    }
    // The objects that the phone points at, as the chips of the field point at them.
    const pointed: Pending[] = objects.flatMap((id) => {
      const object = referenceOf(id);
      return object ? [{ object }] : [];
    });
    const items: Pending[] = await Promise.all(
      files.map(async (each) => {
        const file = new File(
          [each.data as Uint8Array<ArrayBuffer>],
          each.name,
          {
            type: pictureType(each.name),
          },
        );
        const thumb = await thumbnailOf(file);
        return {
          file,
          ...(thumb ? { thumb } : {}),
          ...(each.sketch ? { sketch: each.sketch } : {}),
        };
      }),
    );
    showPanel("chat");
    // While the agent works, the message steers it with its photos.
    void send(prompt, [...pointed, ...items]);
  });
}
