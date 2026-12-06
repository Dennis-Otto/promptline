### Bug fixes

- **Photos of the X1 too bright:** the photo of the bed came out blown to white because Promptline took it 0.8 s after the fill light went on, before the camera had measured the new light. Promptline now waits as long as xTool Studio does, 3 s when the light goes on in the dark and 2 s when it gets brighter, and takes a photo that is still blown out again, up to three times, keeping the least bright.
