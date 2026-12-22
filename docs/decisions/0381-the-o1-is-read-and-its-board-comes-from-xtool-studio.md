# The O1 is only read, and its board comes from xTool Studio

- Status: accepted; its "never calls a scan" replaced by [0496](0496-promptline-starts-a-scan-of-the-o1-and-the-c1-after-the-user-confirms.md)
- Date: 2026-12-12

## Context

The user's xTool O1 Omni Printer prints with UV ink on a small and a large board and round cups. To place prints on what lies on the board, Promptline needs a picture of the board, as it has the X1's photo of its bed and the C1's scan of its mat. The O1 scans its board with a line scanner, but it doesn't keep the board as xTool Studio shows it: it keeps the last raw strip of the scanner, which a later measurement of the height overwrites. xTool Studio puts the board together on the computer, from the strips and the O1's calibration, and keeps that picture in its folder of the O1, 10 pixels per mm with 5 mm beyond each edge. The user asked that Promptline only pair the O1 and read it, and that the O1 print from xTool Studio.

## Options

1. **Scan from Promptline.** Start a scan, fetch the strips and put them together as xTool Studio does. It moves the O1's head, which the user ruled out, and repeats xTool's stitching and calibration, which may change with its firmware.
2. **The O1's own last strip.** Read `cis_photo_proc.jpeg` from the O1. It is a raw strip, not the board, and gone after the next measurement.
3. **xTool Studio's picture of the board.** Read the newest board picture that xTool Studio keeps; pair the O1 only for what it says of itself, such as the board that lies in it.

## Decision

Option 3.

- **The scan.** `studioScan` takes the newest output of the step `…_getACBSImage` under `DT002/diagnostic/<serial>/backup/board-background` in xTool Studio's folder `atomm`, of the paired O1's serial number where Studio keeps one, else of any O1. The picture is cut to the board, its height tells the board, and the material is found with the board's grey left out, as on a scan of the C1. The photo's source is `board`. It needs no pairing.
- **The O1.** It is found by the X1's broadcast as kind DT002 and paired by its button over the X1's link. Promptline reads only `/v1/project/device/peripheral-status`, whose `pallet` says the board: 1 the large, 2 the small, 3 the board for textiles. It never calls a scan, a move, a measurement, a calibration or an upload.
- **The chat.** `fetch_o1_scan` puts the scan under the drawing as one step; `read_bed` says whether an O1 is paired.

## Consequences

- The scan is as fresh as the last board that xTool Studio showed: the user scans in xTool Studio first, as they print there.
- Promptline depends on where xTool Studio keeps its pictures; where it keeps none, the sheet and the chat say to scan the board in xTool Studio.
- The board for textiles is no machine of Promptline: where it lies in the O1, the board is chosen in the inspector.
