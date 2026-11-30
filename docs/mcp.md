---
description: "How an agent, such as Claude Code in a terminal, connects to the MCP server of Promptline and draws in its document."
---

# Agents over MCP

While Promptline is open, it serves its tools over [MCP](https://modelcontextprotocol.io) at `http://127.0.0.1:47321/mcp`, on this machine only, as [decision 0005](decisions/0005-one-mcp-server-is-the-only-way-to-change-a-document.md) decides. Every call of an agent is a step of the history with the name of its client, which undo takes back like a step by hand, and the window draws it at once.

## The tools

| Tool | What it does |
| --- | --- |
| `get_document` | the artboard and the layers from the top, with their objects; every property with `detail` |
| `add_shape` | a rectangle, an ellipse or a path, in mm, on a layer |
| `update_object` | the position, size, path, style, name or process of an object |
| `remove_objects` | objects by their ids, as one step |
| `add_layer`, `update_layer` | a layer with its process, and its name, process, visibility or lock |
| `set_artboard` | the size of the artboard, such as the working area of a machine |
| `undo`, `redo` | the newest step of the history, whoever made it |

A call that the document refuses answers with an error that says what is wrong and what it takes, so that the agent can correct it.

## Connect Claude Code during development

Each client needs a token. Until the app asks you to allow a new client, a developer names one token before starting the app, at least 16 characters:

```sh
export PROMPTLINE_MCP_TOKEN="$(openssl rand -hex 16)"
npm start
```

Then, in another terminal with the same token:

```sh
claude mcp add --transport http promptline http://127.0.0.1:47321/mcp --header "Authorization: Bearer $PROMPTLINE_MCP_TOKEN"
```

`PROMPTLINE_MCP_PORT` takes another port. A client without the token gets 401, and a page of another host can't reach the server, which accepts only the names of this machine.
