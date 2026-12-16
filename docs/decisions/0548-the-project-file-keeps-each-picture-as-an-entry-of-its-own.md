# The project file keeps each picture as an entry of its own, and the document keeps its pictures in memory as data URLs

- Status: accepted
- Date: 2026-12-15

## Context

[Decision 0010](0010-a-project-is-one-file-with-its-chats.md) made a project one zip: the document as JSON, its images and its chats. Until now the images were not entries of their own: every picture, photo of the bed and font stood in `document.json` as a data URL of base64, and so did the pictures of the chat in `chat.json`.

The user's own project holds 43 pictures at 500 PPI; its `document.json` is 62 MB. The performance audit of 2026-12-15 measured a synthetic project of that size (size L: 10,165 objects, 47 pictures, 67 MB of pictures, a file of 86 MB), in Node and in the app (`test/bench`):

| What | Measured at L |
| --- | --- |
| Save: pack the file (`packProject`) | 13.8 s in Node, 20 to 36 s of CPU of the work thread in the app |
| The copy for recovery, every 2 minutes while the drawing has changes | the same pack |
| Open: unzip (`unzipSync`) | 2.3 to 3.2 s, of 4.4 s to read the file |
| A step of the user, the patch to the window, the history | before #542: 20 to 28 ms and seconds in the window; after #542 no longer in proportion to the bytes of the pictures |

Most of a save was deflate at work on 63 MB of base64, which hardly packs smaller: base64 carries 6 bits in each byte, and the bytes of a PNG or a JPEG are packed already. Most of an open was inflating it again.

The audit asked whether the pictures should leave the document altogether: kept by their hash in memory and in the file, the document holding only keys, which every consumer of a data URL resolves.

## Options

### In the file

1. **As before: data URLs in the JSON, deflated.** Simple; the cost above with every save, every copy for recovery and every open.
2. **The same JSON, stored without deflate.** Fast, but the file grows by a third: base64 is 4 characters for 3 bytes.
3. **Each picture an entry of its own, its bytes as they are, named by their SHA-256; the JSON names the entry where the data URL stood.** The file is as large as before or smaller, a picture that the document and the chat both hold is in it once, and the zip stores pictures without deflate. An older Promptline can't read the new file.

### In memory

1. **Keys in the document, the bytes in a store beside it.** The document, its patches and its history carry a few bytes for a picture. Every consumer of a picture resolves its key: about 60 files and 143 places read `.src` of a picture today, in the main process, the window, the phone, the exports and the tools of the agent, and the window needs the bytes over IPC by another way.
2. **Data URLs in memory, as before.** Nothing changes for any consumer; only the file changes.

## Decision

**In the file, option 3: the format 3.**

- `manifest.json` names the format 3 and, under `blobs`, the type of each entry by its hash, such as `image/png` or `font/ttf`.
- Each data URL of base64 of at least 4,096 characters in `document.json` and `chat.json` becomes the entry `blobs/<SHA-256 of its bytes in hex>`, its bytes as they are, and the JSON holds `promptline-blob:<hash>` in its place. The zip stores PNG, JPEG, WebP and GIF without deflate and deflates the rest, such as fonts. The entries have no extension, unlike the `pictures/<sha>.jpg` that [the plan of the performance](../performance.md) sketched, as fonts are entries too and the manifest names the type of each, which the data URL gets back as it was.
- Only base64 that gives the very same text back from its bytes becomes an entry, so that opening the file gives the very same string: base64 without its padding, with line breaks or with stray bits stays in the JSON as it was. So does a data URL of less than 4,096 characters, as the head of a picture that the check keeps.
- Opening puts each data URL back where its reference stands, once for each entry, so that the document and the chat share one string for one picture. A reference that the manifest doesn't name is a text like any other; a reference to an entry that the file lacks refuses the file and names the entry.
- Saving always writes the format 3. A file of the format 1 or 2 opens as before: its manifest names no blobs.
- The format of the document goes to 3, with an empty step from 2 in `MIGRATIONS`, since the document is the same: a Promptline of the format 2 refuses the new file with its own words, *"The document has the format 3; this Promptline reads up to the format 2. A newer Promptline reads it."*

**In memory, option 2, for now.** After #542, a step of the user no longer costs in proportion to the bytes of the pictures: its history keeps the operations that undo it, the window gets only the objects that changed, and the plates, the check and the price keep what they computed for each object. What still carries a picture's bytes is a step that changes that picture, about 0.8 MB to the window for a moved picture of 500 PPI, which structured cloning copies in a few milliseconds. Keys in memory would change 60 files for that gain, with the risk of a picture missing where a consumer forgot its key. They become worth it where a picture's bytes still travel whole: the tools that ask the window for a picture or a measure (`render_preview` sends the whole document, 68 MB at L), a tab opened, and the memory of the window. Those are the next steps, as references to what the window holds already, not as keys in the document; the store of the plan of the performance stays open for when they aren't enough.

## Consequences

Measured on the project of size L in Node, main (68647bff) against this record, alternating, best of 2 x 3:

| What | Format 2 | Format 3 |
| --- | ---: | ---: |
| pack: a save, and each copy for recovery | 19,495 ms | 529 to 694 ms |
| open: unzip, the JSON, the data URLs, the document | 4,676 ms | 804 to 985 ms |
| file size | 85.8 MB | 53.6 MB |

- The JSON of the document and of the chat is written without indentation and deflated at the level 1: of L it is 4.8 MB, which the level 6 packs 0.15 MB smaller in twice the time.
- Opening doesn't check the base64 of the pictures that it made itself from an entry of PNG or JPEG: the check of `checkObject` over 63 MB of base64 was most of what was left of an open.
- Exports are the same to the byte: the document in memory is the same after a save and an open (`test/project-blobs.test.ts` compares SVG and the files for xTool Studio before and after).
- A file of the format 3 opens only in this Promptline and later ones. The release notes say so.
- The fixture `test/fixtures/formats/v3-pictures` keeps a file of the format 3 with a picture that the drawing and the chat share, and every later Promptline opens it.
