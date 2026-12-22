### Bug fixes

- **Copies keep to their copies.** Duplicate, paste, repeat, *How many more fit*, a jig, prints on blanks and a series put a label that stays in the middle of its plaque, a hole that follows a side, a text on a curve and a pinned point back onto the original, all of them on top of each other. Each now stays with the copy of what it belongs to; one copied without it stands where it was put.
- **A second paste lies beside the first.** Pasting twice laid the second copy exactly on the first, where it looked like one and was cut twice.
- **Break Apart takes shapes apart that only lie in each other's box**, as a star beside a crescent or a part in the notch of an L, and leaves a ring, which is one shape, as it is. The pieces of a helper or of an area kept free stay so, where they became lines to cut before, and keep their tabs; so does a text whose holes are filled.
- **Aligning one object keeps it on its plate.** Centred or lined up alone, an object on the second plate jumped onto the first; it now lines up on the plate that it lies on.
- **Aligning leaves locked objects where they are**, and lines the others up on them, in the window and in the chat.
- **A text on a curve stays in its place when both are moved together.** It slid along the curve a little with every drag. A text along a plaque runs round its outer edge, not round a small hole in it.
- **Low boxes fit together.** The walls of a box whose inside is lower than two thicknesses, such as a tray of 5 mm in 3 mm plywood, and any box with fingers narrower than its material, had corners whose cuts crossed each other. Low walls now meet edge to edge at the corners and stand on the fingers of the bottom; fingers narrower than the material are refused, with the least width.
- **The check measures arcs and curves as far as they reach.** A plate with round corners, a circle or an alignment mark near an edge was reported off the artboard, by up to the radius of its arcs, and the chat aligned such a part that far off. Path data as Lucide writes it, with the flags of its arcs together, had no size at all, so that nothing said that it lies off the artboard or is open.
- **A straight cut is no longer called a part smaller than 0.5 mm**, and a finding about a device, such as material too thick for the C1's mat, stays let stand when the design moves.
- **A path keeps its constraints when it is scaled.** Its fixed lengths and pinned points kept their old numbers, and the next change of a point pulled the path out of shape.
- **The import of DXF takes more files as they are.** Files of thousands of arcs or of very long polylines failed with an error of the program. Slots and circles drawn as polylines lay half off the artboard, parts mirrored in the program of CAD lay in the wrong place, lines that take the colour of their layer came in black, and empty lines at the end made a file no DXF.

### Performance

- **Duplicate, paste and repeat of a large selection take a moment, not minutes.** 3,000 objects took 5 seconds and 200 groups 13, with the window frozen. The same goes for the copy of a layer, for the pen and the shape tools in a drawing with thousands of paths called *Path 1*, *Path 2* and so on, and for designs laid onto many blanks or into a jig.
- **Break Apart and a right click on a traced picture are quick again.** A picture of 5,000 parts took 10 seconds to break apart, and a second for each right click.
- **The check of a sheet with thousands of groups**, such as a sticker each, takes a fraction of a second, where it took four.
- **Ungrouping a large drawing** of 500 groups takes a tenth of a second instead of three.
- **Engraving a large photo is three to five times as fast**, cutting it to a part and clearing its background five times. A photo of 12 million pixels took three to seven seconds for its dots, now about one.
- **Promptline no longer takes more and more memory** while large paths are scaled or changed. 200 paths of 2,000 points took 70 MB more with every step and never gave them back, until the memory was full.
