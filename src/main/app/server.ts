/**
 * The MCP server of the app: what it lends the tools of the agents.
 */

import path from "node:path";
import type { Attachment } from "../../shared/attachments.ts";
import { blankFrom } from "../../shared/blanks/blank-record.ts";
import { logged, saidInChat, userMessages } from "../../shared/chat-log.ts";
import type { Document } from "../../shared/document/model.ts";
import { chosenInChat } from "../../shared/picture-choice.ts";
import {
  BED_VIEW_SETTINGS,
  bedViewOf,
  DEFAULT_SETTINGS,
  MODULE_SETTINGS,
  modulesOf,
  workshopOf,
} from "../../shared/settings.ts";
import { stockFrom } from "../../shared/stock/stock-record.ts";
import { pageView } from "../agent-view.ts";
import { keptDownload } from "../chat-download.ts";
import {
  AGENT_PIXELS,
  compacter,
  fileKey,
  SLIDE_PIXELS,
} from "../chat-pictures.ts";
import { openStep } from "../device-steps.ts";
import { GEOMETRY_TIMEOUT, pageCompare } from "../geometry.ts";
import { iconLibrary } from "../icons.ts";
import { livePause } from "../mcp/live-pause.ts";
import type { Workspace } from "../mcp/workspace.ts";
import { paperFile } from "../paper-print.ts";
import { designFile, type ViewAsk } from "../solidcraft/build.ts";
import { keptView } from "../solidcraft/views.ts";
import { pageStills } from "../stills.ts";
import { readableFiles } from "../webp.ts";
import type { AsksPart } from "./asks.ts";
import type { DepthPart } from "./depth.ts";
import type { DrawingPart } from "./drawing.ts";
import type { AppHost } from "./host.ts";
import type { ModelsPart } from "./models.ts";
import type { NameListsPart } from "./name-lists.ts";
import type { PictureWorkPart } from "./picture-work.ts";
import type { PicturesPart } from "./pictures.ts";
import type { SettingsPart } from "./settings.ts";
import type { StepsPart } from "./steps.ts";
import type { WrapsPart } from "./wraps.ts";

/** The port of the MCP server, unless PROMPTLINE_MCP_PORT names another. */
export const MCP_PORT = DEFAULT_SETTINGS.mcpPort;

