# The agent reads SVG files, a message takes 50 files, and the user decides on motifs

- Status: accepted
- Date: 2026-12-09

## Context

A message of the chat took ten files. The user sent the parts of a box, each an SVG of its own, and the chat showed the same refusal four times, a line for each file past ten.

The agent placed SVG files with `import_svg`, and the prompt told it not to read them: Claude Code's Read tool cuts lines longer than 2000 characters, which the path data of an SVG has, and writing paths out again took long. So the agent could place a design but not build on it, change it or improve it, which the user asked for.

Asked for characters of a game, the agent of the chat refused to draw or generate them as protected, and OpenAI's picture model answered a job with a *safety rejection*. The user makes such things for private use, and decides that themselves: they want a note, not a refusal.

## Options

1. **A tool of Promptline that reads an SVG.** It answers with what the file holds, worked out by Promptline's own SVG reader, and with all of its markup in parts.
2. **The Read tool as it is.** It cuts the path data, so the agent sees the structure but not the shapes.
3. **Place first, then read the document.** `get_document` shows the placed shapes, but not the file: its groups, its texts and what `import_svg` leaves out are gone.

For the motifs of others, the options were to keep the agent's own refusal, or to let the user decide with a note. Getting a motif past the picture model in disguise was no option: its rules are OpenAI's.

## Decision

Option 1, the limit of files raised to 50, and the user deciding on motifs of others.

- **`read_svg`.** It takes the path of a file of the chat, refused for any other as with `import_svg`. It changes nothing in the document, and answers with:
  - its size in mm from its width, height and viewBox;
  - the box of what it draws at that size;
  - how many of each element;
  - the colours of the strokes and fills of its shapes;
  - its groups and layers by name and its texts, the first 50 each;
  - what `import_svg` leaves out, or why it can't place the file;
  - its markup in parts of at most 40,000 characters from `from`, with `next` for the next part.
- **`import_svg` with `own_size`.** Each drawing keeps the size that its file gives, as for parts drawn to measure, in rows from x, y. It is refused beside a size or `fill`.
- **The prompt.** A message with SVG files tells the agent to read them with `read_svg` where it builds on them, to place them with `import_svg` rather than writing their paths out, and then to change the shapes with the tools. The instructions of the MCP server say the same.
- **50 files.** Each file stays at most 20 MB; all of a message at most 200 MB together, ten of the largest, which the main process checks again.
- **One line.** Files that can't go stay out, and one line of the chat names them: a sentence for each reason with up to three names and how many more.

- **Motifs of others.** The instructions of the MCP server and the tool `generate_pictures` tell the agent: for a character of a game or a film, a logo or a brand, say once that it suits private use only, then draw, trace or generate it as asked, and don't refuse it for that alone. It doesn't disguise a motif to get past the picture model.
- **A refusal of the picture model.** Where the reason of a failed job names a safety rejection, a content policy or moderation, the chat line adds in the user's language that the picture model refused by its own rules, that Promptline can't switch that off, and that a picture of the motif that the user sends traces into lines with Vectorize for the Laser.

## Consequences

- **The agent can rework a design:** read its structure and path data, place it at its size and change it with the tools of Promptline.
- **Long markup costs tokens:** 40,000 characters a part. The summary of the answer often suffices, so the agent reads parts only where it needs the paths.
- **A message with 50 files is large for the agent:** each path goes into the prompt, and Claude Code reads each picture it opens. The limit is the user's choice.
- **The agent's model and the picture model keep their own rules.** The instruction makes the user's decision the default of Promptline; the agent of the chat may still decline, and OpenAI's picture model often refuses known characters. The chat then says so rather than failing silently.
