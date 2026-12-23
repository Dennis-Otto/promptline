### Bug fixes

- The material preview shows what the laser makes: a white or light area burns like any dark one, a line without an area is as thin as the beam however wide it is drawn, and a picture on a layer that cuts or scores isn't there. Before, the white background of an SVG looked like bare material and then burnt whole.
- An engraved picture that changes its size is engraved again at once, in the same step. Its dots grew or shrank with it before, so that the laser burnt them too far apart or on each other.
- A picture in the material preview lightens slate, acrylic and anodised aluminium, as the laser does, and shows in the brown of the burn on wood. What the O1 prints, and the C1 with its ink, keeps its colours.
- The check warns of what the laser makes otherwise than the canvas shows it: lines to engrave drawn 1 mm wide or wider, white or light areas to engrave, and pictures to be cut or scored. The agent hears of them after its turn as well.
- An object without a fill and a stroke shows on the canvas as a hairline in the colour of its process: it was invisible, but the laser cut it.
- Corners rounder than half of a side stay round in the SVG, as on the canvas, rather than oval.
- An image that is still loading in one tab never shows the picture of another tab in its place.
- The photo of the bed under a plate of another machine is veiled beyond that plate, not beyond the size of the first.
- The canvas draws on where the graphics card resets just as the window changes its size. It failed with an error before.

### Performance

- Closing a tab frees the memory of its pictures, up to 192 MB.
- Zoomed in, the material preview of a large drawing draws only what the window shows, as the drawing itself does.
