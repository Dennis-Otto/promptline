### Bug fixes

- **A command right after a step of the chat acts on that step.** Where the window showed a step of the agent only with its next frame, as it does in a large drawing or in a window behind others, Select All, Delete, a shortcut, a click or the chat's own selection acted on the drawing before the step: Select All chose the objects that the step had just removed, and nothing stayed selected. The window now shows the newest step first. Keys that only type into a field still leave it to its frame, so the chat field stays as fast as before.
