# Promptline builds the plates in 3D in SolidCraft, checks the model against them, and reads changes back

- Status: accepted
- Date: 2026-12-12

## Context

A design of several plates, such as a puzzle box with a lid, a lock and engraved walls, was seen only flat until it was lasered. The user feared lasering every plate and then finding that the lock doesn't work or a wall is turned. They asked that the chat build the plates as the finished piece in 3D: several plates, working hinges and moving parts where they make sense and were agreed in the chat, the exact thickness of the material, and exactly the design of the plates, never one drawn anew. They chose:

- live in the window of a CAD app, as they watch;
- both ways, so that a change made in 3D comes back into the plates;
- the engravings as pictures on the faces;
- a check of the mechanism and of the fit, an assembly guide with 3D pictures, and animations.

During the work they added that the 3D pictures and GIFs must show in the chat, on the phone too, asked for in words such as "how does it look with the lid opened as far as it goes", with the pace of an animation theirs to set. They also asked that the model be checked against the plates automatically after each build. A first check compared SolidCraft only with the agent's own placement and missed a wall turned by 90° in a test, which the user saw at once.

## Options

For the 3D app:

1. **A viewer of Promptline's own,** in three.js. It would show the plates, but neither check collisions, move joints nor let the user change the model as a CAD app does.
2. **FreeCAD** through its Python. A large install, a licence (LGPL) that this project keeps out of its own dependencies, and no command server to drive the open window.
3. **SolidCraft,** a free CAD app (MIT or Apache-2.0) that the user has installed. It runs a control port that drives its open window as the user watches, through about a thousand commands: sketches from SVG, extrusions, pictures on faces, components and joints, sweeps of a joint against the other parts, exploded views, and an MCP server of its own.

For the pictures of the chat:

1. **SolidCraft's headless export** of an animation. It takes a third of a second, but draws no pictures on the faces, so the engravings would be missing.
2. **Pictures of SolidCraft's window,** in its presentation mode, which hides its bars and panels: the model as the user sees it, engravings and all.

For the check:

1. **SolidCraft against the plan.** It catches what SolidCraft builds wrongly, not a plan that is wrong itself.
2. **SolidCraft against the plates.** The plan is checked too: the fingers in their slots, texts upright on the walls, the engraved sides facing as the plates' names and the other parts say.

## Decision

SolidCraft, pictures of its window, and the check against the plates.

- **Converting is Promptline's.** It turns each closed cut outline with its holes into an SVG sketch and the marks of each face into a picture, itself, in code. The agent only places the parts and sets the joints with the user, by tools; it draws nothing. SolidCraft is not bundled: Promptline finds it where its installer puts it and starts it with its control port where it doesn't run.
- **The check** runs after each build. It reads what SolidCraft made (the bodies measured, the pictures in the saved file, the interferences) and the plates themselves:
  - each part that the laser cuts in the model: a part left out is named, plate by plate, unless its plate or its own name says a test, a sample, a spare or a jig, or the agent left it out on purpose with why. A hidden layer with objects on the plates is named too, as it stays out of the model as out of the laser's job; the agent once hid the layers of the engraved pictures for a clearer model, and the user missed them;
  - each part there, as large and where it was placed, not mirrored; each picture on its face, where it lies on the plate, not turned or stretched; no engraving on no part, or else the part whose back its plate's name says, such as "Deckel außen (gewendet)" for the lid, with where that back lies, centred under the engravings, so that the agent gives it in one step;
  - the engraved side facing as the plate's name says ("inside", "outside"), and as the other parts do;
  - the texts and pictures on walls upright, by the up of each mark on its wall; the digits round a dial, three or more on a ring whose tops point out from its middle, stand as the wheel turns, and are left out;
  - the edges of each part sampled for slots, where its outline runs mostly along the sides of its box, as one with fingers does, not round as a wheel: a slot that no other part fills, or a finger that sits in another part's material, and parts below the floor or touching none. A part with a problem of its own hides the fit problems that it causes in its neighbours, so the user sees the culprit.
