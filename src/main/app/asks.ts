/**
 * Who may ask the app by MCP, each with a token, and what the app itself asks of its page:
 * the picture of the drawing, its geometry, and a WebP as a PNG.
 */

import { randomUUID } from "node:crypto";
import { homedir } from "node:os";
import type { Document } from "../../shared/document/model.ts";
import { fontFolders, fontLibrary } from "../fonts.ts";
import {
  GEOMETRY_LONGEST,
  GEOMETRY_TIMEOUT,
  PICTURE_TIMEOUT,
  pageGeometry,
  pagePicture,
  SHARPEN_TIMEOUT,
} from "../geometry.ts";
import { AllowedClients } from "../mcp/clients.ts";
import { photoTrimmer, trimmedPictures } from "../picture-photo.ts";
import { pageWebp } from "../webp.ts";
import type { DrawingPart } from "./drawing.ts";
import type { AppHost } from "./host.ts";

/**
 * The client that a developer names with PROMPTLINE_MCP_TOKEN, which may call the MCP
 * server besides those that the user allows in the settings.
 */
export function mcpClients(
  environment: NodeJS.ProcessEnv,
): Map<string, string> {
  const token = environment.PROMPTLINE_MCP_TOKEN;
  return new Map(
    token && token.length >= 16 ? [[token, "Development client"]] : [],
  );
}

export function startAsks(
  { electron, paths, platform, environment, appWindow, current }: AppHost,
  { feed }: DrawingPart,
) {
  const { ipcMain } = electron;
  // The chat's agent gets a token of its own, which no other client knows.
  const clients = mcpClients(environment);
  const chatToken = randomUUID();
  clients.set(chatToken, "Claude Code");
  // Codex, when it is the agent of the chat, has a token of its own.
  const codexToken = randomUUID();
  clients.set(codexToken, "Codex");
  // The clients that the user allows in the settings, each with a token of its own.
  const allowed = new AllowedClients(paths.mcpClients ?? null);
  // The fonts of the system, for the page and for the chat: their names kept between
  // the starts of the app, and only the files that came or changed read at an ask.
  const fonts = fontLibrary(
    () => fontFolders(platform, environment, homedir()),
    paths.fontCache ?? null,
  );
  // The window that answers what only it computes.
  const pageWindow = appWindow;
  // The document of each request goes to the window as a patch on the last one of the
  // tab that the window got, not whole with all its pictures: 29 MB at M for each
  // picture of the agent.
  const carry = (document: Document) =>
    feed.carried(pageWindow()?.webContents, document, current.tabs?.active);
  // The picture of the artboard that the window draws, for the chat and the export,
  // sent with no more of the photo of the bed than it shows.
  const askPicture = trimmedPictures(
    pagePicture(ipcMain, pageWindow, PICTURE_TIMEOUT, carry),
    photoTrimmer(electron.nativeImage),
  );
  // The geometry that only the window computes, for the chat and for the export.
  const askGeometry = pageGeometry(
    ipcMain,
    pageWindow,
    GEOMETRY_TIMEOUT,
    GEOMETRY_LONGEST,
    SHARPEN_TIMEOUT,
    carry,
  );
  // A WebP that comes in as the PNG or the JPEG that the window makes of it, as the
  // document keeps those and nativeImage reads no WebP.
  const convertWebp = pageWebp(ipcMain, pageWindow);
  return {
    clients,
    chatToken,
    codexToken,
    allowed,
    fonts,
    pageWindow,
    carry,
    askPicture,
    askGeometry,
    convertWebp,
  };
}

/** What the other parts of the app take from this one. */
export type AsksPart = ReturnType<typeof startAsks>;
