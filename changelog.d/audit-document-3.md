### Bug fixes

- *Clean Up Paths* keeps the outline that cuts a part out beside an engraving of the same shape, and every module of a QR code drawn as squares: it took them for lines drawn twice. It leaves locked paths alone, and no longer stops with an error where a circle touches the corner of a line.
- The inspector and *measure* say that two parts overlap where one lies on a plaque with a frame engraved on it: they gave a distance.
- What goes into the free space of a plate that is made on another machine than the artboard, such as the board of the O1 in a project for the X1, lands on that plate, and *measure* tells its free rest: both took the size of the artboard.
- A PDF with a path of thousands of curves, such as a traced picture or a map, comes in, where the import stopped with "Maximum call stack size exceeded".
- *Align to print* finds photos that fill their frame, also on a light board, where it said that the scan shows nothing like them, and no longer tells a residual where they lie exactly. It takes about half the time.
- The check no longer says of every PNG on transfer paper for light fabric that it can't be mirrored: the window and the chat checked without its pixels.
- A shape whose gradient was taken away no longer looks burnt all over in the preview on the material.
- Choosing a material without a kerf takes the kerf of the material before away from the layers that cut, which the export made up for.
- A preset named like the id of another, such as *Preset-2*, no longer makes that one vanish from the library.

### Performance

- Selecting two large groups, such as two imported drawings, no longer freezes the window for seconds to minutes, nor does each move of them.
- *Clean Up Paths* takes a third to a tenth of the time on drawings of many shapes that stand apart.
- A step that adds many layers or groups with their objects, such as a material test or a template, takes a twentieth of the time in a drawing of thousands of objects, and so does taking it back.
- Changing the mask of a print pass, dragging its picture and showing the prints on the material take a fraction of the time, as do the masks of a picture at its full size when it is sent to xTool Studio.
