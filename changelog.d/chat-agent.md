### Performance

- **The chat answers sooner and streams smoothly.** Claude Code now starts as you click into the
  chat field, so your first message after starting Promptline, after the stop button or in
  another tab no longer waits seconds for it to start and load its tools. A long answer streams
  without stutter: the words that arrive within a frame are drawn together, and only the
  paragraph that is still growing is drawn again. The pictures that `render_preview` shows the
  agent are about half as large, which makes every later request of a long chat lighter.
