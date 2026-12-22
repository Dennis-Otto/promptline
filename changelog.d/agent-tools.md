### Bug fixes

- Vinyl never goes to a laser unseen: *Vinyl…* and `make_vinyl` go by the machine of the plate that the design lies on, not by the artboard's, and refuse a plate of the X1, as vinyl is PVC, which gives off chlorine under a laser. The plates of further colours are made on the same machine. The check names vinyl on a plate that a laser cuts as an error, also where the machine of the plate was changed later.
- **Stop** in the chat really stops: what the agent still had running, such as shapes that the window combines, a picture that is cut out or a run of many changes, no longer lands in the drawing afterwards, and never in the project of another tab that you opened meanwhile. A run of many changes that was stopped is taken back whole, and "take back" under an answer works after Stop too.
- What you change while the agent waits for the window stays: a part that you moved no longer gets its contour or its sticker where it had been, and a picture that you cropped not its old pixels back. The agent makes the call again of the object as it is now.
- A CSV of names or orders that Excel saved with a German Windows keeps its umlauts in the chat too: *Müller* was engraved with a question mark in place of its *ü*. A name with a comma in quotes, such as "Müller, Anna", stays one name.
- A layer deleted with its objects takes their groups with it. Their names stayed taken, so that the agent couldn't draw a part again under its name.
- Registration marks lie at the corners of the plate that the window shows, not always on the first, from the menu and in the chat, which may name another plate; `sticker_from_picture` puts them on the plate of its sticker.
- What you lock, such as the outline of your material, stays where it is in the chat too: the agent can't change or delete it, nor a layer with it, unless it unlocks it first, and nesting lays the parts around it rather than moving it as a part.
- The agent can draw a layer, its parts and its power or kerf in one go: `update_layer` and `move_layer` take a layer by its name, as every other tool does, where a new layer's id isn't known yet.
- The agent can't draw a gear or another part over an outline of yours any more, and a number that a part doesn't have, such as a misspelt one, is refused rather than ignored.
- An outline that the agent draws anew for a polygon, a star or a part stays: the next change of a field or a parameter drew the old shape again over it. New words and a turn in one call turn a text about its new middle.
- Shapes that the agent names alike take numbers, *Hole*, *Hole 2* and on, so that it finds each by its name; a plate whose name is a number, such as *200*, is found by it; a misspelt number of slits or corners is refused at once instead of holding the app for seconds.
- Where the agent sets the mat, the cutter and the state of a step at once and one of them is refused, nothing of it changes, and one undo takes all of it back.
- The agent of the chat reads all of Promptline's rules. Claude Code cut them after the first six of 43, and Codex showed its model only the first line, so that it didn't know, among others, that you choose among new pictures, that what runs here on the computer comes before a paid model, or how a guide is made. The long descriptions of tools such as `place_parts` and `generate_pictures` come whole too.
- New pictures made from an engraved picture, its text read, a sticker, a vector drawing or a model of 3D of it start from the picture as it came, no longer from the black and white dots that the laser burns.
- Several calls of the agent in one, `run_tools`, no longer take what they can't take back: when a later call failed, the measured offset between two devices, the laser modules, the rubber of a stamp in the library, a guide in the chat or a step opened in xTool Studio stayed, while the agent read that nothing had changed. The offset, given again, counted twice.
- `count_fits` finds no room where its margin takes all of the artboard; it laid copies up to the edge.
- `assemble_parts` with SolidCraft assembles nothing where SolidCraft is busy, as its refusal says, instead of a step that the agent didn't know of.
- A model of 3D in a crystal that you turned on the canvas keeps that turn when the agent shows another side of it.
- A sticker that the agent makes of a picture is one step, which one undo takes back, with its cut line and its marks.
- An MCP client can't take the name of an agent of the chat, such as Claude Code: its steps were taken back with an answer of the chat.

### Performance

- Changing the colour, the process, the size or the place of a whole layer in the chat takes a moment in a drawing of thousands of objects, where the app stood still for 16 seconds before; so does moving them to another layer.
- Deleting an object of a large drawing with hundreds of groups no longer holds the app for two seconds, in the window and in the chat.
- Letting findings of the check stand in the chat no longer holds the app for a second in a large drawing: the check runs beside it.
- A change of a whole layer costs less of your plan: the answer to the agent names at most 200 of its objects and how many more, where it repeated each of thousands, which stayed in the chat for every later step.
- The agent groups thousands of objects at once: 5,000 took 4.6 seconds in which Promptline stood still, and take 0.15 now.
- The window goes on answering while the agent smooths paths, cleans them up or places an SVG file: a trace of 300 parts held Promptline for more than 5 seconds, a file of 2,000 paths for 2. A change that you make meanwhile stays.
- The agent gets short answers about large selections, so that a chat uses less of your quota: everything selected in a drawing of 2,000 objects took 130 kB of its context, and 4 kB now. The parts of a large kit come back only as they are placed, not all of them each time.
- Promptline frees the memory of projects closed long ago: the agent's tools kept the last 64 drawings that they had read, with all their pictures.
