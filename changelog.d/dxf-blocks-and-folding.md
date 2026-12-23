### Features

- **The blocks of a DXF come in:** a hole, a hinge or any other part that a program of CAD keeps as a block comes in wherever the drawing inserts it, turned, scaled, mirrored and in rows, where it stayed out before. Arcs of ellipses come in too, and splines come in as true curves instead of a polygon.

### Bug fixes

- **A cut-out engraved on slate:** inverted, made darker or softer, a picture with a clear background burned that background as well, all of it where it was inverted. What is clear stays clear now in every setting, and *Auto Levels* goes by the picture alone.
- **Folding boxes fit what they are made for:** the length, the width and the height are those inside, where the board took its thickness from them, and the lid is as deep as its tuck needs, where it was twice the board too deep. A box that you made stays as it is until you change one of its numbers.
- **Envelopes close:** the top flap reaches over the bottom one, where a gap showed the card. A new envelope starts for a card of 148 × 105 mm, which fits onto A4.
- **DXF files:**
  - Promptline reads its own DXF of a large drawing again, and any other whose polylines have more than 20,000 points between them.
  - A broken angle no longer keeps the import busy forever.
  - Files in mils, yards, microns and decimetres come in at their size.
  - The points that only shape a smoothed polyline are no corners of it any more.
  - Two layers whose names differ only in capitals keep apart in an export.
- **The check** finds specks and slits smaller than the kerf, such as those of a traced picture, as details too fine to cut.
- **A parameter named *Pi*** counts for every parameter that reads it, in whatever order they were made.
- **Dimension lines** show the layer of the dimensions again where it was hidden, on which new ones stayed unseen.
