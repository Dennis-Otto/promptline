# Promptline links to the X1 for its camera, never for its jobs

- Status: accepted; its "nothing that moves the head" changed by [0231](0231-promptline-moves-an-xtool-device-only-after-the-user-confirms.md) and [0253](0253-promptline-moves-the-x1-to-measure-where-the-user-clicks.md)
- Date: 2026-12-05

## Context

Promptline's main focus is the xTool laser of its user. Placing parts on an offcut means knowing where the material lies on the bed, and the X1 has two cameras that see it: one in the lid that overlooks the bed, one beside the laser head. xTool Studio shows their photos, but only to itself. The X1 speaks to xTool Studio over WebSockets on its own network, with a pairing that the user confirms by the button on the laser. A link to the laser can also start jobs, and a job that starts by mistake burns.

## Options

1. Read the photos that xTool Studio keeps on disk. No link to the laser, but the photos are as old as the last time Studio looked, and nothing tells their place on the bed.
2. Link to the X1 as xTool Studio does, for its camera alone: photos, the fill light for a moment, the calibration of the cameras. Jobs stay with xTool Studio.
3. Link to the X1 for everything, jobs included, and replace xTool Studio.

## Decision

Option 2. Promptline finds the X1 by the same multicast search as xTool Studio, or by an address that the user names, and pairs only when the user presses the button on the laser. It accepts only a certificate that xTool's root signed, as every X1 shows, keeps the laser's own from the pairing and refuses another later, and it keeps the token encrypted by the system, or not at all. It takes photos, switches the fill light on for a photo, never dimmer than it was, and back as it was, ends the live video of a camera that refuses a photo while it runs, and reads the calibration of the cameras from the laser or, where the laser has none, from the files of xTool Studio without changing them. It sends nothing that moves the head or fires the laser. As [0031](0031-promptline-complements-xtool-studio.md) decides, the job goes to xTool Studio.

The photo becomes a part of the document: true to scale under the drawing, made straight for the thickness of the material, and the zone of the material found on it, which the nester fills. Both are one step of the history, as every change is ([0006](0006-every-change-is-an-operation.md)).

## Consequences

- The agent and the user place parts on the material that lies on the bed, with a margin from its edges, holes and burns, and undo it as any step.
- The X1 checked on 5 December 2026 (firmware 40.140.003) refused photos of the overview camera until its live video was stopped, and its close camera's sensor lies on its side, so that its photo turns a quarter onto the bed.
- The protocol of the X1 is not published and can change with its firmware: the link checks each answer and says what failed, in the language of the window, and the tests run against a fake of the laser.
- Measuring the thickness by the laser can move its head: Promptline measures only after the user confirms each measurement, as [0231](0231-promptline-moves-an-xtool-device-only-after-the-user-confirms.md) decides; otherwise the thickness comes from the preset of the material or the field of the sheet.
- The O1 and the C1 come later, each with its own cameras.
