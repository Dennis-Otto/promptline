# What runs here comes before a model that the user pays for

- Status: accepted
- Date: 2026-12-20

## Context

Promptline can have the picture model of the chat, ChatGPT through Codex, or an online service such as fal.ai do much of the work on pictures: free the subject of a photo, make a sticker, a silhouette, a depth map or a model of 3D. Each such call uploads the user's picture, takes a minute or two and counts against a quota that the user pays for. Promptline keeps free models that run here on the computer as well: Depth Anything for depth maps, Real-ESRGAN for sharper pictures, TripoSR for models of 3D and ISNet, which cuts the subject of a photo out ([decision 0638](0638-isnet-cuts-the-subject-of-a-photo-out-before-triposr-sees-it.md)). The background of a photo, its sticker and its silhouette still went to the picture model. The user asked that whatever runs here and fast always comes before a model that they pay for.

## Options

1. Leave the choice to the agent each time. It knows both ways from the tools, but it took the picture model where a tool named it first, and the user paid for what the computer could do.
2. Take only what runs here, and drop the picture model from these tools. Nothing leaves the computer, but a cartoon of a photo, a line drawing of it or a new scene can't be made here, and a computer without a graphics card has no fallback where ISNet doesn't come.
3. What runs here first, in each tool and in the instructions of the agent: the picture model or an online service only where the user asks for it, where the result should look other than the picture, or where the local way failed.

## Decision

Option 3. `remove_background` clears a plain background as before and has ISNet cut the subject of any other out, in a worker of the window; `sticker_from_picture` frees the subject of a photo with ISNet and asks ChatGPT only for a cartoon, or where ISNet can't come; `vectorize_picture` makes a silhouette with ISNet and a line drawing with the picture model. The window does the same for *Remove Background* and the silhouette of *Vectorize*. The instructions of every agent say that what runs here comes first, and each tool says what runs here and what is downloaded once. A model that runs here is free to use in a business, such as under MIT or Apache 2.0, and runs in ONNX Runtime Web in the window, on the graphics card where there is one; it is downloaded only when it is first needed, with its size in the bar above the canvas, and kept only where its SHA-256 is the one that the app names.

## Consequences

The common work on pictures takes seconds, costs nothing and keeps the user's pictures on the computer. The first photo whose background goes downloads ISNet, 179 MB, once. A tool that runs a model here can take longer on a computer without a graphics card; the window waits up to a quarter of an hour for it, as for a picture made sharp. New work on pictures follows the same order: a free model that runs here where there is one that fits, and the picture model where the user wants a new look.
