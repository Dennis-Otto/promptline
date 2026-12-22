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
- Bring forward and send backward have keys that every keyboard types: Ctrl+Page Up and Ctrl+Page Down,
  with Shift all the way to the front or the back. Ctrl+] and Ctrl+[ work as before, but a German
  keyboard can't type them; the menus and the shortcuts of F1 show the ones that yours has.
- The sheet of the shortcuts (F1) names every shortcut, also those of the tabs, the settings, *Join*,
  *Paste in Place*, the real size and the search of the chat.
- The history says every step in German in a German window: some fifty were in English or half of each,
  such as those of the O1, the crystal, the jigs, the parts in 3D and the presets.
- The sliders of a picture work again after an engraving that failed, not only after the next start.
- Removing a print of the O1 above the one that you edit no longer moves the brush and the picker to the
  mask of another print.
- The notes of an update stay where you read them while it downloads, instead of going back to the top
  each second.
- A screen reader says each message of the chat once, when it is whole, and what failed or waits for you,
  instead of every word as it streams and the time of a job each second. The dot of a tool says whether
  it is done or failed, and a failed one is a diamond, not only red.
- The menu of a layer also renames it and moves it up or down, so that both work without a mouse: open it
  with the menu key on a button of the layer, or find *Rename Layer*, *Move Layer Up* and *Move Layer
  Down* in the search (Ctrl+K).
- A German window shows the kerf, the power and the speed of a layer with a comma, and says in German
  why the numbers of a hinge or a lock make no kit.

### Performance

- The layers panel stays quick with thousands of objects in one open group, as projects of xTool Studio
  bring them: a step took 1 s with 3,000 of them and almost 3 s with 10,000, and takes 0.03 s now.
