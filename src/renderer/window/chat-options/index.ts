/**
 * What the chat works with: the models, the effort, the style of new pictures, and the
 * limits of the plans.
 */

import type { KnownLimits } from "../../../shared/agent-usage.ts";
import { limitsText } from "../../../shared/usage-text.ts";
import {
  chatEffortOptions,
  chatModelChanges,
  chatModelOptions,
  type ListedModel,
  pictureModelOptions,
  pictureStyleOptions,
  styleMenuHtml,
  workingText,
} from "../../chat-models.ts";
import { locale, text } from "../../language.ts";
import { documents } from "../documents/index.ts";
import { messages } from "../elements/index.ts";
import { current, settings } from "../state/index.ts";
import { openWrapSheet } from "../wrap/index.ts";

// The models of the chat: which agent chats, in which model, and what makes pictures.
const chatModelSelect = document.querySelector(
  "#chat-model",
) as HTMLSelectElement;

const pictureModelSelect = document.querySelector(
  "#picture-model",
) as HTMLSelectElement;

const chatEffortSelect = document.querySelector(
  "#chat-effort",
) as HTMLSelectElement;

const pictureStyleSelect = document.querySelector(
  "#picture-style",
) as HTMLSelectElement;

const pictureClearButton = document.querySelector(
  "#picture-clear",
) as HTMLButtonElement;

const styleReferenceButton = document.querySelector(
  "#style-reference",
) as HTMLButtonElement;

const styleMenu = document.querySelector("#style-menu") as HTMLElement;

const chatOptionsButton = document.querySelector(
  "#chat-options-open",
) as HTMLButtonElement;

const chatOptions = document.querySelector("#chat-options") as HTMLElement;

let codexModels: readonly ListedModel[] | null = null;

// What is left of the limits of the plan of the agent chosen, under the models, as the
// agents told them last: anew after each turn, and from the files of Codex as it opens.
const chatLimits = document.querySelector("#chat-limits") as HTMLElement;

let agentLimits: KnownLimits = {};

function showLimits() {
  const limits = agentLimits[settings.chatAgent];
  const shown = limits ? limitsText(limits, Date.now(), text) : null;
  chatLimits.hidden = shown === null;
  chatLimits.textContent = shown?.line ?? "";
  chatLimits.title = shown?.hint ?? "";
  chatLimits.classList.toggle("short", shown?.short === true);
}

function readLimits() {
  void window.app.agentLimits().then((limits) => {
    agentLimits = limits;
    showLimits();
  });
}

/** Whose words a message is, which a screen reader says before it and the page doesn't show. */
function nameSpeakers() {
  messages.style.setProperty("--you", JSON.stringify(text("chat.you")));
  messages.style.setProperty("--agent", JSON.stringify(text("chat.answer")));
}

export function showChatModels() {
  nameSpeakers();
  chatModelSelect.innerHTML = chatModelOptions(settings, codexModels, locale);
  pictureModelSelect.innerHTML = pictureModelOptions(settings, locale);
  chatEffortSelect.innerHTML = chatEffortOptions(settings, locale);
  // How new pictures come shows only while a picture model makes them.
  const pictures = settings.pictureModel !== "off";
  pictureStyleSelect.innerHTML = pictureStyleOptions(settings, locale);
  pictureStyleSelect.hidden = !pictures;
  pictureClearButton.hidden = !pictures;
  pictureClearButton.setAttribute(
    "aria-pressed",
    String(settings.pictureClear),
  );
  showStyleReference();
  // The one button says what is chosen behind it.
  const chosen = (list: HTMLSelectElement) =>
    list.selectedOptions[0]?.textContent ?? "";
  const words = chatOptionsButton.querySelectorAll("span");
  (words[0] as HTMLElement).textContent =
    `${chosen(chatModelSelect)} · ${chosen(chatEffortSelect)}`;
  (words[1] as HTMLElement).textContent = pictures
    ? chosen(pictureStyleSelect)
    : text("chat.noPictures");
  const working = document.querySelector(
    ".working [data-i18n='chat.thinking']",
  ) as HTMLElement | null;
  if (working) {
    working.textContent = workingText(settings, locale);
  }
  showLimits();
}

