### Features

- Agents draw in Promptline over MCP: while it is open, the app serves its tools at `http://127.0.0.1:47321/mcp`, for a client with a token of its own. The tools read the document, add rectangles, ellipses and paths in mm, change and remove objects, add and change layers with their process, set the artboard, and undo and redo. Every call is a step of the history with the name of its client, and the window draws it at once. During development, `PROMPTLINE_MCP_TOKEN` names the token of a client such as Claude Code, as `docs/mcp.md` shows.
