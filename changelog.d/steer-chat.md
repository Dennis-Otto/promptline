### Added

- **Write in between while the agent works.** While Claude Code or Codex works on a message, the field of the chat stays open: what you send waits over the field and goes to the agent at its next step, so that you can correct it as soon as it heads the wrong way, without stopping it and without losing what it did. Claude Code reads it after the tool that runs; Codex stops after its tool and goes on in the same session with your message. It shows in the chat where the agent read it, marked as written in between, and the project file keeps it there. A message the agent didn't read before Stop comes back into the field.

### Fixed

- **Every call of Codex has its row in the chat.** Codex numbers the steps of each run from the start, so the calls of a second message took the place of rows of the first and stayed hidden; each run now gives its calls ids of their own.
