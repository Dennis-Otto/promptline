/**
 * The groups of the settings beside them: a way to each, the one in sight marked, and a
 * field that leaves only the settings with the words typed. The settings themselves stay
 * one form, in the order that they always had. The end-to-end test runs it.
 */
import { hasWords } from "../settings-find.ts";

const sheet = document.querySelector("#settings") as HTMLDialogElement;
const pane = sheet.querySelector(".settings-groups") as HTMLElement;
const find = sheet.querySelector(".settings-find") as HTMLInputElement;
const list = sheet.querySelector(".settings-nav ul") as HTMLElement;
const none = sheet.querySelector(".settings-none") as HTMLElement;

/** The groups with a name, in their order. */
const groups = () =>
  [...pane.querySelectorAll<HTMLElement>(".settings-group")].filter((group) =>
    group.querySelector("h3"),
  );
const nameOf = (group: HTMLElement) =>
  group.querySelector("h3")?.textContent ?? "";

/** Marks the group whose settings stand at the top of the sheet. */
function markShown() {
  const shown = groups().filter((group) => !group.hidden);
  const top = pane.getBoundingClientRect().top + 24;
  const atEnd = pane.scrollTop + pane.clientHeight >= pane.scrollHeight - 2;
  const now = atEnd
    ? shown.at(-1)
    : (shown.findLast((group) => group.getBoundingClientRect().top <= top) ??
      shown[0]);
  const at = now ? shown.indexOf(now) : -1;
  [...list.querySelectorAll("button")].forEach((button, index) => {
    button.setAttribute("aria-current", String(index === at));
  });
}

/** Leaves the settings that have the words typed, and lists their groups. */
export function showGroups(): void {
  const sought = find.value;
  for (const group of pane.querySelectorAll<HTMLElement>(".settings-group")) {
    const rows = [...group.querySelectorAll<HTMLElement>(".setting")];
    for (const row of rows) {
      const options = [...row.querySelectorAll("option")]
        .map((option) => option.textContent)
        .join(" ");
      row.toggleAttribute(
        "data-sought-off",
        !hasWords(`${nameOf(group)} ${row.textContent} ${options}`, sought),
      );
    }
    group.hidden =
      rows.length > 0
        ? rows.every((row) => row.hasAttribute("data-sought-off"))
        : !hasWords(group.textContent ?? "", sought);
  }
  const shown = groups().filter((group) => !group.hidden);
  none.hidden = shown.length > 0;
  list.replaceChildren(
    ...shown.map((group) => {
      const item = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.className = "settings-way";
      button.textContent = nameOf(group);
      button.addEventListener("click", () => {
        group.scrollIntoView({ block: "start" });
        group
          .querySelector<HTMLElement>("input, select, button")
          ?.focus({ preventScroll: true });
      });
      item.append(button);
      return item;
    }),
  );
  markShown();
}

/** The sheet opens with all of it, at its beginning. */
export function openGroups(): void {
  find.value = "";
  pane.scrollTop = 0;
  showGroups();
  find.focus();
}

find.addEventListener("input", () => {
  pane.scrollTop = 0;
  showGroups();
});
find.addEventListener("keydown", (event) => {
  // Escape empties the field first, and only then closes the sheet.
  if (event.key === "Escape" && find.value !== "") {
    event.preventDefault();
    event.stopPropagation();
    find.value = "";
    showGroups();
  }
});
pane.addEventListener("scroll", markShown);
