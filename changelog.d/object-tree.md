### Features

- The panel of the layers lists the objects of each layer below it, the top first, with the icon of their kind and their name, and each group as a folder that folds. A click selects an object, or a whole group, and Shift adds to the selection; a double click renames an object or a group; dragging an object moves it above another, into the other's group, or onto a layer.
- Groups: Ctrl+G (⌘G) groups the selection on the layer of its top object, Shift+Ctrl+G takes it apart, both also in the context menu. A click on the canvas selects a group as one; the tree reaches each member. The SVG export keeps groups as groups with their names.
- Names are aliases: no two objects or groups share one, and the chat calls objects by their id or their name, groups them with `group_objects` and takes groups apart with `ungroup`.
