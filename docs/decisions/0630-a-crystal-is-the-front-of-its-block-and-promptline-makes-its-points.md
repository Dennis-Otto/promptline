# A crystal is the front of its block, and Promptline makes its points

- Status: accepted
- Date: 2026-12-20

## Context

The user engraves inside blocks of K9 crystal with the X1 and its UV module of 5 W. xTool Studio's mode *Inner engraving* burns a cloud of points into the glass, which it takes as a PLY of points or makes itself of a closed model of 3D: STL, OBJ, AMF, 3MF, GLB or PLY. The user wants to make that cloud in Promptline from anything that the canvas holds, pictures, texts, SVGs and shapes, as well as from real models of 3D, sent with the chat or described to it, at the size of their own block, in a view of 3D that shows the points in the glass, and with the chat in full control of size and depth. Programs that turn pictures into such clouds exist, but they run apart from Promptline, know nothing of its canvas, and some only make a 2.5D relief of a photo.

## Options

1. A sheet of its own beside the canvas for crystals, with its own objects. It would need tools, history and files of its own, and none of the canvas's: texts, icons, codes, tracing, pictures from a prompt.
2. Hand the drawing to xTool Studio as pictures and let it make the points. Studio makes its points of a picture only as one flat layer or as a relief of its brightness, at no depth that Promptline could show or the chat could set, and none of a text or a shape in 3D.
3. Make the crystal a machine: its artboard is the front face of the block, each object carries how it lies in the glass, and Promptline makes the points itself, shows them and writes the file.

## Decision

Option 3. The machine *xTool X1 · inside crystal* makes the artboard the front face of the block; the artboard keeps the depth of the block, its shape (a block or a heart), the margin of the points from its faces and their distance across and in depth. Every object can carry how it lies inside: flat, extruded, as a relief by its depth map or its brightness, or as a closed body, with the depth of its middle, how deep it reaches, how dense, filled or a shell, and in how many planes. A model of 3D is a picture whose front view the canvas shows, carrying the model itself, a mesh or a cloud of points in a data URL or a solid of shapes that the chat builds, with its turn.

Promptline makes the points in its worker: it rasters each object at the distance of the points, turns the raster into columns of depth, joins them in the block, and lays the points on a grid with an even, seeded jitter, the same each time. The view in 3D, the pictures of the chat and the file show the same points; the file is a PLY in mm with the front face up, as xTool Studio's own clouds of points lie, or a closed mesh of the same block made by a surface net, for Studio to make its own points of.

## Consequences

The crystal takes every tool of the canvas, the history, the project file and the chat, and the chat sets the size and the depth of everything in the glass as it sets anything else. Promptline, not xTool Studio, decides where the points lie, so what the view in 3D shows is what is burnt; xTool Studio must keep the size of the file on import, *Keep size*, which the export says. The points follow xTool's advice of at most 0.1 mm apart and a margin of 1 to 2 mm, but no X1 has engraved them yet. The view in 3D shows at most 2 million points, evenly thinned; the file holds every point up to 6 million, and past that the view and the chat warn that points were left out.
