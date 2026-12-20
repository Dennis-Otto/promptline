# ISNet cuts the subject of a photo out before TripoSR sees it

- Status: accepted
- Date: 2026-12-20

## Context

TripoSR makes a closed model of the subject of a picture here on the computer ([decision 0633](0633-a-picture-becomes-a-model-of-3d-by-triposr-here-or-by-fal-ai-where-the-user-asks.md)), but it can't tell a subject from what is round it: it takes a picture whose background is clear, and Promptline made a plain background clear by flooding its colour from the edges. A photo on a busy background, such as a figure on a chair, either made no model or one that had the chair in it. In a real chat with such a photo, the agent then had ChatGPT draw the figure again on white, which uploads the photo, takes a minute and draws a figure that is not quite the one of the photo. The user asked for the subject to be cut out here on the computer, before TripoSR.

## Options

1. Keep the flood of a plain background, and send photos to the picture model or to fal.ai. Nothing to download, but a photo leaves the computer, and shadows on a plain background stay part of the subject.
2. BiRefNet lite, MIT, 224 MB in ONNX, the finest of the free models that cut out subjects. ONNX Runtime Web doesn't run it: in WebAssembly its memory of 4 GB runs out at 1024 pixels, and on the graphics card its nodes that split a tensor into 32 need more buffers than WebGPU gives a shader; even with those nodes split, part of it falls back to the processor and fails there.
3. RMBG of BRIA, 1.4 or 2.0. Fine, but their licence forbids use for a business, and Promptline is used by one.
4. ISNet, the model of objects of any kind of DIS, Apache 2.0, 179 MB in ONNX as rembg publishes it in a release on github.com. ONNX Runtime Web runs it with the build that the worker uses already: 0.3 seconds on the graphics card, 10 on the processor, the same mask on both.

## Decision

Option 4. Where the background of a picture isn't clear, the page gets ISNet's file from the main process before TripoSR's: the main process downloads it once, streaming it to disk, keeps it only where its SHA-256 is the one that `src/main/image3d-model.ts` names, since the file of a release can change, and serves it to the worker under `app://bundle/models/` like TripoSR's. The worker gives ISNet the picture stretched to 1024 pixels square, as rembg does, and makes its mask, of the same size as the picture again, the alpha of the picture; TripoSR then sees the subject alone, as before. ISNet cuts out a plain background as well, since it leaves out shadows that the flood keeps; where its file doesn't come, as offline, a plain background is still made clear by the flood, and a photo makes no model, with the reason.

## Consequences

A photo of one object becomes a model here on the computer without leaving it, on any background. The first picture whose background isn't clear downloads 179 MB more, which the bar shows, besides TripoSR's 485 MB. ISNet is not as fine as BiRefNet at hair and thin edges, which matters little for a body engraved in glass; if a later ONNX Runtime Web runs BiRefNet, the spec of the model can change without changing the rest. The tool `add_3d_model` tells the agent that a photo needs no picture of its subject alone first.
