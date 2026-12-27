/**
 * The sheets of the settings and of the shortcuts, and what a change of the settings
 * does at once.
 */

import type { Machine } from "../../../shared/document/machines.ts";
import { modulesEdit } from "../../../shared/document/material-library.ts";
import type {
  LaserModule,
  ModuleKind,
} from "../../../shared/document/materials.ts";
import { modulesOn } from "../../../shared/document/x1-rotary.ts";
import { resolveLocale } from "../../../shared/i18n.ts";
import type {
  CreditLook,
  KeyProvider,
  KeysListed,
  PictureSpendLook,
} from "../../../shared/keys.ts";
import {
  bedViewOf,
  MAX_LOGO,
  MODULE_SETTINGS,
  modulesOf,
  type Settings,
} from "../../../shared/settings.ts";
import { locale, speak, text } from "../../language.ts";
import { type McpClientsView, mcpClientsHtml } from "../../mcp-clients-view.ts";
import { type KeyRefusal, providerKeysHtml } from "../../provider-keys-view.ts";
import { rewritten } from "../../redraw-form.ts";
import {
  controlValue,
  refusalText,
  settingsHtml,
} from "../../settings-form.ts";
import {
  openGroups as openSettingsGroups,
  showGroups,
} from "../../settings-groups/index.ts";
import { shortcutsHtml, typesBrackets } from "../../shortcuts.ts";
import type { Edit } from "../../tools/shapes.ts";
import { showChatModels } from "../chat-options/index.ts";
import { showCheck } from "../check/index.ts";
import { showSteps } from "../device-bar/index.ts";
import { showLaser, showTests } from "../device-sheet/index.ts";
import { laserSheet, settingsSheet } from "../elements/index.ts";
import { showInspector } from "../inspector/index.ts";
import { appearance } from "../kit/index.ts";
import { showLayers } from "../layers/index.ts";
import { offerKerf } from "../material-choice/index.ts";
import { showOrderHere } from "../orders/index.ts";
import { localizePage } from "../page/index.ts";
import { openSetup, showSetup } from "../setup/index.ts";
import { showSharing } from "../sharing/index.ts";
import { showSidebarWidth } from "../sidebar/index.ts";
import {
  bedView,
  current,
  gridShown,
  library,
  selection,
  setBedView,
  setGridSetting,
  setGridShown,
  setSettings,
  setSnapping,
  setStartShown,
  settings,
  snapping,
  testsShown,
} from "../state/index.ts";
import { showTabs, tabList } from "../tabs/index.ts";
import { commit, repaint } from "../view/index.ts";
import {
  gridButton,
  snapButton,
  spacingSelect,
} from "../view-buttons/index.ts";

/** The settings that the grid and the snapping took last; none before the first. */
let gridTaken: Settings | null = null;

export const shortcutsSheet = document.querySelector(
  "#shortcuts",
) as HTMLDialogElement;

const settingsForm = document.querySelector(
  "#settings-form",
) as HTMLFormElement;

// The MCP clients below the settings, and the token of the one just allowed.
const mcpClientsSection = document.querySelector("#mcp-clients") as HTMLElement;

let mcpView: McpClientsView = { clients: [], url: null };

// The keys of other providers of pictures and of models of 3D, above the clients.
const providerKeysSection = document.querySelector(
  "#provider-keys",
) as HTMLElement;

let keysListed: KeysListed = {
  available: false,
  openai: false,
  google: false,
  openrouter: false,
  fal: false,
};

// What the pictures of the user's own keys cost this month, below the keys.
let pictureSpend: PictureSpendLook | null = null;

// What is left of the credit of OpenRouter, and whether its sign-in waits for the browser.
let openRouterCredit: CreditLook | null = null;

let signingIn = false;

/**
 * Shows the section of the keys as it stands, with why a key was refused and whether the
 * budget was, each row anew only where it changed: a key that is being typed as the
 * credit of OpenRouter comes from the network stays in its field.
 */
function showKeysSection(
  refused: KeyRefusal | null = null,
  budgetRefused = false,
) {
  const rows = document.createElement("template");
  rows.innerHTML = providerKeysHtml(keysListed, locale, {
    refused,
    spend: pictureSpend,
    budgetRefused,
    credit: openRouterCredit,
    signingIn,
  });
  rewritten<Element>(providerKeysSection, [...rows.content.children]);
}

