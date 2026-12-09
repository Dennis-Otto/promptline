/**
 * What a code on the canvas keeps, so that it stays editable: its kind, what it says,
 * its size and its options. A QR code says a text or a web address, a Wi-Fi network
 * that a phone joins, or a contact card; a DataMatrix and the barcodes say a text.
 * Plain values and functions, for the window, the chat and the check of a document.
 */

/** The kinds of code: QR, DataMatrix, and the barcodes Code 128 and EAN-13. */
export const CODE_TYPES = ["qr", "datamatrix", "code128", "ean13"] as const;
export type CodeType = (typeof CODE_TYPES)[number];

/** The kinds that are squares of modules; the others are rows of bars. */
export const SQUARE_CODES: readonly CodeType[] = ["qr", "datamatrix"];

/** How much of a QR code may be lost and still read: 7, 15, 25 or 30 %. */
export const QR_LEVELS = ["L", "M", "Q", "H"] as const;
export type QrLevel = (typeof QR_LEVELS)[number];

/** What a QR code may say: a text or an address, a Wi-Fi network, or a contact. */
export const CODE_CONTENTS = ["text", "wifi", "contact"] as const;
export type CodeContentKind = (typeof CODE_CONTENTS)[number];

/** How a Wi-Fi network is secured: WPA (also WPA2 and WPA3), WEP, or not at all. */
export const WIFI_SECURITIES = ["WPA", "WEP", "nopass"] as const;
export type WifiSecurity = (typeof WIFI_SECURITIES)[number];

/** The fields of a contact card besides the name, each optional. */
export const CONTACT_FIELDS = [
  "organization",
  "phone",
  "email",
  "url",
  "address",
] as const;
export type ContactField = (typeof CONTACT_FIELDS)[number];

export type CodeContent =
  | { readonly kind: "text"; readonly text: string }
  | {
      readonly kind: "wifi";
      /** The name of the network. */
      readonly ssid: string;
      readonly password?: string;
      readonly security: WifiSecurity;
      /** Whether the network hides its name. */
      readonly hidden?: boolean;
    }
  | ({ readonly kind: "contact"; readonly name: string } & {
      readonly [field in ContactField]?: string;
    });

/** A code as an object keeps it, every length in mm. */
export interface Code {
  readonly type: CodeType;
  readonly content: CodeContent;
  /** The correction of a QR code; M unless given. */
  readonly level?: QrLevel;
  /** The quiet zone around the code, which nothing else may touch, in modules. */
  readonly quiet: number;
  /**
   * Whether the light modules and the quiet zone are engraved instead of the dark
   * ones, for a material that the laser makes lighter, such as slate or anodised
   * aluminium.
   */
  readonly invert?: boolean;
  /** Whether a barcode shows its text under its bars. */
  readonly label?: boolean;
  /** The width of the code without its quiet zone, from its first module to its last. */
  readonly width: number;
  /** The height of a barcode's bars; that of a square code is its width. */
  readonly height: number;
}

/** The quiet zone of each kind, in modules, as its standard asks. */
export const DEFAULT_QUIET: Readonly<Record<CodeType, number>> = {
  qr: 4,
  datamatrix: 2,
  code128: 10,
  ean13: 11,
};

/** The size of each kind as the menu makes it, in mm: an EAN-13 at its nominal size. */
export const DEFAULT_SIZE: Readonly<
  Record<CodeType, { readonly width: number; readonly height: number }>
> = {
  qr: { width: 30, height: 30 },
  datamatrix: { width: 20, height: 20 },
  code128: { width: 50, height: 15 },
  ean13: { width: 31.35, height: 22.85 },
};

/** The widest quiet zone, in modules, the largest code, in mm, and the longest text of a field. */
export const MAX_QUIET = 20;
export const MAX_CODE_SIZE = 1000;
export const MAX_CODE_TEXT = 2000;
export const MAX_CONTACT_FIELD = 200;
/** The longest name of a Wi-Fi network and its longest password, as the standard has them. */
export const MAX_SSID = 32;
export const MAX_WIFI_PASSWORD = 63;

const isText = (value: unknown, most: number) =>
  typeof value === "string" && value.length <= most;
const filled = (value: unknown, most: number) =>
  isText(value, most) && (value as string).trim() !== "";
const optional = (value: unknown, check: (value: unknown) => boolean) =>
  value === undefined || check(value);

/** Why what a code says is wrong for its kind, or null for what is right. */
function contentProblem(type: CodeType, raw: unknown): string | null {
  const content = (raw ?? {}) as Record<string, unknown>;
  switch (content.kind) {
    case "text":
      return filled(content.text, MAX_CODE_TEXT)
        ? null
        : `its text has 1 to ${MAX_CODE_TEXT} characters`;
    case "wifi":
      return type === "qr" &&
        filled(content.ssid, MAX_SSID) &&
        optional(content.password, (value) =>
          isText(value, MAX_WIFI_PASSWORD),
        ) &&
        WIFI_SECURITIES.includes(content.security as WifiSecurity) &&
        optional(content.hidden, (value) => typeof value === "boolean")
        ? null
        : `a QR code says a Wi-Fi network by its name of 1 to ${MAX_SSID} characters, a password of at most ${MAX_WIFI_PASSWORD}, and its security, ${WIFI_SECURITIES.join(", ")}`;
    case "contact":
      return type === "qr" &&
        filled(content.name, MAX_CONTACT_FIELD) &&
        CONTACT_FIELDS.every((field) =>
          optional(content[field], (value) => isText(value, MAX_CONTACT_FIELD)),
        )
        ? null
        : `a QR code says a contact by its name and its ${CONTACT_FIELDS.join(", ")}, each of at most ${MAX_CONTACT_FIELD} characters`;
    default:
      return `it says a ${CODE_CONTENTS.join(", ")}`;
  }
}

