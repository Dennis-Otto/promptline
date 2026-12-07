### Performance

- **Edits stay quick in large designs.** The check for the machine runs in a worker a moment after the last change, instead of in every paint, and finds the lines that two objects share without keeping every pair of segments: a nudge of all of the sample project takes a few dozen milliseconds instead of half a second, and four times the sample about a tenth of a second instead of eight seconds. Before, a design of some 500 objects with dense curves ran out of memory.
- **A click selects at once.** Counting how many more of a part fit sets itself up a little each frame, and keeps the silhouettes of the objects that stayed as they were; the outlines, bounds and lengths of paths are kept for their data, as a move leaves them as they were.