/** Keeps the user's own machines in the settings, then takes the step, and shows both. */
export async function keepOwnMachines(
  machines: readonly Machine[],
  edit: Edit | null,
) {
  await window.app.setSettings({ machines });
  setSettings({ ...settings, machines });
  if (edit) {
    await commit(edit);
  } else if (current) {
    showInspector(current, selection);
    showCheck(current);
  }
}

function applySettings(next: Settings) {
  // Other modules show in the layers panel at once, as the chat or the sheet chose them.
  const modulesBefore = JSON.stringify(modulesOf(settings));
  const cellBefore = settings.bedCell;
  setSettings(next);
  // The check looks for the parts that fall through a cell as wide as it is now.
  if (current && next.bedCell !== cellBefore) {
    showCheck(current);
  }
  if (current && JSON.stringify(modulesOf(next)) !== modulesBefore) {
    showLayers(current);
  }
  // A new language takes effect at once: the page, its lists, and an open sheet.
  const language = resolveLocale(next.language, navigator.language);
  if (language !== locale) {
    speak(language);
    localizePage();
    if (tabList) {
      showTabs(tabList);
    }
    showOrderHere();
    // The start page, over which the sheet of the first start asks for the language.
    setStartShown(false);
    if (current) {
      showLayers(current);
      // The words of its button.
      showCheck(current);
    }
    if (settingsSheet.open) {
      settingsForm.innerHTML = settingsHtml(settings, locale);
      mcpClientsSection.innerHTML = mcpClientsHtml(mcpView, locale);
      showKeysSection();
      void showSharing().then(showGroups);
      showGroups();
    }
    if (testsShown()) {
      showTests();
    }
  }
  showSetup();
  // The grid and the snapping take a setting only where it changed, so that their
  // toggles stay as the user left them while another setting changes, as the toggles
  // of the bed, which keep themselves as settings.
  const taken = gridTaken;
  gridTaken = next;
  if (taken?.gridShown !== next.gridShown) {
    setGridShown(next.gridShown);
  }
  if (taken?.snapping !== next.snapping) {
    setSnapping(next.snapping);
  }
  if (taken?.gridSpacing !== next.gridSpacing) {
    setGridSetting(
      next.gridSpacing === "auto" ? "auto" : Number(next.gridSpacing),
    );
    spacingSelect.value = next.gridSpacing;
  }
  gridButton.setAttribute("aria-pressed", String(gridShown));
  snapButton.setAttribute("aria-pressed", String(snapping));
  // The sheet of the devices shows the boxes of the bed as the toggles are now; it
  // comes later in this page, after the first settings, which change nothing.
  const bedBefore = bedView;
  setBedView(bedViewOf(next));
  if (
    (bedBefore.photo !== bedView.photo || bedBefore.found !== bedView.found) &&
    laserSheet.open
  ) {
    showLaser();
  }
  showSidebarWidth(next.sidebarWidth);
  showChatModels();
  // The offsets between devices that the bar of the steps and its sheet show.
  showSteps();
  repaint();
}

export function openSettings() {
  settingsForm.innerHTML = settingsHtml(settings, locale);
  void Promise.all([showMcpClients(), showProviderKeys(), showSharing()]).then(
    showGroups,
  );
  if (!settingsSheet.open) {
    settingsSheet.showModal();
    openSettingsGroups();
  }
}

/** Lists the MCP clients again, with the one just allowed or the name refused. */
async function showMcpClients(
  change: Pick<McpClientsView, "made" | "refused"> = {},
) {
  mcpView = { ...(await window.app.mcpClients()), ...change };
  mcpClientsSection.innerHTML = mcpClientsHtml(mcpView, locale);
}

// A new client by its name, its token shown this once; a refused name stays typed.
mcpClientsSection.addEventListener("submit", async (event) => {
  event.preventDefault();
  const input = mcpClientsSection.querySelector(
    "#mcp-client-name",
  ) as HTMLInputElement;
  const typed = input.value;
  const made = await window.app.allowMcpClient(typed);
  if ("refused" in made) {
    await showMcpClients({ refused: made.refused });
    const again = mcpClientsSection.querySelector(
      "#mcp-client-name",
    ) as HTMLInputElement;
    again.value = typed;
    again.focus();
    return;
  }
  await showMcpClients({
    made: { name: made.client.name, token: made.token, command: made.command },
  });
});

