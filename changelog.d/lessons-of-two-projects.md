### Features

- **No job without power and speed by accident:** where no material is chosen, *Open in xTool Studio* and *Save xTool Files…* name the layers that have no values and ask first. xTool Studio started there with 1 % at 20 mm/s without a word. *Open All the Same* goes on where you set the values in xTool Studio.
- **One deleted material comes back alone:** the window of the materials lists what you deleted of Promptline's, and a click brings it back with everything else as you set it. Only *Restore Defaults* did, which reset all of Promptline's materials.
- **What is no clamp goes away by a word:** tell the agent that a holder found on the photo is none, such as the edge of the board, and it takes it away with the area round it.

### Bug fixes

- **Clamps kept free stay kept free.** Where the areas of two clamps overlapped, or a clamp lay at an angle, the chat found it open again, laid a second area over it and refused to open the job. A job now waits only for a clamp that one of its parts comes too near to.
- **The frame of the bed is no row of clamps.** In bright light, Promptline took it for two dozen of them.
- **Clear acrylic is no finding.** No camera sees the sheet, so each part on it was reported as off the material, after each change again. A print without a margin that covers a whole piece is none either.
- **Where you said that the material lies stays with the next photo** of the same material.
- **The agent leaves alone what you took back:** it hears with your next message what you undid, brought back or changed by hand, and doesn't draw it again.
- **Long chats use far less of your limit.** Each step of the agent reads the whole chat again; after an evening, a single *Open in xTool Studio* read almost five million tokens. The agent now sums the chat up at 200,000 tokens and goes on, for Claude Code and Codex.
- **Traced letterings and circles go to xTool Studio as curves,** not as thousands of short lines. The outlines of a traced sign took fourteen times the room.
- **A part that lies in another is named with it,** as in *Back: 12 mm of its fingers and edges lie inside Lid*. The check of the 3D model and the assembly guide named only the first.
- Where xTool Studio opened nothing, as you cancelled the question where to save, the agent says so. It guessed.
