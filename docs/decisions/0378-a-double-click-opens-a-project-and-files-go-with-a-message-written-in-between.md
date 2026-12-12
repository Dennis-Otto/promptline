# A double click opens a project, and files go with a message written in between

- Status: accepted
- Date: 2026-12-12

## Context

A project of Promptline, a file `.promptline`, didn't open with a double click: the user had to start Promptline and choose the file in it. The installers named no type of file, and the app read no project off its command line or from macOS. Nothing kept a second Promptline from starting either: such a start would have taken the port of the MCP server, and at its start it ends the agents that a crashed Promptline left, which would have been those of the first.

A message written while the agent works took only its words: the files of the field waited for the next message. A turn of Claude Code started without files runs without its Read tool, which it gets only where the first message of the turn has files, so it couldn't have read a file named later anyway. Codex goes on after such a message with `codex exec resume`, which got no pictures.

## Options

For opening:

1. **A second window, as a second app.** Each double click starts a Promptline of its own. Two apps would share the folder of the user's data, the port of the MCP server and the copy kept after a crash.
2. **One Promptline a profile.** The installers register the type; a second start hands its command line to the app that runs and ends at once, and the app opens each project in a tab of its own.

For the files of a message written in between, to Claude Code:

1. **The Read tool always.** Every turn would start with it, also those without files, and the agent could read any file of the computer.
2. **A new process with the Read tool.** Claude Code would be stopped at a safe point and go on in its session in a process that has it, as Codex does; a turn stopped in the middle of an answer could lose that answer.
3. **The files as parts of the message.** The line of input of Claude Code takes pictures and documents beside the words, as the API does, without any tool: a test of Claude Code 2.1 with `--tools ""` read a PNG, a PDF and a text this way.

## Decision

Option 2 for opening, and option 3 for the files.

- **The installers.** electron-builder registers `.promptline` on each system: on Windows under the class `Promptline.Project` for the user who installs it, which the uninstaller takes back; on macOS as a type of document that the app owns, in its `Info.plist`; on Linux in the desktop entry, as `application/x-promptline`. Files of xTool Studio keep their own app.
- **One app.** The entry of the main process takes the lock of the profile's folder before anything else. A second start hands its command line over and ends there, before it touches the agents' processes or the files of the first. The lock belongs to the folder of the user's data, so a test, which has a folder of its own, runs beside the user's Promptline.
- **Opening.** The projects on the command line of the first start, those of a second start, read from the folder that it started in, and those that macOS hands over by `open-file` wait until the page of the window shows and a copy that a crash left was offered back. Then they open one after the other, each as *Open* opens a project: in the new document where it has no changes, otherwise in a tab of its own. A project of xTool Studio given on the command line opens too, as *Open* opens it. The window comes to the front, out of the taskbar too, and on macOS a project given while the app has no window opens one.

- **Files in between.** The field sends its files with a message written while the agent works, as with any message, and a message of files alone goes too. The main process checks and keeps them as those of a message: the chat shows them with the message where the agent read it, the phone loads its pictures, and a message that Stop left unread comes back into the field with its files.
- **To Claude Code.** The pictures, the PDFs and the texts come as parts of the line of the message: each picture as a JPEG of at most 1568 pixels, as large as the model sees one, or as it is where the codec can't read it and it has at most 3.75 MB; a PDF as it is; a text of at most 100,000 characters. All of them have at most 20 MB in base64, the rest stays out. The SVG files and the projects of xTool Studio come by their paths, for `read_svg`, `import_svg` and `import_xs`. The words name every file by its path, so that a tool can place a picture.
- **To Codex.** The pictures go with `--image` as it goes on in its session, and the words name all files as those of a message.

## Consequences

- A developer's start from the sources without `PROMPTLINE_USER_DATA` shares the folder of an installed Promptline, so it hands its command line to the installed one while that runs.
- The end-to-end test starts the app a second time with a project and checks that it ends at once and the first opens the project; on macOS it checks the type in the installed app's `Info.plist`. The installer of Windows writes the registry only when it installs, which the test of the installed app skips.
- Pictures written in between reach Claude Code at its next step, without a new process. Each request of the turn after carries them in base64, as a picture that the Read tool opened would be.
- A text longer than 100,000 characters, such as a large DXF, reaches Claude Code cut when written in between; sent with a message of its own, the Read tool reads all of it.
- The end-to-end test sends a picture while the stand-in for Claude Code works, which answers with the kinds of the parts it got.
