/**
 * The addresses in a message of the chat, which Promptline loads for the agent, as the
 * agents of the chat have no web of their own: a picture or a PDF goes with the
 * message as a file, which the agent reads and places as a picture of the chat; a
 * page, an SVG or a text goes into the message as its text. Only addresses that the
 * user wrote are loaded, never one that an agent names.
 */
import type { Attachment } from "../shared/attachments.ts";
import { MAX_ATTACHMENT_BYTES } from "../shared/attachments.ts";
import { type AtommLink, atommLink } from "./atomm.ts";

/** The most addresses of one message that Promptline loads. */
export const MAX_LINKS = 5;

/** The most characters of the text of one page that go into the message. */
export const MAX_LINK_TEXT = 12_000;

/** How long one address may take, in ms. */
export const LINK_TIMEOUT = 15_000;

/** What loads an address: Electron's net.fetch, or a fake in the tests. */
export type LinkFetch = (
  url: string,
  init: { signal: AbortSignal; headers: Record<string, string> },
) => Promise<Response>;

/**
 * An address of a message, loaded: a file, a text, or why it isn't either; a project
 * of Atomm isn't loaded, as read_atomm reads it.
 */
export type LoadedLink =
  | { readonly url: string; readonly file: Attachment }
  | { readonly url: string; readonly title: string; readonly text: string }
  | { readonly url: string; readonly failure: string }
  | { readonly url: string; readonly atomm: AtommLink };

/** The marks of a sentence, or of bold text, after an address. */
const AFTER_LINK = /[.,;:!?*…’‘]+$/;

