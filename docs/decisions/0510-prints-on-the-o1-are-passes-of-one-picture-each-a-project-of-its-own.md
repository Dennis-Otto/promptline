# Prints on top of each other on the O1 are passes of one picture, each a project of xTool Studio of its own

- Status: accepted
- Date: 2026-12-15

## Context

The user printed a night light on the O1: a photo in colour on the back of clear acrylic, then, as a second print on the same object at the same place, white only behind some areas of the picture. In the chat it didn't work:

- The pictures of the two layers came from the picture model each time, so they never lay exactly on each other.
- The agent traced colours into shapes for the white. Combining them timed out, holes appeared, edges were stepped, and the light middles of stars became holes.
- A shape filled white showed in xTool Studio as an outline, not as white ink.
- The second print was laid by hand onto the scan of the board.

The user asked for layers of a picture on the O1 that are separate prints of the O1, on the same object and the same place, and for varnish, raised print, relief from a depth map, acrylic printed from behind, a white edge kept inside the colour, a preview on the material and UV-DTF stickers with gold foil.

How xTool Studio prints on the O1 comes from the code of its extension DT002, read only:

- One profile per object holds the `inkMode`, whose letters are the order of the inks: `C`, `W`, `V`, `CV`, `WC` (the default), `WV`, `WCV`, `CW`, `CWC`, `CWCV`.
- White and varnish follow the alpha of the picture; pixels with an alpha below 15 print none.
- `isRaised` with `printThickness` (0.1 to 7 mm) builds white or varnish up. `glossType` is `sandBlasting` (matte, the default), `mirrorSurface` (gloss) or `goldStamping` (varnish alone). `whiteEdgeReduction` shrinks the white in mm.
- A relief is the processing type `BITMAP_RELIEF_PRINT` with a depth picture, white high.
- Mirroring is a setting of the whole mode, `imagePrinting`.

## Options

1. **One print with several inks.** One profile with `WCV` and the like. It can't make a mask of white that differs from the picture's alpha, nor a second print after the first is cured and checked, as a night light needs.
2. **Pictures made anew for each layer.** What failed in the chat: they never match.
3. **Traced shapes for white and varnish.** What failed in the chat too, and xTool Studio prints a white shape as an outline.
4. **Passes of one picture.** The picture keeps a stack of passes. Each pass has an ink and a mask, a recipe on the picture's own pixels. Each pass opens as a project of its own, all at the same place, the picture written with the alpha of the mask and the ink of the pass.

## Decision

Option 4.

- **The model.** `Picture.passes` holds the passes, at most 8, and whether all are mirrored.
  - Each pass has an ink: colour, colour on white, white, varnish with a finish, raised white or varnish with a height, or a relief from the picture's depth map. It also has a name, whether it is hidden, and a choke of the white.
  - Its mask is a recipe: a start, colours picked as a magic wand, brush strokes, invert, holes filled, specks removed, grow and smooth, in shares of the picture and in mm. The recipe is kept, never pixels, so it stays small, can be undone and changed, and fits a picture changed later.
  - A picture or a group around one picture has passes, on a plate of the O1 only.
- **The files.** At *Open in xTool Studio* and *Save for xTool Studio*, the work thread renders each pass's mask at the picture's full size. Each print is then a document of its own: the pictures with their pass of that number; the first print also holds everything without passes.
  - The xs export writes the ink of the pass into the picture's profile: `C`, `WC`, `W`, `V`, `isRaised` with `printThickness`, `glossType` with gold's `isDilateGoldStampingEdge`, `whiteEdgeReduction`, and `BITMAP_RELIEF_PRINT` with the depth picture.
  - The files are named "Name – Print 2 (White)". A changed state goes to a new numbered file, as every file of Promptline for xTool Studio does, since xTool Studio only brings the tab of a file that it has open to the front.
  - Mirroring is done on the pixels, so the picture on the canvas stays as the user drew it, and `imagePrinting` stays off.
- **The steps.** Where the X1 or the C1 cuts the plate out after, each print is a step of its own ([decision 0503](0503-a-project-on-several-devices-goes-step-by-step.md)): `printPassesOf` returns the prints, so the bar, the chat, the checks and the price take the same ones.
  - A print's step opens that print alone with its inks; a print's button in the stack opens its step, asking first where the print before isn't done.
  - Each print counts with its own height under the cut: raised ink and a relief by their thickness, the rest by its layers.
  - The ink of the price counts each print's layers of each ink, only where its mask prints. What a mask covers comes from the pixels, which the price can't read at each change, so the main process measures it on a small copy a moment after each step and adds it to that step, keyed by the picture's pixels, its size and the mask. Until a new measure, the last one counts; a mask never measured counts all of the picture.
- **The alignment marks.** Where the X1 or the C1 cuts the plate out after, the three marks of [decision 0504](0504-alignment-marks-lay-the-cut-of-the-x1-or-the-c1-onto-the-print-of-the-o1.md) print with the first print alone.
  - The later prints land on the same object at the same place, so the marks of the first print are already there. Printing them again would stack ink on them and blur them for the X1's cameras or the C1's scan.
  - The marks are objects of the plate, not pictures with passes, and objects other than those pictures print with the first print alone. So the marks need no rule of their own: they go to print 1 at *Open in xTool Studio*, *Save for xTool Studio*, and in the step of print 1.
  - Opening any print's step places the marks first, as decision 0504 does for the O1's step. They frame the picture, whose place is the same for every print.
  - A first print that every picture skips still prints the marks, with the plate's other objects.
- **The window.** The inspector of the picture shows the stack: the presets, a row for each print, and the mask tools of the print being edited. The canvas tints that mask live, or shows all prints *On material* over the board's scan.
- **Aligning.** *Align to print* finds the print on the board's scan by the edges of the picture: within 3° and 12 mm, coarse then fine, and says the residual of a 3 × 3 grid of parts. It is one step.
- **The chat.** `list_print_passes`, `add_print_pass`, `update_print_pass`, `set_pass_mask`, `align_print_to_scan`, `preview_print_passes`, `open_in_xtool` with `print`, and `open_step_in_xtool` for a print that is a step; each button of the stack has its tool in the parity.
- **White is never a shape.** A step of the agent that fills a shape white on a layer that prints on the O1 is refused, naming the passes, as agents don't follow descriptions alone.
- **Experimental.** No real O1 printed passes yet. The stack, the tools and the docs say so.

## Consequences

- A night light, a print of colour, white and colour, varnish over a print, raised white, a relief and UV-DTF stickers with gold all come from one picture, and the prints lie on each other by construction.
- The user prints the files in their order in xTool Studio, the object left in place; between prints, *Align to print* corrects an object that moved.
- The masks are made three times: small on the canvas, small again in the main process for the ink of the price, and at full size for the files.
- The marks of the X1 or the C1 are printed once, with the first print. A first print that failed and is printed again must include them, and its step does.
- The ink of a relief counts its full height all over, the most it may take, as its depth map isn't measured. A picture of 9 megapixels takes about 3 seconds in the work thread.
- UV-DTF is written as a flat print in the mode *UV print*; xTool Studio's mode for a roll of film and its layered spot printing are not written.
- The first real prints decide the choke, the defaults of the presets and the threshold of paper white, by the checklist in [the xTool devices](../xtool-devices.md#o1-with-a-card-on-the-small-board).
