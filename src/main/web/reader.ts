/**
 * A page of the web read for the agent: its text in parts, its links and its pictures, or
 * a file that a tool of Promptline takes, such as a picture, a drawing as an SVG or a PDF,
 * or a model of 3D. A page that holds next to nothing before its scripts ran, or that a
 * site shows to browsers alone, is read once more in a window that never shows.
 */
import {
  bytesOf,
  decodedText,
  type PageLink,
  type PagePicture,
  type PageRead,
  pageRead,
  typeOf,
} from "../links.ts";
import type { WebBrowser } from "./browser.ts";

/** How long an address may take to answer, in ms. */
export const PAGE_TIMEOUT = 20_000;

/** The largest file that the agent takes from the web, in bytes. */
export const MOST_FILE = 50 * 1024 * 1024;

/** The most characters of the text of a page that one call gives, and of links and pictures. */
export const PART_TEXT = 12_000;
export const MOST_LINKS = 60;
export const MOST_PICTURES = 24;

/** The text of a page below which its scripts write the rest of it, in characters. */
const THIN = 400;

/** The files that the tools take, by their endings: what each is, its type, and the tool. */
const FILES = {
  png: ["a picture", "image/png", "add_picture"],
  jpg: ["a picture", "image/jpeg", "add_picture"],
  gif: ["a picture", "image/gif", "add_picture"],
  webp: ["a picture", "image/webp", "add_picture"],
  svg: ["a drawing", "image/svg+xml", "import_svg"],
  pdf: ["a PDF", "application/pdf", "import_pdf"],
  stl: ["a model of 3D", "model/stl", "make_flat_parts"],
  "3mf": ["a model of 3D", "model/3mf", "make_flat_parts"],
  obj: ["a model of 3D", "model/obj", "make_flat_parts"],
  glb: ["a model of 3D", "model/gltf-binary", "make_flat_parts"],
  ply: ["a model of 3D", "model/ply", "make_flat_parts"],
  amf: ["a model of 3D", "model/amf", "make_flat_parts"],
} as const satisfies Readonly<
  Record<string, readonly [what: string, type: string, tool: string]>
>;
type FileEnding = keyof typeof FILES;

/** What an address of the web gave. */
export type WebRead =
  | {
      readonly kind: "page";
      readonly url: string;
      readonly title: string;
      readonly text: string;
      readonly part: number;
      readonly parts: number;
      readonly links: readonly PageLink[];
      readonly pictures: readonly PagePicture[];
      /** What the page looks like, as a JPEG, where that was asked for or it took a window. */
      readonly look?: Uint8Array;
    }
  | {
      readonly kind: "file";
      readonly url: string;
      readonly name: string;
      /** What it is, such as a picture, and the tool that takes it. */
      readonly what: string;
      readonly type: string;
      readonly tool: string;
      readonly data: Uint8Array;
    }
  | { readonly kind: "failure"; readonly why: string };

/** The ending of the file that an address gives, by its type, else by the ending of the address; null for a page or a file that no tool takes. */
function fileEnding(address: string, type: string): FileEnding | null {
  const known = (Object.keys(FILES) as FileEnding[]).find(
    (each) => FILES[each][1] === type,
  );
  if (known) {
    return known;
  }
  const own = (new URL(address).pathname.split(".").pop() as string)
    .toLowerCase()
    .replace("jpeg", "jpg");
  // Servers name models of 3D by many types; a page is one, whatever its address ends with.
  return Object.hasOwn(FILES, own) && !type.startsWith("text/html")
    ? (own as FileEnding)
    : null;
}

/** The name of the file of an address, with the ending of what it is. */
function nameOf(address: string, ending: string): string {
  const { pathname, hostname } = new URL(address);
  let last = pathname.split("/").pop() as string;
  try {
    last = decodeURIComponent(last);
  } catch {
    // An address with a broken escape keeps its name as it is.
  }
  return `${last.replace(/\.[^.]*$/, "") || hostname}.${ending}`;
}

/** A page in parts: the one asked for, with the links and the pictures beside the first. */
function pageOf(
  url: string,
  read: PageRead,
  part: number,
  look?: Uint8Array,
): WebRead {
  const parts = Math.max(1, Math.ceil(read.text.length / PART_TEXT));
  const at = Math.min(Math.max(1, part), parts);
  return {
    kind: "page",
    url,
    title: read.title,
    text: read.text.slice((at - 1) * PART_TEXT, at * PART_TEXT),
    part: at,
    parts,
    links:
      at === 1
        ? read.links.filter(({ text }) => text).slice(0, MOST_LINKS)
        : [],
    pictures: at === 1 ? read.pictures.slice(0, MOST_PICTURES) : [],
    ...(look ? { look } : {}),
  };
}

/** Why something failed, in a few words. */
function whyOf(error: unknown): string {
  return error instanceof Error && error.name === "TimeoutError"
    ? `it took longer than ${PAGE_TIMEOUT / 1000} s`
    : (error as Error).message;
}

/**
 * An address of the web, read: the part of its text that is asked for, counted from 1,
 * and with `look`, what it looks like.
 */
export async function readWeb(
  browser: WebBrowser,
  address: string,
  { part = 1, look = false }: { part?: number; look?: boolean } = {},
): Promise<WebRead> {
  const problem = await browser.problem(address);
  if (problem !== null) {
    return { kind: "failure", why: problem };
  }
  /** The page as its window lays it out; `before` where that fails, else why. */
  const rendered = async (before: WebRead): Promise<WebRead> => {
    try {
      const { html, url, picture } = await browser.render(address);
      return pageOf(url, pageRead(html, url), part, picture);
    } catch {
      return before;
    }
  };
  try {
    const response = await browser.fetch(address, {
      signal: AbortSignal.timeout(PAGE_TIMEOUT),
      headers: { Accept: "text/html,image/*,application/pdf,*/*;q=0.8" },
    });
    const url = response.url || address;
    if (!response.ok) {
      await response.body?.cancel();
      const failed = {
        kind: "failure",
        why: `the site answered ${response.status}`,
      } as const;
      // Many a site turns away what is no browser.
      return [401, 403, 406, 429, 503].includes(response.status)
        ? await rendered(failed)
        : failed;
    }
    const header = response.headers.get("content-type");
    const type = typeOf(new URL(url), header);
    const ending = fileEnding(url, type);
    if (!ending && !/^(text\/|application\/(json|xhtml\+xml|xml))/.test(type)) {
      await response.body?.cancel();
      return {
        kind: "failure",
        why: `it gives a file that Promptline doesn't take (${type || "of an unknown kind"})`,
      };
    }
    const data = await bytesOf(response, MOST_FILE);
    if (!data) {
      return {
        kind: "failure",
        why: `it is larger than ${MOST_FILE / 1024 / 1024} MB`,
      };
    }
    if (ending) {
      const [what, kind, tool] = FILES[ending];
      return {
        kind: "file",
        url,
        name: nameOf(url, ending),
        what,
        type: kind,
        tool,
        data,
      };
    }
    const text = decodedText(data, header);
    if (!/html/.test(type)) {
      return pageOf(
        url,
        { title: "", text: text.trim(), links: [], pictures: [] },
        part,
      );
    }
    const read = pageRead(text, url);
    const page = pageOf(url, read, part);
    return look || read.text.length < THIN ? await rendered(page) : page;
  } catch (error) {
    return { kind: "failure", why: whyOf(error) };
  }
}
