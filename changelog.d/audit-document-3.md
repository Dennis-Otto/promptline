### Bug fixes

- *Clean Up Paths* keeps the outline that cuts a part out beside an engraving of the same shape, and every module of a QR code drawn as squares: it took them for lines drawn twice. It leaves locked paths alone, and no longer stops with an error where a circle touches the corner of a line.

### Performance

- *Clean Up Paths* takes a third to a tenth of the time on drawings of many shapes that stand apart.
- A step that adds many layers or groups with their objects, such as a material test or a template, takes a twentieth of the time in a drawing of thousands of objects, and so does taking it back.
