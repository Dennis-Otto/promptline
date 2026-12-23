/**
 * The fonts of the system, which texts can take besides Inter: the font files in the
 * folders of the system and of the user, each family once, and each font of the
 * collections among them (font-collection.ts). Their names are kept in a
 * cache between the starts of the app, by the size and the time of change of each
 * file, so that the list comes at once; each ask looks at the folders again, which
 * takes a few milliseconds, and reads only the files that came or changed, a file at
 * a time so that the app keeps answering. And a font file that the user loads,
 * checked before the document keeps it.
 */
import { readdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import opentype from "opentype.js";
import { type Text, textOf } from "../shared/i18n.ts";
import { faceOf, facesOf } from "./font-collection.ts";

/** The names of a font: its family and its style. */
export interface FontNames {
  readonly family: string;
  readonly style: string;
}

/** A family of the fonts of the system, and the file of its regular style. */
export interface SystemFont extends FontNames {
  readonly file: string;
  /** Its place among the fonts of the file, where that is a collection. */
  readonly face?: number;
}

/** The kinds of font files that Promptline reads. */
const FONT_FILE = /\.(ttf|otf|woff|ttc|otc)$/i;

/** The largest font file that a document keeps, so that it stays light. */
export const MAX_FONT = 10 * 1024 * 1024;

/**
 * The largest font of the system that Promptline draws with, which no document keeps:
 * those of Chinese and Japanese take 9 to 37 MB, and 50 ms to read.
 */
export const MAX_SYSTEM_FONT = 48 * 1024 * 1024;

/** The largest file of the fonts of the system, a collection that holds several of them. */
export const MAX_FONT_FILE = 128 * 1024 * 1024;

/** The folders that hold the fonts of the system and of the user. */
export function fontFolders(
  platform: NodeJS.Platform,
  environment: NodeJS.ProcessEnv,
  home: string,
): string[] {
  if (platform === "win32") {
    const windows =
      environment.WINDIR ?? environment.SystemRoot ?? "C:\\Windows";
    return [
      path.join(windows, "Fonts"),
      ...(environment.LOCALAPPDATA
        ? [path.join(environment.LOCALAPPDATA, "Microsoft", "Windows", "Fonts")]
        : []),
    ];
  }
  if (platform === "darwin") {
    return [
      "/System/Library/Fonts",
      "/Library/Fonts",
      path.join(home, "Library", "Fonts"),
    ];
  }
  return [
    "/usr/share/fonts",
    "/usr/local/share/fonts",
    path.join(home, ".local", "share", "fonts"),
    path.join(home, ".fonts"),
  ];
}

/** The names of a font: its family and its style, as the font says them in English. */
export function fontNames(bytes: Uint8Array): FontNames | null {
  try {
    const font = opentype.parse(
      bytes.buffer.slice(
        bytes.byteOffset,
        bytes.byteOffset + bytes.byteLength,
      ) as ArrayBuffer,
      { lowMemory: true },
    );
    return namesOf(font.names);
  } catch {
    return null;
  }
}

/** The names of a font as one system reads them, each by its language. */
type NamesByLanguage = Readonly<
  Record<string, Readonly<Record<string, string>> | undefined>
>;

/**
 * The family and the style of a font, its typographic names first: as it names them in
 * English for the first system that it names itself for, as a font may name itself for
 * another with no more than its licence; else in whatever language it does, as some of
 * Chinese and Japanese only do. A font without a family has none.
 */
export function namesOf(
  names: Readonly<Record<string, NamesByLanguage | undefined>>,
): FontNames | null {
  const systems = [names.unicode, names.macintosh, names.windows];
  const inEnglish = (name?: Readonly<Record<string, string>>) => name?.en;
  const inAny = (name?: Readonly<Record<string, string>>) =>
    inEnglish(name) ?? Object.values(name ?? {})[0];
  for (const said of [inEnglish, inAny]) {
    for (const system of systems) {
      const family = (
        said(system?.typographicFamily) ?? said(system?.fontFamily)
      )?.trim();
      if (family) {
        const style =
          said(system?.typographicSubfamily) ??
          said(system?.fontSubfamily) ??
          "Regular";
        return { family, style };
      }
    }
  }
  return null;
}

/** The font files below a folder, a few levels deep, as the folders of Linux nest them. */
async function filesIn(folder: string, depth = 3): Promise<string[]> {
  const entries = await readdir(folder, { withFileTypes: true }).catch(
    () => [],
  );
  const found: string[] = [];
  for (const entry of entries) {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory() && depth > 0) {
      found.push(...(await filesIn(full, depth - 1)));
    } else if (entry.isFile() && FONT_FILE.test(entry.name)) {
      found.push(full);
    }
  }
  return found;
}

