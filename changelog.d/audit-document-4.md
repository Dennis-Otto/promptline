### Bug fixes

- Removing an empty plate, or giving a plate a back, takes along which device cuts each plate and which steps are done: before, a print to cut on the C1 went to the X1 once a plate before it was removed, and the plate that slid into its place went to the C1. The engravings of the backs in the 3D view move along too.
- Nesting leaves the parts of a plate of two sides where they are, with the engravings of their back, and says so: before, it laid them onto another plate, and the back was engraved where nothing lay any more. The same goes for a design on such a plate that you personalise for a list of names: its copies are nested, the design stays.
- Nesting no longer gives up where the first plate has no room: parts too large for the piece of material that the camera found, or for the working area of the first machine, go onto the next plate that takes them.
- The frame that finds the blank of a plate of two sides stays on the plate: round a blank at its edge, it lay 1 mm outside the working area of the machine.
- The price in the inspector and of `estimate_price` no longer charges the space between the plates: it took one box around the parts of all plates. A design on several plates gets cheaper, a part of 300 × 200 mm on each of two plates by a third, on six plates by more than half; a design on one plate costs what it did.
- A quote charges the blank of a design engraved on both sides once: it charged the back a second blank, so that a slate coaster of 4 € counted 8 € of material. The time of both sides stays in it.
- A quote reads the assembly time of a guide such as *1:30 h* as 90 minutes, not as 30 hours of work, and also *1 h 30*, *1½ h* and *30 min to 1 h*.
- A row whose first cell is empty, copied from a spreadsheet, keeps its columns in a series of names: its second cell, such as a date, was engraved as the name.
- The copies of a series, of an order and on the pieces of the bed stay where they were laid when a parameter changes, also where the place of the design is a formula: they all jumped onto the first.
- A picture with a clear background keeps its edge when it is made larger, smaller or sharp: a dark line grew round what was cut out, which the laser engraved and the O1 printed.
- The single-line fonts draw ’ ‘ ‚ „ … and ẞ, which phones, macOS and Word type by themselves: *Anna’s* lost its apostrophe and *„Café“* its first quotation mark.
- A picture on a plate of the O1 in a drawing for the X1 is judged by what the O1 needs, 300 dpi, so that one too coarse to print is warned of.
- A PDF of far too many paths says so, rather than *Maximum call stack size exceeded*.

### Performance

- A plate of two sides with many cuts no longer slows every step down: with 2,000 parts, the job of its back took more than a second after each step. Panning, zooming and dragging stay smooth too, as the front turned over is drawn from what was worked out before.
- Peel tabs for a sheet of stickers come at once: 50 stickers froze the window for more than two seconds, 200 for 40.
- A black and white scan in a PDF comes in without holding the app for seconds, and nesting many round parts with *Turn parts* starts sooner.
