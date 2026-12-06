# Promptline measures the thickness with the red dot of the X1, after the user confirms each measurement

- Status: accepted
- Date: 2026-12-06

## Context

[0217](0217-promptline-links-to-the-x1-for-its-camera-only.md) links Promptline to the X1 for its camera and sends nothing that moves the head. The photo of the bed is made straight for the thickness of the material, which so far comes from a preset of the material or the field of the sheet. A wrong thickness shifts the photo against the drawing. The X1 measures a distance with its red dot, as xTool Studio does before it focuses, and that measurement can move the head and its V axis.

## Options

1. Keep the thickness by hand, from the preset or the field.
2. Measure with the red dot, each time after the user confirms it in a message box of the system, which says that the head can move and the lid must be closed.
3. Measure with the red dot whenever a photo is taken, without asking.

## Decision

Option 2. The sheet of the laser has two buttons: one measures the bed as the reference, one measures the material where the head stands. The main process asks for each measurement in a message box of the system, not in an alert of the page, and only a click on its button starts it: a page can neither skip nor answer it. The thickness is the reference minus the distance to the material, and fills the field of the sheet. Promptline sends only the requests of the measurement: measure mode on, the measurement of the red dot, measure mode off. It never sends a move of its own, never fires the laser and never starts a job.

## Consequences

- The photo of the bed is made straight for the material as it lies, not for its nominal thickness.
- The protocol of the measurement comes from the code of xTool Studio and isn't checked on an X1 yet: the answer and the event of the result may differ. The sheet says so until a test on the laser confirms it.
- The O1 measures with its line scanner, which lowers its Z axis, and the C1 measures nothing; both come later.
