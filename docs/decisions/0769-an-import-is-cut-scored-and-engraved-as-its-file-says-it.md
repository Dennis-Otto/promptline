# An import is cut, scored and engraved as its file says it

- Status: accepted
- Date: 2026-12-23

## Context

An SVG or a DXF came in on one layer without a process, and the user gave it one. That was safe and seldom right: most files for a laser tell cutting from engraving by colours or layers, and the user had to take them apart by hand. A new user cut nothing, or everything.

No standard says what a colour means. Most sites and programs for lasers take red as cut, blue as scored and black areas as engraved. Some, such as Boxes.py, have a code of their own. A wrong guess burns material.

## Options

1. One layer without a process, as before. Nothing is ever wrong, and the work is the user's.
2. A question before each import, with what Promptline would choose. It asks also where the answer is plain, and before the user sees the drawing.
3. Promptline chooses at once, says what it chose beside the drawing, and the user changes a line there.

## Decision

Option 3. What says it most plainly wins: the process that Promptline's own export wrote, then the name of a layer, then dashes, then colours and areas. A line beside a red one is never cut, as it is the lighter mistake: a line that is scored can be cut in a second run. Where a file has one kind of line, that line is cut, as files of outlines mostly are.

Power, speed and kerf never come from a file. They are the material's, as for any new layer, and without a material the card says so.

A PDF keeps coming in by its colours without a process ([decision 0455](0455-a-pdf-comes-in-as-vectors-read-by-pdfjs-in-the-main-process-each-page-on-a-plate.md)): most PDFs are plans and pages, whose colours say nothing of a laser.

## Consequences

The first look after an import is at the card, which stays until the user closes it or works on. Its rules are in `src/shared/document/import-plan.ts` and in the table of [Working by hand](../editor.md#what-is-cut-scored-and-engraved), and have to stay the same in both. The chat gets the same choice only where it asks for it, as its tool placed drawings on the layer that cuts before.
