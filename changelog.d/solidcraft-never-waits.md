### Bug fixes

- A part that SolidCraft refuses no longer takes the whole build with it: Promptline grounds, glues and joins only the parts that SolidCraft made, names the refused one and keeps the rest of the model.
- The pictures of a layer glued on another, whose face lies where the other's does, now land on that layer in SolidCraft instead of the layer being refused as "ambiguous".
- A large build in SolidCraft no longer stalls the chat: after five minutes the agent hears how many parts SolidCraft built so far, tells you, and waits with the new tool `wait_for_solidcraft` while SolidCraft goes on. Another call of SolidCraft while it is busy says at once what runs, instead of waiting behind it until the agent gives up.

### Performance

- SolidCraft builds outlines of many short lines, such as wheels and rounded corners, up to five times faster: Promptline sends them as fewer lines within 0.01 mm. A model of 156 parts went from 214 s to 125 s without the window, and its design file now keeps its model, so that SolidCraft no longer computes it again when it opens the file.

### Features

- The chat shows how far a build in SolidCraft has come: how many parts it built of how many, which last, and then that it checks the model, moves the joints or takes the picture.
