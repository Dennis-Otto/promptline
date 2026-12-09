/**
 * An assembly guide as a PDF: its page printed by a hidden window without scripts, on
 * A4 with the page numbers at the foot, and kept in a folder of its own, which the
 * chat offers to download. docs/mcp.md
 */
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { ElectronApi } from "./app.ts";

/** What printing and saving a guide needs of Electron. */
export type GuideElectron = Pick<ElectronApi, "BrowserWindow">;

/** The foot of each page: its number of all, small and grey. */
export const GUIDE_FOOTER =
  '<div style="width:100%;padding:0 14mm;font:7.5pt Segoe UI,Arial,sans-serif;color:#8a8a92;text-align:right"><span class="pageNumber"></span> / <span class="totalPages"></span></div>';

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
 * offers to download: its file and its size in bytes.
 */
export async function keptGuide(
  electron: GuideElectron,
  html: string,
  name: string,
  folder = tmpdir(),
): Promise<{ readonly file: string; readonly size: number }> {
  const bytes = await guidePdf(electron, html, folder);
  const own = mkdtempSync(path.join(folder, "promptline-guide-"));
  const file = path.join(own, name);
  writeFileSync(file, bytes, { mode: 0o600 });
  return { file, size: bytes.length };
}
