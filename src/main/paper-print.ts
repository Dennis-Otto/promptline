/**
 * A page of HTML on paper: loaded by a hidden window that runs no script, from a file of
 * its own, which goes again after; printed as a PDF, or taken as a picture of the page
 * for a messenger. The assembly guide, the quote and the sheet to approve are made so.
 */
import { randomUUID } from "node:crypto";
import { rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type * as Electron from "electron";
import { type Text, textOf } from "../shared/i18n.ts";
import type { ElectronApi } from "./app/host.ts";
import { failureWords } from "./failure-words.ts";
import { writeWhole } from "./write-whole.ts";

/** What printing a page needs of Electron. */
export type PaperElectron = Pick<ElectronApi, "BrowserWindow">;

/** The files of a paper: a PDF to print, or a picture of the page. */
export const PAPER_FORMATS = ["pdf", "png", "jpeg"] as const;
export type PaperFormat = (typeof PAPER_FORMATS)[number];

/** How a page is printed on A4, as its style says. */
export const PAPER = {
  pageSize: "A4",
  printBackground: true,
  preferCSSPageSize: true,
} as const;

/** The size of A4 in the pixels of a page, 96 an inch. */
const A4 = { width: 794, height: 1123 } as const;

/** How many pixels of a picture show one of the page, so that small print reads on a phone. */
const SHARP = 2;

/**
 * Loads a page of HTML into a hidden window, for `use` of it, and closes it after. A page
 * whose picture is taken is drawn `offscreen`, into memory: that of a hidden window often
 * never comes, or repeats the part that the window would show all over the page.
 */
export async function onPaper<T>(
  electron: PaperElectron,
  html: string,
  use: (page: Electron.WebContents) => Promise<T>,
  folder = tmpdir(),
  offscreen = false,
): Promise<T> {
  const file = path.join(folder, `promptline-page-${randomUUID()}.html`);
  writeFileSync(file, html, { mode: 0o600 });
  const window = new electron.BrowserWindow({
    show: false,
    webPreferences: {
      javascript: false,
      sandbox: true,
      contextIsolation: true,
      offscreen,
    },
  });
  try {
    await window.loadFile(file);
    return await use(window.webContents);
  } finally {
    window.destroy();
    rmSync(file, { force: true });
  }
}

/**
 * A picture of a page as wide as A4 and as high as it is, by the tools of the browser
 * for its developers, which take it in the same pixels on every screen, whatever its
 * scale: the picture of a window would come out as large as the user's display makes it.
 */
async function pagePicture(
  page: Electron.WebContents,
  format: "png" | "jpeg",
): Promise<Uint8Array> {
  const { debugger: tools } = page;
  tools.attach("1.3");
  try {
    await tools.sendCommand("Emulation.setDeviceMetricsOverride", {
      ...A4,
      deviceScaleFactor: SHARP,
      mobile: false,
    });
    const { cssContentSize } = (await tools.sendCommand(
      "Page.getLayoutMetrics",
    )) as { readonly cssContentSize: { readonly height: number } };
    const { data } = (await tools.sendCommand("Page.captureScreenshot", {
      format,
      ...(format === "jpeg" ? { quality: 92 } : {}),
      captureBeyondViewport: true,
      clip: {
        x: 0,
        y: 0,
        width: A4.width,
        height: Math.max(A4.height, Math.ceil(cssContentSize.height)),
        scale: 1,
      },
    })) as { readonly data: string };
    return new Uint8Array(Buffer.from(data, "base64"));
  } finally {
    tools.detach();
  }
}

/** A page of HTML as a file of a format. */
export function paperFile(
  electron: PaperElectron,
  html: string,
  format: PaperFormat,
  folder?: string,
): Promise<Uint8Array> {
  return onPaper(
    electron,
    html,
    async (page) =>
      format === "pdf"
        ? new Uint8Array(await page.printToPDF(PAPER))
        : pagePicture(page, format),
    folder,
    format !== "pdf",
  );
}

/** A paper saved, by the path of its file, or why it wasn't. */
export type PaperSaved =
  { readonly file: string } | { readonly problem: string };

/**
 * A paper saved where the user chooses, with the name given: the file, or why it
 * couldn't be written, such as over one that a viewer still has open; null where the
 * user cancelled, for whom it isn't even made.
 */
export async function savePaper(
  electron: Pick<ElectronApi, "dialog">,
  name: string,
  make: () => Promise<Uint8Array>,
  text: Text = textOf("en"),
): Promise<PaperSaved | null> {
  const ending = path.extname(name).slice(1);
  const chosen = await electron.dialog.showSaveDialog({
    defaultPath: name,
    filters: [{ name: ending.toUpperCase(), extensions: [ending] }],
  });
  if (chosen.canceled || !chosen.filePath) {
    return null;
  }
  const bytes = await make();
  try {
    await writeWhole(chosen.filePath, bytes);
  } catch (error) {
    return { problem: failureWords(error, text) };
  }
  return { file: chosen.filePath };
}
