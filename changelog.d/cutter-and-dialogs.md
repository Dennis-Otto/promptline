### Bug fixes

- **A key meant for the chat no longer moves a device.** The question before the X1 moves its head, or the O1 or the C1 scans, takes the keyboard as it opens. Whoever was still typing to the chat could say yes with the next space or Enter. A yes counts now once the question has stood there for a moment; *Cancel* counts at once.
- **Pictures without a background are no longer black for the agent and the phone.** A logo in black on nothing came to the agent, to a phone, to the previews of the chat and to fal.ai as a black square. They see it on white now.
- **The C1 stays paired when your router gives it another address.** Promptline finds it again by itself, where you had to pair it anew at its button.
- **A scan of the C1 goes on when the WLAN loses an answer.** The C1 scanned on, but Promptline said that it doesn't answer.
- **Tracing a blank leaves alone what you do meanwhile.** A scan fetched while the search ran was replaced by the one before, and an outline drawn meanwhile could make the trace fail.
- **A 3D model of fal.ai isn't lost to a short break of the connection.** It is made and billed all the same, so Promptline asks again for a minute.
- **Downloads of models that stand still** end after a minute without a byte, so that you can start them again. Before, every later depth map waited for them.
- **Projects with a chat of an older Promptline open on a full disk too,** and a pairing with a device survives a crash while it is saved.
- The bar above the canvas says why where the picture for a depth map can't be read, instead of drawing on for good.

### Performance

- **Texts along a curve in a font of the project:** each step decoded the whole font again for each such text, some 5 ms for a font of 9 MB; now it takes none.
