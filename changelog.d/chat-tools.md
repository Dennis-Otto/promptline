### Added

- **The chat measures, scales, and names groups.** The chat measures what is drawn without adding anything: the size of objects, groups and layers by their outlines, the outer diameter of a round part such as a bauble without its hanger, how far apart two parts are, and the largest free rectangle of a plate, and dimension lines tell it the numbers that they show. It scales any object, a group or a layer by a factor, to a width or a height, or to the diameter of its round part, about its middle, a corner or a point, each part on its own if you like, and mirrors and turns them, in one step; it sizes and places a path, a circle or a text as it does a rectangle. It places SVG files and vectorizes pictures at the width, the height or the outer diameter you ask for, rather than by the longer side with the hanger. It changes all objects of a group or a layer at once, such as the stroke of every part on the cut layer, in one step that one undo takes back. With two parts selected, the inspector shows how far apart they are, and with a round part selected, such as a bauble with its hanger, its diameter Ø, which you can type to scale it about its middle. The chat names a group, such as one that an imported SVG or a vectorized picture became, wherever it names objects: it removes, aligns, repeats, moves, nests by count, dimensions and previews the group with all its objects, and a group that loses its last object goes with it. Where a name is unknown, the chat learns at once which groups, layers and objects there are.

- **The agent looks closer.** The agent sees a region of the design at full resolution, only some objects or groups, the outlines in the colours of their processes, or the design over the photo of the bed, so that a gap of 1 mm shows before it calls a design done.

- **Checkpoints.** Keep a checkpoint in the history panel, and a click on it brings the drawing back as it was, as one step that undo takes back, however much happened since. The chat keeps them too, before a risky change, and goes back to one at once instead of undoing step after step. Checkpoints stay with each open document while Promptline runs.

- **Remove a layer from the chat.** The chat can remove a layer, with its objects or after moving them onto another layer, as the bin and Merge Down of the layers panel do.

- **The agent checks before it says done, and makes a design for other names.** The agent looks at each place up close before it calls a design done, keeps clamps free, decides where you tell it *selber*, and makes the same design anew for other names, one as a sample first.

### Fixed

- **No empty layers left behind by the chat.** A layer that the chat made, such as that of a picture it placed and then vectorized, goes with the step that empties it, which undo brings back; the layers you made stay.

- **The agent hears only what it got wrong.** After a turn, the agent hears only the new findings that it made, each with its place, never one that a template brought or that you left as it is, so that it no longer changes geometry that is meant so.
