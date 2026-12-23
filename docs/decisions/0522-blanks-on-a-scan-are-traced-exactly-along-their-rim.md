# Blanks on a scan are traced exactly along their rim

- Status: accepted
- Date: 2026-12-15

## Context

The O1 prints onto blanks that lie loose on its board: keychains, coasters, night lights of clear acrylic. Its scan shows the board at 10 pixels per mm. Until now Promptline found the material on it as on the C1's scan: the board's grey left out, a mask of cells of 0.5 mm, and outlines smoothed from the mask. That outline followed the blank only to about a cell, rounded its corners, and missed clear acrylic, whose inside shows the board. On a scan of a night light of clear acrylic, the chat then drew the outline by hand, and it didn't follow the rim either.

The user asked for the outline to follow the blank exactly, whatever lies on the board: wood with grain; white, coloured, black and grey card; metal and mirror acrylic; frosted, clear acrylic and glass; material with a protective film and bubbles under it; leather, cork and slate; material with holes; material printed or engraved before; several pieces, also touching.

What a scan of the O1 shows at a blank's rim, from one real scan of the large board with a clear arch on it, looked at in place and never kept:

- The bare board is a flat grey, about 84 of 255, with faint stripes along the rows and columns of the scanner.
- Clear acrylic shows the board through it, about 10 steps lighter, and its rim as a few thin lines: a step of 20 to 43 grey, a band of shadow on the side away from the light, and a dark plateau inside on the other side. On about 12 mm of the rim, where the light crosses over, no line shows at all.
- Opaque material stands out by its colour or its texture; a dark seam or a shadow runs beside it, which is no part of its top face.

## Options

### How a blank is found roughly

1. **The grey of the board alone, as for the C1.** Clear material and material of a grey near the board's are missed.
2. **Several cues at once.** The colour and the texture of each cell of 0.4 mm against the board's, which a ring along the scan's edges measures; the edges round it, at the steepness that the board's own noise sets; what the board knows of itself (its stripes taken out, its print left out); and regions closed by their rims, the gaps of a faint rim closed wider and wider.

### Where the outline lies

1. **On the mask of cells.** At best half a cell, 0.25 mm, and corners rounded.
2. **Across the rim at full resolution.** The rough outline is resampled every 0.2 mm, and the scan is read along the normal at each place, every half pixel. Each place gives the steps of grey that could be the rim. One choice of step for all places together, by dynamic programming, keeps the rim continuous, so that a shadow, a stripe or a speck beside it doesn't pull single places away. A parabola through the steepest sample and its neighbours puts the rim to a fraction of a pixel. A blank of its own colour is read along that colour, so print of another colour out to its edge and a coloured film are read, a grey shadow not.

### The shape

1. **The points of the rim as a polygon.** Noisy, and nothing to say what it is.
2. **Lines and arcs, else smooth curves.** The rim is split where it strays from a line or a circle by more than its own noise, runs are merged and balanced, their joints put where two lines or a line and a circle cross, and a rounded corner between two lines fitted as an arc tangent to both. Where lines and arcs still leave the rim by more than 1 mm, as on a free form, a smooth curve through the rim takes their place, if it comes at least twice as near: a speck of dust on a straight side leaves its line a line.

### A blank that the search misses

1. **Draw it by hand.** As the chat did; it rarely follows the rim.
2. **A click on the blank.** A click on a blank that the search of the whole scan found, or within 1.5 mm of its rim, takes that blank. Where the search missed it, the rim is looked for ever finer, its gaps closed ever wider, until a region closes round the click; a clear blank whose rim shows at a third of its usual contrast is found so, marked unsure.

## Decision

Option 2 in each, in new modules: `blank-find.ts` (cells, cues, regions, the click), `blank-edge.ts` (the rim across), `blank-fit.ts` (the shape), `blank.ts` (the stages, their times), `blank-bed.ts` (the bed). No new dependency.

- **Every scan of the O1's board** is searched this way: *Fetch last scan*, *Start scan*, `fetch_o1_scan`, and the series of [decision 0509](0509-series-on-the-o1s-board-are-placed-by-the-shapes-that-its-scan-finds.md) (`place_on_blanks`, `print_onto_cut_parts`, `make_jig`, `fill_jig`) take the outlines it finds. `set_material_zone` with `find` takes them on a scan of the board too.
- **The top face.** On thick material, the outline is the step from the shadow or seam to the top face, where the print lands, not the outer edge of the shadow.
- **Sure or not.** A blank is sure where its rim showed along 85 % of its outline and the shape lies within 0.15 mm of it (largest 1.2 mm). The sheet and the chat say how many weren't.
- **Trace blank.** In the O1's sheet, *Trace blank* (*Rohling erfassen*) and a click on the blank, or `trace_blank` in the chat with a point or for every blank, trace on the scan under the drawing, the O1's board or the C1's mat. The outline is added as a helper path marked `traced`, and the blank becomes a piece of the bed in place of what was found there, as one step.
- **Refusals.** `put_picture_on_part` and `make_jig` refuse a helper drawn by hand on a scan, naming `trace_blank`: the chat agent follows a refusal where it passes over a description.
- **Live and off the main thread.** The search runs in the thread of the long work, which now tells each stage back to the main process. The canvas shows the outlines orange as found roughly, blue as the rim is followed, green once fitted, on a layer of its own that neither prints nor cuts.
- **The C1.** Its scan at 8 pixels per mm takes `trace_blank` too. The material that a fetched scan of the C1 finds stays as it was, so that cutting around print and the rest of a sheet don't change.
- **Align to print** stays as it was: it aligns a picture to an earlier print, not to a rim.

