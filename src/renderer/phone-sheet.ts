/**
 * The sheet of the phone in the window, as docs/phone.md describes it: whether a phone
 * of the home network may reach the app, the QR code that pairs one more, the address
 * to type where no camera scans it, and the phones paired, each to take off the list.
 * A plain function, so that the tests run it without a page.
 */
import { gridOutline } from "../shared/document/module-outline.ts";
import { qrModules } from "../shared/document/qr.ts";
import { type Locale, type MessageKey, textOf } from "../shared/i18n.ts";
import {
  type NotifyStatus,
  type PairedPhone,
  type PhoneStatus,
  pairAddress,
} from "../shared/phone.ts";
import { escapeHtml } from "./html.ts";
import { whenText } from "./mcp-clients-view.ts";

/** The type of a photo of the phone by its name; none for another file. */
export function pictureType(name: string): string {
  const extension = name.toLowerCase().split(".").pop();
  return extension === "jpg" || extension === "jpeg"
    ? "image/jpeg"
    : extension === "png"
      ? "image/png"
      : "";
}

/** A QR code of a text as an SVG, black on white with its quiet zone. */
export function qrSvg(text: string): string {
  const modules = qrModules(text, "M") as boolean[][];
  const size = modules.length;
  return `<svg class="phone-qr" viewBox="-4 -4 ${size + 8} ${size + 8}" role="img" aria-label="QR"><rect x="-4" y="-4" width="${size + 8}" height="${size + 8}" fill="#ffffff"/><path fill="#000000" d="${gridOutline(modules, 1)}"/></svg>`;
}

/**
 * What tells phones of one name apart, such as two iPhones: since when each is paired,
 * and that its page is open now, else when it was last used.
 */
function phoneUse(
  phone: PairedPhone,
  status: PhoneStatus,
  locale: Locale,
): string {
  const text = textOf(locale);
  const since = text("phone.since", {
    date: new Date(phone.created).toLocaleDateString(locale),
  });
  if (status.open.includes(phone.id)) {
    return `${since} · ${text("phone.openNow")}`;
  }
  return phone.lastUsed
    ? `${since} · ${text("phone.lastUsed", { date: whenText(phone.lastUsed, locale) })}`
    : since;
}

/** The sheet of the phone, as the status of the main process says it, at a time in ms. */
export function phoneSheetHtml(
  status: PhoneStatus,
  locale: Locale = "en",
  now: number = Date.now(),
): string {
  const text = textOf(locale);
  const [first, ...others] = status.addresses;
  const toggle = `<label class="phone-switch"><input type="checkbox" name="on"${status.on ? " checked" : ""}><span>${escapeHtml(text("phone.on"))}</span></label>`;
  let body: string;
  if (status.problem) {
    body = `<p class="refusal">${escapeHtml(text("phone.problem", { problem: status.problem }))}</p>`;
  } else if (!status.on) {
    body = `<p class="phone-hint">${escapeHtml(text("phone.offHint"))}</p>`;
  } else if (status.paused) {
    body = `<p class="refusal">${escapeHtml(text("phone.paused"))}</p>`;
  } else if (!(first && status.port && status.code)) {
    body = `<p class="refusal">${escapeHtml(text("phone.noNetwork"))}</p>`;
  } else {
    const minutes = Math.max(
      1,
      Math.ceil(((status.expires ?? now) - now) / 60_000),
    );
    const typed = others.length
      ? `<p class="phone-others">${escapeHtml(text("phone.others", { list: others.map((each) => `${each}:${status.port}`).join(", ") }))}</p>`
      : "";
    body =
      `<div class="phone-pair">${qrSvg(pairAddress(first, status.port, status.code))}` +
      `<div><p class="phone-scan">${escapeHtml(text("phone.scan", { minutes }))}</p>` +
      (status.short
        ? `<p class="phone-type">${escapeHtml(text("phone.typeCode"))} <strong class="phone-short">${status.short.slice(0, 3)} ${status.short.slice(3)}</strong></p>`
        : "") +
      `<p class="phone-address"><code>http://${escapeHtml(first)}:${status.port}</code></p>${typed}` +
      `<p class="phone-connected">${escapeHtml(text("phone.connected", { count: status.connected }))}</p></div></div>`;
  }
  const phones = status.phones.length
    ? `<ul class="phone-list">${status.phones
        .map(
          (phone) =>
            `<li><span class="phone-name">${escapeHtml(phone.name)}</span><span class="phone-since">${escapeHtml(phoneUse(phone, status, locale))}</span><button type="button" class="phone-remove" data-remove="${escapeHtml(phone.id)}" aria-label="${escapeHtml(text("phone.removeNamed", { name: phone.name }))}">${escapeHtml(text("phone.remove"))}</button></li>`,
        )
        .join("")}</ul>`
    : `<p class="phone-hint">${escapeHtml(text("phone.none"))}</p>`;
  return (
    `${toggle}${body}` +
    `<h3 class="phone-heading">${escapeHtml(text("phone.phones"))}</h3>${phones}` +
    `<p class="phone-note">${escapeHtml(text("phone.note"))}</p>`
  );
}

