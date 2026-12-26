/**
 * Promptline Lite, the page of the phone: what it sees and what it may do, and the messages
 * that a phone gets once an answer is there.
 */

import { readFileSync } from "node:fs";
import path from "node:path";
import { leanDocument } from "../../shared/document/check.ts";
import {
  lookDpi,
  type NotifyStatus,
  PHONE_PORT,
  turnNote,
} from "../../shared/phone.ts";
import { slideOf } from "../../shared/picture-choice.ts";
import { solidModel } from "../../shared/solid/model.ts";
import { phoneShrinker } from "../phone/canvas-pictures.ts";
import { phoneCertificate } from "../phone/certificate.ts";
import { PhoneControl } from "../phone/control.ts";
import { phoneLiveState } from "../phone/live.ts";
import { homeAssistantOf, pushNote } from "../phone/notify.ts";
import { PairedPhones } from "../phone/phones.ts";
import { photoOf } from "../phone/server.ts";
import type { AsksPart } from "./asks.ts";
import type { ChatLogPart } from "./chat-log.ts";
import type { DepthPart } from "./depth.ts";
import type { DevicesPart } from "./devices.ts";
import type { DrawingPart } from "./drawing.ts";
import type { HistoryPart } from "./history.ts";
import type { AppHost } from "./host.ts";
import type { PictureWorkPart } from "./picture-work.ts";
import type { PicturesPart } from "./pictures.ts";
import type { SettingsPart } from "./settings.ts";
import type { StepsPart } from "./steps.ts";
import type { TurnPart } from "./turn.ts";

