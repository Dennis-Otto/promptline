### Changes

- **Faster with large drawings:** the canvas keeps the paths it parsed and the outlines with holding tabs while they stay the same, rather than reading them again at each frame; panning the sample project takes about a quarter of the time per frame it took.
