### Added

- **A faster chat: many changes in one round.** The chat puts many small changes into one call, such as twenty names, ten moves and an align, rather than one round of the model each, which made you wait most. The canvas shows each change as it happens, the chat shows the call as one row with what it does, and the history keeps all of it as one step, which one undo takes back. Where one change fails, the others are taken back too, so nothing stays half done. Shapes, texts, icons and groups that the chat adds also tell it where they lie, so it places the next one without measuring first.

- **Quick answers to a click.** A click on an answer that the agent offered, such as *Öffne es in xTool Studio*, goes to the fastest model when it only goes on with what is there and the chat runs a model that you chose, and to Codex at low effort, so that the chat answers sooner.

- **A chat that hangs says so.** Where the agent says nothing for a minute, the chat shows *Keine Antwort seit 60 s* with *Erneut versuchen* and *Abbrechen*. Trying again goes on from what the agent had already done to the drawing.

### Changed

- **The chat reads large drawings in less time and context.** A drawing of 150 objects or more, such as a traced picture or an SVG import, now comes to the agent as its layers and groups with counts and boxes, and the agent lists the objects it needs a page at a time, with only the properties it asks for. A picture never comes with its pixels any more, which made a single answer several megabytes large: a traced drawing of 600 paths with a photo went from 4.7 million characters to 2,300 for the summary.