/** What the last change or try of the push came to, as the sheet says it. */
export type NotifySaid =
  | { readonly kind: "saved" | "sent" }
  | {
      readonly kind: "refused";
      readonly why: "address" | "empty" | "no-keychain";
    }
  | { readonly kind: "failed"; readonly message: string };

/**
 * The push of Home Assistant in the sheet of the phone: its address, its service and
 * its token, which the field never shows once saved, and what the last change or try
 * came to. The values typed stay where a change was refused.
 */
export function phoneNotifyHtml(
  notify: NotifyStatus,
  locale: Locale = "en",
  said: NotifySaid | null = null,
  typed: { readonly url: string; readonly service: string } = notify,
): string {
  const text = textOf(locale);
  const field = (name: string, label: MessageKey, input: string) =>
    `<label class="phone-field"><span>${escapeHtml(text(label))}</span><input name="${name}" ${input} autocomplete="off" spellcheck="false"></label>`;
  const ready = notify.url !== "" && notify.token;
  const message =
    said === null
      ? ""
      : said.kind === "failed"
        ? text("phone.notifyFailed", { message: said.message })
        : said.kind === "refused"
          ? text(
              said.why === "address"
                ? "phone.notifyAddress"
                : said.why === "empty"
                  ? "keys.empty"
                  : "keys.noKeychain",
            )
          : text(
              said.kind === "saved" ? "phone.notifySaved" : "phone.notifySent",
            );
  const wrong = said?.kind === "failed" || said?.kind === "refused";
  return (
    `<h3 class="phone-heading">${escapeHtml(text("phone.notifyTitle"))}</h3>` +
    `<p class="phone-hint">${escapeHtml(text("phone.notifyHint"))}</p>` +
    field(
      "url",
      "phone.notifyUrl",
      `type="url" value="${escapeHtml(typed.url)}" placeholder="http://homeassistant.local:8123"`,
    ) +
    field(
      "service",
      "phone.notifyService",
      `value="${escapeHtml(typed.service)}" placeholder="mobile_app_…"`,
    ) +
    field(
      "token",
      "phone.notifyToken",
      `type="password" placeholder="${escapeHtml(notify.token ? text("phone.notifyTokenSaved") : "")}"${notify.keychain ? "" : " disabled"}`,
    ) +
    `<p class="phone-notify-buttons"><button type="submit">${escapeHtml(text("phone.notifySave"))}</button>` +
    `<button type="button" data-notify="test"${ready ? "" : " disabled"}>${escapeHtml(text("phone.notifyTest"))}</button>` +
    `<button type="button" data-notify="remove"${notify.url || notify.token ? "" : " disabled"}>${escapeHtml(text("phone.notifyRemove"))}</button></p>` +
    `<p class="phone-notify-said${wrong ? " refusal" : ""}" role="status">${escapeHtml(message)}</p>`
  );
}
