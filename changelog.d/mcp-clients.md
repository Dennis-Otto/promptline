### Features

- The settings allow an MCP client of your own, such as Claude Code in a terminal, by its name: each gets a token of its own, shown once with the command that adds Promptline, and a client revoked gets 401 at its next call. Promptline keeps only the hash of each token.
- The end-to-end test compares the canvas with the exported SVG, pixel by pixel.
- A picture placed from the chat keeps its prompt, its provider and its model, which the inspector shows.
- Pictures can also come from the OpenAI API with a key of your own, which the keychain of the system keeps.
