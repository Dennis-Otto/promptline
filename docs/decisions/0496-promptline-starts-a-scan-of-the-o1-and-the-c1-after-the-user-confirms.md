# Promptline starts a scan of the O1 and the C1 after the user confirms, as xTool Studio runs it

- Status: accepted; it replaces "start no scan" in [0231](0231-promptline-moves-an-xtool-device-only-after-the-user-confirms.md) and [0381](0381-the-o1-is-read-and-its-board-comes-from-xtool-studio.md)
- Date: 2026-12-14

## Context

Until now, Promptline only took the last scan: on the O1, the picture of the board that xTool Studio keeps; on the C1, the last result of its scanner. The user had to scan in xTool Studio or at the device first. The user asked to start the scan of the O1 and the C1 from Promptline itself: one button on each device's sheet, with live progress, and a tool for the chat.

Every new scan moves the device. The O1 goes home, measures how high the board stands, and runs its scanner over the board in one or two strips. The C1 pulls the loaded mat past its fixed scanner. Decisions 0231 and 0306 settled how Promptline moves a device: only after the user confirms it in a window of Promptline's own.

How xTool Studio runs a scan comes from its logs and the code of its extensions DT002 and DQ003, read only:

- **O1.** WebSocket V2, as the X1:
  - it reads the peripherals (lid, board) and its calibration `cisCalibData.json`;
  - it enters the mode of measuring and homes all axes;
  - it moves one axis at a time at Studio's speeds and measures the height by `scan/start` in `z-measure`;
  - it raises the scanner by the offset that the O1 keeps, runs `x-imaging` for each strip and downloads `cis_photo_proc.jpeg`;
  - at the end, it leaves the mode of measuring.

  Studio then stitches the strips by the perspective matrix of the calibration and brightens them by a curve of its own.
- **C1.** Connect JSON. It asks `/sys/device/status/main@1` for the mode and the loaded mat, and calls `Scan` of `/core/vision/cis_scan@1`. The C1 then scans by itself, and the new result of `/dev/scanner/cis/slot_1@1` names a new artifact.

## Options

1. **Keep reading only.** The user scans in xTool Studio first. This is what the user asked to change.
2. **Start the scan as Studio does, after a window asks.** Same requests, same order, same speeds. The O1's strips are stitched in Promptline; the C1 is asked until its last result names a new scan.
3. **Ask xTool Studio to scan.** Studio offers no interface for it.

## Decision

Option 2.

- **One button per sheet.** *Start scan* comes first among the actions of the O1 and the C1, tagged *Experimental* until it has run on a device. *Fetch last scan* stays beside it.
- **The chat.** `fetch_o1_scan` and `fetch_c1_scan` take `start`. Their descriptions tell the agent to start only where the user asked for a new scan. Without a window to ask in, the scan doesn't start. `fetch_o1_scan` with `start` doesn't run inside `run_tools`, and `fetch_c1_scan` never does.
- **First the device, then the user, then the move.** These checks move nothing and come before the window:
  - the O1: lid closed, the large or the small board in it, and not working;
  - the C1: a mat loaded, and not running.

  The window then names the board and the time. Only its default button starts the scan.
- **What may refuse, and how it says so.** Each refusal has its own problem and text, in German and English, in the sheet and in the chat:
  - an open lid;
  - a board for textiles;
  - a busy device;
  - no mat;
  - a measurement that failed, named as Studio names its codes;
  - no new scan within three minutes on the C1;
  - no event within Studio's times on the O1.

  The O1 leaves its mode of measuring however the scan ends.
- **Live progress.** Each step goes to every window, whether the sheet or the chat started it. The canvas shows it in a bar beside that of the depth map, and the sheet says it while it waits:
  - the O1: check, home, measure, scan, fetch, stitch, with how many are done;
  - the C1: check, scan, fetch.
- **The O1's stitching.** Each pixel of the board, at 10 per mm, comes from the first strip that reaches it, through the inverse of the calibration's matrix. The rows of a strip are stretched by the scanner's dpi over its sensor's. A pixel that no strip reaches takes the nearest edge, such as the last 6 mm of the large board. Studio's brightening is a measured curve. On the user's scans, this lay about half a step of grey from the board that Studio stitched.
- **The last scan.** The O1's own scan is the last until xTool Studio keeps a newer one. The C1 keeps its own, so *Fetch last scan* finds it either way.
- **Nothing else moves, and nothing prints or cuts.** No job, upload or calibration is ever sent. Studio's step that lowers the scanner by 1 mm on an O1 with an xy calibration of its axes is left out, as no O1 at hand needed it.
- **Tested on stand-ins.** `PROMPTLINE_O1_STAND_IN` and `PROMPTLINE_C1_STAND_IN` name stand-ins that answer as the devices answered Studio in its logs. The end-to-end test walks every step on them, from the window and from the chat, and never reaches a device.

## Consequences

- A scan needs no visit to xTool Studio, and the chat can scan where the user asks it to.
- Promptline now depends on the requests and events of xTool's firmware, as Studio uses them. A firmware that changes them fails with the device's own answer, and *Fetch last scan* still works.
- The stand-ins follow Studio's logs. Some things decide the first scan on a real device:
  - the exact shape of the O1's events and of its state report;
  - whether the C1's `Scan` answers at once;
  - how the result of a failed scan looks.
