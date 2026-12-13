# The photo and the material found on it show by two toggles of the window, and a removal takes them out

- Status: accepted
- Date: 2026-12-13

## Context

A photo of the X1's bed, or a scan of the O1's board or of the C1's mat, lies under the drawing with the outlines of the material found on it: the zone where the material lies and the holders. The user asked to remove a photo or a scan again, the outlines with it, and better still to show and hide each by a toggle in the status bar beside the grid's. Until now the document kept whether the photo shows (`Bed.shown`), switched in the sheet of the laser as a step of the history, and the outlines always showed; nothing removed the photo.

## Options

1. **The document keeps both.** `Bed.shown` and a second flag for the outlines, each switch a step. Undo would switch the view back and forth among the changes of the drawing, and a project would open with the view of whoever saved it.
2. **The window keeps both, as the grid.** Two settings, `bedPhotoShown` and `bedFoundShown`, switched by two toggles of the status bar, kept as the grid's; the canvas, the menus and the sheet of the laser read them, the document is unchanged.
3. **Hiding is removing.** One button only; hiding a photo for a moment would lose it.

## Decision

Option 2 for the view, and a removal of its own as a step.

- **The toggles.** *Photo/Scan* and *Material Detection* in the status bar after the grid and its snapping, each showing only while the drawing has a photo or something found on one; the settings sheet has both as switches, the context menu of the canvas and the search of the commands too, and the sheet of the laser mirrors them. A photo or a scan that a step brings new to the drawing of the tab shown turns *Photo/Scan* on again, so that a new photo never lies hidden; a project opened or another tab shown only looks.
- **Only the view.** Hidden, nothing changes in the drawing, its file, the export or the job: `Bed.shown` stays in the model for older versions and the canvas no longer reads it. The phone follows *Photo/Scan*, and draws no outlines.
- **Removing.** *Remove the Photo/Scan* takes the photo or the scan with its zone, its pieces and its holders out as one step, *Remove the bed photo* or *Remove the scan*, that undo takes back; the heights that the red dot measured stay with the bed.
- **The chat.** `set_bed_photo` takes `shown` and `found` as the toggles do, without a step, and `remove` alone as the step. It refuses a toggle with nothing to show, `remove` with any other input, and `remove` where there is nothing to remove. `read_bed` says whether the photo and what was found show.

## Consequences

- A project saved with a hidden photo opens with the photo shown where the user's toggle shows it.
- An agent switching the view switches it for the user's window too, as the user's own toggle would.
- The view of the bed is no longer part of the history: undo doesn't show or hide it.
