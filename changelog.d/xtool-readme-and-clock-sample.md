### Bug fixes

- **Formulas from an agent:** an agent that gave an object the formula of one field over the MCP server, such as `{"width": "length - 2*thickness"}`, got an error that named every other field, and nothing changed. The formula now takes, as the description of the tool says.
- **Switching tabs on macOS and Linux:** while the chat of a tab still had Claude Code running, switching to another tab, closing the tab or stopping the chat failed with "Maximum call stack size exceeded", and the other tab didn't open. The process of the chat now ends as it should.
- **Names in a series stay in the middle:** a text that keeps to the centre of another object, such as the name on a key ring, sat off its middle in each copy of a series whose words were shorter or longer than `{Name}`. Each copy now has its words in the middle.
