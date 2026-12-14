# Promptline turns the model in 3D itself, with three.js, beside SolidCraft

- Status: accepted
- Date: 2026-12-13

## Context

The views of the model were pictures and animations of SolidCraft's window ([0384](0384-promptline-builds-the-plates-in-3d-in-solidcraft.md)): from the angles that the agent chose, never turned by hand, and none without SolidCraft. The user asked for a model to turn inside Promptline:

- in the window and on the phone, opened from the chat or from a view of the model;
- each part as thick as the material, its holes through it, its engravings, scores and prints on the right faces;
- a slider that takes it apart, and the joints that placement knows moved by hand;
- smooth at 60 frames a second on a phone for a box of 20 to 40 parts, measured;
- a lean bundle, the 3D code loaded only when the view opens, and no GPL or LGPL.

## Options

1. **More pictures of SolidCraft.** Without SolidCraft there is nothing to see, and the phone could still not turn the model.
2. **Babylon.js (Apache-2.0).** A whole engine, with physics and a scene editor, several times the size of what the view needs.
3. **three.js (MIT),** fed with Promptline's own data: the parts, placements, marks and joints that the build in SolidCraft takes. One library for the window and the phone, on WebGL, some 180 kB packed for the phone.

## Decision

three.js, from Promptline's own data, beside SolidCraft rather than instead of it: SolidCraft still builds the model, checks its fit and its joints, and makes the pictures of the guide.

- **The model** is plain data that the main process makes (`src/shared/solid/model.ts`): each part of `list_parts` where `place_parts` placed it, or flat as on its plates; its outline and holes; the marks of each face as one SVG, the same as the build gives SolidCraft; and the joints. The window takes it by IPC, the phone as JSON, packed.
- **The triangles** are Promptline's: the outline with its holes, triangulated by three.js, for both faces, and the walls round the outline and in each hole. Walls that meet at less than 30° look round, so a wheel looks round.
- **The marks** of each face are a picture on it, at most 8 pixels a mm, and at most 2048 pixels on its longer side in the window, 1024 on the phone. The back is turned over as its plate says.
- **Drawing** happens only when something changes: a drag, a slider, the design. At rest the view costs nothing.
- **Loading** happens when the view opens: the window takes the view as a chunk of its own, the phone as `model3d.js`.
- **Joints** move as in SolidCraft: a hinge turns about its axis, a slide moves along it, on its base, with the parts glued on it. **Apart** moves each part from the middle of the model by 1.2 times its way from there.
- **The agent** offers the view with `offer_3d_view`, and hears what the user sees.

## Consequences

- The user turns the model without SolidCraft, on the phone too, and the agent can offer it after each change of how the parts go together.
- A system without WebGL gets no view, but a note that says why, while the canvas still draws without it.
- The view checks nothing: fit, collisions and how far a joint goes stay SolidCraft's.
- three.js adds some 690 kB to the files of the phone (180 kB packed) and 1.2 MB to those of the window, each loaded only when the view opens.
- Measured in the e2e test, a row of five boxes, 30 parts, turns at 60 frames a second on the page of the phone, also with its CPU four times as slow, in 3 to 5 ms a frame.
