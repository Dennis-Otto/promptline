# The photo of the bed lies under any plate

- Status: accepted
- Date: 2026-12-10

## Context

A drawing of several plates goes to the laser plate by plate. The photo of the X1's bed, and the material that its camera found on it, belonged to the first plate only: the canvas drew it there, the check of what lies off the material, nesting into its zone and the free rest of a plate went by the first plate, *Place on material* opened the first plate in xTool Studio, and only the first plate's file took the photo. The user asked why the photo can only lie under the first plate, when they want to laser another plate first or the plates in another order, and asked the same of the recognition of the material and of placing on it.

## Options

1. **The bed follows the plate shown.** The window's plate is view state; every use of the bed would need it, and moving the bed with each click on a plate would either fill the history with steps or change the document outside it.
2. **The bed names its plate.** `Bed.plate`, the first where it says none, set to the plate that the window shows when a photo is taken, a detail photo made, the red dot measures or the C1's scan is fetched. Its places stay those of the laser on that plate's artboard.
3. **The bed in places of the canvas.** Every place of the photo moved by the plate's left edge; the export, the laser's points and every recognition on the photo would have to move them back.

## Decision

Option 2.

- **The model.** `bedPlate(document)` is the bed's plate, the last where the drawing has fewer plates now; `canvasBed(document)` is the bed moved there for the canvas, kept for as long as the bed and the plates' width stay. Removing an empty plate before it moves it along with its plate.
- **Where it is used.** The canvas draws the photo under its plate, the phone shows it there, and the live video lies under the plate shown. The check, the free rest of a plate and nesting into the zone go by the bed's plate; the pieces, the holders, *Outline pieces*, *Keep holders free* and the series onto pieces take the bed on the canvas. Filling SVG files into the zone lays them onto the bed's plate. *Place on material* takes the design of the plate shown, its new photo lies there, and that plate opens in xTool Studio. The file of a plate takes the photo where it is the bed's plate.
- **The laser's places.** The points clicked for the red dot and the area of a detail photo go to the X1 in mm on the plate shown; the chat's places are on the canvas, and the plate under them takes the photo.
- **Moving it.** Where the photo lies under another plate than the one shown, the sheet of the laser says so, and its button lays it under the plate shown as one step; the chat's `set_bed_photo` takes a plate. `read_bed` says the plate and gives the places on the canvas.

## Consequences

- A photo taken while another plate is shown moves the photo to that plate: one photo of the bed stands for the material in the machine now, which is that of the plate being lasered.
- The C1's scans follow the same rule as the X1's photos.
- A photo kept in a project from before has no plate and lies under the first, as before.
