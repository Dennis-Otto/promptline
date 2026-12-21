### Bug fixes

- The agent of the chat reads all of Promptline's rules. Claude Code cut them after the first six of 43, and Codex showed its model only the first line, so that it didn't know, among others, that you choose among new pictures, that what runs here on the computer comes before a paid model, or how a guide is made. The long descriptions of tools such as `place_parts` and `generate_pictures` come whole too.
