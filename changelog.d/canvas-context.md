### Fixed

- The canvas keeps one drawing context of WebGL and one surface for every drawing, until the window changes its size. Before, each drawing made a new context of Skia and never released it, until the system took WebGL away from the canvas; on Linux without a GPU that happened during a single drag, and the canvas stopped.
- Where the system gives the canvas no WebGL, it draws in software from the start; where the system takes WebGL away and doesn't give it back, such as after its GPU reset, the canvas draws on in software at once, on a layer above it that lets the pointer through, instead of staying empty. The lists of the window follow every change of the document either way.
