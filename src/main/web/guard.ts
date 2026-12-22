/**
 * Where the agent of the chat may read on the web. A page that it reads was written by
 * others and may ask it for anything, so two rules hold whatever it asks:
 *
 * - Only the public web: never this computer or the home network, where the X1, the C1
 *   and the O1 answer whoever calls them, by the address that a name leads to and not by
 *   the name alone, as a name of the web can lead there too.
 * - Only addresses that it was given: in a message of the user, in the results of a
 *   search, or as a link of a page that it read. An address that it made up itself could
 *   carry the drawing or the words of the chat to whoever reads it.
 */
import { BlockList, isIP } from "node:net";
import { WEB_SEARCH } from "../agents/claude.ts";
import { addressesIn } from "../links.ts";

/** The networks that are no part of the public web: this computer, homes and firms, and those kept for other uses. */
const CLOSED = new BlockList();
for (const [network, bits] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["224.0.0.0", 3],
] as const) {
  CLOSED.addSubnet(network, bits, "ipv4");
}
for (const [network, bits] of [
  ["::", 127],
  ["64:ff9b::", 96],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
] as const) {
  CLOSED.addSubnet(network, bits, "ipv6");
}

/** Whether an address of the net, IPv4 or IPv6, is one of the public web. */
export function publicAddress(address: string): boolean {
  const family = isIP(address);
  return family !== 0 && !CLOSED.check(address, family === 4 ? "ipv4" : "ipv6");
}

/** The endings of the names that a home network or a firm gives its own devices. */
const OWN_NAMES =
  /(^|\.)(local|localhost|localdomain|internal|intranet|lan|home|corp|home\.arpa)$/;

/** Why an address is none that the agent reads, by its words alone; null where it may be one. */
export function addressProblem(address: string): string | null {
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return "it is no address of the web";
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return "it is no address of the web";
  }
  if (url.username || url.password) {
    return "it holds a name or a password";
  }
  if (url.port) {
    return "it names a port, which pages of the web don't";
  }
  // An address of IPv6 stands in brackets, and Chromium writes any form of one of IPv4 as four numbers.
  const host = url.hostname.replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (
    isIP(host)
      ? !publicAddress(host)
      : !host.includes(".") || OWN_NAMES.test(host)
  ) {
    return "it lies on this computer or in the home network";
  }
  return null;
}

/** An address as it is compared: without its protocol, www, the place on the page and a last slash. */
function plain(address: string): string | null {
  try {
    const url = new URL(address);
    return `${url.host.replace(/^www\./, "")}${url.pathname.replace(/\/$/, "")}${url.search}`;
  } catch {
    return null;
  }
}

/**
 * The names of sites in a text, as in "look at nabu.de", not those in a whole address: who
 * links one page may not know who else reads what is asked of its site.
 */
const SITES = /(?<![\w@./-])(?:[a-z0-9-]+\.)+[a-z]{2,}(?![\w-]|\.[a-z])/gi;

/** How long the path of an address may be on a site that the user only named, as a long one could carry words. */
const LONGEST_PATH = 200;

/** The addresses that an agent was given, for as long as the app runs. */
export class WebTrail {
  readonly #known = new Set<string>();
  /** The searches whose results are still to come, by their ids. */
  readonly #searches = new Set<unknown>();

  /** Takes the addresses in a text, such as the results of a search, or a list of them. */
  learn(from: string | readonly string[]): void {
    for (const address of typeof from === "string" ? addressesIn(from) : from) {
      const known = plain(address);
      if (known !== null) {
        this.#known.add(known);
      }
    }
  }

  /**
   * Follows the events of a turn of the chat: what a search of the web found, the agent
   * may open.
   */
  follow(event: unknown): void {
    const { type, id, name, text } = (event ?? {}) as Record<string, unknown>;
    if (type === "tool" && name === WEB_SEARCH) {
      this.#searches.add(id);
    } else if (type === "tool-result" && this.#searches.delete(id)) {
      this.learn(String(text));
    }
  }

  /**
   * Whether the agent was given an address: here, or in the messages of the user, whole
   * or as the site alone, on which it then opens a page without a query.
   */
  knows(address: string, messages: readonly string[]): boolean {
    const asked = plain(address);
    if (asked === null) {
      return false;
    }
    if (
      this.#known.has(asked) ||
      messages.some((message) =>
        addressesIn(message).some((each) => plain(each) === asked),
      )
    ) {
      return true;
    }
    const { hostname, pathname, search } = new URL(address);
    return (
      search === "" &&
      pathname.length <= LONGEST_PATH &&
      messages.some((message) =>
        (message.match(SITES) ?? []).some((site) => {
          const named = site.toLowerCase().replace(/^www\./, "");
          return hostname === named || hostname.endsWith(`.${named}`);
        }),
      )
    );
  }
}
