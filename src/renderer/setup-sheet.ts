/**
 * The setup of the first start, as one sheet with everything chosen already: the
 * language, the machine whose working area a new document starts with, whether Claude
 * Code and Codex are ready for the chat, and the way to pair the X1 or the C1. Each
 * choice takes effect at once, so one button starts. As plain functions, so that the
 * tests run them without a page.
 */
import { MACHINES } from "../shared/document/machines.ts";
import {
  LANGUAGE_NAMES,
  type Locale,
  type MessageKey,
  textOf,
} from "../shared/i18n.ts";
import type { Settings } from "../shared/settings.ts";
import { escapeHtml } from "./html.ts";
import { machineName } from "./inspector.ts";

/** Not there, there but not signed in, too old, or ready for the chat. */
export type AgentState = "missing" | "signed-out" | "outdated" | "ready";

/** What the setup does for an agent, in a terminal that the user sees. */
export type AgentSetupStep = "install" | "sign-in" | "update";

/** The step that an agent needs by how it stands; none where it is ready. */
const STEP: Readonly<Partial<Record<AgentState, AgentSetupStep>>> = {
  missing: "install",
  "signed-out": "sign-in",
  outdated: "update",
};

/** Whether the agents of the chat are ready; null while it is asked. */
export type AgentReadiness = {
  readonly claude: AgentState;
  readonly codex: AgentState;
} | null;

/**
 * How the steps that the user began stand: `waiting` for the terminal to be done with
 * it, or `refused` where no terminal opened, and the row says the command instead.
 */
export type AgentSetups = {
  readonly [agent in "claude" | "codex"]?: "waiting" | "refused";
};

/**
 * The sheet as HTML, with the choices of the settings, the state of the agents and what
 * the user began to set up.
 */
export function setupSheetHtml(
  settings: Pick<Settings, "language" | "startMachine">,
  agents: AgentReadiness,
  locale: Locale = "en",
  setups: AgentSetups = {},
): string {
  const text = textOf(locale);
  const option = (value: string, label: string, chosen: string) =>
    `<option value="${escapeHtml(value)}"${value === chosen ? " selected" : ""}>${escapeHtml(label)}</option>`;
  const languages =
    option("system", text("settings.language.system"), settings.language) +
    option("de", LANGUAGE_NAMES.de, settings.language) +
    option("en", LANGUAGE_NAMES.en, settings.language);
  const machines = MACHINES.map((machine) =>
    option(
      machine.id,
      `${machineName(machine, text).replace(/ · .*/, "")} · ${text(`setup.machine.${machine.id}` as MessageKey)}`,
      settings.startMachine,
    ),
  ).join("");
  const agent = (id: "claude" | "codex") => {
    const state = agents?.[id] ?? "checking";
    const step = agents ? STEP[agents[id]] : undefined;
    const begun = step ? setups[id] : undefined;
    const said = begun
      ? `setup.${begun === "waiting" ? "waiting" : `${id}.byHand`}`
      : `setup.${id}.${state}`;
    const button = step
      ? `<button type="button" class="setup-step-button" data-setup="agent" data-step="${step}">${escapeHtml(text(`setup.${id}.${step}` as MessageKey))}</button>`
      : "";
    return (
      `<li class="setup-agent" data-agent="${id}" data-state="${state}"><span class="setup-dot" aria-hidden="true"></span>` +
      `<strong>${escapeHtml(text(`setup.${id}` as MessageKey))}</strong>` +
      `<span class="setup-state" role="status">${escapeHtml(text(said as MessageKey))}</span>${button}</li>`
    );
  };
  return (
    `<p class="setup-intro">${escapeHtml(text("setup.intro"))}</p>` +
    `<div class="settings-group">` +
    `<label class="setting"><span>${escapeHtml(text("settings.language"))}</span><select name="language">${languages}</select></label>` +
    `<label class="setting"><span>${escapeHtml(text("setup.machine"))}</span><select name="startMachine">${machines}</select></label>` +
    `</div>` +
    `<h3 class="setup-heading">${escapeHtml(text("setup.chat"))}</h3>` +
    `<ul class="setup-agents">${agent("claude")}${agent("codex")}</ul>` +
    `<p class="setup-hint">${escapeHtml(text("setup.chat.hint"))}</p>` +
    `<h3 class="setup-heading">${escapeHtml(text("setup.device"))}</h3>` +
    `<p class="setup-hint">${escapeHtml(text("setup.device.hint"))}</p>` +
    `<div class="alert-buttons">` +
    `<button type="button" data-setup="recheck"${agents ? "" : " disabled"}>${escapeHtml(text("setup.recheck"))}</button>` +
    `<button type="button" data-setup="devices">${escapeHtml(text("setup.pair"))}</button>` +
    `<button type="submit" class="default" data-setup="done">${escapeHtml(text("setup.start"))}</button></div>`
  );
}
