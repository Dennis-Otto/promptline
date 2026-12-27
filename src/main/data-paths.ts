/**
 * The files and folders of the app's data, all of them in one place: each that startApp
 * takes has to be named here, as the compiler asks for it. One that index.ts forgot
 * stayed in memory without a word, and the spending of the month on pictures began at
 * nothing with every start.
 */
import path from "node:path";
import type { AppPaths } from "./app/host.ts";

/** The paths of startApp that lie in the app's data, not in the app itself. */
export type DataPaths = Required<
  Omit<
    AppPaths,
    "renderer" | "preload" | "confirmPreload" | "sample" | "nestWorker"
  >
>;

/** Where each file of the app's data lies in its folder. */
export function dataPaths(data: string): DataPaths {
  const inData = (name: string) => path.join(data, name);
  return {
    settings: inData("settings.json"),
    window: inData("window.json"),
    recent: inData("recent.json"),
    limits: inData("agent-limits.json"),
    pictureSpend: inData("picture-spend.json"),
    written: inData("xtool-files.json"),
    recipes: inData("recipes.json"),
    templates: inData("templates"),
    shelves: inData("shelves"),
    sharing: inData("sharing.json"),
    sharingAside: inData("sharing-aside"),
    drawnNames: inData("drawn-names"),
    models: inData("models"),
    recovery: inData("recovery.promptline"),
    versions: inData("versions"),
    mcpClients: inData("mcp-clients.json"),
    fontCache: inData("font-cache.json"),
    chatFiles: inData("chat-files"),
    phones: inData("phones.json"),
    phoneCertificate: inData("phone-certificate.json"),
    deviceTests: inData("device-tests"),
  };
}
