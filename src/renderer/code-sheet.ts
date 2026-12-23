/**
 * The sheet of a code: its kind, what it says, its size and its options, with a
 * preview of the code as it engraves, on the white of its quiet zone. A QR code says a
 * text or a web address, a Wi-Fi network or a contact; the other kinds say a text, an
 * EAN-13 its digits. The fields that the kind doesn't take hide. As plain functions,
 * so that the tests run them without a page.
 */
import { boxOf } from "../shared/document/check.ts";
import {
  CODE_CONTENTS,
  CODE_TYPES,
  CONTACT_FIELDS,
  type Code,
  type CodeContent,
  type CodeContentKind,
  type CodeType,
  codeProblem,
  DEFAULT_QUIET,
  DEFAULT_SIZE,
  MAX_CODE_SIZE,
  MAX_CODE_TEXT,
  MAX_CONTACT_FIELD,
  MAX_QUIET,
  MAX_SSID,
  MAX_WIFI_PASSWORD,
  QR_LEVELS,
  type QrLevel,
  SQUARE_CODES,
  WIFI_SECURITIES,
  type WifiSecurity,
} from "../shared/document/code-spec.ts";
import type { CodeDrawing, CodeRefusal } from "../shared/document/codes.ts";
import { IDENTITY } from "../shared/document/model.ts";
import {
  formatNumber,
  type Locale,
  type MessageKey,
  textOf,
} from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import { parseMm } from "./inspector.ts";

/** The values of the form by the names of its fields; a switch says "on" or nothing. */
export type CodeValues = Readonly<Record<string, string>>;

const PERCENT: Record<QrLevel, string> = { L: "7", M: "15", Q: "25", H: "30" };

/** The values of the form for a code that is there. */
export function codeValues(code: Code, locale: Locale = "en"): CodeValues {
  const number = (value: number) => formatNumber(locale, value);
  const { content } = code;
  const square = SQUARE_CODES.includes(code.type);
  const fallback = DEFAULT_SIZE[square ? "code128" : "qr"];
  return {
    type: code.type,
    kind: content.kind,
    ...(content.kind === "text" ? { text: content.text } : {}),
    ...(content.kind === "wifi"
      ? {
          ssid: content.ssid,
          password: content.password ?? "",
          security: content.security,
          hidden: content.hidden ? "on" : "",
        }
      : {}),
    ...(content.kind === "contact"
      ? Object.fromEntries(
          (["name", ...CONTACT_FIELDS] as const).map((field) => [
            field,
            content[field] ?? "",
          ]),
        )
      : {}),
    size: number(square ? code.width : fallback.width),
    width: number(square ? fallback.width : code.width),
    height: number(square ? fallback.height : code.height),
    level: code.level ?? "M",
    quiet: String(code.quiet),
    label: code.label === false ? "" : "on",
    invert: code.invert ? "on" : "",
  };
}

/** The values of the form for a new code of a kind, as the menu makes it. */
export function newCodeValues(
  type: CodeType = "qr",
  locale: Locale = "en",
): CodeValues {
  const size = DEFAULT_SIZE[type];
  return codeValues(
    {
      type,
      content: { kind: "text", text: "" },
      quiet: DEFAULT_QUIET[type],
      label: true,
      width: size.width,
      height: size.height,
    },
    locale,
  );
}

/**
 * The values after a field changed: another kind of code starts at its own size and
 * at the quiet zone that its standard asks for.
 */
export function switchedValues(
  values: CodeValues,
  changed: string,
  locale: Locale = "en",
): CodeValues {
  if (changed !== "type") {
    return values;
  }
  const fresh = newCodeValues(typeOf(values), locale);
  return {
    ...values,
    quiet: fresh.quiet as string,
    ...(SQUARE_CODES.includes(typeOf(values))
      ? { size: fresh.size as string }
      : { width: fresh.width as string, height: fresh.height as string }),
  };
}

const typeOf = (values: CodeValues): CodeType =>
  CODE_TYPES.includes(values.type as CodeType)
    ? (values.type as CodeType)
    : "qr";

const kindOf = (values: CodeValues): CodeContentKind =>
  typeOf(values) === "qr" &&
  CODE_CONTENTS.includes(values.kind as CodeContentKind)
    ? (values.kind as CodeContentKind)
    : "text";

/** The parts of the form that the values take: those of the kind of code and of what it says. */
export function codeParts(values: CodeValues): string[] {
  const type = typeOf(values);
  return [
    SQUARE_CODES.includes(type) ? "square" : "bars",
    ...(type === "qr" ? ["qr"] : []),
    kindOf(values),
  ];
}

