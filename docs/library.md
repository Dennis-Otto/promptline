---
description: "One library on every computer: how the materials, templates, prices, blanks, stock and orders of Promptline stay the same on several computers through a folder of Nextcloud, OneDrive or iCloud, what is shared, and what happens when two of them change the same thing."
---

# One library on every computer

Who works on two computers has two libraries: the plywood measured on one is unknown to the other, and a template saved in the office is missing in the workshop. Let both use one folder, and what you save on one is there on the other.

## Turn it on

You need a folder that your computers keep the same already, such as one of Nextcloud, OneDrive, Dropbox or iCloud Drive, or a drive in your network.

1. On the first computer, open the settings, go to *On several computers* and choose *Choose Folder…*. In a folder with other files, Promptline makes one of its own, *Promptline Library*; an empty one it takes as it is.
2. Wait until your service has brought the folder to the other computer.
3. Choose the same folder there. Promptline finds the library in it, also where you choose the folder around it.

From then on it goes by itself: a change goes into the folder about a second later, and one of the other computer comes as soon as your service brings its file. The settings say when both were compared last, *Compare Now* does it at once, and *Show Folder* opens the folder.

## What is shared

| Shared | Stays on each computer |
| --- | --- |
| Materials: your own, the changed ones and those that you deleted, with the values that work | How the window looks: language, colours, panels, grid |
| Templates and recipes | What the chat runs on: Claude Code or Codex, its model and its rights |
| [Your blanks](editor.md#your-blanks) and [your stock](editor.md#your-stock), [your orders](orders.md) and [how each job came out](results.md) | Your projects and the files for xTool Studio, which are files of your own |
| Prices, the figures of a quote and the currency | Keys and sign-ins, which stay in the keychain of the system |
| Your own machines, the laser modules of the X1, the offsets of the devices and the cell of the bed | The addresses of your devices, a paired phone and the port of the MCP server |

A setting that you never changed isn't shared, so it takes nothing away from the other computer.

Your projects aren't part of it. They are files of your own: keep them in the synced folder as well, and open one on one computer at a time.

## When two computers change the same thing

- **One after the other,** the later change holds everywhere, and so does a deletion.
- **At the same time,** such as on the way without a network, the later change holds as well. The other version isn't lost: the computer that had it keeps it under *Earlier versions kept*, where a click takes it back or deletes it. The newest 60 stay.
- **As a computer joins,** what the folder has comes first, also where your service brings it only after that. What that computer had under the same name of its own stays there under *Earlier versions kept*.
- **Two templates or recipes of one name** both stay, the second one as *Door sign (2)*. The same one twice stays once.
- **A copy that your service makes** of a file that two computers wrote at once, such as *… (conflicted copy)*, is read as one more version and then removed.

The stock is counted the same way: where both computers book something out of one record at the same time, the later number holds, so look at it once both are together again.

Only what you delete in Promptline is deleted on the other computers. A file that is merely missing, as your service hasn't brought it yet or something removed it from the folder, comes back from the computers that have it. One that can't be read yet, as another program holds it or your service has brought only a part of it, is waited for: Promptline writes nothing over it.

## Without the folder

Each computer keeps the whole library in its own data and works without the network. A change counts from when you made it and goes into the folder once it can be reached again.

*Stop Sharing* ends it for this computer alone: everything stays here, and in the folder too.

After an update of one computer, do the same on the others. An older Promptline leaves alone what it can't read yet and takes it after its update; it says so where the whole folder is of a newer one.

## The folder

Each entry is a small file of JSON in a folder of its kind, such as `materials` or `templates`, and `promptline-library.json` marks the folder as a library. Whoever may read the folder can read all of it, so share it only with people who may know your prices, your customers and how to reach them. Promptline itself sends nothing anywhere: how the files get from one computer to the other, and whose computers they pass, is up to your service.
