# Each plate is made on a machine of its own

- Status: accepted
- Date: 2026-12-14

## Context

A drawing had one machine: the artboard's. Every plate was a sheet of the artboard's size, and the check, the processes, the nesting and the file for xTool Studio went by that one machine.

The log analysis of 13 December found a project that needed two machines. Wooden parts went to the X1, and their printed lid went to the O1. The agent drew the whole project on the X1's artboard. The check then found that the O1's plate cut, and that it lay off the X1's area. The agent let 11 findings stand, and the user had to work out which of them were real.

The user wants the fewest steps, as in xTool Studio. A project of before has to open as it was.

## Options

1. **One project for each machine.** Nothing changes in Promptline, but the parts of one piece live in two files. The assembly, the 3D model and the guide see only half of it.
2. **A machine for each object or layer.** This is fine-grained, but a job of xTool Studio runs on one machine. A plate is that job already.
3. **A machine for each plate, the artboard's where a plate has none.** The first plate is the artboard. Every other plate either follows it or names X1, C1, O1 or O1 on its small board.

## Decision

Option 3, as `plateMachines` in the document: one entry for each plate, "" for the artboard's machine, the first always "".

- The rotary of the O1 stays the artboard's only. Its size comes from the cup.
- Each plate lies in a place as large as the largest plate, so that the plates keep their rows of three. A plate draws at its own size inside its place.
- Changing a plate's machine is one step. Where the places grow or shrink, every plate moves with what lies on it. A photo of the bed from another device leaves the plate, as choosing a device does for the artboard ([decision 0247](0247-the-device-chosen-in-the-sheet-sets-the-artboard.md)).
- These go by the plate's machine:
    - the check: its area, the processes that the machine offers and the finest detail;
    - the nesting;
    - the job that `plateDocument` makes, and so the file for xTool Studio and *Open in xTool Studio*;
    - the summaries of the bar of the plates.
- In the window, the inspector of a plate after the first offers the machines when nothing is selected, as the artboard's inspector does. The sheet of the devices sets up the plate shown. The chat has `set_plate_machine`, and `list_plates` gives each plate's machine and size.

## Consequences

- An X1 project with a printed O1 plate checks without false findings, and it gives one file per plate for the right machine.
- A drawing without `plateMachines` has the artboard as its place, so old projects, and their places on the canvas, stay exactly as they were.
- Code that placed something on a plate by `plateCorner(document.artboard, …)` now takes `plateCornerOf(document, …)`, the slot of the plates. The phone gets the size of each plate beside the slot.
- A back (decision 0000, two sides) follows its front's machine, and a plate of two sides can't go to the O1.
