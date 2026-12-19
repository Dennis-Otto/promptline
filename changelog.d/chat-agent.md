### Performance

- **Searching a long chat no longer holds up the window.** The search reads the older part of
  the chat that is not drawn yet once, a little at a time, so that the window stays free while
  you type; the next and previous match come at once, and going to a match far up draws the
  chat up to it in one go.
- **The agent reads a large drawing in pages it can take.** `export_svg` names each picture by a
  key with its size instead of holding all its data, 39 MB in a large project, and says how
  to read less where the SVG is still too long; `list_parts` lists
  150 parts at a time and `list_plates` the first 200 objects of a plate, each saying how to
  get the rest. `get_view` no longer draws the canvas
  anew when it changes nothing, a wait of seconds in a large project, and the comparison of the
  raster methods no longer sends the window the whole drawing with all its pictures.
