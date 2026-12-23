# Plates lie side by side beside the artboard, and the file keeps only how many there are

- Status: accepted; where the plates lie changed by [0384](0384-promptline-builds-the-plates-in-3d-in-solidcraft.md), what the file keeps by [0366](0366-plates-have-names-the-phone-numbers-them-and-a-sketch-takes-any-plate.md) and [0476](0476-each-plate-is-made-on-a-machine-of-its-own-and-turns-over-for-its-back-in-two-jobs.md), the photo of the bed by [0373](0373-the-photo-of-the-bed-lies-under-any-plate.md)
- Date: 2026-12-07

## Context

The user places parts that don't all fit onto one sheet of material. Promptline knew only the artboard, the size of the laser's bed: nesting left the rest where it lay, the check called it outside, and *Open in xTool Studio* handed over everything at once. *Prepare an Order* already split an order into plates, but only as files of its own, outside the drawing.

xTool Studio runs one project at a time, and the X1 starts no job from Promptline. A job for several sheets is several projects, opened one after the other.

## Options

Where the plates lie:

1. Side by side, from the artboard to the right, each the size of the artboard, 20 mm apart, all in the one canvas.
2. As pages: one plate shown at a time, the others hidden.
3. As layers or groups named after their plate.

What the file keeps:

1. Only how many plates there are; an object lies on the plate under the middle of its box.
2. A plate for each object, as a field of its own.

Variants, whose drafts B and C already lie to the right of the artboard:

1. Plates and variants exclude each other.
2. Move the drafts further away when there are plates.

## Decision

Option 1 in each case.

- **Where they lie.** Plate N lies at x = N × (width of the artboard + 20 mm). The canvas shows all of them, each with its name over its corner; the view fits them all when they appear.
- **Which plate an object is on.** The plate under the middle of its box, clamped to the plates there are. Moving an object onto another plate is moving it; nothing else to keep in step.
- **The file.** `plates` is written only when there is more than one, so a drawing of one plate is saved as before, and an old project opens with one plate. The photo of the bed and its material zone belong to plate 1, as the material on the bed is that of the first sheet.
- **Nesting.** It fills plate 1, clear of what lies there already, then lays what is left onto the next plate, and adds plates as it needs them, up to 50. The chat can keep it to the first plate.
- **The bar of the plates.** In the status bar, each plate with how many parts lie on it and how long the laser runs it; a click shows it and makes it the one that xTool Studio opens; **+** adds a plate, **×** takes an empty one away.
- **The laser.** *Open in xTool Studio* opens the plate shown, alone, moved onto the artboard. The sheet *xTool devices* says which plate it runs and opens the next with *Next Plate*. *Save xTool Files…* writes one file for each plate.
- **The check.** Each object is checked against its own plate, the material zone only on plate 1.
- **Variants.** Starting variants is refused while there are several plates, and adding a plate while there are variants.

## Consequences

- Plates are just space on the canvas: moving, aligning, undo and the chat's tools work on them without knowing them.
- An object that lies across two plates belongs to the one under its middle, and the check calls it outside there.
- The file stays readable by older versions of Promptline, which ignore `plates` and show the parts beside the artboard.
- Option 2 for where they lie would hide parts and need a page for every tool; option 2 for the file would keep a number that a move could contradict.
- Variants and plates can't be used together yet.