## Consequences

Measured on synthetic scans of 10 pixels per mm that imitate the O1's (`test/blank-scenes.ts`: board grey and texture, stripes, blur, noise, JPEG, shadows, rims of clear material, the board's print), the outline of a night light's arch, 44 × 50 mm, lies from the true one, as the root of the mean square and the largest, in mm:

| Material | rms | max |
| --- | --- | --- |
| Wood with grain | 0.005 | 0.013 |
| White card | 0.008 | 0.13 |
| Red card | 0.013 | 0.06 |
| Blue card | 0.016 | 0.19 |
| Black card | 0.009 | 0.11 |
| Grey card near the board's grey | 0.088 | 0.30 |
| Brushed metal | 0.111 | 0.41 |
| Mirror acrylic | 0.009 | 0.13 |
| Frosted acrylic | 0.013 | 0.03 |
| Clear acrylic | 0.009 | 0.14 |
| Glass | 0.021 | 0.10 |
| Film with bubbles | 0.076 | 0.32 |
| Leather | 0.085 | 0.39 |
| Cork | 0.033 | 0.17 |
| Slate | 0.028 | 0.13 |
| Printed card | 0.010 | 0.13 |

- The aim, 0.1 mm on opaque material and 0.2 mm on clear acrylic, holds for every class but brushed metal, whose streaks run along its edge, at 0.11 mm. A free form of mirror acrylic lies within 0.22 mm (largest 1.4 mm), where a bump between two arcs is cut short; a free form of clear acrylic within 0.11 mm (largest 0.5 mm).
- A large slab of slate, whose grey lies near the board's, shifts the stripes measured along its rows: its rounded rectangle lies within 0.44 mm. Slate's rim shows along just under 85 % of its outline, so that the search says it isn't sure of any slate blank, also where the outline lies within 0.03 mm.
- On the real scan of the clear arch, the rim was found all round but for the 12 mm where it doesn't show, which the fitted arc bridges. The outline is 7 lines and 6 arcs, the rim lies 0.04 mm from it (largest 0.2 mm), and under 14 small changes of the search's parameters the outline moved by 0.055 mm at most (rms; largest 0.36 mm). The search took about 2 s for the large board.
- Pieces that touch are told apart where a gap or a seam of about 0.4 mm shows between them, a thin one with the blank on both sides or one that reaches the outline; a wide band of print in a grey near the board's is no gap. Pieces with no visible seam stay one.
- Where a scan shows nothing, as round a picture with transparent margins, its edge counts as the scan's edge, so that the board inside it isn't taken for a clear blank.
- A blank laid against the board's own print may take some of it in; the search says when it isn't sure.
- Nothing of this has run on the O1 itself, and nothing has been printed onto a traced outline yet: the window and the docs mark it *Experimental*.

## Update 2026-12-23: full boards, holes and corners

Harder synthetic scans showed three faults of the search, which a test each now holds:

- **Blanks that cover most of the board** came out as one blank of the whole board, such as three coasters of slate or clear acrylic in a row on the small board. The stripes of the scanner are now measured only on squares of 2 mm that are bare board, as the middle of a row across slate jumps between the board and the slate; and a region that shows the bare board at the scan's edges is the board, however much of it is material. The slab of slate above no longer shifts the stripes.
- **Holes** in clear acrylic, glass, mirror acrylic and brushed metal were filled, and the search was sure of it. A patch of the board's look that a rim closes round is a hole where material lies round it on every side, or where the gaps of its rim close only wider than those of the outline; in clear acrylic, faint edges round it are enough. A square hole in glass and a hole under a protective film can still be missed.
- **Corners.** A straight side that took a few points of a rounded corner fitted a circle of some metres better than a line, and its corner came out sharp, up to 2 mm off. Sides that bow no more than 0.1 mm are lines, a bit of curve left over at a corner goes to its sides, and where a shape leaves some of its rim, the rim is followed anew from that shape. Over 90 rounded rectangles of 15 materials, nine in ten outlines now lie within 0.4 mm of the true one at their farthest point, where it was 1.2 mm, and 2 instead of 11 are farther off than 0.5 mm though the search is sure.
