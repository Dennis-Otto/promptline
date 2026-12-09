### Added

- **Fill holes and remove parts of a path.** A right click on a path or a text with holes offers to fill them all, or only the hole under the pointer, so that an outlined star or a ring becomes solid; a right click on one part of a path of several removes that part alone, such as a speck that tracing left. The chat does the same with `fill_holes` and `remove_subpaths`, all at once, at points or below an area, and says why where nothing changes. Break apart can make each hole a path of its own too.

- **Clean Up Paths.** One command in the context menu of paths, or `normalize_paths` in the chat, turns the parts of paths so that their holes stay open, joins open parts whose ends meet, and takes away lines that lie on others, an outline drawn twice or a line along another, so that the laser runs along each line once; right after it, it checks that no such line is left.

- **Smooth Paths.** One command in the context menu of paths, or `smooth_path` in the chat, makes the steps of pixels and jagged lines smooth curves, true arcs and circles within a tolerance in mm, keeping corners, small parts and patterns such as teeth as they are.

### Fixed

- **Holes stay holes when shapes combine.** Subtract made the hole of a ring, but the canvas, the preview and the export filled it again, and a union of a shape with holes, such as a name with its letters cut out, lost its openings. Unite, subtract, intersect, exclude, contours and outlined strokes now keep every hole open. Many shapes combine about twice to five times faster, and the window has a minute rather than ten seconds before the chat hears that it didn't answer. Where nothing would change, the chat learns why: the shapes don't overlap, a line has no area, a picture or a text has no outline, or a contour inside leaves nothing of shapes that thin.

- **Drawings that fill by even and odd keep their holes.** An SVG whose fill rule is even/odd, in an attribute, a style or a class, as many programs write it, no longer comes in as black balls: the holes stay open on the canvas, in the SVG and in the project for xTool Studio, every inner outline stays a line to cut, and on a layer that cuts or scores the drawing comes in as lines without a fill. A project of xTool Studio that fills by even and odd keeps its holes as well.

- **Traces of small pictures without steps.** A picture of few pixels is traced, and vectorized, at its own pixels made up to four times larger instead of as blocks, so that a circle comes out as a true circle and curves without the steps of the pixels; where steps are left, the chat hears of them.

- **Sizes of curved shapes.** Dimension lines measure a curved shape, such as a heart or a bauble, by its outline, as the laser cuts it, and no longer by the handles of its curves, which made them longer than the shape; an SVG file placed at a size measures that size, and lies where it was placed. Where the chat sets the width or the height of a path, a circle or a text, it scales it, where it failed before.
