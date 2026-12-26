---
description: "What to do when Promptline doesn't open, the chat has no agent, a device isn't found, pictures or 3D don't work, xTool Studio stays closed or an update fails, and how to report a problem."
---

# When something goes wrong

Look for what you see. If nothing here helps, [report it](#report-a-problem).

## Installing and starting

- **Windows says *Windows protected your PC*.** The installer has no signature yet. *More info*, then *Run anyway*.
- **macOS doesn't open the app, or calls it damaged.** It has no signature of Apple yet. [Open an unsigned installer](releases.md#open-an-unsigned-installer) says how to allow it.
- **Linux doesn't start the AppImage.** Make it executable first: `chmod +x promptline-*.AppImage`.
- **Linux says that AppImages require FUSE,** or that `libfuse.so.2` is missing, as Ubuntu does from 22.04 on. Install it with `sudo apt install libfuse2t64`, on Ubuntu 22.04 `sudo apt install libfuse2`.
- **It says *Promptline couldn't start its canvas*.** Start Promptline again, and update the driver of the graphics card. If it stays, [report it](#report-a-problem) with the reason that it names.
- **You closed the setup too early.** *Setup of the first start…* in the settings opens it again.

## The chat

- **You have the free plan of Claude.** It doesn't include Claude Code. Take a paid plan, chat with ChatGPT through Codex instead, or draw by hand.
- **Claude Code isn't found.** *Set Up the Chat…* under the message, or *Setup of the first start…* in the settings, opens the setup. *Install…* there runs the installer of Anthropic in a terminal, then the sign-in in your browser. Where it is installed but not found, give the path of its program in the settings, under *Chat*, in the field *Claude Code*.
- **It is installed, but not signed in.** *Sign In…* in the setup starts the sign-in of Claude Code in a terminal; `claude auth login` there does the same. Promptline has no sign-in of its own.
- **ChatGPT can't be chosen.** It needs [Codex](https://github.com/openai/codex) of OpenAI, its app or its command-line tool, signed in with ChatGPT.
- **The service doesn't answer.** The agent tries again by itself, and the chat counts the tries. If all of them fail, send the message again later; [status.claude.com](https://status.claude.com) says how Claude is doing.
- **It says that it no longer has its notes of the chat.** Claude Code keeps them for about a month and on one computer. It reads the messages again and goes on; tell it what it misses.
- **The agent says nothing.** After 60 seconds, or 5 minutes while Claude Code writes a whole drawing in one step, the chat says how long it has waited. *Try again* sends the message once more, without doing again what is done; *Stop* ends it.
- **A limit of the plan stopped it.** The chat says when the limit starts anew and goes on by itself then, or the other agent takes over with a click ([When a limit stops the agent](check-and-chat.md#when-a-limit-stops-the-agent)).
- **The chat can't reach the drawing.** The MCP server of Promptline didn't start, often because another program uses its port. Change *Port of the MCP server* in the settings and start Promptline again.
- **It drew something wrong.** *Undo This Answer's Changes* under the answer takes all of it back.
- **Each message uses much of the limit.** A long chat costs more with every step, as the agent reads all of it again. Promptline has it summed up at 200,000 tokens; a new chat for the next project costs least ([What a task costs](check-and-chat.md#what-a-task-costs)).

## The machine

- **No device is found.** The device and the computer have to be in the same network, not one of them in the guest network. Switch the device on, search again, or type its IP address, as your router lists it. The search goes out of every network adapter of the computer, so a VPN, WSL, Hyper-V or Docker beside the Wi-Fi doesn't hide the devices.
- **Pairing ends without a link.** Press the button on the device while the window waits for it.
- **The certificate of the device changed.** Remove the device with the bin in its row and pair it again.
- **The camera of the X1 is busy.** Its live video goes to one program at a time. Close it in xTool Studio or Home Assistant, then *Try again*.
- **A scan or a measurement doesn't start.** Close the lid and take away what the head could hit. The sheet says what the device answered. A feature with the word *Experimental* hasn't run on a real device yet; [the checklist](xtool-devices.md#a-checklist-for-the-first-tests) leads you through its test, step by step.

## xTool Studio

- **Nothing opens.** Install xTool Studio, and open a file of *Save xTool Files…* there by hand to see that it takes it.
- **You work on Linux.** xTool Studio runs on Windows and macOS only. *Save xTool Files…* in the menu *File* writes a file for each plate, to open in xTool Studio on another computer.
- **It shows the design as it was before.** Studio never reads a file again that it has open. Promptline therefore writes a new file for a changed design, which opens in a tab of its own; close the old tab.
- **An object doesn't run.** A layer of the process *—* goes over switched off. Give the layer a process.
- **Opening is refused.** Promptline says why, such as a part on a clamp that the photo of the bed found: keep the holder free first, or move the part. Where what it calls a holder is none, such as the edge of the board, say so in the chat.
- **It asks for power and speed.** A layer has none, as no material is chosen. Choose the material above the layers. *Open All the Same* hands the job over without values, for you to set in xTool Studio.

## Cuts and engravings

- **Parts don't fit.** Measure your kerf with the [kerf test](xtool-devices.md#material-tests); the material's own value is an estimate.
- **The laser doesn't cut through, or burns too dark.** A [material test](xtool-devices.md#material-tests) finds the values for your material and your module.
- **A picture engraves blurred.** It has too few pixels for its size: *Bring to 500 PPI* in the inspector ([Sharp for its size](pictures.md#sharp-for-its-size)).
- **The laser runs a line twice.** *Clean Up Paths* in the context menu takes away lines that lie on others.

## Pictures and 3D

- **A model doesn't download.** The first use of each model needs the internet and a moment ([What runs on your computer](pictures.md#what-runs-on-your-computer)). Try again later.
- **The picture model refuses a motif.** It does so by its own rules, which Promptline can't switch off. Send a picture of the motif yourself and vectorize it.
- **No new pictures come.** The budget of the month in the settings may be reached, or the credit of the key used up; the row of the job says which.
- **The 3D view doesn't start.** It needs WebGL, which comes with the driver of the graphics card and which some virtual machines and remote sessions lack. The canvas draws without it, and a crystal keeps its sizes and its export.
- **SolidCraft isn't installed.** You need it only to build the model in a CAD app; the 3D view, the guides and the product pictures work without it. [Install SolidCraft](3d.md#install-solidcraft) says where to get it and where Promptline looks for it.

## The phone

[When it doesn't connect](phone.md#when-it-doesnt-connect) has a table for the phone and its live video.

## Updates

- **The update doesn't install on macOS.** An app without a signature of Apple can't update itself. The sheet opens the download page, where you get the new `.dmg`.
- **No update shows.** *Check for Updates…* in the menu looks at once.

## Something is lost

- **After a crash,** the next start offers the changes that weren't saved, from a copy that is at most two minutes old.
- **The file was changed elsewhere,** such as on another computer through a synced folder: *Save* asks before it writes over it. *Save As…* keeps both.
- **A project doesn't open, or not all of it came in:** Promptline says why. Where a newer Promptline saved it, update the one on this computer. Where the file is damaged, as after a copy that broke off, open the earlier version that it offers, or take another copy of it. Where neither is at hand, *Open What Is Left* opens every object that can still be read as a new drawing and names those that can't; the damaged file stays as it is. *Save As…* keeps the file as it is; *Save* would take what is missing out of it for good.
- **You saved something that you didn't want:** *Earlier Versions* in the menu *File* has [what you saved before](editor.md#projects-tabs-and-files).
- **After a wrong step,** undo takes it back, and the panel *History* goes to any step since you opened the project.

## Report a problem

*Report a Problem…* in the menu shows the last errors of the app, without paths, names of files, addresses or serial numbers. *Copy and Open GitHub* copies them and opens a new [bug report](https://github.com/Dennis-Otto/promptline/issues/new?template=bug_report.yml) to paste them into. Nothing is sent by itself.

For a question, use the [discussions](https://github.com/Dennis-Otto/promptline/discussions). English and German are both welcome.
