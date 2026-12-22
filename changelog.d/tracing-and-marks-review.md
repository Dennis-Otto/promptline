### Features

- **You see what you vectorize.** *Vectorize for the Laser* shows the drawing over the picture as it will be, follows each change and says how many shapes the laser gets to make. A slider sets how dark is dark, and *Automatic* finds it from the picture itself, so that a faint pencil sketch or a photo of a sheet comes out at once.
- **Leave out the specks of a scan** below an area that you choose, in the sheet and in the chat, which also warns of a drawing of more than 2,000 shapes.
- **SVG files with symbols and clones** come in whole: what Illustrator and Inkscape draw again with `use` was left out before.

### Bug fixes

- **Trace in colours finds the colours of a logo.** Red and blue could come out as one purple, the soft edges of each shape as thin rings of their own, which were cut or engraved a second time, and the paper of a photo as thousands of specks.
- **Middle lines are drawn as the pen went:** straight to their ends, sharp at their corners, true circles, and without the hairs that a rough edge left on them.
- **Traced shapes have the corners of the picture.** A rectangle came out with its corners cut and its sides a little slanted, by half a pixel, and a corner whose edges were soft came out round.
- **Selecting the drawing of a traced photo no longer freezes the window.** With 32,000 shapes it stood still for 40 seconds, now for less than half of one.
- A second click on *Vectorize* with *Keep the picture* laid two drawings on each other, which the laser burnt twice.
- The drawing of a picture in a group stays in the group.
- **Part letters never go on a layer that cuts,** where the laser would have cut them through the parts, nor on one that is hidden or locked. The letter of a door cut out of a wall is no longer taken for one of the wall, which lost the door its letter when the wall was lettered again.
- New parts from SolidCraft that don't fit side by side lie in rows; they ran onto the plate beside theirs.
- SVG files that the chat places beside each other on a second plate lie in rows there rather than one below the other, and never on a hidden layer.

### Performance

- A grainy scan is traced into outlines or middle lines in less than half the time, with about half the memory.
