# Plates have names, the phone numbers them, and a sketch takes any plate

- Status: accepted
- Date: 2026-12-10

## Context

The user works with several plates, and on the phone can't tell which plate is which: the window names each plate over its corner, *Plate 2*, and the phone shows the plates bare. The sketch of the chat showed only the first plate on the phone, as it drew the whole artboard, which is the first plate; the user wants to choose any plate to draw on. And the user wants to give the plates names of their own, to tell them apart better, set by hand and by the chat.

## Options

For the names:

1. **A list of names in the document, by the place of the plate**, changed by the step that sets how many plates there are.
2. **A name on each object of a plate**, or a group per plate. A plate is no object: it is a place on the canvas, and objects move between plates by a drag, so the name would have to follow none of them.
3. **A step of its own for the names**, beside `set-plates`. Undo of a step that takes plates away has to bring their names back, which `set-plates` alone can't, as its inverse only knows the number.

For the sketch: the plate in the middle of the view, without a choice; or a list of the plates on the pad, which keeps the strokes as the plate changes.

## Decision

Option 1, in `set-plates`, and a list on the pad.

- **The names.** `Document.plateNames` holds the name of each plate by its place, counted from 0, `""` for a plate without one, and ends with the last that has one; a document whose plates have no names has none, as one of an older Promptline. A name is one line of at most 40 characters (`tidyPlateName`).
- **One step for plates and names.** `set-plates` takes the names where it gives them, and else keeps those of the plates that stay. Its inverse gives the names back where there were some, so undo of a nesting that emptied plates, or of removing a plate, brings their names back. `removePlateEdit` moves the names of the plates after the one that goes along with them, as their objects move. `namePlateEdit` names one plate.
- **Where the names show.** The bar of the plates and the tag over each plate say *Plate 2 · Oak*, and so does the sheet *xTool devices*; the phone gets the names with its canvas and writes the numbers and the names over the plates, in its SVG, at a size that the page keeps 12 pixels high as it zooms. The files for xTool Studio end with the name of their plate. A plate alone, as xTool Studio opens it, has no names.
- **By hand and by the chat.** A double click on a plate of the bar puts a field in its place: Enter or leaving it keeps the name, Escape the old one. `name_plate` names a plate from the chat, and `list_plates` gives the names.
- **The sketch on any plate.** The pad has a list of what lies behind the strokes where the drawing takes several plates: in the window what the canvas shows, as before, or any plate whole; on the phone each plate, first the one in the middle of its canvas. Another choice puts that part behind the strokes, which keep their place on the paper; where the part has another shape, the paper takes it and the strokes stretch with it. The note of the sketch names the plate, and the agent reads which plate it shows and where its edges lie in mm of the canvas.

## Consequences

- A project file of this version keeps the names; an older Promptline reads it and leaves them out, as it builds the document by its operations.
- The names belong to the places of the plates, not to what lies on them: a nesting that moves parts from one plate to another leaves the names where they were.
- The phone shows the names but sets none itself; a message on the phone asks the agent to name a plate.
