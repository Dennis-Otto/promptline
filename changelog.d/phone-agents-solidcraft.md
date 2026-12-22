### Bug fixes

- A malformed request from a device in your network can no longer bring up an error of Promptline or end it while phones may reach it: the port that opens Safari from the app on the home screen answers such a request with *not found*.
- A model that you changed in SolidCraft and saved is never written over by the next build: your file stays, the new model goes beside it, such as into `Box (2).sc`, and Promptline says so. The first build of a project from an older Promptline goes beside its file too, as Promptline can't tell whether you changed that one.
- Where you close SolidCraft while Promptline builds in it, the build ends and says so. Before, Promptline opened SolidCraft again, went on in an empty design and saved a model that lacked the parts built until then.
- **Stop** also works right after you sent a message, while the agent still starts, takes another model or loads the links of the message. Before, it was lost then, and the agent went through its whole turn and changed the drawing.
- Umlauts, dashes and emojis in long answers of the agents and their tools stay whole: some came as � before, where a long answer reached Promptline in parts.
- The chat no longer says that the agent doesn't answer, and offers to try again, while Claude Code still writes a large step, such as a whole drawing at once. It asks there after five minutes instead of one.
- Pairing a phone is safer: Promptline makes a code only while the sheet of the phone is open, says there at once when five wrong codes ended it, and makes the next one 20 seconds later. A page of another address or port can no longer use up the tries, nor write to the agent with the cookie of your phone.
- The page of a phone that goes off the list as an eleventh is paired ends at once. Before, it went on showing the chat and the drawing until its connection broke.
- Closing Promptline while Codex answers a message or makes pictures ends Codex too. Before, it went on in the background and used your quota.
- **Automatic** takes the strongest model also where a German message asks for something new with *bauen*, *entwerfen*, *Zeichnung* or *neuem*, such as "Kannst du mir ein Regal bauen?". Such a message went to the fast model before.

### Performance

- After a turn round the 3D model, Promptline finds the model in the pictures of SolidCraft's window two to three times as fast, and the window answers meanwhile. Before, it stood still for up to some seconds with a large screen.
- A large file that you give the agent while it works no longer slows the window: Claude Code says each message again, and Promptline reads one of 20 MB in 0.03 s instead of over a second.
- While a phone is connected, Promptline no longer reads all your templates every three seconds: with 30 templates that hold pictures, the window stood still for half a second each time.
- A phone in your pocket no longer slows the window: while its page is not in front, Promptline leaves out the drawing, which took up to 0.1 s after each step of a large one, and brings it as you go back to the page. What waits for a phone that sleeps no longer fills the memory of the computer.
