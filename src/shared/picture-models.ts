/**
 * The picture models of the chat and what their pictures cost: ChatGPT through Codex,
 * which the user's plan pays, and the APIs of OpenAI and Google, with the user's own
 * key or through OpenRouter, which charge for each picture in US dollars by its
 * tokens. The prices are those
 * of the pages of the providers on PRICED; the chat shows what a job will cost before
 * it starts, what it cost once it is done, and keeps the month within the budget of
 * the settings (docs/decisions, "Pictures show what they cost").
 */
import type { Text } from "./i18n.ts";
import type { PictureModel } from "./settings.ts";

/** The day that the prices below were read on the pages of the providers. */
export const PRICED = "2026-12-20";

/** Who makes the pictures of a model: ChatGPT through Codex, the API of OpenAI or of Google, or OpenRouter. */
export type PictureProvider = "chatgpt" | "openai" | "google" | "openrouter";

/** What a provider charges, in US dollars for a million tokens of each kind. */
export interface TokenRates {
  /** The words of the request, and its pictures where `pictures` gives none of their own. */
  readonly input: number;
  /** The pictures that the request starts from, where they cost other than its words. */
  readonly pictures?: number;
  /** The words and the thinking of the answer. */
  readonly text: number;
  /** The new pictures. */
  readonly image: number;
}

/** A picture model of the chat: who makes it, the name of its model, and what its pictures cost. */
export interface PictureModelInfo {
  readonly provider: PictureProvider;
  /** The model of the API, as the provider names it; none for ChatGPT, whose plan picks it. */
  readonly model?: string;
  /** What the provider charges for its tokens; none where the plan of the user pays. */
  readonly rates?: TokenRates;
  /**
   * What one picture costs at the size that Promptline asks, in US dollars, as the
   * provider gives it; none where the provider gives no price for a picture.
   */
  readonly each?: number;
  /** Whether the model makes a clear background itself, as a PNG with alpha. */
  readonly clear?: true;
  /**
   * The size that Promptline asks where the model takes one, the smallest and cheapest:
   * it upscales a picture where it grows.
   */
  readonly resolution?: string;
}

/** The picture models that make pictures, with what they cost. */
export const PICTURE_CATALOG: Readonly<
  Record<Exclude<PictureModel, "off">, PictureModelInfo>
> = {
  chatgpt: { provider: "chatgpt" },
  openai: {
    provider: "openai",
    model: "gpt-image-2.6-sunburst",
    rates: { input: 5, pictures: 8, text: 5, image: 30 },
    clear: true,
  },
  "nano-banana-3": {
    provider: "google",
    model: "gemini-nano-banana-3",
    rates: { input: 1.5, text: 7.5, image: 30 },
    each: 0.0336,
    clear: true,
  },
  "nano-banana-pro": {
    provider: "google",
    model: "gemini-3-pro-image",
    rates: { input: 2, text: 12, image: 120 },
    each: 0.134,
  },
  // The same models through OpenRouter, at the prices of their providers; OpenRouter
  // charges for its credit instead, and tells what each request cost.
  "openrouter-nano-banana-3": {
    provider: "openrouter",
    model: "google/gemini-nano-banana-3",
    rates: { input: 1.5, text: 7.5, image: 30 },
    each: 0.0336,
    clear: true,
    resolution: "1K",
  },
  "openrouter-nano-banana-pro": {
    provider: "openrouter",
    model: "google/gemini-3-pro-image",
    rates: { input: 2, text: 12, image: 120 },
    each: 0.134,
    resolution: "1K",
  },
  "openrouter-gpt-image": {
    provider: "openrouter",
    model: "openai/gpt-image-2.6-sunburst",
    rates: { input: 5, pictures: 8, text: 5, image: 30 },
    clear: true,
  },
};

/** The picture model of a setting, none where pictures are off. */
export function pictureModelInfo(
  model: PictureModel,
): PictureModelInfo | undefined {
  return model === "off" ? undefined : PICTURE_CATALOG[model];
}

/** Whether the pictures of a model cost the user's own money, by a key of an API. */
export function paidModel(model: PictureModel): boolean {
  return pictureModelInfo(model)?.rates !== undefined;
}

/** The tokens of a request as the provider counted them, by kind. */
export interface TokenCount {
  readonly input: number;
  readonly pictures?: number;
  readonly text: number;
  readonly image: number;
}

/** What tokens cost at the rates, in US dollars. */
export function tokenCost(rates: TokenRates, tokens: TokenCount): number {
  return (
    (tokens.input * rates.input +
      (tokens.pictures ?? 0) * (rates.pictures ?? rates.input) +
      tokens.text * rates.text +
      tokens.image * rates.image) /
    1_000_000
  );
}

/**
 * What `count` pictures of a model will cost, in US dollars, as its provider prices a
 * picture; undefined where it gives no price for one, or where the plan pays.
 */
export function estimateOf(
  model: PictureModel,
  count: number,
): number | undefined {
  const each = pictureModelInfo(model)?.each;
  return each === undefined ? undefined : each * count;
}

/** How the month stands against the budget of the pictures. */
export interface BudgetLook {
  readonly spent: number;
  readonly budget: number;
}

/**
 * Whether a job of a model must wait for the next month: where it costs money and the
 * month has a budget, once what was spent and what the job will cost go beyond it, or
 * once all of it is spent where its cost isn't known before. How the month stands
 * where it must, else null.
 */
export function overBudget(
  model: PictureModel,
  count: number,
  spent: number,
  budget: number | null,
): BudgetLook | null {
  if (budget === null || !paidModel(model)) {
    return null;
  }
  const estimate = estimateOf(model, count);
  const over =
    estimate === undefined ? spent >= budget : spent + estimate > budget;
  return over ? { spent, budget } : null;
}

/** The month of a time, such as 2026-12, by which the spending of the pictures adds up. */
export function monthOf(time: number): string {
  return new Date(time).toISOString().slice(0, 7);
}

/**
 * An amount in US dollars as the language writes it, "$0.034" or "0,034 $": with a
 * third place below a dollar where it has one, as a picture costs a few cents and a
 * tenth of one, else two.
 */
export function formatDollars(text: Text, value: number): string {
  const mills = Math.round(value * 1000);
  const places = mills < 1000 && mills % 10 !== 0 ? 3 : 2;
  const scaled = Math.round(value * 10 ** places);
  return text("pictures.usd", {
    sign: "$",
    whole: Math.floor(scaled / 10 ** places),
    part: String(scaled % 10 ** places).padStart(places, "0"),
  });
}
