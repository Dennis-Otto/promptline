/**
 * The fonts of the system, which texts can take besides Inter: the font files in the
 * folders of the system and of the user, each family once, read once when the list is
 * first asked for, a file at a time so that the app keeps answering. And a font file
 * that the user loads, checked before the document keeps it.
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import opentype from "opentype.js";

/** A family of the fonts of the system, and the file of its regular style. */
export interface SystemFont {
  readonly family: string;
  readonly style: string;
  readonly file: string;
}

/** The kinds of font files that Promptline reads; collections stay out. */
const FONT_FILE = /\.(ttf|otf|woff)$/i;

/** The largest font file that Promptline takes, so that a document stays light. */
export const MAX_FONT = 10 * 1024 * 1024;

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
export function fontNames(
  bytes: Uint8Array,
): { family: string; style: string } | null {
  try {
    const font = opentype.parse(
      bytes.buffer.slice(
        bytes.byteOffset,
        bytes.byteOffset + bytes.byteLength,
      ) as ArrayBuffer,
      { lowMemory: true },
    );
    return namesOf(font);
  } catch {
    return null;
  }
}

/**
 * The family and the style of a font as it names them in English, its typographic
 * names first; a font without a family has none.
 */
export function namesOf(font: {
  getEnglishName(name: string): string | undefined;
}): { family: string; style: string } | null {
  const family =
    font.getEnglishName("typographicFamily") ??
    font.getEnglishName("fontFamily");
  const style =
    font.getEnglishName("typographicSubfamily") ??
    font.getEnglishName("fontSubfamily") ??
    "Regular";
  return family?.trim() ? { family: family.trim(), style } : null;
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
export function faceName(names: { family: string; style: string }): string {
  return names.style === "Regular"
    ? names.family
    : `${names.family} ${names.style}`;
}

/**
 * The styles of the fonts in the folders, each once by its name, such as "Arial" and
 * "Arial Bold", with the file of the first that has it, sorted by name.
 */
export async function systemFonts(
  folders: readonly string[],
  pause: () => Promise<void> = () => new Promise((done) => setImmediate(done)),
): Promise<SystemFont[]> {
  const families = new Map<string, SystemFont>();
  for (const folder of folders) {
    for (const file of await filesIn(folder)) {
      const bytes = await readOrNull(file);
      const names = bytes && bytes.length <= MAX_FONT ? fontNames(bytes) : null;
      const name = names ? faceName(names) : null;
      if (names && name && !families.has(name)) {
        families.set(name, { family: name, style: names.style, file });
      }
      // A file at a time, so that the app answers while it reads them all.
      await pause();
    }
  }
  return [...families.keys()]
    .sort()
    .map((family) => families.get(family) as SystemFont);
}

/** The bytes of a file, or null where it can't be read. */
function readOrNull(file: string): Promise<Buffer | null> {
  return readFile(file).catch(() => null);
}

/**
 * A font file that the user loads, as a data URL that the document keeps, with its
 * family; why not where it is too large or no font.
 */
export function loadedFont(
  bytes: Uint8Array,
  name: string,
): { family: string; src: string } | string {
  if (bytes.length > MAX_FONT) {
    return `${name} is larger than ${MAX_FONT / 1024 / 1024} MB.`;
  }
  const names = fontNames(bytes);
  if (!names) {
    return `${name} is no font that Promptline reads: TrueType, OpenType or WOFF.`;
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
 * The fonts of the system for the page: the families, read once at the first ask,
 * and the bytes of a family's file, only of those found, never of a path the page names.
 */
export function fontLibrary(
  folders: () => readonly string[],
  read: (folders: readonly string[]) => Promise<SystemFont[]> = systemFonts,
) {
  let found: Promise<SystemFont[]> | null = null;
  const all = () => {
    found ??= read(folders());
    return found;
  };
  return {
    families: async () =>
      (await all()).map(({ family, style }) => ({ family, style })),
    bytes: async (family: unknown): Promise<Uint8Array | null> => {
      const font = (await all()).find((each) => each.family === family);
      const bytes = font ? await readOrNull(font.file) : null;
      return bytes ? new Uint8Array(bytes) : null;
    },
  };
}
