### Features

- The panel of the layers shows, for each layer, an eye to hide or show it, a lock, its process to choose from a list, and a bin to delete it with its objects. A double click renames a layer, dragging a row moves the layer in the order, and the plus adds a new layer on top. Every change is one step that undo takes back.
- The chat can move a layer in the order (`move_layer`) and move objects from one layer to another (`move_objects`).

### Fixed

- The outlines that the laser cuts or scores lie over every fill on the canvas, whatever the order of the layers, so that a filled shape on a layer above never hides a line that the machine will cut.
