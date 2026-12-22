/**
 * The calls of the window to a device whose photo or scan becomes a step of the drawing.
 * They take from seconds up to some minutes, and commit onto the drawing of the tab that
 * is worked on: so the tab stays while one runs, as it does while an agent works, or the
 * step would land in another project. The window says why where the user tries to change
 * the tab.
 */
import type { LaserIpc } from "./x1/ipc.ts";

/** The channels of the calls that put what a device brought into the drawing. */
export const COMMITTING: ReadonlySet<string> = new Set([
  "laser-capture",
  "laser-capture-measured",
  "laser-capture-mosaic",
  "laser-measure",
  "laser-align-marks",
  "laser-cut-print",
  "cutter-scan",
  "cutter-start-scan",
  "cutter-cut",
  "cutter-free",
  "printer-scan",
  "printer-start-scan",
  "printer-cut",
  "printer-trace",
  "printer-blanks",
  "printer-parts",
  "printer-jig",
  "printer-jig-fill",
]);

export class DeviceWork {
  /** How many of the calls run now. */
  #running = 0;
  readonly #say: () => void;

  /** @param say tells the user why the tab stays. */
  constructor(say: () => void) {
    this.#say = say;
  }

  /** Whether a call keeps the tab that the user wants to change now, which it then says. */
  keepsTab(): boolean {
    if (this.#running === 0) {
      return false;
    }
    this.#say();
    return true;
  }

  /** Keeps the tab while a call runs, however it ends. */
  async run<T>(call: () => Promise<T> | T): Promise<T> {
    this.#running += 1;
    try {
      return await call();
    } finally {
      this.#running -= 1;
    }
  }

  /** ipcMain for the handlers of a device, whose calls that commit keep the tab. */
  over(ipcMain: LaserIpc): LaserIpc {
    return {
      handle: (channel, handler) =>
        ipcMain.handle(
          channel,
          COMMITTING.has(channel)
            ? (event, ...args) => this.run(() => handler(event, ...args))
            : handler,
        ),
    };
  }
}
