# An answer of the agent goes back as one step, with what came after it

- Status: accepted
- Date: 2026-12-13

## Context

An answer of the agent often makes many steps: three parts, a nesting, a move of each name. Until now, the row under the newest answer offered **Keep** and **Discard**, which took back as many steps as the agent made, and only while no other step lay on top of them. The row went once the chat went on, so an older answer could only go back step by step with undo, past the steps that came after it. The user asked for one button under each answer that changed the drawing, which takes all of its changes back in one step, with redo bringing them back.

An answer can be followed by steps of the user or of a later answer. The history is a stack of steps, each with its inverse, so a step of the middle can't simply go: a later step may move a part that the answer added.

## Options

1. **Only the newest answer,** as before: simple, but the row of an older answer would offer nothing, the most common wish after a few messages.
2. **Take back only the steps of the answer, and leave the later ones:** each later step would have to be replayed on a drawing without the answer. A step that touches a part of the answer would fail or do something else than it did, and the result would be a drawing that nobody made.
3. **Take back the answer with every step after its first, as one step:** where later steps exist, ask the user first, and say how many. The steps go into one step of the history, whose inverse is theirs in reverse order, so undo, redo and the list of the history treat it as any other step.

## Decision

Option 3. It is the simplest rule that is always safe: the drawing after it is always one that existed, the one before the answer, and **Bring Them Back** or redo restores exactly what was there. The question tells the user what else goes, in one sentence, and **Cancel** keeps everything.

The history marks the steps of each answer by its id in a weak map, so the steps themselves stay as they were, and the chat keeps the id in its entry *changes*. The row under each answer asks the history where its steps stand: done, taken back and next for redo, or gone. A project opened again starts a new history, so its rows only say how many steps the answer made.

## Consequences

- The row under an answer follows the history at once, in the window and on the phone, also after undo, redo and a click in the list of the history.
- **Keep** leaves the window: the steps stay anyway. The bar of the phone keeps it, as it only closes the bar there.
- A merged step can't be split again. Undo of single steps inside an answer goes on as before, with undo, as long as the answer wasn't taken back as a whole.
