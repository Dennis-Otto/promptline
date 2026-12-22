### Bug fixes

- The agent of the chat reads all of Promptline's rules. Claude Code cut them after the first six of 43, and Codex showed its model only the first line, so that it didn't know, among others, that you choose among new pictures, that what runs here on the computer comes before a paid model, or how a guide is made. The long descriptions of tools such as `place_parts` and `generate_pictures` come whole too.
- New pictures made from an engraved picture, its text read, a sticker, a vector drawing or a model of 3D of it start from the picture as it came, no longer from the black and white dots that the laser burns.
- Several calls of the agent in one, `run_tools`, no longer take what they can't take back: when a later call failed, the measured offset between two devices, the laser modules, the rubber of a stamp in the library, a guide in the chat or a step opened in xTool Studio stayed, while the agent read that nothing had changed. The offset, given again, counted twice.
- `count_fits` finds no room where its margin takes all of the artboard; it laid copies up to the edge.
- `assemble_parts` with SolidCraft assembles nothing where SolidCraft is busy, as its refusal says, instead of a step that the agent didn't know of.
- A model of 3D in a crystal that you turned on the canvas keeps that turn when the agent shows another side of it.
- A sticker that the agent makes of a picture is one step, which one undo takes back, with its cut line and its marks.
- An MCP client can't take the name of an agent of the chat, such as Claude Code: its steps were taken back with an answer of the chat.

### Performance

- The agent groups thousands of objects at once: 5,000 took 4.6 seconds in which Promptline stood still, and take 0.15 now.
- The window goes on answering while the agent smooths paths, cleans them up or places an SVG file: a trace of 300 parts held Promptline for more than 5 seconds, a file of 2,000 paths for 2. A change that you make meanwhile stays.
- The agent gets short answers about large selections, so that a chat uses less of your quota: everything selected in a drawing of 2,000 objects took 130 kB of its context, and 4 kB now. The parts of a large kit come back only as they are placed, not all of them each time.
- Promptline frees the memory of projects closed long ago: the agent's tools kept the last 64 drawings that they had read, with all their pictures.
