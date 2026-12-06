/**
 * The MCP clients in the settings: each client that the user allows, with when it was
 * allowed and last called, and a button that takes it back; a field that allows a new
 * one by its name; and the token of the one just allowed, shown this once with the
 * command that adds Promptline to Claude Code. Plain functions, so that the tests run
 * them without a page.
 */
import { Copy, Trash2 } from "lucide";
import type { AllowedClient, AllowRefusal } from "../main/mcp/clients.ts";
import { type Locale, textOf } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import { iconSvg } from "./layers.ts";

/** What the section shows: the clients, and the one just allowed or the name refused. */
export interface McpClientsView {
  readonly clients: readonly AllowedClient[];
  /** The address of the server, null when it didn't start. */
  readonly url: string | null;
  readonly made?: {
    readonly name: string;
    readonly token: string;
    readonly command: string | null;
  } | null;
  readonly refused?: AllowRefusal | null;
}

/** A time of a client as the language writes a date and a time. */
export function whenText(iso: string, locale: Locale): string {
  return new Date(iso).toLocaleString(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function copyButton(text: string, label: string): string {
  return `<button type="button" class="copy" data-copy="${escapeHtml(text)}" title="${escapeHtml(label)}" aria-label="${escapeHtml(label)}">${iconSvg(Copy)}</button>`;
}

/** The section of the MCP clients, as HTML in the language. */
export function mcpClientsHtml(
  view: McpClientsView,
  locale: Locale = "en",
): string {
  const text = textOf(locale);
  const copy = text("mcpClients.copy");
  const made = view.made
    ? `<div class="mcp-made" role="status">` +
      `<p>${escapeHtml(text("mcpClients.made", { name: view.made.name }))}</p>` +
      `<div class="mcp-code"><code class="token">${escapeHtml(view.made.token)}</code>${copyButton(view.made.token, copy)}</div>` +
      (view.made.command
        ? `<p>${escapeHtml(text("mcpClients.command"))}</p>` +
          `<div class="mcp-code"><code class="command">${escapeHtml(view.made.command)}</code>${copyButton(view.made.command, copy)}</div>`
        : "") +
      "</div>"
    : "";
  const rows =
    view.clients.length === 0
      ? `<li class="setting mcp-none hint">${escapeHtml(text("mcpClients.none"))}</li>`
      : view.clients
          .map(
            (client) =>
              `<li class="setting mcp-client" data-client="${escapeHtml(client.id)}">` +
              `<span class="name">${escapeHtml(client.name)}</span>` +
              `<button type="button" data-revoke="${escapeHtml(client.id)}" title="${escapeHtml(text("mcpClients.revokeNamed", { name: client.name }))}">${iconSvg(Trash2)}<span>${escapeHtml(text("mcpClients.revoke"))}</span></button>` +
              `<p class="hint">${escapeHtml(
                text("mcpClients.detail", {
                  created: whenText(client.created, locale),
                  used: client.lastUsed
                    ? whenText(client.lastUsed, locale)
                    : text("mcpClients.never"),
                }),
              )}</p></li>`,
          )
          .join("");
  const refusal = view.refused
    ? `<p class="refusal">${escapeHtml(text(`mcpClients.refused.${view.refused}`))}</p>`
    : '<p class="refusal" hidden></p>';
  return (
    `<h3>${escapeHtml(text("mcpClients.title"))}</h3>` +
    `<p class="hint mcp-hint">${escapeHtml(text("mcpClients.hint"))}</p>` +
    (view.url === null
      ? `<p class="refusal mcp-no-server">${escapeHtml(text("mcpClients.noServer"))}</p>`
      : "") +
    made +
    `<ul class="mcp-clients">${rows}</ul>` +
    `<form class="setting mcp-allow" data-allow>` +
    `<label for="mcp-client-name">${escapeHtml(text("mcpClients.name"))}</label>` +
    `<span class="mcp-allow-field"><input id="mcp-client-name" name="name" maxlength="40" spellcheck="false" autocomplete="off" placeholder="${escapeHtml(text("mcpClients.placeholder"))}"${view.refused ? ' aria-invalid="true"' : ""}>` +
    `<button type="submit">${escapeHtml(text("mcpClients.allow"))}</button></span>` +
    `${refusal}</form>`
  );
}
