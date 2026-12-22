### Bug fixes

- **Saving:** a project, the settings, the recipes, the library of materials and the saved keys are written whole or not at all. A crash, a full disk or a power cut while Promptline saves leaves the file as it was before, not half of it.
- **Saving on leaving:** what still changes while Promptline saves a project that you close is saved too.
- **After a crash:** the copy of the changes that weren't saved stays until you answered whether to restore it, also where you close the window or nobody answers for two minutes, and what comes back is kept again at once. A copy that you don't want back or that can't be read whole stays as `recovery-old.promptline` in the data of the app.
- **Broken data:** where Promptline can't read its settings, recipes, materials or keys, it says so once and keeps the broken file, instead of writing over it.
- **Tabs:** closing the window asks about the changes of every tab, also while an agent works in one of them; the changes of the others went without a question. Another tab chosen while a project opens, or while a tab closes, no longer loses its drawing.
- **Closing while Promptline works:** the window asks before it stops the agent, or pictures that are being made and may cost money. They were stopped without a word.
- **Updates:** *Restart* asks about unsaved changes before the installer starts. The installer ended Promptline while it still asked.
- **Quitting on macOS:** Cmd+Q quits Promptline also where it first asks about changes. Only the window closed then.
- **Another tab meanwhile:** a depth map, a model of 3D, the text of a picture or an alignment that is done after you went on to another tab waits for its own project and goes there. It went into the project that showed, where a model could even take the place of another picture.
- **Pictures in the background** come into the chat that asked for them, with what they cost, and fill their placeholder, also where you are in another tab when they are done.
- **A message that breaks off**, as where a file can't be written, says why, and the chat and the tabs go on. They stayed locked until Promptline started again.
- **Requests that run here:** Stop ends a line drawing, a background or a depth map that Promptline makes itself, and the tab stays until it is done. A depth map asked for in the chat is made here now, without the agent.
- **Taking back an answer** takes back all steps of the agent and none of yours, also where you undid or drew something while it worked.
- **New pictures after a restart** come below your message. The first ones of each start joined an old slideshow far up in the chat, and those past eight were in the chat nowhere.
- **Files that you sent in the chat** stay for the agent after a restart. They were deleted at each start, and a new sketch could take the place of an old one under the same path.
- **Redo** brings back all that a step led to, however often you undo and redo it: a picture brought to 500 pixels per inch had its old pixels again after the second redo.
- **A window that broke down** for good asks about unsaved changes in a message box of the system. It couldn't be closed.
- **Depth maps** say why there is none also where the disk is full or the step is refused; the bar stayed at work. A model that doesn't fit on the disk no longer blames the connection.
- **Signing in at Atomm:** its window no longer gets your drawing with each step, and a question of Promptline shows in its own window, where it waited unseen in that of Atomm before. Closing Promptline closes it too.
- **The chat counts as changes:** a project in which you only talked, or had pictures made, asks before it closes, and a crash leaves a copy of it. Its chat was lost without a word.
- **Opening while the agent works:** a project that you double-click or choose meanwhile opens once the agent is done, and the chat says so. Nothing happened before.
- **Offset between devices:** the second test of the offset between the O1 and the X1 or the C1 opens in a tab of its own in xTool Studio, named after the offset kept. xTool Studio showed the lines of the first test again where its tab was still open, so that the offset was added twice.
- **Paid pictures:** the monthly budget holds over a restart. Promptline forgot at every start what the month had cost already.
- *Save the files for xTool Studio* takes the pictures at their 500 PPI, where it took a picture that was still being brought to them as coarse as it came.
- Opening in xTool Studio, saving for it and exporting never take the drawing of another tab that you open while they wait: they stop and say so. Nor does a file that you import go into another tab.
- A part whose name has a line break or is very long opens in xTool Studio on its own, and files for xTool Studio that can't be made say why.
- Where Windows doesn't start xTool Studio, such as one set to run as an administrator, Promptline says so and names the file, rather than showing an error of the system and saying that it opened.
- The agent reads a page that you link to also where a script of the page holds a "<", which left it without a word, and an address in German quotes loads.
- New pictures that came are never lost, nor is what they cost, where one of them can't be saved or can't go to its place on the drawing.
- A request to OpenAI or Google for a picture ends after ten minutes where the connection stands still, and says so where the answer breaks off.
- A quote whose PDF can't be saved, such as over one that is still open in a viewer, says why.
- A picture that you delete while Promptline downloads the model that makes pictures sharp no longer stops the others from being made sharp, and the bar above the canvas goes.

### Performance

- **Before**, under an answer of the agent, shows the drawing before it without sending all pictures of the project again: 78 MB in a large one.
- Files of many shapes come in at once: an SVG of 10,000 paths, which held all windows for more than four seconds, and a PDF of 20,000, which held them for a quarter of a minute.
- The windows go on answering while a scanned PDF of many pages or a large project of xTool Studio comes in, which held them for seconds, and while a picture is aligned to its print, for a second or more.
- New pictures with a clear background, and a spot of a picture that changes alone, no longer hold the windows for half a second to a second each.
- Papercraft of a large file of a model keeps the windows free from its first moment, and a model of many pieces shows them coming for three seconds at most.

### Security

- A project from someone else can no longer name a file of your computer, such as a key, for the agent, the chat or a phone to read: of the files that its chat names, Promptline reads only those that it keeps for the chat itself.
