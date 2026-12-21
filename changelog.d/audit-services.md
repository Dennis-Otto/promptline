### Bug fixes

- A malformed request from a device in your network can no longer bring up an error of Promptline or end it while phones may reach it: the port that opens Safari from the app on the home screen answers such a request with *not found*.
- A model that you changed in SolidCraft and saved is never written over by the next build: your file stays, the new model goes beside it, such as into `Box (2).sc`, and Promptline says so. The first build of a project from an older Promptline goes beside its file too, as Promptline can't tell whether you changed that one.
- Where you close SolidCraft while Promptline builds in it, the build ends and says so. Before, Promptline opened SolidCraft again, went on in an empty design and saved a model that lacked the parts built until then.
- **Stop** also works right after you sent a message, while the agent still starts, takes another model or loads the links of the message. Before, it was lost then, and the agent went through its whole turn and changed the drawing.

### Performance

- After a turn round the 3D model, Promptline finds the model in the pictures of SolidCraft's window two to three times as fast, and the window answers meanwhile. Before, it stood still for up to some seconds with a large screen.