mcpClientsSection.addEventListener("click", async (event) => {
  const button = (event.target as HTMLElement).closest("button");
  if (button?.dataset.revoke) {
    await window.app.revokeMcpClient(button.dataset.revoke);
    await showMcpClients({ made: mcpView.made ?? null });
  } else if (button?.dataset.copy) {
    if (await window.app.copyText(button.dataset.copy)) {
      button.title = text("mcpClients.copied");
    }
  }
});

/**
 * Shows whether each provider has a key, with why the last one wasn't saved, and the
 * budget of the pictures with what this month cost, or what a budget refused takes.
 */
async function showProviderKeys(
  refused: KeyRefusal | null = null,
  budgetRefused = false,
) {
  [keysListed, pictureSpend] = await Promise.all([
    window.app.providerKeys(),
    window.app.pictureSpend(),
  ]);
  if (!keysListed.openrouter) {
    openRouterCredit = null;
  }
  showKeysSection(refused, budgetRefused);
  // The credit of OpenRouter comes after, as OpenRouter answers.
  if (keysListed.openrouter) {
    openRouterCredit = await window.app.openRouterCredit();
    if (keysListed.openrouter) {
      showKeysSection(refused, budgetRefused);
    }
  }
}

// A key goes into the keychain and leaves its field at once; the page never reads it
// back. The budget of the pictures is a setting, kept as the field is left.
providerKeysSection.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.target as HTMLFormElement;
  const input = form.querySelector("input") as HTMLInputElement;
  if (form.dataset.setting === "pictureBudget") {
    input.blur();
    return;
  }
  const key = input.value;
  input.value = "";
  const provider = form.dataset.provider as KeyProvider;
  const saved = await window.app.setProviderKey(provider, key);
  await showProviderKeys(saved === "saved" ? null : { provider, saved });
});

providerKeysSection.addEventListener("change", async (event) => {
  const input = event.target as HTMLInputElement;
  if (input.name === "pictureBudget") {
    const result = await window.app.setSettings({ pictureBudget: input.value });
    await showProviderKeys(null, result.refused.includes("pictureBudget"));
  }
});

providerKeysSection.addEventListener("click", async (event) => {
  const button = (event.target as HTMLElement).closest("button");
  if (button?.dataset.removeKey) {
    keysListed = await window.app.removeProviderKey(
      button.dataset.removeKey as KeyProvider,
    );
    if (!keysListed.openrouter) {
      openRouterCredit = null;
    }
    showKeysSection();
  } else if (button?.dataset.keyPage) {
    void window.app.openKeyPage(button.dataset.keyPage as KeyProvider);
  } else if (button?.dataset.creditPage) {
    void window.app.openRouterCreditPage();
  } else if (button?.dataset.signIn && !signingIn) {
    // The sign-in waits for the browser, and says so, until OpenRouter gave a key or not.
    signingIn = true;
    showKeysSection();
    const saved = await window.app.signInOpenRouter();
    signingIn = false;
    await showProviderKeys(
      saved === "saved" ? null : { provider: "openrouter", saved },
    );
  }
});

// The sheet of the shortcuts, in the language and with the keys of the system.
/** What the keys of the user's keyboard type, as the browser tells it; none until it does. */
let keyLayout: readonly string[] = [];

async function readKeyLayout() {
  const { keyboard } = navigator as Navigator & {
    readonly keyboard?: { getLayoutMap(): Promise<Map<string, string>> };
  };
  const layout = await keyboard?.getLayoutMap().catch(() => null);
  keyLayout = [...(layout?.values() ?? [])];
}

/** Whether the shortcuts show with "[" and "]", or with Page Up and Page Down in their place. */
export function bracketKeys(): boolean {
  return typesBrackets(keyLayout, locale);
}

export function openShortcuts() {
  (shortcutsSheet.querySelector(".shortcut-list") as HTMLElement).innerHTML =
    shortcutsHtml(appearance.platform, locale, bracketKeys());
  shortcutsSheet.showModal();
}

shortcutsSheet
  .querySelector("[data-close]")
  ?.addEventListener("click", () => shortcutsSheet.close());

settingsForm.addEventListener("submit", (event) => event.preventDefault());

// The largest side of a logo in pixels: sharp on paper, and small in the settings.
const LOGO_PIXELS = 900;