/** The name and the hint of the field of the text, which an EAN-13 fills with digits. */
export function textFieldOf(
  type: CodeType,
  locale: Locale = "en",
): { label: string; placeholder: string } {
  const text = textOf(locale);
  return type === "ean13"
    ? {
        label: text("code.text.ean13"),
        placeholder: text("code.placeholder.ean13"),
      }
    : type === "code128"
      ? { label: text("code.text.code128"), placeholder: "" }
      : { label: text("code.text"), placeholder: "https://" };
}

/** The form of the sheet as HTML, in the language, for a new code or one to change. */
export function codeSheetHtml(
  values: CodeValues,
  editing: boolean,
  locale: Locale = "en",
): string {
  const text = textOf(locale);
  const say = (key: MessageKey) => escapeHtml(text(key));
  const type = typeOf(values);
  const shown = codeParts(values);
  const value = (name: string) => escapeHtml(values[name] ?? "");
  const row = (part: string | null, label: string, field: string) =>
    `<label class="setting"${part ? ` data-part="${part}"${shown.includes(part) ? "" : " hidden"}` : ""}><span>${label}</span>${field}</label>`;
  const options = (
    name: string,
    choices: readonly string[],
    label: (choice: string) => string,
  ) =>
    `<select name="${name}">${choices
      .map(
        (choice) =>
          `<option value="${choice}"${choice === values[name] ? " selected" : ""}>${escapeHtml(label(choice))}</option>`,
      )
      .join("")}</select>`;
  const input = (name: string, most: number, extra = "") =>
    `<input name="${name}" value="${value(name)}" maxlength="${most}" autocomplete="off" spellcheck="false"${extra}>`;
  const length = (name: string) =>
    `<span class="with-unit"><input name="${name}" value="${value(name)}" inputmode="decimal" autocomplete="off"><span class="unit">mm</span></span>`;
  const toggle = (name: string) =>
    `<input type="checkbox" role="switch" name="${name}"${values[name] === "on" ? " checked" : ""}>`;
  const field = textFieldOf(type, locale);
  return (
    `<div class="settings-group">` +
    row(
      null,
      say("code.type"),
      options("type", CODE_TYPES, (choice) =>
        text(`code.type.${choice}` as MessageKey),
      ),
    ) +
    row(
      "qr",
      say("code.kind"),
      options("kind", CODE_CONTENTS, (choice) =>
        text(`code.kind.${choice}` as MessageKey),
      ),
    ) +
    row(
      "text",
      `<span data-text-label>${escapeHtml(field.label)}</span>`,
      input(
        "text",
        MAX_CODE_TEXT,
        ` placeholder="${escapeHtml(field.placeholder)}"`,
      ),
    ) +
    row("wifi", say("code.ssid"), input("ssid", MAX_SSID)) +
    row("wifi", say("code.password"), input("password", MAX_WIFI_PASSWORD)) +
    row(
      "wifi",
      say("code.security"),
      options("security", WIFI_SECURITIES, (choice) =>
        text(`code.security.${choice}` as MessageKey),
      ),
    ) +
    row("wifi", say("code.hidden"), toggle("hidden")) +
    (["name", ...CONTACT_FIELDS] as const)
      .map((name) =>
        row(
          "contact",
          say(`code.${name}`),
          input(
            name,
            MAX_CONTACT_FIELD,
            name === "email" ? ' type="email"' : "",
          ),
        ),
      )
      .join("") +
    "</div>" +
    `<div class="settings-group code-options">` +
    row("square", say("code.size"), length("size")) +
    row("bars", say("code.width"), length("width")) +
    row("bars", say("code.height"), length("height")) +
    row(
      "qr",
      say("code.correction"),
      options("level", QR_LEVELS, (choice) =>
        text("code.level", { percent: PERCENT[choice as QrLevel] }),
      ),
    ) +
    row(
      null,
      say("code.quiet"),
      `<span class="with-unit"><input name="quiet" value="${value("quiet")}" inputmode="numeric" autocomplete="off"><span class="unit">${say("code.modules")}</span></span>`,
    ) +
    row("bars", say("code.label"), toggle("label")) +
    row(null, say("code.invert"), toggle("invert")) +
    "</div>" +
    `<p class="hint">${say("code.invertHint")}</p>` +
    '<div class="code-preview" aria-hidden="true"></div>' +
    '<p class="refusal" role="alert" hidden></p>' +
    `<div class="alert-buttons"><button type="button" data-code="cancel">${say("file.cancel")}</button>` +
    `<button type="submit" class="default">${say(editing ? "code.apply" : "code.make")}</button></div>`
  );
}

