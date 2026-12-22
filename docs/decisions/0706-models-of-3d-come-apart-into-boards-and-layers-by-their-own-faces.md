# Models of 3D come apart into boards and layers by their own faces

- Status: accepted
- Date: 2026-12-22

## Context

Models of 3D are easy to get: from a CAD app, from pages of models, and since December 2026 from Claude, whose app builds them from a description and exports STL, 3MF and STEP. A laser cuts sheets. Promptline engraved such a model into a crystal and unfolded it into paper, but for wood or acrylic someone had to draw each part again. Decision 0384 left a design that starts in 3D for later.

A file of 3D is a mesh of triangles. It knows nothing of boards, of a sheet or of joints: a box is often one closed body, boards run through each other at the corners, and boards that only touch share edges. An STL doesn't even say where one part ends.

## Options

1. Hand the file to SolidCraft and read its faces back. It needs SolidCraft installed, it makes a body of a mesh only roughly, and it doesn't tell which faces are a board either.
2. Let the agent read the mesh and draw the parts. It takes thousands of numbers through the chat, costs the user's quota, and gets a corner wrong now and then.
3. Take a library that slices for printers, or a boolean one for meshes. They cut layers, but know no boards and no joints, which are most of the work.
4. Read the boards from the faces of the mesh in Promptline itself, with plain functions in the thread of the work.

## Decision

Option 4, `src/shared/flat/`.

- **Bodies.** Points that lie on each other become one, and the triangles that hang together are a body. Round an edge that more than two triangles share, those go together that bound the same material, so that boards which touch come apart.
- **Boards.** Two flat faces that look away from each other, with as much material between them as their outline times their distance, are a board. Its outline is the cut halfway through, with arcs where the file has short lines, and what lies deeper is engraved. The sheet is the thickness that most of the boards have, and a small part that could lie three ways takes that one.
- **A body in one piece** is looked through for every pair of such faces; a place is a board only where both of its faces show, and the body is boards only where these together hold what it holds, within 8 %.
- **Joints.** Where two boards take the same place, they get fingers at a corner, tabs and slots where one ends on the other, and half a slot each where they cross. Of three that meet in a corner, the one that runs on the farthest has it. So the parts fill the model exactly: no two take one place, and nothing is missing. The tests hold their volume against that of the model, for boxes with random dividers too. Where fingers would take a place twice, as where many boards meet in one spot, each board ends at the other instead.
- **Layers.** What is no board is cut into layers of the sheet, across the axis that leaves the least steps with few layers of few parts. A rod is named to buy.
- **In 3D.** Each part keeps its place in the model, however the nesting turns it, so that the 3D view, the assembly guide and the letters take the kit as it stands. All of it is one step.

A model is never made larger or smaller for another sheet without asking: Promptline scales it where the user wants it. That its boards take the thickness of the sheet, with new joints, came with [decision 0710](0710-a-model-takes-the-thickness-of-the-sheet-and-gets-its-joints-anew.md).

## Consequences

A model becomes a kit in a second or two without another program, on every system, in the window and in the chat. A model for a 3D printer, with walls that swell and lean, still comes out in layers rather than boards. Slanted edges are cut upright, and boards that meet at an angle end at each other without fingers, to glue. STEP isn't read: it holds curves and solids, not triangles, and its readers are large; the apps that write it write STL or 3MF as well. A part of another thickness stays out of the 3D view, which knows one thickness for all, until [decision 0713](0713-a-part-says-how-thick-it-is-where-its-sheet-is-another.md).