chatModelSelect.addEventListener("change", () => {
  const changes = chatModelChanges(chatModelSelect.value);
  if (changes) {
    void window.app.setSettings(changes).then(readLimits);
  }
});

pictureModelSelect.addEventListener("change", () => {
  void window.app.setSettings({ pictureModel: pictureModelSelect.value });
});

pictureStyleSelect.addEventListener("change", () => {
  void window.app.setSettings({ pictureStyle: pictureStyleSelect.value });
});

// A picture all the way round a cup, in a sheet of its own.
(
  document.querySelector("#picture-round") as HTMLButtonElement
).addEventListener("click", () => {
  chatOptions.hidePopover();
  void openWrapSheet();
});

pictureClearButton.addEventListener("click", () => {
  void window.app.setSettings({ pictureClear: !settings.pictureClear });
});

// The style of the project under the chat: its picture small, a click shows what it
// does, the switch that uses it for new pictures and the button that takes it away.
function showStyleReference() {
  const reference = current?.styleReference;
  styleReferenceButton.hidden = !reference || settings.pictureModel === "off";
  styleReferenceButton.classList.toggle("off", reference?.off === true);
  const image = styleReferenceButton.querySelector("img") as HTMLImageElement;
  if (reference && image.getAttribute("src") !== reference.src) {
    image.src = reference.src;
  }
  if (styleMenu.matches(":popover-open")) {
    if (reference) {
      styleMenu.innerHTML = styleMenuHtml(reference, locale);
    } else {
      styleMenu.hidePopover();
    }
  }
}

styleReferenceButton.addEventListener("click", () => {
  if (styleMenu.matches(":popover-open")) {
    styleMenu.hidePopover();
    return;
  }
  styleMenu.innerHTML = styleMenuHtml(current?.styleReference, locale);
  const box = styleReferenceButton.getBoundingClientRect();
  styleMenu.style.left = `${Math.max(8, Math.min(box.left, innerWidth - 268))}px`;
  styleMenu.style.bottom = `${Math.max(8, innerHeight - box.top + 6)}px`;
  // From its button within the options, which stay open behind it.
  styleMenu.showPopover({ source: styleReferenceButton });
});

// The options of the chat over their button, as wide as the chat.
chatOptions.addEventListener("beforetoggle", (event) => {
  if ((event as ToggleEvent).newState === "open") {
    const box = chatOptionsButton.getBoundingClientRect();
    chatOptions.style.left = `${box.left}px`;
    chatOptions.style.width = `${box.width}px`;
    chatOptions.style.bottom = `${innerHeight - box.top + 6}px`;
  }
});

chatOptions.addEventListener("toggle", () => {
  const open = chatOptions.matches(":popover-open");
  chatOptionsButton.setAttribute("aria-expanded", String(open));
  if (open) {
    chatModelSelect.focus();
  }
});

styleMenu.addEventListener("toggle", () => {
  styleReferenceButton.setAttribute(
    "aria-expanded",
    String(styleMenu.matches(":popover-open")),
  );
});

styleMenu.addEventListener("change", (event) => {
  const use = (event.target as Element).closest<HTMLInputElement>(
    "[data-style-use]",
  );
  if (use) {
    void window.app.styleReference({ use: use.checked });
  }
});

styleMenu.addEventListener("click", (event) => {
  if ((event.target as Element).closest("[data-style-remove]")) {
    styleMenu.hidePopover();
    void window.app.styleReference({ remove: true });
  }
});

chatEffortSelect.addEventListener("change", () => {
  void window.app.setSettings({ chatEffort: chatEffortSelect.value });
});

export function wireChatOptions(): void {
  window.app.onAgentLimits((limits) => {
    agentLimits = limits;
    showLimits();
  });
  readLimits();
  // A window that starts anew shows all of it left, once its time came.
  setInterval(showLimits, 60_000);
  documents.follow(showStyleReference);
  void window.app.chatModels().then((listed) => {
    codexModels = listed.codex;
    showChatModels();
  });
}