/**
 * The name of a style of a family as Promptline lists it: the family alone for its
 * regular style, else with its style, such as "Arial Bold Italic".
 */
export function faceName(names: FontNames): string {
  return names.style === "Regular"
    ? names.family
    : `${names.family} ${names.style}`;
}

/** The names of a font of a file, and its place in it, where the file is a collection. */
export interface FileFont extends FontNames {
  readonly face?: number;
}

/**
 * What is known of a font file since it was last read: its size and its time of
 * change, which say whether it changed since, and its fonts; none for a file that is
 * no font that Promptline reads, or a larger one than it takes.
 */
export interface KnownFont {
  readonly size: number;
  readonly mtime: number;
  readonly fonts: readonly FileFont[];
}

/** The fonts of the folders, and what is known of each of their files now. */
export interface ScannedFonts {
  readonly fonts: SystemFont[];
  readonly known: ReadonlyMap<string, KnownFont>;
}

/** The pause after each file read, so that the app answers while it reads them all. */
const nextTurn = () => new Promise<void>((done) => setImmediate(done));

/** The fonts of a file: the one that it is, or each of a collection, one at a time. */
async function fontsIn(
  bytes: Uint8Array,
  pause: () => Promise<void>,
): Promise<FileFont[]> {
  const count = facesOf(bytes);
  if (count === 0) {
    const names = bytes.length > MAX_SYSTEM_FONT ? null : fontNames(bytes);
    return names ? [names] : [];
  }
  const fonts: FileFont[] = [];
  for (let face = 0; face < count; face += 1) {
    const font = faceOf(bytes, face, MAX_SYSTEM_FONT);
    const names = font && fontNames(font);
    if (names) {
      fonts.push({ ...names, face });
    }
    await pause();
  }
  return fonts;
}

/**
 * The styles of the fonts in the folders, each once by its name, such as "Arial" and
 * "Arial Bold", with the file of the first that has it, sorted by name; and what is
 * known of each file now. A file whose size and time of change are known takes its
 * names from what is known; every other is read, a file at a time. A file that goes
 * between the listing and its look is left out, and one that can't be read now is
 * read again at the next look.
 */
export async function scanFonts(
  folders: readonly string[],
  known: ReadonlyMap<string, KnownFont> = new Map(),
  pause: () => Promise<void> = nextTurn,
  read: (file: string) => Promise<Uint8Array | null> = readOrNull,
): Promise<ScannedFonts> {
  const families = new Map<string, SystemFont>();
  const now = new Map<string, KnownFont>();
  for (const folder of folders) {
    for (const file of await filesIn(folder)) {
      const look = await stat(file).catch(() => null);
      if (!look) {
        continue;
      }
      const { size, mtimeMs: mtime } = look;
      const before = known.get(file);
      let fonts: KnownFont["fonts"];
      if (before?.size === size && before.mtime === mtime) {
        fonts = before.fonts;
      } else if (size > MAX_FONT_FILE) {
        fonts = [];
      } else {
        const bytes = await read(file);
        await pause();
        if (!bytes) {
          continue;
        }
        fonts = await fontsIn(bytes, pause);
      }
      now.set(file, { size, mtime, fonts });
      for (const font of fonts) {
        const name = faceName(font);
        if (!families.has(name)) {
          families.set(name, { ...font, family: name, file });
        }
      }
    }
  }
  return {
    fonts: [...families.keys()]
      .sort()
      .map((family) => families.get(family) as SystemFont),
    known: now,
  };
}

/**
 * The styles of the fonts in the folders, each once by its name, such as "Arial" and
 * "Arial Bold", with the file of the first that has it, sorted by name: every file
 * read, a file at a time.
 */
export async function systemFonts(
  folders: readonly string[],
  pause: () => Promise<void> = nextTurn,
): Promise<SystemFont[]> {
  return (await scanFonts(folders, new Map(), pause)).fonts;
}

/** The version of the cache of the fonts, raised where what it keeps changes, so that an older one is read anew. */
export const FONT_CACHE_VERSION = 2;

/** A font of a file as a cache keeps it, or null for anything else. */
function fileFont(raw: unknown): FileFont | null {
  const { family, style, face } = (raw ?? {}) as Record<string, unknown>;
  return typeof family === "string" &&
    typeof style === "string" &&
    (face === undefined || Number.isInteger(face))
    ? { family, style, ...(face === undefined ? {} : { face: face as number }) }
    : null;
}

