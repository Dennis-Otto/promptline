/**
 * The three choices under the chat: the model that chats, Claude Code in one of its
 * models or ChatGPT through Codex in one of those of its catalog; the pace, how long
 * that model thinks before each step; and the model that makes the pictures. Each
 * choice is a setting, so that it holds for the next message and the next start; the
 * chat goes on with the other agent where it is changed. Plain functions, so that the
 * tests run them without a page.
 */
import type { StyleReference } from "../shared/document/model.ts";
import { type Locale, type MessageKey, textOf } from "../shared/i18n.ts";
import { estimateOf, formatDollars } from "../shared/picture-models.ts";
import { PICTURE_STYLES } from "../shared/picture-styles.ts";
import {
  CHAT_EFFORTS,
  CLAUDE_MODELS,
  type ClaudeModel,
  PICTURE_MODELS,
  type Settings,
} from "../shared/settings.ts";
import { escapeHtml } from "./html.ts";

/** A model of Codex as the main process lists it. */
export interface ListedModel {
  readonly slug: string;
  readonly name: string;
}

/** The value of the chosen chat model in the list: its agent and its model. */
export function chatModelValue(settings: Settings): string {
  return settings.chatAgent === "codex"
    ? `codex:${settings.codexModel}`
    : `claude:${settings.claudeModel}`;
}

const option = (value: string, label: string, chosen: string) =>
  `<option value="${escapeHtml(value)}"${value === chosen ? " selected" : ""}>${escapeHtml(label)}</option>`;

/**
 * The options of the chat model: Claude Code's, and ChatGPT's of the catalog of
 * Codex; ChatGPT can't be chosen where Codex isn't installed. A model chosen before
 * that the catalog no longer lists stays, under its slug.
 */
export function chatModelOptions(
  settings: Settings,
  codex: readonly ListedModel[] | null,
  locale: Locale = "en",
): string {
  const text = textOf(locale);
  const chosen = chatModelValue(settings);
  const claude = CLAUDE_MODELS.map((model) =>
    option(
      `claude:${model}`,
      model
        ? `Claude · ${text(`settings.claudeModel.${model}` as MessageKey)}`
        : text("chat.claudeDefault"),
      chosen,
    ),
  ).join("");
  if (codex === null) {
    return (
      `<optgroup label="${escapeHtml(text("chat.claude"))}">${claude}</optgroup>` +
      `<optgroup label="${escapeHtml(text("chat.chatgpt"))}"><option value="codex:" disabled>${escapeHtml(text("chat.noCodex"))}</option></optgroup>`
    );
  }
  const listed = [
    ...codex,
    // One chosen before that the catalog doesn't list any more.
    ...(settings.codexModel &&
    !codex.some((model) => model.slug === settings.codexModel)
      ? [{ slug: settings.codexModel, name: settings.codexModel }]
      : []),
  ];
  const chatgpt =
    option("codex:", text("chat.chatgptDefault"), chosen) +
    listed
      .map((model) =>
        option(`codex:${model.slug}`, `ChatGPT · ${model.name}`, chosen),
      )
      .join("");
  return (
    `<optgroup label="${escapeHtml(text("chat.claude"))}">${claude}</optgroup>` +
    `<optgroup label="${escapeHtml(text("chat.chatgpt"))}">${chatgpt}</optgroup>`
  );
}

/** The settings that a chosen chat model changes; none for a value that is no model. */
export function chatModelChanges(value: string): Partial<Settings> | null {
  const [agent, ...rest] = value.split(":");
  const model = rest.join(":");
  if (agent === "claude" && CLAUDE_MODELS.includes(model as ClaudeModel)) {
    return { chatAgent: "claude", claudeModel: model as ClaudeModel };
  }
  if (agent === "codex" && /^([a-z0-9][a-z0-9.-]{0,63})?$/.test(model)) {
    return { chatAgent: "codex", codexModel: model };
  }
  return null;
}

/** The label of each pace of the chat in its list. */
const EFFORT_LABELS: Record<(typeof CHAT_EFFORTS)[number], MessageKey> = {
  low: "chat.effortLow",
  medium: "chat.effortMedium",
  high: "chat.effortHigh",
};

/** The options of the pace of the chat: how long the model thinks before each step. */
export function chatEffortOptions(
  settings: Settings,
  locale: Locale = "en",
): string {
  const text = textOf(locale);
  return CHAT_EFFORTS.map((effort) =>
    option(effort, text(EFFORT_LABELS[effort]), settings.chatEffort),
  ).join("");
}

/** The label of each picture model in its list, which names its price where it has one. */
const PICTURE_LABELS: Record<(typeof PICTURE_MODELS)[number], MessageKey> = {
  chatgpt: "chat.pictureChatgpt",
  openai: "chat.pictureOpenai",
  "nano-banana-3": "chat.pictureNanoBanana3",
  "nano-banana-pro": "chat.pictureNanoBananaPro",
  "openrouter-nano-banana-3": "chat.pictureOpenRouterNanoBanana3",
  "openrouter-nano-banana-pro": "chat.pictureOpenRouterNanoBananaPro",
  "openrouter-gpt-image": "chat.pictureOpenRouterGpt",
  off: "chat.pictureOff",
};

/** The options of the picture model, each with what a picture costs where the provider prices one. */
export function pictureModelOptions(
  settings: Settings,
  locale: Locale = "en",
): string {
  const text = textOf(locale);
  return PICTURE_MODELS.map((model) => {
    const each = estimateOf(model, 1);
    const price =
      each === undefined ? {} : { price: formatDollars(text, each) };
    return option(
      model,
      text(PICTURE_LABELS[model], price),
      settings.pictureModel,
    );
  }).join("");
}

/** The options of the style of new pictures for the laser: any, or one of the presets. */
export function pictureStyleOptions(
  settings: Pick<Settings, "pictureStyle">,
  locale: Locale = "en",
): string {
  const text = textOf(locale);
  return (
    option("", text("chat.pictureStyleNone"), settings.pictureStyle) +
    PICTURE_STYLES.map((style) =>
      option(style, text(`style.${style}`), settings.pictureStyle),
    ).join("")
  );
}

/**
 * The menu of the style of the project under the chat: its picture, what it does, the
 * switch that uses it for new pictures and the button that takes it away; where the
 * project has none, how it comes.
 */
export function styleMenuHtml(
  reference: StyleReference | undefined,
  locale: Locale = "en",
): string {
  const text = textOf(locale);
  const title = `<p class="style-menu-title">${escapeHtml(text("chat.styleReference"))}</p>`;
  if (!reference) {
    return `${title}<p class="style-menu-hint">${escapeHtml(text("chat.styleReferenceNone"))}</p>`;
  }
  return (
    title +
    `<img class="style-menu-picture" src="${escapeHtml(reference.src)}" alt="">` +
    `<p class="style-menu-hint">${escapeHtml(text("chat.styleReferenceHint"))}</p>` +
    `<label class="style-menu-use"><input type="checkbox" data-style-use${reference.off ? "" : " checked"}> ${escapeHtml(text("chat.styleReferenceUse"))}</label>` +
    `<button type="button" class="style-menu-remove" data-style-remove>${escapeHtml(text("chat.styleReferenceRemove"))}</button>`
  );
}

/** What the chat says while the agent of the settings works. */
export function workingText(settings: Settings, locale: Locale = "en"): string {
  return textOf(locale)(
    settings.chatAgent === "codex" ? "chat.thinkingCodex" : "chat.thinking",
  );
}