export function startServer(
  {
    electron,
    paths,
    history,
    environment,
    laser,
    cutter,
    printer,
    work,
    materials,
    mcp,
    solid,
    atomm,
    web,
    appWindows,
    shelves,
    current,
  }: AppHost,
  { changeSettings }: SettingsPart,
  { changed, showLook, nesting }: DrawingPart,
  {
    clients,
    allowed,
    askGeometry,
    askPicture,
    pageWindow,
    carry,
    convertWebp,
    fonts,
  }: AsksPart,
  {
    attached,
    folders,
    webTrail,
    product,
    pictureJobs,
    shrink,
    intoChat,
    keptGuideOf,
    offerFile,
  }: PicturesPart,
  { templates, generate, styleSmall, nameOf, named }: PictureWorkPart,
  { start: startWrap }: WrapsPart,
  { lists: nameLists }: NameListsPart,
  { depthModel, depthHost, showDepth, upscaleModel, ppi, liveView }: DepthPart,
  { image3d, readText }: ModelsPart,
  { papercraft, stepHost, offsetTest, deviceTests }: StepsPart,
) {
  const { ipcMain } = electron;
  // The modules of the X1 for each kind of work, which the chat chooses too.
  const modules: NonNullable<Workspace["modules"]> = {
    get: () => modulesOf(current.settings),
    set: (changes) => {
      changeSettings(
        Object.fromEntries(
          Object.entries(changes).map(([kind, module]) => [
            MODULE_SETTINGS[kind as keyof typeof MODULE_SETTINGS],
            module,
          ]),
        ),
      );
      return modulesOf(current.settings);
    },
  };
  // A server that can't start leaves the app running, and the chat says why.
  const served = mcp({
    history,
    clients,
    allowed,
    changed,
    // Each change of run_tools shows on the canvas a moment before the next.
    drawn: livePause,
    geometry: askGeometry,
    picture: askPicture,
    // A preview goes to the agent as a smaller JPEG where one is.
    compact: compacter(electron.nativeImage),
    // The view of the window, which the agent reads and sets as the user's clicks do.
    view: pageView(ipcMain, pageWindow),
    // The raster methods side by side, which the window's sheet Compare shows too.
    compare: pageCompare(ipcMain, pageWindow, GEOMETRY_TIMEOUT, carry),
    attachment: attached.read,
    // Atomm's projects, whose downloads become files of the chat as the exports do.
    atomm: {
      ...atomm.host,
      keepFile: (bytes, name) =>
        keptDownload(bytes, name, folders.exports()).file,
    },
    // The pages of the web, by the addresses that the agent was given.
    web: {
      on: () => current.settings.webAccess,
      browser: web,
      trail: webTrail,
      messages: () => userMessages(current.chatLog),
      // A WebP as the PNG or the JPEG that the window makes of it.
      keepFile: async (name, bytes) => {
        const [file] = await readableFiles(
          [{ name, data: bytes }],
          convertWebp,
        );
        const { data, name: kept } = file as Attachment;
        return keptDownload(data, kept, folders.exports()).file;
      },
    },
    // The user's words of an ask out of the ordinary, which an agent gives back.
    said: (words: string) => saidInChat(current.chatLog, words),
    origin: attached.origin,
    // Whether the user chose a picture of a slideshow, which alone the agent places.
    chosen: (file: string) =>
      chosenInChat(
        current.chatLog,
        (each) => path.resolve(each) === path.resolve(file),
      ),
    // The pictures that the tools show the agent, as files of the chat.
    keep: attached.keep,
    // The 3D pictures of render_3d, which the window draws with shadows.
    stills: pageStills(ipcMain, pageWindow),
    // The product pictures of render_product, a GIF made in the thread of the long work.
    product,
    icons: iconLibrary(path.join(paths.renderer, "icons.json")),
    blanks: shelves.open("blanks", blankFrom),
    stock: shelves.open("stock", stockFrom),
    templates,
    materials,
    // Made after the server, as they need the project: read as a tool asks.
    get orders() {
      return current.orders;
    },
    get results() {
      return current.results;
    },
    // Each window and the phone show what a nesting tries, until its step comes.
    progress: showLook,
    nesting,
    papercraft,
    // No pictures where the chat says so.
    generate,
    // A picture all the way round a cup, as the window's sheet makes it.
    startWrap,
    pictureJobs,
    // The names that the pictures of change_name draw, and a word once one is in its design.
    nameOf,
    named,
    // The lists of names, as the sheet of the window has them.
    nameLists,
    // The style reference of the project, small.
    styleSmall,
    // The style and the background that the user chose under the chat.
    pictureDefaults: () => ({
      style: current.settings.pictureStyle,
      clear: current.settings.pictureClear,
      module: current.settings.engraveModule,
    }),
    // The pictures of the chat, small, as the agent sees them.
    preview: (bytes) => shrink(bytes, AGENT_PIXELS),
    depthModel,
    pictureModel: depthHost.pictureModel,
    showDepth,
    upscaleModel,
    image3d,
    readText,
    ppi,
    fonts,
    rates: () => current.settings,
    quoteRates: () => current.settings,
    offerQuote: (html, name) => current.quoteInChat(html, name),
    // The name and the logo of the workshop, and the page of a sheet to approve on paper.
    workshop: () => workshopOf(current.settings),
    printPaper: (html, format) =>
      paperFile(electron, html, format, folders.exports()),
    machines: () => current.settings.machines,
    bedCell: () => current.settings.bedCell,
    // The user's own machines, kept in the settings as the inspector keeps them.
    keepMachines: (machines) => {
      changeSettings({ machines });
      return current.settings.machines;
    },
    // A project made on several devices: each step alone in xTool Studio, the
    // offsets between the devices in the settings, and the parts of their test.
    openStep: (key, anyway) => openStep(stepHost(), key, anyway),
    deviceOffsets: {
      get: () => current.settings.deviceOffsets,
      set: (offsets) => {
        changeSettings({ deviceOffsets: offsets });
      },
    },
    openOffsetTest: offsetTest,
    deviceTests: {
      results: () => deviceTests.state().results,
      photo: (id) => deviceTests.photo(id),
    },
    // What the canvas shows of the bed, as the toggles of the status bar, which the
    // chat turns too.
    bedView: {
      get: () => bedViewOf(current.settings),
      set: (changes) => {
        changeSettings(
          Object.fromEntries(
            Object.entries(changes).map(([part, shown]) => [
              BED_VIEW_SETTINGS[part as keyof typeof BED_VIEW_SETTINGS],
              shown,
            ]),
          ),
        );
        return bedViewOf(current.settings);
      },
    },
    modules,
    // The design in 3D in SolidCraft's window, saved beside the project.
    ...(solid
      ? {
          solidcraft: {
            // Saved first, so that the model takes the name that the user gave it.
            build: async (document: Document) => {
              const file = designFile(await current.savedFirst());
              return solid.build(document, {
                name: current.opened.name,
                file,
                library: materials.list(),
              });
            },
            readBack: (document: Document) =>
              solid.readBack(document, {
                file: designFile(current.opened.file),
                library: materials.list(),
              }),
            // What SolidCraft does now, which the chat's calls don't wait behind.
            busy: () => solid.busy(),
            idle: () => solid.idle(),
            // A view of the model in the chat of each window and of the phone: kept
            // as a file, by its key, with a small preview, as a slideshow's pictures.
            view: async (document: Document, ask: ViewAsk, title: string) => {
              const { drawing } = history;
              const design = designFile(await current.savedFirst());
              const shown = await solid.view(
                document,
                {
                  name: current.opened.name,
                  file: design,
                  library: materials.list(),
                },
                ask,
              );
              const { file, still } = keptView(shown.view, folders.views());
              attached.add(file);
              attached.add(still);
              const small = shrink(shown.view.still, SLIDE_PIXELS);
              const picture = {
                path: file,
                key: fileKey(shown.view.bytes),
                ...(small
                  ? {
                      thumb: `data:image/jpeg;base64,${Buffer.from(small).toString("base64")}`,
                    }
                  : {}),
              };
              const type =
                shown.view.kind === "picture" ? "image/jpeg" : "image/gif";
              // Into the chat of the drawing that it shows, wherever the user is by now.
              intoChat(
                drawing,
                (chat) =>
                  logged(chat, { type: "views", title, pictures: [picture] }),
                {
                  type: "views",
                  title,
                  pictures: [
                    {
                      ...picture,
                      url: `data:${type};base64,${Buffer.from(shown.view.bytes).toString("base64")}`,
                    },
                  ],
                },
              );
              return { ...shown, file, still };
            },
          },
        }
      : {}),
    // The drawing of a picture saved where the user chooses, as the selection is.
    saveSvg: (ids) => current.opened.export(ids),
    // A plate into xTool Studio, and a file for each, as the menu File does.
    openInXtool: (plate, ids, print, anyway) =>
      current.opened.openInXtool(plate, ids, print, anyway),
    // The pixels of a picture for the masks of the print passes of the O1.
    decodePicture: (src) => current.opened.decodePicture(src),
    shownPlate: () => current.opened.plate,
    // The project saved as the menu File saves it, the dialog first where it asks.
    saveProject: async (as) => ({
      saved: await current.opened.run(as ? "save-as" : "save"),
      file: current.opened.file,
    }),
    // A plate that the agent shows, as the user's click on it does: each window
    // glides to it and marks it, and the phone follows by its extras.
    showPlate: (at) => {
      current.opened.plate = at;
      for (const window of appWindows()) {
        window.webContents.send("plate-shown", current.opened.plate);
      }
    },
    saveXtool: async (anyway) => {
      const files = await current.opened.saveXtool(anyway);
      if (files) {
        electron.shell.showItemInFolder(files[0] as string);
      }
      return files ? files.length : null;
    },
    // The crystal in 3D in each window, which the user turns, from a view.
    showCrystal: (view) => {
      for (const window of appWindows()) {
        window.webContents.send("crystal-shown", view);
      }
    },
    // The 3D model in the chat of each window and of the phone, which the user turns.
    offerModel: (title) => {
      const event = { type: "model", title } as const;
      intoChat(history.drawing, (chat) => logged(chat, event), event);
    },
    // Where the user's task stands, in the chat of each window and of the phone, which
    // the agent that goes on after a limit of the plan reads.
    noteProgress: (progress) => {
      const event = { type: "progress", ...progress } as const;
      intoChat(history.drawing, (chat) => logged(chat, event), event);
      current.phones?.update();
    },
    offerGuide: (html, name, kept) => current.guideInChat(html, name, kept),
    // The guides of the chat for edit_assembly_guide, read as the chat's files are.
    guides: {
      list: () => current.chatGuides(),
      read: (file) => keptGuideOf(file),
    },
    // A file that the agent exported, on a card of the chat as the guide is.
    offerFile,
    laser,
    // The agent's photo with its thickness asks the user as the window's does.
    confirmMove: (move) => current.mayMove(move),
    // What an agent deletes for good, on every computer that shares the library.
    confirmDelete: (what) => current.dialogs.mayDelete(what),
    // A scan that the agent started shows its steps in each window, as the window's.
    scanProgress: (device, progress) => {
      for (const window of appWindows()) {
        window.webContents.send("scan-progress", device, progress);
      }
    },
    // The chat's live view, on the phones too where it asks: each page of a phone
    // that is open hears it and shows the live view, or stops it.
    liveView: liveView
      ? async (request) => {
          if (request.phone) {
            current.phoneAsked = {
              n: current.phoneAsked.n + 1,
              on: request.on,
              camera: request.camera,
            };
          }
          const status = await liveView.show(request);
          return request.phone
            ? { ...status, phones: current.phone.status(false).connected }
            : status;
        }
      : undefined,
    cutter,
    printer,
    work,
    port: Number(environment.PROMPTLINE_MCP_PORT) || current.settings.mcpPort,
  }).catch((error: Error) => {
    console.warn("The MCP server didn't start:", error);
    return error;
  });
  // The settings list the allowed clients, allow a new one and show its token this
  // once with the command for Claude Code, and take one back.
  const servedUrl = async () => {
    const running = await served;
    return running instanceof Error ? null : running.url;
  };
  return { served, servedUrl, modules };
}

/** What the other parts of the app take from this one. */
export type ServerPart = ReturnType<typeof startServer>;
