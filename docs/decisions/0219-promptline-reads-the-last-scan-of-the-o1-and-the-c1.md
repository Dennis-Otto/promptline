# Promptline reads the last scan of the O1 and the C1, and starts no scan of its own

- Status: accepted
- Date: 2026-12-06

## Context

[0217](0217-promptline-links-to-the-x1-for-its-camera-only.md) links Promptline to the X1 for the photos of its cameras. The O1 and the C1 have no camera: each sees its bed with a line scanner, as a flatbed scanner does. The O1 sweeps its scanner over the plate with the gantry, and it lowers its Z axis to measure the height first; the C1 pulls the mat through the rollers past a fixed scanner. So every new scan moves the machine. Both keep their last scan, though, and give it out without moving anything, as xTool Studio's own read-only tools show.

The O1 speaks to xTool Studio as the X1 does: WebSockets on port 28900, paired by its button. The C1 speaks Connect over HTTPS on port 23333, with a certificate that it signs itself, and pairs by its button as well. Neither has been tested with Promptline: the user's O1 and C1 weren't at hand when this was written.

## Options

1. Start a scan from Promptline whenever the user asks for a picture of the bed.
2. Read only the last scan that the device keeps; a new scan stays in xTool Studio, or comes later behind a confirmation of the user, as the red dot of the X1 does ([0218](0218-promptline-measures-the-thickness-after-the-user-confirms.md)).
3. Read the scans that xTool Studio keeps on disk.

## Decision

Option 2. For the O1, Promptline reuses the link of the X1 and reads the file of the last scan. For the C1, it pairs over Connect as JSON, pins the fingerprint of the certificate at the pairing, as it does for the X1, and asks the scanner for its last result, then downloads that picture. It never starts a scan, a feed or a move. The C1's calibration maps the mat to the pixels of its raw scan; its inverse places the scan on the mat in mm without making a new picture.

## Consequences

- A picture of the bed of an O1 or a C1 is as recent as the last scan that the user made on the device, in xTool Studio or by loading a mat.
- The modules for both are in place and tested against fakes, but the window doesn't call them yet: the first test on each device decides what they still need, such as whether the C1 takes Connect as JSON, as this assumes, and which way its matrix maps.
- The last scan of the O1 is a single strip, not the stitched picture of a large plate.
