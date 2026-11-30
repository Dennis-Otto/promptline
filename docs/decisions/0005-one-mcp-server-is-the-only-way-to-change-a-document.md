# One MCP server is the only way an agent changes a document

- Status: accepted
- Date: 2026-11-30

## Context

The chat of Promptline drives an agent, and other agents, such as Claude Desktop, Cursor or Claude Code in a terminal, should be able to use Promptline too. Two ways for agents to change a document, one for the chat and one for the others, would drift apart and double every test.

## Options

1. Tools of its own for the chat, and an MCP server for other clients beside them.
2. One MCP server of the app, which the chat's agent uses as much as any other client.

## Decision

Option 2. While Promptline is open, its main process serves MCP on the local machine only. The agent of a chat gets it as its MCP server; another client connects to the same one. A client that is new asks once, the app shows its name, and the user allows or refuses it; an allowed client gets a token of its own, which the user can take back in the settings. Every tool call becomes an operation of the document, with the name of the client that made it, in the undo history.

## Consequences

Each tool is written and tested once. A client that the user allowed reads and changes every open document, so the tools never touch files outside them, and the export writes only where the user chose. The tools are described for agents first: their names, their parameters in mm and their errors say what an agent needs to correct a call.
