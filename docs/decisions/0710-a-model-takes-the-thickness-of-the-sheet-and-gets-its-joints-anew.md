# A model takes the thickness of the sheet and gets its joints anew

- Status: accepted
- Date: 2026-12-22

## Context

A model of 3D is drawn for one sheet: its boards are as thick as that, and so are its fingers and slots. Wood is seldom as thick as a file wants it, and most people cut what they have. Since decision 0706 Promptline takes a model apart by its own faces, said that its joints don't fit another sheet, and offered to scale the whole model. A box for 3 mm out of 5 mm plywood then came two thirds larger, which is no answer for a box that has to hold something or stand on a shelf.

## Options

1. Leave it at the note. The user draws the joints again or buys another sheet.
2. Scale the model until its boards fit. It keeps every joint exact, and it changes the size.
3. Move only the walls of the slots and the ends of the fingers by the difference. It needs to know which edge belongs to which joint, which a file doesn't say, and it breaks where three boards meet.
4. Forget the joints: give each board back all that lies in its plane, make it as thick as the sheet, and make the joints anew, as for a model that has none.

## Decision

Option 4, in `src/shared/flat/resheet.ts`, on unless the user turns it off. Option 2 stays as *By its boards*.

- **What a board holds.** Its own outline and the cut of every board that touches it, halfway through it, become one area (`union.ts`). The ends of others in its slots and between its fingers fill it up again.
- **Which face stays.** The face that looks out of the model stays where it is, so that the outside keeps its size and the rooms get larger or smaller. A board between others keeps its middle, and one that lies on another, as a sign on a wall, moves with it.
- **Whose place it is.** In the strip that another board runs through, a point belongs to a board that goes on to both sides of it. Where a board became thinner, the one that ends at it reaches as much farther. All else is shared, and `joints.ts` gives it fingers, tabs and slots as it does for a model without joints.
- **When not.** Only a model whose boards touch is fitted. Parts that lie apart in the file keep their joints, and a single thick body is no board to make thinner. Where a board would be lost or two would run into each other, all stay as drawn, with the note that their joints don't fit.

The tests hold it to the model itself: a box with random dividers, in one piece or as parts with fingers, turned in space and without names, has to give parts that together hold what a box of the new sheet with the same outside holds, within 0.1 %.

## Consequences

A model from anywhere fits the sheet at hand, at the size that its author meant. Its joints are Promptline's then, not those of the author: another number of fingers, and fingers where the author had tabs. Rooms change by the difference of the two sheets, so that what has to fit into them exactly needs a look. Holes for axles and screws stay as they are.
