### Bug fixes

- **Parts and holes come out in their size again.** The files for xTool Studio, SVG and DXF make up for the kerf of the laser on the right side of each line: a part grows by half the kerf all round, and each hole in it shrinks by it, also a hole drawn as a shape of its own, such as the bore of a wheel. Holes that ran the same way round as their part were missing in the file, so that the laser didn't cut them, and holes of their own came out larger by twice the kerf.
- **Holding tabs stay in the files for the laser.** A layer with a kerf, as every material sets one, lost the tabs of its parts in the file, so that the laser cut them loose.
- A hole narrower than the cut stays as it is drawn rather than going missing, and the kerf comb of the parts keeps its slots as drawn, so that it tells the kerf.
- Exporting or opening some objects alone keeps their holes holes.
- A double click on a side of a path adds the point where it was clicked, on a side of any length and at any zoom. On long sides it landed up to a tenth of the side away, or nothing happened.

### Performance

- The window no longer stands still while a file for the laser makes up for the kerf, for which a detailed design took seconds, nor while letters get the bridges of a stencil or are joined: a stencil of 60 letters took five seconds in the window. Workers do it beside it, and a stencil takes a tenth of the time.
