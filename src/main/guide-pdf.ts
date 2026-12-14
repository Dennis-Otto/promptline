/**
 * An assembly guide as a PDF: its page printed by a hidden window without scripts, on
 * A4 with the page numbers at the foot, and kept in a folder of its own, which the
 * chat offers to download; beside it what the guide is made of, its steps and its
 * pictures, which the phone shows step by step and an edit makes anew. docs/mcp.md
 */
import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  type GuideSource,
  guideHtml,
  guideOf,
  guideSourceFrom,
} from "../shared/assembly-guide.ts";
import { textOf } from "../shared/i18n.ts";
import type { ElectronApi } from "./app.ts";

/** What printing and saving a guide needs of Electron. */
export type GuideElectron = Pick<ElectronApi, "BrowserWindow">;

/** The foot of each page: its number of all, small and grey. */
export const GUIDE_FOOTER =
  '<div style="width:100%;padding:0 14mm;font:7.5pt Segoe UI,Arial,sans-serif;color:#8a8a92;text-align:right"><span class="pageNumber"></span> / <span class="totalPages"></span></div>';

/** The file beside the PDF of a guide that holds what it is made of. */
export const GUIDE_SOURCE = "guide.json";

/** The folder beside the PDF of a guide that holds its pictures. */
export const GUIDE_PICTURES = "pictures";

/** A guide with its pictures by their names, as Promptline keeps it beside its PDF. */
export interface KeptGuide {
  readonly source: GuideSource;
  readonly pictures: ReadonlyMap<string, Uint8Array>;
}

/** The name of a picture of a guide by its bytes and its kind: the same picture, the same name. */
export function guidePictureName(
  bytes: Uint8Array,
  type: "png" | "jpeg",
): string {
  const key = createHash("sha256").update(bytes).digest("hex").slice(0, 24);
  return `${key}.${type === "png" ? "png" : "jpg"}`;
}

/** A picture of a guide as a data URL, by its name. */
export function guidePictureUrl(name: string, bytes: Uint8Array): string {
  return `data:image/${name.endsWith(".png") ? "png" : "jpeg"};base64,${Buffer.from(bytes).toString("base64")}`;
}

/** The page of a kept guide, its pictures in it, in the language of the guide. */
export function guidePage(kept: KeptGuide): string {
  return guideHtml(
    guideOf(kept.source, (name) =>
      guidePictureUrl(name, kept.pictures.get(name) ?? new Uint8Array()),
    ),
    textOf(kept.source.language),
  );
}

/**
 * The page of a guide printed as a PDF, in a hidden window that runs no script, from
 * a file of its own, which goes again after.
 */
export async function guidePdf(
  electron: GuideElectron,
  html: string,
  folder = tmpdir(),
): Promise<Uint8Array> {
  const file = path.join(folder, `promptline-guide-${randomUUID()}.html`);
  writeFileSync(file, html, { mode: 0o600 });
  const window = new electron.BrowserWindow({
    show: false,
    webPreferences: {
      javascript: false,
      sandbox: true,
      contextIsolation: true,
    },
  });
  try {
    await window.loadFile(file);
    return new Uint8Array(
      await window.webContents.printToPDF({
        pageSize: "A4",
        printBackground: true,
        preferCSSPageSize: true,
        displayHeaderFooter: true,
        headerTemplate: "<span></span>",
        footerTemplate: GUIDE_FOOTER,
      }),
    );
  } finally {
    window.destroy();
    rmSync(file, { force: true });
  }
}

/**
 * The page of a guide as a PDF in a folder of its own, under its name, which the chat
 * offers to download: its file, its size in bytes, and the other files that it wrote,
 * what the guide is made of and its pictures, where `kept` gives them.
 */
export async function keptGuide(
  electron: GuideElectron,
  html: string,
  name: string,
  folder = tmpdir(),
  kept?: KeptGuide,
): Promise<{
  readonly file: string;
  readonly size: number;
  readonly files: readonly string[];
}> {
  const bytes = await guidePdf(electron, html, folder);
  const own = mkdtempSync(path.join(folder, "promptline-guide-"));
  const file = path.join(own, name);
  writeFileSync(file, bytes, { mode: 0o600 });
  if (!kept) {
    return { file, size: bytes.length, files: [] };
  }
  const pictures = path.join(own, GUIDE_PICTURES);
  mkdirSync(pictures, { mode: 0o700 });
  const files = [...kept.pictures].map(([picture, data]) => {
    const written = path.join(pictures, picture);
    writeFileSync(written, data, { mode: 0o600 });
    return written;
  });
  const source = path.join(own, GUIDE_SOURCE);
  writeFileSync(source, JSON.stringify(kept.source), { mode: 0o600 });
  return { file, size: bytes.length, files: [source, ...files] };
}

/** A guide kept beside its PDF, with its pictures by their names, read as `read` reads a file. */
export interface ReadGuide {
  readonly source: GuideSource;
  /** The bytes of a picture of the guide by its name; null where it has none such. */
  picture(name: string): Uint8Array | null;
}

/**
 * The guide kept beside a PDF, as `read` reads its files, which throws for one that
 * it may not read or that is gone; null where the PDF has none, or a wrong one.
 */
export function readKeptGuide(
  file: string,
  read: (file: string) => Uint8Array,
): ReadGuide | null {
  const own = path.dirname(file);
  let source: GuideSource | null;
  try {
    source = guideSourceFrom(
      JSON.parse(
        Buffer.from(read(path.join(own, GUIDE_SOURCE))).toString("utf8"),
      ),
    );
  } catch {
    return null;
  }
  if (!source) {
    return null;
  }
  const names = new Set([
    ...(source.cover === null ? [] : [source.cover]),
    ...source.steps.flatMap((step) => step.pictures),
  ]);
  return {
    source,
    picture: (name) => {
      if (!names.has(name)) {
        return null;
      }
      try {
        return read(path.join(own, GUIDE_PICTURES, name));
      } catch {
        return null;
      }
    },
  };
}
