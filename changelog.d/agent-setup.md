### Features

- **The setup installs Claude Code for you.** Where it is missing, *Install…* in the welcome opens a terminal that runs the installer of Anthropic and then the sign-in in your browser; *Sign In…* and *Update…* do the same for one that is signed out or old, and for Codex. The sheet turns to *Ready* by itself.
- **Codex is found as a command-line tool too,** as npm, Homebrew or its own installer puts it on the computer, so that ChatGPT works in the chat on Linux as well.

### Bug fixes

- A project older than a month, or from another computer, can chat again. Claude Code had thrown its session away, and every message ended with *The agent stopped before it was done*; now it reads the messages of the chat again and goes on.
- Claude Code is found where its installer or Homebrew put it, also when macOS opens Promptline from the Dock, and right after the installation.
- An agent that is missing, signed out or too old says so in the chat, with a button that opens the setup, not with *Please run /login* or an error of the system.
- Codex on a shaky network no longer fills the chat with red errors while it goes on working. The chat shows quietly which try runs, for Claude Code too, and says when a long chat is summed up.
- An error of the service shows once, not twice, and one of Codex no longer names Claude Code.
- A 3D model sent while Claude Code works reaches it as a file, not as 100,000 letters of broken text that used up your plan.
- The models of ChatGPT come into the list once you signed in to Codex, without a new start of Promptline.
- **Aligning to marks** lays the cut onto the print also where you moved the design while the camera looked. It lay beside the print before, without a word.