/** Why a code can't be drawn, in the language. */
export function codeRefusal(
  why: CodeRefusal,
  check: number | undefined,
  locale: Locale = "en",
): string {
  return textOf(locale)(`code.refused.${why}` as MessageKey, {
    check: String(check),
  });
}

/** What the values of the form say, or why they say nothing. */
function contentOf(values: CodeValues, locale: Locale): CodeContent | string {
  const text = textOf(locale);
  const kind = kindOf(values);
  const field = (name: string) => values[name] ?? "";
  if (kind === "wifi") {
    if (field("ssid").trim() === "") {
      return text("code.emptySsid");
    }
    const security = WIFI_SECURITIES.includes(values.security as WifiSecurity)
      ? (values.security as WifiSecurity)
      : "WPA";
    return {
      kind,
      ssid: field("ssid"),
      security,
      ...(security !== "nopass" && field("password") !== ""
        ? { password: field("password") }
        : {}),
      ...(values.hidden === "on" ? { hidden: true } : {}),
    };
  }
  if (kind === "contact") {
    if (field("name").trim() === "") {
      return text("code.emptyName");
    }
    return {
      kind,
      name: field("name").trim(),
      ...Object.fromEntries(
        CONTACT_FIELDS.flatMap((name) =>
          field(name).trim() === "" ? [] : [[name, field(name).trim()]],
        ),
      ),
    };
  }
  return field("text").trim() === ""
    ? text("code.empty")
    : { kind, text: field("text") };
}

/** The code from the values of the form, or why it isn't one. */
export function readCodeSheet(
  values: CodeValues,
  locale: Locale = "en",
): Code | string {
  const text = textOf(locale);
  const type = typeOf(values);
  const content = contentOf(values, locale);
  if (typeof content === "string") {
    return content;
  }
  const square = SQUARE_CODES.includes(type);
  const [width, height] = (square ? ["size", "size"] : ["width", "height"]).map(
    (name) => parseMm(values[name] ?? ""),
  ) as [number | null, number | null];
  if (
    width === null ||
    height === null ||
    width <= 0 ||
    height <= 0 ||
    width > MAX_CODE_SIZE ||
    height > MAX_CODE_SIZE
  ) {
    return text("code.refusedSize", {
      most: formatNumber(locale, MAX_CODE_SIZE),
    });
  }
  const quiet = Number(values.quiet);
  if (!/^\s*\d+\s*$/.test(values.quiet ?? "") || quiet > MAX_QUIET) {
    return text("code.refusedQuiet", { most: String(MAX_QUIET) });
  }
  const level = QR_LEVELS.includes(values.level as QrLevel)
    ? (values.level as QrLevel)
    : "M";
  const code: Code = {
    type,
    content,
    ...(type === "qr" ? { level } : {}),
    quiet,
    ...(values.invert === "on" ? { invert: true } : {}),
    ...(square ? {} : { label: values.label === "on" }),
    width,
    height,
  };
  return codeProblem(code) ? text("code.refused") : code;
}

const tidy = (value: number) => Math.round(value * 1000) / 1000 + 0;

/**
 * The code as it engraves, black on the white of its quiet zone, as an SVG that
 * fills the preview of the sheet: a barcode with a margin of two modules above and
 * below as well.
 */
export function codePreviewSvg(code: Code, drawing: CodeDrawing): string {
  const step = code.width / drawing.modules;
  const square = SQUARE_CODES.includes(code.type);
  const box = boxOf({
    id: "preview",
    kind: "path",
    name: "",
    transform: IDENTITY,
    style: { fill: "#000000", stroke: null, strokeWidth: 0 },
    process: null,
    d: drawing.d,
  }) as { x: number; y: number; width: number; height: number };
  const quiet = code.quiet * step;
  const vertical = square ? quiet : 2 * step;
  const left = Math.min(box.x, -quiet);
  const top = Math.min(box.y, -vertical);
  const right = Math.max(box.x + box.width, code.width + quiet);
  const bottom = Math.max(box.y + box.height, code.height + vertical);
  const view = [left, top, right - left, bottom - top].map(tidy).join(" ");
  return (
    `<svg viewBox="${view}" role="img" preserveAspectRatio="xMidYMid meet">` +
    `<rect x="${tidy(left)}" y="${tidy(top)}" width="${tidy(right - left)}" height="${tidy(bottom - top)}" fill="#ffffff"/>` +
    `<path fill="#000000" d="${drawing.d}"/></svg>`
  );
}
