/**
 * The library that several computers of the user share, in the settings: its folder
 * chosen, looked at and left, and what was kept aside taken back.
 */
import type { SharedLibraryState } from "../../../shared/library/shared-library.ts";
import { askPage } from "../../alerts/index.ts";
import { locale, text } from "../../language.ts";
import { showGroups } from "../../settings-groups/index.ts";
import { sharingHtml } from "../../sharing-view.ts";
import { settingsSheet } from "../elements/index.ts";

const section = document.querySelector("#library-sharing") as HTMLElement;

let shown: SharedLibraryState = {
  state: "off",
  folder: null,
  at: null,
  counts: {},
  aside: [],
};

function show(state: SharedLibraryState, busy = false) {
  shown = state;
  const focused = document.activeElement as HTMLElement | null;
  const act = section.contains(focused) ? focused?.dataset.sharing : null;
  const open = section.querySelector("details")?.open ?? false;
  section.innerHTML = sharingHtml(state, locale, busy);
  const aside = section.querySelector("details");
  if (aside) {
    aside.open = open;
  }
  if (act && !busy) {
    // The keyboard stays where it was, or goes to the first button where that one went.
    (
      section.querySelector<HTMLElement>(`[data-sharing="${act}"]`) ??
      section.querySelector<HTMLElement>("button")
    )?.focus();
  }
}

/** Shows how the sharing stands, as the settings open or change their language. */
export async function showSharing(): Promise<void> {
  show(await window.app.librarySharing());
}

const ACTS: Record<
  string,
  (file: string) => Promise<SharedLibraryState> | null
> = {
  choose: () => window.app.chooseSharedLibrary(),
  now: () => window.app.shareLibraryNow(),
  back: (file) => window.app.takeSharedBack(file),
  forget: (file) => window.app.forgetShared(file),
  show: () => {
    void window.app.showSharedLibrary();
    return null;
  },
};

section.addEventListener("click", async (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>(
    "[data-sharing]",
  );
  const act = button?.dataset.sharing;
  if (!act) {
    return;
  }
  if (act === "leave") {
    if (
      await askPage(
        text("sharing.leave.ask"),
        text("sharing.leave.detail"),
        text("sharing.leave"),
      )
    ) {
      show(await window.app.leaveSharedLibrary());
    }
    return;
  }
  const done = ACTS[act]?.(button.dataset.file ?? "");
  if (done) {
    button.focus();
    show(shown, true);
    show(await done);
    showGroups();
  }
});

export function wireSharing(): void {
  window.app.onLibrarySharing((state) => {
    if (settingsSheet.open) {
      show(state);
    }
  });
}
