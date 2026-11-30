# The document measures in millimetres and knows its machine

- Status: accepted; its material presets replaced by [0031](0031-promptline-complements-xtool-studio.md)
- Date: 2026-11-30

## Context

What Promptline makes goes to a laser, a printer or a cutter, whose working areas and tolerances are in millimetres, and each part of a design has a job there: to be cut, scored, engraved, or printed and cut around. Editors for the screen measure in pixels or points and leave the job of each part to the software of the machine.

## Options

1. A document of the screen, and the jobs as colours that xTool Creative Space maps to its operations.
2. A document in mm whose layers and objects carry their operation, with device profiles and material presets.

## Decision

Option 2. Every length of the document is in mm. Each layer, and an object that differs from its layer, has an operation: cut, score, engrave as vector, engrave as raster, or print and cut, with a material preset of power, speed and passes where the machine takes them. A device profile names a machine, its working area and the operations that it offers; Promptline brings those of the xTool X1, the O1 Omni Printer and the C1 Color Cutter, and the user adds others. The artboard of a document can be the working area of its machine.

## Consequences

The agent can be asked what a machine should do with each part, and the fabrication check can tell what a machine can't do, such as a detail finer than the kerf. The export writes the operations as XCS expects them; until it can write the project format of XCS itself, that is a colour for each operation in an SVG in mm.
