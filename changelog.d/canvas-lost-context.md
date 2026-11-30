### Fixed

- When the system takes WebGL away from the canvas for a moment, such as when its GPU resets, the canvas waits until it is back and then draws again, instead of failing on the lost context. The lists of the window follow every change of the document meanwhile.
