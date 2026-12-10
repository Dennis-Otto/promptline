### Changed

- **Nesting onto several plates fills each plate with the most material.** Each plate takes as much of the parts by area as it can, from all the parts still to lay, whichever plate they lay on before: the large parts fill the first plates, and the small ones that they leave fill the gaps beside the large parts of the next, rather than gathering on the first. The last plate keeps a larger rest for the next job. Kept to one plate, nesting still lays as many parts as fit.
- **Plates that the nesting emptied go.** Where the parts all fit onto fewer plates, the plates at the end that the nesting emptied go with them, and the button says so; plates that were empty before stay.

### Fixed

- **The nest button keeps what the nesting said.** What didn't fit, or onto how many plates the parts went, stays on the button of the inspector as the drawing changes, until the selection changes or a nesting starts again. It went as the inspector drew anew after the nesting.
