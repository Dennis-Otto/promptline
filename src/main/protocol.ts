import path from "node:path";

/**
 * The app loads its pages from app://bundle/ rather than file://, as Electron's
 * security checklist advises: a page then reaches only the files of its own folder.
 */
export const SCHEME = "app";
export const HOST = "bundle";
export const START_URL = `${SCHEME}://${HOST}/index.html`;

/** The file under root that a request names, or null for any other request. */
export function resolveAppFile(
  root: string,
  requestUrl: string,
): string | null {
  let url: URL;
  let relative: string;
  try {
    url = new URL(requestUrl);
    relative = decodeURIComponent(url.pathname);
  } catch {
    return null;
  }
  if (url.protocol !== `${SCHEME}:` || url.host !== HOST) {
    return null;
  }
  const base = path.resolve(root);
  const file = path.resolve(
    base,
    `.${path.sep}${relative.replace(/^\/+/, "") || "index.html"}`,
  );
  return file.startsWith(base + path.sep) ? file : null;
}

/**
 * The path under the folder of models that a request names, as app://bundle/models/
 * serves the files of a model to the window's worker, or null for any other request.
 */
export function modelPathOf(requestUrl: string): string | null {
  let url: URL;
  try {
    url = new URL(requestUrl);
  } catch {
    return null;
  }
  if (
    url.protocol !== `${SCHEME}:` ||
    url.host !== HOST ||
    !url.pathname.startsWith("/models/")
  ) {
    return null;
  }
  return decodeURIComponent(url.pathname.slice("/models/".length));
}

/** Whether a page may navigate to an address: only within the app itself. */
export function isAppUrl(address: string): boolean {
  try {
    const url = new URL(address);
    return url.protocol === `${SCHEME}:` && url.host === HOST;
  } catch {
    return false;
  }
}