/** Why a code is wrong, or null for one that is right. */
export function codeProblem(raw: unknown): string | null {
  const code = (raw ?? {}) as Record<string, unknown>;
  if (!CODE_TYPES.includes(code.type as CodeType)) {
    return `its type is ${CODE_TYPES.join(", ")}`;
  }
  const type = code.type as CodeType;
  const content = contentProblem(type, code.content);
  if (content) {
    return content;
  }
  const size = (value: unknown) =>
    typeof value === "number" && value > 0 && value <= MAX_CODE_SIZE;
  if (
    !size(code.width) ||
    !size(code.height) ||
    (SQUARE_CODES.includes(type) && code.width !== code.height)
  ) {
    return `its width and height are above 0 and at most ${MAX_CODE_SIZE} mm, the same for a square code`;
  }
  if (
    !Number.isInteger(code.quiet) ||
    (code.quiet as number) < 0 ||
    (code.quiet as number) > MAX_QUIET
  ) {
    return `its quiet zone is 0 to ${MAX_QUIET} modules`;
  }
  const flag = (value: unknown) =>
    optional(value, (each) => typeof each === "boolean");
  return optional(
    code.level,
    (level) => type === "qr" && QR_LEVELS.includes(level as QrLevel),
  ) &&
    flag(code.invert) &&
    flag(code.label)
    ? null
    : `its level of correction, for a QR code alone, is ${QR_LEVELS.join(", ")}, and whether it is inverted and has a label is true or false`;
}

const tidy = (value: number) => Math.round(value * 10_000) / 10_000 + 0;

/**
 * A code scaled by sx across and sy down, as a path is scaled: a barcode takes both,
 * a square code only the same both ways; undefined where the path is no code then.
 */
export function scaledCode(
  code: Code,
  sx: number,
  sy: number,
): Code | undefined {
  const next = {
    ...code,
    width: tidy(code.width * sx),
    height: tidy(code.height * sy),
  };
  return codeProblem(next) ? undefined : next;
}

/** A value of a Wi-Fi code with its signs escaped, as phones read them. */
const wifiEscaped = (value: string) => value.replace(/([\\;,:"])/g, "\\$1");

/** A value of a contact card with its signs and its line breaks escaped. */
const cardEscaped = (value: string) =>
  value
    .replace(/([\\;,])/g, "\\$1")
    .replace(/\r?\n/g, "\\n")
    .trim();

/** A value of a contact card that is no text, such as a number or an address, on one line. */
const oneLine = (value: string) => value.replace(/\s*\r?\n\s*/g, " ").trim();

/**
 * What a code says as the text that it holds: the text itself, a Wi-Fi network as
 * phones join it (WIFI:T:WPA;S:name;P:password;;), or a contact as a vCard 3.0.
 */
export function codePayload(content: CodeContent): string {
  switch (content.kind) {
    case "text":
      return content.text;
    case "wifi":
      return (
        `WIFI:T:${content.security};S:${wifiEscaped(content.ssid)};` +
        (content.security !== "nopass" && content.password
          ? `P:${wifiEscaped(content.password)};`
          : "") +
        (content.hidden ? "H:true;" : "") +
        ";"
      );
    case "contact": {
      // The last word of the name is the family name, the words before it the given ones.
      const words = content.name.trim().split(/\s+/);
      const family = words.pop() as string;
      const lines = [
        "BEGIN:VCARD",
        "VERSION:3.0",
        `N:${cardEscaped(family)};${cardEscaped(words.join(" "))};;;`,
        `FN:${cardEscaped(content.name)}`,
      ];
      const add = (field: ContactField, key: string, value = oneLine) => {
        const given = content[field]?.trim();
        if (given) {
          lines.push(`${key}:${value(given)}`);
        }
      };
      add("organization", "ORG", cardEscaped);
      add("phone", "TEL;TYPE=CELL");
      add("email", "EMAIL");
      add("url", "URL");
      add("address", "ADR", (value) => `;;${cardEscaped(oneLine(value))};;;;`);
      lines.push("END:VCARD");
      return lines.join("\r\n");
    }
  }
}

/** A short name of what a code says, for the step that adds it and the name of the object. */
export function codeSummary(content: CodeContent): string {
  const words =
    content.kind === "text"
      ? content.text
      : content.kind === "wifi"
        ? content.ssid
        : content.name;
  const line = oneLine(words);
  return line.length > 40 ? `${line.slice(0, 39)}…` : line;
}