/** The addresses of the web in a text, each once, without the quotes round them and the marks of the sentence after them. */
export function linksOf(text: string): string[] {
  const found = (text.match(/https?:\/\/[^\s<>"'`„“”«»]+/gi) ?? []).map(
    (url) => {
      let trimmed = url.replace(AFTER_LINK, "");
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
    },
  );
  return [...new Set(found)].slice(0, MAX_LINKS);
}

/** The endings of the files that go with the message, by their types. */
const FILES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

/** The types whose text goes into the message, by the endings of their addresses too. */
const TEXTS: Record<string, string> = {
  svg: "image/svg+xml",
  txt: "text/plain",
  md: "text/markdown",
  csv: "text/csv",
  json: "application/json",
  html: "text/html",
  htm: "text/html",
};

/** The type of what an address gave: as its server says, or by its ending. */
function typeOf(url: URL, header: string | null): string {
  const said = ((header ?? "").split(";")[0] as string).trim().toLowerCase();
  if (said && said !== "application/octet-stream") {
    return said;
  }
  const ending = (url.pathname.split(".").pop() as string).toLowerCase();
  const known = Object.entries(FILES).find(([, end]) => end === ending)?.[0];
  return known ?? TEXTS[ending] ?? (ending === "jpeg" ? "image/jpeg" : said);
}

/** The name of the file of an address: its last part, with the ending of its type. */
function fileName(url: URL, ending: string): string {
  let last = url.pathname.split("/").pop() as string;
  try {
    last = decodeURIComponent(last);
  } catch {
    // An address with a broken escape keeps its name as it is.
  }
  const stem = last.replace(/\.[^.]*$/, "") || url.hostname;
  return `${stem}.${ending}`;
}

/** The bytes of a response, or null where they are more than `most`, as many as a file may be unless given. */
export async function bytesOf(
  response: Response,
  most: number = MAX_ATTACHMENT_BYTES,
): Promise<Uint8Array | null> {
  const parts: Uint8Array[] = [];
  let size = 0;
  if (response.body) {
    const reader = response.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      size += value.length;
      if (size > most) {
        await reader.cancel();
        return null;
      }
      parts.push(value);
    }
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  return all;
}

/** The characters of bytes, in the charset that the type names; UTF-8 where it names none it knows. */
function decodedText(bytes: Uint8Array, header: string | null): string {
  const charset = /charset=["']?([\w-]+)/i.exec(header ?? "")?.[1] ?? "utf-8";
  try {
    return new TextDecoder(charset).decode(bytes);
  } catch {
    return new TextDecoder("utf-8").decode(bytes);
  }
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

/** A text of HTML with its entities read. */
function entitiesRead(text: string): string {
  return text.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (whole, name: string) => {
    if (name.startsWith("#")) {
      const code =
        name[1] === "x" || name[1] === "X"
          ? Number.parseInt(name.slice(2), 16)
          : Number(name.slice(1));
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    }
    return ENTITIES[name.toLowerCase()] ?? whole;
  });
}

/** The tags whose content no reader sees. */
const HIDDEN = new Set(["script", "style", "noscript", "template", "svg"]);

/** The tags that start a line of their own. */
const BLOCKS = new Set([
  "p",
  "div",
  "br",
  "li",
  "tr",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "section",
  "article",
  "table",
  "ul",
  "ol",
  "header",
  "footer",
  "blockquote",
]);

/** How a tag starts: a "<" before anything but a name, a "/" or a "!" is text, as in "a < b". */
const TAG_START = /<[a-z/!?]/gi;
const TAG_END = />/g;
/** A comment ends at "--!>" as well, as a browser reads it. */
const COMMENT_END = /--!?>/g;

/** Where a pattern, with the flag g, comes next in a text, from a place on; the end of the text where it doesn't. */
function nextOf(text: string, pattern: RegExp, from: number): number {
  pattern.lastIndex = from;
  return pattern.exec(text)?.index ?? text.length;
}

/**
 * The title and the text of a page, as a reader sees it: tag by tag, without what
 * scripts, styles, comments and the head hold, a line for each block, and its entities
 * read. A script is skipped to its end whatever it holds, as a "<" in it is no tag.
 */
export function pageText(html: string): { title: string; text: string } {
  let title = "";
  let text = "";
  let inTitle = false;
  let at = 0;
  while (at < html.length) {
    const open = nextOf(html, TAG_START, at);
    const between = html.slice(at, open);
    if (inTitle) {
      title += between;
    } else {
      text += between;
    }
    if (html.startsWith("<!--", open)) {
      COMMENT_END.lastIndex = open + 2;
      at = COMMENT_END.exec(html) ? COMMENT_END.lastIndex : html.length;
      continue;
    }
    const close = nextOf(html, TAG_END, open);
    const tag = html.slice(open + 1, close);
    at = close + 1;
    const closing = tag.startsWith("/");
    const name = (/^\/?\s*([a-z0-9]+)/i.exec(tag)?.[1] ?? "").toLowerCase();
    if (name === "title") {
      inTitle = !closing;
    }
    if (HIDDEN.has(name) && !closing && !tag.endsWith("/")) {
      at = nextOf(html, new RegExp(`</${name}\\b`, "gi"), at);
    } else if (BLOCKS.has(name)) {
      text += "\n";
    }
  }
  const tidy = (words: string) =>
    entitiesRead(words)
      .split("\n")
      .map((line) => line.replace(/\s+/g, " ").trim())
      .filter(Boolean)
      .join("\n");
  return { title: tidy(title).replace(/\n/g, " "), text: tidy(text) };
}

/** An address loaded, or why it couldn't be, with the signal of the turn that stops it. */
export async function loadLink(
  url: string,
  fetcher: LinkFetch,
  stop?: AbortSignal,
): Promise<LoadedLink> {
  let address: URL;
  try {
    address = new URL(url);
  } catch {
    return { url, failure: "it is no address" };
  }
  // A project of Atomm, whose page holds little of it, read_atomm reads in full.
  const atomm = atommLink(url);
  if (atomm) {
    return { url, atomm };
  }
  const timeout = AbortSignal.timeout(LINK_TIMEOUT);
  const signal = stop ? AbortSignal.any([stop, timeout]) : timeout;
  try {
    const response = await fetcher(url, {
      signal,
      headers: { Accept: "text/html,image/*,application/pdf,text/*;q=0.9" },
    });
    if (!response.ok) {
      await response.body?.cancel();
      return { url, failure: `the server answered ${response.status}` };
    }
    const header = response.headers.get("content-type");
    const type = typeOf(address, header);
    const ending = FILES[type];
    const textual =
      type.startsWith("text/") ||
      type === "application/json" ||
      type === "application/xhtml+xml" ||
      type === "image/svg+xml";
    if (!(ending || textual)) {
      await response.body?.cancel();
      return { url, failure: `its kind ${type || "unknown"} can't be read` };
    }
    const bytes = await bytesOf(response);
    if (!bytes) {
      return {
        url,
        failure: `it is larger than ${MAX_ATTACHMENT_BYTES / 1024 / 1024} MB`,
      };
    }
    if (ending) {
      return {
        url,
        file: { name: fileName(address, ending), data: bytes },
      };
    }
    const decoded = decodedText(bytes, header);
    const page =
      type === "text/html" || type === "application/xhtml+xml"
        ? pageText(decoded)
        : { title: "", text: decoded.trim() };
    return {
      url,
      title: page.title,
      text:
        page.text.length > MAX_LINK_TEXT
          ? `${page.text.slice(0, MAX_LINK_TEXT)}\n[…]`
          : page.text,
    };
  } catch (error) {
    return {
      url,
      failure:
        error instanceof Error && error.name === "TimeoutError"
          ? `it took longer than ${LINK_TIMEOUT / 1000} s`
          : error instanceof Error
            ? error.message
            : String(error),
    };
  }
}

/** The addresses of a message, loaded side by side. */
export function loadLinks(
  urls: readonly string[],
  fetcher: LinkFetch,
  stop?: AbortSignal,
): Promise<LoadedLink[]> {
  return Promise.all(urls.map((url) => loadLink(url, fetcher, stop)));
}

/**
 * The prompt with what its addresses gave: the files saved for it by their paths, the
 * text of each page, and why the others couldn't be loaded; as it is without.
 */
export function withLinks(
  prompt: string,
  links: readonly LoadedLink[],
  paths: ReadonlyMap<string, string>,
): string {
  if (links.length === 0) {
    return prompt;
  }
  const lines = links.map((link) => {
    if ("file" in link) {
      return `- ${link.url}: the file ${paths.get(link.url) ?? link.file.name}, which goes with this message`;
    }
    if ("failure" in link) {
      return `- ${link.url}: could not be loaded, as ${link.failure}`;
    }
    if ("atomm" in link) {
      return `- ${link.url}: a ${link.atomm.kind} of Atomm, xTool's community, which read_atomm reads for you with its pictures, steps, settings, comments and files; import_atomm imports its file`;
    }
    const named = link.title ? ` "${link.title}"` : "";
    return `- ${link.url}${named}, its text:\n<<<\n${link.text}\n>>>`;
  });
  return `${prompt}\n\nPromptline loaded the addresses of the user's message for you, as you have no web of your own:\n${lines.join("\n")}`;
}