export function startPhone(
  {
    electron,
    paths,
    history,
    environment,
    laser,
    keys,
    work,
    materials,
    live,
    appWindow,
    current,
  }: AppHost,
  { changeSettings, text }: SettingsPart,
  { changed }: DrawingPart,
  { askPicture }: AsksPart,
  { shownPictures, attached, keptGuideOf, jobsHere, pictureJobs }: PicturesPart,
  { changeStyle, changeRegion }: PictureWorkPart,
  { phoneLive }: DepthPart,
  { deviceTests }: StepsPart,
  { undoAnswer, userChanges }: ChatLogPart,
  { stopTurn }: TurnPart,
  { deviceWork, phoneLaser }: DevicesPart,
  { step, shortcuts, askRun, toWindows }: HistoryPart,
) {
  const { ipcMain, BrowserWindow } = electron;
  const paired = new PairedPhones(paths.phones ?? null);
  const phone = new PhoneControl(
    paired,
    {
      // Every network of the computer, unless a test keeps it to this one.
      host: environment.PROMPTLINE_PHONE_HOST || "0.0.0.0",
      port: Number(environment.PROMPTLINE_PHONE_PORT || PHONE_PORT),
      certificate: (addresses) =>
        phoneCertificate(paths.phoneCertificate ?? null, addresses),
      asset: (name) => {
        try {
          return readFileSync(path.join(paths.renderer, "phone", name));
        } catch {
          return null;
        }
      },
      // While a nesting searches, the drawing as the way that it tries lays it.
      document: () => current.looking ?? history.document,
      // The photo of the bed as the toggle of the window's status bar shows it.
      photoShown: () => current.settings.bedPhotoShown,
      chat: () => ({
        log: current.chatLog,
        working: current.turn !== null,
        waiting: current.waiting,
        epoch: current.chatEpoch,
        writing: current.writing,
      }),
      locale: () => current.locale,
      photo: (key) => photoOf(history.document, key),
      // The pictures of the canvas and the photo of the bed, small for the phone.
      shrink: phoneShrinker(electron.nativeImage),
      picture: (key, small) => shownPictures.get(key, current.chatLog, small),
      // A file that the chat offers, such as a guide as a PDF, as the window reads it.
      file: (file) => {
        try {
          return attached.read(file);
        } catch {
          return null;
        }
      },
      // An assembly guide of the chat, which the phone shows step by step.
      guide: (file) => keptGuideOf(file),
      prompt: (prompt, files, objects) => {
        const contents = appWindow()?.webContents;
        // Without a page that hears it, as where macOS runs the app on without a
        // window, the message went nowhere, and the phone took it for sent.
        if (!contents || contents.isLoading() || contents.isCrashed()) {
          return false;
        }
        contents.send("phone-prompt", { prompt, files, objects });
        return true;
      },
      stop: stopTurn,
      undo: () => step("undo"),
      redo: () => step("redo"),
      live: phoneLive ?? undefined,
      extras: () => ({
        turn: current.openTurn,
        turns: history.turns(),
        laser: laser?.status().paired ?? false,
        live: live ? phoneLiveState(live, current.phoneAsked) : null,
        tabs: (({ active, tabs }) => ({ active, list: tabs }))(
          current.tabbed.list(),
        ),
        shortcuts: shortcuts.get(),
        plate: current.opened.plate,
        ...(() => {
          // The step of the test of the devices, to read beside the machine.
          const test = deviceTests.step();
          return test ? { test } : {};
        })(),
        ...(() => {
          const jobs = jobsHere();
          return jobs.length > 0 ? { jobs } : {};
        })(),
        pictures: {
          style: current.settings.pictureStyle,
          clear: current.settings.pictureClear,
          reference: history.document.styleReference
            ? {
                src: history.document.styleReference.src,
                on: history.document.styleReference.off !== true,
              }
            : null,
        },
      }),
      act: async (action) => {
        // The answer to the step of the test of the devices, for the step it shows.
        if (action.type === "device-test") {
          const { answer, note } = action;
          const step = deviceTests.step();
          if (step?.test !== action.test || step.at !== action.at) {
            return { ok: false };
          }
          deviceTests.act({ do: "answer", answer, note });
          return { ok: true };
        }
        // A job of pictures cancelled on the phone, as its button in the window does.
        if (action.type === "cancel-pictures") {
          return { ok: pictureJobs.cancel(action.id) };
        }
        // The style and the background of new pictures, chosen on the phone.
        if (action.type === "picture-style") {
          changeSettings({
            pictureStyle: action.style,
            pictureClear: action.clear,
          });
          return { ok: true };
        }
        if (action.type === "style-reference") {
          if ("key" in action) {
            const slide = slideOf(current.chatLog, { key: action.key });
            return { ok: slide ? changeStyle({ file: slide.path }) : false };
          }
          return { ok: changeStyle(action) };
        }
        // One spot of a picture of a slideshow remade, as under the chosen one in the
        // window: a job of the picture model, which the chat shows.
        if (action.type === "region-edit") {
          const slide = slideOf(current.chatLog, { key: action.key });
          if (!slide) {
            return { ok: false, message: text("region.gone") };
          }
          const started = await changeRegion({
            file: slide.path,
            mask: new Uint8Array(Buffer.from(action.mask, "base64")),
            prompt: action.prompt,
          });
          return "job" in started
            ? { ok: true }
            : { ok: false, message: text(`region.${started.problem}`) };
        }
        // A picture of a slideshow chosen on the phone: the window sends the choice
        // as if it was clicked there.
        if (action.type === "choose") {
          const slide = slideOf(current.chatLog, { key: action.key });
          const window = appWindow();
          if (!slide || !window) {
            return { ok: false };
          }
          window.webContents.send("phone-prompt", {
            prompt: "",
            files: [],
            objects: [],
            choice: slide.path,
          });
          return { ok: true };
        }
        // A recipe or a template with one tap, which the window runs.
        if (action.type === "run") {
          const { kind, shortcut, values } = action;
          const why = await askRun({ kind, shortcut, values });
          return why === null
            ? { ok: true }
            : {
                ok: false,
                message: typeof why === "string" ? why : why.unavailable,
              };
        }
        // A photo of the bed by the far camera of the X1, under the drawing.
        if (action.type === "bed-photo") {
          const shot = await deviceWork.run(() => phoneLaser?.photograph());
          return shot?.ok
            ? { ok: true }
            : { ok: false, message: shot?.message ?? "" };
        }
        // Another project: refused while an agent works, as in the window.
        if (action.type === "tab") {
          return action.id === current.tabbed.list().active ||
            current.tabbed.select(action.id)
            ? { ok: true }
            : { ok: false, message: text("phone.tabRefused") };
        }
        // The steps of an answer taken back from the phone as one, or brought
        // back: the window's chat follows the history.
        if (action.type === "undo-answer") {
          const { undone, later } = undoAnswer(action.turn, action.all);
          return undone > 0 ? { ok: true } : { ok: false, later };
        }
        if (action.type === "redo-answer") {
          const redone = userChanges.byUser(() =>
            history.redoTurn(action.turn),
          );
          if (redone) {
            changed(history.document);
          }
          return { ok: redone };
        }
        // The bar of the last answer closed: its steps stay.
        const open = current.openTurn;
        current.openTurn = null;
        return { ok: open !== null };
      },
      before: () =>
        current.openTurn ? history.beforeTurn(current.openTurn.turn) : null,
      // The drawing as it looks lasered, as the window draws it for the order.
      look: async () => {
        const document = history.document;
        // A look, not an export: its pictures at the size that it shows them.
        const picture = await askPicture(document, lookDpi(document), true, {
          shrunk: true,
        });
        return picture instanceof Uint8Array ? picture : null;
      },
      // Reckoned beside the app, as a large plate takes a moment.
      time: () =>
        work.run("plateTime", {
          document: leanDocument(history.document),
          at: current.opened.plate,
          machines: current.settings.machines,
        }),
      // The design as a 3D model, as the window's 3D view takes it.
      model: () => solidModel(history.document, materials.list()),
    },
    () => toWindows("phone-changed"),
  );
  current.phone = phone;
  ipcMain.handle("phone-status", (_event, pairs: unknown) =>
    phone.status(pairs !== false),
  );
  ipcMain.handle("phone-set", async (_event, on: unknown) => {
    const status =
      typeof on === "boolean" ? await phone.set(on) : phone.status();
    toWindows("phone-changed");
    return status;
  });
  ipcMain.handle("phone-remove", (_event, id: unknown) =>
    typeof id === "string" ? phone.remove(id) : phone.status(),
  );
  current.phones = phone;
  void phone.resume();
  // The push of Home Assistant, as the agent ends its turn while the user is away:
  // no window in front and no page of a phone. The sheet of the phone sets where it
  // goes; the token stays in the keychain.
  const notifyStatus = (): NotifyStatus => ({
    url: paired.notify?.url ?? "",
    service: paired.notify?.service ?? "",
    token: keys.get("homeassistant") !== null,
    keychain: keys.available(),
  });
  const pushTurn = () => {
    const home = paired.notify;
    const token = keys.get("homeassistant");
    if (
      home &&
      token &&
      !BrowserWindow.getFocusedWindow() &&
      !phone.watching()
    ) {
      void pushNote(
        fetch,
        home,
        token,
        turnNote(current.chatLog.entries, text),
        phone.link(),
      );
    }
  };
  current.pushTurn = pushTurn;
  ipcMain.handle("phone-notify", notifyStatus);
  ipcMain.handle("phone-notify-set", (_event, raw: unknown) => {
    // Nothing: the push goes nowhere, and the token leaves the keychain.
    if (raw === null) {
      paired.setNotify(null);
      keys.remove("homeassistant");
      return notifyStatus();
    }
    const home = homeAssistantOf(raw);
    if (!home) {
      return { refused: "address" };
    }
    const token = (raw as { token?: unknown }).token;
    if (typeof token === "string" && token.trim()) {
      const saved = keys.set("homeassistant", token);
      if (saved !== "saved") {
        return { refused: saved };
      }
    }
    paired.setNotify(home);
    return notifyStatus();
  });
  // A push to try it: null once Home Assistant took it, else why not.
  ipcMain.handle("phone-notify-test", async () => {
    const home = paired.notify;
    const token = keys.get("homeassistant");
    return home && token
      ? pushNote(
          fetch,
          home,
          token,
          {
            title: text("phone.noteTestTitle"),
            message: text("phone.noteTest"),
          },
          phone.link(),
        )
      : text("phone.notifyMissing");
  });
}
