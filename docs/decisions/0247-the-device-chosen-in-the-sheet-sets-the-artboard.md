# The device chosen in the sheet sets the artboard

- Status: accepted
- Date: 2026-12-06

## Context

The sheet *xTool devices* had a switch between the X1 and the C1 that chose only which controls it showed. The artboard kept its size, and the inspector set the machine and the size of the artboard apart from it. So a user who switched to the C1 fetched a scan of its 304.8 mm mat onto an artboard of 615 × 320 mm, and the photo of the X1 stayed under the drawing beside it.

The sheet now lists the devices, pairs new ones and forgets old ones. Choosing a device there is the moment at which the user says what the drawing is for.

## Options

1. Keep the switch as it was: it chooses the controls, and the user sets the artboard in the inspector.
2. Choosing a device uses it: the artboard takes the working area of that device, with its machine, and a picture of the bed from the other device goes, as one step that undo takes back.
3. Ask in a message box before the artboard changes.

## Decision

Option 2. A click on a device in the list sets the artboard to `MACHINES` of that device and removes a bed whose picture came from the other device: a scan belongs to the C1, a photo to the X1. Where the artboard and the bed fit already, nothing changes and no step is added. A device paired in the sheet is used the same way. The sheet opens on the device that the artboard is set up for.

## Consequences

- The artboard and the picture of the bed always belong to the same device after a switch, so a scan lies on its own mat.
- Objects keep their places in mm; where the new artboard is smaller, some may lie outside it until the user moves them, as after a change in the inspector.
- Undo takes the switch back in one step, which stands in for the message box of option 3.
- An artboard of the O1 opens the sheet on the last device used, as the O1 isn't in the list yet.
