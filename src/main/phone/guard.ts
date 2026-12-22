/**
 * What keeps the page of the phone to the home network: it answers only devices of a
 * private network, only under an address, never a name that a page elsewhere could
 * point here (DNS rebinding), and a phone only by the key that its pairing gave its
 * browser, in a cookie, and does what only the page of the phone itself asks.
 */

/** The name of the cookie that holds the key of a phone. */
export const COOKIE = "promptline-phone";

/** The four numbers of an IPv4 address, or null for anything else. */
function ipv4(address: string): number[] | null {
  const parts = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(address);
  const numbers = parts ? parts.slice(1).map(Number) : null;
  return numbers?.every((part) => part <= 255) ? numbers : null;
}

/**
 * Whether an address is of this computer or of a private network: 10/8, 172.16/12,
 * 192.168/16, 169.254/16 and 127/8, or in IPv6 ::1, fc00::/7 and fe80::/10, also as
 * IPv4 mapped into IPv6.
 */
export function privateAddress(address: string | undefined): boolean {
  if (!address) {
    return false;
  }
  const plain = address.toLowerCase().replace(/^::ffff:/, "");
  const four = ipv4(plain);
  if (four) {
    const [a, b] = four as [number, number];
    return (
      a === 10 ||
      a === 127 ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 169 && b === 254)
    );
  }
  return (
    plain === "::1" ||
    /^f[cd][0-9a-f]{0,2}:/.test(plain) ||
    /^fe[89ab][0-9a-f]?:/.test(plain)
  );
}

/** Whether the Host of a request names this server by an address or as localhost, at its port. */
export function hostAllowed(host: string | undefined, port: number): boolean {
  const named = /^(?:\[([0-9a-fA-F:.]+)\]|([^:]+)):(\d+)$/.exec(host ?? "");
  if (!named || Number(named[3]) !== port) {
    return false;
  }
  const name = named[1] ?? (named[2] as string);
  return named[1] !== undefined || name === "localhost" || ipv4(name) !== null;
}

/**
 * Whether what asks for something is the page of this server, by the Origin that a
 * browser adds: no page of another address or of another port of this one, whose
 * requests carry the cookie of the phone too. A request without one, or with "null",
 * passes here, as Safari sends it for the page itself, whose referrer policy names it to
 * nobody; sentAsJson looks at every request as well.
 */
export function ownOrigin(
  origin: string | undefined,
  host: string | undefined,
): boolean {
  const from = /^https?:\/\/(.*)$/i.exec(origin ?? "")?.[1];
  return from === undefined || from.toLowerCase() === host?.toLowerCase();
}

/** Whether a request says that it sends JSON, as each request of the page does. */
export function sentAsJson(type: string | undefined): boolean {
  return /^application\/json\s*(?:;|$)/i.test(type ?? "");
}

/** The value of a cookie of a request, or undefined. */
export function cookieOf(
  header: string | undefined,
  name: string,
): string | undefined {
  for (const part of (header ?? "").split(";")) {
    const at = part.indexOf("=");
    if (at > 0 && part.slice(0, at).trim() === name) {
      return part.slice(at + 1).trim();
    }
  }
  return undefined;
}

/** The kind and the browser of a phone, as the sheet of the window lists it, by its User-Agent. */
export function phoneName(agent: string | undefined): string {
  const text = agent ?? "";
  const device = /iPad/.test(text)
    ? "iPad"
    : /iPhone/.test(text)
      ? "iPhone"
      : /Android/.test(text)
        ? "Android"
        : /Windows/.test(text)
          ? "Windows"
          : /Macintosh/.test(text)
            ? "Mac"
            : /Linux/.test(text)
              ? "Linux"
              : null;
  const browser = /SamsungBrowser/.test(text)
    ? "Samsung Internet"
    : /EdgiOS|EdgA|Edg\//.test(text)
      ? "Edge"
      : /FxiOS|Firefox/.test(text)
        ? "Firefox"
        : /CriOS|Chrome/.test(text)
          ? "Chrome"
          : /Safari/.test(text)
            ? "Safari"
            : null;
  return [device, browser].filter(Boolean).join(" · ") || "Browser";
}
