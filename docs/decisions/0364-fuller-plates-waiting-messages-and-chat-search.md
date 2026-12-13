# Each plate takes the most material, the phone shows messages written meanwhile, and the chat has a search and a sheet of its pictures and PDFs

- Status: accepted
- Date: 2026-12-10

## Context

The user wants nesting onto several plates to move parts between the plates and check whether a part fits better onto another plate. In a box of their own, nesting over all plates had laid the lid and all the small parts onto the first plate, and each large panel alone onto a plate of its own.

Nesting laid the plates one after the other: the first took as many parts as fit, from all of them, and what it left went onto the next. Of the ways that it tried for a plate, it kept the one that left the fewest parts out. That gathers the small parts on the first plates and pushes the large ones onto the last, whose rest then is small.

The user also saw that messages written while the agent works don't show in the chat of the phone. The window shows such a message over its field until the agent reads it at its next step; the phone had only the chat as the app logs it, which takes the message in once the agent reads it.

In a long chat the user scrolls for minutes to find a step again, or a picture or a PDF that the chat made. They want a search that jumps to the places of the chat, and one place that shows all the pictures and PDFs, each to view or download on a click, and, read further up, an arrow down that goes straight back to the end of the chat. And the chat of the phone showed no card for a PDF that the chat made, which the window shows with **Open** and **Download**.

## Options

1. **Look back after the nesting.** Each part of the last plate tried onto each plate before it, that plate laid anew with the part. Tried on 17 drawings of 30 to 40 parts on A3: it never moved enough to save a plate, and seldom a part, as the plate laid anew with one more part lays its own parts as before; it took 2 to 7 s more each time.
2. **Each plate takes the most material.** Where a plate comes after it, the way that lays the most of the parts by their area beats one that lays more of them; one that lays all still comes first.
3. **Several whole nestings with other rules, the best kept.** As long again for each rule.

For the search, the search of Chromium (`findInPage`) finds in the whole window, the canvas, the inspector and the sheets too, and marks its places in a way that the page doesn't style; a filter that hides the messages without the words loses where they stand. The page itself finds the words in the text of the messages and marks them with the CSS Custom Highlight API, which leaves the messages as they are.

## Decision

Option 2, and plates that the nesting emptied go. The chat finds its words itself and marks them, and its pictures and PDFs have a sheet of their own.

- **Fuller plates.** `shapeNestSteps` takes `onward`: where what is left goes on onto a plate after this one, a way that lays all the parts comes first, then the most area laid, then as before. `plateNestSteps` asks it of every plate but the last it may lay onto, so that a nesting kept to one plate (`plates: false`, variants) still lays as many parts as fit.
- **Plates that go.** A plate at the end that held something before and nothing after the nesting goes; one that was empty before stays, as the user added it.
- **Messages written meanwhile on the phone.** Main keeps the messages that wait for the agent's next step, a new list at each change, and the phone gets them with its chat: at its end, dashed and marked to be read at the next step, as over the field of the window. One that the agent read shows as written while it worked, as in the window. The list empties as the turn ends; what the agent never read goes back into the field of the window.
- **What the agent read stays read.** The event that says the agent read a message can come to the window after the answer that the turn ended, so the window put a message read at the very end back into the field. Main now answers the turn with the messages that the agent never read, and the window puts back only those.
- **The search of the chat.** `findIn` (`src/renderer/chat-find.ts`) finds the words in the pieces of text of each message as one text, without regard to case, and gives each place as its first and last piece, so that words over a bold piece are found as one. Buttons, icons, what is hidden and folded thoughts aren't read. Ctrl+F is a command of the menu View, which works from a field too, as the search of a browser does.
- **The sheet of the pictures and PDFs.** It reads the slideshows and the cards of the files of the chat as they are, the newest first, so it needs nothing kept of its own. A picture shows as the chat has it at once and then whole, through `chat-picture`, which reads only a file of the chat (`attachedFiles`). **Show in Chat** scrolls to the slideshow and shows the picture in it. A chat that made its guide again held rows of one name that nobody told apart, so the chat keeps when it made each file (`made`), the files of a chat of before take the time of their file while it is there, and the sheet shows the PDFs of one name as one, the newest with its date, the older ones folded under it in a `details`.
- **PDFs on the phone.** The chat of the phone has the card of a file as the window has it. Its link is `/file/<key>/<token>/<name>`: the key is a hash of the path, which the phone never sees, and the token an HMAC of the key with a secret that the server makes at each start. The link holds without the cookie of the page, as a PDF opens in a browser of its own and the app on the home screen of an iPhone keeps cookies apart from Safari. The server answers only for a file that the chat still offers, a PDF shown unless `save=1` asks to save it, any other file only saved, with `nosniff` and without a cache.
- **The arrow to the end.** Scrolled more than 160 pixels above the end, the chat of the window and that of the phone show an arrow down over their end, which takes no room of its own; a click scrolls to the end, smoothly unless the system asks for less motion. `awayFromEnd` (`src/renderer/chat-end.ts`) decides it for both.
- On 12 drawings of 40 rectangles on A3, the plates were as many as before, and the rest of the last plate was larger on 10 and the same on 2: from 67 to 78 %, from 73 to 87 %, and so on. It takes no more time.

## Consequences

- Each plate a nesting lays tries all the parts still to lay, from every plate after it, so a part goes onto the first plate where it fits best by area.
- Small parts no longer gather on the first plate: they fill the gaps beside the large parts of later plates.
- The window and the chat show the same ways as before, one plate after the other.
- The nest button keeps what the nesting said while the inspector draws anew, until the selection changes or a nesting starts again; it went with the button that the inspector drew anew before.
- A part that a plate leaves out doesn't come back to that plate: a nesting that swaps parts between plates stays an idea for later.
- The search finds only what the chat shows: words of a folded thought or of a file sent along aren't found until they show.
- Whoever has the link of a file has the file while that run of Promptline offers it, as with a link of a shared file; the link goes only to the paired page, and only in the home network.
- A picture that the chat holds only small, as a restored chat may, shows large as that small picture where the app may not read its file.
