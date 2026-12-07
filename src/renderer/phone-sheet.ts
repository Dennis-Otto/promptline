/**
 * The sheet of the phone in the window, as docs/phone.md describes it: whether a phone
 * of the home network may reach the app, the QR code that pairs one more, the address
 * to type where no camera scans it, and the phones paired, each to take off the list.
 * A plain function, so that the tests run it without a page.
 */
import { qrModules, qrPathData } from "../shared/document/qr.ts";
import { type Locale, textOf } from "../shared/i18n.ts";
import { type PhoneStatus, pairAddress } from "../shared/phone.ts";
import { escapeHtml } from "./html.ts";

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
  return `<svg class="phone-qr" viewBox="-4 -4 ${size + 8} ${size + 8}" role="img" aria-label="QR"><rect x="-4" y="-4" width="${size + 8}" height="${size + 8}" fill="#ffffff"/><path fill="#000000" d="${qrPathData(modules, size)}"/></svg>`;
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
            `<li><span class="phone-name">${escapeHtml(phone.name)}</span><span class="phone-since">${escapeHtml(text("phone.since", { date: new Date(phone.created).toLocaleDateString(locale) }))}</span><button type="button" class="phone-remove" data-remove="${escapeHtml(phone.id)}">${escapeHtml(text("phone.remove"))}</button></li>`,
        )
        .join("")}</ul>`
    : `<p class="phone-hint">${escapeHtml(text("phone.none"))}</p>`;
  return (
    `${toggle}${body}` +
    `<h3 class="phone-heading">${escapeHtml(text("phone.phones"))}</h3>${phones}` +
    `<p class="phone-note">${escapeHtml(text("phone.note"))}</p>` +
    `<div class="sheet-buttons"><button type="submit" class="primary">${escapeHtml(text("phone.done"))}</button></div>`
  );
}
