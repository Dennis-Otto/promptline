### Bug fixes

- A part with holding tabs and a hole too small for them no longer goes missing from the file for xTool Studio and from the DXF: the small hole is cut whole, and the part keeps its tabs.
- A jig for blanks whose top lies lower in the middle, such as the head of a cat, a heart or a letter V, has their pockets again, no longer round holes of 10 mm.
- The prints in the pockets of a jig and on equal blanks are all as large: some came out a tenth smaller than the others.
- Construction lines that are joined stay a construction line: they became a line that the laser cuts.
- The template for a cap no longer cuts the base of its notch twice.
- A gradient on a traced picture of very many points no longer breaks the canvas and the export as SVG.
- Upright photos of a phone come in upright: they were squeezed into a lying frame, on the canvas and in the engraving.
- Objects placed in the free space keep off the areas kept free, such as a clamp, where the check then found them.
- *Place* of how many more fit lays the copies on the plate that the part lies on, no longer all on the first.
- A formula such as `max(10,5)`, which took the comma for a decimal comma and gave 10.5, is refused with the semicolon that parts its values, and the window says why a formula is refused in German too.
- After *Order the cuts inside out*, a box and a kit still take a measured kerf, keep the outline of each panel under its name when their numbers change, and go together in 3D as before.
- An object that follows an ellipse stays where it is dropped beside it, where it jumped along the ellipse.
- The words on a card or an envelope stay in the middle of its front when its size or its fold changes, smaller where they no longer fit: they stayed where the front was, even beside the card.
- A tag that stands upright, higher than wide, has its hole in the middle at its top, where it lay outside the tag.
- A text made much larger on the canvas goes into the DXF and the file for xTool Studio with smooth curves, no longer in lines of several mm.

### Performance

- The check of a drawing with long lines aslant, such as slats turned across the bed, takes under a second where it took up to 16, and a plan of many metres, as a DXF brings it, is checked too, where the check failed.
- A living hinge of thousands of slits, or a hatch of a DXF, no longer freezes the window for seconds at each change while it is selected, and thousands of lines join at once.
- The preview of an iron-on template with printed pieces, such as a set of round badges, shows in about a second where it took five.
- The preview of an inlay of hundreds of shapes shows many times faster, half a second for 500 shapes with their numbers.
- Finding a free place on material that the camera found, such as slices of a branch, takes a moment where it took seconds.
- Each step of a drawing with many objects that follow a side or keep a centre leaves them alone where their side stays, instead of moving each four times to where it is.
- Undoing a long move with the arrow keys of a thousand objects is immediate, where it took seconds.
- A page of text breaks into two or three lines that fit a shape at once, where it took seconds.
- The first check of small, fine paths, such as traced ornaments of a few mm with thousands of points, takes well under a second for fifty of them, where it took up to 40 seconds.
