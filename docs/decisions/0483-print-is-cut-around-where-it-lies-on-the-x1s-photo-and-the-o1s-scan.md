# Print is cut around where it lies, on the X1's photo and on the O1's scan, by the rules of the C1's scan

- Status: accepted
- Date: 2026-12-14

## Context

The user printed on the O1, laid the material on the X1, and asked the chat to cut around the print. It took 24 minutes and two corrections. `cut_scan` only took the last scan of the C1. On the X1, the agent had to trace the print from the photo by itself, and the lines missed it.

The C1's scan finds the print well: the sheet is what the mat doesn't show, and print is what is clearly darker or more colourful than the sheet's own colour. An X1 photo differs in two ways:

- the material lies on the honeycomb, not on a mat of one colour;
- a hole or a holder on the material shows something that is no print.

The O1's scan shows a board of one grey, much like the C1's mat.

## Options

Where the cut around print comes from:

1. A tool of its own for each device, each with its own rules.
2. One tool, `cut_scan`, which takes the C1's scan, the O1's scan or the photo under the drawing (`from`), with the same rules for the print, the margin, the shapes and the group.

How the sheet is found on an X1 photo:

1. Clear the honeycomb by its colour, as the C1's mat is cleared.
2. Find the material as a photo of the bed finds it, and take as the sheet all that each piece surrounds. A gap that shows something lighter than the material is no print: the walls of the honeycomb through a hole, or a white holder.

Where the X1's window has the button:

1. Always.
2. Only while a photo of the X1 lies under the drawing.

## Decision

Option 2 each time.

- **One tool.** `cut_scan` takes `from`: `c1`, `o1` or `photo`. Unless given, it picks:
  - the X1's photo, where one lies under the drawing;
  - the O1's scan, where the drawing is the O1's board or a scan of it lies under it;
  - else the C1's scan, as before.

  `fetch: false` still means the photo or scan under the drawing. `run_tools` takes it only with `from: photo` or `fetch: false`, as it waits for no device then.
- **The sheet on the X1.** The honeycomb has two colours, so no one colour clears it; the material finding already knows the bed. A sheet is a piece with all it surrounds, so black print, which the finding takes for a burn, is print here. A gap is no print where at least 15 % of it is 30 grey lighter than the material.
- **The O1.** The O1's scan has its board's grey cleared, as the C1's scan has its mat cleared. The window's button fetches the scan and cuts in one step, as the C1's does. It needs no pairing, as the scan doesn't.
- **The button on the X1** uses the photo or detail photo under the drawing, so it shows only while there is one.

## Consequences

- The window has the same button, *Cut around print*, on all three devices. The chat has one tool for all three.
- On an X1 photo:
  - the print must lie inside the material, not reach its edge;
  - print lighter than the material counts as no print, like the walls of the honeycomb;
  - an engraving of an earlier job is print here, as it is on a C1 scan.
- The lines on the O1's scan lie on its board. The O1 cuts nothing, so the tool says that a laser or the C1 cuts them.
- The X1 photo has been tried only on made-up photos, not on a real X1.
