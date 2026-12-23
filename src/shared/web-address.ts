/**
 * The addresses of the web that the words of the chat hold: where one ends in a sentence,
 * and which of them the user may open from an answer of the agent. What the agent writes
 * can come from a page that others wrote, so an answer leads only to the public web, and
 * never to a device of the home network, which does what a call of its address says.
 */

/** The endings of the names that a home network or a firm gives its own devices. */
export const OWN_NAMES =
  /(^|\.)(local|localhost|localdomain|internal|intranet|lan|home|corp|home\.arpa)$/;

/** The marks of a sentence, or of bold text, after an address. */
const AFTER_LINK = /[.,;:!?*…’‘]+$/;

/** An address found in a text without the marks of its sentence and the bracket round it. */
export function trimmedAddress(found: string): string {
  let trimmed = found.replace(AFTER_LINK, "");
  // A bracket that closes what the address didn't open belongs to the sentence.
  for (const [open, close] of [
    ["(", ")"],
    ["[", "]"],
    ["{", "}"],
  ] as const) {
    while (
      trimmed.endsWith(close) &&
      trimmed.split(open).length < trimmed.split(close).length
    ) {
      trimmed = trimmed.slice(0, -1).replace(AFTER_LINK, "");
    }
  }
  return trimmed;
}

/** An address that an answer of the agent leads to, whole, and the site that it lies on. */
export interface WebLink {
  readonly address: string;
  readonly site: string;
}

/**
 * The address that an answer of the agent may lead to: a page of the public web by
 * https, on a site with a name; null for every other, such as one that holds a password
 * or names a port, a number of the net, or a device of the home network.
 */
export function webLink(address: unknown): WebLink | null {
  let url: URL;
  try {
    url = new URL(String(address));
  } catch {
    return null;
  }
  // The names of the net end in letters; a number, however it was written, ends in one.
  const host = url.hostname.replace(/\.$/, "");
  return url.protocol === "https:" &&
    !url.username &&
    !url.password &&
    !url.port &&
    /\.[a-z][a-z0-9-]*$/.test(host) &&
    !OWN_NAMES.test(host)
    ? { address: url.href, site: host.replace(/^www\./, "") }
    : null;
}
