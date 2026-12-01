### Features

- The text tool writes: a click puts a text where it is, and the inspector takes its words at once, selected to type over, and its size in mm. Promptline brings its font, Inter, and keeps the outline of each text, so that the canvas draws it, the handles and the inspector move, scale and turn it, booleans and contours take it in, and the SVG export writes it as a path, as xTool Studio needs it. The title of the welcome document shows now.
- The chat writes texts with `add_text`, and changes their words or their size with `update_object`.

### Changed

- Promptline brings two new packages: opentype.js (MIT), which reads the outlines of the glyphs, and Inter from Fontsource (SIL Open Font License 1.1), the font.
