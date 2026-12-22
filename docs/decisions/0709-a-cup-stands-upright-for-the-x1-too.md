# A cup stands upright for the X1 too

- Status: accepted
- Date: 2026-12-22

## Context

The O1 prints round a cup on its rotary attachment, and Promptline draws for it on the surface of the cup unrolled, upright as the cup stands: its artboard is as wide as the cup is round. The X1 has a rotary attachment as well, the RA3, and who owns both wants to design for it the same way. xTool Studio lays the two machines out differently: its canvas of the O1 has the way round the cup from left to right, its canvas of the X1 from top to bottom, with the length of the cup from left to right, as the RA3 holds it lying with its motor at the left. The X1 also has more than one way to hold a cup, a chuck that grips from outside or inside and rollers, and in xTool Studio each has rules of its own.

## Options

1. An artboard as xTool Studio shows the X1: the cup lying. What Promptline shows would be what Studio shows, but every text and picture would have to be drawn or turned on its side, a design for the O1 would not fit, and the chat would have to think in lying cups.
2. An artboard upright as for the O1, which the export turns by 90° and the import turns back, with one choice more: which end of the cup lies at the motor.
3. Leave the turning to the user in xTool Studio. Each design would be turned by hand there each time, once the wrong way.

## Decision

Option 2. The machine *xTool X1 · rotary* takes the same cup as the O1's, with how the RA3 holds it: jaws outside, jaws inside or rollers, and the top or the bottom at the motor. The export turns the design so that the end at the motor lies at the left, puts the middle of the artboard half the way round, where Studio draws the axis, and names the mode of the chuck or of the rollers. It asks for the automatic mode of the RA3, in which Studio measures the cup before anything runs, rather than trusting the diameter typed in Promptline.

What Studio doesn't offer round a cup, a cut, Promptline doesn't offer either, and what the RA3 doesn't hold, the check says instead of refusing it, as only the user knows the jaws and the extensions at hand.

## Consequences

A design moves between the O1 and the X1 with one click, and texts and pictures are drawn the way up that they are read. The canvas of Promptline and that of xTool Studio show the same design turned by 90°, which the documentation says, and a wrong end at the motor puts the design on its head, which only Studio's preview shows. Where exactly the cup begins along the canvas is known only once Studio has measured it, so the user checks and moves the design there. A project that comes back from Studio is a straight cup with its top at the motor, as Studio keeps no more. No X1 has run such a job yet: the machine is marked *Experimental* until one has.
