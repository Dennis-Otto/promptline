/**
 * The way from the app on the home screen of an iPhone to Safari, which has picture-in-
 * picture where the app has none: the app asks Promptline for a link that pairs Safari
 * once, and opens it in Safari by an x-safari-https address, which iOS hands to Safari;
 * it has no x-safari-http one. Promptline's HTTPS bridge sends Safari on to the page
 * over HTTP. Where the app stays in front, iOS didn't open it, and the page offers the
 * link to copy, over HTTP.
 * docs/phone.md
 */

/** How long the app waits to go behind, as iOS opens Safari, before it offers the link to copy, in ms. */
export const SAFARI_WAIT = 1500;

/**
 * The link that pairs Safari as the app has it, to copy, and the address that opens
 * it in Safari by the HTTPS bridge on its port; null without a bridge.
 */
export function safariLink(
  protocol: string,
  host: string,
  path: string,
  secure: number | null,
): { readonly link: string; readonly open: string | null } {
  const name = host.replace(/:\d+$/, "");
  return {
    link: `${protocol}//${host}${path}`,
    open: secure ? `x-safari-https://${name}:${secure}${path}` : null,
  };
}

/** Whether Safari opened: the app went behind soon after it asked. */
export function safariOpened(asked: number, hidden: number | null): boolean {
  return hidden !== null && hidden >= asked && hidden - asked <= SAFARI_WAIT;
}

/**
 * The code of a link to Safari in the address of the page, as it is, which Promptline
 * checks; null for a page opened otherwise.
 */
export function handoverCodeOf(path: string, search: string): string | null {
  return path === "/handover"
    ? (new URLSearchParams(search).get("c") ?? "")
    : null;
}
