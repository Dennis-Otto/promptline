### Features

- The chat answers sooner from its second message on: Claude Code runs as one process for the chat, which waits for the next message, instead of starting and loading its session again for each one. It ends with the chat of its tab, with the window and with the app, and a start after a crash ends one that outlived it.
- The list of models of the chat has Automatic: Opus for new designs, long messages and files, Haiku for a short change in a chat that goes on, switched without a restart.
- Pictures are made in the background: the chat goes on while they take their minute or two, shows how long they run, and the agent can hold their place on the drawing with a placeholder or wait for them with wait_for_pictures.
- The preview that the agent looks at is 768 pixels on its longer side instead of 1024, which costs about 43 % fewer tokens.
