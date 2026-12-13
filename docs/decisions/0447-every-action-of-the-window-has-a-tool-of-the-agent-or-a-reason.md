# Every action of the window has a tool of the agent, or a reason why it needs none, and a test keeps it so

- Status: accepted
- Date: 2026-12-13

## Context

The chat agent works only through Promptline's own MCP tools ([0005](0005-one-mcp-server-is-the-only-way-to-change-a-document.md)). Three requests of one day failed for the same reason: the user did something in the window that the agent had no tool for. They were the plate that the window shows, the agent's own previews as a picture to start from, and removing a bed photo. The analysis of the chat logs found five more, such as placing parts on the material and exporting a PNG. Nothing told a new button that the agent couldn't follow it.

## Options

1. **A list kept by hand.** A table of the window's actions and their tools in the docs. It goes stale with the next button, and nothing fails.
2. **A test against a list kept by hand.** Fails only where someone added the new button to the list, which is the step that gets forgotten.
3. **A test against what the window is built of.** The test reads the actions from the registry of commands, the menus, the shortcuts, the controls and sheets of the page, the fields and buttons of the inspector, the rows that clicks choose, and the buttons of the sheet of the devices. A map in the main process gives each action its tools, or a reason from a short list.

## Decision

Option 3.

- **The actions.** `test/window-actions.ts` reads them from the window's own sources, about 610 of them; a new button, field, sheet or menu item shows up without anyone listing it.
- **The map.** `src/main/mcp/parity.ts` names the tools of each action, or one of seven reasons why the agent needs none: the user's own hand (a dialog of the system, pairing, a secret), the user's side of the chat, arranging the window, a gesture that picks a target, switching documents, the app's own settings, and the menus of the system. An action that is another way to a command takes the command's tools.
- **The test.** `test/agent-parity.test.ts` fails on an action without tools or a reason, on a tool that the server doesn't have, and on an entry whose action went away. It also keeps the reasons few, and fewer than a third of the actions without a tool.
- **The view.** What the user sees is state the agent needs: `get_view` reads the selection, the plate, the zoom, the part in sight and the switches of the status bar; `set_view` and `select_objects` change them through the window's own functions, so the canvas follows.
- **Rules as refusals.** Where the window can't do something, the tool refuses with a message that says what to do instead, such as selecting on a hidden layer, because the agent doesn't read descriptions closely.

## Consequences

- A new action of the window needs its tool, or a reason, in the same pull request; the test says which.
- The agent can select, zoom, copy, arrange, save, export files for the chat, keep machines, place parts on the material and open parts of a plate in xTool Studio, and every tool that takes ids takes a layer.
- Opening the same design in xTool Studio again opens its file again, as xTool Studio left it, instead of a numbered copy.
