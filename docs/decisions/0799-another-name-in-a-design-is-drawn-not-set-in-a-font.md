# Another name in a design is drawn by the picture model, not set in a font

- Status: accepted
- Date: 2026-12-26

## Context

A user has the sign of a family as a design to cut: a ring, a bar, the word *Familie* and the name in a flowing hand, all of one piece, made by a picture model and traced. They want it as a template in which the name changes and the design stays. A template had two kinds of fields until now, `{Name}` in a text and the numbers of parameters. Neither fits, as the name is no text but a part of one outline, joined to the ring at both sides.

## Options

1. Set the name in a font that looks alike, bend and widen it, and join it to the ring. It is exact and costs nothing. No font has this hand, though, the joints differ from name to name, and the user asked not to depend on fonts.
2. Have the picture model draw the whole sign again with another name, and trace that. The look is right, but the ring, the bar and the holes come out a little different each time, so that no two signs match.
3. Have the picture model draw only the room of the name, given the design as a picture, lay what it drew into that room alone, and trace the whole.

## Decision

Option 3. A path keeps where its name stands and what it says (`lettering`), as shares of its own box, so that it holds in any size. For another name, Promptline draws the outline black on white in a size that the picture model works in, and asks it to remake one region: the frame that the user drew and every opening of the design that it touches. It lays the answer into that region alone, together with what reaches a little beyond it, such as the end of an old letter, and traces the picture with exact circles and lines, as [decision 0794](0794-a-finished-design-is-traced-and-kept.md) has it. The first draft that hangs together in one piece takes the place of the outline at once, as one step.

The template asks for the name as the field *Name*, and so do the phone and the chat. A clear request in the chat, such as another name for the one design of the drawing, runs without the agent, as [decision 0640](0640-what-runs-here-comes-before-a-model-that-the-user-pays-for.md) asks for what needs no agent. The picture model is asked, as nothing on the computer draws a lettering by the hand of another.

## Consequences

A name costs two pictures of the user's plan and a few minutes, where a font would cost nothing. Three names of six to thirteen letters, one with an umlaut and one with a long tail, came out in one piece at the first try, with every circle within 0.02 mm of where it was. A picture model can misspell, so the chat asks the user to read the name, and says so where the design would fall apart. Without a picture model, a template with such a name still comes in, with the name that it has.
