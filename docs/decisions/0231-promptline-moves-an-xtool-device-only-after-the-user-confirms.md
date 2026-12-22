# Promptline moves an xTool device only after the user confirms, and reads the last scans of the O1 and the C1

- Status: accepted; the certificate of the C1 settled by [0243](0243-promptline-trusts-the-c1-by-the-name-in-its-certificate.md), the red dot by [0253](0253-promptline-moves-the-x1-to-measure-where-the-user-clicks.md), how it asks by [0306](0306-the-red-dot-gives-the-height-as-xtool-studio-shows-it-and-asks-in-a-window-of-its-own.md), its "start no scan" replaced by [0496](0496-promptline-starts-a-scan-of-the-o1-and-the-c1-after-the-user-confirms.md)
- Date: 2026-12-06

## Context

[0217](0217-promptline-links-to-the-x1-for-its-camera-only.md) links Promptline to the X1 for its camera and sends nothing that moves the head. Two things on the bed still need the devices:

- **The thickness of the material.** It comes from a preset of the material or the field of the sheet, and a wrong one shifts the photo against the drawing. The X1 measures a distance with its red dot, as xTool Studio does before it focuses, and that measurement can move the head and its V axis.
- **A picture of the bed of the O1 and the C1.** Neither has a camera: each sees its bed with a line scanner. The O1 sweeps it over the plate with the gantry, after it lowers its Z axis to measure the height. The C1 pulls the mat through its rollers past a fixed scanner. So every new scan moves the machine, but both keep their last scan and give it out without moving anything.

The O1 speaks as the X1 does: WebSockets on port 28900, paired by its button. The C1 speaks Connect over HTTPS on port 23333, with a certificate that it signs itself. None of this was tested on a device: the X1 was off, and the O1 and the C1 weren't at hand.

## Options

1. Leave the devices as they are: the thickness by hand, no picture of the O1 and the C1.
2. Measure with the red dot of the X1, each time after the user confirms it in a message box of the system; read only the last scan of the O1 and the C1, and start no scan.
3. Measure and scan whenever a picture is taken, without asking.

## Decision

Option 2.

- **The red dot.** The sheet of the laser has two buttons: one measures the bed as the reference, one the material where the head stands. The main process asks for each measurement in a message box of the system, not in an alert of the page, so a page can neither skip nor answer it. The thickness is the reference minus the distance to the material, and fills the field of the sheet. Promptline sends only measure mode on, the measurement and measure mode off, never a move, a shot of the laser or a job.
- **The last scans.** For the O1, Promptline reuses the link of the X1 and reads the file of the last scan. For the C1, it pairs over Connect as JSON and asks the scanner for its last result, then downloads that picture. The C1's calibration maps the mat to the pixels of its raw scan, and its inverse places the scan on the mat in mm. Promptline never starts a scan, a feed or a move of either.

## Consequences

- The photo of the bed of the X1 is made straight for the material as it lies, not for its nominal thickness.
- A picture of the bed of an O1 or a C1 is as recent as the last scan that the user made on the device.
- The protocols come from the code of xTool Studio and are tested only against fakes. The first test on each device decides the rest: the answer of the red dot, whether the C1 takes Connect as JSON, which way its matrix maps.
- The last scan of the O1 is a single strip, not the stitched picture of a large plate.
- The window calls neither the O1 nor the C1 yet. The link to the C1 waits for that test too: its certificate is self-signed, so Promptline can only trust it once at the pairing and pin it after, which the user decides with the test.
