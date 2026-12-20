/**
 * The addresses of Atomm, xTool's community, where makers share what they made with
 * their lasers: a project or a design by the link that the user pastes, the API of the
 * community that Atomm's own pages ask for a project and its comments, and the hosts
 * of its pictures and files, which alone Promptline loads from, over https only. The
 * robots.txt of www.atomm.com keeps robots off its pages of /projects and its API
 * there; Promptline loads neither, but the API on xcs-api.xtool.com, whose robots.txt
 * allows all, one project at a time, as the user asks for it.
 */

/** The API of Atomm's community, as its pages ask it. */
export const ATOMM_API = "https://xcs-api.xtool.com/community/v1/web";

/** The domains of Atomm and of xTool, whose hosts serve the pictures and files of Atomm. */
const ATOMM_DOMAINS = ["atomm.com", "xtool.com"];

/**
 * The store of Atomm's files at Cloudflare, whose links its API signs for a day; no
 * other store of Cloudflare.
 */
export const ATOMM_STORE =
  "6ea57384bb8bec8a26c7724cd5818bab.r2.cloudflarestorage.com";

/**
 * The hosts whose pictures make smaller pictures only by a redirect to the host of
 * Atomm's pictures, which Promptline doesn't follow, so it asks that host at once.
 */
const PICTURE_HOSTS: Readonly<Record<string, string>> = {
  "image-res.xtool.com": "image-res.atomm.com",
  "storage-us.atomm.com": "image-res.atomm.com",
};

/** The longer side of the pictures of a project as Promptline asks for them, in pixels. */
export const PICTURE_SIDE = 1024;

/**
 * The hosts besides those of Atomm and xTool that the window of the sign-in may show:
 * those of the accounts that xTool's sign-in offers.
 */
const SIGN_IN_HOSTS = [
  "accounts.google.com",
  "appleid.apple.com",
  "www.facebook.com",
  "m.facebook.com",
];

/** A project or a design of Atomm, by its link. */
export interface AtommLink {
  readonly kind: "project" | "design";
  readonly id: number;
  /** Its page, without what followed its number. */
  readonly page: string;
}

/** An address of https without a user, a password or a port of its own; null for any other. */
function secure(text: string): URL | null {
  let address: URL;
  try {
    address = new URL(text);
  } catch {
    return null;
  }
  return address.protocol === "https:" &&
    !address.username &&
    !address.password &&
    address.port === ""
    ? address
    : null;
}

/** Whether a host is a domain or one of its hosts. */
function within(host: string, domains: readonly string[]): boolean {
  return domains.some(
    (domain) => host === domain || host.endsWith(`.${domain}`),
  );
}

/**
 * The project or the design that a link of Atomm names, such as
 * https://www.atomm.com/project/1234-a-box, with or without its scheme and in any of
 * Atomm's languages; null for any other address.
 */
export function atommLink(text: string): AtommLink | null {
  const given = text.trim();
  const address = secure(
    /^https?:\/\//i.test(given)
      ? given.replace(/^http:/i, "https:")
      : `https://${given}`,
  );
  const found =
    /^\/(?:[a-z]{2}(?:-[a-z]{2,4})?\/)?(project|design)s?\/(\d{1,12})(?:-[^/]*)?\/?$/i.exec(
      address?.pathname ?? "",
    );
  if (!address || !found || !/^(www\.)?atomm\.com$/.test(address.hostname)) {
    return null;
  }
  const kind = (found[1] as string).toLowerCase() as AtommLink["kind"];
  const id = Number(found[2]);
  return id > 0
    ? { kind, id, page: `https://www.atomm.com/${kind}/${id}` }
    : null;
}

/**
 * An address of a picture or a file of Atomm that Promptline loads: over https, on a
 * host of Atomm or xTool, or in Atomm's store of files; null for any other.
 */
export function atommAddress(text: string): URL | null {
  const address = secure(text);
  return address &&
    (within(address.hostname, ATOMM_DOMAINS) ||
      address.hostname === ATOMM_STORE)
    ? address
    : null;
}

/**
 * The address of a picture of Atomm as Promptline loads it: a JPEG at most
 * PICTURE_SIDE pixels on its longer side, as Atomm's hosts of pictures make it by the
 * query that its pages give, from the host that makes it without a redirect; null for
 * an address that isn't one of Atomm's.
 */
export function pictureAddress(text: string): string | null {
  const address = atommAddress(text);
  if (!address || address.hostname === ATOMM_STORE) {
    return null;
  }
  address.hostname = PICTURE_HOSTS[address.hostname] ?? address.hostname;
  // As its pages write it: its slashes and commas unescaped.
  address.search = `?x-oss-process=image/resize,m_lfit,w_${PICTURE_SIDE},h_${PICTURE_SIDE},limit_1/format,jpg/auto-orient,1`;
  return address.toString();
}

/**
 * Whether the window of the sign-in may show an address: a page of Atomm or of xTool,
 * whose sign-in it is, or of an account that it offers, over https.
 */
export function signInAddress(text: string): boolean {
  const address = secure(text);
  return (
    address !== null &&
    (within(address.hostname, ATOMM_DOMAINS) ||
      SIGN_IN_HOSTS.includes(address.hostname))
  );
}
