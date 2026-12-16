### Performance

- **The chat answers sooner and streams smoothly.** Claude Code now starts as you click into the
  chat field, so your first message after starting Promptline, after the stop button or in
  another tab no longer waits seconds for it to start and load its tools. A long answer streams
  without stutter: the words that arrive within a frame are drawn together, and only the
  paragraph that is still growing is drawn again. The pictures that `render_preview` shows the
  agent are about half as large, which makes every later request of a long chat lighter.
- **The agent's steps show at the pace of a large drawing.** Where the window takes longer to draw a
  change than the agent takes to make the next, as with a large drawing, it draws the newest change
  with the next frame instead of every one in turn, so that the window no longer falls behind the
  agent by many seconds. The pictures that the agent asks of the window and the shapes that it
  combines no longer send the window the whole drawing with all its pictures, which it has already.
