### Performance

- **Undo, checkpoints and the steps of plates take less time in a large drawing.** The check no longer reads again the pictures of the objects that undo, a checkpoint or a tab bring back as they were, megabytes each. Finding the layer of every object of a drawing takes one pass over the layers instead of one for each object, which made the cuts, the two sides of a plate, the stickers and the marks slow in a drawing of thousands of objects. Every result stays as it was.
