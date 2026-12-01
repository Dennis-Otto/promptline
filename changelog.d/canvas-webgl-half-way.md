### Bug fixes

- **Canvas without working WebGL:** where the system loses or refuses WebGL while the canvas sets it up, as in some virtual machines, the canvas no longer fails to start with an error such as "Cannot read properties of null (reading 'putImageData')"; it draws in software on a layer above the canvas, as it does when the system takes WebGL away later.
