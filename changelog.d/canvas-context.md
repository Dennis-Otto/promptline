### Fixed

- The canvas keeps one drawing context of WebGL and one surface for every drawing, until the window changes its size. Before, each drawing made a new context of Skia and never released it, until the system took WebGL away from the canvas; on Linux without a GPU that happened during a single drag, and the canvas stopped. Whether WebGL works is tried once on a canvas of its own, so that a computer without it draws in software from the start, and a context that the system takes away is made anew once it gives it back.
