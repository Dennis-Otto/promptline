### Performance

- **Promptline opens its window sooner.** The app now reads its MCP server, with the tools of the chat and their schemas, only once its window is opening, and the link to SolidCraft only when it first talks to SolidCraft: before the window the main process has 3.4 instead of 6 MB of code to read. On a cold start the window opens about 0.07 seconds sooner and the canvas is ready about 0.2 seconds sooner, and the chat's agent finds the MCP server as early as before.
