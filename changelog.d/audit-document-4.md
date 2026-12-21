### Bug fixes

- Removing an empty plate, or giving a plate a back, takes along which device cuts each plate and which steps are done: before, a print to cut on the C1 went to the X1 once a plate before it was removed, and the plate that slid into its place went to the C1. The engravings of the backs in the 3D view move along too.
- Nesting leaves the parts of a plate of two sides where they are, with the engravings of their back, and says so: before, it laid them onto another plate, and the back was engraved where nothing lay any more. The same goes for a design on such a plate that you personalise for a list of names: its copies are nested, the design stays.
- Nesting no longer gives up where the first plate has no room: parts too large for the piece of material that the camera found, or for the working area of the first machine, go onto the next plate that takes them.
- The frame that finds the blank of a plate of two sides stays on the plate: round a blank at its edge, it lay 1 mm outside the working area of the machine.

### Performance

- A plate of two sides with many cuts no longer slows every step down: with 2,000 parts, the job of its back took more than a second after each step. Panning, zooming and dragging stay smooth too, as the front turned over is drawn from what was worked out before.
