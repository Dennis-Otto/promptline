/**
 * The clients that the user allows and the keys of other providers, with the sign-in at
 * OpenRouter and what the pictures cost.
 */

import {
  type CreditLook,
  KEY_PAGES,
  KEY_PROVIDERS,
  type KeyProvider,
  OPENROUTER_CREDITS,
  type PictureSpendLook,
  type SignedIn,
} from "../../shared/keys.ts";
import { checkKey } from "../key-check.ts";
import { claudeCommand } from "../mcp/clients.ts";
import { openRouterCredit, openRouterKey } from "../openrouter.ts";
import { signInOpenRouter } from "../openrouter-sign-in.ts";
import type { AsksPart } from "./asks.ts";
import type { AppHost } from "./host.ts";
import type { PicturesPart } from "./pictures.ts";
import type { ServerPart } from "./server.ts";
import type { SettingsPart } from "./settings.ts";

export function startKeys(
  { electron, environment, keys, current }: AppHost,
  { text }: SettingsPart,
  { allowed }: AsksPart,
  { openRouterServer, pictureSpend }: PicturesPart,
  { servedUrl }: ServerPart,
) {
  const { ipcMain, net } = electron;
  ipcMain.handle("mcp-clients", async () => ({
    clients: allowed.list(),
    url: await servedUrl(),
  }));
  ipcMain.handle("mcp-client-allow", async (_event, name: unknown) => {
    const made = allowed.allow(typeof name === "string" ? name : "");
    if ("refused" in made) {
      return made;
    }
    const url = await servedUrl();
    return {
      ...made,
      command: url === null ? null : claudeCommand(url, made.token),
    };
  });
  ipcMain.handle("mcp-client-revoke", (_event, id: unknown) =>
    typeof id === "string" ? allowed.revoke(id) : false,
  );
  // The keys of other providers: the page saves and removes one, and learns only
  // whether one is saved, never the key itself.
  const isProvider = (raw: unknown): raw is KeyProvider =>
    KEY_PROVIDERS.includes(raw as KeyProvider);
  ipcMain.handle("provider-keys", () => keys.listed());
  // A key that its provider refuses isn't saved; one that it can't be asked about is.
  ipcMain.handle(
    "provider-key-set",
    async (_event, provider: unknown, key: unknown) => {
      if (!(isProvider(provider) && typeof key === "string")) {
        return "empty";
      }
      if (key.trim().length > 0 && keys.available()) {
        const checked = await checkKey(
          (url, init) => net.fetch(url, init),
          provider,
          key,
          environment.PROMPTLINE_KEY_CHECK_URL,
        );
        if (checked === "invalid") {
          return "invalid";
        }
      }
      return keys.set(provider, key);
    },
  );
  // The page of a provider where the user makes a key, in the browser of the system.
  ipcMain.handle("provider-key-page", (_event, provider: unknown) =>
    isProvider(provider)
      ? electron.shell.openExternal(KEY_PAGES[provider])
      : undefined,
  );
  // The sign-in at OpenRouter in the browser of the system, whose key the keychain
  // keeps; a new one ends the one before, and so does the end of the app.
  const signIn = async (): Promise<SignedIn> => {
    if (!keys.available()) {
      return "no-keychain";
    }
    current.signingIn?.abort();
    const own = new AbortController();
    current.signingIn = own;
    const result = await signInOpenRouter({
      auth: `${openRouterServer}/auth`,
      open: (url) => electron.shell.openExternal(url),
      trade: (code, verifier) =>
        openRouterKey(
          (url, init) => net.fetch(url, init),
          code,
          verifier,
          openRouterServer,
        ),
      page: (failure) => ({
        lang: current.locale,
        title: text("openrouter.title"),
        body: failure
          ? text("openrouter.notSignedIn", { why: text(`keys.${failure}`) })
          : text("openrouter.signedIn"),
      }),
      signal: own.signal,
      ...(environment.PROMPTLINE_OPENROUTER_SIGN_IN_MS
        ? { limit: Number(environment.PROMPTLINE_OPENROUTER_SIGN_IN_MS) }
        : {}),
    });
    if (current.signingIn === own) {
      current.signingIn = null;
    }
    if ("failure" in result) {
      if (result.why) {
        console.warn("The sign-in at OpenRouter gave no key:", result.why);
      }
      return result.failure;
    }
    // A key that the keychain doesn't take, as one too long, is no sign-in.
    return keys.set("openrouter", result.key) === "saved" ? "saved" : "failed";
  };
  ipcMain.handle("openrouter-sign-in", signIn);
  // What is left of the credit of the key of OpenRouter, none without a key.
  ipcMain.handle("openrouter-credit", async (): Promise<CreditLook | null> => {
    const key = keys.get("openrouter");
    return key
      ? openRouterCredit(
          (url, init) => net.fetch(url, init),
          key,
          openRouterServer,
        )
      : null;
  });
  // The page of OpenRouter where the user adds credit.
  ipcMain.handle("openrouter-credit-page", () =>
    electron.shell.openExternal(OPENROUTER_CREDITS),
  );
  // What the pictures of the user's own keys cost this month, against the budget.
  ipcMain.handle(
    "picture-spend",
    (): PictureSpendLook => ({
      spent: pictureSpend.month(),
      budget: current.settings.pictureBudget,
    }),
  );
  ipcMain.handle("provider-key-remove", (_event, provider: unknown) => {
    if (isProvider(provider)) {
      keys.remove(provider);
    }
    return keys.listed();
  });
}
