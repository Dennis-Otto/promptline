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

### Performance

- Changing the colour, the process, the size or the place of a whole layer in the chat takes a moment in a drawing of thousands of objects, where the app stood still for 16 seconds before; so does moving them to another layer.
- Deleting an object of a large drawing with hundreds of groups no longer holds the app for two seconds, in the window and in the chat.
- Letting findings of the check stand in the chat no longer holds the app for a second in a large drawing: the check runs beside it.
- A change of a whole layer costs less of your plan: the answer to the agent names at most 200 of its objects and how many more, where it repeated each of thousands, which stayed in the chat for every later step.
