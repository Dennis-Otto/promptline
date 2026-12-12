# A double click opens a project in the Promptline that runs

- Status: accepted
- Date: 2026-12-12

## Context

A project of Promptline, a file `.promptline`, didn't open with a double click: the user had to start Promptline and choose the file in it. The installers named no type of file, and the app read no project off its command line or from macOS. Nothing kept a second Promptline from starting either: such a start would have taken the port of the MCP server, and at its start it ends the agents that a crashed Promptline left, which would have been those of the first.

## Options

1. **A second window, as a second app.** Each double click starts a Promptline of its own. Two apps would share the folder of the user's data, the port of the MCP server and the copy kept after a crash.
2. **One Promptline a profile.** The installers register the type; a second start hands its command line to the app that runs and ends at once, and the app opens each project in a tab of its own.

## Decision

Option 2.

- **The installers.** electron-builder registers `.promptline` on each system: on Windows under the class `Promptline.Project` for the user who installs it, which the uninstaller takes back; on macOS as a type of document that the app owns, in its `Info.plist`; on Linux in the desktop entry, as `application/x-promptline`. Files of xTool Studio keep their own app.
- **One app.** The entry of the main process takes the lock of the profile's folder before anything else. A second start hands its command line over and ends there, before it touches the agents' processes or the files of the first. The lock belongs to the folder of the user's data, so a test, which has a folder of its own, runs beside the user's Promptline.
- **Opening.** The projects on the command line of the first start, those of a second start, read from the folder that it started in, and those that macOS hands over by `open-file` wait until the page of the window shows and a copy that a crash left was offered back. Then they open one after the other, each as *Open* opens a project: in the new document where it has no changes, otherwise in a tab of its own. A project of xTool Studio given on the command line opens too, as *Open* opens it. The window comes to the front, out of the taskbar too, and on macOS a project given while the app has no window opens one.

## Consequences

- A developer's start from the sources without `PROMPTLINE_USER_DATA` shares the folder of an installed Promptline, so it hands its command line to the installed one while that runs.
- The end-to-end test starts the app a second time with a project and checks that it ends at once and the first opens the project; on macOS it checks the type in the installed app's `Info.plist`. The installer of Windows writes the registry only when it installs, which the test of the installed app skips.
