/**
 * The user's O1, its record in the folder of the app's data, its token sealed as the
 * X1's, reached by the X1's link and found by its discovery. Its scans come from xTool
 * Studio's folder, or from the folder that the end-to-end test names in
 * PROMPTLINE_STUDIO_STAND_IN, and from its own scans. While the test names its words
 * in PROMPTLINE_O1_STAND_IN, a stand-in that is paired already answers in its place,
 * so that a scan runs without an O1 (stand-in.ts). The blanks on a scan are found in
 * the threads of the long work, which tell each stage as it is done.
 */
import { homedir } from "node:os";
import path from "node:path";
import { tracedApart } from "../blank-work.ts";
import { recordStore } from "../device-record.ts";
import type { WorkThread } from "../work/thread.ts";
import { clock, keychain, link, udp } from "../x1/index.ts";
import type { Codec } from "../x1/laser.ts";
import { Printer, type PrinterRecord } from "./printer.ts";
import { STAND_IN_RECORD, StandInO1, standInOptions } from "./stand-in.ts";
import { studioRoot, studioScan } from "./studio.ts";

export function o1Printer(
  userData: string,
  codec: Pick<Codec, "decode" | "jpeg">,
  work?: Pick<WorkThread, "run">,
): Printer {
  const kept = recordStore<PrinterRecord>(
    path.join(userData, "o1.json"),
    keychain,
  );
  const standIn = () => process.env.PROMPTLINE_O1_STAND_IN;
  return new Printer({
    link: (ip, pinned) => {
      const words = standIn();
      return words
        ? {
            link: new StandInO1(clock, codec, standInOptions(words)),
            fingerprint: () => null,
          }
        : link(ip, pinned);
    },
    udp,
    clock,
    store: {
      read: () => (standIn() ? STAND_IN_RECORD : kept.read()),
      write: (record) => {
        if (!standIn()) {
          kept.write(record);
        }
      },
    },
    codec,
    studioScan: (serial) =>
      studioScan(
        process.env.PROMPTLINE_STUDIO_STAND_IN ||
          studioRoot(process.platform, homedir(), process.env.APPDATA),
        serial,
      ),
    ...(work
      ? {
          blanks: (search, progress) => tracedApart(work, search, progress),
          stitch: (ask) => work.run("stitchedBoard", ask),
        }
      : {}),
  });
}
