/**
 * The product pictures of the window and the sheet that a customer approves: the same
 * functions as the tools of the chat, for the sheets of the window that ask for them.
 */
import path from "node:path";
import { workshopOf } from "../../shared/settings.ts";
import type { Workspace } from "../mcp/workspace.ts";
import { paperFile } from "../paper-print.ts";
import type { DrawingPart } from "./drawing.ts";
import type { AppHost } from "./host.ts";
import type { PicturesPart } from "./pictures.ts";
import type { SettingsPart } from "./settings.ts";

export function startProducts(
  { electron, history, work, materials, current }: AppHost,
  { text }: SettingsPart,
  { changed }: DrawingPart,
  { product, offerFile, folders, keptGuideOf }: PicturesPart,
) {
  const { ipcMain } = electron;
  /** The open drawing as the tools take it, with what a picture and a sheet of it need. */
  const products = (): Workspace => {
    const { drawing } = history;
    return {
      history,
      client: "Promptline",
      changed,
      work,
      materials,
      product,
      decodePicture: current.opened.decodePicture,
      offerFile: (bytes, name) => offerFile(bytes, name, drawing),
      quoteRates: () => current.settings,
      guides: { list: () => current.chatGuides(), read: keptGuideOf },
      workshop: () => workshopOf(current.settings),
      printPaper: (html, format) =>
        paperFile(electron, html, format, folders.exports()),
    };
  };
  // A product picture from the sheet of the window or of its 3D view, as render_product
  // makes it, on a card of the chat; and a small one before it, for the sheet alone.
  ipcMain.handle("product-picture", async (_event, asked: unknown) =>
    (await import("../mcp/product-pictures.ts")).productFromWindow(
      products(),
      asked,
      current.locale,
    ),
  );
  ipcMain.handle("product-preview", async (_event, asked: unknown) =>
    (await import("../mcp/product-pictures.ts")).previewFromWindow(
      products(),
      asked,
      current.locale,
    ),
  );
  // The sheet to approve: what its page says, and its file saved where the user chooses.
  ipcMain.handle("approval", async (_event, asked: unknown) =>
    (await import("../approval.ts")).windowApproval(
      products(),
      asked,
      current.locale,
    ),
  );
  ipcMain.handle(
    "approval-save",
    async (_event, asked: unknown, format: unknown) => {
      const saved = await (await import("../approval.ts")).saveApproval(
        electron,
        products(),
        asked,
        format,
        text,
      );
      return saved && "file" in saved
        ? { name: path.basename(saved.file) }
        : saved;
    },
  );
  return { products };
}

/** What the other parts of the app take from this one. */
export type ProductsPart = ReturnType<typeof startProducts>;