/** A picture that the user chose as a data URL that the settings keep: a small PNG, or a JPEG where that is large. */
async function smallPicture(file: File): Promise<string> {
  const picture = new Image();
  const source = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
  picture.src = source;
  await picture.decode();
  // A drawing of vectors may name no size of its own.
  const [width, height] = [
    picture.naturalWidth || LOGO_PIXELS,
    picture.naturalHeight || LOGO_PIXELS,
  ];
  const vectors = file.type === "image/svg+xml";
  const scale = Math.min(
    vectors ? Number.POSITIVE_INFINITY : 1,
    LOGO_PIXELS / Math.max(width, height),
  );
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const drawing = canvas.getContext("2d") as CanvasRenderingContext2D;
  drawing.imageSmoothingQuality = "high";
  drawing.drawImage(picture, 0, 0, canvas.width, canvas.height);
  const png = canvas.toDataURL("image/png");
  if (png.length <= MAX_LOGO) {
    return png;
  }
  // A photo is large as a PNG; on paper its clear parts are white.
  drawing.globalCompositeOperation = "destination-over";
  drawing.fillStyle = "#fff";
  drawing.fillRect(0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.88);
}

/** Keeps a picture of the settings, or none, and shows its row anew, or why it can't be one. */
async function keepPicture(row: HTMLElement, file: File | null) {
  const key = row.dataset.setting as "workshopLogo";
  const refusal = row.querySelector(".refusal") as HTMLElement;
  let why = "";
  try {
    const picture = file ? await smallPicture(file) : "";
    const { refused } = await window.app.setSettings({ [key]: picture });
    why = refused.map((each) => refusalText(each, locale)).join(" ");
    if (why === "") {
      const rows = document.createElement("template");
      rows.innerHTML = settingsHtml({ ...settings, [key]: picture }, locale);
      const next = rows.content.querySelector(`[data-setting="${key}"]`);
      if (next) {
        row.replaceWith(next);
        next.querySelector("button")?.focus();
      }
      return;
    }
  } catch {
    why = text("settings.logoFailed");
  }
  refusal.textContent = why;
  refusal.hidden = false;
}

settingsForm.addEventListener("click", (event) => {
  const button = (event.target as HTMLElement).closest<HTMLElement>(
    "[data-picture]",
  );
  const row = button?.closest<HTMLElement>(".setting");
  if (button && row) {
    if (button.dataset.picture === "choose") {
      row.querySelector<HTMLInputElement>('input[type="file"]')?.click();
    } else {
      void keepPicture(row, null);
    }
  }
});

settingsForm.addEventListener("change", async (event) => {
  const control = event.target as HTMLInputElement;
  if (control.type === "file") {
    const file = control.files?.[0];
    const picked = control.closest<HTMLElement>(".setting");
    control.value = "";
    if (file && picked) {
      await keepPicture(picked, file);
    }
    return;
  }
  const row = control.closest<HTMLElement>(".setting");
  const refusal = row?.querySelector<HTMLElement>(".refusal");
  // A module of the settings runs the layers of its process in the open drawing at
  // once, with the values of its material for it, as one step.
  const kind = (Object.entries(MODULE_SETTINGS) as [ModuleKind, string][]).find(
    ([, key]) => key === control.name,
  )?.[0];
  const modules = kind
    ? { ...modulesOf(settings), [kind]: control.value as LaserModule }
    : null;
  const { refused } = await window.app.setSettings({
    [control.name]: controlValue(control),
  });
  if (current && kind && modules && refused.length === 0) {
    const made = modulesEdit(
      current,
      [kind],
      modulesOn(current.artboard, modules),
      library.materials,
    );
    if (made.operations.length > 0) {
      await commit(made);
    }
    if (kind === "cut") {
      await offerKerf();
    }
  }
  control.setAttribute("aria-invalid", String(refused.length > 0));
  if (refusal) {
    refusal.hidden = refused.length === 0;
    refusal.textContent = refused
      .map((key) => refusalText(key, locale))
      .join(" ");
  }
});

export function wireSettings(): void {
  // A token shows only while the sheet is open, which it was made in.
  settingsSheet.addEventListener("close", () => {
    mcpView = { ...mcpView, made: null, refused: null };
    mcpClientsSection.innerHTML = "";
    // Nor does a key that was typed and not saved wait for the next time.
    providerKeysSection.innerHTML = "";
  });
  applySettings(settings);
  window.app.onSettingsChanged(applySettings);
  if (!settings.welcomed) {
    openSetup();
  }
  window.app.onOpenSettings(openSettings);
  settingsSheet
    .querySelector("[data-close]")
    ?.addEventListener("click", () => settingsSheet.close());
  void readKeyLayout();
  // Another layout chosen in the system holds once the window is back in front.
  window.addEventListener("focus", () => void readKeyLayout());
}
