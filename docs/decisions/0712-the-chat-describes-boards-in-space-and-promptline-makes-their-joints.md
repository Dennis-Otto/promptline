# The chat describes boards in space, and Promptline makes their joints

- Status: accepted
- Date: 2026-12-22

## Context

Asked for a birdhouse, the chat drew its parts one by one: each wall with its fingers as the numbers of a path, then the place of each part in 3D with a corner, a facing and a turn. A good model gets that right for a simple piece, at a price: every tooth is a number that it has to work out, and another height means all of them again. A spice rack for twelve jars took Codex 93 seconds and 15 requests, and 69 seconds more to make it 2 cm higher. Boxes had their own tool, all else hadn't.

Since decision 0706 Promptline takes a model of 3D apart into boards and gives them joints by itself, and its tests hold the parts to the model within a tenth of a percent.

## Options

1. More tools for kinds of pieces: a shelf, a birdhouse, an organizer. Each fits a few wishes and none the next one.
2. Let the chat model solids, by a language such as that of OpenSCAD or by SolidCraft, and take the result apart. It asks for more than a board needs, an engine for solids or another program, and rounds what it makes where it samples a field.
3. Let the chat describe the boards themselves, each by its outline from the top, the front or the side and where it lies, and take that model apart.

## Decision

Option 3, `make_board_kit`, with `src/shared/flat/boards.ts`.

- **A board** is a rectangle or a path in one of three views, with its place on the axis that the view leaves out, or the corners of its lower face in space where it leans. So nobody has to turn anything in their head, and one number moves a wall.
- **Boards run into each other** where they meet, both to the outside of a corner. That overlap is the whole order for a joint: `kit.ts` finds it, as in a model from a file, and makes fingers, tabs or slots.
- **One step.** The parts get their names, lie on plates and stand together in 3D. Changing the piece makes it anew: the tool takes all boards again and the ids of the old parts, which go in the same step.
- **What it can't see** it says: a board that touches no other, a hole beyond its board, corners that don't lie in one plane.

The tool is one of those that a chat has from the start (decision 0707), as a piece of boards is what most people ask a laser for.

## Consequences

A piece takes one call of the chat. Measured once each with Codex: the same spice rack came after 41 seconds and 6 requests instead of 93 and 15, with a third of the tokens, and 2 cm higher after 38 seconds instead of 69. A birdhouse of six boards took as long as before, 84 seconds, as Codex went over the plate and the tip of a wall by hand, which joints now leave out. What was drawn on the old parts stays where it was when a piece is made anew, so the chat puts engravings on again. Boards that lean are glued, as `joints.ts` makes no fingers at an angle. A round body, such as an animal, is no piece of boards: `make_flat_parts` takes it as the solid of shapes that the crystal has (decision 0630), draws its surface on a grid (`src/shared/crystal/field-mesh.ts`) and cuts it into layers.
