# The setup installs Claude Code in a terminal that the user sees

- Status: accepted
- Date: 2026-12-23

## Context

The chat is what Promptline is for, and it needs a program that comes from somebody else ([decision 0004](0004-the-agents-are-the-command-line-tools-of-the-user.md)). Who buys a laser has seldom opened a terminal. The welcome named an address and a command to type, and where Claude Code wasn't signed in, the chat repeated its words for its own terminal, *Please run /login*. A new user stood before a chat that didn't answer.

Two limits shape what the app may do. Anthropic lets a user sign in to the unmodified Claude Code with his own plan, but doesn't let another product offer the sign-in of claude.ai, or handle what it gives. And an installer that runs unseen, from a click in an app that isn't signed yet, asks for trust that the app hasn't earned.

## Options

1. Links and commands to copy. Nothing can go wrong in the app, and most new users stop there.
2. The app downloads Claude Code, checks it and installs it by itself, then starts its sign-in behind the window. Smooth where it works. It repeats the installer of Anthropic, which changes; the code that a sign-in may ask for has no field to go into; and the user can't see what ran.
3. A button that opens the terminal of the system with the commands that Anthropic documents, one after the other: the installer, then `claude auth login`.

## Decision

Option 3. The button writes a short script into the folder of the agents and opens it in the terminal: PowerShell on Windows, Terminal on macOS, the first that is there of the usual ones on Linux. The script holds only commands of Anthropic and OpenAI and the path of the program, nothing that the user or the agent wrote. The sheet asks the agent itself every four seconds whether it is ready, for a quarter of an hour, and so needs to know nothing of the terminal. Without a terminal that it knows, the row says the command.

Installed by Homebrew, WinGet or npm, Claude Code is found all the same, as Promptline looks into the folders of all of them, and the button for an old one runs `claude update`, which knows how it came.

## Consequences

A new user gets from the welcome to the chat with one click, a sign-in in the browser and a look at a terminal that says what it does. The addresses of the installers and the names of the commands are Anthropic's and can change: they stand in one place, `src/main/agents/setup.ts`. The end-to-end test reads the script and opens no terminal (`PROMPTLINE_NO_TERMINAL`), so a change of the installer shows only by hand.
