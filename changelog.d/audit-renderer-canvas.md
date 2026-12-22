### Bug fixes

- **Parts and holes come out in their size again.** The files for xTool Studio, SVG and DXF make up for the kerf of the laser on the right side of each line: a part grows by half the kerf all round, and each hole in it shrinks by it, also a hole drawn as a shape of its own, such as the bore of a wheel. Holes that ran the same way round as their part were missing in the file, so that the laser didn't cut them, and holes of their own came out larger by twice the kerf.
- **Holding tabs stay in the files for the laser.** A layer with a kerf, as every material sets one, lost the tabs of its parts in the file, so that the laser cut them loose.
- A hole narrower than the cut stays as it is drawn rather than going missing, and the kerf comb of the parts keeps its slots as drawn, so that it tells the kerf.
- Exporting or opening some objects alone keeps their holes holes.
- **A click takes what lies under the pointer.** A contour or a ring of ticks drawn as a path took every click in its box, so that nothing in it could be picked: in the sample project, half of the clicks on a line took another shape. A path is now picked by its line and its fill, and inside it only where nothing else lies. A flat ellipse and an enlarged text no longer take clicks far beside them.
- **The arrow keys and a drag move a selection as one.** Each object was put onto a tenth of a millimetre by itself, so that a hole in the middle of its part no longer sat in its middle after one press of an arrow key. A step of less than 0.05 mm in the settings now moves as far as it says, and so does a place typed in the inspector.
- Shapes united in a variant stay in that variant, helpers united stay a helper rather than being cut, and a part keeps its holding tabs when it is united with another. The same goes for contours, outlined strokes, joined letters and the bridges of a stencil.
- A stamp made of a group takes the empty group away.
- A double click on a side of a path adds the point where it was clicked, on a side of any length and at any zoom. On long sides it landed up to a tenth of the side away, or nothing happened.
- The grid reaches the right edge of the X1's working area at any zoom, where it ended at 400 mm once its lines lay 0.1 mm apart, and the grid of a plate for another machine ends at the edge of its sheet.
- A text that Tesseract can't read, as without its language data, says why at once. The chat waited five minutes, and the window said that its canvas couldn't start.
- The crystal in 3D shows again by itself after the graphics card started again.

### Performance

- The window no longer stands still while a file for the laser makes up for the kerf, for which a detailed design took seconds, nor while letters get the bridges of a stencil or are joined: a stencil of 60 letters took five seconds in the window. Workers do it beside it, and a stencil takes a sixth of the time.
- Snapping to the points of other objects keeps up with the pointer in a drawing of 10,000 objects. With many detailed paths, each move of the pointer took a tenth of a second, and the first after each change over a second.
- *Change only this* takes a few megabytes for its steps to undo, where a large photo took over a gigabyte, and undo goes back to the first mark.
