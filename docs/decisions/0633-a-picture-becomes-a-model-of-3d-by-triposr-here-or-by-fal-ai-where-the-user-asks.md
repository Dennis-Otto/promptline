# A picture becomes a model of 3D by TripoSR here, or by fal.ai where the user asks

- Status: accepted
- Date: 2026-12-20

## Context

Inside a crystal, Promptline turns a picture into a relief of 2.5D or a body rounded by its depth map, and takes models of 3D that the user sends or that the chat builds of shapes ([decision 0630](0630-a-crystal-is-the-front-of-its-block-and-promptline-makes-its-points.md)). The user wants more: a photo, a prompt or an idea becoming a real model, closed on every side, its back and its sides made up as a person would, to be engraved as a body in the glass. That takes a model that sees a picture and makes a shape in 3D of its subject. Such models run as services online, for a fee and with the picture uploaded, or as open weights, mostly in Python on a graphics card of NVIDIA, which an app of Electron can't ship.

## Options

1. Only a service online, such as TRELLIS on fal.ai, Meshy or Tripo. The finest models, but every picture leaves the computer, every model costs, and nothing works without a key and the network.
2. Only a model here: TripoSR, MIT, whose weights a revision on huggingface.co holds in ONNX, 485 MB, run by ONNX Runtime Web in a worker of the window, on the graphics card through WebGPU or in WebAssembly. Private, free and offline after its download, but coarser than the best services, and slow where the computer has no graphics card that WebGPU reaches.
3. Both: TripoSR here by default, and TRELLIS on fal.ai with the user's own key where the user asks for it.

## Decision

Option 3, as the user chose it. TripoSR runs in a worker of the page, with ONNX Runtime Web's build with JSPI, which runs WebGPU as well as WebAssembly from one file; its two sessions are made one after the other, as that build takes one call at a time. The main process downloads its three files once, from a pinned revision, streaming each to disk beside its place, and serves the worker only those whose SHA-256 it checked, under `app://bundle/models/`, so that the page's policy and its sandbox stay as they are. The worker samples the density that TripoSR gives on a coarse grid of 65 points a side and finely, at 257, only near the surface, makes its surface by a surface net, closed by the faces of the grid, leaves out specks, and turns it into the frame of Promptline in mm; the page sends a GLB to the main process, which places it as any other model, in the picture's place.

fal.ai is asked by the main process alone, with the key that the keychain seals, only where the chat's call or the user says `online`: the picture goes as a JPEG of at most 1024 pixels, the key only to fal.ai's queue, and the app follows no address outside fal.ai and takes only a GLB.

## Consequences

A model of a picture costs nothing and stays on the computer unless the user asks otherwise, and it works offline once TripoSR is there. On a computer whose graphics card WebGPU reaches, a model takes seconds; on the processor, minutes, in which the page tells the main process every few seconds that it still works, so that the wait goes on up to 14 minutes, below the 15 minutes that the agents wait for a tool. The first model downloads 485 MB, which the bar shows. TripoSR makes a model only of one subject on a clear or plain background, which the tool and the button say; a prompt or an idea becomes a model by a picture that the picture model draws first. TRELLIS online is finer, but costs about $0.02 a model and uploads the picture, which the chat may choose only where the user agreed.
