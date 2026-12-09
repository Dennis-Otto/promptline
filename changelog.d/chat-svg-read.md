### Added

- **The agent reads SVG files, to build on them.** The new tool `read_svg` shows what an SVG file from the chat holds: its size in mm, the box of what it draws, its elements, colours, groups and texts, and all of its markup in parts, where the Read tool of Claude Code cut long lines of path data. So the agent can change a design or improve it, not only place it. `import_svg` keeps the size that each file gives with `own_size`, such as the parts of a box drawn to measure.

### Changed

- **Up to 50 files go with a message.** Each file has at most 20 MB, and all of them at most 200 MB together. Files that can't go are named in one line of the chat, with why, instead of a line for each.
