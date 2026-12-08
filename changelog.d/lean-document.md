### Changed

- **The chat reads large drawings in less time and context.** A drawing of 150 objects or more, such as a traced picture or an SVG import, now comes to the agent as its layers and groups with counts and boxes, and the agent lists the objects it needs a page at a time, with only the properties it asks for. A picture never comes with its pixels any more, which made a single answer several megabytes large: a traced drawing of 600 paths with a photo went from 4.7 million characters to 2,300 for the summary.
