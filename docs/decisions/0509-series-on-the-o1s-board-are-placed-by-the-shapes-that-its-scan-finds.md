# Series on the O1's board are placed by the shapes that its scan finds

- Status: accepted
- Date: 2026-12-15

## Context

The O1 prints one design onto many things at once: keychains, coasters, tags, and parts that the X1 cut before. xTool Studio offers this as *Batch fill* and *Smart match* on the scan of the board. The user asked for four things in Promptline:

1. **A series on loose blanks.** The scan of the O1's board finds each blank, and the design goes onto each one, fitted and turned as the blank lies.
2. **Cut first, then print.** The X1 cuts the parts of a design, and they lie loose on the O1's board. Each part is told by its shape, also turned and turned over, and its print goes exactly onto it, with no marks and no burnt printed edges.
3. **A jig for series.** The X1 cuts a jig with a pocket for each blank. The O1 prints into all pockets in one job. The jig lies against a corner stop or where the scan finds it, and it is kept as a template.
4. **One sheet for both machines.** A nesting lays the parts within the sheet that the O1's board and the X1 (or the C1) both take, so that print and cut share one layout.

Promptline starts no print. xTool Studio prints, and *Open in xTool* hands the plate over. Studio's files were read only, as an oracle of what it offers; none of its code or data is copied.

## Options

### How a part is told by its shape

1. **Marks printed or cut with the parts.** This needs a camera that sees the marks, and the marks spoil the parts.
2. **The bounding box and its turn.** This is fast, but it can't tell an ell from its mirror image, or two parts of the same box.
3. **The outline itself.** The radial profile about the middle of the area gives candidate turns by circular correlation. Each candidate is then fitted to the outline found, by its points, with and without turning over; the holes decide between turns that the outline alone leaves open.

### Parts that touch on the board

1. **Refuse them.** The user moves them apart and scans again.
2. **Split them.** A blob whose area matches two to four of the parts still to find is eroded until it falls apart, grown back, and each piece matched; the match is then refined on the whole blob.

### A part turned over

1. **Print it mirrored onto its back.**
2. **Leave it without a print and say so.** The user turns it over and scans again.

## Decision

Option 3 for telling the parts, option 2 for parts that touch, and option 2 for parts turned over, with `mirrored: true` printing onto the back where the user wants that. The back of a part cut by the X1 usually shows the burn of the cut, and a print there would be wasted.

- **The scan under its own plate.** Every series takes the newest scan of the board, xTool Studio's or Promptline's own. It lays the scan under a plate made on that board: the plate shown where it is one, else the first, else a new one. The artboard stays.
- **Batch fill.** A design on one blank of the scan already goes onto every blank of the same outline the same way. Every other blank takes it in its middle, turned as the blank lies, made smaller where it doesn't fit and never larger.
- **The prints of the parts.** The parts are the closed shapes of the process cut on the design's plate. A print is an object of the O1's processes whose middle lies on a part; it goes to the part it lies on, as the rule of even and odd makes parts that never overlap. Parts not found, parts turned over, parts that touch and outlines that are no part are each said.
- **The jig.**
  - Each pocket is the blank's outline grown by the clearance (0.3 mm unless given), with a notch at its top to lift the blank out.
  - There are 4 mm between the pockets and 8 mm to the edges.
  - The bottom right corner is cut off so that the jig lies only one way round.
  - An L-shaped corner stop lies in the top left corner of the board.
  - The jig takes as many pockets as fit the sheet that both machines take, turned where more fit.
  - It is one group that keeps its blank, its pockets and its board, so that it fills again after `save_template` and `insert_template`.
  - It is filled where the scan finds its outline, else against its stop. A scan of the other board stays out.
- **The shared sheet.** `nest_objects` takes `sheet`, the machines that one sheet goes into. The sheet is the smallest width and height of their working areas: 330 × 320 mm for the large board and the X1, 330 × 122 for the small board, 304.8 × 304.8 with the C1. The nesting lays each plate no larger than that, from its top left corner, and open corner marks show the sheet. The window has a box beside *Turn parts* for it.
- **Live.** The canvas outlines what the scan found, blue where a print went, orange where none did, and shows each copy gliding onto its place before the one step comes. The window's sheet gives way to the canvas meanwhile.
- **The bar of the steps.** Once prints lie on the parts found, the steps of the cut plate count as done, its print included ([decision 0503](0503-a-project-on-several-devices-goes-step-by-step.md)). The parts lie cut on the board, and their prints go onto the board's plate. So the bar goes on with the board's print, and no print step of the cut plate adds alignment marks. The board's plates hold only prints and helpers: one step on the O1, which *Open in xTool Studio* takes.
- **Refusals.** Without a scan, the tools refuse and say how to get one: `fetch_o1_scan`, or `fetch: true`. Without parts, prints, blanks or a jig they say which is missing. In the window, each refusal is said in the window's language.

## Consequences

- No marks: the parts that the X1 cut need nothing printed or cut for the O1 to find them, and their printed edges get no burns.
- A part turned over takes no print unless asked. The answer says which ones, so that the user turns them over and scans again.
- The matching runs on the scan's outlines in mm. A part that the scan cuts off at the board's edge, or one that lies on a printed design of the same colour as the board, isn't found.
- The scan finds no material smaller than a coin: a blank or a part needs about 26 mm across, and a thin one more.
- None of this has run on a real O1 yet: the sheet tags the four actions *Experimental*. What a real scan of cut plywood and acrylic gives decides the tolerances: 2.5 % of the square root of the area, never under 1 mm.
