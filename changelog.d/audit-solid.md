### Bug fixes

- An axle through two walls turns with one hinge on either wall. Before, the check missed a joint at the other wall and called its hole loose, and every view and guide in 3D waited for it.
- *Assemble in 3D* and `assemble_parts` put a part on that one finger alone doesn't hold once another part holds it as well. Before, such a kit stood on its edge or stayed in pieces.
- Parts that differ only in where their slots, notches or holes sit get letters of their own. Before, two walls whose slots sat 10 mm apart got the same letter, and the assembly guide showed one of them as *2×*, so that one glued in the wrong one.
- A wheel that stands turned on the floor no longer counts as below it, the size of a 3D model is that of its parts and not of the boxes round turned ones, and a hinge, a latch or a lock that nesting turned by some degrees stands on the floor: a latch floated 23 mm above it.
- *Assemble in 3D* lays many single parts in rows. Hundreds in one row lay more than 100 m apart, and the step failed.
- A part that you made longer to its left or its top in SolidCraft stays where it is in the assembly when its new outline is taken over. It moved by as much before, with all its slots.
- A part named *Transparent window*, *Latest lid* or *Spare wheel* belongs to the assembled piece. It stayed out as a test or a spare, as its name has such a word in it, and nothing said so.
- The thickness of a material such as *Sperrholz 600 x 400 mm, 3 mm* is 3 mm, no longer 400.
- Two parts named *Wall* beside one named *Wall (2)* keep apart in SolidCraft.
- The turntable of an exploded product has its shadow under the lowest part, no longer among the parts.
- Papercraft makes the paper round a large design again: with some tens of thousands of points it said "Maximum call stack size exceeded".
- A 3MF of more than about 39,000 triangles, as a slicer writes them, comes into a crystal and into papercraft again, and papercraft takes models of up to 500,000 triangles, as it says: both said "Maximum call stack size exceeded".
- A solid that the chat builds of shapes, such as a bear or an outline with a depth, comes out of the crystal as large as you asked for. **It was engraved too small before:** where its shapes were joined softly, turned, or drawn from a corner, its frame was wider than the body in it, so that a plate asked for 40 mm wide came out 20 mm wide, and a bear about a sixth too small. A solid of an older drawing stays as it is; have the chat make it anew, or turn it, and its frame fits its body.
- A model without a back, such as a relief or the scan of a face, shows its surface in the crystal, and the chat says that it is open. It made no points before, and nothing said why.
- A PLY whose header has an umlaut, such as the name of its maker, can be read.
- Papercraft finds the pictures of an OBJ whose names have spaces, and keeps materials such as *Paint#1* and *Paint#2* apart.

### Performance

- Promptline no longer stands still for seconds before it shows a large kit in 3D or draws its assembly guide. It looked at the shape of the same wheel again for every point of every hole: at 150 parts it took over 4 seconds, now a tenth of a second.
- An animation of the assembly of a large kit no longer holds the window for ten seconds and more: a kit of 150 parts takes one second, and the pictures of the steps of an assembly guide take a quarter of their time.
- The paper round a design in 3D comes at once: the window stood still for 7 seconds with 20 round parts, and for 15 seconds with 100.
- The 3D view and the list of parts of a large kit come sooner after a project opens: the outlines of 500 parts are read two and a half times as fast, and moving parts keeps less of their former places in memory.
- *Assemble in 3D* takes a fifth less time for a large kit of alike parts, half the time for one whose parts all differ, and the window keeps answering while the chat puts a kit together or letters its parts: 500 parts held it for 8 and 4 seconds.
