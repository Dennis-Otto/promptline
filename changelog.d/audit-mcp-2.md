### Bug fixes

- The agent of the chat reads all of Promptline's rules. Claude Code cut them after the first six of 43, and Codex showed its model only the first line, so that it didn't know, among others, that you choose among new pictures, that what runs here on the computer comes before a paid model, or how a guide is made. The long descriptions of tools such as `place_parts` and `generate_pictures` come whole too.
- New pictures made from an engraved picture, its text read, a sticker, a vector drawing or a model of 3D of it start from the picture as it came, no longer from the black and white dots that the laser burns.

### Performance

- The agent groups thousands of objects at once: 5,000 took 4.6 seconds in which Promptline stood still, and take 0.15 now.
