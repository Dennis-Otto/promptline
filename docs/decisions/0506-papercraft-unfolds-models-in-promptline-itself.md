# Papercraft unfolds models in Promptline itself

- Status: accepted
- Date: 2026-12-15

## Context

The user wants paper models of 3D shapes for the C1 and the X1: a model of a shape, a file, SolidCraft or the drawing's 3D view, unfolded into a net with glue tabs, folds told apart and numbers on the edges, nested onto the sheets of the machine, in the window and in the chat. Programs of papercraft make such nets, but they run apart from Promptline, Promptline can't ship them, and their nets know nothing of the C1's scoring pen or the X1's perforation. Promptline takes no GPL or LGPL code.

## Options

1. Hand the model to an outside program and read its net back. It needs the user to install it, and it can't follow the sheet, the machine and the live canvas.
2. Take a library of unfolding under a licence that fits. It would still need the tabs, the numbers, the sheets and the machines around it, which are most of the work.
3. Unfold in Promptline itself: a greedy spanning tree over the faces, laid flat fold by fold with a test of overlap, split into pieces where it must, tried in several ways and scored.

## Decision

Option 3. Promptline cleans the model, simplifies a detailed one by edge collapses of least quadric error, merges the triangles of one flat side into faces that stay disks, and unfolds it in the work thread: from twelve starts and orders it lays face after face beside one laid, along its longest edge first, and puts a face that would overlap, or that the sheet can't take with the piece, into a new piece. A cut that would end in a corner where the model curves too little for a tab folds there instead. The ways are scored by pieces, then tabs without room (or, to fit the sheet, the size it allows), then the length of the cuts. The tests fold each net up again: every corner lies where the model has it, nothing overlaps, and each cut edge has one tab.

Each cut edge gets one tab, on the side where it keeps inside the face it is glued under and clear of its piece: trapezoids of several heights and angles, or wedges with a slit where two cut edges meet. The paper is drawing objects in layers by what each machine does: the C1 cuts, scores the folds and prints the numbers and faces; the X1 cuts, engraves the folds lightly or perforates them, and engraves the numbers; the O1 prints everything. Mountain and valley folds have colours of their own. The pieces show on the canvas as they are laid, are nested by Promptline's own nesting with half turns, as each lies turned to fit the sheet already, and are one step.

## Consequences

Papercraft needs no other program, works on every system, and follows the sheet and the machine. The unfolding is greedy and doesn't find the fewest pieces of every model: a long, curved model may take a piece more than a slower search would. Very small faces of a detailed model get small numbers; the simplification keeps them few. Models are read in mm; a file in other units comes at the size asked.
