### Fixed

- Where the system takes WebGL away from the canvas and doesn't give it back, such as after its GPU reset or on Linux without a GPU, the canvas no longer waits for it: it draws on in software at once, on a layer above it that lets the pointer through, instead of staying empty.