/**
 * What a cache of the fonts says of their files, by their paths: nothing where it is
 * of another version or no cache, and an entry that isn't one left out.
 */
export function knownFonts(cache: unknown): Map<string, KnownFont> {
  const known = new Map<string, KnownFont>();
  const { version, files } = (cache ?? {}) as Record<string, unknown>;
  if (version !== FONT_CACHE_VERSION || typeof files !== "object") {
    return known;
  }
  for (const [file, entry] of Object.entries(files ?? {})) {
    const { size, mtime, fonts } = (entry ?? {}) as Record<string, unknown>;
    const read = Array.isArray(fonts) ? fonts.map(fileFont) : [null];
    if (
      typeof size === "number" &&
      typeof mtime === "number" &&
      read.every((font) => font !== null)
    ) {
      known.set(file, { size, mtime, fonts: read });
    }
  }
  return known;
}

/** The cache of the fonts as its file keeps it, in JSON. */
export function fontCacheJson(known: ReadonlyMap<string, KnownFont>): string {
  return JSON.stringify({
    version: FONT_CACHE_VERSION,
    files: Object.fromEntries(known),
  });
}

/** What the cache file of the fonts says; nothing where there is none or it can't be read. */
async function readFontCache(
  file: string | null,
): Promise<Map<string, KnownFont>> {
  const text = file ? await readFile(file, "utf8").catch(() => null) : null;
  try {
    return knownFonts(text === null ? null : JSON.parse(text));
  } catch {
    return new Map();
  }
}

/** The bytes of a file, or null where it can't be read. */
function readOrNull(file: string): Promise<Uint8Array | null> {
  return readFile(file).catch(() => null);
}

/**
 * A font file that the user loads, as a data URL that the document keeps, with its
 * family; why not, in the language of the window, where it can't be read, is too large
 * or no font.
 */
export function loadedFont(
  bytes: Uint8Array | null,
  name: string,
  text: Text = textOf("en"),
): { family: string; src: string } | string {
  if (!bytes) {
    return text("fonts.unread", { file: name });
  }
  if (bytes.length > MAX_FONT) {
    return text("fonts.tooLarge", { file: name, most: MAX_FONT / 1024 / 1024 });
  }
  const names = fontNames(bytes);
  if (!names) {
    return text("fonts.noFont", { file: name });
  }
  const kind = /\.otf$/i.test(name)
    ? "font/otf"
    : /\.woff$/i.test(name)
      ? "font/woff"
      : "font/ttf";
  return {
    family: faceName(names),
    src: `data:${kind};base64,${Buffer.from(bytes).toString("base64")}`,
  };
}

/**
 * The fonts of the system for the page and the chat: the families, as a look at the
 * folders finds them at each ask, the names of the files that didn't change from the
 * cache, whose file keeps them between the starts of the app where it is given; and
 * the bytes of a family's file, only of those found, never of a path the page names,
 * looked for again where a family is new since the last look.
 */
export function fontLibrary(
  folders: () => readonly string[],
  cache: string | null = null,
  scan: (
    folders: readonly string[],
    known: ReadonlyMap<string, KnownFont>,
  ) => Promise<ScannedFonts> = scanFonts,
) {
  let known: ReadonlyMap<string, KnownFont> | null = null;
  let found: readonly SystemFont[] | null = null;
  let looking: Promise<readonly SystemFont[]> | null = null;
  // One look at a time, which the asks that come meanwhile share.
  const look = () => {
    looking ??= (async () => {
      const before = known ?? (await readFontCache(cache));
      const scanned = await scan(folders(), before);
      known = scanned.known;
      found = scanned.fonts;
      // The cache written anew only where a file came, changed or went.
      const json = fontCacheJson(scanned.known);
      if (cache && json !== fontCacheJson(before)) {
        await writeFile(cache, json).catch(() => {});
      }
      return scanned.fonts;
    })().finally(() => {
      looking = null;
    });
    return looking;
  };
  const named = (fonts: readonly SystemFont[], family: unknown) =>
    fonts.find((each) => each.family === family);
  return {
    families: async () =>
      (await look()).map(({ family, style }) => ({ family, style })),
    bytes: async (family: unknown): Promise<Uint8Array | null> => {
      const font =
        (found && named(found, family)) ?? named(await look(), family);
      const bytes = font ? await readOrNull(font.file) : null;
      if (!font || !bytes) {
        return null;
      }
      return font.face === undefined
        ? new Uint8Array(bytes)
        : faceOf(new Uint8Array(bytes), font.face, MAX_SYSTEM_FONT);
    },
  };
}
