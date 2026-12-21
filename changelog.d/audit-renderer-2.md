### Bug fixes

- *Save as Preset…* now keeps all that the laser does on the layer: the lines per cm, the DPI, the time
  on each dot and the beam as well, not only the power, the speed and the passes. Presets for areas and
  pictures that you saved before lack those four: choose each on a layer once, set its lines or its dots
  and its beam, and save it again under the same name.
- A change in the sheet of the materials, such as another thickness, no longer deletes those values from
  the material: the lines, the dots and the beam that the chat gave its standard values stay.
- The menu of presets of a layer shows the preset whose dots, lines and beam the layer has, too: of two
  presets that differ only in them it showed the first, which you then couldn't choose, and renamed or
  deleted that one.
- A numbered list of the agent keeps its numbers where blank lines lie between the items, so that you
  can answer with the 2: it showed 1, 1, 1. A list right below its introduction, more lines and lists
  within an item, and lines of code show as such too, in the window and on the phone.
- The sheet of hinges and locks keeps the thickness, the play and the kerf that you typed when you
  choose another kind: it went back to the thickness of the drawing, so the parts didn't fit. The sheet
  of the material test keeps the size of a cell, the gap and the title, and *Test* of the push in the
  sheet of the phone keeps an address that you haven't saved yet.

### Performance

- The layers panel stays quick with thousands of objects in one open group, as projects of xTool Studio
  bring them: a step took 1 s with 3,000 of them and almost 3 s with 10,000, and takes 0.03 s now.