- **Joints** are SolidCraft's: each made as built, grounded on its base, then swept from its closed to its open end, the moving part and the parts glued on it against the others, in steps fine enough that no part passes through another; a stop before the end names the part that it hits, and a sweep that runs out of time says so instead. A part glued or fixed on another, as the hook glued in the lid of the Rätselbox, is placed `on` it and held by a rigid joint, so that it opens with the lid instead of hanging in the air; it has no joint of its own, and parts glued round in a ring are refused.
- **Views** are pictures of the window. The agent's pointer, the marks of the joints and the origin are hidden while they are taken, and a picture with the bodies hidden cuts the model out of the window. Everything comes back as it was: the joints where the model was built, the presentation mode and the grid as they were. Builds, views and readings back take the one window in turn, in the order asked: the agent asked for the steps of a guide all at once, and the views took each other's parts, poses and cameras. Views and readings back take the tab of the last build by its id, not the first tab of its file. A picture marks the design changed though it puts all back as built, so a design that was saved is saved again after it; else each new build kept the tab of the one before as changed by the user, and the views showed that older model, without the parts and pictures given since. A still is a JPEG; an animation is a GIF made with gifenc (MIT), each frame after the first only where it changed. The number of frames follows the pace that the chat gives, so a slow turn is as smooth as a fast one. The chat keeps each as a file, shows it in a row of its own and gives it to the phone by its key, as the pictures of a slideshow. The agent went on hiding the layers of the engraved pictures for the views of a guide, against the words of the tools, and showed them again afterwards; so a build or a view refuses while layers that the agent hid itself stay hidden, as the history says by the author of the last change of each. A guide takes no 3D picture of a model whose check says that it lacks parts or the back of a part: the agent went past those problems, and the guide lacked the hook glued in the lid. The agent even told the user that it had left the engravings out for clearer views. Views without them come only where the user asks in so many words: the agent gives those words in `bare`, Promptline finds them in the user's messages of the chat, and the view hides the pictures in SolidCraft for its frames alone, so the design never changes for a view. The agent gave the box a hinge for its lid alone, and its wheels, its lock discs and the slide that frees the hook stood still. So the check finds what moves from the outlines and where the parts lie, as the fit does: a part in a round hole of another without glue turns, a part in a slot that leaves it a quarter of the slot and at least 3 mm slides, and each takes a joint along the hole or the slot, of its whole way: all round for a round part, as far as the slot goes for a slide. A round hole with a square axle or a square hole with a pin holds fast, as the parts are shaped.
- **Steps of a guide** aim at the parts that they add. Promptline measures the bodies in SolidCraft in the pose of the view, as boxes, and tries 33 directions: eight headings at four pitches and straight above. From each piece of each face of the new parts a ray goes toward the camera, and the parts that it runs through hide that piece; a face that another part lies against, such as a lock on its wall, shows from nowhere. A face seen at a slant counts as one seen square on, so the camera looks from a corner, as a guide to assembling furniture does, rather than straight down on a lid. Where other parts hide much of the new ones from every side, as a lock inside the closed box, the camera looks through them, and SolidCraft draws them at 15 % opacity, their pictures hidden, for the picture alone. The camera comes as close as the new parts with what lies round them need. A blue outline marks them: a picture of them alone against one of nothing gives their mask, its holes filled, without the pictures on them, whose dark burns would read as the window behind.
- **Files lie beside the project.** The model of SolidCraft and the file that *Open in xTool Studio* hands over are saved beside the project, named as it is; a project without a file is saved first, where the user chooses. A file there that xTool Studio or the user changed is never overwritten: the new one takes a number, as Promptline keeps a digest of what it wrote.
- **The way back** reads each part's face in a dry run of SolidCraft: a sketch on the face of its laser side takes the face's edges, which SolidCraft gives as SVG, then the run is taken back, so the model stays as it is. Each outline is compared with its plate's to 0.2 mm; bodies that the build didn't make are new parts, read from their largest flat face. Taking them over is one step of the history: the new outline in place of the old where it lay on its plate, the placement and the joints following it, the engravings as they were, new parts of the material's thickness on a new plate. A part whose path holds other parts too stays as it is.
- **Plates lie in rows of three**, so that the canvas stays wide enough for each whole name over its plate. The space across is a tenth of a plate's width and the space down a fifth of its height, at least 20 and 40 mm, rounded to 5 mm: room for a name of two lines. Projects of the format 1 move into the rows as they open, each object with its plate by the middle of its box; it is the format 2 now, which Promptline 1.16 refuses to open rather than show objects on the wrong plates.
- **The photo follows the plate chosen.** Choosing a plate lays the photo of the X1 or the scan of the C1 under it, as one step of the history, with what was found on it.
- **A photo measures where the laser works.** Each photo of the overview camera that the chat takes measures the height with the red dot, after the same yes in a window of Promptline before the head moves: at the middle of the design on the plate shown where it lies at least 5 mm inside a piece, else at the middle of the largest piece, else at the point deepest inside it. The yes stays, as the head moves over the open bed.

## Consequences

- The chat can show the piece before anything is lasered, and the check catches a wall turned or a lid upside down before the user does.
- A build takes about half a minute for a box of six parts, its views a second for a picture and up to a minute for a slow turn; the agent's tools wait for SolidCraft, so `run_tools` takes none of them.
- The views need SolidCraft's window on screen; a client other than the window of Promptline gets an error.
- SolidCraft's commands are its own and may change: the reply shapes that Promptline reads are tested with a fake of SolidCraft, and a live probe checks them against the installed app before a release.
- Designing a construction in 3D first and splitting it into plates is left for later.
