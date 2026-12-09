/**
 * The live video between the main process and the window. The window says which camera
 * it wants live, or none; the units of the video go to it on a port of their own, a
 * MessagePort, each as its bytes, not as one message of IPC per picture; how the video
 * stands goes to every window. The chat switches the window's live view on or off,
 * and hears how it stands once it settled. Where a phone shows still pictures rather
 * than the video, the window holds the port without watching, and its worker sends the
 * still pictures back on it.
 */
import type { BedCamera } from "../../shared/document/bed.ts";
import { meanHeight } from "../../shared/document/bed.ts";
import type { History } from "../../shared/document/history.ts";
import type { LiveStatus, LiveUnit } from "../../shared/live.ts";
import { answered, cameraIn, type LaserIpc, thicknessIn } from "./ipc.ts";
import type { Clock } from "./link.ts";
import type { LiveVideo } from "./live.ts";
import type { LiveAudience } from "./live-audience.ts";

/** The part of a port of Electron's MessageChannelMain that the video goes out on. */
export interface LivePort {
  postMessage(message: unknown): void;
  close(): void;
  /**
   * "close" where the page's end goes, as when its window closes or loads again;
   * "message" for what the worker sends back, a still picture.
   */
  on(event: "close", listener: () => void): unknown;
  on(
    event: "message",
    listener: (event: { readonly data: unknown }) => void,
  ): unknown;
  /** Lets the messages of the page come. */
  start(): void;
}

/** A still picture that the worker of the window sent back, as JPEG: its bytes, or null for anything else. */
export function stillOf(data: unknown): Uint8Array | null {
  const message = data as { kind?: unknown; jpeg?: unknown } | null;
  if (message?.kind !== "jpeg") {
    return null;
  }
  const { jpeg } = message;
  if (jpeg instanceof ArrayBuffer) {
    return new Uint8Array(jpeg);
  }
  return ArrayBuffer.isView(jpeg)
    ? new Uint8Array(jpeg.buffer, jpeg.byteOffset, jpeg.byteLength)
    : null;
}

/** A channel of two ports: the main process keeps the first, the window gets the second. */
export interface LiveChannel {
  readonly port1: LivePort;
  readonly port2: unknown;
}

/** The page that asks for the video, which gets the port of its units. */
interface LivePage {
  postMessage(channel: string, message: unknown, transfer: unknown[]): void;
}

/**
 * The live video as the app takes it: who watches it, the window and the phones; the
 * channels of its ports; the time; and whether a camera can be watched at all.
 */
export interface LiveHost {
  readonly live: Pick<
    LiveAudience,
    "want" | "watch" | "status" | "onStatus" | "end" | "phones" | "camera"
  >;
  readonly channel: () => LiveChannel;
  readonly clock: Clock;
  /** Whether an X1 is paired, or the stand-in of the tests named. */
  readonly available: () => boolean;
}

/** What the chat asks of the window: the live view on or off, of a camera, and on the phones too. */
export interface LiveRequest {
  readonly camera: BedCamera;
  readonly on: boolean;
  readonly phone?: boolean;
}

/** How long the chat waits for the live view to start, or to stop, in ms. */
export const SHOW_WAIT = { on: 15_000, off: 3000 } as const;

/** Whether a status is where a request of the chat comes to rest. */
export function settledFor(request: LiveRequest, status: LiveStatus): boolean {
  return request.on
    ? status.camera === request.camera &&
        status.state !== "starting" &&
        status.state !== "paused"
    : status.state === "off";
}

/** What the window and the chat call of the live video. */
export interface LiveView {
  /**
   * Asks the window to show the live view of a camera on its canvas, or to stop it, and
   * gives how it stands once that settled, or after a while.
   */
  show(request: LiveRequest): Promise<LiveStatus>;
}

/**
 * The calls of the window to the live video: "laser-live" with a camera and the
 * thickness of the material, or null for none; with `again` to try once more where it
 * was refused, and `port` where the page holds no port of the units yet, as after it
 * loaded, which then comes. Null closes the port, unless `frames` keeps it for the
 * still pictures of a phone, which go to `still`.
 */
export function liveHandlers(
  ipcMain: LaserIpc,
  live: Pick<LiveVideo, "want" | "watch" | "status" | "onStatus">,
  channel: () => LiveChannel,
  history: History,
  // How the video stands, to every window.
  broadcast: (status: LiveStatus) => void,
  // The request of the chat to the window; false where there is no window.
  tell: (request: LiveRequest) => boolean,
  clock: Clock,
  // A still picture that the window's worker made for the phones.
  still: (jpeg: Uint8Array) => void = () => undefined,
): LiveView {
  let open: { port: LivePort; unwatch: () => void } | null = null;
  const close = () => {
    const was = open;
    open = null;
    was?.unwatch();
    was?.port.close();
  };
  live.onStatus(broadcast);
  ipcMain.handle("laser-live", (event, camera, thickness, options) =>
    answered(() => {
      const { again, port, frames } = (options ?? {}) as Record<
        string,
        unknown
      >;
      if (camera === null && frames !== true) {
        close();
        void live.want(null);
        return live.status;
      }
      const wish =
        camera === null
          ? null
          : {
              camera: cameraIn(camera),
              thickness: thicknessIn(thickness),
              height: meanHeight(history.document.bed?.heights) ?? undefined,
            };
      if (!open || port === true) {
        close();
        const { port1, port2 } = channel();
        (event.sender as unknown as LivePage).postMessage(
          "laser-live-port",
          null,
          [port2],
        );
        const unwatch = live.watch((unit: LiveUnit) => port1.postMessage(unit));
        open = { port: port1, unwatch };
        // A page that goes watches no more.
        port1.on("close", () => {
          if (open?.port === port1) {
            close();
            void live.want(null);
          }
        });
        port1.on("message", ({ data }) => {
          const jpeg = stillOf(data);
          if (jpeg) {
            still(jpeg);
          }
        });
        port1.start();
      }
      void live.want(wish, again === true);
      return live.status;
    }),
  );
  return {
    show(request) {
      if (!tell(request)) {
        return Promise.reject(
          new Error(
            "This takes the window of Promptline, which shows the video.",
          ),
        );
      }
      return new Promise((resolve) => {
        if (settledFor(request, live.status)) {
          resolve(live.status);
          return;
        }
        const stop = live.onStatus((status) => {
          if (settledFor(request, status)) {
            stop();
            resolve(status);
          }
        });
        void clock.wait(SHOW_WAIT[request.on ? "on" : "off"]).then(() => {
          stop();
          resolve(live.status);
        });
      });
    },
  };
}
