---
description: "How Promptline reaches the X1, the O1 and the C1 of xTool: what it asks each one for, what moves, and what has been tested."
---

# The xTool devices

Promptline complements xTool Studio: jobs stay there, as [decision 0031](decisions/0031-promptline-complements-xtool-studio.md) says. From the devices themselves, Promptline takes only what helps to place a design on the material: a picture of the bed and, on the X1, the thickness of the material. It reaches each device in its own network, after the user pairs it by the button on the device.

| Device | Picture of the bed | Thickness | What moves | Tested |
| --- | --- | --- | --- | --- |
| X1 | A photo of the overview camera in the lid or the close camera at the head, made straight onto the artboard in mm | The red dot measures the bed and the material, each after a message box of the system asks | Only the measurement by the red dot may move the head | The photos on an X1; the red dot not yet |
| O1 | The last scan of its line scanner, as the O1 keeps it | Not yet: the O1 lowers its Z axis to measure | Nothing: Promptline starts no scan | Not yet |
| C1 | The last scan of its line scanner, placed on the mat by its calibration | The C1 measures no thickness | Nothing: Promptline starts no scan | Not yet |

## X1

The X1 speaks over WebSockets on port 28900 with a certificate of xTool's, which Promptline checks against xTool's root and pins at the pairing ([decision 0217](decisions/0217-promptline-links-to-the-x1-for-its-camera-only.md)). The sheet of the laser takes a photo with the fill light on, finds the material and the zone where objects belong, and aligns the camera with a test cross.

The thickness comes from the red dot ([decision 0231](decisions/0231-promptline-moves-an-xtool-device-only-after-the-user-confirms.md)): measure the empty bed under the head first, then the material, and the sheet fills in the difference. The protocol of the measurement follows xTool Studio and hasn't been checked on an X1 yet; the sheet says so.

## O1

The O1 speaks as the X1 does, over the same link, and pairs by its button. It has no camera: its line scanner rides on the gantry and sweeps over the plate, after the O1 has measured the height of the material by lowering its Z axis. Promptline reads only the file of the last scan, which moves nothing ([decision 0231](decisions/0231-promptline-moves-an-xtool-device-only-after-the-user-confirms.md)). That file holds the last single strip, not the stitched picture of a large plate.

## C1

The C1 speaks Connect over HTTPS on port 23333, with a certificate that it signs itself. Promptline can only trust that certificate once at the pairing and pin it after, so the link to the C1 waits for its first test and the decision of the user. Its fixed line scanner sees the mat as the rollers pull it through, so a new scan feeds the mat. Promptline asks the scanner only for its last result and downloads that picture. The calibration of the C1 maps the mat to the pixels of the raw scan, and its inverse places the scan on the 12-inch mat, 304.8 × 304.8 mm.

## What the first tests decide

- Whether the X1 answers the measurement by the red dot as xTool Studio expects, and how far its distance lies from the thickness.
- Whether the C1 takes Connect as JSON, as Promptline sends it, where xTool Studio sends binary messages.
- Which way the matrix of the C1 maps, and whether the last scan of each device is already straight.
- Whether the last scan stays on each device after a restart.
- How Promptline trusts the certificate of the C1, which it signs itself: once at the pairing, then pinned.
