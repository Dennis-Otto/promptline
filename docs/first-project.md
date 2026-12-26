---
description: "Your first project in Promptline, step by step: a box with finger joints and an engraved lid, from an empty tab to xTool Studio, with the chat or by hand."
---

# Your first project

A box with finger joints and an engraved lid, from an empty tab to the job in xTool Studio. You can make it with the chat or by hand. Any other project goes the same way.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/box.dark.gif">
  <img src="images/screenshots/box.gif" alt="The chat draws a tool chest with finger joints and an engraved lid, lays its panels onto the X1, and makes it anew for thicker plywood." width="1024">
</picture>

## Before you start

- **Promptline.** It costs nothing. [Releases and installers](releases.md) says which file is yours and how to open it.
- **For the chat, one of two:** [Claude Code](https://code.claude.com/docs/en/setup) with a paid plan of Claude, from Pro on, which step 1 installs for you, or [Codex](https://github.com/openai/codex) signed in with your ChatGPT ([what each plan includes](https://learn.chatgpt.com/docs/pricing)). Without either, you draw by hand; steps 2 and 5 say how.
- **For the job itself,** [xTool Studio](https://www.xtool.com/pages/xtool-studio-software-download), on Windows or macOS. There is none for Linux: *Save xTool Files…* in the menu *File* writes the project there, to open on another computer.
- **For step 9,** a rest of your material, to cut a small comb from.

## 1. Set it up

Start Promptline. At the first start, one sheet shows how you work here in three steps, describe, check and make, and has everything chosen already: the language, your machine, and whether Claude Code and ChatGPT through Codex are ready. *Check again* looks once more after you signed in. *Get started* closes it.

Where Claude Code is missing or not signed in, *Install…* or *Sign In…* beside it opens a terminal that does it with the commands of Anthropic. Follow it and your browser; the sheet turns to *Ready* by itself. Codex has *Sign In…* too, and *How to Install* opens its page.

*Pair a device…* links your X1, O1 or C1, so that a photo or a scan of the material lies under the drawing. It is optional, and you find it again under *xTool Devices…* in the menu ([xTool devices](xtool-devices.md)).

## 2. Say what you want

A new tab asks *What do you want to make?*

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/start.dark.png">
  <img src="images/screenshots/start.png" alt="The start page of a new tab: the question What do you want to make?, ideas for the chat, parts that come at once, and the sample project." width="1280">
</picture>

- **With the chat:** click into the field and write, for instance: *A tool chest of 220 × 140 × 90 mm with finger joints and a lid, from 4 mm poplar plywood.* Enter sends it.
- **By hand:** choose *Box with Finger Joints* below, type its width, depth and height, check the thickness of the material, tick *With a lid*, and click *Make*.

## 3. Watch, and steer

The agent draws on the canvas while you watch, and its steps show in the chat. Write in between when something should go another way: it reads that at its next step.

Under its answer, *Before* shows the drawing as it was while you hold it, and *Undo This Answer's Changes* takes everything back at once. The buttons above the field offer what you'll likely say next.

## 4. Choose the material

Did you say on the start page what lies in the laser? Then it is chosen already, and you go on with step 5. Otherwise open the panel *Layers* in the sidebar, or click *choose a material* in the inspector of anything selected, and choose your material at its top, such as poplar plywood of 4 mm. It sets the power, the speed and the passes of each layer.

Is yours not in the list? *Edit Materials…* at its end adds it. *Material Test…* in the + menu finds its values on a rest ([Material tests](xtool-devices.md#material-tests)).

## 5. Put something on the lid

- **With the chat:** *Engrave a compass rose in the middle of the lid.* Send a photo or a sketch along if you have one: the paperclip adds files, the pencil beside it opens a pad to draw on.
- **By hand:** press T, click on the lid and type. The first row of the inspector says what the laser does with it: *Engrave*. *Centre on an object* under *More… → Arrange* in the inspector, then a click on the lid, keeps it in the middle, wherever the lid goes.

## 6. Change your mind

*Make it for 6 mm poplar*, in the chat, or a new number in the inspector of the box: every finger is drawn again, the box keeps its size, and the text stays on the lid. [Parametric design](parametric.md) says how that works.

## 7. Lay it out

Select everything with Ctrl+A, or ⌘A on a Mac, and choose *Nest on the artboard* in the inspector, or ask the chat. The parts lie close together, and what doesn't fit goes onto a second plate.

## 8. Look before you burn

- **The check.** The shield in the status bar says *Ready* where nothing is to fix. Otherwise it counts what there is to check; a click lists it, and a click on a finding shows its place. Below it stands what the machine will do: how many objects it cuts, scores and engraves, with which power and speed, and whether a material is chosen at all.
- **The material.** The palette in the status bar shows the design as it comes off the bed.
- **In 3D.** *Assemble in 3D* in the search of the commands (Ctrl+K) puts the box together, to turn it and take it apart ([In 3D before you cut](3d.md)).

## 9. Test the fit

Finger joints fit by the kerf, the width that your laser burns away. Promptline's materials come with an estimate. *Kerf Test…* in the + menu lays out a comb to cut from a rest of the material. Its narrowest slot that still takes the tab tells your kerf; a click on that number keeps it for the material, and Promptline offers to bring the box to it.

## 10. Open it in xTool Studio

Save the project with Ctrl+S, or ⌘S. Then click *Open in xTool Studio* in the title bar. Studio opens the plate that you see, with the process and the values of each layer; where a layer has no power and speed yet, Promptline asks first. Lay in the material, check the preview there, and start the job.

With more than one plate, show the next one and open it the same way.

## Where to go next

- *Open the Sample Project* in the menu shows a finished design to look around in.
- [Working by hand](editor.md) has every tool and shortcut.
- [Pictures](pictures.md), [In 3D before you cut](3d.md) and [xTool devices](xtool-devices.md) go deeper.
- [Promptline on your phone](phone.md) lets you go on from the sofa.
- Something doesn't work? [When something goes wrong](troubleshooting.md).
