/**
 * The first start: whether an agent is there and signed in.
 */

import { locale } from "../../language.ts";
import {
  type AgentReadiness,
  type AgentSetupStep,
  type AgentSetups,
  setupSheetHtml,
} from "../../setup-sheet.ts";
import { openLaserSheet } from "../devices/index.ts";
import { settingsSheet } from "../elements/index.ts";
import { chooseStartMaterial } from "../material-choice/index.ts";
import { startMaterialHtml } from "../start-page/index.ts";
import { settings } from "../state/index.ts";

// The setup of the first start: the language, the machine of new documents, whether
// the agents of the chat are ready, and the way to pair a device. Each choice takes
// effect at once; once started, it stays away, and the settings open it again.
let setupAgents: AgentReadiness = null;

/** What the user began to set up in a terminal, whose end the sheet looks for by itself. */
let setups: AgentSetups = {};

/** The sheet again with the settings and the agents as they are now, where it is open. */
export function showSetup() {
  const sheet = document.querySelector<HTMLDialogElement>("#setup-sheet");
  const form = document.querySelector<HTMLFormElement>("#setup-form");
  if (!(sheet?.open && form)) {
    return;
  }
  const focused = (document.activeElement as HTMLElement | null)?.getAttribute(
    "name",
  );
  const step =
    document.activeElement?.closest<HTMLElement>("[data-agent]")?.dataset.agent;
  form.innerHTML = setupSheetHtml(
    settings,
    setupAgents,
    locale,
    setups,
    startMaterialHtml(),
  );
  // The field or the button that had the focus has it again; the one that starts where
  // an agent got ready meanwhile, whose button went.
  if (focused) {
    form.querySelector<HTMLElement>(`[name="${focused}"]`)?.focus();
  } else if (step) {
    (
      form.querySelector<HTMLElement>(`[data-agent="${step}"] button`) ??
      form.querySelector<HTMLElement>('[data-setup="done"]')
    )?.focus();
  }
}

const setupSheet = document.querySelector("#setup-sheet") as HTMLDialogElement;

const setupForm = document.querySelector("#setup-form") as HTMLFormElement;

/** Asks again whether Claude Code and Codex are ready, which takes a moment. */
function checkAgents() {
  setupAgents = null;
  showSetup();
  void window.app.agentReadiness().then((ready) => {
    setupAgents = ready;
    showSetup();
  });
}

/** How often the sheet looks whether the terminal is done, and for how long, in ms. */
const SETUP_LOOK = 4000;

const SETUP_WAIT = 15 * 60_000;

let setupLook: ReturnType<typeof setTimeout> | undefined;

/** Looks again and again whether the agent is ready that the user sets up in the terminal. */
function lookForSetup(agent: "claude" | "codex", until: number) {
  clearTimeout(setupLook);
  setupLook = setTimeout(async () => {
    const before = setupAgents?.[agent];
    const ready = await window.app.agentReadiness();
    if (!setupSheet.open || setups[agent] !== "waiting") {
      return;
    }
    // Installed, but not signed in yet: the terminal goes on with it.
    if (ready[agent] === "ready" || Date.now() > until) {
      setups = {};
    }
    if (ready[agent] !== before || !setups[agent]) {
      setupAgents = ready;
      showSetup();
    }
    if (setups[agent]) {
      lookForSetup(agent, until);
    }
  }, SETUP_LOOK);
}

/** Installs an agent, updates it or signs in to it, in a terminal, and waits for it. */
async function setUpAgent(agent: "claude" | "codex", step: AgentSetupStep) {
  const opened = await window.app.agentSetup(agent, step);
  // The page of Codex says how it is installed: the user comes back and checks again.
  if (opened && agent === "codex" && step === "install") {
    return;
  }
  setups = { [agent]: opened ? "waiting" : "refused" };
  showSetup();
  if (opened) {
    lookForSetup(agent, Date.now() + SETUP_WAIT);
  }
}

export function openSetup() {
  setups = {};
  if (!setupSheet.open) {
    setupSheet.showModal();
  }
  checkAgents();
  setupForm.querySelector<HTMLElement>('[data-setup="done"]')?.focus();
}

/** Closes the sheet; the next start goes without it. */
function finishSetup() {
  setupSheet.close();
  if (!settings.welcomed) {
    void window.app.setSettings({ welcomed: true });
  }
}

setupForm.addEventListener("change", (event) => {
  const field = event.target as HTMLSelectElement;
  if (field.name === "start-material") {
    void chooseStartMaterial(field.value);
    return;
  }
  void window.app.setSettings({ [field.name]: field.value });
});

setupForm.addEventListener("click", (event) => {
  const action = (event.target as Element).closest<HTMLElement>("[data-setup]")
    ?.dataset.setup;
  const row = (event.target as Element).closest<HTMLElement>("[data-agent]");
  const step = (event.target as Element).closest<HTMLElement>("[data-step]")
    ?.dataset.step;
  if (action === "recheck") {
    setups = {};
    checkAgents();
  } else if (action === "agent") {
    void setUpAgent(
      row?.dataset.agent as "claude" | "codex",
      step as AgentSetupStep,
    );
  } else if (action === "devices") {
    finishSetup();
    void openLaserSheet();
  }
});

setupForm.addEventListener("submit", (event) => {
  event.preventDefault();
  finishSetup();
});

// Escape puts it aside as the button does.
setupSheet.addEventListener("cancel", () => finishSetup());

export function wireSetup(): void {
  settingsSheet
    .querySelector("[data-open-setup]")
    ?.addEventListener("click", () => {
      settingsSheet.close();
      openSetup();
    });
}
