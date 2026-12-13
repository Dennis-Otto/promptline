# A picture is cut to a part by its alpha, and pictures of the agent start new ones

- Status: accepted
- Date: 2026-12-13

## Context

The user asked the chat for a realistic texture of a plane, made from a render of its part, cut exactly to the part and engraved on the X1. The agent on Codex gave up with three workarounds:

- Its own renders could not start a new picture. Only pictures that the user sent were files of the chat, and `render_preview` answered with a picture but no file.
- A picture could only be cut to a rectangle, with `crop_picture`.
- Laid on by hand, the picture covered the parts beside its part.

The user asked for the missing functions instead of the workarounds. The rules that matter were to go into the tools as refusals, not only into their descriptions.

## Options

For pictures of the agent:

1. **Let `from` take any file.** The agent could give paths outside the chat, such as the user's own files.
2. **Keep each picture of a tool as a file of the chat.** It joins the list of files that `from`, `show_pictures`, `add_picture` and `put_picture_on_part` take, as the stills of `show_3d` already did.

For the picture that a part starts from:

1. **The render that the agent chose.** Its framing is the agent's, so the new picture could not be laid back onto the part.
2. **A render of Promptline's own,** framed by a rule: the part and what lies on it, a margin of 4 % of its longer side and at least 2 mm, in the shape of picture that the picture model makes and that wastes the least (square, 3:2 or 2:3). The frame goes with each new picture, which then lies exactly where the part was in it.

For the cut, by what xTool Studio does with a picture. Its code shows the following:

- A `BITMAP` that it passes through as it is, as Promptline's engraving in dots, is blended onto white. A clear pixel becomes white, and the laser burns nothing there.
- Its own grey and Jarvis dots go to a native module, whose handling of alpha can't be seen.
- A `BITMAP` takes a `mask`, a vector that it applies by source-in, but nothing documents it.
- The O1's `BITMAP_PRINT` prints no ink where a picture is clear.

So the choices were:

1. **A mask of xTool Studio.** It is undocumented, and the window and the phone would need a clip path of their own.
2. **The cut baked into the picture's alpha,** clear outside the outline and in its holes, as Remove Background already makes it. The window, the phone and the files for xTool Studio all show it without more, and Promptline's engraving keeps it, since what it doesn't burn is clear.

## Decision

Pictures of tools are kept as files of the chat, a part starts a picture by a framed render of Promptline's own, and the cut is baked into the alpha.

- `put_picture_on_part` lays a picture onto a part, or any closed shape, and cuts it to the outline in one step. By default Promptline engraves the cut picture in dots, which xTool Studio passes through as they are, so the laser burns nothing outside the outline; `engrave` false leaves it for a print of the O1. The picture keeps the id of the part that it was cut to.
- The rules are refusals:
  - `add_picture` refuses a picture drawn for a part, which belongs on it with `put_picture_on_part`;
  - `replace_picture` refuses a picture cut to a part;
  - `generate_pictures` refuses a second part, and a `place` with a part.
- The motifs of others and the picture model's own filter stay as they were. A render of a part is only a picture to start from: nothing is changed to get past a refusal.

## Consequences

- The agent needs no workaround for a texture on a part: `generate_pictures` from the part, the user's choice, `put_picture_on_part`, and the plate goes to xTool Studio as usual.
- A cut picture loses what lies outside the part. Undo brings it back.
- xTool Studio's own dots of a clear picture remain untested on the X1. Promptline engraves the picture itself unless told otherwise, so the files take the path that its code shows to be safe.
