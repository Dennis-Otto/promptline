/**
 * The user's O1, its record in the folder of the app's data, its token sealed as the
 * X1's, reached by the X1's link and found by its discovery. Its scans come from xTool
 * Studio's folder, or from the folder that the end-to-end test names in
 * PROMPTLINE_STUDIO_STAND_IN.
 */
import { homedir } from "node:os";
import path from "node:path";
import { clock, link, store, udp } from "../x1/index.ts";
import type { Codec } from "../x1/laser.ts";
import { Printer, type PrinterRecord } from "./printer.ts";
import { studioRoot, studioScan } from "./studio.ts";

export function o1Printer(
  userData: string,
  codec: Pick<Codec, "decode" | "jpeg">,
): Printer {
  return new Printer({
    link,
    udp,
    clock,
    store: store<PrinterRecord>(path.join(userData, "o1.json")),
    codec,
    studioScan: (serial) =>
      studioScan(
        process.env.PROMPTLINE_STUDIO_STAND_IN ||
          studioRoot(process.platform, homedir(), process.env.APPDATA),
        serial,
      ),
  });
}
