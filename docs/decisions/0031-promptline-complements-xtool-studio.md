# Promptline complements xTool Studio instead of replacing it

- Status: accepted; that Promptline needs no settings of power and speed changed by [0342](0342-long-work-runs-beside-the-window-and-the-user-watches-it-happen.md), which gives the user a library of materials
- Date: 2026-11-30

## Context

The machines of the maintainer, the xTool X1, the O1 Omni Printer and the C1 Color Cutter, run with [xTool Studio](https://www.xtool.com/pages/xtool-studio-software-download), the successor of xTool Creative Space. Studio drives each machine and knows it: its camera and the alignment of a design on the material, its library of materials with power, speed and passes for each module, the preview and the start of a job. It imports SVG and DXF, but no text in an SVG, which has to be paths. Its own projects are files of the format `.xs`. [Decision 0007](0007-the-document-measures-in-millimetres-and-knows-its-machine.md) gave every layer a material preset of power, speed and passes, which Studio keeps better.

## Options

1. Promptline replaces Studio: it drives the machines itself, with material presets of its own.
2. Promptline complements Studio: it designs and prepares, and hands each design over to Studio, which keeps the machine, the materials and the job.

## Decision

Option 2.

- **Promptline** designs, with the AI and by hand, traces and generates images, and prepares a design for its machine: the process of each layer (cut, score, engrave, print and cut), the working area, and the fabrication check, such as details finer than the kerf.
- **xTool Studio** keeps the machine, the material with its power, speed and passes, the camera, the preview and the job.
- **The handover** is a file that Studio imports as it is: SVG in mm, every text as paths, and a colour of its own for each process, or DXF and PNG; whether Promptline can write `.xs` itself is a question of the milestone *Fabrication export*.

This replaces the material presets of decision 0007; its layers keep their process.

## Consequences

Promptline needs no settings of power or speed and no knowledge of the modules of a machine, which Studio has and keeps current with its own updates. Every export has to import into Studio without a step by hand, which the tests of the export check against what Studio takes, and a change of Studio's import may ask for a change here.
