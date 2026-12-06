### Features

- **A clock kit as the sample project:** the first tab now opens the kit of a wall clock on the whole working area of the X1, to cut from 3 mm birch plywood. Its dial has a sunburst engraved in greys, a guilloché rosette and a band of waved rings scored around it, the minutes, twelve indices, Roman numerals and words on a helper circle; beside it lie five wheels with involute teeth that the parameter Modul drives, an escape wheel, the hands, a living hinge and a comb that tests the kerf in the thickness of the parameter Dicke. The check of the machine finds nothing in it, and each layer has the values of the X1 for birch.

### Bug fixes

- **Formulas from an agent:** an agent that gave an object the formula of one field over the MCP server, such as `{"width": "length - 2*thickness"}`, got an error that named every other field, and nothing changed. The formula now takes, as the description of the tool says.
- **Switching tabs on macOS and Linux:** while the chat of a tab still had Claude Code running, switching to another tab, closing the tab or stopping the chat failed with "Maximum call stack size exceeded", and the other tab didn't open. The process of the chat now ends as it should.
- **Names in a series stay in the middle:** a text that keeps to the centre of another object, such as the name on a key ring, sat off its middle in each copy of a series whose words were shorter or longer than `{Name}`. Each copy now has its words in the middle.
