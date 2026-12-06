# Promptline moves the X1 to measure where the user clicks

- Status: accepted; it settles the red dot of [0231](0231-promptline-moves-an-xtool-device-only-after-the-user-confirms.md); what it measures changed by [0306](0306-the-red-dot-gives-the-height-as-xtool-studio-shows-it-and-asks-in-a-window-of-its-own.md)
- Date: 2026-12-06

## Context

[0231](0231-promptline-moves-an-xtool-device-only-after-the-user-confirms.md) let the red dot of the X1 measure only where the head stood, and Promptline sent no move of its own. So the user measured twice: the empty bed under the head, then the material, after moving the head by hand. That is two steps more than in xTool Studio, where the user clicks *Measure*, then a point on the picture of the bed; the head moves there, the red dot measures, and the head moves back.

Read in its code, xTool Studio measures like this. The bed goes down to zero first. The red dot measures a block of the X1 at a fixed place as its reference, then the point, beside which the head stands by the offset of the dot, which the X1 keeps in its configuration. Where the point lies more than 40 mm below the dot, the head goes home, the bed rises until the material lies 5 mm below the reference, and the dot measures again. The thickness follows from the distances and the constants that the X1 keeps in a file of its own. Measure mode then goes off and the head home.

## Options

1. Keep the two measurements where the head stands, as 0231 has it.
2. Measure where the user clicks on the picture, as xTool Studio does, with its moves of the head and the bed, after the message box of the system asks.
3. Measure where the user clicks, but only where the dot can measure without the bed rising.

## Decision

Option 2. *Measure Thickness* in the sheet of the X1 gives the click to the picture, where the cursor becomes a cross and a hint says what to click; Escape or *Cancel* gives it up. The main process asks in its message box, as in 0231, and then measures as xTool Studio does: the same requests, speeds, places and constants, the bed rising only while the head is home, and measure mode off and the head home whatever happens. Unlike xTool Studio, Promptline then lowers a risen bed again, beneath the head at home. A point beyond the reach of the dot is refused before anything moves, and so is any measurement while the lid is open, as far as the X1 says.

## Consequences

- One click on the material measures it, as in xTool Studio; the field of the sheet takes the thickness.
- Promptline now sends moves of the head and of the bed, which 0231 left out. They stay within what xTool Studio sends for the same measurement, and none fires the laser or starts a job.
- A photo after a measurement sees the bed where its camera expects it, as the bed goes back down; the message box says that nothing on the bed may stand higher than the material at the point, since the head passes over it with the bed raised.
- Option 3 would fail on thin material, which lies far below the dot unless the bed rises.
- None of this has run on an X1 yet. Tests on a simulated X1 check the order: the bed rises only with the head home, and the material never comes closer to the dot than the block of the reference.
