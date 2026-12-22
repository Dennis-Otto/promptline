### Bug fixes

- *Clean Up Paths* keeps the outline that cuts a part out beside an engraving of the same shape, and every module of a QR code drawn as squares: it took them for lines drawn twice. It leaves locked paths alone, and no longer stops with an error where a circle touches the corner of a line.
- The inspector and *measure* say that two parts overlap where one lies on a plaque with a frame engraved on it: they gave a distance.
- *Align to print* finds photos that fill their frame, also on a light board, where it said that the scan shows nothing like them, and no longer tells a residual where they lie exactly. It takes about half the time.

### Performance

- Selecting two large groups, such as two imported drawings, no longer freezes the window for seconds to minutes, nor does each move of them.
- *Clean Up Paths* takes a third to a tenth of the time on drawings of many shapes that stand apart.
- A step that adds many layers or groups with their objects, such as a material test or a template, takes a twentieth of the time in a drawing of thousands of objects, and so does taking it back.
